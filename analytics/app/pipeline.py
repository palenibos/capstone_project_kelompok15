"""Alur analitik: latih, evaluasi (80/20 berdasarkan waktu), lalu prediksi.

Fungsi di modul ini murni (tidak menyentuh database), sehingga mudah diuji dengan data buatan.

1. Prediksi menu berpotensi laku (Regresi Linear): porsi harian tiap menu diprediksi dari riwayat
   porsinya (hari ke-7, rata-rata hari ke-8 s.d. 14 dan ke-15 s.d. 35), hari dalam minggu, harga,
   masa gajian, dan event, lalu dijumlahkan untuk 7 hari ke depan. Koefisien riwayat porsi dibatasi
   >= 0 agar menu yang makin laku tidak diprediksi makin sedikit. Dievaluasi pada total 7 hari per menu.
2. Forecasting penjualan (Random Forest): jumlah transaksi dan pendapatan harian 30 hari ke depan.
   Model mempelajari rasio penjualan harian terhadap rata-rata 28 hari sebelumnya dari fitur
   kalender (hari, akhir pekan, tanggal, masa gajian) dan penanda event, lalu rasio itu dikali
   rata-rata 28 hari terakhir. Dengan begitu perkiraan berangkat dari level penjualan terbaru, bukan
   rata-rata seluruh data. Tren tidak diteruskan: selama 30 hari perkiraan tetap di sekitar level itu.
3. Perkiraan kebutuhan bahan = perkiraan porsi per menu x resep.

Data dipakai sampai sehari sebelum `hari_ini`; prediksi dimulai pada `hari_ini`.
"""
from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression

from .fitur import KOLOM_FORECAST, KOLOM_MENU, KOLOM_PORSI, fitur_kalender, tabel_menu
from .metrik import bagi_waktu, ringkas

MIN_HARI = 70  # 10 minggu: 35 hari pertama habis untuk fitur menu, sisanya cukup untuk minimal 7 hari uji
HARI_PREDIKSI_MENU = 7
JENDELA_LEVEL = 28  # rata-rata penjualan 28 hari sebagai acuan rasio forecasting
ALGORITMA_MENU = "Regresi Linear"
ALGORITMA_FORECAST = "Random Forest"
RIWAYAT_FITUR = 35  # hari ke belakang yang dibutuhkan fitur porsi menu (sampai hari ke-35)


class DataKurang(Exception):
    """Data historis belum cukup untuk melatih model."""


@dataclass
class Data:
    harian: pd.DataFrame  # tanggal, transaksi, pendapatan (transaksi yang sudah dibayar, sebelum hari ini)
    menu_harian: pd.DataFrame  # tanggal, id_menu, porsi, harga
    menu: pd.DataFrame  # id_menu, nama, harga (semua menu, termasuk yang stoknya sedang habis)
    event: pd.DataFrame  # id_event, tanggal
    resep: pd.DataFrame  # id_menu, id_bahan, jumlah_pakai


@dataclass
class Hasil:
    prediksi_menu: pd.DataFrame  # id_menu, periode_mulai, periode_selesai, perkiraan_porsi
    forecasting: pd.DataFrame  # tanggal, perkiraan_transaksi, perkiraan_pendapatan, id_event
    forecast_bahan: pd.DataFrame  # tanggal, id_bahan, perkiraan_kebutuhan
    evaluasi: list[dict]
    data_mulai: date
    data_selesai: date


def _hari(t) -> pd.Timestamp:
    return pd.Timestamp(t).normalize()


def rentang_data(data: Data, hari_ini: date) -> tuple[pd.Timestamp, pd.Timestamp]:
    """Data dipakai sampai kemarin (hari ini belum selesai)."""
    tanggal = pd.to_datetime(data.harian["tanggal"]) if not data.harian.empty else pd.Series(dtype="datetime64[ns]")
    tanggal = tanggal[tanggal < _hari(hari_ini)]
    jumlah = 0 if tanggal.empty else (min(tanggal.max(), _hari(hari_ini) - pd.Timedelta(days=1)) - tanggal.min()).days + 1
    if jumlah < MIN_HARI:
        raise DataKurang(f"Data transaksi belum cukup untuk melatih model: butuh minimal {MIN_HARI} hari, baru ada {jumlah} hari.")
    return tanggal.min(), tanggal.max()


