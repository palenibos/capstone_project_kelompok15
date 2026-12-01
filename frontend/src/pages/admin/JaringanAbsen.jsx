import { useCallback, useEffect, useState } from "react";
import { Plus, RotateCcw, Save, Trash2, Wifi } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import api, { pesanError } from "../../utils/axios";

const KOTAK =
  "w-full rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3 py-2 text-sm text-white outline-none placeholder:text-kmc-muted2/60 focus:border-kmc-acc";

const dariServer = (d) => ({ aktif: d.aktif, jaringan: d.jaringan.map((j) => ({ ...j })) });

// Admin menentukan jaringan (WiFi) kafe; karyawan hanya bisa absen saat tersambung ke jaringan itu.
// Server mengenali jaringan dari alamat IP perangkat, bukan dari nama WiFi.
export default function JaringanAbsen() {
  const [data, setData] = useState(null); // respons server
  const [form, setForm] = useState(null); // { aktif, jaringan: [{ alamat, nama }] }
  const [galat, setGalat] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);

  const ambil = useCallback(
    () =>
      api
        .get("/pengaturan/absen")
        .then(({ data: d }) => ({ d }))
        .catch((e) => ({ e: pesanError(e, "Pengaturan gagal dimuat") })),
    []
  );
  const terapkan = ({ d, e }) => {
    if (e) return setGalat(e);
    setGalat("");
    setData(d);
    setForm(dariServer(d));
  };

  useEffect(() => {
    let aktif = true;
    ambil().then((h) => aktif && terapkan(h));
    return () => {
      aktif = false;
    };
  }, [ambil]);

  if (galat) {
    return (
      <Card icon={Wifi} title="Absen Hanya dari WiFi Kafe">
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="font-semibold text-kmc-danger">{galat}</p>
          <Button variant="outline" onClick={() => ambil().then(terapkan)}>
            Coba lagi
          </Button>
        </div>
      </Card>
    );
  }
  if (!data || !form) return <p className="py-10 text-center text-sm text-kmc-muted2">Memuat pengaturan…</p>;

  const berubah = JSON.stringify(form) !== JSON.stringify(dariServer(data));
  const sudahAda = form.jaringan.some((j) => j.alamat.trim() === data.saran);
  const ubahJaringan = (i, kunci, nilai) => setForm((f) => ({ ...f, jaringan: f.jaringan.map((j, n) => (n === i ? { ...j, [kunci]: nilai } : j)) }));
  const tambah = (alamat = "", nama = "") => setForm((f) => ({ ...f, jaringan: [...f.jaringan, { alamat, nama }] }));
  const hapus = (i) => setForm((f) => ({ ...f, jaringan: f.jaringan.filter((_, n) => n !== i) }));

  const simpan = async () => {
    setMenyimpan(true);
    try {
      const { data: d } = await api.put("/pengaturan/absen", form);
      terapkan({ d });
      toast.success("Pengaturan jaringan tersimpan");
    } catch (e) {
      toast.error(pesanError(e, "Pengaturan gagal disimpan"));
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <Card icon={Wifi} title="Absen Hanya dari WiFi Kafe" subtitle="Karyawan hanya bisa absen masuk dan pulang saat tersambung ke jaringan kafe">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-kmc-border bg-kmc-surface2/40 p-4">
          <div>
            <p className="font-semibold text-white">Batasi absen ke jaringan kafe</p>
            <p className="text-sm text-kmc-muted2">{form.aktif ? "Aktif: absen dari luar jaringan kafe ditolak" : "Nonaktif: karyawan bisa absen dari jaringan mana saja"}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.aktif}
            aria-label="Batasi absen ke jaringan kafe"
            onClick={() => setForm((f) => ({ ...f, aktif: !f.aktif }))}
            className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition ${form.aktif ? "bg-kmc-acc" : "bg-white/15"}`}
          >
            <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition ${form.aktif ? "translate-x-5" : ""}`} />
          </button>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-kmc-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <p className="text-kmc-muted2">Jaringan yang kamu pakai sekarang</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold text-white">{data.saran}</span>
              <Badge variant={data.ip_kamu_terdaftar ? "success" : "neutral"}>{data.ip_kamu_terdaftar ? "Terdaftar" : "Belum terdaftar"}</Badge>
            </p>
          </div>
          <Button variant="outline" icon={Plus} disabled={sudahAda || form.jaringan.length >= 10} onClick={() => tambah(data.saran, form.jaringan.length ? "" : "WiFi Kosan Mantan")}>
            Pakai jaringan ini
          </Button>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-kmc-muted">Jaringan kafe</p>
          {form.jaringan.length === 0 ? (
            <p className="rounded-xl border border-dashed border-kmc-border px-4 py-5 text-center text-sm text-kmc-muted2">
              Belum ada jaringan. Buka halaman ini dari perangkat yang tersambung ke WiFi kafe, lalu tekan Pakai jaringan ini.
            </p>
          ) : (
            form.jaringan.map((j, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-xl border border-kmc-border p-3 sm:flex-row sm:items-center">
                <input
                  aria-label={`Nama jaringan ${i + 1}`}
                  placeholder="Nama, mis. WiFi Kosan Mantan"
                  maxLength={50}
                  value={j.nama}
                  onChange={(e) => ubahJaringan(i, "nama", e.target.value)}
                  className={`${KOTAK} sm:w-64`}
                />
                <input
                  aria-label={`Alamat jaringan ${i + 1}`}
                  placeholder="mis. 203.0.113.5 atau 192.168.1.0/24"
                  value={j.alamat}
                  onChange={(e) => ubahJaringan(i, "alamat", e.target.value)}
                  className={`${KOTAK} font-mono`}
                />
                <Button variant="ghost" icon={Trash2} aria-label={`Hapus jaringan ${i + 1}`} className="self-end px-2.5 sm:self-auto" onClick={() => hapus(i)} />
              </div>
            ))
          )}
          <Button variant="ghost" icon={Plus} className="px-2.5" disabled={form.jaringan.length >= 10} onClick={() => tambah()}>
            Tambah manual
          </Button>
        </div>

        <p className="text-xs text-kmc-muted2">
          Jaringan dikenali dari alamat IP, bukan nama WiFi. Jika internet kafe berganti alamat, absen karyawan akan ditolak: buka halaman ini dari WiFi kafe dan tekan Pakai jaringan ini lagi.
        </p>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-kmc-border pt-4">
          {berubah && <p className="mr-auto text-sm text-kmc-muted">Perubahan belum disimpan</p>}
          <Button variant="outline" icon={RotateCcw} disabled={!berubah || menyimpan} onClick={() => setForm(dariServer(data))}>
            Batal
          </Button>
          <Button icon={Save} disabled={!berubah || menyimpan} onClick={simpan}>
            {menyimpan ? "Menyimpan…" : "Simpan"}
          </Button>
        </div>
      </div>
    </Card>
  );
}
