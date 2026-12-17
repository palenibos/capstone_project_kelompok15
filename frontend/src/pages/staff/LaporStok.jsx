import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, History, Send } from "lucide-react";
import toast from "react-hot-toast";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import api, { pesanError } from "../../utils/axios";
import { formatAngka, formatWaktu } from "../../utils/format";

// Staff operasional melaporkan sisa stok sebenarnya. Tidak ada data harga/menu di sini.
export default function LaporStok() {
  const [bahan, setBahan] = useState([]);
  const [isi, setIsi] = useState({}); // id_bahan -> { sisa, catatan }
  const [laporan, setLaporan] = useState([]);
  const [error, setError] = useState("");
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [mengirim, setMengirim] = useState(false);

  const ambil = () =>
    Promise.all([api.get("/stok"), api.get("/stok/laporan/saya")])
      .then(([a, b]) => ({ bahan: a.data, laporan: b.data }))
      .catch((e) => {
        toast.error(pesanError(e, "Gagal memuat stok"));
        return null;
      });

  const terapkan = (h) => {
    if (!h) return;
    setBahan(h.bahan);
    setLaporan(h.laporan);
  };

  const muat = useCallback(async () => terapkan(await ambil()), []);

  useEffect(() => {
    let aktif = true;
    ambil().then((h) => aktif && terapkan(h));
    return () => {
      aktif = false;
    };
  }, []);

  const set = (id, kunci, nilai) => {
    setError("");
    setIsi((s) => ({ ...s, [id]: { ...s[id], [kunci]: nilai } }));
  };

  const terisi = useMemo(
    () => bahan.filter((b) => isi[b.id_bahan]?.sisa !== undefined && isi[b.id_bahan].sisa !== ""),
    [bahan, isi]
  );

  const validasi = () => {
    if (terisi.length === 0) return "Isi sisa stok minimal satu bahan";
    const salah = terisi.find((b) => !(Number(isi[b.id_bahan].sisa) >= 0));
    if (salah) return `Sisa stok ${salah.nama_bahan} harus angka 0 atau lebih`;
    return "";
  };

  const lanjut = () => {
    const m = validasi();
    setError(m);
    if (!m) setKonfirmasi(true);
  };

  const kirim = async () => {
    setMengirim(true);
    try {
      await api.post("/stok/laporan", {
        items: terisi.map((b) => ({ id_bahan: b.id_bahan, sisa_stok: Number(isi[b.id_bahan].sisa), catatan: isi[b.id_bahan].catatan || "" })),
      });
      toast.success(`Laporan ${terisi.length} bahan terkirim`);
      setIsi({});
      setKonfirmasi(false);
      await muat();
    } catch (e) {
      toast.error(pesanError(e, "Gagal mengirim laporan"));
      setKonfirmasi(false);
    } finally {
      setMengirim(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card icon={ClipboardList} title="Laporan Sisa Stok" subtitle="Isi sisa stok sebenarnya untuk bahan yang kamu cek. Bahan yang tidak diisi tidak ikut dilaporkan.">
        <div className="overflow-x-auto rounded-xl border border-kmc-border">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Bahan</th>
                <th className="px-4 py-3 text-right font-semibold">Stok tercatat</th>
                <th className="px-4 py-3 font-semibold">Sisa stok sebenarnya</th>
                <th className="px-4 py-3 font-semibold">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kmc-border">
              {bahan.map((b) => {
                const v = isi[b.id_bahan]?.sisa ?? "";
                const selisih = v !== "" && Number(v) >= 0 ? Number(v) - b.stok_saat_ini : null;
                return (
                  <tr key={b.id_bahan} className={selisih ? "bg-kmc-acc/5" : ""}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{b.nama_bahan}</p>
                      <p className="text-xs text-kmc-muted2">{b.kategori_bahan}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatAngka(b.stok_saat_ini)} <span className="text-xs text-kmc-muted2">{b.satuan}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          aria-label={`Sisa stok ${b.nama_bahan}`}
                          value={v}
                          onChange={(e) => set(b.id_bahan, "sisa", e.target.value)}
                          className="w-32 rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3 py-2 text-sm text-white outline-none focus:border-kmc-acc"
                        />
                        <span className="text-xs text-kmc-muted2">{b.satuan}</span>
                        {selisih !== null && selisih !== 0 && (
                          <span className={`text-xs font-semibold ${selisih < 0 ? "text-kmc-danger" : "text-kmc-success"}`}>
                            {selisih > 0 ? "+" : ""}
                            {formatAngka(selisih)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        aria-label={`Catatan ${b.nama_bahan}`}
                        placeholder="opsional"
                        value={isi[b.id_bahan]?.catatan ?? ""}
                        onChange={(e) => set(b.id_bahan, "catatan", e.target.value)}
                        className="w-full rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3 py-2 text-sm text-white outline-none placeholder:text-kmc-muted2/60 focus:border-kmc-acc"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className={`text-sm ${error ? "text-kmc-danger" : "text-kmc-muted2"}`} role={error ? "alert" : undefined}>
            {error || `${terisi.length} bahan diisi`}
          </p>
          <Button icon={Send} onClick={lanjut}>
            Kirim Laporan
          </Button>
        </div>
      </Card>

      <Card icon={History} title="Laporan Terakhir Saya">
        {laporan.length === 0 ? (
          <p className="text-sm text-kmc-muted2">Belum ada laporan.</p>
        ) : (
          <ul className="divide-y divide-kmc-border">
            {laporan.slice(0, 10).map((l) => (
              <li key={l.id_riwayat_stok} className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <p>
                  <span className="font-semibold text-white">{l.nama_bahan}</span>{" "}
                  <span className="text-kmc-muted">
                    {formatAngka(l.stok_sebelum)} → {formatAngka(l.stok_sesudah)} {l.satuan}
                  </span>
                  {l.keterangan && l.keterangan !== "Laporan sisa stok" && <span className="text-kmc-muted2"> · {l.keterangan}</span>}
                </p>
                <p className="text-xs text-kmc-muted2">{formatWaktu(l.waktu)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={konfirmasi}
        title="Kirim laporan stok?"
        onClose={() => setKonfirmasi(false)}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setKonfirmasi(false)}>
              Periksa lagi
            </Button>
            <Button icon={Send} onClick={kirim} disabled={mengirim}>
              {mengirim ? "Mengirim..." : "Ya, kirim"}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-kmc-muted">Stok tercatat akan diganti dengan angka yang kamu laporkan:</p>
        <ul className="space-y-1.5 text-sm">
          {terisi.map((b) => (
            <li key={b.id_bahan} className="flex justify-between gap-4">
              <span className="text-white">{b.nama_bahan}</span>
              <span className="text-kmc-muted">
                {formatAngka(b.stok_saat_ini)} → <span className="font-semibold text-kmc-acc">{formatAngka(isi[b.id_bahan].sisa)}</span> {b.satuan}
              </span>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
