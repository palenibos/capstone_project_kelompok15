import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, History, Package, PackageCheck, PackageX, Pencil, Plus, Truck } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import { Input } from "../../components/internal/Field";
import api, { pesanError } from "../../utils/axios";
import { formatAngka, formatWaktu } from "../../utils/format";

const BADGE = { aman: ["success", "Aman"], menipis: ["warning", "Menipis"], habis: ["danger", "Habis"] };
const JENIS = { masuk: ["success", "Masuk"], keluar: ["neutral", "Keluar"], opname: ["warning", "Laporan staff"] };

function Ringkasan({ icon: Icon, label, nilai, warna }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-kmc-border bg-kmc-surface/80 p-5">
      <span className={`inline-flex size-11 items-center justify-center rounded-xl ${warna}`}>
        <Icon size={20} />
      </span>
      <div>
        <p className="text-xs text-kmc-muted2">{label}</p>
        <p className="text-2xl font-bold">{nilai}</p>
      </div>
    </div>
  );
}

export default function StokBahan() {
  const [bahan, setBahan] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [masuk, setMasuk] = useState(null); // bahan
  const [riwayat, setRiwayat] = useState(null); // { bahan, rows }
  const [form, setForm] = useState(null); // { bahan? }

  const ambil = () =>
    api
      .get("/bahan-baku")
      .then(({ data }) => data)
      .catch((e) => {
        toast.error(pesanError(e, "Gagal memuat stok"));
        return null;
      });

  const muat = useCallback(async () => {
    const data = await ambil();
    if (data) setBahan(data);
  }, []);

  useEffect(() => {
    let aktif = true;
    ambil().then((data) => {
      if (!aktif) return;
      if (data) setBahan(data);
      setMemuat(false);
    });
    return () => {
      aktif = false;
    };
  }, []);

  const peringatan = useMemo(() => bahan.filter((b) => b.status_aktif && b.status !== "aman"), [bahan]);

  const bukaRiwayat = async (b) => {
    try {
      const { data } = await api.get(`/bahan-baku/${b.id_bahan}/riwayat`);
      setRiwayat({ bahan: b, rows: data });
    } catch (e) {
      toast.error(pesanError(e, "Gagal memuat riwayat"));
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Ringkasan icon={Package} label="Jumlah bahan" nilai={bahan.length} warna="bg-kmc-acc/15 text-kmc-acc" />
        <Ringkasan icon={AlertTriangle} label="Menipis" nilai={bahan.filter((b) => b.status === "menipis").length} warna="bg-kmc-acc2/15 text-kmc-acc2" />
        <Ringkasan icon={PackageX} label="Habis" nilai={bahan.filter((b) => b.status === "habis").length} warna="bg-kmc-danger/15 text-kmc-danger" />
      </div>

      {peringatan.length > 0 && (
        <div role="status" className="rounded-2xl border border-kmc-acc/40 bg-kmc-acc/10 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-kmc-acc">
            <AlertTriangle size={16} /> {peringatan.length} bahan perlu segera direstok
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {peringatan.map((b) => (
              <li key={b.id_bahan} className="rounded-xl bg-kmc-bg2/60 px-3 py-1.5 text-xs text-kmc-muted">
                <span className="font-semibold text-white">{b.nama_bahan}</span>: {formatAngka(b.stok_saat_ini)} {b.satuan} (min. {formatAngka(b.stok_minimum)})
              </li>
            ))}
          </ul>
        </div>
      )}

      <Card
        icon={PackageCheck}
        title="Stok Bahan Baku"
        subtitle="Stok berkurang otomatis saat transaksi dibayar dan diperbarui oleh laporan staff."
        action={
          <Button icon={Plus} onClick={() => setForm({})}>
            Tambah Bahan
          </Button>
        }
      >
        {memuat ? (
          <p className="py-10 text-center text-sm text-kmc-muted2">Memuat stok...</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-kmc-border">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Bahan</th>
                  <th className="px-4 py-3 text-right font-semibold">Stok</th>
                  <th className="px-4 py-3 text-right font-semibold">Minimum</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Laporan terakhir staff</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kmc-border">
                {bahan.map((b) => (
                  <tr key={b.id_bahan} className={b.status_aktif ? "" : "opacity-50"}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{b.nama_bahan}</p>
                      <p className="text-xs text-kmc-muted2">{b.kategori_bahan || "-"}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatAngka(b.stok_saat_ini)} <span className="text-xs font-normal text-kmc-muted2">{b.satuan}</span>
                    </td>
                    <td className="px-4 py-3 text-right text-kmc-muted">{formatAngka(b.stok_minimum)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={BADGE[b.status][0]}>{BADGE[b.status][1]}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-kmc-muted">
                      {b.laporan_terakhir ? (
                        <>
                          <p>{b.laporan_terakhir.pelapor}</p>
                          <p className="text-kmc-muted2">{formatWaktu(b.laporan_terakhir.waktu)}</p>
                        </>
                      ) : (
                        <span className="text-kmc-muted2">Belum ada</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button variant="outline" icon={Truck} className="px-2.5 py-1.5" onClick={() => setMasuk(b)}>
                          Bahan Masuk
                        </Button>
                        <Button variant="ghost" icon={History} className="px-2.5 py-1.5" onClick={() => bukaRiwayat(b)} aria-label={`Riwayat ${b.nama_bahan}`} />
                        <Button variant="ghost" icon={Pencil} className="px-2.5 py-1.5" onClick={() => setForm({ bahan: b })} aria-label={`Ubah ${b.nama_bahan}`} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {masuk && <ModalMasuk bahan={masuk} onTutup={() => setMasuk(null)} onSelesai={muat} />}
      {form && <ModalBahan bahan={form.bahan} onTutup={() => setForm(null)} onSelesai={muat} />}

      <Modal open={!!riwayat} title={`Riwayat stok ${riwayat?.bahan.nama_bahan || ""}`} onClose={() => setRiwayat(null)} width="max-w-2xl">
        <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-kmc-border">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-kmc-surface2 text-xs text-kmc-muted2 uppercase">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Waktu</th>
                <th className="px-3 py-2.5 font-semibold">Jenis</th>
                <th className="px-3 py-2.5 text-right font-semibold">Jumlah</th>
                <th className="px-3 py-2.5 font-semibold">Stok</th>
                <th className="px-3 py-2.5 font-semibold">Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kmc-border">
              {riwayat?.rows.map((r) => (
                <tr key={r.id_riwayat_stok}>
                  <td className="px-3 py-2.5 text-xs text-kmc-muted">{formatWaktu(r.waktu)}</td>
                  <td className="px-3 py-2.5">
                    <Badge variant={JENIS[r.jenis_perubahan][0]}>{JENIS[r.jenis_perubahan][1]}</Badge>
                    {r.keterangan && <p className="mt-1 text-xs text-kmc-muted2">{r.keterangan}</p>}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-semibold ${r.jumlah < 0 ? "text-kmc-danger" : "text-kmc-success"}`}>
                    {r.jumlah > 0 ? "+" : ""}
                    {formatAngka(r.jumlah)}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-kmc-muted">
                    {formatAngka(r.stok_sebelum)} → {formatAngka(r.stok_sesudah)}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-kmc-muted">{r.pelapor || "Sistem"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}

function ModalMasuk({ bahan, onTutup, onSelesai }) {
  const [jumlah, setJumlah] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [error, setError] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);

  const simpan = async (e) => {
    e.preventDefault();
    const n = Number(jumlah);
    if (!jumlah || !Number.isFinite(n) || n <= 0) return setError("Jumlah masuk harus lebih dari 0");
    setMenyimpan(true);
    try {
      await api.post(`/bahan-baku/${bahan.id_bahan}/masuk`, { jumlah: n, keterangan: keterangan.trim() });
      toast.success(`${formatAngka(n)} ${bahan.satuan} ${bahan.nama_bahan} dicatat masuk`);
      await onSelesai();
      onTutup();
    } catch (e2) {
      setError(pesanError(e2, "Gagal mencatat bahan masuk"));
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <Modal open title="Catat Bahan Masuk" subtitle={`${bahan.nama_bahan} · stok sekarang ${formatAngka(bahan.stok_saat_ini)} ${bahan.satuan}`} onClose={onTutup} width="max-w-md">
      <form onSubmit={simpan} className="space-y-4" noValidate>
        <Input id="m-jumlah" type="number" min="0" step="any" inputMode="decimal" label={`Jumlah masuk (${bahan.satuan})`} value={jumlah} onChange={(e) => setJumlah(e.target.value)} error={error} />
        <Input id="m-ket" label="Keterangan / supplier" placeholder="contoh: Supplier Susu Segar Jaya" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onTutup}>
            Batal
          </Button>
          <Button type="submit" disabled={menyimpan}>
            {menyimpan ? "Menyimpan..." : "Simpan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ModalBahan({ bahan, onTutup, onSelesai }) {
  const ubah = !!bahan;
  const [form, setForm] = useState({
    nama_bahan: bahan?.nama_bahan || "",
    kategori_bahan: bahan?.kategori_bahan || "",
    satuan: bahan?.satuan || "",
    stok_saat_ini: "",
    stok_minimum: bahan ? String(bahan.stok_minimum) : "",
  });
  const [error, setError] = useState({});
  const [pesan, setPesan] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);
  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const simpan = async (e) => {
    e.preventDefault();
    const err = {};
    if (!form.nama_bahan.trim()) err.nama_bahan = "Nama bahan wajib diisi";
    if (!form.satuan.trim()) err.satuan = "Satuan wajib diisi";
    if (form.stok_minimum !== "" && !(Number(form.stok_minimum) >= 0)) err.stok_minimum = "Stok minimum tidak boleh negatif";
    if (!ubah && form.stok_saat_ini !== "" && !(Number(form.stok_saat_ini) >= 0)) err.stok_saat_ini = "Stok awal tidak boleh negatif";
    setError(err);
    setPesan("");
    if (Object.keys(err).length) return;

    const data = {
      nama_bahan: form.nama_bahan.trim(),
      kategori_bahan: form.kategori_bahan.trim(),
      satuan: form.satuan.trim(),
      stok_minimum: form.stok_minimum === "" ? 0 : Number(form.stok_minimum),
    };
    if (!ubah) data.stok_saat_ini = form.stok_saat_ini === "" ? 0 : Number(form.stok_saat_ini);

    setMenyimpan(true);
    try {
      if (ubah) await api.put(`/bahan-baku/${bahan.id_bahan}`, data);
      else await api.post("/bahan-baku", data);
      toast.success(ubah ? "Data bahan disimpan" : `${data.nama_bahan} ditambahkan`);
      await onSelesai();
      onTutup();
    } catch (e2) {
      const m = pesanError(e2, "Gagal menyimpan bahan");
      if (m === "Nama bahan sudah ada") setError({ nama_bahan: m });
      else setPesan(m);
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <Modal open title={ubah ? `Ubah ${bahan.nama_bahan}` : "Tambah Bahan Baku"} subtitle={ubah ? "Stok diubah lewat Bahan Masuk atau laporan staff" : undefined} onClose={onTutup}>
      <form onSubmit={simpan} className="space-y-4" noValidate>
        {pesan && <p className="rounded-xl border border-kmc-danger/40 bg-kmc-danger/10 px-3.5 py-2.5 text-sm text-kmc-danger">{pesan}</p>}
        <Input id="b-nama" name="nama_bahan" label="Nama bahan" value={form.nama_bahan} onChange={set} error={error.nama_bahan} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="b-kat" name="kategori_bahan" label="Kategori" placeholder="Kopi, Susu, Sirup…" value={form.kategori_bahan} onChange={set} />
          <Input id="b-satuan" name="satuan" label="Satuan" placeholder="gram, ml, pcs" value={form.satuan} onChange={set} error={error.satuan} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {!ubah && <Input id="b-stok" name="stok_saat_ini" type="number" min="0" step="any" label="Stok awal" value={form.stok_saat_ini} onChange={set} error={error.stok_saat_ini} />}
          <Input id="b-min" name="stok_minimum" type="number" min="0" step="any" label="Stok minimum" value={form.stok_minimum} onChange={set} error={error.stok_minimum} hint="Di bawah ini muncul peringatan restok" />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onTutup}>
            Batal
          </Button>
          <Button type="submit" disabled={menyimpan}>
            {menyimpan ? "Menyimpan..." : "Simpan"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
