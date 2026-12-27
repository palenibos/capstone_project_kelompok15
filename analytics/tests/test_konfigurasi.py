from app.konfigurasi import url_database


def test_database_url_postgres_diarahkan_ke_psycopg2(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgres://u:p@contoh.neon.tech/neondb?sslmode=require")
    assert url_database() == "postgresql+psycopg2://u:p@contoh.neon.tech/neondb?sslmode=require"


def test_database_url_postgresql_diarahkan_ke_psycopg2(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@contoh.neon.tech/neondb?sslmode=require&channel_binding=require")
    assert url_database() == "postgresql+psycopg2://u:p@contoh.neon.tech/neondb?sslmode=require&channel_binding=require"


def test_database_url_dengan_driver_tidak_diubah(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg2://u:p@localhost:5432/kosan")
    assert url_database() == "postgresql+psycopg2://u:p@localhost:5432/kosan"


def test_nama_database_khusus_tetap_memakai_db_lokal(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@contoh.neon.tech/neondb")
    assert url_database("kosan_uji").database == "kosan_uji"
