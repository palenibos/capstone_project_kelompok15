import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { LogIn } from "lucide-react";
import AuthShell from "../components/AuthShell";
import PasswordInput from "../components/PasswordInput";
import Button from "../components/internal/Button";
import { Input } from "../components/internal/Field";
import api, { pesanError } from "../utils/axios";
import { ambilToken, ambilUser, berandaUntuk, simpanSesi } from "../utils/auth";

// Satu halaman login untuk semua role. Role tidak dipilih: ditentukan oleh akun.
export default function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ identitas: "", password: "" });
  const [error, setError] = useState({});
  const [pesan, setPesan] = useState(params.get("sesi") === "berakhir" ? "Sesi berakhir. Silakan masuk kembali." : "");
  const [loading, setLoading] = useState(false);

  // Tujuan setelah login: halaman yang tadi diminta (?next=) atau beranda sesuai role.
  const tujuan = (role) => {
    const next = params.get("next");
    return next && next.startsWith("/") && !next.startsWith("//") ? next : berandaUntuk(role);
  };

  const user = ambilUser();
  if (ambilToken() && user) return <Navigate to={tujuan(user.role)} replace />;

  const ubah = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const kirim = async (e) => {
    e.preventDefault();
    const err = {};
    if (!form.identitas.trim()) err.identitas = "Email atau username wajib diisi";
    if (!form.password) err.password = "Kata sandi wajib diisi";
    setError(err);
    setPesan("");
    if (Object.keys(err).length) return;

    setLoading(true);
    try {
      const { data } = await api.post("/login", { email: form.identitas.trim(), password: form.password });
      simpanSesi(data);
      navigate(tujuan(data.user.role), { replace: true });
    } catch (e2) {
      setPesan(pesanError(e2, "Gagal masuk"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Masuk"
      subtitle="Masuk ke akun Kosan Mantan Coffee"
      footer={
        <>
          Belum punya akun?{" "}
          <Link to="/daftar" className="font-semibold text-kmc-acc hover:underline">
            Daftar sebagai customer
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
        <Input
          id="identitas"
          name="identitas"
          label="Email atau username"
          placeholder="contoh: admin@kosanmantan.id"
          autoComplete="username"
          value={form.identitas}
          onChange={ubah}
          error={error.identitas}
        />
        <PasswordInput
          id="password"
          name="password"
          label="Kata sandi"
          placeholder="Masukkan kata sandi"
          autoComplete="current-password"
          value={form.password}
          onChange={ubah}
          error={error.password}
        />
        <Button type="submit" icon={LogIn} className="w-full py-3" disabled={loading}>
          {loading ? "Memproses..." : "Masuk"}
        </Button>
        <p className="text-center text-xs text-kmc-muted2">Akun admin, kasir, dan staff dibuat oleh admin kafe.</p>
      </form>
    </AuthShell>
  );
}
