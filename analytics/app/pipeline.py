"""Alur analitik: latih, evaluasi (80/20 berdasarkan waktu), lalu prediksi.

Fungsi di modul ini murni (tidak menyentuh database), sehingga mudah diuji dengan data buatan.

1. Prediksi menu berpotensi laku (Regresi Linear): porsi harian tiap menu diprediksi dari lag
   mingguan, rata-rata bergerak, hari dalam minggu, harga, masa gajian, dan event, lalu
   dijumlahkan untuk 7 hari ke depan.
2. Forecasting penjualan (Random Forest): jumlah transaksi dan pendapatan harian 30 hari ke depan
   dari fitur kalender (hari, akhir pekan, tanggal, masa gajian) dan penanda event.
3. Perkiraan kebutuhan bahan = perkiraan porsi per menu x resep.
"""
from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression

from .fitur import KOLOM_FORECAST, KOLOM_MENU, fitur_kalender, tabel_menu
from .metrik import bagi_waktu, ringkas

MIN_HARI = 56  # 8 minggu: 34 hari pertama habis untuk lag & rata-rata 28 hari, sisanya untuk latih/uji
HARI_PREDIKSI_MENU = 7
ALGORITMA_MENU = "Regresi Linear"
ALGORITMA_FORECAST = "Random Forest"
RIWAYAT_FITUR = 34  # hari ke belakang yang dibutuhkan fitur porsi menu (rata-rata 28 hari, digeser 7)


class DataKurang(Exception):
    """Data historis belum cukup untuk melatih model."""


@dataclass
class Data:
    harian: pd.DataFrame  # tanggal, transaksi, pendapatan (transaksi yang sudah dibayar, sebelum hari ini)
    menu_harian: pd.DataFrame  # tanggal, id_menu, porsi, harga
    menu: pd.DataFrame  # id_menu, nama, harga (menu yang tersedia)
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


def forecasting(harian: pd.DataFrame, tanggal_event, tanggal_depan: pd.DatetimeIndex):
    """harian: indeks tanggal lengkap, kolom transaksi & pendapatan. Hasil: (prediksi per target, evaluasi)."""
    X = fitur_kalender(harian.index, tanggal_event)[KOLOM_FORECAST]
    latih, uji = bagi_waktu(range(len(harian)))
    X_depan = fitur_kalender(tanggal_depan, tanggal_event)[KOLOM_FORECAST]
    prediksi, evaluasi = {}, []
    for target in ["transaksi", "pendapatan"]:
        y = harian[target].to_numpy(dtype=float)
        uji_prediksi = _model_forecast().fit(X.iloc[latih], y[latih]).predict(X.iloc[uji])
        evaluasi.append(
            {"model": f"forecast_{target}", "algoritma": ALGORITMA_FORECAST, **ringkas(y[uji], uji_prediksi), "jumlah_latih": len(latih), "jumlah_uji": len(uji)}
        )
        prediksi[target] = np.clip(_model_forecast().fit(X, y).predict(X_depan), 0, None)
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
    uji_prediksi = np.clip(LinearRegression().fit(latih[KOLOM_MENU], latih["porsi"]).predict(uji[KOLOM_MENU]), 0, None)
    evaluasi = {"model": "prediksi_menu", "algoritma": ALGORITMA_MENU, **ringkas(uji["porsi"], uji_prediksi), "jumlah_latih": len(latih_t), "jumlah_uji": len(uji_t)}

    model = LinearRegression().fit(tabel[KOLOM_MENU], tabel["porsi"])
    hasil = []
    for d in pd.date_range(tanggal[-1] + pd.Timedelta(days=1), sampai):
        porsi.loc[d] = np.nan
        harga.loc[d] = harga_kini.to_numpy()
        jendela = slice(d - pd.Timedelta(days=RIWAYAT_FITUR), d)
        baris = tabel_menu(porsi.loc[jendela], harga.loc[jendela], tanggal_event)
        baris = baris[baris["tanggal"] == d]
        porsi.loc[d] = np.clip(model.predict(baris[KOLOM_MENU]), 0, None)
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
    tanggal = pd.date_range(mulai, selesai)
    besok = _hari(hari_ini) + pd.Timedelta(days=1)
    tanggal_depan = pd.date_range(besok, periods=hari_forecast)
    event = data.event.assign(tanggal=pd.to_datetime(data.event["tanggal"])).sort_values(["tanggal", "id_event"])
    tanggal_event = list(event["tanggal"])

    harian = data.harian.assign(tanggal=pd.to_datetime(data.harian["tanggal"])).set_index("tanggal")[["transaksi", "pendapatan"]]
    harian = harian.reindex(tanggal).fillna(0).astype(float)  # hari tanpa transaksi dihitung 0
    pred, eval_forecast = forecasting(harian, tanggal_event, tanggal_depan)

    akhir_menu = besok + pd.Timedelta(days=HARI_PREDIKSI_MENU - 1)
    porsi_depan, eval_menu = prediksi_menu(data, tanggal, tanggal_event, akhir_menu)
    porsi_7hari = porsi_depan.loc[besok:akhir_menu].sum()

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
        .assign(periode_mulai=besok.date(), periode_selesai=akhir_menu.date())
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
