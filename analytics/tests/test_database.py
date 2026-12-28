"""Tes integrasi simpan/baca ke PostgreSQL memakai database tes backend (<DB_NAME>_test).

Database tes dibuat oleh `npm test` di backend. Bila belum ada, tes ini dilewati.
"""
import os
from datetime import timedelta

import pandas as pd
import psycopg2.extensions
import pytest
from sqlalchemy import event, text
from sqlalchemy.exc import OperationalError

from app import data as basis
from app.pipeline import jalankan
from tests.conftest import HARI_INI, data_buatan


@pytest.fixture(scope="module")
def eng():
    e = basis.engine(os.getenv("DB_NAME", "kosan_mantan_db") + "_test")
    try:
        with e.connect() as c:
            c.execute(text("SELECT 1 FROM evaluasi_model LIMIT 1"))
    except Exception as err:  # noqa: BLE001
        pytest.skip(f"database tes backend belum siap ({type(err).__name__}); jalankan `npm test` di backend dulu")
    return e


def _hasil_untuk(eng):
    """Hasil model dari data buatan, dengan id menu, bahan, dan event yang ada di database tes."""
    with eng.connect() as c:
        menu = [r[0] for r in c.execute(text('SELECT id FROM "Cuisines" ORDER BY id LIMIT 4'))]
        bahan = [r[0] for r in c.execute(text("SELECT id_bahan FROM bahan_baku ORDER BY id_bahan LIMIT 3"))]
        id_event = c.execute(text("SELECT id_event FROM event ORDER BY id_event LIMIT 1")).scalar_one()
    data = data_buatan()
    data.menu["id_menu"] = menu
    data.menu_harian["id_menu"] = data.menu_harian["id_menu"].map(dict(zip([1, 2, 3, 4], menu)))
    data.resep["id_menu"] = data.resep["id_menu"].map(dict(zip([1, 2, 3, 4], menu)))
    data.resep["id_bahan"] = data.resep["id_bahan"].map(dict(zip([10, 11, 12], bahan)))
    data.event["id_event"] = id_event  # semua hari event menunjuk satu event yang ada di DB
    return jalankan(data, HARI_INI), menu


def _hapus(eng, dibuat):
    with eng.begin() as c:
        for tabel in ["hasil_forecasting", "prediksi_menu", "evaluasi_model"]:
            c.execute(text(f"DELETE FROM {tabel} WHERE dibuat_pada = :d"), {"d": dibuat})


def test_simpan_lalu_baca(eng):
    hasil, menu = _hasil_untuk(eng)
    dibuat = basis.simpan(eng, hasil)
    try:
        with eng.connect() as c:
            baca = lambda sql: pd.DataFrame(c.execute(text(sql), {"d": dibuat}).mappings().all())  # noqa: E731
            f = baca("SELECT * FROM hasil_forecasting WHERE dibuat_pada = :d ORDER BY tanggal_prediksi")
            p = baca("SELECT * FROM prediksi_menu WHERE dibuat_pada = :d")
            b = baca("SELECT fb.* FROM forecast_bahan fb JOIN hasil_forecasting f USING (id_forecast) WHERE f.dibuat_pada = :d")
        assert len(f) == 30 and list(f["tanggal_prediksi"]) == [HARI_INI + timedelta(days=i) for i in range(30)]
        assert f["id_event"].notna().sum() == 1 and f["id_event"].isna().sum() == 29
        assert sorted(p["id_menu"]) == sorted(menu) and (p["periode_mulai"] == HARI_INI).all()
        assert len(b) == len(hasil.forecast_bahan)
        # Setiap kebutuhan bahan menempel pada tanggal forecasting yang benar, bukan sekadar jumlahnya sama.
        tanggal = dict(zip(f["id_forecast"], f["tanggal_prediksi"]))
        tersimpan = sorted((tanggal[r.id_forecast], r.id_bahan, float(r.perkiraan_kebutuhan)) for r in b.itertuples())
        diminta = sorted((r.tanggal, r.id_bahan, float(r.perkiraan_kebutuhan)) for r in hasil.forecast_bahan.itertuples())
        assert [x[:2] for x in tersimpan] == [x[:2] for x in diminta]
        assert [x[2] for x in tersimpan] == pytest.approx([x[2] for x in diminta], abs=0.01)
        terbaru = basis.evaluasi_terbaru(eng)
        assert pd.Timestamp(terbaru["dibuat_pada"]) == pd.Timestamp(dibuat)
        assert [m["model"] for m in terbaru["model"]] == ["prediksi_menu", "forecast_transaksi", "forecast_pendapatan"]
        assert terbaru["model"][0]["data_selesai"] == str(hasil.data_selesai)
    finally:
        _hapus(eng, dibuat)


