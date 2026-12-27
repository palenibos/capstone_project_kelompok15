import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, BrainCircuit, CalendarDays, ChartColumn, ChartLine, ClipboardCheck, Clock, Gauge, Package, Receipt, RefreshCw, Trophy, Wallet } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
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

const MODEL = {
  prediksi_menu: { judul: "Prediksi menu", satuan: "total porsi 7 hari per menu", format: formatAngka },
  forecast_transaksi: { judul: "Forecasting transaksi", satuan: "transaksi per hari", format: formatAngka },
  forecast_pendapatan: { judul: "Forecasting pendapatan", satuan: "rupiah per hari", format: formatRupiah },
};
// Kriteria MAPE menurut Lewis (1982).
const kriteriaMape = (m) =>
  m == null ? null : m < 10 ? ["Sangat baik", "success"] : m < 20 ? ["Baik", "success"] : m <= 50 ? ["Cukup", "warning"] : ["Kurang akurat", "danger"];

function EvaluasiModel({ evaluasi }) {
  if (evaluasi.items.length === 0)
    return (
      <EmptyState icon={Gauge} title="Belum ada evaluasi model">
        Tekan Perbarui untuk melatih model. MAE, RMSE, dan MAPE dari data uji muncul di sini.
      </EmptyState>
    );
  const { data_mulai, data_selesai } = evaluasi.items[0];
  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        {evaluasi.items.map((e) => {
          const m = MODEL[e.model] || { judul: e.model, satuan: "", format: formatAngka };
          const kriteria = kriteriaMape(e.mape);
          return (
            <div key={e.model} className="rounded-xl border border-kmc-border bg-white/[0.03] p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">{m.judul}</p>
                  <p className="text-xs text-kmc-muted2">
                    {e.algoritma}
                    {m.satuan && ` · galat dalam ${m.satuan}`}
                  </p>
                </div>
                {kriteria && <Badge variant={kriteria[1]}>{kriteria[0]}</Badge>}
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-kmc-muted2">MAE</dt>
                  <dd className="font-bold break-words">{m.format(e.mae)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-kmc-muted2">RMSE</dt>
                  <dd className="font-bold break-words">{m.format(e.rmse)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-kmc-muted2">MAPE</dt>
                  <dd className="font-bold text-kmc-acc">{e.mape == null ? "–" : `${formatAngka(e.mape)}%`}</dd>
                </div>
              </dl>
              {e.mape_pembanding != null && (() => {
                const selisih = e.mape == null ? null : Math.round((e.mape_pembanding - e.mape) * 100) / 100;
                return (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-kmc-border/70 bg-kmc-bg2/50 px-2.5 py-1.5 text-xs">
                    <span className="text-kmc-muted2">
                      Pembanding (baseline): <span className="font-semibold text-white">{formatAngka(e.mape_pembanding)}%</span>
                    </span>
                    {selisih != null && selisih > 0 && (
                      <span className="font-semibold text-kmc-success">galat {formatAngka(selisih)} poin lebih kecil</span>
                    )}
                    {selisih != null && selisih <= 0 && (
                      <span className="font-semibold text-kmc-danger">galat {formatAngka(Math.abs(selisih))} poin lebih besar</span>
                    )}
                  </div>
                );
              })()}
              <p className="mt-3 text-xs text-kmc-muted2">
                Latih {e.jumlah_latih} hari · uji {e.jumlah_uji} hari
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-kmc-muted2">
        Data {tglPendek(data_mulai)} – {tglPendek(data_selesai)}, dibagi 80% latih dan 20% uji berdasarkan waktu. Pembanding = rata-rata sederhana 28 hari sebelumnya. Kriteria MAPE:
        di bawah 10% sangat baik, 10–20% baik, 20–50% cukup (Lewis, 1982). · Diperbarui {formatWaktu(evaluasi.diperbarui)}
      </p>
    </>
  );
}

export default function Dashboard() {
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [data, setData] = useState(null);
  const [stokAlert, setStokAlert] = useState([]);
  const [periode, setPeriode] = useState(7);
  const [versi, setVersi] = useState(0); // naik setelah model diperbarui agar data dimuat ulang
  const [memperbarui, setMemperbarui] = useState(false);
  const [gagal, setGagal] = useState("");

  useEffect(() => {
    let aktif = true;
    Promise.all([
      api.get("/dashboard", { params: { tanggal } }),
      api.get("/notifikasi/stok").catch(() => ({ data: [] })),
    ])
      .then(([{ data: d }, { data: s }]) => {
        if (!aktif) return;
        setData(d);
        setStokAlert(Array.isArray(s) ? s : []);
        setGagal("");
      })
      .catch((e) => {
        if (!aktif) return;
        setGagal(pesanError(e, "Gagal memuat dashboard"));
        toast.error(pesanError(e, "Gagal memuat dashboard"));
      });
    return () => {
      aktif = false;
    };
  }, [tanggal, versi]);

  const perbarui = async () => {
    setMemperbarui(true);
    const id = toast.loading("Melatih ulang model, biasanya kurang dari satu menit…");
    try {
      const { data: hasil } = await api.post("/analitik/perbarui");
      toast.success(hasil.message, { id });
      setVersi((v) => v + 1);
    } catch (e) {
      toast.error(pesanError(e, "Prediksi gagal diperbarui"), { id, duration: 6000 });
    } finally {
      setMemperbarui(false);
    }
  };

  if (!data && gagal)
    return (
      <div className="space-y-3 py-16 text-center">
        <p className="text-sm text-kmc-danger">{gagal}</p>
        <Button
          variant="outline"
          icon={RefreshCw}
          onClick={() => {
            setGagal("");
            setVersi((v) => v + 1);
          }}
        >
          Coba lagi
        </Button>
      </div>
    );
  if (!data) return <p className="py-16 text-center text-sm text-kmc-muted2">Memuat dashboard…</p>;

  const r = data.ringkasan;
  const maksTerlaris = Math.max(...data.menu_terlaris.map((m) => m.terjual), 1);
  const forecast = data.forecasting.slice(0, periode);
  const prediksi = data.prediksi_menu.items[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-kmc-muted2">Hanya menghitung transaksi yang sudah dibayar.</p>
        <div className="flex flex-wrap items-center gap-2">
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
          <Button
            variant="outline"
            icon={RefreshCw}
            className={`py-2 ${memperbarui ? "[&>svg]:animate-spin" : ""}`}
            disabled={memperbarui}
            title="Latih ulang model prediksi menu dan forecasting dengan data terbaru"
            onClick={perbarui}
          >
            {memperbarui ? "Memperbarui…" : "Perbarui"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Wallet} label="Pendapatan" nilai={formatRupiah(r.pendapatan.nilai)} persen={r.pendapatan.persen} />
        <StatCard icon={Receipt} label="Jumlah Transaksi" nilai={formatAngka(r.transaksi.nilai)} persen={r.transaksi.persen} />
        <StatCard icon={ChartColumn} label="Rata-rata per Transaksi" nilai={formatRupiah(r.rata_rata.nilai)} persen={r.rata_rata.persen} />
        <StatCard icon={Clock} label="Karyawan Terlambat" nilai={`${r.terlambat_hari_ini} orang`} catatan={`Denda bulan ini ${formatRupiah(r.denda_bulan_ini)}`} />
      </div>

      {stokAlert.length > 0 && (() => {
        const jumlahHabis = stokAlert.filter((b) => b.status === "habis").length;
        const jumlahMenipis = stokAlert.filter((b) => b.status === "menipis").length;
        return (
          <section className="flex flex-col gap-3 rounded-2xl border border-kmc-danger/45 bg-kmc-danger/10 p-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-kmc-danger/20 text-kmc-danger">
                <AlertTriangle size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  Peringatan Stok Minimum ({stokAlert.length} bahan perlu perhatian)
                </p>
                <p className="text-xs text-kmc-muted">
                  {jumlahHabis > 0 && <span className="font-semibold text-kmc-danger">{jumlahHabis} habis</span>}
                  {jumlahHabis > 0 && jumlahMenipis > 0 && " · "}
                  {jumlahMenipis > 0 && <span className="font-semibold text-kmc-acc">{jumlahMenipis} menipis</span>}
                  {" — "}segera restok bahan yang mencapai batas minimum.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {stokAlert.slice(0, 5).map((b) => (
                    <Badge key={b.id_bahan} variant={b.status === "habis" ? "danger" : "warning"}>
                      {b.nama_bahan}: {formatAngka(b.stok_saat_ini)} {b.satuan}
                    </Badge>
                  ))}
                  {stokAlert.length > 5 && <Badge variant="neutral">+{stokAlert.length - 5} lainnya</Badge>}
                </div>
              </div>
            </div>
            <Link
              to="/admin/stok"
              className="shrink-0 rounded-xl bg-kmc-acc px-4 py-2 text-center text-xs font-bold text-kmc-on transition hover:brightness-105"
            >
              Kelola Stok →
            </Link>
          </section>
        );
      })()}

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
              Tekan Perbarui untuk menjalankan model forecasting. Grafik perkiraan pendapatan 30 hari ke depan muncul di sini.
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
              {forecast.some((f) => f.event) && (
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-kmc-muted">
                  <span className="h-3 border-l-2 border-dashed border-kmc-acc" aria-hidden />
                  {forecast
                    .filter((f) => f.event)
                    .map((f) => (
                      <span key={f.tanggal}>
                        <span className="font-semibold text-kmc-acc">{tglPendek(f.tanggal)}</span> {f.event}
                      </span>
                    ))}
                </p>
              )}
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

        <Card
          icon={BrainCircuit}
          title="Prediksi Menu Berpotensi Laku"
          subtitle={prediksi ? `7 hari ke depan · ${tglPendek(prediksi.periode_mulai)} – ${tglPendek(prediksi.periode_selesai)}` : "7 hari ke depan"}
        >
          {data.prediksi_menu.items.length === 0 ? (
            <EmptyState icon={BrainCircuit} title="Belum ada prediksi">
              Tekan Perbarui untuk menjalankan model regresi prediksi menu.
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
              <p className="mt-3 text-xs text-kmc-muted2">Regresi Linear · diperbarui {formatWaktu(data.prediksi_menu.diperbarui)}</p>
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
              Dihitung dari forecasting penjualan dikali resep tiap menu. Tekan Perbarui untuk menghitungnya.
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

      <Card icon={Gauge} title="Evaluasi Model" subtitle="Galat prediksi pada data uji (MAE, RMSE, MAPE)">
        <EvaluasiModel evaluasi={data.evaluasi_model} />
      </Card>
    </div>
  );
}