def _model_forecast() -> RandomForestRegressor:
    return RandomForestRegressor(n_estimators=300, min_samples_leaf=2, random_state=42, n_jobs=1)


class _RasioLevel:
    """Random Forest yang menebak rasio penjualan hari itu terhadap rata-rata 28 hari sebelumnya."""

    def __init__(self, X: pd.DataFrame, y: np.ndarray):
        level = pd.Series(y).shift(1).rolling(JENDELA_LEVEL).mean().to_numpy()
        pakai = np.nan_to_num(level) > 0
        if not pakai.any():
            raise DataKurang(f"Data transaksi belum cukup untuk melatih model: tidak ada penjualan dalam {JENDELA_LEVEL} hari pertama.")
        self.model = _model_forecast().fit(X[pakai], y[pakai] / level[pakai])
        self.level_akhir = y[-JENDELA_LEVEL:].mean()  # acuan untuk hari-hari setelah data

    def prediksi(self, X: pd.DataFrame) -> np.ndarray:
        return np.clip(self.model.predict(X) * self.level_akhir, 0, None)


class _RegresiMenu:
    """Regresi linear (kuadrat terkecil) dengan koefisien riwayat porsi dibatasi >= 0.

    Tanpa batasan, fitur riwayat yang saling berkorelasi bisa mendapat koefisien negatif, sehingga menu
    yang penjualannya naik justru diprediksi turun. Fitur lain (kalender, harga, event) tetap boleh
    bertanda apa saja: kolomnya dimasukkan dua kali (x dan -x) ke regresi berkoefisien non-negatif.
    """

    BEBAS = [k for k in KOLOM_MENU if k not in KOLOM_PORSI]

    def _X(self, X: pd.DataFrame) -> np.ndarray:
        return np.hstack([X[KOLOM_MENU].to_numpy(dtype=float), -X[self.BEBAS].to_numpy(dtype=float)])

    def fit(self, X: pd.DataFrame, y) -> "_RegresiMenu":
        self.model = LinearRegression(positive=True).fit(self._X(X), y)
        return self

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return self.model.predict(self._X(X))


def forecasting(harian: pd.DataFrame, tanggal_event, tanggal_depan: pd.DatetimeIndex):
    """harian: indeks tanggal lengkap, kolom transaksi & pendapatan. Hasil: (prediksi per target, evaluasi).

    Evaluasi meniru pemakaian nyata: model dilatih pada 80% hari awal, lalu seluruh 20% hari uji
    ditebak sekaligus dari rata-rata 28 hari terakhir data latih (tanpa melihat data uji).
    """
    X = fitur_kalender(harian.index, tanggal_event)[KOLOM_FORECAST]
    latih, uji = bagi_waktu(range(len(harian)))
    X_depan = fitur_kalender(tanggal_depan, tanggal_event)[KOLOM_FORECAST]
    prediksi, evaluasi = {}, []
    for target in ["transaksi", "pendapatan"]:
        y = harian[target].to_numpy(dtype=float)
        uji_prediksi = _RasioLevel(X.iloc[latih], y[latih]).prediksi(X.iloc[uji])
        # Pembanding: setiap hari uji ditebak sama dengan rata-rata 28 hari terakhir data latih.
        pembanding = np.full(len(uji), y[latih][-JENDELA_LEVEL:].mean())
        evaluasi.append(
            {
                "model": f"forecast_{target}",
                "algoritma": ALGORITMA_FORECAST,
                **ringkas(y[uji], uji_prediksi),
                "jumlah_latih": len(latih),
                "jumlah_uji": len(uji),
                "mape_pembanding": ringkas(y[uji], pembanding)["mape"],
            }
        )
        prediksi[target] = _RasioLevel(X, y).prediksi(X_depan)
    return prediksi, evaluasi


