import { Link, NavLink, Outlet } from "react-router-dom";
import { CircleUser, Coffee, Gift, House, ShoppingBag, UtensilsCrossed } from "lucide-react";
import Avatar from "../components/internal/Avatar";
import { useKeranjang, hitungTotal } from "../utils/keranjang";
import { ambilUser } from "../utils/auth";

const NAV = [
  { to: "/", label: "Beranda", icon: House, end: true },
  { to: "/menu", label: "Menu", icon: UtensilsCrossed },
  { to: "/keranjang", label: "Keranjang", icon: ShoppingBag },
  { to: "/poin", label: "Poin", icon: Gift },
  { to: "/akun", label: "Akun", icon: CircleUser },
];

// Tampilan customer mobile-first: kolom tengah maks. 480px dengan navigasi bawah.
export default function CustomerLayout() {
  const user = ambilUser();
  const { jumlahItem } = hitungTotal(useKeranjang());

  return (
    <div className="min-h-screen bg-gradient-to-b from-kmc-bg1 to-kmc-bg2 font-poppins text-white">
      <div className="relative mx-auto min-h-screen max-w-[480px] bg-kmc-bg2/30 sm:border-x sm:border-kmc-border">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-kmc-border bg-kmc-bg1/90 px-4 py-3 backdrop-blur">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-kmc-acc text-kmc-on">
              <Coffee size={19} strokeWidth={2.4} />
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-bold">Kosan Mantan</span>
              <span className="block text-[10px] font-medium tracking-[0.25em] text-kmc-acc uppercase">Coffee</span>
            </span>
          </Link>
          {user ? (
            <Link to="/akun" aria-label="Akun saya">
              <Avatar nama={user.fullName || user.username} size={34} />
            </Link>
          ) : (
            <Link to="/login" className="rounded-xl bg-kmc-acc px-3.5 py-2 text-xs font-bold text-kmc-on">
              Masuk
            </Link>
          )}
        </header>

        <main className="px-4 pt-4 pb-28">
          <Outlet />
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] border-t border-kmc-border bg-kmc-bg1/95 backdrop-blur" aria-label="Navigasi utama">
          <ul className="grid grid-cols-5">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    `relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition ${isActive ? "text-kmc-acc" : "text-kmc-muted2 hover:text-white"}`
                  }
                >
                  <n.icon size={21} />
                  {n.label}
                  {n.to === "/keranjang" && jumlahItem > 0 && (
                    <span className="absolute top-1.5 left-1/2 ml-2 min-w-[18px] rounded-full bg-kmc-red px-1 text-center text-[10px] leading-[18px] font-bold text-white">
                      {jumlahItem}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
