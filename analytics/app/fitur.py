"""Fitur model: kalender (hari, akhir pekan, tanggal gajian), penanda event, serta riwayat porsi menu.

Riwayat porsi menu diambil dari tiga jendela yang tidak tumpang tindih: hari ke-7, rata-rata hari
ke-8 s.d. 14, dan rata-rata hari ke-15 s.d. 35 sebelum tanggal target. Semuanya minimal 7 hari
sebelum target, sehingga prediksi 7 hari ke depan memakai data nyata (bukan hasil prediksi).
"""
import pandas as pd

# Masa gajian: tanggal 25-27 (gaji swasta) dan 1-3 (gaji PNS).
TANGGAL_GAJIAN = (25, 26, 27, 1, 2, 3)

KOLOM_FORECAST = ["hari", "akhir_pekan", "tanggal", "gajian", "event"]
HARI_DUMMY = [f"hari_{i}" for i in range(1, 7)]  # Senin (0) sebagai pembanding
KOLOM_PORSI = ["lag_7", "rata_8_14", "rata_15_35"]  # riwayat penjualan menu; koefisiennya dibatasi >= 0
KOLOM_MENU = [*KOLOM_PORSI, "harga", "akhir_pekan", "gajian", "event", *HARI_DUMMY]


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
    return {
        "lag_7": pivot.shift(7),
        "rata_8_14": pivot.shift(8).rolling(7).mean(),
        "rata_15_35": pivot.shift(15).rolling(21).mean(),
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
