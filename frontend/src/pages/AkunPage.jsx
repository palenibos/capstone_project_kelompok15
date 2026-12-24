import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, LogOut, ReceiptText, TicketPercent } from "lucide-react";
import Avatar from "../components/internal/Avatar";
import Badge from "../components/internal/Badge";
import api from "../utils/axios";
import { ambilUser, berandaUntuk, hapusSesi, LABEL_ROLE } from "../utils/auth";
import { kosongkanKeranjang } from "../utils/keranjang";
import { formatRupiah, formatWaktu } from "../utils/format";

const STATUS = {
  menunggu_pembayaran: ["warning", "Menunggu pembayaran"],
  diproses: ["neutral", "Diproses"],
  siap_diambil: ["success", "Siap diambil"],
  selesai: ["success", "Selesai"],
  batal: ["danger", "Batal"],
};

export default function AkunPage() {
  const navigate = useNavigate();
  const user = ambilUser();
  const [profil, setProfil] = useState(null);
  const [pesanan, setPesanan] = useState([]);
  const [voucher, setVoucher] = useState([]);

  useEffect(() => {
    if (user?.role !== "customer") return;
    let aktif = true;
    Promise.all([api.get("/me"), api.get("/pesanan/saya"), api.get("/poin/voucher")])
      .then(([a, b, c]) => {
        if (!aktif) return;
        setProfil(a.data);
        setPesanan(b.data);
        setVoucher(c.data);
      })
      .catch(() => {});
    return () => {
      aktif = false;
    };
  }, [user?.role]);

  if (!user) {
    return (
      <div className="space-y-4 py-10 text-center lg:mx-auto lg:max-w-md">
        <h1 className="text-xl font-bold">Akun</h1>
        <p className="text-sm text-kmc-muted2">Masuk untuk memesan, melihat riwayat pesanan, dan mengumpulkan poin.</p>
        <div className="grid grid-cols-2 gap-2">
          <Link to="/login?next=/akun" className="rounded-xl bg-kmc-acc py-3 text-sm font-bold text-kmc-on">
            Masuk
          </Link>
          <Link to="/daftar" className="rounded-xl border border-kmc-border py-3 text-sm font-semibold text-kmc-muted">
            Daftar
          </Link>
        </div>
      </div>
    );
  }

  // Keranjang, catatan, dan favorit ikut dihapus agar customer berikutnya di perangkat yang sama mulai dari kosong.
  const keluar = () => {
    hapusSesi();
    kosongkanKeranjang();
    try {
      ["keranjang_catatan", "keranjang_jenis"].forEach((k) => sessionStorage.removeItem(k));
      localStorage.removeItem("favorites");
    } catch {
      // penyimpanan diblokir: tidak ada yang perlu dihapus
    }
    navigate("/login", { replace: true });
  };

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-4 lg:space-y-0">
      <section className="flex items-center gap-3 rounded-2xl border border-kmc-border bg-kmc-surface/70 p-4">
        <Avatar nama={user.fullName || user.username} size={52} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{user.fullName || user.username}</p>
          <p className="truncate text-xs text-kmc-muted2">{user.email}</p>
          {profil?.no_hp && <p className="text-xs text-kmc-muted2">{profil.no_hp}</p>}
        </div>
      </section>

      {user.role !== "customer" ? (
        <Link to={berandaUntuk(user.role)} className="flex items-center justify-between rounded-2xl bg-kmc-acc px-4 py-3 text-sm font-bold text-kmc-on lg:col-start-2 lg:row-span-2 lg:row-start-1">
          Buka halaman {LABEL_ROLE[user.role]} <ChevronRight size={18} />
        </Link>
      ) : (
        <div className="space-y-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:space-y-8">
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">
              <TicketPercent size={18} className="text-kmc-acc" /> Voucher Saya
            </h2>
            {voucher.length === 0 ? (
              <p className="text-sm text-kmc-muted2">
                Belum punya voucher.{" "}
                <Link to="/poin/tukar" className="font-semibold text-kmc-acc">
                  Tukar poin
                </Link>
              </p>
            ) : (
              <ul className="space-y-2 lg:grid lg:gap-3 lg:space-y-0 xl:grid-cols-2">
                {voucher.slice(0, 8).map((v) => (
                  <li key={v.kode_voucher} className={`flex items-center justify-between gap-3 rounded-2xl border border-kmc-border bg-kmc-surface/70 p-3 ${v.status_penukaran === "aktif" ? "" : "opacity-60"}`}>
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-bold tracking-wider text-kmc-acc">{v.kode_voucher}</p>
                      <p className="truncate text-xs text-kmc-muted2">{v.nama_reward}</p>
                    </div>
                    <Badge variant={v.status_penukaran === "aktif" ? "success" : v.status_penukaran === "terpakai" ? "neutral" : "danger"}>
                      {v.status_penukaran === "aktif" ? "Aktif" : v.status_penukaran === "terpakai" ? "Terpakai" : "Kedaluwarsa"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">
              <ReceiptText size={18} className="text-kmc-acc" /> Riwayat Pesanan
            </h2>
            {pesanan.length === 0 ? (
              <p className="text-sm text-kmc-muted2">Belum ada pesanan.</p>
            ) : (
              <ul className="space-y-2 lg:grid lg:gap-3 lg:space-y-0 xl:grid-cols-2">
                {pesanan.slice(0, 10).map((p) => (
                  <li key={p.id_transaksi}>
                    <Link to={`/pesanan/${p.no_transaksi}`} className="flex items-center justify-between gap-3 rounded-2xl border border-kmc-border bg-kmc-surface/70 p-3 lg:h-full">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{p.no_transaksi}</p>
                        <p className="text-xs text-kmc-muted2">
                          {formatWaktu(p.tanggal_waktu)} · {formatRupiah(p.total)}
                        </p>
                      </div>
                      <Badge variant={STATUS[p.status_pesanan][0]}>{STATUS[p.status_pesanan][1]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <button type="button" onClick={keluar} className="flex w-full items-center justify-center gap-2 rounded-xl border border-kmc-border py-3 text-sm font-semibold text-kmc-muted hover:text-kmc-danger cursor-pointer">
        <LogOut size={16} /> Keluar
      </button>
    </div>
  );
}
