"""Membaca data dari dan menyimpan hasil ke database PostgreSQL yang sama dengan backend."""
from datetime import date, datetime, timezone
from functools import lru_cache

import pandas as pd
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

from .konfigurasi import url_database
from .pipeline import Data, Hasil

# Sama dengan definisi backend (helpers/penjualan.js): hanya transaksi yang sudah dibayar, tanggal menurut WIB.
DIBAYAR = "t.status_pesanan IN ('diproses', 'siap_diambil', 'selesai')"
TANGGAL = "(t.tanggal_waktu AT TIME ZONE 'Asia/Jakarta')::date"


@lru_cache
def engine(nama_database: str | None = None) -> Engine:
    # values_plus_batch: baris-baris INSERT dikirim berkelompok (100 per kiriman), bukan satu per satu. Penting saat
    # database berjauhan dari service (online), karena setiap kiriman menunggu satu bolak-balik jaringan.
    return create_engine(url_database(nama_database), pool_pre_ping=True, executemany_mode="values_plus_batch")


def _baca(conn, sql: str, **param) -> pd.DataFrame:
    hasil = conn.execute(text(sql), param)
    return pd.DataFrame(hasil.fetchall(), columns=list(hasil.keys()))


def muat(eng: Engine, hari_ini: date) -> Data:
    with eng.connect() as conn:
        harian = _baca(
            conn,
            f"""SELECT {TANGGAL} AS tanggal, count(*)::int AS transaksi, sum(t.total)::bigint AS pendapatan
                FROM transaksi t WHERE {DIBAYAR} AND {TANGGAL} < :hari_ini GROUP BY 1 ORDER BY 1""",
            hari_ini=hari_ini,
        )
        menu_harian = _baca(
            conn,
            f"""SELECT {TANGGAL} AS tanggal, d.id_menu, sum(d.jumlah)::int AS porsi, avg(d.harga_satuan)::float AS harga
                FROM detail_transaksi d JOIN transaksi t ON t.id_transaksi = d.id_transaksi
                WHERE {DIBAYAR} AND {TANGGAL} < :hari_ini GROUP BY 1, 2 ORDER BY 1, 2""",
            hari_ini=hari_ini,
        )
        # Semua menu, termasuk yang stoknya sedang habis: permintaannya tetap ada dan bahannya perlu direstok.
        menu = _baca(conn, 'SELECT id AS id_menu, name AS nama, price::float AS harga FROM "Cuisines" ORDER BY id')
        event = _baca(conn, "SELECT id_event, tanggal FROM event ORDER BY tanggal, id_event")
        resep = _baca(conn, "SELECT id_menu, id_bahan, jumlah_pakai::float AS jumlah_pakai FROM resep")
    for df, kolom in [(harian, ["transaksi", "pendapatan"]), (menu_harian, ["porsi", "harga"])]:
        if df.empty:
            for k in kolom:
                df[k] = pd.Series(dtype=float)
    return Data(harian=harian, menu_harian=menu_harian, menu=menu, event=event, resep=resep)


