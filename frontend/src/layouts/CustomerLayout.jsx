import { Link, NavLink, Outlet } from "react-router-dom";
import { CircleUser, Gift, House, ShoppingBag, UtensilsCrossed } from "lucide-react";
import LogoKafe from "../components/LogoKafe";
import InfoKafe from "../components/customer/InfoKafe";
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
// Mulai lebar 1024px (lg, sama dengan halaman internal) berganti ke layout desktop: lebar penuh, navigasi di header.
export default function CustomerLayout() {
  const user = ambilUser();
  const { jumlahItem } = hitungTotal(useKeranjang());

  return (
    <div className="min-h-screen bg-gradient-to-b from-kmc-bg1 to-kmc-bg2 font-poppins text-white">
      <div className="relative mx-auto min-h-screen max-w-[480px] bg-kmc-bg2/30 sm:border-x sm:border-kmc-border lg:max-w-none lg:flex lg:flex-col lg:border-x-0 lg:bg-transparent">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-kmc-border bg-kmc-bg1/90 px-4 py-3 backdrop-blur lg:px-[max(2rem,calc((100%-72rem)/2+2rem))]">
          <Link to="/" className="flex items-center gap-2.5">
            <LogoKafe className="size-9" />
            <span className="leading-tight">
              <span className="block text-sm font-bold">Kosan Mantan</span>
              <span className="block text-[10px] font-medium tracking-[0.25em] text-kmc-acc uppercase">Coffee</span>
            </span>
          </Link>
          <nav className="hidden lg:block" aria-label="Navigasi utama">
            <ul className="flex items-center gap-1">
              {NAV.map((n) => (
                <li key={n.to}>
                  <NavLink
                    to={n.to}
                    end={n.end}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${isActive ? "bg-kmc-acc/15 text-kmc-acc" : "text-kmc-muted hover:bg-kmc-surface2 hover:text-white"}`
                    }
                  >
                    <n.icon size={18} />
                    {n.label}
                    {n.to === "/keranjang" && jumlahItem > 0 && (
                      <span className="min-w-[18px] rounded-full bg-kmc-red px-1 text-center text-[10px] leading-[18px] font-bold text-white">{jumlahItem}</span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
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

        <main className="px-4 pt-4 pb-28 lg:mx-auto lg:w-full lg:max-w-6xl lg:flex-1 lg:px-8 lg:pt-8">
          <Outlet />
        </main>

        <InfoKafe />

        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] border-t border-kmc-border bg-kmc-bg1/95 backdrop-blur lg:hidden" aria-label="Navigasi utama">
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