def test_simpan_hemat_bolak_balik_ke_database(eng):
    """Database online berjauhan dari service: menyimpan ratusan baris satu per satu memakan waktu menitan."""
    hasil, _ = _hasil_untuk(eng)
    kiriman = []

    class Penghitung(psycopg2.extensions.cursor):
        def execute(self, sql, param=None):
            kiriman.append(1)
            return super().execute(sql, param)

        def executemany(self, sql, daftar):  # psycopg2 mengirim satu perintah per baris
            daftar = list(daftar)
            kiriman.extend([1] * len(daftar))
            return super().executemany(sql, daftar)

    def pasang(dbapi, _catatan):
        dbapi.cursor_factory = Penghitung

    event.listen(eng, "connect", pasang)
    eng.dispose()  # koneksi baru memakai penghitung
    try:
        with eng.connect():
            pass
        kiriman.clear()
        dibuat = basis.simpan(eng, hasil)
        jumlah = len(kiriman)
    finally:
        event.remove(eng, "connect", pasang)
        eng.dispose()
    _hapus(eng, dibuat)
    baris = len(hasil.forecasting) + len(hasil.forecast_bahan) + len(hasil.prediksi_menu) + len(hasil.evaluasi)
    assert baris > 100
    assert jumlah <= 10, f"{baris} baris dikirim dalam {jumlah} kali bolak-balik"


def test_muat_hanya_transaksi_dibayar_sebelum_hari_ini(eng):
    with eng.connect() as c:
        hari_ini = c.execute(text("SELECT max((tanggal_waktu AT TIME ZONE 'Asia/Jakarta')::date) FROM transaksi")).scalar_one()
        harap = c.execute(
            text(
                """SELECT count(*) FROM transaksi WHERE status_pesanan IN ('diproses','siap_diambil','selesai')
                   AND (tanggal_waktu AT TIME ZONE 'Asia/Jakarta')::date < :h"""
            ),
            {"h": hari_ini},
        ).scalar_one()
    data = basis.muat(eng, hari_ini)
    assert data.harian["transaksi"].sum() == harap
    assert data.harian["tanggal"].max() < hari_ini
    assert set(data.menu_harian["id_menu"]) <= set(data.menu["id_menu"])
    assert len(data.event) == 8 and not data.resep.empty


def test_muat_menyertakan_menu_yang_sedang_habis(eng):
    """Menu yang stok bahannya habis (isAvailable false) tetap diprediksi agar bahannya masuk daftar restok."""
    with eng.begin() as c:
        id_menu = c.execute(text('SELECT min(id) FROM "Cuisines"')).scalar_one()
        c.execute(text('UPDATE "Cuisines" SET "isAvailable" = false WHERE id = :i'), {"i": id_menu})
    try:
        data = basis.muat(eng, HARI_INI)
        assert id_menu in set(data.menu["id_menu"])
    finally:
        with eng.begin() as c:
            c.execute(text('UPDATE "Cuisines" SET "isAvailable" = true WHERE id = :i'), {"i": id_menu})
