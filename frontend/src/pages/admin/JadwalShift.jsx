import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarRange, ChevronLeft, ChevronRight, RotateCcw, Save } from "lucide-react";
import toast from "react-hot-toast";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import api, { pesanError } from "../../utils/axios";

const hariIniWib = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const geser = (t, n) => {
  const d = new Date(`${t}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const senin = (t) => {
  const hari = new Date(`${t}T00:00:00Z`).getUTCDay();
  return geser(t, hari === 0 ? -6 : 1 - hari);
};
const fmt = (t, opsi) => new Intl.DateTimeFormat("id-ID", { ...opsi, timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`));
const kunci = (id, t) => `${id}|${t}`;

// Hari tidak masuk. Karyawan tidak bisa absen di hari-hari ini.
const TIDAK_MASUK = {
  libur: { label: "Libur", gaya: "bg-white/5 text-kmc-muted2 hover:bg-white/10" },
  izin: { label: "Izin", gaya: "bg-kmc-success/10 text-kmc-success hover:bg-kmc-success/20" },
  sakit: { label: "Sakit", gaya: "bg-kmc-danger/10 text-kmc-danger hover:bg-kmc-danger/20" },
};

// Nilai sel dari server: "HH:MM", "libur", "izin", "sakit", atau "" (tidak ada jadwal).
const petaServer = (jadwal) =>
  Object.fromEntries(jadwal.map((j) => [kunci(j.id_karyawan, j.tanggal), j.libur ? j.keterangan || "libur" : j.jam_masuk.slice(0, 5)]));

