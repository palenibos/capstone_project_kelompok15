"""Service analitik Kosan Mantan Coffee (FastAPI).

POST /run      latih ulang model, simpan prediksi menu, forecasting, kebutuhan bahan, dan evaluasi
GET  /metrics  MAE, RMSE, MAPE dari data uji (20% data terakhir) hasil run terakhir
GET  /health   cek service hidup
"""
import hmac
import os
import threading
from datetime import date

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import OperationalError, SQLAlchemyError

from . import data as basis
from .konfigurasi import hari_ini_wib
from .pipeline import ALGORITMA_FORECAST, ALGORITMA_MENU, DataKurang, jalankan

app = FastAPI(title="Analitik Kosan Mantan Coffee", version="1.0.0")
_sedang_jalan = threading.Lock()


def wajib_token(authorization: str | None = Header(None)):
    """Bila ANALYTICS_TOKEN diisi (mis. saat di-hosting), /run dan /metrics hanya melayani pemanggil yang
    mengirim header Authorization: Bearer <ANALYTICS_TOKEN>, yaitu backend. Kosong = tanpa pemeriksaan."""
    token = os.getenv("ANALYTICS_TOKEN")
    if token and not hmac.compare_digest((authorization or "").encode(), f"Bearer {token}".encode()):
        raise HTTPException(401, "Token analitik tidak valid")


class PermintaanRun(BaseModel):
    hari_ini: date | None = Field(
        None, description="Hari pertama yang diprediksi (default hari ini WIB). Data dipakai sampai sehari sebelumnya."
    )
    hari_forecast: int = Field(30, ge=7, le=30, description="Lama forecasting penjualan (7-30 hari)")


@app.get("/health")
def health():
    return {"status": "ok", "algoritma": {"prediksi_menu": ALGORITMA_MENU, "forecasting": ALGORITMA_FORECAST}}


@app.post("/run", dependencies=[Depends(wajib_token)])
def run(permintaan: PermintaanRun | None = None):
    permintaan = permintaan or PermintaanRun()
    if not _sedang_jalan.acquire(blocking=False):
        raise HTTPException(409, "Model sedang diperbarui, coba lagi sebentar lagi")
    try:
        hari_ini = permintaan.hari_ini or hari_ini_wib()
        hasil = jalankan(basis.muat(basis.engine(), hari_ini), hari_ini, permintaan.hari_forecast)
        dibuat = basis.simpan(basis.engine(), hasil)
    except DataKurang as e:
        raise HTTPException(422, str(e)) from e
    except OperationalError as e:
        raise HTTPException(503, "Database tidak dapat dihubungi. Periksa koneksi PostgreSQL di backend/.env") from e
    except SQLAlchemyError as e:
        raise HTTPException(
            500, "Gagal membaca atau menyimpan data analitik. Pastikan migrasi backend sudah dijalankan (npx sequelize-cli db:migrate)."
        ) from e
    finally:
        _sedang_jalan.release()
    return {
        "message": "Model analitik diperbarui",
        "dibuat_pada": dibuat.isoformat(),
        "data": {"mulai": str(hasil.data_mulai), "selesai": str(hasil.data_selesai)},
        "jumlah": {
            "prediksi_menu": len(hasil.prediksi_menu),
            "forecasting": len(hasil.forecasting),
            "forecast_bahan": len(hasil.forecast_bahan),
        },
        "evaluasi": hasil.evaluasi,
    }


@app.get("/metrics", dependencies=[Depends(wajib_token)])
def metrics():
    try:
        hasil = basis.evaluasi_terbaru(basis.engine())
    except OperationalError as e:
        raise HTTPException(503, "Database tidak dapat dihubungi. Periksa koneksi PostgreSQL di backend/.env") from e
    if hasil is None:
        raise HTTPException(404, "Belum ada evaluasi model. Jalankan POST /run terlebih dahulu")
    return hasil
