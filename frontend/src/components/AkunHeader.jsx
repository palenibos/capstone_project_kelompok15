import { Link, useNavigate } from "react-router-dom";
import { LogIn, LogOut } from "lucide-react";
import { ambilUser, hapusSesi } from "../utils/auth";

// Info akun di header halaman customer: tombol Masuk, atau nama + Keluar.
// Tampilan customer akan diganti versi mobile di tahap pemesanan (Prompt 4).
export default function AkunHeader() {
  const navigate = useNavigate();
  const user = ambilUser();

  if (!user) {
    return (
      <Link
        to="/login"
        className="flex items-center gap-2 rounded-2xl bg-amber-400 px-4 py-2.5 text-sm font-black text-red-950 shadow-md transition hover:bg-amber-300"
      >
        <LogIn size={16} /> Masuk
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3 border-l border-red-800/60 pl-4">
      <div className="text-left">
        <p className="text-xs leading-none font-black text-white">{user.fullName || user.username}</p>
        <p className="mt-1 text-[10px] font-bold text-amber-300">Customer</p>
      </div>
      <button
        type="button"
        onClick={() => {
          hapusSesi();
          navigate("/login");
        }}
        className="flex items-center gap-1.5 rounded-xl border border-red-800/60 px-3 py-2 text-xs font-bold text-red-200 transition hover:text-white cursor-pointer"
      >
        <LogOut size={14} /> Keluar
      </button>
    </div>
  );
}