def _pivot_menu(data: Data, tanggal: pd.DatetimeIndex) -> tuple[pd.DataFrame, pd.DataFrame, pd.Series]:
    ids = sorted(int(i) for i in data.menu["id_menu"])
    harga_kini = data.menu.set_index("id_menu")["harga"].astype(float)
    mh = data.menu_harian.assign(tanggal=pd.to_datetime(data.menu_harian["tanggal"]))
    mh = mh[mh["id_menu"].isin(ids)]
    porsi = mh.pivot_table(index="tanggal", columns="id_menu", values="porsi", aggfunc="sum").reindex(index=tanggal, columns=ids).fillna(0.0)
    harga = mh.pivot_table(index="tanggal", columns="id_menu", values="harga", aggfunc="mean").reindex(index=tanggal, columns=ids).ffill()
    return porsi.astype(float), harga.fillna(harga_kini).astype(float), harga_kini.reindex(ids)


def prediksi_menu(data: Data, tanggal: pd.DatetimeIndex, tanggal_event, sampai: pd.Timestamp):
    """Latih regresi porsi harian per menu, lalu prediksi berulang hari demi hari hingga `sampai`.

    Hasil: (porsi harian prediksi [indeks tanggal setelah data, kolom id_menu], evaluasi).
    """
    porsi, harga, harga_kini = _pivot_menu(data, tanggal)
    tabel = tabel_menu(porsi, harga, tanggal_event).dropna(subset=KOLOM_MENU)
    latih_t, uji_t = bagi_waktu(sorted(tabel["tanggal"].unique()))
    latih, uji = tabel[tabel["tanggal"].isin(latih_t)], tabel[tabel["tanggal"].isin(uji_t)]
    uji = uji.assign(prediksi=np.clip(_RegresiMenu().fit(latih, latih["porsi"]).predict(uji), 0, None))
    # Yang ditampilkan adalah porsi 7 hari ke depan, jadi galat diukur pada total 7 hari per menu.
    blok = {t: i // HARI_PREDIKSI_MENU for i, t in enumerate(uji_t)}
    lengkap = len(uji_t) // HARI_PREDIKSI_MENU
    total = uji.assign(blok=uji["tanggal"].map(blok)).query("blok < @lengkap").groupby(["blok", "id_menu"])[["porsi", "prediksi"]].sum()
    # Pembanding: total 7 hari tiap menu ditebak = 7 x rata-rata 28 hari sebelum blok itu dimulai
    # (informasi yang sama dengan yang dipakai model, yang melihat data sampai sehari sebelum blok).
    acuan = {b: porsi.loc[: pd.Timestamp(uji_t[b * HARI_PREDIKSI_MENU]) - pd.Timedelta(days=1)].iloc[-JENDELA_LEVEL:].mean() for b in range(lengkap)}
    pembanding = [acuan[b][m] * HARI_PREDIKSI_MENU for b, m in total.index]
    evaluasi = {
        "model": "prediksi_menu",
        "algoritma": ALGORITMA_MENU,
        **ringkas(total["porsi"], total["prediksi"]),
        "jumlah_latih": len(latih_t),
        "jumlah_uji": lengkap * HARI_PREDIKSI_MENU,
        "mape_pembanding": ringkas(total["porsi"], pembanding)["mape"],
    }

    model = _RegresiMenu().fit(tabel, tabel["porsi"])
    hasil = []
    for d in pd.date_range(tanggal[-1] + pd.Timedelta(days=1), sampai):
        porsi.loc[d] = np.nan
        harga.loc[d] = harga_kini.to_numpy()
        jendela = slice(d - pd.Timedelta(days=RIWAYAT_FITUR), d)
        baris = tabel_menu(porsi.loc[jendela], harga.loc[jendela], tanggal_event)
        baris = baris[baris["tanggal"] == d]
        porsi.loc[d] = np.clip(model.predict(baris), 0, None)
        hasil.append(d)
    return porsi.loc[hasil], evaluasi


def kebutuhan_bahan(prediksi_trx: pd.Series, porsi_7hari: pd.Series, resep: pd.DataFrame) -> pd.DataFrame:
    """Perkiraan porsi per menu per hari x resep.

    Porsi per menu tiap hari = perkiraan transaksi hari itu x (prediksi porsi 7 hari menu / perkiraan
    transaksi 7 hari yang sama), jadi jumlah porsi 7 hari pertama sama dengan prediksi menu.
    """
    total_trx = prediksi_trx.iloc[:HARI_PREDIKSI_MENU].sum()
    rasio = porsi_7hari / total_trx if total_trx > 0 else porsi_7hari * 0
    porsi_harian = pd.DataFrame(np.outer(prediksi_trx.to_numpy(), rasio.to_numpy()), index=prediksi_trx.index, columns=rasio.index)
    matriks = resep.pivot_table(index="id_menu", columns="id_bahan", values="jumlah_pakai", aggfunc="sum").reindex(index=rasio.index).fillna(0.0)
    kebutuhan = porsi_harian.to_numpy() @ matriks.to_numpy(dtype=float)
    df = pd.DataFrame(kebutuhan, index=prediksi_trx.index, columns=matriks.columns)
    panjang = df.reset_index(names="tanggal").melt(id_vars="tanggal", var_name="id_bahan", value_name="perkiraan_kebutuhan")
    panjang["perkiraan_kebutuhan"] = panjang["perkiraan_kebutuhan"].round(2)
    return panjang[panjang["perkiraan_kebutuhan"] > 0].sort_values(["tanggal", "id_bahan"]).reset_index(drop=True)


def jalankan(data: Data, hari_ini: date, hari_forecast: int = 30) -> Hasil:
    mulai, selesai = rentang_data(data, hari_ini)
    if data.menu.empty:
        raise DataKurang("Belum ada menu untuk diprediksi. Tambahkan menu terlebih dahulu.")
    tanggal = pd.date_range(mulai, selesai)
    awal = _hari(hari_ini)  # hari pertama yang datanya belum dipakai
    tanggal_depan = pd.date_range(awal, periods=hari_forecast)
    event = data.event.assign(tanggal=pd.to_datetime(data.event["tanggal"])).sort_values(["tanggal", "id_event"])
    tanggal_event = list(event["tanggal"])

    harian = data.harian.assign(tanggal=pd.to_datetime(data.harian["tanggal"])).set_index("tanggal")[["transaksi", "pendapatan"]]
    harian = harian.reindex(tanggal).fillna(0).astype(float)  # hari tanpa transaksi dihitung 0
    pred, eval_forecast = forecasting(harian, tanggal_event, tanggal_depan)

    akhir_menu = awal + pd.Timedelta(days=HARI_PREDIKSI_MENU - 1)
    porsi_depan, eval_menu = prediksi_menu(data, tanggal, tanggal_event, akhir_menu)
    porsi_7hari = porsi_depan.loc[awal:akhir_menu].sum()

    id_event = event.drop_duplicates("tanggal").set_index("tanggal")["id_event"]
    hasil_forecast = pd.DataFrame(
        {
            "tanggal": tanggal_depan.date,
            "perkiraan_transaksi": np.rint(pred["transaksi"]).astype(int),
            "perkiraan_pendapatan": np.rint(pred["pendapatan"]).astype(int),
            "id_event": [None if pd.isna(v := id_event.get(t)) else int(v) for t in tanggal_depan],
        }
    )
    hasil_menu = (
        pd.DataFrame({"id_menu": porsi_7hari.index.astype(int), "perkiraan_porsi": np.rint(porsi_7hari.to_numpy()).astype(int)})
        .assign(periode_mulai=awal.date(), periode_selesai=akhir_menu.date())
        .sort_values(["perkiraan_porsi", "id_menu"], ascending=[False, True])
        .reset_index(drop=True)
    )
    bahan = kebutuhan_bahan(pd.Series(pred["transaksi"], index=tanggal_depan), porsi_7hari, data.resep)
    bahan["tanggal"] = bahan["tanggal"].dt.date

    return Hasil(
        prediksi_menu=hasil_menu,
        forecasting=hasil_forecast,
        forecast_bahan=bahan,
        evaluasi=[eval_menu, *eval_forecast],
        data_mulai=mulai.date(),
        data_selesai=selesai.date(),
    )
