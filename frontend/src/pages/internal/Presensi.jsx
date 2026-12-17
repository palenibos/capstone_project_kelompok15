import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarCheck, CalendarRange, Clock, LogIn, LogOut, RefreshCw, Wifi, WifiOff } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import api, { pesanError } from "../../utils/axios";
import { formatRupiah } from "../../utils/format";

const jamPendek = (j) => (j ? j.slice(0, 5).replace(":", ".") : "-");
const tglPanjang = (t) => new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const hariPendek = (t) => new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const tglPendek = (t) => new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const TIDAK_MASUK = { libur: "Libur", izin: "Izin", sakit: "Sakit" };
const fmtJam = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Jakarta" });
const fmtTgl = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

const tanggalWib = (d) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10);

// Presensi untuk kasir & staff operasional. Jam dicatat oleh server (WIB).
// Halaman memuat ulang saat absen gagal, saat tab kembali aktif, dan saat hari (WIB) berganti,
// agar tablet yang dibiarkan terbuka tidak menampilkan status kemarin.
export default function Presensi() {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState("");
  const [selisih, setSelisih] = useState(0); // jam server − jam perangkat (ms)
  const [detak, setDetak] = useState(() => Date.now());
  const [konfirmasi, setKonfirmasi] = useState(null); // "masuk" | "pulang"
  const [mengirim, setMengirim] = useState(false);
  const [mengecek, setMengecek] = useState(false);
  const tanggalMuat = useRef(null);
  const kini = new Date(detak + selisih);

  const muat = useCallback(async () => {
    try {
      const { data: d } = await api.get("/presensi/saya");
      const server = new Date(d.waktu_server);
      setSelisih(server.getTime() - Date.now());
      tanggalMuat.current = tanggalWib(server);
      setData(d);
      setGalat("");
    } catch (e) {
      setGalat(pesanError(e, "Presensi gagal dimuat"));
    }
  }, []);

  useEffect(() => {
    let aktif = true;
    const muatAman = () => aktif && muat();
    muatAman();
    const segarkan = () => document.visibilityState !== "hidden" && muatAman();
    document.addEventListener("visibilitychange", segarkan);
    window.addEventListener("focus", segarkan);
    const jam = setInterval(() => setDetak(Date.now()), 1000);
    return () => {
      aktif = false;
      clearInterval(jam);
      document.removeEventListener("visibilitychange", segarkan);
      window.removeEventListener("focus", segarkan);
    };
  }, [muat]);

  // Hari berganti (WIB) → muat status hari yang baru.
  const hariSekarang = tanggalWib(kini);
  useEffect(() => {
    if (tanggalMuat.current && hariSekarang !== tanggalMuat.current) {
      tanggalMuat.current = hariSekarang;
      muat();
    }
  }, [hariSekarang, muat]);

  const kirim = async () => {
    setMengirim(true);
    try {
      const { data: p } = await api.post(`/presensi/${konfirmasi}`);
      if (konfirmasi === "masuk") {
        toast.success(`Absen masuk ${jamPendek(p.jam_masuk)} · ${p.menit_terlambat > 0 ? `terlambat ${p.menit_terlambat} menit` : "tepat waktu"}`);
      } else {
        toast.success(`Absen pulang ${jamPendek(p.jam_pulang)}`);
      }
    } catch (e) {
      toast.error(pesanError(e, "Absen gagal"));
    } finally {
      // Berhasil atau gagal (mis. sudah absen di perangkat lain), tampilkan status terbaru dari server.
      setKonfirmasi(null);
      setMengirim(false);
      await muat();
    }
  };

  if (!data && galat) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-kmc-danger/40 bg-kmc-danger/10 px-6 py-12 text-center">
        <p className="font-semibold text-kmc-danger">{galat}</p>
        <Button variant="outline" onClick={muat}>
          Coba lagi
        </Button>
      </div>
    );
  }
  if (!data) return <p className="py-16 text-center text-sm text-kmc-muted2">Memuat presensi…</p>;
  const h = data.hari_ini;
  const ketLibur = data.keterangan_hari_ini; // "izin" | "sakit" | null
  const infoLibur = ketLibur ? `Hari ini kamu tercatat ${ketLibur}` : "Hari ini jadwalmu libur";
  const bisaMasuk = !h && !data.libur_hari_ini;
  const bisaPulang = h && !h.jam_pulang;
  const diLuarJaringan = data.jaringan?.dibatasi && !data.jaringan.sesuai;
  const cekLagi = async () => {
    setMengecek(true);
    await muat();
    setMengecek(false);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <section className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-kmc-border bg-gradient-to-br from-kmc-surface2 to-kmc-surface p-8 text-center">
          <p className="text-sm text-kmc-muted">{fmtTgl.format(kini)}</p>
          <p className="font-mono text-5xl font-bold tracking-wider text-white sm:text-6xl" aria-live="off">
            {fmtJam.format(kini).replaceAll(":", ".")}
          </p>
          {data.libur_hari_ini ? (
            <p className="text-sm text-kmc-muted2">
              {ketLibur ? "Hari ini kamu tercatat" : "Hari ini jadwalmu"} <span className="font-semibold text-white">{ketLibur || "libur"}</span>
            </p>
          ) : (
            <p className="text-sm text-kmc-muted2">
              Jadwal masuk hari ini <span className="font-semibold text-kmc-acc">{jamPendek(data.jadwal)}</span> WIB
            </p>
          )}
          {!h && data.libur_hari_ini && (
            <p className="mt-2 w-full max-w-xs rounded-2xl border border-kmc-border bg-white/5 px-4 py-4 text-sm text-kmc-muted">Tidak ada absen hari ini</p>
          )}
          {(bisaMasuk || bisaPulang) && diLuarJaringan && (
            <div role="alert" className="mt-2 flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-kmc-danger/40 bg-kmc-danger/10 px-5 py-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-kmc-danger">
                <WifiOff size={18} /> Sambungkan ke WiFi Kosan Mantan untuk absen
              </p>
              <Button variant="outline" icon={RefreshCw} className="px-3 py-2" disabled={mengecek} onClick={cekLagi}>
                {mengecek ? "Mengecek…" : "Cek lagi"}
              </Button>
            </div>
          )}
          {bisaMasuk && !diLuarJaringan && (
            <Button icon={LogIn} className="mt-2 w-full max-w-xs py-4 text-base" onClick={() => setKonfirmasi("masuk")}>
              Absen Masuk
            </Button>
          )}
          {bisaPulang && !diLuarJaringan && (
            <Button icon={LogOut} variant="outline" className="mt-2 w-full max-w-xs border-kmc-acc py-4 text-base text-kmc-acc" onClick={() => setKonfirmasi("pulang")}>
              Absen Pulang
            </Button>
          )}
          {(bisaMasuk || bisaPulang) && data.jaringan?.dibatasi && data.jaringan.sesuai && (
            <p className="flex items-center gap-1.5 text-xs text-kmc-success">
              <Wifi size={14} /> Tersambung ke WiFi kafe
            </p>
          )}
        </section>

        <Card icon={Clock} title="Status Hari Ini">
          {!h ? (
            <p className="text-lg font-semibold text-kmc-muted">{data.libur_hari_ini ? infoLibur : "Belum absen masuk"}</p>
          ) : (
            <div className="space-y-3">
              <p className="text-lg font-semibold">Masuk pukul {jamPendek(h.jam_masuk)}</p>
              {h.di_luar_jadwal ? (
                <Badge variant="warning">Di luar jadwal · tanpa denda</Badge>
              ) : h.menit_terlambat > 0 ? (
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

      <Card icon={CalendarRange} title="Jadwal 7 Hari ke Depan">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {data.jadwal_mendatang.map((j, i) => (
            <li key={j.tanggal} className={`rounded-xl border px-3 py-2.5 text-center ${i === 0 ? "border-kmc-acc/60 bg-kmc-acc/10" : "border-kmc-border bg-kmc-surface2/40"}`}>
              <p className="text-xs text-kmc-muted2">
                {i === 0 ? "Hari ini" : hariPendek(j.tanggal)} · {tglPendek(j.tanggal)}
              </p>
              <p className={`mt-0.5 font-semibold ${j.libur ? "text-kmc-muted2" : "text-white"}`}>{j.libur ? TIDAK_MASUK[j.keterangan || "libur"] : `${jamPendek(j.jam_masuk)} WIB`}</p>
            </li>
          ))}
        </ul>
      </Card>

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
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Jadwal</th>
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
                    <td className="px-4 py-2.5 text-kmc-muted">{jamPendek(r.jam_masuk_jadwal)}</td>
                    <td className="px-4 py-2.5">{jamPendek(r.jam_masuk)}</td>
                    <td className="px-4 py-2.5 text-kmc-muted">{jamPendek(r.jam_pulang)}</td>
                    <td className="px-4 py-2.5">
                      {r.di_luar_jadwal ? (
                        <Badge variant="warning">Di luar jadwal</Badge>
                      ) : r.menit_terlambat > 0 ? (
                        <Badge variant="danger">{r.menit_terlambat} menit</Badge>
                      ) : (
                        <span className="text-kmc-muted2">-</span>
                      )}
                    </td>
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
