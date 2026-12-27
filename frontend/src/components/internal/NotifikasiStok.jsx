import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Bell } from "lucide-react";
import Badge from "./Badge";
import api from "../../utils/axios";
import { formatAngka } from "../../utils/format";

// Lonceng di header admin: bahan yang stoknya habis atau sudah di batas minimum.
// Dimuat ulang setiap berpindah halaman dan setiap kali dibuka.
export default function NotifikasiStok() {
  const { pathname } = useLocation();
  const [bahan, setBahan] = useState([]);
  const [buka, setBuka] = useState(false);
  const wadah = useRef(null);

  useEffect(() => {
    let aktif = true;
    api.get("/notifikasi/stok").then(({ data }) => aktif && setBahan(data)).catch(() => {});
    return () => {
      aktif = false;
    };
  }, [pathname, buka]);

  useEffect(() => {
    if (!buka) return;
    const klikLuar = (e) => !wadah.current?.contains(e.target) && setBuka(false);
    const tombol = (e) => e.key === "Escape" && setBuka(false);
    document.addEventListener("mousedown", klikLuar);
    document.addEventListener("keydown", tombol);
    return () => {
      document.removeEventListener("mousedown", klikLuar);
      document.removeEventListener("keydown", tombol);
    };
  }, [buka]);

  return (
    <div className="relative" ref={wadah}>
      <button
        type="button"
        onClick={() => setBuka((b) => !b)}
        aria-label={bahan.length ? `Notifikasi stok: ${bahan.length} bahan perlu perhatian` : "Notifikasi stok"}
        aria-expanded={buka}
        className="relative inline-flex size-9 items-center justify-center rounded-xl border border-kmc-border bg-kmc-surface text-kmc-muted transition hover:border-kmc-acc hover:text-kmc-acc cursor-pointer"
      >
        <Bell size={18} />
        {bahan.length > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] rounded-full bg-kmc-red px-1 text-center text-[10px] leading-[18px] font-bold text-white">{bahan.length}</span>
        )}
      </button>
      {buka && (
        <div className="fixed inset-x-4 top-[72px] z-50 rounded-2xl border border-kmc-border bg-kmc-surface p-4 shadow-2xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-white">Notifikasi Stok</p>
            <Badge variant={bahan.length ? "danger" : "success"}>{bahan.length ? `${bahan.length} bahan` : "Aman"}</Badge>
          </div>
          {bahan.length === 0 ? (
            <p className="py-3 text-center text-xs text-kmc-muted2">Semua bahan baku di atas batas minimum.</p>
          ) : (
            <ul className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {bahan.map((b) => (
                <li key={b.id_bahan} className="flex items-center justify-between gap-2 rounded-xl bg-kmc-bg2/60 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{b.nama_bahan}</p>
                    <p className="text-kmc-muted2">
                      Sisa {formatAngka(b.stok_saat_ini)} / min. {formatAngka(b.stok_minimum)} {b.satuan}
                    </p>
                  </div>
                  <Badge variant={b.status === "habis" ? "danger" : "warning"}>{b.status === "habis" ? "Habis" : "Menipis"}</Badge>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/admin/stok"
            onClick={() => setBuka(false)}
            className="mt-3 block w-full rounded-xl bg-kmc-acc py-2 text-center text-xs font-bold text-kmc-on transition hover:brightness-105"
          >
            Buka Stok Bahan
          </Link>
        </div>
      )}
    </div>
  );
}
