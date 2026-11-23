import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Search, UserCheck, UserPlus, Users, UserX } from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "../../components/internal/Avatar";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import EmptyState from "../../components/internal/EmptyState";
import Modal from "../../components/internal/Modal";
import Tabs from "../../components/internal/Tabs";
import FormPengguna from "./FormPengguna";
import api, { pesanError } from "../../utils/axios";
import { ambilUser, LABEL_ROLE } from "../../utils/auth";

const PER_HALAMAN = 8;
const URUTAN_TAB = ["semua", "admin", "kasir", "staff_operasional", "customer"];
const VARIAN_ROLE = { admin: "warning", kasir: "success", staff_operasional: "neutral", customer: "neutral" };

export default function KelolaPengguna() {
  const saya = ambilUser();
  const [daftar, setDaftar] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [tab, setTab] = useState("semua");
  const [cari, setCari] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [form, setForm] = useState(null); // null | { mode: "tambah" } | { mode: "ubah", pengguna }
  const [konfirmasi, setKonfirmasi] = useState(null);
  const [menyimpan, setMenyimpan] = useState(false);

  const ambil = () =>
    api
      .get("/users")
      .then(({ data }) => data)
      .catch((e) => {
        toast.error(pesanError(e, "Gagal memuat pengguna"));
        return null;
      });

  const muat = useCallback(async () => {
    const data = await ambil();
    if (data) setDaftar(data);
  }, []);

  useEffect(() => {
    let aktif = true;
    ambil().then((data) => {
      if (!aktif) return;
      if (data) setDaftar(data);
      setMemuat(false);
    });
    return () => {
      aktif = false;
    };
  }, []);

  const jumlah = useMemo(() => {
    const j = { semua: daftar.length };
    for (const r of URUTAN_TAB.slice(1)) j[r] = daftar.filter((u) => u.role === r).length;
    return j;
  }, [daftar]);

  const tersaring = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return daftar.filter(
      (u) =>
        (tab === "semua" || u.role === tab) &&
        (!kata || [u.fullName, u.username, u.email].some((v) => v?.toLowerCase().includes(kata)))
    );
  }, [daftar, tab, cari]);

  const totalHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN));
  const hal = Math.min(halaman, totalHalaman);
  const tampil = tersaring.slice((hal - 1) * PER_HALAMAN, hal * PER_HALAMAN);

  const simpan = async (data) => {
    setMenyimpan(true);
    try {
      if (form.mode === "tambah") {
        await api.post("/users", data);
        toast.success(`Akun ${data.fullName} ditambahkan`);
      } else {
        await api.put(`/users/${form.pengguna.id}`, data);
        toast.success("Perubahan disimpan");
      }
      setForm(null);
      await muat();
      return null;
    } catch (e) {
      return pesanError(e, "Gagal menyimpan");
    } finally {
      setMenyimpan(false);
    }
  };

  const ubahStatus = async () => {
    const { pengguna } = konfirmasi;
    setMenyimpan(true);
    try {
      await api.patch(`/users/${pengguna.id}/status`, { isActive: !pengguna.isActive });
      toast.success(`Akun ${pengguna.fullName || pengguna.username} ${pengguna.isActive ? "dinonaktifkan" : "diaktifkan"}`);
      setKonfirmasi(null);
      await muat();
    } catch (e) {
      toast.error(pesanError(e, "Gagal mengubah status"));
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card
        icon={Users}
        title="Daftar Pengguna"
        subtitle="Akun admin, kasir, dan staff dibuat di sini. Customer mendaftar sendiri."
        action={
          <Button icon={UserPlus} onClick={() => setForm({ mode: "tambah" })}>
            Tambah Pengguna
          </Button>
        }
      >
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Tabs
            value={tab}
            onChange={(v) => {
              setTab(v);
              setHalaman(1);
            }}
            items={URUTAN_TAB.map((v) => ({ value: v, label: v === "semua" ? "Semua" : LABEL_ROLE[v], count: jumlah[v] }))}
          />
          <label className="relative block xl:w-72">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-kmc-muted2" />
            <input
              value={cari}
              onChange={(e) => {
                setCari(e.target.value);
                setHalaman(1);
              }}
              placeholder="Cari nama, username, email"
              aria-label="Cari pengguna"
              className="w-full rounded-xl border border-kmc-border bg-kmc-bg2/60 py-2.5 pr-3 pl-9 text-sm text-white outline-none placeholder:text-kmc-muted2/60 focus:border-kmc-acc"
            />
          </label>
        </div>

        {memuat ? (
          <p className="py-10 text-center text-sm text-kmc-muted2">Memuat data pengguna...</p>
        ) : tampil.length === 0 ? (
          <EmptyState icon={Users} title="Tidak ada pengguna">
            Tidak ada pengguna yang cocok dengan filter atau pencarian.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-kmc-border">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Pengguna</th>
                  <th className="px-4 py-3 font-semibold">Username</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Jabatan</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kmc-border">
                {tampil.map((u) => {
                  const diriSendiri = u.id === saya?.id;
                  return (
                    <tr key={u.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar nama={u.fullName || u.username} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">
                              {u.fullName || u.username} {diriSendiri && <span className="text-xs font-normal text-kmc-acc">(Anda)</span>}
                            </p>
                            <p className="truncate text-xs text-kmc-muted2">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-kmc-muted">{u.username}</td>
                      <td className="px-4 py-3">
                        <Badge variant={VARIAN_ROLE[u.role]}>{LABEL_ROLE[u.role]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-kmc-muted">{u.jabatan || "-"}</td>
                      <td className="px-4 py-3">
                        <Badge variant={u.isActive ? "success" : "danger"}>{u.isActive ? "Aktif" : "Nonaktif"}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {u.role !== "customer" && (
                            <Button variant="ghost" icon={Pencil} className="px-2.5 py-1.5" onClick={() => setForm({ mode: "ubah", pengguna: u })}>
                              Ubah
                            </Button>
                          )}
                          {!diriSendiri && (
                            <Button
                              variant={u.isActive ? "danger" : "outline"}
                              icon={u.isActive ? UserX : UserCheck}
                              className="px-2.5 py-1.5"
                              onClick={() => setKonfirmasi({ pengguna: u })}
                            >
                              {u.isActive ? "Nonaktifkan" : "Aktifkan"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-3 text-xs text-kmc-muted2 sm:flex-row sm:items-center sm:justify-between">
          <p>Data customer hanya dapat diubah oleh customer melalui profilnya.</p>
          {tersaring.length > PER_HALAMAN && (
            <div className="flex items-center gap-2">
              <Button variant="outline" icon={ChevronLeft} className="px-2 py-1.5" disabled={hal <= 1} onClick={() => setHalaman(hal - 1)} aria-label="Halaman sebelumnya" />
              <span>
                Halaman {hal} dari {totalHalaman}
              </span>
              <Button variant="outline" icon={ChevronRight} className="px-2 py-1.5" disabled={hal >= totalHalaman} onClick={() => setHalaman(hal + 1)} aria-label="Halaman berikutnya" />
            </div>
          )}
        </div>
      </Card>

      {form && (
        <FormPengguna
          mode={form.mode}
          awal={form.pengguna}
          daftar={daftar}
          menyimpan={menyimpan}
          onBatal={() => setForm(null)}
          onSimpan={simpan}
        />
      )}

      <Modal
        open={!!konfirmasi}
        title={konfirmasi?.pengguna.isActive ? `Nonaktifkan akun ${konfirmasi?.pengguna.fullName || konfirmasi?.pengguna.username}?` : `Aktifkan akun ${konfirmasi?.pengguna.fullName || konfirmasi?.pengguna.username}?`}
        onClose={() => setKonfirmasi(null)}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setKonfirmasi(null)}>
              Batal
            </Button>
            <Button variant={konfirmasi?.pengguna.isActive ? "danger" : "primary"} onClick={ubahStatus} disabled={menyimpan}>
              {konfirmasi?.pengguna.isActive ? "Ya, nonaktifkan" : "Ya, aktifkan"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-kmc-muted">
          {konfirmasi?.pengguna.isActive
            ? "Pengguna tidak bisa login dan langsung keluar dari sesinya. Riwayat transaksi dan presensinya tetap tersimpan."
            : "Pengguna bisa login kembali dengan kata sandi yang sama."}
        </p>
      </Modal>
    </div>
  );
}
