import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import { Input, Select } from "../../components/internal/Field";
import api, { pesanError } from "../../utils/axios";

// Sama dengan daftar jenis di backend (EventController).
const JENIS = {
  "Live Music": "bg-kmc-acc/15 text-kmc-acc border-kmc-acc/30",
  Promo: "bg-kmc-success/15 text-kmc-success border-kmc-success/30",
  "Guest Star": "bg-kmc-acc2/15 text-kmc-acc2 border-kmc-acc2/30",
  "Hari Libur": "bg-kmc-danger/15 text-kmc-danger border-kmc-danger/30",
  Lainnya: "bg-white/5 text-kmc-muted border-kmc-border",
};
const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const hariIniWib = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const tgl = (t) => new Date(`${t}T00:00:00Z`);
const fmt = (t, opsi) => new Intl.DateTimeFormat("id-ID", { ...opsi, timeZone: "UTC" }).format(tgl(t));
const iso = (d) => d.toISOString().slice(0, 10);
const geserBulan = (bulan, n) => {
  const [y, m] = bulan.split("-").map(Number);
  return iso(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
};
const akhirBulan = (bulan) => {
  const [y, m] = bulan.split("-").map(Number);
  return iso(new Date(Date.UTC(y, m, 0)));
};

// Sel kalender Senin-Minggu untuk satu bulan; sel kosong di awal dan akhir diisi null.
function selKalender(bulan) {
  const awal = tgl(`${bulan}-01`);
  const kosongAwal = (awal.getUTCDay() + 6) % 7;
  const jumlahHari = Number(akhirBulan(bulan).slice(8));
  const sel = [...Array(kosongAwal).fill(null), ...Array.from({ length: jumlahHari }, (_, i) => `${bulan}-${String(i + 1).padStart(2, "0")}`)];
  while (sel.length % 7) sel.push(null);
  return sel;
}

function Chip({ jenis, children, kecil }) {
  return <span className={`block truncate rounded-md border px-1.5 ${kecil ? "py-0 text-[10px]" : "py-0.5 text-xs"} font-semibold ${JENIS[jenis] || JENIS.Lainnya}`}>{children}</span>;
}

const KOSONG = { nama_event: "", jenis_event: "Live Music", tanggal: "", keterangan: "" };

function FormEvent({ awal, onTutup, onTersimpan, onHapus }) {
  const [form, setForm] = useState(() => ({ ...KOSONG, ...awal, keterangan: awal.keterangan || "" }));
  const [galat, setGalat] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);
  const ubah = Boolean(awal.id_event);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const simpan = async (e) => {
    e.preventDefault();
    setMenyimpan(true);
    setGalat("");
    try {
      const isi = { nama_event: form.nama_event, jenis_event: form.jenis_event, tanggal: form.tanggal, keterangan: form.keterangan };
      const { data } = ubah ? await api.put(`/event/${awal.id_event}`, isi) : await api.post("/event", isi);
      onTersimpan(data);
    } catch (err) {
      setGalat(pesanError(err, "Event gagal disimpan"));
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <Modal open title={ubah ? "Ubah Event" : "Tambah Event"} subtitle="Hari ber-event dipakai model forecasting sebagai penanda hari ramai" onClose={onTutup}>
      <form onSubmit={simpan} className="space-y-4">
        <Input id="nama-event" label="Nama event" maxLength={100} required value={form.nama_event} onChange={set("nama_event")} placeholder="mis. Live Music Akustik" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select id="jenis-event" label="Jenis" value={form.jenis_event} onChange={set("jenis_event")}>
            {Object.keys(JENIS).map((j) => (
              <option key={j}>{j}</option>
            ))}
          </Select>
          <Input id="tanggal-event" label="Tanggal" type="date" required value={form.tanggal} onChange={set("tanggal")} className="[color-scheme:dark]" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="keterangan-event" className="block text-xs font-semibold text-kmc-muted">
            Keterangan (opsional)
          </label>
          <textarea
            id="keterangan-event"
            rows={3}
            maxLength={500}
            value={form.keterangan}
            onChange={set("keterangan")}
            className="w-full rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-kmc-muted2/60 focus:border-kmc-acc focus:ring-2 focus:ring-kmc-acc/25"
          />
        </div>
        {galat && (
          <p role="alert" className="text-sm text-kmc-danger">
            {galat}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          {ubah && (
            <Button type="button" variant="danger" icon={Trash2} className="mr-auto" onClick={() => onHapus(awal)}>
              Hapus
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onTutup}>
            Batal
          </Button>
          <Button type="submit" disabled={menyimpan}>
            {menyimpan ? "Menyimpan…" : "Simpan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Admin menandai hari-hari ber-event (live music, promo, guest star, hari libur). Hasilnya dipakai forecasting.
export default function PenandaEvent() {
  const bulanIni = hariIniWib().slice(0, 7);
  const [bulan, setBulan] = useState(bulanIni);
  const [hasil, setHasil] = useState(null); // { bulan, event } atau { bulan, e }
  const [form, setForm] = useState(null); // data awal form (tambah/ubah)
  const [hapus, setHapus] = useState(null);
  const [menghapus, setMenghapus] = useState(false);

  const ambil = useCallback(
    () =>
      api
        .get("/event", { params: { mulai: `${bulan}-01`, selesai: akhirBulan(bulan) } })
        .then(({ data }) => ({ bulan, event: data }))
        .catch((e) => ({ bulan, e: pesanError(e, "Event gagal dimuat") })),
    [bulan]
  );

  useEffect(() => {
    let aktif = true;
    ambil().then((h) => aktif && setHasil(h));
    return () => {
      aktif = false;
    };
  }, [ambil]);

  const muatUlang = () => ambil().then(setHasil);
  const event = hasil?.bulan === bulan ? hasil.event || [] : [];
  const perTanggal = event.reduce((m, e) => ({ ...m, [e.tanggal]: [...(m[e.tanggal] || []), e] }), {});
  const hariIni = hariIniWib();

  const tersimpan = ({ message, event: e }) => {
    setForm(null);
    toast.success(`${message}. Tekan Perbarui di dashboard agar forecasting ikut menghitungnya.`, { duration: 5000 });
    if (e.tanggal.slice(0, 7) !== bulan) setBulan(e.tanggal.slice(0, 7));
    else muatUlang();
  };

  const konfirmasiHapus = async () => {
    setMenghapus(true);
    try {
      await api.delete(`/event/${hapus.id_event}`);
      toast.success("Event dihapus");
      setHapus(null);
      setForm(null);
      muatUlang();
    } catch (err) {
      toast.error(pesanError(err, "Event gagal dihapus"));
    } finally {
      setMenghapus(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card
        icon={CalendarDays}
        title={`Kalender Event · ${fmt(`${bulan}-01`, { month: "long", year: "numeric" })}`}
        subtitle="Hari ber-event ditandai di grafik forecasting dashboard"
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={ChevronLeft} className="px-2.5 py-2" aria-label="Bulan sebelumnya" onClick={() => setBulan(geserBulan(bulan, -1))} />
            {bulan !== bulanIni && (
              <Button variant="outline" className="px-3 py-2" onClick={() => setBulan(bulanIni)}>
                Bulan ini
              </Button>
            )}
            <Button variant="outline" icon={ChevronRight} className="px-2.5 py-2" aria-label="Bulan berikutnya" onClick={() => setBulan(geserBulan(bulan, 1))} />
            <Button icon={CalendarPlus} className="py-2" onClick={() => setForm({ ...KOSONG, tanggal: bulan === bulanIni ? hariIni : `${bulan}-01` })}>
              Tambah Event
            </Button>
          </div>
        }
      >
        {hasil?.e && hasil.bulan === bulan ? (
          <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="font-semibold text-kmc-danger">{hasil.e}</p>
            <Button variant="outline" onClick={muatUlang}>
              Coba lagi
            </Button>
          </div>
        ) : (
          <div className={`overflow-hidden rounded-xl border border-kmc-border ${hasil?.bulan !== bulan ? "opacity-50" : ""}`}>
            <div className="grid grid-cols-7 bg-kmc-surface2/70 text-center text-xs font-semibold text-kmc-muted2 uppercase">
              {HARI.map((h) => (
                <div key={h} className="py-2">
                  {h}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-kmc-border border-t border-kmc-border">
              {selKalender(bulan).map((t, i) =>
                t ? (
                  <div key={t} className="group relative min-h-16 p-1 sm:min-h-24 sm:p-1.5">
                    <button
                      type="button"
                      aria-label={`Tambah event ${fmt(t, { weekday: "long", day: "numeric", month: "long" })}`}
                      onClick={() => setForm({ ...KOSONG, tanggal: t })}
                      className="absolute inset-0 cursor-pointer hover:bg-white/5"
                    />
                    <span
                      className={`relative inline-flex size-6 items-center justify-center rounded-full text-xs ${t === hariIni ? "bg-kmc-acc font-bold text-kmc-on" : "text-kmc-muted"}`}
                    >
                      {Number(t.slice(8))}
                    </span>
                    <div className="relative mt-0.5 space-y-0.5">
                      {(perTanggal[t] || []).slice(0, 2).map((e) => (
                        <button key={e.id_event} type="button" title={e.nama_event} onClick={() => setForm(e)} className="block w-full cursor-pointer text-left">
                          <span className="sm:hidden">
                            <Chip jenis={e.jenis_event} kecil>
                              •
                            </Chip>
                          </span>
                          <span className="hidden sm:block">
                            <Chip jenis={e.jenis_event}>{e.nama_event}</Chip>
                          </span>
                        </button>
                      ))}
                      {(perTanggal[t] || []).length > 2 && <p className="px-1 text-[10px] text-kmc-muted2">+{perTanggal[t].length - 2} lagi</p>}
                    </div>
                  </div>
                ) : (
                  <div key={`kosong-${i}`} className="min-h-16 bg-black/10 sm:min-h-24" />
                )
              )}
            </div>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.keys(JENIS).map((j) => (
            <span key={j} className="w-auto">
              <Chip jenis={j}>{j}</Chip>
            </span>
          ))}
        </div>
      </Card>

      <Card icon={CalendarDays} title={`Daftar Event ${fmt(`${bulan}-01`, { month: "long", year: "numeric" })}`} subtitle="Event yang sudah lewat dipakai model untuk mempelajari pengaruh event terhadap penjualan">
        {event.length === 0 ? (
          <p className="py-8 text-center text-sm text-kmc-muted2">{hasil?.bulan === bulan ? "Belum ada event di bulan ini." : "Memuat event…"}</p>
        ) : (
          <ul className="divide-y divide-kmc-border">
            {event.map((e) => (
              <li key={e.id_event} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                <div className="w-32 shrink-0 text-sm">
                  <p className="font-semibold text-white">{fmt(e.tanggal, { weekday: "short", day: "numeric", month: "short" })}</p>
                  {e.tanggal < hariIni && <p className="text-xs text-kmc-muted2">Sudah lewat</p>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-white">{e.nama_event}</p>
                    <span className="w-auto">
                      <Chip jenis={e.jenis_event}>{e.jenis_event}</Chip>
                    </span>
                  </div>
                  {e.keterangan && <p className="mt-0.5 text-sm text-kmc-muted2">{e.keterangan}</p>}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" icon={Pencil} className="px-3 py-1.5 text-xs" aria-label={`Ubah ${e.nama_event}`} onClick={() => setForm(e)}>
                    Ubah
                  </Button>
                  <Button variant="ghost" icon={Trash2} className="px-3 py-1.5 text-xs" aria-label={`Hapus ${e.nama_event}`} onClick={() => setHapus(e)}>
                    Hapus
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {form && <FormEvent key={form.id_event || form.tanggal} awal={form} onTutup={() => setForm(null)} onTersimpan={tersimpan} onHapus={setHapus} />}

      <Modal
        open={Boolean(hapus)}
        title="Hapus event?"
        subtitle={hapus ? `${hapus.nama_event} · ${fmt(hapus.tanggal, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}` : ""}
        onClose={() => setHapus(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setHapus(null)}>
              Batal
            </Button>
            <Button variant="danger" icon={Trash2} disabled={menghapus} onClick={konfirmasiHapus}>
              {menghapus ? "Menghapus…" : "Hapus"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-kmc-muted">Hasil forecasting yang sudah ada tetap tersimpan, tetapi tanda event di tanggal ini hilang. Tekan Perbarui di dashboard agar forecasting dihitung ulang.</p>
      </Modal>
    </div>
  );
}
