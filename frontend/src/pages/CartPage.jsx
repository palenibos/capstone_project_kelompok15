import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShoppingBag, Store, TicketPercent, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import FotoMenu from "../components/customer/FotoMenu";
import Stepper from "../components/customer/Stepper";
import Button from "../components/internal/Button";
import { hapusItem, hitungTotal, jumlahDiKeranjang, kosongkanKeranjang, ubahJumlah, useKeranjang } from "../utils/keranjang";
import api, { pesanError } from "../utils/axios";
import { ambilUser } from "../utils/auth";
import { formatRupiah } from "../utils/format";

const JENIS = [
  { value: "dine_in", label: "Makan di Tempat" },
  { value: "take_away", label: "Bawa Pulang" },
];

function bacaSesi(kunci) {
  try {
    return sessionStorage.getItem(kunci);
  } catch {
    return null;
  }
}

function tulisSesi(kunci, nilai) {
  try {
    if (nilai) sessionStorage.setItem(kunci, nilai);
    else sessionStorage.removeItem(kunci);
  } catch {
    // abaikan
  }
}

export default function CartPage() {
  const navigate = useNavigate();
  const items = useKeranjang();
  // Pilihan disimpan di sessionStorage agar tidak hilang saat customer diminta login dulu.
  const [jenis, setJenisState] = useState(() => bacaSesi("keranjang_jenis") || "dine_in");
  const [catatan, setCatatanState] = useState(() => bacaSesi("keranjang_catatan") || "");
  const setJenis = (v) => {
    setJenisState(v);
    tulisSesi("keranjang_jenis", v);
  };
  const setCatatan = (v) => {
    setCatatanState(v);
    tulisSesi("keranjang_catatan", v);
  };
  const [mengirim, setMengirim] = useState(false);
  const [sisa, setSisa] = useState({}); // id_menu -> sisa porsi (null = tidak dibatasi)
  const [voucherList, setVoucherList] = useState([]);
  const [kodeVoucher, setKodeVoucher] = useState("");
  const pengguna = ambilUser();
  const voucher = voucherList.find((v) => v.kode_voucher === kodeVoucher);
  const subtotalAwal = hitungTotal(items).subtotal;
  const potongan = voucher ? Math.min(voucher.nilai_potongan, subtotalAwal) : 0;
  const { pajak, total } = hitungTotal(items, potongan);

  // Voucher aktif milik customer (selain voucher event) untuk dipilih.
  useEffect(() => {
    if (pengguna?.role !== "customer") return;
    let aktif = true;
    api
      .get("/poin/voucher")
      .then(({ data }) => aktif && setVoucherList(data.filter((v) => v.status_penukaran === "aktif" && v.jenis_reward !== "event")))
      .catch(() => {});
    return () => {
      aktif = false;
    };
  }, [pengguna?.role]);

  // Sisa porsi terbaru agar jumlah di keranjang tidak melebihi stok.
  useEffect(() => {
    let aktif = true;
    api
      .get("/menu")
      .then(({ data }) => aktif && setSisa(Object.fromEntries(data.map((m) => [m.id, m.isAvailable ? m.sisa_porsi : 0]))))
      .catch(() => {});
    return () => {
      aktif = false;
    };
  }, []);

  // Batas untuk satu baris = sisa porsi dikurangi baris lain dengan menu yang sama.
  const maksBaris = (i) => {
    const s = sisa[i.id_menu];
    if (s === undefined || s === null) return 20;
    return Math.max(0, Math.min(20, s - (jumlahDiKeranjang(items, i.id_menu) - i.jumlah)));
  };
  const melebihi = items.some((i) => i.jumlah > maksBaris(i));

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <span className="inline-flex size-16 items-center justify-center rounded-3xl bg-kmc-acc/10 text-kmc-acc">
          <ShoppingBag size={30} />
        </span>
        <h1 className="text-lg font-semibold">Keranjang masih kosong</h1>
        <p className="text-sm text-kmc-muted2">Yuk pilih kopi favoritmu dulu.</p>
        <Link to="/menu" className="mt-2 rounded-xl bg-kmc-acc px-5 py-2.5 text-sm font-bold text-kmc-on">
          Lihat Menu
        </Link>
      </div>
    );
  }

  const konfirmasi = async () => {
    const user = ambilUser();
    if (!user) return navigate("/login?next=/keranjang");
    if (user.role !== "customer") return toast.error("Pemesanan lewat website hanya untuk akun customer");
    setMengirim(true);
    try {
      const { data } = await api.post("/pesanan", {
        jenis_pesanan: jenis,
        catatan: catatan.trim(),
        items: items.map((i) => ({ id_menu: i.id_menu, jumlah: i.jumlah, catatan_item: i.catatan_item })),
        kode_voucher: kodeVoucher || undefined,
      });
      kosongkanKeranjang();
      tulisSesi("keranjang_jenis", "");
      tulisSesi("keranjang_catatan", "");
      navigate(`/pesanan/${data.no_transaksi}`, { replace: true });
    } catch (e) {
      toast.error(pesanError(e, "Pesanan gagal dibuat"));
    } finally {
      setMengirim(false);
    }
  };

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-x-8 lg:gap-y-6 lg:space-y-0">
      <h1 className="text-xl font-bold lg:col-span-2 lg:text-3xl">Keranjang</h1>

      <div className="space-y-5">
        <ul className="space-y-2.5">
          {items.map((i) => (
            <li key={i.kunci} className="flex gap-3 rounded-2xl border border-kmc-border bg-kmc-surface/70 p-2.5">
              <FotoMenu src={i.imgUrl} alt={i.name} className="size-16 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{i.name}</p>
                    {i.catatan_item && <p className="text-xs text-kmc-muted2">{i.catatan_item}</p>}
                  </div>
                  <button type="button" onClick={() => hapusItem(i.kunci)} aria-label={`Hapus ${i.name}`} className="p-1 text-kmc-muted2 hover:text-kmc-danger cursor-pointer">
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <p className="text-sm font-bold">{formatRupiah(i.price * i.jumlah)}</p>
                  <Stepper nilai={i.jumlah} min={0} max={maksBaris(i)} onUbah={(n) => ubahJumlah(i.kunci, n)} label={i.name} />
                </div>
                {i.jumlah > maksBaris(i) && (
                  <p className="mt-1 text-xs text-kmc-danger">
                    {maksBaris(i) === 0 ? "Stok habis, hapus item ini" : `Stok tinggal ${maksBaris(i)} porsi, kurangi jumlahnya`}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>

        <section className="space-y-2">
          <p className="text-sm font-semibold">Jenis pesanan</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Jenis pesanan">
            {JENIS.map((j) => (
              <button
                key={j.value}
                type="button"
                role="radio"
                aria-checked={jenis === j.value}
                onClick={() => setJenis(j.value)}
                className={`rounded-xl border px-3 py-3 text-sm font-semibold transition cursor-pointer ${
                  jenis === j.value ? "border-kmc-acc bg-kmc-acc text-kmc-on" : "border-kmc-border text-kmc-muted hover:bg-kmc-surface2"
                }`}
              >
                {j.label}
              </button>
            ))}
          </div>
        </section>

        <label className="block space-y-2">
          <span className="text-sm font-semibold">Catatan untuk barista (opsional)</span>
          <textarea
            rows={2}
            maxLength={200}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="contoh: tanpa sedotan"
            className="w-full rounded-xl border border-kmc-border bg-kmc-surface/70 px-3.5 py-2.5 text-sm outline-none placeholder:text-kmc-muted2/70 focus:border-kmc-acc"
          />
        </label>
      </div>

      <div className="space-y-5 lg:sticky lg:top-24">
        <section className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <TicketPercent size={17} className="text-kmc-acc" /> Gunakan Voucher
          </p>
          {pengguna?.role !== "customer" ? (
            <p className="text-xs text-kmc-muted2">Masuk untuk memakai voucher hasil tukar poin.</p>
          ) : voucherList.length === 0 ? (
            <p className="text-xs text-kmc-muted2">
              Belum ada voucher aktif.{" "}
              <Link to="/poin/tukar" className="font-semibold text-kmc-acc">
                Tukar poin
              </Link>
            </p>
          ) : (
            <select
              value={kodeVoucher}
              onChange={(e) => setKodeVoucher(e.target.value)}
              aria-label="Pilih voucher"
              className="w-full rounded-xl border border-kmc-border bg-kmc-surface/70 px-3.5 py-3 text-sm text-white outline-none focus:border-kmc-acc"
            >
              <option value="">Tanpa voucher</option>
              {voucherList.map((v) => (
                <option key={v.kode_voucher} value={v.kode_voucher}>
                  {v.kode_voucher} · {v.nama_reward} (−{formatRupiah(v.nilai_potongan)})
                </option>
              ))}
            </select>
          )}
        </section>

        <section className="space-y-2 rounded-2xl border border-kmc-border bg-kmc-surface/70 p-4 text-sm">
          <div className="flex justify-between text-kmc-muted">
            <span>Subtotal</span>
            <span>{formatRupiah(subtotalAwal)}</span>
          </div>
          {potongan > 0 && (
            <div className="flex justify-between text-kmc-success">
              <span>Potongan voucher</span>
              <span>−{formatRupiah(potongan)}</span>
            </div>
          )}
          <div className="flex justify-between text-kmc-muted">
            <span>PBJT 10%</span>
            <span>{formatRupiah(pajak)}</span>
          </div>
          <div className="flex justify-between border-t border-kmc-border pt-2 text-base font-bold">
            <span>Total</span>
            <span className="text-kmc-acc">{formatRupiah(total)}</span>
          </div>
        </section>

        <p className="flex items-start gap-2 text-xs text-kmc-muted">
          <Store size={16} className="shrink-0 text-kmc-acc" /> Bayar di kasir (tunai, QRIS, atau debit) setelah pesanan dikonfirmasi.
        </p>

        {melebihi && <p className="text-center text-xs text-kmc-danger">Sesuaikan jumlah yang melebihi stok sebelum memesan.</p>}
        <Button className="w-full py-3.5" onClick={konfirmasi} disabled={mengirim || melebihi}>
          {mengirim ? "Mengirim pesanan…" : `Konfirmasi Pesanan · ${formatRupiah(total)}`}
        </Button>
      </div>
    </div>
  );
}
