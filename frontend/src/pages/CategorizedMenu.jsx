import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Heart, Search } from "lucide-react";
import toast from "react-hot-toast";
import MenuCard from "../components/customer/MenuCard";
import TambahSheet from "../components/customer/TambahSheet";
import BarKeranjang from "../components/customer/BarKeranjang";
import { punyaOpsi } from "../components/customer/opsiMenu";
import { tambahKeKeranjang } from "../utils/keranjang";
import api from "../utils/axios";

function bacaFavorit() {
  try {
    const v = JSON.parse(localStorage.getItem("favorites"));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

// Daftar menu: cari, filter kategori, favorit, grid 2 kolom (4 kolom di desktop).
export default function CategorizedMenu() {
  const [params, setParams] = useSearchParams();
  const [menu, setMenu] = useState([]);
  const [kategori, setKategori] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [cari, setCari] = useState("");
  const [favorit, setFavorit] = useState(bacaFavorit);
  const [pilih, setPilih] = useState(null);
  const aktif = params.get("kategori") || "Semua";

  useEffect(() => {
    let hidup = true;
    Promise.all([api.get("/menu"), api.get("/categories")])
      .then(([m, k]) => {
        if (!hidup) return;
        setMenu(m.data);
        setKategori(k.data.map((c) => c.name));
      })
      .catch(() => hidup && toast.error("Menu tidak dapat dimuat. Coba muat ulang."))
      .finally(() => hidup && setMemuat(false));
    return () => {
      hidup = false;
    };
  }, []);

  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return menu.filter(
      (m) =>
        (aktif === "Semua" || (aktif === "Favorit" ? favorit.includes(m.id) : m.Category?.name === aktif)) &&
        (!kata || m.name.toLowerCase().includes(kata))
    );
  }, [menu, aktif, cari, favorit]);

  const ubahFavorit = (id) => {
    const baru = favorit.includes(id) ? favorit.filter((x) => x !== id) : [...favorit, id];
    setFavorit(baru);
    try {
      localStorage.setItem("favorites", JSON.stringify(baru));
    } catch {
      // abaikan
    }
  };

  const tambah = (m) => {
    if (punyaOpsi(m)) return setPilih(m);
    if (tambahKeKeranjang(m, 1)) toast.success(`${m.name} masuk keranjang`);
    else toast.error(`Stok ${m.name} di keranjang sudah maksimal`);
  };

  const chip = (nama) => (
    <button
      key={nama}
      type="button"
      onClick={() => setParams(nama === "Semua" ? {} : { kategori: nama }, { replace: true })}
      aria-pressed={aktif === nama}
      className={`flex shrink-0 items-center gap-1 rounded-full px-4 py-2 text-xs font-semibold transition cursor-pointer ${
        aktif === nama ? "bg-kmc-acc text-kmc-on" : "border border-kmc-border text-kmc-muted"
      }`}
    >
      {nama === "Favorit" && <Heart size={13} />}
      {nama}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="space-y-4 lg:flex lg:items-center lg:justify-between lg:space-y-0">
        <h1 className="text-xl font-bold lg:text-3xl">Menu</h1>
        <label className="relative block lg:w-96">
          <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-kmc-muted2" />
          <input
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari americano, v60, churros…"
            aria-label="Cari menu"
            className="w-full rounded-2xl border border-kmc-border bg-kmc-surface/70 py-3 pr-4 pl-10 text-sm outline-none placeholder:text-kmc-muted2/70 focus:border-kmc-acc"
          />
        </label>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">{["Semua", ...kategori, "Favorit"].map(chip)}</div>

      {memuat ? (
        <p className="py-12 text-center text-sm text-kmc-muted2">Memuat menu…</p>
      ) : tampil.length === 0 ? (
        <p className="py-12 text-center text-sm text-kmc-muted2">{aktif === "Favorit" ? "Belum ada menu favorit. Ketuk ikon hati di menu." : "Menu tidak ditemukan."}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
          {tampil.map((m) => (
            <MenuCard key={m.id} menu={m} favorit={favorit.includes(m.id)} onFavorit={ubahFavorit} onTambah={tambah} />
          ))}
        </div>
      )}

      {pilih && <TambahSheet menu={pilih} onTutup={() => setPilih(null)} />}
      <BarKeranjang />
    </div>
  );
}
