"""Fitur model: kalender (hari, akhir pekan, tanggal gajian), penanda event, serta lag dan
rata-rata bergerak porsi menu.

Fitur porsi menu hanya memakai data minimal 7 hari sebelum tanggal target, sehingga
prediksi 7 hari ke depan memakai data nyata (bukan hasil prediksi) sejauh mungkin.
"""
import pandas as pd

# Masa gajian: tanggal 25-27 (gaji swasta) dan 1-3 (gaji PNS).
TANGGAL_GAJIAN = (25, 26, 27, 1, 2, 3)

KOLOM_FORECAST = ["hari", "akhir_pekan", "tanggal", "gajian", "event"]
HARI_DUMMY = [f"hari_{i}" for i in range(1, 7)]  # Senin (0) sebagai pembanding
KOLOM_MENU = ["lag_7", "lag_14", "rata_7", "rata_28", "harga", "akhir_pekan", "gajian", "event", *HARI_DUMMY]


def fitur_kalender(tanggal, tanggal_event=()) -> pd.DataFrame:
    t = pd.to_datetime(pd.Series(list(tanggal)))
    hari = t.dt.day_of_week
    event = set(pd.to_datetime(list(tanggal_event)))
    return pd.DataFrame(
        {
            "hari": hari.astype(int),
            "akhir_pekan": (hari >= 5).astype(int),
            "tanggal": t.dt.day.astype(int),
            "gajian": t.dt.day.isin(TANGGAL_GAJIAN).astype(int),
            "event": t.isin(event).astype(int),
        }
    )


def fitur_porsi(pivot: pd.DataFrame) -> dict[str, pd.DataFrame]:
    """pivot: indeks tanggal harian, kolom id_menu, isi porsi. Hasil: satu tabel per fitur."""
    geser = pivot.shift(7)
    return {
        "lag_7": geser,
        "lag_14": pivot.shift(14),
        "rata_7": geser.rolling(7).mean(),
        "rata_28": geser.rolling(28).mean(),
    }


def tabel_menu(pivot: pd.DataFrame, harga: pd.DataFrame, tanggal_event=()) -> pd.DataFrame:
    """Tabel panjang (tanggal, id_menu) berisi fitur dan target `porsi` untuk regresi."""
    rata = lambda tabel: tabel.reindex(index=pivot.index, columns=pivot.columns).to_numpy().ravel()  # noqa: E731
    indeks = pd.MultiIndex.from_product([pivot.index, pivot.columns], names=["tanggal", "id_menu"])
    isi = {"porsi": rata(pivot), "harga": rata(harga), **{nama: rata(t) for nama, t in fitur_porsi(pivot).items()}}
    df = pd.DataFrame(isi, index=indeks).reset_index()
    kal = fitur_kalender(df["tanggal"], tanggal_event)
    for kolom in ["akhir_pekan", "gajian", "event"]:
        df[kolom] = kal[kolom].to_numpy()
    for i in range(1, 7):
        df[f"hari_{i}"] = (kal["hari"] == i).astype(int).to_numpy()
    return df
