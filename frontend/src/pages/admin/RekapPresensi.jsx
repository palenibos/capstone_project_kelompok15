import { useEffect, useState } from "react";
import { ClipboardCheck, Download, Receipt, TimerOff, UserX, Users } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import Tabs from "../../components/internal/Tabs";
import JadwalShift from "./JadwalShift";
import JaringanAbsen from "./JaringanAbsen";
import api, { pesanError } from "../../utils/axios";
import { unduhCsv } from "../../utils/csv";
import { formatRupiah } from "../../utils/format";

// Fitur "absen hanya dari WiFi kafe" disembunyikan dulu karena belum dipakai.
// Ubah ke true untuk menampilkan tab "Jaringan Absen" lagi.
const TAMPILKAN_JARINGAN_ABSEN = false;

const bulanIni = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
const jamPendek = (j) => (j ? j.slice(0, 5).replace(":", ".") : "-");
const tgl = (t) => new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const STATUS = {
  hadir: { variant: "success", teks: () => "Tepat waktu" },
  terlambat: { variant: "danger", teks: (r) => `Terlambat ${r.menit_terlambat} menit` },
  di_luar_jadwal: { variant: "warning", teks: () => "Di luar jadwal" },
  tidak_hadir: { variant: "danger", teks: () => "Tidak hadir" },
  libur: { variant: "neutral", teks: () => "Libur" },
  izin: { variant: "success", teks: () => "Izin" },
  sakit: { variant: "warning", teks: () => "Sakit" },
};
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

