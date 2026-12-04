import math

from app.metrik import bagi_waktu, mae, mape, ringkas, rmse


def test_mae_rmse():
    assert mae([1, 2, 3], [2, 2, 5]) == 1
    assert math.isclose(rmse([1, 2, 3], [2, 2, 5]), math.sqrt(5 / 3))


def test_mape_melewati_aktual_nol():
    assert math.isclose(mape([100, 0, 50], [110, 5, 40]), 15)
    assert mape([0, 0], [1, 2]) is None


def test_ringkas_dibulatkan_dua_desimal():
    assert ringkas([3, 3, 3], [1, 2, 4]) == {"mae": 1.33, "rmse": 1.41, "mape": 44.44}


def test_bagi_waktu_80_20_urut():
    latih, uji = bagi_waktu(range(10))
    assert (latih, uji) == ([0, 1, 2, 3, 4, 5, 6, 7], [8, 9])
    assert bagi_waktu(range(3)) == ([0, 1, 2][:2], [2])
    assert bagi_waktu(range(90))[1] == list(range(72, 90))
