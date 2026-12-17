import { useState } from "react";
import Button from "../../components/internal/Button";
import Modal from "../../components/internal/Modal";
import PasswordInput from "../../components/PasswordInput";
import { Input, Select } from "../../components/internal/Field";
import { LABEL_ROLE } from "../../utils/auth";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const JABATAN_BAWAAN = { kasir: "Kasir", staff_operasional: "Barista" };

// Modal tambah/ubah akun internal. Role hanya dipilih saat menambah;
// perubahan role sesudahnya lewat halaman Hak Akses (tercatat di riwayat).
export default function FormPengguna({ mode, awal, daftar, menyimpan, onBatal, onSimpan }) {
  const ubahMode = mode === "ubah";
  const [form, setForm] = useState({
    fullName: awal?.fullName || "",
    username: awal?.username || "",
    email: awal?.email || "",
    password: "",
    role: awal?.role || "kasir",
    jabatan: awal?.jabatan || (ubahMode ? "" : JABATAN_BAWAAN.kasir),
    jam_masuk_jadwal: (awal?.jam_masuk_jadwal || "08:00").slice(0, 5),
  });
  const [error, setError] = useState({});
  const [pesan, setPesan] = useState("");

  const set = (kunci, nilai) => setForm((f) => ({ ...f, [kunci]: nilai }));
  const ubah = (e) => set(e.target.name, e.target.value);
  const butuhJadwal = form.role !== "admin";

  const validasi = () => {
    const err = {};
    const lain = daftar.filter((u) => u.id !== awal?.id);
    if (!form.fullName.trim()) err.fullName = "Nama lengkap wajib diisi";
    if (!form.username.trim()) err.username = "Username wajib diisi";
    else if (/\s/.test(form.username.trim())) err.username = "Username tidak boleh mengandung spasi";
    else if (lain.some((u) => u.username === form.username.trim())) err.username = "Username sudah dipakai";
    if (!EMAIL.test(form.email.trim())) err.email = "Format email tidak valid";
    else if (lain.some((u) => u.email === form.email.trim().toLowerCase())) err.email = "Email sudah terdaftar";
    if (!ubahMode || form.password) {
      if (form.password.length < 8) err.password = "Kata sandi minimal 8 karakter";
    }
    if (butuhJadwal && !form.jam_masuk_jadwal) err.jam_masuk_jadwal = "Jam masuk wajib diisi";
    return err;
  };

  const kirim = async (e) => {
    e.preventDefault();
    const err = validasi();
    setError(err);
    setPesan("");
    if (Object.keys(err).length) return;

    const data = { fullName: form.fullName.trim(), username: form.username.trim(), email: form.email.trim() };
    if (form.password) data.password = form.password;
    if (!ubahMode) data.role = form.role;
    if (butuhJadwal) {
      data.jabatan = form.jabatan.trim();
      data.jam_masuk_jadwal = form.jam_masuk_jadwal;
    }

    const gagal = await onSimpan(data);
    if (gagal === "Username sudah dipakai") setError({ username: gagal });
    else if (gagal === "Email sudah terdaftar") setError({ email: gagal });
    else if (gagal) setPesan(gagal);
  };

  return (
    <Modal
      open
      title={ubahMode ? `Ubah ${awal.fullName || awal.username}` : "Tambah Pengguna"}
      subtitle={ubahMode ? `Role: ${LABEL_ROLE[awal.role]} · ubah role lewat halaman Hak Akses` : "Akun untuk admin, kasir, atau staff operasional"}
      onClose={onBatal}
    >
      <form onSubmit={kirim} className="space-y-4" noValidate>
        {pesan && (
          <div role="alert" className="rounded-xl border border-kmc-danger/40 bg-kmc-danger/10 px-3.5 py-2.5 text-sm text-kmc-danger">
            {pesan}
          </div>
        )}
        <Input id="f-nama" name="fullName" label="Nama lengkap" value={form.fullName} onChange={ubah} error={error.fullName} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="f-username" name="username" label="Username" value={form.username} onChange={ubah} error={error.username} />
          <Input id="f-email" name="email" type="email" label="Email" value={form.email} onChange={ubah} error={error.email} />
        </div>
        <PasswordInput
          id="f-password"
          name="password"
          label="Kata sandi"
          autoComplete="new-password"
          value={form.password}
          onChange={ubah}
          error={error.password}
          hint={ubahMode ? "Kosongkan bila tidak diganti" : "Minimal 8 karakter"}
        />
        {!ubahMode && (
          <Select
            id="f-role"
            name="role"
            label="Role"
            value={form.role}
            onChange={(e) => {
              const role = e.target.value;
              setForm((f) => ({ ...f, role, jabatan: JABATAN_BAWAAN[role] || "" }));
            }}
          >
            <option value="admin">Admin</option>
            <option value="kasir">Kasir</option>
            <option value="staff_operasional">Staff Operasional</option>
          </Select>
        )}
        {butuhJadwal && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="f-jabatan" name="jabatan" label="Jabatan" placeholder="Kasir, Barista, Chef" value={form.jabatan} onChange={ubah} />
            <Input
              id="f-jam"
              name="jam_masuk_jadwal"
              type="time"
              label="Jam masuk jadwal"
              value={form.jam_masuk_jadwal}
              onChange={ubah}
              error={error.jam_masuk_jadwal}
              hint="Dipakai untuk menghitung keterlambatan"
            />
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onBatal}>
            Batal
          </Button>
          <Button type="submit" disabled={menyimpan}>
            {menyimpan ? "Menyimpan..." : ubahMode ? "Simpan Perubahan" : "Tambah Pengguna"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
