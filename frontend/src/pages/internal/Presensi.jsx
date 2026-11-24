import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, Clock, LogIn, LogOut } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import api, { pesanError } from "../../utils/axios";
import { formatRupiah } from "../../utils/format";

const jamPendek = (j) => (j ? j.slice(0, 5).replace(":", ".") : "-");
const tglPanjang = (t) => new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const fmtJam = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Jakarta" });
const fmtTgl = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

// Presensi untuk kasir & staff operasional. Jam dicatat oleh server (WIB).
export default function Presensi() {
  const [data, setData] = useState(null);
  const [kini, setKini] = useState(() => new Date());
  const [konfirmasi, setKonfirmasi] = useState(null); // "masuk" | "pulang"
  const [mengirim, setMengirim] = useState(false);

  const ambil = () => api.get("/presensi/saya").then(({ data: d }) => d);
  const muat = useCallback(async () => {
    try {
      setData(await ambil());
    } catch (e) {
      toast.error(pesanError(e, "Presensi gagal dimuat"));
    }
  }, []);

  useEffect(() => {
    let aktif = true;
    ambil()
      .then((d) => aktif && setData(d))
      .catch((e) => aktif && toast.error(pesanError(e, "Presensi gagal dimuat")));
    const jam = setInterval(() => setKini(new Date()), 1000);
    return () => {
      aktif = false;
      clearInterval(jam);
    };
  }, []);

  const kirim = async () => {
    setMengirim(true);
    try {
      const { data: p } = await api.post(`/presensi/${konfirmasi}`);
      if (konfirmasi === "masuk") {
        toast.success(p.menit_terlambat > 0 ? `Absen masuk ${jamPendek(p.jam_masuk)} · terlambat ${p.menit_terlambat} menit` : `Absen masuk ${jamPendek(p.jam_masuk)} · tepat waktu`);
      } else {
        toast.success(`Absen pulang ${jamPendek(p.jam_pulang)}`);
      }
      setKonfirmasi(null);
      await muat();
    } catch (e) {
      toast.error(pesanError(e, "Absen gagal"));
      setKonfirmasi(null);
    } finally {
      setMengirim(false);
    }
  };

  if (!data) return <p className="py-16 text-center text-sm text-kmc-muted2">Memuat presensi…</p>;
  const h = data.hari_ini;

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <section className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-kmc-border bg-gradient-to-br from-kmc-surface2 to-kmc-surface p-8 text-center">
          <p className="text-sm text-kmc-muted">{fmtTgl.format(kini)}</p>
          <p className="font-mono text-5xl font-bold tracking-wider text-white sm:text-6xl" aria-live="off">
            {fmtJam.format(kini).replaceAll(":", ".")}
          </p>
          <p className="text-sm text-kmc-muted2">
            Jadwal masuk <span className="font-semibold text-kmc-acc">{jamPendek(data.jadwal)}</span> WIB
          </p>
          {!h && (
            <Button icon={LogIn} className="mt-2 w-full max-w-xs py-4 text-base" onClick={() => setKonfirmasi("masuk")}>
              Absen Masuk
            </Button>
          )}
          {h && !h.jam_pulang && (
            <Button icon={LogOut} variant="outline" className="mt-2 w-full max-w-xs border-kmc-acc py-4 text-base text-kmc-acc" onClick={() => setKonfirmasi("pulang")}>
              Absen Pulang
            </Button>
          )}
          <p className="text-xs text-kmc-muted2">Jam dicatat oleh server, bukan jam perangkat.</p>
        </section>

        <Card icon={Clock} title="Status Hari Ini">
          {!h ? (
            <p className="text-lg font-semibold text-kmc-muted">Belum absen masuk</p>
          ) : (
            <div className="space-y-3">
              <p className="text-lg font-semibold">Masuk pukul {jamPendek(h.jam_masuk)}</p>
              {h.menit_terlambat > 0 ? (
                <Badge variant="danger">
                  Terlambat {h.menit_terlambat} menit · denda {formatRupiah(h.denda)}
                </Badge>
              ) : (
                <Badge variant="success">Tepat waktu</Badge>
              )}
              <p className="text-sm text-kmc-muted">{h.jam_pulang ? `Sudah pulang pukul ${jamPendek(h.jam_pulang)}` : "Belum absen pulang"}</p>
            </div>
          )}
          <p className="mt-5 border-t border-kmc-border pt-3 text-xs text-kmc-muted2">
            Denda {formatRupiah(data.aturan.denda_per_blok)} untuk setiap {data.aturan.menit_per_denda} menit keterlambatan (dibulatkan ke atas).
          </p>
        </Card>
      </div>

      <Card
        icon={CalendarCheck}
        title="Riwayat Bulan Ini"
        action={
          <div className="text-right text-sm">
            <p className="text-kmc-muted2">{data.total_terlambat}× terlambat</p>
            <p className="font-bold text-kmc-danger">Total denda {formatRupiah(data.total_denda)}</p>
          </div>
        }
      >
        {data.riwayat.length === 0 ? (
          <p className="text-sm text-kmc-muted2">Belum ada presensi bulan ini.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-kmc-border">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Masuk</th>
                  <th className="px-4 py-3 font-semibold">Pulang</th>
                  <th className="px-4 py-3 font-semibold">Terlambat</th>
                  <th className="px-4 py-3 text-right font-semibold">Denda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kmc-border">
                {data.riwayat.map((r) => (
                  <tr key={r.id_presensi}>
                    <td className="px-4 py-2.5">{tglPanjang(r.tanggal)}</td>
                    <td className="px-4 py-2.5">{jamPendek(r.jam_masuk)}</td>
                    <td className="px-4 py-2.5 text-kmc-muted">{jamPendek(r.jam_pulang)}</td>
                    <td className="px-4 py-2.5">{r.menit_terlambat > 0 ? <Badge variant="danger">{r.menit_terlambat} menit</Badge> : <span className="text-kmc-muted2">-</span>}</td>
                    <td className="px-4 py-2.5 text-right">{r.denda ? formatRupiah(r.denda) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!konfirmasi}
        title={konfirmasi === "masuk" ? "Absen masuk sekarang?" : "Absen pulang sekarang?"}
        onClose={() => setKonfirmasi(null)}
        width="max-w-sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setKonfirmasi(null)}>
              Batal
            </Button>
            <Button onClick={kirim} disabled={mengirim}>
              {konfirmasi === "masuk" ? "Ya, absen masuk" : "Ya, absen pulang"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-kmc-muted">
          {konfirmasi === "masuk" ? "Absen masuk hanya bisa sekali sehari." : "Setelah absen pulang, presensi hari ini selesai."} Jam yang tercatat adalah jam server saat tombol ditekan.
        </p>
      </Modal>
    </div>
  );
}
