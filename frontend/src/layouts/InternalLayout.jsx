import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu, X } from "lucide-react";
import LogoKafe from "../components/LogoKafe";
import Avatar from "../components/internal/Avatar";
import NotifikasiStok from "../components/internal/NotifikasiStok";
import api from "../utils/axios";
import { ambilUser, perbaruiUser, hapusSesi, berandaUntuk, LABEL_ROLE } from "../utils/auth";
import { MENU_INTERNAL } from "./menuInternal";

const formatTanggal = () =>
  new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date());

export default function InternalLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [user, setUser] = useState(ambilUser);
  const [bukaMenu, setBukaMenu] = useState(false);

  // Sinkronkan role/nama dengan server (role bisa diubah admin sewaktu-waktu).
  useEffect(() => {
    let aktif = true;
    api.get("/me").then(({ data }) => {
      if (!aktif) return;
      const baru = { id: data.id, username: data.username, email: data.email, fullName: data.fullName, role: data.role };
      perbaruiUser(baru);
      setUser(baru);
      const menuBaru = MENU_INTERNAL[data.role] || [];
      if (!menuBaru.some((m) => pathname === m.to || pathname.startsWith(m.to + "/"))) {
        navigate(berandaUntuk(data.role), { replace: true });
      }
    }).catch(() => {});
    return () => {
      aktif = false;
    };
  }, [pathname, navigate]);

  const menu = MENU_INTERNAL[user?.role] || [];
  const aktif = [...menu].sort((a, b) => b.to.length - a.to.length).find((m) => pathname === m.to || pathname.startsWith(m.to + "/"));
  const nama = user?.fullName || user?.username || "";

  const keluar = () => {
    hapusSesi();
    navigate("/login", { replace: true });
  };

  const sidebar = (
    <aside className="flex h-full w-64 flex-col bg-kmc-sidebar">
      <div className="flex items-center gap-3 border-b border-kmc-border px-5 py-6">
        <LogoKafe className="size-11" />
        <div className="leading-tight">
          <p className="text-[15px] font-bold text-white">Kosan Mantan</p>
          <p className="text-[11px] font-medium tracking-[0.2em] text-kmc-acc uppercase">Coffee</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-2 text-[10px] font-bold tracking-widest text-kmc-muted2/70 uppercase">Menu {LABEL_ROLE[user?.role]}</p>
        {menu.map((m) => (
          <NavLink
            key={m.to}
            to={m.to}
            end
            onClick={() => setBukaMenu(false)}
            className={() =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                aktif?.to === m.to ? "bg-kmc-acc text-kmc-on font-semibold" : "text-kmc-muted hover:bg-kmc-surface2"
              }`
            }
          >
            <m.icon size={18} />
            {m.label}
          </NavLink>
        ))}
      </nav>

      <div className="m-3 rounded-2xl border border-kmc-border bg-kmc-surface p-3">
        <p className="text-[10px] font-semibold tracking-wider text-kmc-muted2 uppercase">Masuk sebagai</p>
        <div className="mt-2 flex items-center gap-2.5">
          <Avatar nama={nama} size={34} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{nama}</p>
            <p className="text-xs text-kmc-acc">{LABEL_ROLE[user?.role]}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={keluar}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-kmc-border py-2 text-sm font-semibold text-kmc-muted transition hover:border-kmc-danger/50 hover:text-kmc-danger cursor-pointer"
        >
          <LogOut size={16} /> Keluar
        </button>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-kmc-bg1 to-kmc-bg2 font-poppins text-white">
      <div className="sticky top-0 hidden h-screen lg:block">{sidebar}</div>

      {bukaMenu && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="h-full">{sidebar}</div>
          <button type="button" aria-label="Tutup menu" className="flex-1 bg-black/60" onClick={() => setBukaMenu(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-kmc-border px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button type="button" className="rounded-lg p-1.5 text-kmc-muted hover:bg-kmc-surface2 lg:hidden cursor-pointer" onClick={() => setBukaMenu((b) => !b)} aria-label="Menu">
              {bukaMenu ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div>
              <h1 className="text-xl font-semibold">{aktif?.label}</h1>
              <p className="text-xs text-kmc-muted2">{aktif?.sub}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <p className="hidden text-sm text-kmc-muted md:block">{formatTanggal()}</p>
            {user?.role === "admin" && <NotifikasiStok />}
            <div className="flex items-center gap-2.5">
              <Avatar nama={nama} size={36} />
              <div className="hidden leading-tight sm:block">
                <p className="text-sm font-semibold">{nama}</p>
                <p className="text-xs text-kmc-muted2">{LABEL_ROLE[user?.role]}</p>
              </div>
            </div>
          </div>
        </header>
        <main className="flex-1 px-5 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
