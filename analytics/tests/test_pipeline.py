from datetime import timedelta

import numpy as np
import pandas as pd
import pytest

from app.pipeline import MIN_HARI, DataKurang, jalankan
from tests.conftest import AKHIR, HARI_INI, RESEP, data_buatan


@pytest.fixture(scope="module")
def hasil():
    return jalankan(data_buatan(), HARI_INI)


def test_forecasting_30_hari_mulai_hari_pertama_tanpa_data(hasil):
    """Data dipakai sampai kemarin, jadi prediksi dimulai hari ini (horizon 1 hari, sama seperti saat evaluasi)."""
    f = hasil.forecasting
    assert list(f["tanggal"]) == [HARI_INI + timedelta(days=i) for i in range(30)]
    assert (f["perkiraan_transaksi"] > 0).all() and (f["perkiraan_pendapatan"] > 0).all()
    assert (hasil.data_mulai, hasil.data_selesai) == (AKHIR - timedelta(days=119), AKHIR)


def test_hari_event_ditandai_dan_lebih_ramai(hasil):
    f = hasil.forecasting.set_index("tanggal")
    hari_event = AKHIR + timedelta(days=11)  # Jumat 11 Des 2026, ada event
    pembanding = hari_event + timedelta(days=7)  # Jumat berikutnya tanpa event & bukan gajian
    assert f.loc[hari_event, "id_event"] is not None and pd.isna(f.loc[pembanding, "id_event"])
    assert f.loc[hari_event, "perkiraan_transaksi"] > 1.2 * f.loc[pembanding, "perkiraan_transaksi"]


def test_akhir_pekan_dan_gajian_lebih_ramai(hasil):
    f = hasil.forecasting.assign(t=pd.to_datetime(hasil.forecasting["tanggal"]))
    biasa = f[f["id_event"].isna() & ~f["t"].dt.day.isin([25, 26, 27, 1, 2, 3])]
    rata = lambda df: df["perkiraan_transaksi"].mean()  # noqa: E731
    assert rata(biasa[biasa["t"].dt.day_of_week >= 5]) > 1.1 * rata(biasa[biasa["t"].dt.day_of_week.isin([1, 2, 3])])
    gajian = f[f["id_event"].isna() & f["t"].dt.day.isin([25, 26, 27, 1, 2, 3]) & (f["t"].dt.day_of_week < 5)]
    assert rata(gajian) > rata(biasa[biasa["t"].dt.day_of_week < 5])


def test_prediksi_menu_7_hari_ke_depan(hasil):
    p = hasil.prediksi_menu
    assert set(p["periode_mulai"]) == {HARI_INI} and set(p["periode_selesai"]) == {HARI_INI + timedelta(days=6)}
    assert list(p["id_menu"]) == [1, 2, 3, 4]  # urut dari yang paling laku, sesuai bobot
    total_trx_7 = hasil.forecasting["perkiraan_transaksi"].iloc[:7].sum()
    kopi = p.set_index("id_menu").loc[1, "perkiraan_porsi"]
    assert 0.75 * total_trx_7 * 1.6 * 5 / 11 < kopi < 1.25 * total_trx_7 * 1.6 * 5 / 11


def test_kebutuhan_bahan_sama_dengan_porsi_kali_resep(hasil):
    p = hasil.prediksi_menu.set_index("id_menu")["perkiraan_porsi"]
    tujuh = hasil.forecast_bahan[hasil.forecast_bahan["tanggal"] < HARI_INI + timedelta(days=7)]
    kebutuhan = tujuh.groupby("id_bahan")["perkiraan_kebutuhan"].sum()
    harap = RESEP.assign(k=RESEP["jumlah_pakai"] * RESEP["id_menu"].map(p)).groupby("id_bahan")["k"].sum()
    for bahan, nilai in harap.items():
        assert kebutuhan[bahan] == pytest.approx(nilai, rel=0.02)
    assert set(hasil.forecast_bahan["tanggal"]) == set(hasil.forecasting["tanggal"])


def test_evaluasi_mae_rmse_mape_80_20(hasil):
    e = {x["model"]: x for x in hasil.evaluasi}
    assert list(e) == ["prediksi_menu", "forecast_transaksi", "forecast_pendapatan"]
    assert e["prediksi_menu"]["algoritma"] == "Regresi Linear" and e["forecast_transaksi"]["algoritma"] == "Random Forest"
    assert (e["forecast_transaksi"]["jumlah_latih"], e["forecast_transaksi"]["jumlah_uji"]) == (96, 24)
    # 120 - 35 hari awal = 85 hari: 68 latih, 17 uji -> 2 blok penuh 7 hari dinilai
    assert (e["prediksi_menu"]["jumlah_latih"], e["prediksi_menu"]["jumlah_uji"]) == (68, 14)
    for x in e.values():
        assert x["mae"] > 0 and x["rmse"] >= x["mae"] and x["mape"] is not None
    assert e["forecast_transaksi"]["mape"] < 15


