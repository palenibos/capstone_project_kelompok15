import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CircleCheck, Clock3 } from "lucide-react";
import Badge from "../components/internal/Badge";
import api, { pesanError } from "../utils/axios";
import { formatRupiah, formatWaktu } from "../utils/format";

const TAHAP = [
  { status: "menunggu_pembayaran", label: "Menunggu pembayaran" },
  { status: "diproses", label: "Diproses" },
  { status: "siap_diambil", label: "Siap diambil" },
  { status: "selesai", label: "Selesai" },
];

// Halaman "Pesanan Berhasil": nomor pesanan + status yang diperbarui setiap 10 detik.
export default function PesananPage() {
  const { no } = useParams();
  const [pesanan, setPesanan] = useState(null);
  const [gagal, setGagal] = useState("");
  const [terputus, setTerputus] = useState(false);

  useEffect(() => {
    let aktif = true;
    let timer;
    const ambil = () =>
      api
        .get(`/pesanan/${no}`)
        .then(({ data }) => {
          if (!aktif) return;
          setPesanan(data);
          setTerputus(false);
          if (!["selesai", "batal"].includes(data.status_pesanan)) timer = setTimeout(ambil, 10000);
        })
        .catch((e) => {
          if (!aktif) return;
          const status = e.response?.status;
          if (status === 403 || status === 404) return setGagal(pesanError(e, "Pesanan tidak ditemukan"));
          // Gangguan sementara (jaringan/server): tetap tampilkan data terakhir dan coba lagi.
          setTerputus(true);
          timer = setTimeout(ambil, 10000);
        });
    ambil();
    return () => {
      aktif = false;
      clearTimeout(timer);
    };
  }, [no]);

  if (gagal) return <p className="py-16 text-center text-sm text-kmc-muted2">{gagal}</p>;
  if (!pesanan)
    return <p className="py-16 text-center text-sm text-kmc-muted2">{terputus ? "Pesanan belum dapat dimuat. Mencoba lagi…" : "Memuat pesanan…"}</p>;

  const idx = TAHAP.findIndex((t) => t.status === pesanan.status_pesanan);
  const belumBayar = pesanan.status_pesanan === "menunggu_pembayaran";

  return (
    <div className="space-y-5 lg:mx-auto lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-10 lg:space-y-0">
      <div className="space-y-5">
        <section className="text-center">
          <span className="mx-auto inline-flex size-16 items-center justify-center rounded-full bg-kmc-success/15 text-kmc-success">
            <CircleCheck size={34} />
          </span>
          <h1 className="mt-3 text-xl font-bold">{belumBayar ? "Pesanan diterima!" : "Pesananmu sedang berjalan"}</h1>
          <p className="mt-1 text-sm text-kmc-muted2">Tunjukkan nomor ini ke kasir</p>
          <p className="mt-3 text-4xl font-extrabold tracking-wide text-kmc-acc">{pesanan.no_transaksi}</p>
          <p className="mt-1 text-xs text-kmc-muted2">{formatWaktu(pesanan.tanggal_waktu)}</p>
          {terputus && (
            <p role="status" className="mt-2 text-xs text-kmc-acc2">
              Status belum bisa diperbarui. Mencoba lagi…
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-kmc-border bg-kmc-surface/70 p-4 text-center">
          <p className="text-xs text-kmc-muted2">{belumBayar ? "Total yang dibayar di kasir" : "Total"}</p>
          <p className="text-2xl font-bold">{formatRupiah(pesanan.total)}</p>
          <p className="mt-1 text-xs text-kmc-muted2">{pesanan.jenis_pesanan === "dine_in" ? "Makan di tempat" : "Bawa pulang"}</p>
        </section>

        {pesanan.status_pesanan === "batal" ? (
          <Badge variant="danger">Pesanan dibatalkan</Badge>
        ) : (
          <ol className="space-y-3" aria-label="Status pesanan">
            {TAHAP.map((t, i) => (
              <li key={t.status} className="flex items-center gap-3">
                <span
                  className={`inline-flex size-7 items-center justify-center rounded-full text-xs font-bold ${
                    i < idx ? "bg-kmc-success text-kmc-on" : i === idx ? "bg-kmc-acc text-kmc-on" : "border border-kmc-border text-kmc-muted2"
                  }`}
                >
                  {i < idx ? "✓" : i + 1}
                </span>
                <span className={`text-sm ${i === idx ? "font-semibold text-white" : i < idx ? "text-kmc-muted" : "text-kmc-muted2"}`}>{t.label}</span>
                {i === idx && i < TAHAP.length - 1 && <Clock3 size={14} className="text-kmc-acc" />}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="space-y-5">
        {belumBayar && (
          <section className="rounded-2xl border border-kmc-acc/30 bg-kmc-acc/10 p-4 text-sm text-kmc-muted">
            <p className="mb-2 font-semibold text-kmc-acc">Langkah berikutnya</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Datang ke kasir dan sebutkan nomor pesanan.</li>
              <li>Bayar dengan tunai, QRIS, atau kartu debit.</li>
              <li>Tunggu pesananmu dipanggil. Status di halaman ini ikut berubah.</li>
            </ol>
          </section>
        )}

        <section className="rounded-2xl border border-kmc-border bg-kmc-surface/70 p-4">
          <p className="mb-2 text-sm font-semibold">Rincian</p>
          <ul className="space-y-1.5 text-sm">
            {pesanan.items.map((i, k) => (
              <li key={k} className="flex justify-between gap-3">
                <span className="text-kmc-muted">
                  {i.jumlah}× {i.nama}
                  {i.catatan_item && <span className="block text-xs text-kmc-muted2">{i.catatan_item}</span>}
                </span>
                <span>{formatRupiah(i.subtotal)}</span>
              </li>
            ))}
            {pesanan.potongan_voucher > 0 && (
              <li className="flex justify-between border-t border-kmc-border pt-1.5 text-kmc-success">
                <span>Voucher {pesanan.voucher?.kode_voucher}</span>
                <span>−{formatRupiah(pesanan.potongan_voucher)}</span>
              </li>
            )}
            <li className="flex justify-between border-t border-kmc-border pt-1.5 text-kmc-muted">
              <span>PBJT 10%</span>
              <span>{formatRupiah(pesanan.pajak_pbjt)}</span>
            </li>
          </ul>
        </section>

        <div className="grid grid-cols-2 gap-2">
          <Link to="/menu" className="rounded-xl bg-kmc-acc py-3 text-center text-sm font-bold text-kmc-on">
            Tambah Pesanan
          </Link>
          <Link to="/" className="rounded-xl border border-kmc-border py-3 text-center text-sm font-semibold text-kmc-muted">
            Ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
