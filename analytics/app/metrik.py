"""Ukuran kesalahan prediksi dan pembagian data latih/uji berdasarkan waktu."""
import numpy as np


def mae(aktual, prediksi) -> float:
    a, p = np.asarray(aktual, dtype=float), np.asarray(prediksi, dtype=float)
    return float(np.mean(np.abs(a - p)))


def rmse(aktual, prediksi) -> float:
    a, p = np.asarray(aktual, dtype=float), np.asarray(prediksi, dtype=float)
    return float(np.sqrt(np.mean((a - p) ** 2)))


def mape(aktual, prediksi) -> float | None:
    """Persen. Hari dengan nilai aktual 0 dilewati (pembagian dengan nol); None bila semuanya 0."""
    a, p = np.asarray(aktual, dtype=float), np.asarray(prediksi, dtype=float)
    ada = a != 0
    if not ada.any():
        return None
    return float(np.mean(np.abs((a[ada] - p[ada]) / a[ada])) * 100)


def ringkas(aktual, prediksi) -> dict:
    m = mape(aktual, prediksi)
    return {"mae": round(mae(aktual, prediksi), 2), "rmse": round(rmse(aktual, prediksi), 2), "mape": None if m is None else round(m, 2)}


def bagi_waktu(tanggal_urut, porsi_uji: float = 0.2):
    """Bagi daftar tanggal (sudah urut) menjadi 80% awal untuk latih dan 20% akhir untuk uji."""
    tanggal_urut = list(tanggal_urut)
    n_uji = max(1, round(len(tanggal_urut) * porsi_uji))
    return tanggal_urut[:-n_uji], tanggal_urut[-n_uji:]
