import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BrainCircuit, CalendarDays, ChartColumn, ChartLine, ClipboardCheck, Clock, Package, Receipt, Trophy, Wallet } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Card from "../../components/internal/Card";
import EmptyState from "../../components/internal/EmptyState";
import StatCard from "../../components/internal/StatCard";
import Tabs from "../../components/internal/Tabs";
import BarChart from "../../components/charts/BarChart";
import LineChart from "../../components/charts/LineChart";
import api, { pesanError } from "../../utils/axios";
import { formatAngka, formatJutaan, formatRupiah, formatWaktu } from "../../utils/format";

const hariPendek = (t) => new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const tglPendek = (t) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const hariIniWib = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

export default function Dashboard() {
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [data, setData] = useState(null);
  const [periode, setPeriode] = useState(7);

  useEffect(() => {
    let aktif = true;
    api
      .get("/dashboard", { params: { tanggal } })
      .then(({ data: d }) => aktif && setData(d))
      .catch((e) => aktif && toast.error(pesanError(e, "Gagal memuat dashboard")));
    return () => {
      aktif = false;
    };
  }, [tanggal]);

  if (!data) return <p className="py-16 text-center text-sm text-kmc-muted2">Memuat dashboard…</p>;

  const r = data.ringkasan;
  const maksTerlaris = Math.max(...data.menu_terlaris.map((m) => m.terjual), 1);
  const forecast = data.forecasting.slice(0, periode);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-kmc-muted2">Hanya menghitung transaksi yang sudah dibayar.</p>
        <label className="flex items-center gap-2 text-sm text-kmc-muted">
          <CalendarDays size={16} className="text-kmc-acc" />
          <span className="sr-only">Tanggal</span>
          <input
            type="date"
            value={tanggal}
            max={hariIniWib()}
            onChange={(e) => e.target.value && setTanggal(e.target.value)}
            className="rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3 py-2 text-sm text-white [color-scheme:dark] outline-none focus:border-kmc-acc"
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Wallet} label="Pendapatan" nilai={formatRupiah(r.pendapatan.nilai)} persen={r.pendapatan.persen} />
        <StatCard icon={Receipt} label="Jumlah Transaksi" nilai={formatAngka(r.transaksi.nilai)} persen={r.transaksi.persen} />
        <StatCard icon={ChartColumn} label="Rata-rata per Transaksi" nilai={formatRupiah(r.rata_rata.nilai)} persen={r.rata_rata.persen} />
        <StatCard icon={Clock} label="Karyawan Terlambat" nilai={`${r.terlambat_hari_ini} orang`} catatan={`Denda bulan ini ${formatRupiah(r.denda_bulan_ini)}`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          icon={ChartColumn}
          title="Penjualan 7 Hari Terakhir"
          subtitle="Pendapatan per hari"
          action={
            <div className="flex items-center gap-3 text-xs text-kmc-muted">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-kmc-red" /> Hari kerja
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-kmc-acc" /> Akhir pekan
              </span>
            </div>
          }
        >
          <BarChart
            judul="Grafik pendapatan 7 hari terakhir"
            format={formatJutaan}
            data={data.penjualan_7_hari.map((h) => ({
              label: hariPendek(h.tanggal),
              nilai: h.pendapatan,
              sorot: h.akhir_pekan,
              detail: (
                <>
                  <p className="font-semibold">{tglPendek(h.tanggal)}</p>
                  <p>{formatRupiah(h.pendapatan)}</p>
                  <p className="text-kmc-muted2">{h.transaksi} transaksi</p>
                </>
              ),
            }))}
          />
        </Card>

        <Card icon={Trophy} title="5 Menu Terlaris" subtitle="Bulan berjalan">
          <ol className="space-y-3.5">
            {data.menu_terlaris.map((m, i) => (
              <li key={m.id}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate">
                    <span className="mr-2 font-bold text-kmc-acc">{i + 1}</span>
                    {m.name}
                  </span>
                  <span className="shrink-0 text-xs text-kmc-muted2">{formatAngka(m.terjual)} terjual</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/5">
                  <div className="h-full rounded-full bg-gradient-to-r from-kmc-acc2 to-kmc-acc" style={{ width: `${(m.terjual / maksTerlaris) * 100}%` }} />
                </div>
                <p className="mt-1 text-right text-xs text-kmc-muted2">{formatRupiah(m.pendapatan)}</p>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          icon={ChartLine}
          title="Forecasting Penjualan"
          subtitle="Perkiraan pendapatan harian; garis kuning = hari ber-event"
          action={<Tabs value={periode} onChange={setPeriode} items={[7, 14, 30].map((n) => ({ value: n, label: `${n} hari` }))} />}
        >
          {forecast.length === 0 ? (
            <EmptyState icon={ChartLine} title="Belum ada hasil forecasting">
              Forecasting dihitung oleh model analitik (tahap analitik prediktif). Setelah model dijalankan, grafiknya muncul di sini.
            </EmptyState>
          ) : (
            <>
              <LineChart
                judul="Grafik perkiraan pendapatan"
                format={formatJutaan}
                data={forecast.map((f) => ({
                  label: tglPendek(f.tanggal),
                  nilai: f.perkiraan_pendapatan,
                  tanda: f.event,
                  detail: (
                    <>
                      <p className="font-semibold">{tglPendek(f.tanggal)}</p>
                      <p>{formatRupiah(f.perkiraan_pendapatan)}</p>
                      <p className="text-kmc-muted2">± {f.perkiraan_transaksi} transaksi</p>
                      {f.event && <p className="text-kmc-acc">{f.event}</p>}
                    </>
                  ),
                }))}
              />
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-white/5 p-3">
                  <p className="text-xs text-kmc-muted2">Perkiraan transaksi</p>
                  <p className="font-bold">{formatAngka(forecast.reduce((s, f) => s + f.perkiraan_transaksi, 0))}</p>
                </div>
                <div className="rounded-xl bg-white/5 p-3">
                  <p className="text-xs text-kmc-muted2">Perkiraan pendapatan</p>
                  <p className="font-bold">{formatRupiah(forecast.reduce((s, f) => s + f.perkiraan_pendapatan, 0))}</p>
                </div>
              </div>
            </>
          )}
        </Card>

        <Card icon={BrainCircuit} title="Prediksi Menu Berpotensi Laku" subtitle="Minggu depan">
          {data.prediksi_menu.items.length === 0 ? (
            <EmptyState icon={BrainCircuit} title="Belum ada prediksi">
              Prediksi dihasilkan model analitik prediktif.
            </EmptyState>
          ) : (
            <>
              <ol className="space-y-2.5">
                {data.prediksi_menu.items.map((p, i) => (
                  <li key={p.id_menu} className="flex items-center justify-between text-sm">
                    <span>
                      <span className="mr-2 font-bold text-kmc-acc">#{i + 1}</span>
                      {p.name}
                    </span>
                    <span className="text-kmc-muted">± {formatAngka(p.perkiraan_porsi)} porsi</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs text-kmc-muted2">Hasil model analitik prediktif · diperbarui {formatWaktu(data.prediksi_menu.diperbarui)}</p>
            </>
          )}
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card
          icon={ClipboardCheck}
          title="Rekap Presensi & Denda"
          subtitle="Bulan berjalan"
          action={
            <Link to="/admin/presensi" className="rounded-xl border border-kmc-border px-3 py-1.5 text-xs font-semibold text-kmc-muted hover:bg-kmc-surface2">
              Lihat Rekap
            </Link>
          }
        >
          {data.rekap_presensi.length === 0 ? (
            <EmptyState icon={ClipboardCheck} title="Belum ada data presensi bulan ini">
              Data muncul setelah kasir dan staff mulai absen lewat menu Presensi.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-kmc-border">
              {data.rekap_presensi.slice(0, 5).map((p) => (
                <li key={p.id_karyawan} className="flex items-center justify-between py-2.5 text-sm">
                  <span>
                    <span className="font-semibold">{p.nama}</span> <span className="text-xs text-kmc-muted2">{p.jabatan}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge variant={p.terlambat ? "danger" : "success"}>{p.terlambat}× terlambat</Badge>
                    <span className="text-xs text-kmc-muted">{formatRupiah(p.denda)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card icon={Package} title="Perkiraan Kebutuhan Bahan Baku" subtitle="7 hari ke depan">
          {data.kebutuhan_bahan.length === 0 ? (
            <EmptyState icon={Package} title="Belum ada perkiraan kebutuhan">
              Dihitung dari forecasting penjualan dikali resep tiap menu.
            </EmptyState>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="py-2 font-semibold">Bahan</th>
                  <th className="py-2 text-right font-semibold">Kebutuhan</th>
                  <th className="py-2 text-right font-semibold">Stok</th>
                  <th className="py-2 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kmc-border">
                {data.kebutuhan_bahan.map((b) => (
                  <tr key={b.id_bahan}>
                    <td className="py-2">{b.nama_bahan}</td>
                    <td className="py-2 text-right text-kmc-muted">
                      {formatAngka(b.kebutuhan)} {b.satuan}
                    </td>
                    <td className="py-2 text-right text-kmc-muted">{formatAngka(b.stok_saat_ini)}</td>
                    <td className="py-2 text-right">
                      <Badge variant={b.status === "restok" ? "danger" : "success"}>{b.status === "restok" ? "Restok" : "Cukup"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}