def test_forecasting_memakai_level_terakhir():
    """Penjualan naik dari ~100 ke ~200 per hari: perkiraan berangkat dari level 28 hari terakhir, bukan rata-rata
    seluruh data. Tren tidak diteruskan: perkiraan tetap di sekitar level itu (lihat Keterbatasan di README)."""
    data = data_buatan(event=[])
    naik = np.linspace(1.0, 2.0, len(data.harian))
    data.harian = data.harian.assign(transaksi=(data.harian["transaksi"] * naik).round(), pendapatan=(data.harian["pendapatan"] * naik).round())
    h = jalankan(data, HARI_INI)
    akhir_28 = data.harian["transaksi"].iloc[-28:].mean()
    rata_semua = data.harian["transaksi"].mean()
    assert akhir_28 > 1.2 * rata_semua  # prasyarat: data memang naik
    assert h.forecasting["perkiraan_transaksi"].mean() > 0.95 * akhir_28
    assert h.forecasting["perkiraan_transaksi"].mean() < 1.1 * akhir_28
    e = {x["model"]: x for x in h.evaluasi}
    # Random Forest yang langsung menebak angka penjualan mendapat MAPE ±28% di data ini.
    assert e["forecast_transaksi"]["mape"] < 20 and e["forecast_pendapatan"]["mape"] < 20


def test_hasil_sama_tiap_dijalankan():
    a, b = jalankan(data_buatan(), HARI_INI), jalankan(data_buatan(), HARI_INI)
    pd.testing.assert_frame_equal(a.forecasting, b.forecasting)
    pd.testing.assert_frame_equal(a.prediksi_menu, b.prediksi_menu)
    assert a.evaluasi == b.evaluasi


def test_data_hari_ini_tidak_dipakai():
    """Hari ini belum selesai, jadi transaksinya tidak ikut melatih model."""
    asli = data_buatan()
    tambah = data_buatan(hari=121, akhir=HARI_INI)
    tambah.harian = tambah.harian.copy()
    tambah.harian.iloc[:-1] = asli.harian.to_numpy()
    tambah.menu_harian = pd.concat([asli.menu_harian, tambah.menu_harian[tambah.menu_harian["tanggal"] == HARI_INI]])
    tambah.event = asli.event
    pd.testing.assert_frame_equal(jalankan(asli, HARI_INI).forecasting, jalankan(tambah, HARI_INI).forecasting)


def test_data_kurang_ditolak():
    with pytest.raises(DataKurang, match=f"butuh minimal {MIN_HARI} hari, baru ada 55 hari"):
        jalankan(data_buatan(hari=55), HARI_INI)
    kosong = data_buatan()
    kosong.harian = kosong.harian.iloc[0:0]
    with pytest.raises(DataKurang, match="baru ada 0 hari"):
        jalankan(kosong, HARI_INI)


def _ubah_minggu_terakhir(id_menu, faktor):
    data = data_buatan()
    mh = data.menu_harian.copy()
    pilih = (pd.to_datetime(mh["tanggal"]) >= pd.Timestamp(HARI_INI) - pd.Timedelta(days=7)) & (mh["id_menu"] == id_menu)
    mh.loc[pilih, "porsi"] = (mh.loc[pilih, "porsi"] * faktor).round().astype(int)
    data.menu_harian = mh
    return jalankan(data, HARI_INI).prediksi_menu.set_index("id_menu")["perkiraan_porsi"][id_menu]


@pytest.mark.parametrize("id_menu", [1, 2, 3, 4])
def test_prediksi_menu_tidak_turun_saat_penjualan_minggu_lalu_naik(id_menu):
    """Menu yang minggu lalu lebih laku tidak boleh diprediksi lebih sedikit (koefisien riwayat penjualan >= 0)."""
    hasil = [_ubah_minggu_terakhir(id_menu, f) for f in (0, 1, 2, 3)]
    assert hasil == sorted(hasil), hasil


def test_menu_tanpa_penjualan_minggu_lalu_tetap_diprediksi():
    """Menu yang stoknya habis tetap ikut diprediksi beserta kebutuhan bahannya (untuk restok)."""
    data = data_buatan()
    tujuh = pd.to_datetime(data.menu_harian["tanggal"]) >= pd.Timestamp(HARI_INI) - pd.Timedelta(days=7)
    data.menu_harian = data.menu_harian[~(tujuh & (data.menu_harian["id_menu"] == 1))]
    h = jalankan(data, HARI_INI)
    assert 1 in set(h.prediksi_menu["id_menu"])
    assert h.prediksi_menu.set_index("id_menu").loc[1, "perkiraan_porsi"] > 0


def test_tanpa_menu_ditolak():
    data = data_buatan()
    data.menu = data.menu.iloc[0:0]
    with pytest.raises(DataKurang, match="Belum ada menu"):
        jalankan(data, HARI_INI)


def test_mape_pembanding_dihitung_di_kode(hasil):
    """Pembanding: menebak sama dengan rata-rata 28 hari sebelum periode yang ditebak."""
    e = {x["model"]: x for x in hasil.evaluasi}
    y = data_buatan().harian["transaksi"].to_numpy(dtype=float)
    latih, uji = y[:96], y[96:]
    harap = round(float(np.mean(np.abs(uji - latih[-28:].mean()) / uji) * 100), 2)
    assert e["forecast_transaksi"]["mape_pembanding"] == harap
    assert e["forecast_pendapatan"]["mape_pembanding"] > 0
    assert 0 < e["prediksi_menu"]["mape"] < e["prediksi_menu"]["mape_pembanding"]
