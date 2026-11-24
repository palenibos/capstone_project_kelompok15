import { useEffect, useState } from "react";
import { ClipboardCheck, Download, Receipt, TimerOff, Users } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import api, { pesanError } from "../../utils/axios";
import { formatRupiah } from "../../utils/format";

const bulanIni = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
const jamPendek = (j) => (j ? j.slice(0, 5).replace(":", ".") : "-");
const tgl = (t) => new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const namaBulan = (b) => new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${b}-01T00:00:00Z`));

function Ringkasan({ icon: Icon, label, nilai }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-kmc-border bg-kmc-surface/80 p-5">
      <span className="inline-flex size-11 items-center justify-center rounded-xl bg-kmc-acc/15 text-kmc-acc">
        <Icon size={20} />
      </span>
      <div>
        <p className="text-xs text-kmc-muted2">{label}</p>
        <p className="text-2xl font-bold">{nilai}</p>
      </div>
    </div>
  );
}

// CSV dengan pemisah titik koma (cocok untuk Excel berbahasa Indonesia) dan BOM UTF-8.
function unduhCsv(namaFile, baris) {
  const sel = (v) => {
    const t = String(v ?? "");
    return /[";\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  const isi = baris.map((b) => b.map(sel).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob(["﻿" + isi], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function RekapPresensi() {
  const [bulan, setBulan] = useState(bulanIni);
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    let aktif = true;
    api
      .get("/presensi/rekap", { params: { bulan } })
      .then(({ data: d }) => aktif && setData(d))
      .catch((e) => aktif && toast.error(pesanError(e, "Rekap gagal dimuat")));
    return () => {
      aktif = false;
    };
  }, [bulan]);

  const bukaDetail = async (k) => {
    try {
      const { data: d } = await api.get(`/presensi/rekap/${k.id_karyawan}`, { params: { bulan: data.bulan } });
      setDetail(d);
    } catch (e) {
      toast.error(pesanError(e, "Detail gagal dimuat"));
    }
  };

  const karyawan = data?.karyawan || [];
  const total = karyawan.reduce((s, k) => ({ terlambat: s.terlambat + k.terlambat, denda: s.denda + k.denda }), { terlambat: 0, denda: 0 });

  const csv = () =>
    // Nama file mengikuti bulan data yang sedang tampil, bukan bulan yang baru dipilih.
    unduhCsv(`rekap-presensi-${data.bulan}.csv`, [
      ["Nama", "Jabatan", "Hadir", "Terlambat", "Total menit terlambat", "Total denda"],
      ...karyawan.map((k) => [k.nama, k.jabatan || "", k.hadir, k.terlambat, k.menit_terlambat, k.denda]),
    ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-kmc-muted">
          Jam masuk sesuai jadwal tiap karyawan · denda <span className="font-semibold text-kmc-acc">Rp5.000 per 15 menit</span> keterlambatan (dibulatkan ke atas)
        </p>
        <div className="flex items-center gap-2">
          <input
            type="month"
            aria-label="Bulan"
            value={bulan}
            max={bulanIni()}
            onChange={(e) => e.target.value && setBulan(e.target.value)}
            className="rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3 py-2 text-sm text-white [color-scheme:dark] outline-none focus:border-kmc-acc"
          />
          <Button variant="outline" icon={Download} onClick={csv} disabled={!karyawan.length}>
            Unduh CSV
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Ringkasan icon={Users} label="Karyawan" nilai={karyawan.length} />
        <Ringkasan icon={TimerOff} label="Total terlambat" nilai={`${total.terlambat}×`} />
        <Ringkasan icon={Receipt} label="Total denda" nilai={formatRupiah(total.denda)} />
      </div>

      <Card icon={ClipboardCheck} title={`Rekap Presensi ${data ? namaBulan(data.bulan) : ""}`}>
        <div className="overflow-x-auto rounded-xl border border-kmc-border">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Karyawan</th>
                <th className="px-4 py-3 font-semibold">Jadwal</th>
                <th className="px-4 py-3 text-right font-semibold">Hadir</th>
                <th className="px-4 py-3 font-semibold">Terlambat</th>
                <th className="px-4 py-3 text-right font-semibold">Total menit</th>
                <th className="px-4 py-3 text-right font-semibold">Denda</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kmc-border">
              {karyawan.map((k) => (
                <tr key={k.id_karyawan} className={k.aktif === false ? "opacity-60" : ""}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-white">{k.nama}</p>
                    <p className="text-xs text-kmc-muted2">
                      {k.jabatan}
                      {k.aktif === false && " · nonaktif"}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-kmc-muted">{jamPendek(k.jam_masuk_jadwal)}</td>
                  <td className="px-4 py-3 text-right">{k.hadir} hari</td>
                  <td className="px-4 py-3">
                    <Badge variant={k.terlambat ? "danger" : "success"}>{k.terlambat}× terlambat</Badge>
                  </td>
                  <td className="px-4 py-3 text-right text-kmc-muted">{k.menit_terlambat} menit</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatRupiah(k.denda)}</td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" className="px-2.5 py-1.5" onClick={() => bukaDetail(k)}>
                      Detail
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={!!detail} title={detail ? `${detail.karyawan.nama} · ${namaBulan(detail.bulan)}` : ""} subtitle={detail ? `Jadwal masuk ${jamPendek(detail.karyawan.jam_masuk_jadwal)}` : ""} onClose={() => setDetail(null)} width="max-w-2xl">
        {detail && (
          <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-kmc-border">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-kmc-surface2 text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Tanggal</th>
                  <th className="px-3 py-2.5 font-semibold">Masuk</th>
                  <th className="px-3 py-2.5 font-semibold">Pulang</th>
                  <th className="px-3 py-2.5 font-semibold">Terlambat</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Denda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kmc-border">
                {detail.harian.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-kmc-muted2">
                      Tidak ada presensi.
                    </td>
                  </tr>
                )}
                {detail.harian.map((r) => (
                  <tr key={r.id_presensi}>
                    <td className="px-3 py-2">{tgl(r.tanggal)}</td>
                    <td className="px-3 py-2">{jamPendek(r.jam_masuk)}</td>
                    <td className="px-3 py-2 text-kmc-muted">{jamPendek(r.jam_pulang)}</td>
                    <td className="px-3 py-2">{r.menit_terlambat ? <span className="text-kmc-danger">{r.menit_terlambat} menit</span> : "-"}</td>
                    <td className="px-3 py-2 text-right">{r.denda ? formatRupiah(r.denda) : "-"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-kmc-surface2/60 font-semibold">
                <tr>
                  <td className="px-3 py-2.5" colSpan={3}>
                    Total · {detail.total.hadir} hari hadir
                  </td>
                  <td className="px-3 py-2.5">{detail.total.menit_terlambat} menit</td>
                  <td className="px-3 py-2.5 text-right text-kmc-danger">{formatRupiah(detail.total.denda)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