def simpan(eng: Engine, hasil: Hasil) -> datetime:
    """Semua hasil satu kali jalan disimpan dalam satu transaksi dengan cap waktu `dibuat_pada` yang sama."""
    dibuat = datetime.now(timezone.utc)
    stempel = {"dibuat_pada": dibuat, "createdAt": dibuat, "updatedAt": dibuat}
    with eng.begin() as conn:
        conn.execute(
            text(
                """INSERT INTO hasil_forecasting (id_event, tanggal_prediksi, perkiraan_transaksi, perkiraan_pendapatan, dibuat_pada, "createdAt", "updatedAt")
                   VALUES (:id_event, :tanggal, :perkiraan_transaksi, :perkiraan_pendapatan, :dibuat_pada, :createdAt, :updatedAt)"""
            ),
            [
                {
                    **baris,
                    "id_event": None if pd.isna(baris["id_event"]) else int(baris["id_event"]),  # pandas menyimpan None sebagai NaN
                    "perkiraan_transaksi": int(baris["perkiraan_transaksi"]),
                    "perkiraan_pendapatan": int(baris["perkiraan_pendapatan"]),
                    **stempel,
                }
                for baris in hasil.forecasting.to_dict("records")
            ],
        )
        # Id baris yang baru disimpan, dikenali dari cap waktunya, untuk menghubungkan kebutuhan bahan.
        tersimpan = conn.execute(
            text("SELECT tanggal_prediksi, id_forecast FROM hasil_forecasting WHERE dibuat_pada = :dibuat_pada"), {"dibuat_pada": dibuat}
        )
        id_forecast = {baris.tanggal_prediksi: baris.id_forecast for baris in tersimpan}
        bahan = [
            {"id_forecast": id_forecast[b["tanggal"]], "id_bahan": int(b["id_bahan"]), "perkiraan_kebutuhan": float(b["perkiraan_kebutuhan"]), **stempel}
            for b in hasil.forecast_bahan.to_dict("records")
        ]
        if bahan:
            conn.execute(
                text(
                    """INSERT INTO forecast_bahan (id_forecast, id_bahan, perkiraan_kebutuhan, "createdAt", "updatedAt")
                       VALUES (:id_forecast, :id_bahan, :perkiraan_kebutuhan, :createdAt, :updatedAt)"""
                ),
                bahan,
            )
        conn.execute(
            text(
                """INSERT INTO prediksi_menu (id_menu, periode_mulai, periode_selesai, perkiraan_porsi, dibuat_pada, "createdAt", "updatedAt")
                   VALUES (:id_menu, :periode_mulai, :periode_selesai, :perkiraan_porsi, :dibuat_pada, :createdAt, :updatedAt)"""
            ),
            [{**p, "id_menu": int(p["id_menu"]), "perkiraan_porsi": int(p["perkiraan_porsi"]), **stempel} for p in hasil.prediksi_menu.to_dict("records")],
        )
        conn.execute(
            text(
                """INSERT INTO evaluasi_model (model, algoritma, mae, rmse, mape, mape_pembanding, jumlah_latih, jumlah_uji, data_mulai, data_selesai, dibuat_pada, "createdAt", "updatedAt")
                   VALUES (:model, :algoritma, :mae, :rmse, :mape, :mape_pembanding, :jumlah_latih, :jumlah_uji, :data_mulai, :data_selesai, :dibuat_pada, :createdAt, :updatedAt)"""
            ),
            [
                {
                    **e,
                    "mape_pembanding": None if pd.isna(e.get("mape_pembanding")) else e.get("mape_pembanding"),
                    "data_mulai": hasil.data_mulai,
                    "data_selesai": hasil.data_selesai,
                    **stempel,
                }
                for e in hasil.evaluasi
            ],
        )
    return dibuat


def evaluasi_terbaru(eng: Engine) -> dict | None:
    with eng.connect() as conn:
        df = _baca(
            conn,
            """SELECT model, algoritma, mae::float AS mae, rmse::float AS rmse, mape::float AS mape, mape_pembanding::float AS mape_pembanding,
                      jumlah_latih, jumlah_uji, data_mulai, data_selesai, dibuat_pada
               FROM evaluasi_model WHERE dibuat_pada = (SELECT max(dibuat_pada) FROM evaluasi_model) ORDER BY id_evaluasi""",
        )
    if df.empty:
        return None
    return {
        "dibuat_pada": df["dibuat_pada"].iloc[0].isoformat(),
        "model": [
            {
                **r,
                "mape": None if pd.isna(r["mape"]) else r["mape"],
                "mape_pembanding": None if pd.isna(r["mape_pembanding"]) else r["mape_pembanding"],
                "data_mulai": str(r["data_mulai"]),
                "data_selesai": str(r["data_selesai"]),
            }
            for r in df.drop(columns="dibuat_pada").to_dict("records")
        ],
    }
