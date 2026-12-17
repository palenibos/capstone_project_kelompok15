import { useCallback, useEffect, useState } from "react";
import { Check, History, ShieldCheck, Store, UserCog, Wrench } from "lucide-react";
import toast from "react-hot-toast";
import Avatar from "../../components/internal/Avatar";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import Modal from "../../components/internal/Modal";
import api, { pesanError } from "../../utils/axios";
import { ambilUser, LABEL_ROLE } from "../../utils/auth";

const AKSES = [
  {
    role: "admin",
    icon: ShieldCheck,
    akses: ["Dashboard & laporan transaksi", "Rekap presensi & denda", "Kelola pengguna & hak akses", "Stok bahan baku", "Voucher & reward", "Penanda event"],
  },
  { role: "kasir", icon: Store, akses: ["POS (buat pesanan & pembayaran)", "Transaksi & cetak struk", "Presensi"] },
  { role: "staff_operasional", icon: Wrench, akses: ["Presensi", "Lapor stok bahan baku"] },
];

const formatWaktu = (w) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(w));

export default function HakAkses() {
  const saya = ambilUser();
  const [akun, setAkun] = useState([]);
  const [riwayat, setRiwayat] = useState([]);
  const [pilih, setPilih] = useState(null); // { pengguna, role }
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);

  const ambil = () =>
    Promise.all([api.get("/users"), api.get("/riwayat-role")])
      .then(([{ data: users }, { data: log }]) => ({ akun: users.filter((u) => u.role !== "customer"), riwayat: log }))
      .catch((e) => {
        toast.error(pesanError(e, "Gagal memuat data hak akses"));
        return null;
      });

  const terapkan = (hasil) => {
    if (!hasil) return;
    setAkun(hasil.akun);
    setRiwayat(hasil.riwayat);
  };

  const muat = useCallback(async () => terapkan(await ambil()), []);

  useEffect(() => {
    let aktif = true;
    ambil().then((hasil) => aktif && terapkan(hasil));
    return () => {
      aktif = false;
    };
  }, []);

  const simpan = async () => {
    setMenyimpan(true);
    try {
      await api.patch(`/users/${pilih.pengguna.id}/role`, { role: pilih.role });
      toast.success(`Hak akses ${pilih.pengguna.fullName || pilih.pengguna.username} menjadi ${LABEL_ROLE[pilih.role]}`);
      setKonfirmasi(false);
      setPilih(null);
      await muat();
    } catch (e) {
      toast.error(pesanError(e, "Gagal mengubah hak akses"));
      setKonfirmasi(false);
    } finally {
      setMenyimpan(false);
    }
  };

  const nama = (u) => u.fullName || u.username;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-3">
        {AKSES.map((a) => (
          <Card key={a.role} icon={a.icon} title={LABEL_ROLE[a.role]} subtitle={`${akun.filter((u) => u.role === a.role).length} akun`}>
            <ul className="space-y-2">
              {a.akses.map((x) => (
                <li key={x} className="flex items-start gap-2 text-sm text-kmc-muted">
                  <Check size={16} className="mt-0.5 shrink-0 text-kmc-success" />
                  {x}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Card icon={UserCog} title="Hak Akses Akun Internal" subtitle="Customer tidak ditampilkan karena role-nya otomatis saat mendaftar.">
        <div className="overflow-x-auto rounded-xl border border-kmc-border">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Pengguna</th>
                <th className="px-4 py-3 font-semibold">Role saat ini</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kmc-border">
              {akun.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar nama={nama(u)} />
                      <div>
                        <p className="font-semibold text-white">
                          {nama(u)} {u.id === saya?.id && <span className="text-xs font-normal text-kmc-acc">(Anda)</span>}
                        </p>
                        <p className="text-xs text-kmc-muted2">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={u.role === "admin" ? "warning" : u.role === "kasir" ? "success" : "neutral"}>{LABEL_ROLE[u.role]}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={u.isActive ? "success" : "danger"}>{u.isActive ? "Aktif" : "Nonaktif"}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="outline" className="px-3 py-1.5" onClick={() => setPilih({ pengguna: u, role: u.role })}>
                      Ubah Hak Akses
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-kmc-muted2">
          Perubahan role langsung berlaku: pengguna diarahkan ke menu role barunya saat membuka halaman berikutnya.
        </p>
      </Card>

      <Card icon={History} title="Riwayat Perubahan Role" subtitle="Tercatat siapa yang mengubah dan kapan">
        {riwayat.length === 0 ? (
          <p className="text-sm text-kmc-muted2">Belum ada perubahan role.</p>
        ) : (
          <ul className="divide-y divide-kmc-border">
            {riwayat.slice(0, 10).map((r) => (
              <li key={r.id_riwayat_role} className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <p className="text-kmc-muted">
                  <span className="font-semibold text-white">{r.namaPengguna}</span>: {LABEL_ROLE[r.role_lama] || r.role_lama} →{" "}
                  <span className="font-semibold text-kmc-acc">{LABEL_ROLE[r.role_baru] || r.role_baru}</span>
                </p>
                <p className="text-xs text-kmc-muted2">
                  oleh {r.diubahOleh || "-"} · {formatWaktu(r.waktu)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={!!pilih && !konfirmasi}
        title={`Ubah hak akses ${pilih ? nama(pilih.pengguna) : ""}`}
        subtitle="Pilih role baru untuk akun ini"
        onClose={() => setPilih(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setPilih(null)}>
              Batal
            </Button>
            <Button disabled={!pilih || pilih.role === pilih.pengguna.role} onClick={() => setKonfirmasi(true)}>
              Lanjutkan
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          {AKSES.map((a) => {
            const dipilih = pilih?.role === a.role;
            return (
              <button
                key={a.role}
                type="button"
                onClick={() => setPilih((p) => ({ ...p, role: a.role }))}
                className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                  dipilih ? "border-kmc-acc bg-kmc-acc/10" : "border-kmc-border hover:bg-kmc-surface2"
                }`}
                aria-pressed={dipilih}
              >
                <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl ${dipilih ? "bg-kmc-acc text-kmc-on" : "bg-kmc-surface2 text-kmc-acc"}`}>
                  <a.icon size={18} />
                </span>
                <span>
                  <span className="flex items-center gap-2 font-semibold text-white">
                    {LABEL_ROLE[a.role]}
                    {pilih?.pengguna.role === a.role && <Badge>Saat ini</Badge>}
                  </span>
                  <span className="mt-0.5 block text-xs text-kmc-muted2">{a.akses.join(" · ")}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Modal>

      <Modal
        open={konfirmasi}
        title="Konfirmasi perubahan hak akses"
        onClose={() => setKonfirmasi(false)}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setKonfirmasi(false)}>
              Kembali
            </Button>
            <Button onClick={simpan} disabled={menyimpan}>
              {menyimpan ? "Menyimpan..." : "Ya, simpan"}
            </Button>
          </>
        }
      >
        {pilih && (
          <p className="text-sm text-kmc-muted">
            Role <span className="font-semibold text-white">{nama(pilih.pengguna)}</span> akan diubah dari{" "}
            <span className="font-semibold text-white">{LABEL_ROLE[pilih.pengguna.role]}</span> menjadi{" "}
            <span className="font-semibold text-kmc-acc">{LABEL_ROLE[pilih.role]}</span>. Perubahan dicatat di riwayat.
          </p>
        )}
      </Modal>
    </div>
  );
}
