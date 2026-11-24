import { useCallback, useEffect, useState } from "react";
import { Gift, History, Pencil, Plus } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import { Input, Select } from "../../components/internal/Field";
import api, { pesanError } from "../../utils/axios";
import { formatRupiah, formatWaktu } from "../../utils/format";

const JENIS = { voucher: "Voucher", menu_gratis: "Menu gratis", event: "Event" };
const STATUS = { aktif: ["success", "Aktif"], terpakai: ["neutral", "Terpakai"], kedaluwarsa: ["danger", "Kedaluwarsa"] };
const tgl = (t) => (t ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`)) : "Tanpa batas");
const hariIni = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

export default function VoucherReward() {
  const [reward, setReward] = useState([]);
  const [penukaran, setPenukaran] = useState([]);
  const [form, setForm] = useState(null);

  const ambil = () =>
    Promise.all([api.get("/reward"), api.get("/reward/penukaran")])
      .then(([a, b]) => ({ reward: a.data, penukaran: b.data }))
      .catch((e) => {
        toast.error(pesanError(e, "Data reward gagal dimuat"));
        return null;
      });
  const terapkan = (h) => {
    if (!h) return;
    setReward(h.reward);
    setPenukaran(h.penukaran);
  };
  const muat = useCallback(async () => terapkan(await ambil()), []);

  useEffect(() => {
    let aktif = true;
    ambil().then((h) => aktif && terapkan(h));
    return () => {
      aktif = false;
    };
  }, []);

  const toggle = async (r) => {
    try {
      await api.put(`/reward/${r.id_reward}`, { status_aktif: !r.status_aktif });
      toast.success(`${r.nama_reward} ${r.status_aktif ? "dinonaktifkan" : "diaktifkan"}`);
      await muat();
    } catch (e) {
      toast.error(pesanError(e, "Gagal mengubah status"));
    }
  };

  return (
    <div className="space-y-5">
      <Card
        icon={Gift}
        title="Reward Penukaran Poin"
        subtitle="Customer mendapat 1 poin setiap Rp25.000 dari total yang dibayar."
        action={
          <Button icon={Plus} onClick={() => setForm({})}>
            Tambah Reward
          </Button>
        }
      >
        <div className="overflow-x-auto rounded-xl border border-kmc-border">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Reward</th>
                <th className="px-4 py-3 text-right font-semibold">Poin</th>
                <th className="px-4 py-3 text-right font-semibold">Potongan</th>
                <th className="px-4 py-3 text-right font-semibold">Sisa kuota</th>
                <th className="px-4 py-3 text-right font-semibold">Ditukar / terpakai</th>
                <th className="px-4 py-3 font-semibold">Berlaku s.d.</th>
                <th className="px-4 py-3 font-semibold">Aktif</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kmc-border">
              {reward.map((r) => {
                const lewat = r.berlaku_hingga && r.berlaku_hingga < hariIni();
                return (
                  <tr key={r.id_reward} className={r.status_aktif ? "" : "opacity-60"}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{r.nama_reward}</p>
                      <p className="text-xs text-kmc-muted2">{JENIS[r.jenis_reward]}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{r.poin_dibutuhkan}</td>
                    <td className="px-4 py-3 text-right text-kmc-muted">{r.nilai_potongan ? formatRupiah(r.nilai_potongan) : "-"}</td>
                    <td className="px-4 py-3 text-right">{r.kuota === 0 ? <Badge variant="danger">Habis</Badge> : r.kuota}</td>
                    <td className="px-4 py-3 text-right text-kmc-muted">
                      {r.ditukar} / {r.terpakai}
                    </td>
                    <td className="px-4 py-3 text-kmc-muted">{lewat ? <Badge variant="danger">Lewat · {tgl(r.berlaku_hingga)}</Badge> : tgl(r.berlaku_hingga)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={r.status_aktif}
                        aria-label={`Aktifkan ${r.nama_reward}`}
                        onClick={() => toggle(r)}
                        className={`relative h-6 w-11 rounded-full transition cursor-pointer ${r.status_aktif ? "bg-kmc-success" : "bg-kmc-surface2"}`}
                      >
                        <span className={`absolute top-0.5 size-5 rounded-full bg-white transition ${r.status_aktif ? "left-[22px]" : "left-0.5"}`} />
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" icon={Pencil} className="px-2.5 py-1.5" onClick={() => setForm({ reward: r })}>
                        Ubah
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card icon={History} title="Penukaran Terbaru">
        {penukaran.length === 0 ? (
          <p className="text-sm text-kmc-muted2">Belum ada penukaran.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-kmc-border">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Kode</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Reward</th>
                  <th className="px-4 py-3 font-semibold">Waktu</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kmc-border">
                {penukaran.map((v) => (
                  <tr key={v.id_penukaran}>
                    <td className="px-4 py-3 font-mono font-semibold text-kmc-acc">{v.kode_voucher}</td>
                    <td className="px-4 py-3">{v.customer}</td>
                    <td className="px-4 py-3 text-kmc-muted">{v.nama_reward}</td>
                    <td className="px-4 py-3 text-xs text-kmc-muted">{formatWaktu(v.waktu_tukar)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={STATUS[v.status_penukaran][0]}>{STATUS[v.status_penukaran][1]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {form && <FormReward reward={form.reward} onTutup={() => setForm(null)} onSelesai={muat} />}
    </div>
  );
}

function FormReward({ reward, onTutup, onSelesai }) {
  const ubah = !!reward;
  const [f, setF] = useState({
    nama_reward: reward?.nama_reward || "",
    jenis_reward: reward?.jenis_reward || "voucher",
    poin_dibutuhkan: reward ? String(reward.poin_dibutuhkan) : "",
    nilai_potongan: reward ? String(reward.nilai_potongan) : "",
    kuota: reward ? String(reward.kuota) : "",
    berlaku_hingga: reward?.berlaku_hingga || "",
  });
  const [err, setErr] = useState({});
  const [pesan, setPesan] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);
  const set = (e) => setF((x) => ({ ...x, [e.target.name]: e.target.value }));
  const bulat = (v) => /^\d+$/.test(String(v).trim());

  const simpan = async (e) => {
    e.preventDefault();
    const x = {};
    if (!f.nama_reward.trim()) x.nama_reward = "Nama reward wajib diisi";
    if (!bulat(f.poin_dibutuhkan) || Number(f.poin_dibutuhkan) <= 0) x.poin_dibutuhkan = "Isi bilangan bulat lebih dari 0";
    if (f.jenis_reward !== "event" && (!bulat(f.nilai_potongan) || Number(f.nilai_potongan) <= 0)) x.nilai_potongan = "Isi nilai potongan dalam rupiah";
    if (!bulat(f.kuota)) x.kuota = "Isi bilangan bulat 0 atau lebih";
    setErr(x);
    setPesan("");
    if (Object.keys(x).length) return;

    const data = {
      nama_reward: f.nama_reward.trim(),
      jenis_reward: f.jenis_reward,
      poin_dibutuhkan: Number(f.poin_dibutuhkan),
      nilai_potongan: f.jenis_reward === "event" ? Number(f.nilai_potongan || 0) : Number(f.nilai_potongan),
      kuota: Number(f.kuota),
      berlaku_hingga: f.berlaku_hingga || null,
    };
    setMenyimpan(true);
    try {
      if (ubah) await api.put(`/reward/${reward.id_reward}`, data);
      else await api.post("/reward", data);
      toast.success(ubah ? "Reward disimpan" : `${data.nama_reward} ditambahkan`);
      await onSelesai();
      onTutup();
    } catch (e2) {
      setPesan(pesanError(e2, "Gagal menyimpan reward"));
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <Modal open title={ubah ? `Ubah ${reward.nama_reward}` : "Tambah Reward"} onClose={onTutup}>
      <form onSubmit={simpan} className="space-y-4" noValidate>
        {pesan && <p className="rounded-xl border border-kmc-danger/40 bg-kmc-danger/10 px-3.5 py-2.5 text-sm text-kmc-danger">{pesan}</p>}
        <Input id="r-nama" name="nama_reward" label="Nama reward" value={f.nama_reward} onChange={set} error={err.nama_reward} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select id="r-jenis" name="jenis_reward" label="Jenis" value={f.jenis_reward} onChange={set}>
            <option value="voucher">Voucher potongan</option>
            <option value="menu_gratis">Menu gratis</option>
            <option value="event">Event (tiket, tidak memotong harga)</option>
          </Select>
          <Input id="r-poin" name="poin_dibutuhkan" type="number" min="1" label="Poin dibutuhkan" value={f.poin_dibutuhkan} onChange={set} error={err.poin_dibutuhkan} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="r-nilai"
            name="nilai_potongan"
            type="number"
            min="0"
            label="Nilai potongan (Rp)"
            value={f.nilai_potongan}
            onChange={set}
            error={err.nilai_potongan}
            hint={f.jenis_reward === "menu_gratis" ? "Isi seharga menu yang digratiskan" : f.jenis_reward === "event" ? "Boleh 0" : undefined}
          />
          <Input id="r-kuota" name="kuota" type="number" min="0" label="Kuota" value={f.kuota} onChange={set} error={err.kuota} />
        </div>
        <Input id="r-berlaku" name="berlaku_hingga" type="date" label="Berlaku hingga" value={f.berlaku_hingga} onChange={set} hint="Kosongkan bila tanpa batas" className="[color-scheme:dark]" />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onTutup}>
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
