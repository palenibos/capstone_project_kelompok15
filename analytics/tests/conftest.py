from datetime import date, timedelta

import numpy as np
import pandas as pd
import pytest

from app.pipeline import Data

AKHIR = date(2026, 11, 30)  # data sampai kemarin; "hari ini" = 1 Desember 2026
HARI_INI = AKHIR + timedelta(days=1)
MENU = pd.DataFrame({"id_menu": [1, 2, 3, 4], "nama": ["Kopi Susu", "Latte", "Cookies", "Matcha"], "harga": [22000.0, 27000.0, 15000.0, 25000.0]})
BOBOT = np.array([5, 3, 2, 1]) / 11
RESEP = pd.DataFrame(
    {"id_menu": [1, 1, 2, 2, 3, 4], "id_bahan": [10, 11, 10, 11, 12, 11], "jumlah_pakai": [18.0, 150.0, 18.0, 200.0, 1.0, 180.0]}
)


def data_buatan(hari: int = 120, akhir: date = AKHIR, seed: int = 7, event=None) -> Data:
    """Penjualan harian 100-150 transaksi, x1,25 akhir pekan, x1,4 event, x1,15 masa gajian."""
    rng = np.random.default_rng(seed)
    tanggal = pd.date_range(end=pd.Timestamp(akhir), periods=hari)
    if event is None:
        event = [pd.Timestamp(akhir) - pd.Timedelta(days=k) for k in range(5, hari, 13)] + [pd.Timestamp(akhir) + pd.Timedelta(days=11)]
    event = pd.DatetimeIndex(event)
    harian, menu_harian = [], []
    for t in tanggal:
        n = rng.integers(100, 151) * (1.25 if t.day_of_week >= 5 else 1) * (1.4 if t in event else 1) * (1.15 if t.day in (25, 26, 27, 1, 2, 3) else 1)
        n = int(round(n))
        porsi = rng.poisson(n * 1.6 * BOBOT)
        pendapatan = int(round(float((porsi * MENU["harga"].to_numpy()).sum()) * 1.1))
        harian.append({"tanggal": t.date(), "transaksi": n, "pendapatan": pendapatan})
        menu_harian += [{"tanggal": t.date(), "id_menu": i + 1, "porsi": int(p), "harga": float(MENU["harga"][i])} for i, p in enumerate(porsi) if p > 0]
    return Data(
        harian=pd.DataFrame(harian),
        menu_harian=pd.DataFrame(menu_harian),
        menu=MENU.copy(),
        event=pd.DataFrame({"id_event": range(1, len(event) + 1), "tanggal": [t.date() for t in event]}),
        resep=RESEP.copy(),
    )


@pytest.fixture
def data():
    return data_buatan()