export default function RekapPresensi() {
  const [bulan, setBulan] = useState(bulanIni);
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);
  const [tab, setTab] = useState("rekap");
  const [versi, setVersi] = useState(0); // naik setelah jadwal disimpan → rekap dimuat ulang
  const [jaringanTampil, setJaringanTampil] = useState(TAMPILKAN_JARINGAN_ABSEN);

  // Bila pembatasan WiFi terlanjur aktif, tab tetap ditampilkan agar admin bisa mematikannya.
  useEffect(() => {
    if (TAMPILKAN_JARINGAN_ABSEN) return;
    let aktif = true;
    api
      .get("/pengaturan/absen")
      .then(({ data: d }) => aktif && d.aktif && setJaringanTampil(true))
      .catch(() => {});
    return () => {
      aktif = false;
    };
  }, []);

  useEffect(() => {
    let aktif = true;
    api
      .get("/presensi/rekap", { params: { bulan } })
      .then(({ data: d }) => aktif && setData(d))
      .catch((e) => aktif && toast.error(pesanError(e, "Rekap gagal dimuat")));
    return () => {
      aktif = false;
    };
  }, [bulan, versi]);

  const bukaDetail = async (k) => {
    try {
      const { data: d } = await api.get(`/presensi/rekap/${k.id_karyawan}`, { params: { bulan: data.bulan } });
      setDetail(d);
    } catch (e) {
      toast.error(pesanError(e, "Detail gagal dimuat"));
    }
  };

  const karyawan = data?.karyawan || [];
  const total = karyawan.reduce(
    (s, k) => ({ terlambat: s.terlambat + k.terlambat, tidak_hadir: s.tidak_hadir + k.tidak_hadir, denda: s.denda + k.denda }),
    { terlambat: 0, tidak_hadir: 0, denda: 0 }
  );

  const csv = () =>
    // Nama file mengikuti bulan data yang sedang tampil, bukan bulan yang baru dipilih.
    unduhCsv(`rekap-presensi-${data.bulan}.csv`, [
      ["Nama", "Jabatan", "Hadir", "Di luar jadwal", "Tidak hadir", "Izin", "Sakit", "Terlambat", "Total menit terlambat", "Total denda"],
      ...karyawan.map((k) => [k.nama, k.jabatan || "", k.hadir, k.di_luar_jadwal, k.tidak_hadir, k.izin, k.sakit, k.terlambat, k.menit_terlambat, k.denda]),
    ]);

  const tabBar = (
    <Tabs
      value={tab}
      onChange={setTab}
      items={[
        { value: "rekap", label: "Rekap & Denda" },
        { value: "jadwal", label: "Jadwal Shift" },
        ...(jaringanTampil ? [{ value: "jaringan", label: "Jaringan Absen" }] : []),
      ]}
    />
  );
  // Tab tetap terpasang saat berganti agar perubahan yang belum disimpan tidak hilang.
  return (
    <div className="space-y-5">
      {tabBar}
      <div hidden={tab !== "jadwal"}>
        <JadwalShift onTersimpan={() => setVersi((v) => v + 1)} />
      </div>
      {jaringanTampil && (
        <div hidden={tab !== "jaringan"}>
          <JaringanAbsen />
        </div>
      )}
      <div hidden={tab !== "rekap"} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-kmc-muted">
            Jam masuk mengikuti jadwal shift tiap hari
            {data && (
              <>
                {" "}
                · denda{" "}
                <span className="font-semibold text-kmc-acc">
                  {formatRupiah(data.aturan.denda_per_blok)} per {data.aturan.menit_per_denda} menit
                </span>{" "}
                keterlambatan (dibulatkan ke atas)
              </>
            )}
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

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Ringkasan icon={Users} label="Karyawan" nilai={karyawan.length} />
          <Ringkasan icon={TimerOff} label="Total terlambat" nilai={`${total.terlambat}×`} />
          <Ringkasan icon={UserX} label="Total tidak hadir" nilai={`${total.tidak_hadir} hari`} />
          <Ringkasan icon={Receipt} label="Total denda" nilai={formatRupiah(total.denda)} />
        </div>

        <Card icon={ClipboardCheck} title={`Rekap Presensi ${data ? namaBulan(data.bulan) : ""}`}>
          <div className="overflow-x-auto rounded-xl border border-kmc-border">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Karyawan</th>
                  <th className="px-4 py-3 text-right font-semibold">Hadir</th>
                  <th className="px-4 py-3 text-right font-semibold">Tidak hadir</th>
                  <th className="px-4 py-3 text-right font-semibold">Izin</th>
                  <th className="px-4 py-3 text-right font-semibold">Sakit</th>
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
                    <td className="px-4 py-3 text-right">
                      {k.hadir} hari
                      {k.di_luar_jadwal > 0 && <p className="text-xs text-kmc-muted2">{k.di_luar_jadwal} di luar jadwal</p>}
                    </td>
                    <td className={`px-4 py-3 text-right ${k.tidak_hadir ? "font-semibold text-kmc-danger" : "text-kmc-muted2"}`}>{k.tidak_hadir} hari</td>
                    <td className={`px-4 py-3 text-right ${k.izin ? "" : "text-kmc-muted2"}`}>{k.izin} hari</td>
                    <td className={`px-4 py-3 text-right ${k.sakit ? "" : "text-kmc-muted2"}`}>{k.sakit} hari</td>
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
      </div>

      <Modal open={!!detail} title={detail ? `${detail.karyawan.nama} · ${namaBulan(detail.bulan)}` : ""} subtitle={detail?.karyawan.jabatan || ""} onClose={() => setDetail(null)} width="max-w-3xl">
        {detail && (
          <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-kmc-border">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-kmc-surface2 text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Tanggal</th>
                  <th className="px-3 py-2.5 font-semibold">Jadwal</th>
                  <th className="px-3 py-2.5 font-semibold">Masuk</th>
                  <th className="px-3 py-2.5 font-semibold">Pulang</th>
                  <th className="px-3 py-2.5 font-semibold">Keterangan</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Denda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kmc-border">
                {detail.harian.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-kmc-muted2">
                      Tidak ada presensi.
                    </td>
                  </tr>
                )}
                {detail.harian.map((r) => {
                  const st = STATUS[r.status] || STATUS.hadir;
                  return (
                    <tr key={r.tanggal} className={r.status === "libur" ? "text-kmc-muted2" : ""}>
                      <td className="px-3 py-2">{tgl(r.tanggal)}</td>
                      <td className="px-3 py-2 text-kmc-muted">{jamPendek(r.jam_masuk_jadwal)}</td>
                      <td className="px-3 py-2">{jamPendek(r.jam_masuk)}</td>
                      <td className="px-3 py-2 text-kmc-muted">{jamPendek(r.jam_pulang)}</td>
                      <td className="px-3 py-2">
                        <Badge variant={st.variant}>{st.teks(r)}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right">{r.denda ? formatRupiah(r.denda) : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-kmc-surface2/60 font-semibold">
                <tr>
                  <td className="px-3 py-2.5" colSpan={4}>
                    Total · {detail.total.hadir} hadir · {detail.total.tidak_hadir} tidak hadir · {detail.total.izin} izin · {detail.total.sakit} sakit
                  </td>
                  <td className="px-3 py-2.5">{detail.total.menit_terlambat} menit terlambat</td>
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
