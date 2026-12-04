import numpy as np
import pandas as pd

from app.fitur import KOLOM_MENU, fitur_kalender, tabel_menu


def test_fitur_kalender():
    f = fitur_kalender(["2026-11-28", "2026-11-25", "2026-12-01", "2026-12-07", "2026-11-30"], tanggal_event=["2026-12-07"])
    assert f.to_dict("list") == {
        "hari": [5, 2, 1, 0, 0],
        "akhir_pekan": [1, 0, 0, 0, 0],
        "tanggal": [28, 25, 1, 7, 30],
        "gajian": [0, 1, 1, 0, 0],
        "event": [0, 0, 0, 1, 0],
    }


def _pivot(hari=60):
    tanggal = pd.date_range("2026-09-01", periods=hari)
    porsi = pd.DataFrame({1: np.arange(hari, dtype=float), 2: np.arange(hari, dtype=float) * 2}, index=tanggal)
    harga = pd.DataFrame({1: 22000.0, 2: 27000.0}, index=tanggal)
    return porsi, harga


def test_lag_dan_rata_rata_bergerak():
    porsi, harga = _pivot()
    t = tabel_menu(porsi, harga).set_index(["tanggal", "id_menu"])
    d = porsi.index[-1]
    baris = t.loc[(d, 1)]
    # Tiga jendela yang tidak tumpang tindih: hari ke-7, hari ke-8 s.d. 14, hari ke-15 s.d. 35 sebelum target.
    assert baris["lag_7"] == porsi[1].iloc[-8]
    assert baris["rata_8_14"] == porsi[1].iloc[-15:-8].mean()
    assert baris["rata_15_35"] == porsi[1].iloc[-36:-15].mean()
    assert baris["harga"] == 22000
    assert t.loc[(porsi.index[34], 1)][KOLOM_MENU].isna().any()  # 35 hari pertama belum punya rata-rata hari ke-15 s.d. 35
    assert not t.loc[(porsi.index[35], 1)][KOLOM_MENU].isna().any()


def test_fitur_tidak_memakai_data_6_hari_terakhir():
    porsi, harga = _pivot()
    ubah = porsi.copy()
    ubah.iloc[-7:] = 999  # data hari target dan 6 hari sebelumnya
    asli = tabel_menu(porsi, harga).iloc[-2:][KOLOM_MENU]
    baru = tabel_menu(ubah, harga).iloc[-2:][KOLOM_MENU]
    pd.testing.assert_frame_equal(asli, baru)
