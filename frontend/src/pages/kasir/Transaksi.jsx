import { useCallback, useEffect, useMemo, useState } from "react";
import { Printer, ReceiptText, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import Tabs from "../../components/internal/Tabs";
import ModalBayar from "../../components/kasir/ModalBayar";
import StrukModal from "../../components/kasir/StrukModal";
import api, { pesanError } from "../../utils/axios";
import { formatRupiah } from "../../utils/format";
import { LABEL_METODE, STATUS_BERIKUT, STATUS_PESANAN } from "../../utils/statusPesanan";

const jam = (w) => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(w));
const FILTER = ["semua", "menunggu_pembayaran", "diproses", "siap_diambil", "selesai", "batal"];

export default function Transaksi() {
  const [daftar, setDaftar] = useState([]);
  const [filter, setFilter] = useState("semua");
  const [bayar, setBayar] = useState(null);
  const [batal, setBatal] = useState(null);
  const [struk, setStruk] = useState(null);
  const [sibuk, setSibuk] = useState(null);

  const ambil = () => api.get("/pos/transaksi").then(({ data }) => data);
  const muat = useCallback(async () => {
    try {
      setDaftar(await ambil());
    } catch (e) {
      toast.error(pesanError(e, "Transaksi gagal dimuat"));
    }
  }, []);

  useEffect(() => {
    let aktif = true;
    const isi = () => ambil().then((d) => aktif && setDaftar(d)).catch(() => {});
    isi();
    const timer = setInterval(isi, 20000);
    return () => {
      aktif = false;
      clearInterval(timer);
    };
  }, []);

  const jumlah = useMemo(() => Object.fromEntries(FILTER.map((f) => [f, f === "semua" ? daftar.length : daftar.filter((t) => t.status_pesanan === f).length])), [daftar]);
  const tampil = filter === "semua" ? daftar : daftar.filter((t) => t.status_pesanan === filter);

  const ubahStatus = async (t, status) => {
    setSibuk(t.id_transaksi);
    try {
      await api.patch(`/pos/transaksi/${t.id_transaksi}/status`, { status });
      toast.success(`${t.no_transaksi}: ${STATUS_PESANAN[status].label}`);
      await muat();
    } catch (e) {
      toast.error(pesanError(e, "Status gagal diubah"));
    } finally {
      setSibuk(null);
    }
  };

  const kirimBayar = async (pembayaran) => {
    try {
      await api.post(`/pos/transaksi/${bayar.id_transaksi}/bayar`, pembayaran);
      toast.success(`${bayar.no_transaksi} dibayar`);
      const id = bayar.id_transaksi;
      setBayar(null);
      await muat();
      setStruk(id);
      return null;
    } catch (e) {
      return pesanError(e, "Pembayaran gagal");
    }
  };

  return (
    <Card
      icon={ReceiptText}
      title="Transaksi Hari Ini"
      subtitle="Diperbarui otomatis setiap 20 detik"
      action={
        <Button variant="outline" icon={RefreshCw} onClick={muat}>
          Muat ulang
        </Button>
      }
    >
      <div className="mb-4">
        <Tabs value={filter} onChange={setFilter} items={FILTER.map((f) => ({ value: f, label: f === "semua" ? "Semua" : STATUS_PESANAN[f].label, count: jumlah[f] }))} />
      </div>
      <div className="overflow-x-auto rounded-xl border border-kmc-border">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">No</th>
              <th className="px-4 py-3 font-semibold">Waktu</th>
              <th className="px-4 py-3 font-semibold">Sumber</th>
              <th className="px-4 py-3 font-semibold">Pesanan</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Metode</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-kmc-border">
            {tampil.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-kmc-muted2">
                  Belum ada transaksi.
                </td>
              </tr>
            )}
            {tampil.map((t) => {
              const s = STATUS_PESANAN[t.status_pesanan];
              const berikut = STATUS_BERIKUT[t.status_pesanan];
              return (
                <tr key={t.id_transaksi}>
                  <td className="px-4 py-3 font-semibold text-kmc-acc">{t.no_transaksi}</td>
                  <td className="px-4 py-3 text-kmc-muted">{jam(t.tanggal_waktu)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={t.sumber_pesanan === "website" ? "warning" : "neutral"}>{t.sumber_pesanan === "website" ? "Website" : "Kasir"}</Badge>
                    {t.pelanggan && <p className="mt-1 text-xs text-kmc-muted2">{t.pelanggan.nama}</p>}
                  </td>
                  <td className="max-w-[220px] px-4 py-3 text-xs text-kmc-muted">{t.items.map((i) => `${i.jumlah}× ${i.nama}`).join(", ")}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatRupiah(t.total)}</td>
                  <td className="px-4 py-3 text-kmc-muted">{t.pembayaran ? LABEL_METODE[t.pembayaran.metode_pembayaran] : "-"}</td>
                  <td className="px-4 py-3">
                    <Badge variant={s.varian}>{s.label}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      {t.status_pesanan === "menunggu_pembayaran" && (
                        <>
                          <Button className="px-2.5 py-1.5" onClick={() => setBayar(t)}>
                            Bayar
                          </Button>
                          <Button variant="danger" className="px-2.5 py-1.5" onClick={() => setBatal(t)}>
                            Batalkan
                          </Button>
                        </>
                      )}
                      {berikut && (
                        <Button variant="outline" className="px-2.5 py-1.5" disabled={sibuk === t.id_transaksi} onClick={() => ubahStatus(t, berikut)}>
                          {STATUS_PESANAN[berikut].label}
                        </Button>
                      )}
                      <Button variant="ghost" icon={Printer} className="px-2.5 py-1.5" disabled={!t.pembayaran} onClick={() => setStruk(t.id_transaksi)} aria-label={`Cetak struk ${t.no_transaksi}`}>
                        Struk
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {bayar && <ModalBayar total={bayar.total} judul={`Bayar ${bayar.no_transaksi}`} onBatal={() => setBayar(null)} onKonfirmasi={kirimBayar} />}
      {struk && <StrukModal idTransaksi={struk} onTutup={() => setStruk(null)} />}
      <Modal
        open={!!batal}
        title={`Batalkan ${batal?.no_transaksi}?`}
        onClose={() => setBatal(null)}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setBatal(null)}>
              Kembali
            </Button>
            <Button
              variant="danger"
              disabled={sibuk === batal?.id_transaksi}
              onClick={async () => {
                await ubahStatus(batal, "batal");
                setBatal(null);
              }}
            >
              {sibuk === batal?.id_transaksi ? "Membatalkan…" : "Ya, batalkan"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-kmc-muted">Pesanan yang belum dibayar ini dibatalkan. Customer melihat status Batal di halaman pesanannya.</p>
      </Modal>
    </Card>
  );
}
