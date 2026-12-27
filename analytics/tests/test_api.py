from datetime import date, datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError, ProgrammingError

from app import data as basis
from app import main
from tests.conftest import HARI_INI, data_buatan

klien = TestClient(main.app)
DIBUAT = datetime(2026, 12, 1, 16, 30, tzinfo=timezone.utc)


@pytest.fixture
def db_palsu(monkeypatch):
    tersimpan = {}
    monkeypatch.setattr(basis, "engine", lambda: "engine-palsu")
    monkeypatch.setattr(basis, "muat", lambda eng, hari_ini: tersimpan.setdefault("muat", (eng, hari_ini)) and data_buatan())

    def simpan(eng, hasil):
        tersimpan["hasil"] = hasil
        return DIBUAT

    monkeypatch.setattr(basis, "simpan", simpan)
    return tersimpan


def test_health():
    assert klien.get("/health").json()["algoritma"] == {"prediksi_menu": "Regresi Linear", "forecasting": "Random Forest"}


def test_run_melatih_dan_menyimpan(db_palsu):
    res = klien.post("/run", json={"hari_ini": str(HARI_INI)})
    assert res.status_code == 200
    body = res.json()
    assert body["dibuat_pada"] == DIBUAT.isoformat()
    assert body["jumlah"] == {"prediksi_menu": 4, "forecasting": 30, "forecast_bahan": 90}
    assert [e["model"] for e in body["evaluasi"]] == ["prediksi_menu", "forecast_transaksi", "forecast_pendapatan"]
    assert db_palsu["muat"] == ("engine-palsu", HARI_INI)


def test_run_tanpa_body_memakai_hari_ini_wib(db_palsu, monkeypatch):
    monkeypatch.setattr(main, "hari_ini_wib", lambda: HARI_INI)
    assert klien.post("/run").status_code == 200
    assert db_palsu["muat"][1] == HARI_INI


def test_run_7_hari(db_palsu):
    assert klien.post("/run", json={"hari_ini": str(HARI_INI), "hari_forecast": 7}).json()["jumlah"]["forecasting"] == 7
    assert klien.post("/run", json={"hari_forecast": 31}).status_code == 422


def test_run_data_kurang(monkeypatch):
    monkeypatch.setattr(basis, "engine", lambda: None)
    monkeypatch.setattr(basis, "muat", lambda eng, hari_ini: data_buatan(hari=20))
    res = klien.post("/run", json={"hari_ini": str(HARI_INI)})
    assert res.status_code == 422
    assert res.json()["detail"] == "Data transaksi belum cukup untuk melatih model: butuh minimal 70 hari, baru ada 20 hari."


def test_run_database_mati(monkeypatch):
    def gagal(*_):
        raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    monkeypatch.setattr(basis, "engine", lambda: None)
    monkeypatch.setattr(basis, "muat", gagal)
    res = klien.post("/run", json={})
    assert (res.status_code, res.json()["detail"]) == (503, "Database tidak dapat dihubungi. Periksa koneksi PostgreSQL di backend/.env")


def test_run_ditolak_bila_masih_berjalan(db_palsu):
    main._sedang_jalan.acquire()
    try:
        res = klien.post("/run", json={})
        assert (res.status_code, res.json()["detail"]) == (409, "Model sedang diperbarui, coba lagi sebentar lagi")
    finally:
        main._sedang_jalan.release()
    assert klien.post("/run", json={"hari_ini": str(HARI_INI)}).status_code == 200


def test_metrics(monkeypatch):
    monkeypatch.setattr(basis, "engine", lambda: None)
    monkeypatch.setattr(basis, "evaluasi_terbaru", lambda eng: None)
    assert klien.get("/metrics").status_code == 404
    isi = {"dibuat_pada": DIBUAT.isoformat(), "model": [{"model": "forecast_transaksi", "mae": 9.1, "rmse": 11.2, "mape": 6.8}]}
    monkeypatch.setattr(basis, "evaluasi_terbaru", lambda eng: isi)
    assert klien.get("/metrics").json() == isi


def test_run_galat_database_lain_diberi_pesan(monkeypatch):
    def gagal(*_):
        raise ProgrammingError("SELECT 1", {}, Exception('relation "evaluasi_model" does not exist'))

    monkeypatch.setattr(basis, "engine", lambda: None)
    monkeypatch.setattr(basis, "muat", gagal)
    res = klien.post("/run", json={})
    assert res.status_code == 500
    assert "migrasi" in res.json()["detail"]


def test_token_analitik_wajib_bila_diisi(db_palsu, monkeypatch):
    monkeypatch.setenv("ANALYTICS_TOKEN", "rahasia-uji")
    body = {"hari_ini": str(HARI_INI)}
    assert klien.post("/run", json=body).status_code == 401
    assert klien.post("/run", json=body, headers={"Authorization": "Bearer salah"}).status_code == 401
    assert klien.get("/metrics").status_code == 401
    assert "hasil" not in db_palsu  # tidak ada yang dilatih atau disimpan
    assert klien.post("/run", json=body, headers={"Authorization": "Bearer rahasia-uji"}).status_code == 200
    assert klien.get("/health").status_code == 200  # cek hidup tetap terbuka


def test_tanpa_token_analitik_tidak_diperiksa(db_palsu, monkeypatch):
    monkeypatch.delenv("ANALYTICS_TOKEN", raising=False)
    assert klien.post("/run", json={"hari_ini": str(HARI_INI)}).status_code == 200
