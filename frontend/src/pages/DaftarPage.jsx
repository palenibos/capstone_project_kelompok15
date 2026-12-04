import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import toast from "react-hot-toast";
import AuthShell from "../components/AuthShell";
import PasswordInput from "../components/PasswordInput";
import Button from "../components/internal/Button";
import { Input } from "../components/internal/Field";
import api, { pesanError } from "../utils/axios";
import { ambilToken, ambilUser, berandaUntuk, simpanSesi } from "../utils/auth";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Pendaftaran mandiri customer. Role otomatis "customer".
export default function DaftarPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: "", username: "", email: "", phoneNumber: "", password: "", ulang: "" });
  const [error, setError] = useState({});
  const [pesan, setPesan] = useState("");
  const [loading, setLoading] = useState(false);

  const user = ambilUser();
  if (ambilToken() && user) return <Navigate to={berandaUntuk(user.role)} replace />;

  const ubah = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  // Sama dengan server: spasi, titik, tanda hubung, dan kurung diabaikan; +62/62 dibaca sebagai 0.
  const hpBaku = () => form.phoneNumber.replace(/[\s.()-]/g, "").replace(/^\+?62/, "0");

  const validasi = () => {
    const err = {};
    if (!form.fullName.trim()) err.fullName = "Nama lengkap wajib diisi";
    if (!form.username.trim()) err.username = "Username wajib diisi";
    else if (/\s/.test(form.username.trim())) err.username = "Username tidak boleh mengandung spasi";
    if (!EMAIL.test(form.email.trim())) err.email = "Format email tidak valid";
    if (!/^0\d{8,13}$/.test(hpBaku())) err.phoneNumber = "Nomor HP diawali 0, 9–14 digit";
    if (form.password.length < 8) err.password = "Kata sandi minimal 8 karakter";
    if (form.ulang !== form.password) err.ulang = "Kata sandi tidak sama";
    return err;
  };

  const kirim = async (e) => {
    e.preventDefault();
    const err = validasi();
    setError(err);
    setPesan("");
    if (Object.keys(err).length) return;

    setLoading(true);
    try {
      const data = { fullName: form.fullName.trim(), username: form.username.trim(), email: form.email.trim(), phoneNumber: hpBaku(), password: form.password };
      await api.post("/register", data);
      const { data: sesi } = await api.post("/login", { email: data.email, password: data.password });
      simpanSesi(sesi);
      toast.success("Akun berhasil dibuat. Selamat datang!");
      navigate("/", { replace: true });
    } catch (e2) {
      const m = pesanError(e2, "Gagal mendaftar");
      if (m === "Email sudah terdaftar") setError({ email: m });
      else if (m === "Username sudah dipakai") setError({ username: m });
      else if (m === "Nomor HP sudah terdaftar") setError({ phoneNumber: m });
      else setPesan(m);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Daftar"
      subtitle="Buat akun customer untuk memesan dan mengumpulkan poin"
      footer={
        <>
          Sudah punya akun?{" "}
          <Link to="/login" className="font-semibold text-kmc-acc hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      <form onSubmit={kirim} className="space-y-4" noValidate>
        {pesan && (
          <div role="alert" className="rounded-xl border border-kmc-danger/40 bg-kmc-danger/10 px-3.5 py-2.5 text-sm text-kmc-danger">
            {pesan}
          </div>
        )}
        <Input id="fullName" name="fullName" label="Nama lengkap" autoComplete="name" value={form.fullName} onChange={ubah} error={error.fullName} />
        <Input id="username" name="username" label="Username" autoComplete="username" value={form.username} onChange={ubah} error={error.username} />
        <Input id="email" name="email" type="email" label="Email" autoComplete="email" value={form.email} onChange={ubah} error={error.email} />
        <Input id="phoneNumber" name="phoneNumber" type="tel" inputMode="numeric" label="Nomor HP" placeholder="08xxxxxxxxxx" autoComplete="tel" value={form.phoneNumber} onChange={ubah} error={error.phoneNumber} hint="Dipakai untuk mengumpulkan poin saat bayar di kasir" />
        <PasswordInput id="password" name="password" label="Kata sandi" autoComplete="new-password" value={form.password} onChange={ubah} error={error.password} hint="Minimal 8 karakter" />
        <PasswordInput id="ulang" name="ulang" label="Ulangi kata sandi" autoComplete="new-password" value={form.ulang} onChange={ubah} error={error.ulang} />
        <Button type="submit" icon={UserPlus} className="w-full py-3" disabled={loading}>
          {loading ? "Memproses..." : "Daftar"}
        </Button>
      </form>
    </AuthShell>
  );
}
