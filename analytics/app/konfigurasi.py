"""Konfigurasi service analitik.

Koneksi database dibaca dari analytics/.env, lalu dari backend/.env sebagai cadangan,
sehingga cukup mengisi koneksi PostgreSQL sekali di backend.
"""
import os
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy.engine import URL

AKAR = Path(__file__).resolve().parents[1]
load_dotenv(AKAR / ".env")
load_dotenv(AKAR.parent / "backend" / ".env")

WIB = timezone(timedelta(hours=7))  # tanpa tzdata agar jalan juga di Windows


def hari_ini_wib() -> date:
    return datetime.now(WIB).date()


def url_database(nama_database: str | None = None) -> URL | str:
    if os.getenv("DATABASE_URL") and not nama_database:
        return os.environ["DATABASE_URL"]
    return URL.create(
        "postgresql+psycopg2",
        username=os.getenv("DB_USERNAME", "postgres"),
        password=os.getenv("DB_PASSWORD") or None,
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "5432")),
        database=nama_database or os.getenv("DB_NAME", "kosan_mantan_db"),
    )
