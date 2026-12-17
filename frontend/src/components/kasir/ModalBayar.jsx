import { useRef, useState } from "react";
import { Banknote, CreditCard, QrCode } from "lucide-react";
import Modal from "../internal/Modal";
import Button from "../internal/Button";
import { formatRupiah } from "../../utils/format";

const METODE = [
  { value: "tunai", label: "Tunai", icon: Banknote },
  { value: "qris", label: "QRIS", icon: QrCode },
  { value: "debit", label: "Debit", icon: CreditCard },
];

function GambarQris() {
  const [gagal, setGagal] = useState(false);
  if (!gagal) return <img src="/qris.png" alt="QRIS Kosan Mantan Coffee" onError={() => setGagal(true)} className="mx-auto size-48 rounded-xl bg-white p-2" />;
  // Placeholder sampai gambar QRIS asli disimpan di frontend/public/qris.png
  return (
    <div className="mx-auto flex size-48 flex-col items-center justify-center gap-2 rounded-xl bg-white p-3 text-center text-kmc-on">
      <QrCode size={96} strokeWidth={1.2} />
      <span className="text-[11px] leading-tight">Gambar QRIS belum dipasang. Pakai QRIS cetak di meja kasir.</span>
    </div>
  );
}

// Modal pembayaran di kasir. onKonfirmasi({ metode, nominal_bayar? }) mengembalikan pesan error atau null.
export default function ModalBayar({ total, judul, rincian, onBatal, onKonfirmasi }) {
  const [metode, setMetode] = useState("tunai");
  const [uang, setUang] = useState("");
  const [pesan, setPesan] = useState("");
  const [memproses, setMemproses] = useState(false);
  const sibuk = useRef(false); // penahan klik ganda sebelum state sempat berubah

  const nominal = Number(String(uang).replace(/\D/g, "")) || 0;
  const kurang = metode === "tunai" && nominal < total;
  const pilihanCepat = [...new Set([total, Math.ceil(total / 10000) * 10000, 50000, 100000])].filter((n) => n >= total).slice(0, 4);

  const konfirmasi = async () => {
    if (sibuk.current) return;
    sibuk.current = true;
    setMemproses(true);
    setPesan("");
    try {
      const err = await onKonfirmasi(metode === "tunai" ? { metode, nominal_bayar: nominal } : { metode });
      if (err) setPesan(err);
    } finally {
      sibuk.current = false;
      setMemproses(false);
    }
  };
  // Selama pembayaran dikirim, modal tidak bisa ditutup: menutup lalu mengonfirmasi ulang membuat transaksi ganda.
  const batal = () => !sibuk.current && onBatal();

  return (
    <Modal open title={judul || "Proses Pembayaran"} onClose={batal} width="max-w-md">
      <div className="space-y-5">
        {rincian}
        <div className="rounded-2xl bg-kmc-acc/10 p-4 text-center">
          <p className="text-xs text-kmc-muted2">Total tagihan</p>
          <p className="text-3xl font-bold text-kmc-acc">{formatRupiah(total)}</p>
        </div>

        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Metode pembayaran">
          {METODE.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={metode === m.value}
              onClick={() => setMetode(m.value)}
              className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 text-sm font-semibold transition cursor-pointer ${
                metode === m.value ? "border-kmc-acc bg-kmc-acc text-kmc-on" : "border-kmc-border text-kmc-muted hover:bg-kmc-surface2"
              }`}
            >
              <m.icon size={20} />
              {m.label}
            </button>
          ))}
        </div>

        {metode === "tunai" && (
          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-kmc-muted">Uang diterima</span>
              <input
                autoFocus
                inputMode="numeric"
                aria-label="Uang diterima"
                value={uang ? Number(nominal).toLocaleString("id-ID") : ""}
                onChange={(e) => setUang(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3.5 py-3 text-right text-xl font-bold text-white outline-none focus:border-kmc-acc"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {pilihanCepat.map((n) => (
                <button key={n} type="button" onClick={() => setUang(String(n))} className="rounded-lg border border-kmc-border px-3 py-1.5 text-xs font-semibold text-kmc-muted hover:bg-kmc-surface2 cursor-pointer">
                  {n === total ? "Uang pas" : formatRupiah(n)}
                </button>
              ))}
            </div>
            <div className="flex justify-between rounded-xl bg-white/5 px-4 py-3 text-sm">
              <span className="text-kmc-muted">Kembalian</span>
              <span className={`font-bold ${kurang ? "text-kmc-danger" : "text-kmc-success"}`}>{kurang ? `Kurang ${formatRupiah(total - nominal)}` : formatRupiah(nominal - total)}</span>
            </div>
          </div>
        )}
        {metode === "qris" && (
          <div className="space-y-2 text-center">
            <GambarQris />
            <p className="text-xs text-kmc-muted2">Konfirmasi setelah pembayaran berhasil di aplikasi customer.</p>
          </div>
        )}
        {metode === "debit" && <p className="rounded-xl bg-white/5 p-4 text-sm text-kmc-muted">Konfirmasi setelah transaksi di mesin EDC berhasil.</p>}

        {pesan && (
          <p role="alert" className="rounded-xl border border-kmc-danger/40 bg-kmc-danger/10 px-3.5 py-2.5 text-sm text-kmc-danger">
            {pesan}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={batal} disabled={memproses}>
            Batal
          </Button>
          <Button onClick={konfirmasi} disabled={memproses || kurang}>
            {memproses ? "Memproses…" : "Konfirmasi Pembayaran"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
