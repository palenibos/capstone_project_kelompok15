import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Gift, Plus, Store } from "lucide-react";
import FotoMenu from "../components/customer/FotoMenu";
import TambahSheet from "../components/customer/TambahSheet";
import BarKeranjang from "../components/customer/BarKeranjang";
import { punyaOpsi } from "../components/customer/opsiMenu";
import { tambahKeKeranjang } from "../utils/keranjang";
import api from "../utils/axios";
import { ambilUser } from "../utils/auth";
import { formatRupiah } from "../utils/format";
import toast from "react-hot-toast";

const KATEGORI = ["Espresso Based", "Manual Brew", "Artisan Coffee & Non-Coffee", "Camilan"];

export default function Homepage() {
  const user = ambilUser();
  const [terlaris, setTerlaris] = useState([]);
  const [poin, setPoin] = useState(null);
  const [pilih, setPilih] = useState(null);

  useEffect(() => {
    let aktif = true;
    api.get("/menu/terlaris").then(({ data }) => aktif && setTerlaris(data)).catch(() => {});
    if (user?.role === "customer") {
      api.get("/me").then(({ data }) => aktif && setPoin(data.saldo_poin ?? 0)).catch(() => {});
    }
    return () => {
      aktif = false;
    };
  }, [user?.role]);

  const tambah = (m) => {
    const menu = { ...m, Category: { name: m.kategori } };
    if (punyaOpsi(menu)) return setPilih(menu);
    if (tambahKeKeranjang(menu, 1)) toast.success(`${m.name} masuk keranjang`);
    else toast.error(`Stok ${m.name} tidak cukup untuk ditambah lagi`);
  };

  const unggulan = terlaris[0];

  return (
    <div className="space-y-6 lg:grid lg:grid-cols-3 lg:gap-6 lg:space-y-0">
      <section className={`lg:self-center ${user?.role === "customer" ? "lg:col-span-2" : "lg:col-span-3"}`}>
        <p className="text-sm text-kmc-muted2">{user ? `Halo, ${(user.fullName || user.username).split(" ")[0]} 👋` : "Selamat datang 👋"}</p>
        <h1 className="text-2xl font-bold lg:text-4xl">Mau ngopi apa hari ini?</h1>
      </section>

      {user?.role === "customer" && (
        <section className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-kmc-acc to-kmc-acc2 p-4 text-kmc-on">
          <div>
            <p className="text-xs font-semibold opacity-80">Poin kamu</p>
            <p className="text-2xl font-extrabold">{poin ?? "…"} poin</p>
          </div>
          <Link to="/poin" className="flex items-center gap-1.5 rounded-xl bg-kmc-on px-3.5 py-2 text-xs font-bold text-kmc-acc">
            <Gift size={15} /> Tukar Poin
          </Link>
        </section>
      )}

      {unggulan && (
        <Link to={`/menu/${unggulan.id}`} className="relative block overflow-hidden rounded-3xl border border-kmc-border lg:col-span-2">
          <FotoMenu src={unggulan.imgUrl} alt={unggulan.name} className="h-44 w-full lg:h-80" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
          <div className="absolute bottom-0 p-4 lg:p-6">
            <span className="rounded-full bg-kmc-acc px-2.5 py-0.5 text-[10px] font-bold text-kmc-on">Favorit pelanggan</span>
            <p className="mt-2 text-lg font-bold lg:text-2xl">{unggulan.name}</p>
            <p className="text-sm text-kmc-muted">{formatRupiah(unggulan.price)} · pesan sekarang</p>
          </div>
        </Link>
      )}

      <section className={unggulan ? "" : "lg:col-span-3"}>
        <div className={`grid grid-cols-2 gap-2 lg:h-full lg:gap-4 ${unggulan ? "" : "lg:grid-cols-4"}`}>
          {KATEGORI.map((k) => (
            <Link key={k} to={`/menu?kategori=${encodeURIComponent(k)}`} className="flex items-center justify-center rounded-2xl border border-kmc-border bg-kmc-surface/70 px-2 py-3 text-center text-xs font-semibold hover:border-kmc-acc lg:py-6 lg:text-base">
              {k}
            </Link>
          ))}
        </div>
      </section>

      <section className="lg:col-span-3">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold lg:text-xl">Menu Terlaris Minggu Ini</h2>
          <Link to="/menu" className="flex items-center text-xs font-semibold text-kmc-acc lg:text-sm">
            Semua menu <ChevronRight size={14} />
          </Link>
        </div>
        <ol className="space-y-2.5 lg:grid lg:grid-cols-5 lg:gap-4 lg:space-y-0">
          {terlaris.map((m, i) => (
            <li key={m.id} className={`flex items-center gap-3 rounded-2xl border border-kmc-border bg-kmc-surface/70 p-2.5 lg:relative lg:flex-col lg:items-stretch lg:p-3 ${m.isAvailable ? "" : "opacity-55"}`}>
              <span className="w-5 text-center text-sm font-bold text-kmc-acc lg:absolute lg:top-5 lg:left-5 lg:z-10 lg:w-7 lg:rounded-full lg:bg-kmc-acc lg:leading-7 lg:text-kmc-on">{i + 1}</span>
              <Link to={`/menu/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3 lg:flex-col lg:items-stretch">
                <FotoMenu src={m.imgUrl} alt={m.name} className="size-14 shrink-0 rounded-xl lg:aspect-square lg:h-auto lg:w-full" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{m.name}</span>
                  <span className="block text-xs text-kmc-muted2">
                    {formatRupiah(m.price)} · {m.terjual} terjual
                  </span>
                </span>
              </Link>
              <button
                type="button"
                disabled={!m.isAvailable}
                onClick={() => tambah(m)}
                aria-label={`Tambah ${m.name} ke keranjang`}
                className="inline-flex size-9 items-center justify-center rounded-xl bg-kmc-acc text-kmc-on disabled:bg-kmc-surface2 disabled:text-kmc-muted2 cursor-pointer lg:w-full"
              >
                <Plus size={18} strokeWidth={2.6} />
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex items-start gap-3 rounded-2xl lg:col-span-3 border border-kmc-border bg-kmc-surface/60 p-4 text-sm text-kmc-muted">
        <Store size={20} className="mt-0.5 shrink-0 text-kmc-acc" />
        <p>
          Pesan dari HP, <span className="font-semibold text-white">bayar di kasir</span> dengan tunai, QRIS, atau debit. Tunjukkan nomor pesananmu ke kasir.
        </p>
      </section>

      {pilih && <TambahSheet menu={pilih} onTutup={() => setPilih(null)} />}
      <BarKeranjang />
    </div>
  );
}
