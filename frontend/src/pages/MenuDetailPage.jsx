import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Store } from "lucide-react";
import toast from "react-hot-toast";
import FotoMenu from "../components/customer/FotoMenu";
import PilihOpsi from "../components/customer/PilihOpsi";
import Stepper from "../components/customer/Stepper";
import Button from "../components/internal/Button";
import { catatanOpsi, punyaOpsi } from "../components/customer/opsiMenu";
import { tambahKeKeranjang } from "../utils/keranjang";
import api from "../utils/axios";
import { formatRupiah } from "../utils/format";

export default function MenuDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(null);
  const [gagal, setGagal] = useState(false);
  const [opsi, setOpsi] = useState({ suhu: "Dingin", gula: "Gula normal" });
  const [jumlah, setJumlah] = useState(1);

  useEffect(() => {
    let aktif = true;
    api.get(`/menu/${id}`).then(({ data }) => aktif && setMenu(data)).catch(() => aktif && setGagal(true));
    return () => {
      aktif = false;
    };
  }, [id]);

  if (gagal) return <p className="py-16 text-center text-sm text-kmc-muted2">Menu tidak ditemukan.</p>;
  if (!menu) return <p className="py-16 text-center text-sm text-kmc-muted2">Memuat…</p>;

  const adaOpsi = punyaOpsi(menu);
  const tambah = () => {
    tambahKeKeranjang(menu, jumlah, adaOpsi ? catatanOpsi(opsi) : "");
    toast.success(`${jumlah}× ${menu.name} masuk keranjang`);
    navigate(-1);
  };

  return (
    <div className="space-y-5">
      <div className="relative -mx-4 -mt-4">
        <FotoMenu src={menu.imgUrl} alt={menu.name} className="aspect-[4/3] w-full" />
        <button type="button" onClick={() => navigate(-1)} aria-label="Kembali" className="absolute top-3 left-3 inline-flex size-10 items-center justify-center rounded-full bg-black/50 backdrop-blur cursor-pointer">
          <ArrowLeft size={20} />
        </button>
        {!menu.isAvailable && <span className="absolute top-4 right-4 rounded-full bg-kmc-danger px-3 py-1 text-xs font-bold">Habis</span>}
      </div>

      <section>
        <p className="text-xs font-semibold tracking-wider text-kmc-acc uppercase">{menu.Category?.name}</p>
        <h1 className="mt-1 text-2xl font-bold">{menu.name}</h1>
        <p className="mt-1 text-lg font-bold text-kmc-acc">{formatRupiah(menu.price)}</p>
        <p className="mt-3 text-sm leading-relaxed text-kmc-muted">{menu.description}</p>
      </section>

      {adaOpsi && <PilihOpsi nilai={opsi} onUbah={setOpsi} />}

      <div className="flex items-center justify-between">
        <span className="text-sm text-kmc-muted">Jumlah</span>
        <Stepper nilai={jumlah} onUbah={(n) => setJumlah(Math.max(1, n))} label={menu.name} />
      </div>

      <p className="flex items-center gap-2 rounded-2xl border border-kmc-border bg-kmc-surface/60 p-3 text-xs text-kmc-muted">
        <Store size={16} className="shrink-0 text-kmc-acc" /> Pembayaran dilakukan di kasir setelah pesanan dikonfirmasi.
      </p>

      <Button className="w-full py-3.5" disabled={!menu.isAvailable} onClick={tambah}>
        {menu.isAvailable ? `Tambah ke Keranjang · ${formatRupiah(menu.price * jumlah)}` : "Menu sedang habis"}
      </Button>
    </div>
  );
}