// Admin mengisi jam masuk tiap karyawan per hari (shift pagi/sore bebas), atau menandai libur, izin, atau sakit.
export default function JadwalShift({ onTersimpan }) {
  const [awalMinggu, setAwalMinggu] = useState(() => senin(hariIniWib()));
  const [data, setData] = useState(null); // { hari, karyawan, jadwal }
  const [galat, setGalat] = useState("");
  const [ubah, setUbah] = useState({}); // kunci -> nilai sel yang belum disimpan
  const [menyimpan, setMenyimpan] = useState(false);

  const ambil = useCallback(
    () =>
      api
        .get("/presensi/jadwal", { params: { mulai: awalMinggu } })
        .then(({ data: d }) => ({ d }))
        .catch((e) => ({ e: pesanError(e, "Jadwal gagal dimuat") })),
    [awalMinggu]
  );
  const terapkan = ({ d, e }) => {
    if (e) return setGalat(e);
    setGalat("");
    setData(d);
    setUbah({});
  };

  useEffect(() => {
    let aktif = true;
    ambil().then((h) => aktif && terapkan(h));
    return () => {
      aktif = false;
    };
  }, [ambil]);

  const asli = useMemo(() => (data ? petaServer(data.jadwal) : {}), [data]);
  const nilai = (k) => (k in ubah ? ubah[k] : asli[k] || "");
  const perubahan = Object.entries(ubah).filter(([k, v]) => v !== (asli[k] || ""));
  const set = (id, t, v) => setUbah((u) => ({ ...u, [kunci(id, t)]: v }));
  const pindahMinggu = (t) => {
    setData(null);
    setAwalMinggu(t);
  };

  const simpan = async () => {
    setMenyimpan(true);
    try {
      const items = perubahan.map(([k, v]) => {
        const [id, tanggal] = k.split("|");
        const dasar = { id_karyawan: Number(id), tanggal };
        if (TIDAK_MASUK[v]) return { ...dasar, libur: true, keterangan: v === "libur" ? null : v };
        return { ...dasar, jam_masuk: v || null, libur: false };
      });
      const { data: r } = await api.put("/presensi/jadwal", { items });
      toast.success(r.presensi_dihitung_ulang ? `Jadwal tersimpan · denda ${r.presensi_dihitung_ulang} absen dihitung ulang` : "Jadwal tersimpan");
      terapkan(await ambil());
      onTersimpan?.();
    } catch (e) {
      toast.error(pesanError(e, "Jadwal gagal disimpan"));
    } finally {
      setMenyimpan(false);
    }
  };

  const adaPerubahan = perubahan.length > 0;
  const kunciNavigasi = adaPerubahan ? "Simpan atau batalkan perubahan dulu" : undefined;
  const hariIni = hariIniWib();
  const mingguIni = senin(hariIni);
  const hari = data?.hari || Array.from({ length: 7 }, (_, i) => geser(awalMinggu, i));

  return (
    <Card
      icon={CalendarRange}
      title={`Jadwal Shift · ${fmt(hari[0], { day: "numeric", month: "short" })} – ${fmt(hari[6], { day: "numeric", month: "short", year: "numeric" })}`}
      subtitle="Keterlambatan karyawan dihitung dari jam masuk di hari itu"
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={ChevronLeft} className="px-3 py-2" disabled={adaPerubahan} title={kunciNavigasi} onClick={() => pindahMinggu(geser(awalMinggu, -7))}>
            Minggu lalu
          </Button>
          {awalMinggu !== mingguIni && (
            <Button variant="outline" className="px-3 py-2" disabled={adaPerubahan} title={kunciNavigasi} onClick={() => pindahMinggu(mingguIni)}>
              Minggu ini
            </Button>
          )}
          <Button variant="outline" className="px-3 py-2" disabled={adaPerubahan} title={kunciNavigasi} onClick={() => pindahMinggu(geser(awalMinggu, 7))}>
            Minggu depan <ChevronRight size={16} />
          </Button>
        </div>
      }
    >
      {galat ? (
        <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="font-semibold text-kmc-danger">{galat}</p>
          <Button variant="outline" onClick={() => ambil().then(terapkan)}>
            Coba lagi
          </Button>
        </div>
      ) : !data ? (
        <p className="py-10 text-center text-sm text-kmc-muted2">Memuat jadwal…</p>
      ) : data.karyawan.length === 0 ? (
        <p className="py-10 text-center text-sm text-kmc-muted2">Belum ada kasir atau staff operasional yang aktif.</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-kmc-border">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2">
                <tr>
                  <th className="px-4 py-3 font-semibold uppercase">Karyawan</th>
                  {hari.map((t) => (
                    <th key={t} className={`px-2 py-3 text-center font-semibold ${t === hariIni ? "text-kmc-acc" : ""}`}>
                      <span className="block uppercase">{fmt(t, { weekday: "short" })}</span>
                      <span className="block font-normal">{fmt(t, { day: "numeric", month: "short" })}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-kmc-border">
                {data.karyawan.map((k) => (
                  <tr key={k.id_karyawan}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{k.nama}</p>
                      <p className="text-xs text-kmc-muted2">{k.jabatan}</p>
                    </td>
                    {hari.map((t) => {
                      const v = nilai(kunci(k.id_karyawan, t));
                      const label = `${k.nama} ${fmt(t, { weekday: "long", day: "numeric", month: "long" })}`;
                      return (
                        <td key={t} className="px-1.5 py-2 text-center align-top">
                          {TIDAK_MASUK[v] ? (
                            <button
                              type="button"
                              onClick={() => set(k.id_karyawan, t, "")}
                              aria-label={`Batal ${v} ${label}`}
                              title={`Klik untuk batal ${v}`}
                              className={`w-full cursor-pointer rounded-lg py-2 text-xs font-semibold ${TIDAK_MASUK[v].gaya}`}
                            >
                              {TIDAK_MASUK[v].label}
                            </button>
                          ) : (
                            <input
                              type="time"
                              aria-label={`Jam masuk ${label}`}
                              value={v}
                              onChange={(e) => set(k.id_karyawan, t, e.target.value)}
                              className="w-full rounded-lg border border-kmc-border bg-kmc-bg2/60 px-1.5 py-1.5 text-center text-sm text-white [color-scheme:dark] outline-none focus:border-kmc-acc"
                            />
                          )}
                          <div className="mt-1 flex justify-center gap-1.5 text-[10px]">
                            {Object.keys(TIDAK_MASUK)
                              .filter((o) => o !== v)
                              .map((o) => (
                                <button
                                  key={o}
                                  type="button"
                                  onClick={() => set(k.id_karyawan, t, o)}
                                  aria-label={`${TIDAK_MASUK[o].label} ${label}`}
                                  className="cursor-pointer text-kmc-muted2 underline hover:text-white"
                                >
                                  {o}
                                </button>
                              ))}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
            {adaPerubahan && <p className="mr-auto text-sm text-kmc-muted">{perubahan.length} perubahan belum disimpan</p>}
            <Button variant="outline" icon={RotateCcw} onClick={() => setUbah({})} disabled={!adaPerubahan || menyimpan}>
              Batal
            </Button>
            <Button icon={Save} onClick={simpan} disabled={!adaPerubahan || menyimpan}>
              {menyimpan ? "Menyimpan…" : "Simpan"}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
