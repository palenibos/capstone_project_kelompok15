import { Link } from "react-router-dom";
import LogoKafe from "./LogoKafe";

// Bingkai halaman Login dan Daftar.
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-kmc-bg1 via-[#260506] to-kmc-bg2 px-4 py-10 font-poppins text-white">
      <div className="w-full max-w-md">
        <Link to="/" className="mx-auto mb-7 flex w-fit items-center gap-3">
          <LogoKafe className="size-12" />
          <span className="leading-tight">
            <span className="block text-lg font-bold">Kosan Mantan</span>
            <span className="block text-xs font-medium tracking-[0.25em] text-kmc-acc uppercase">Coffee</span>
          </span>
        </Link>

        <div className="rounded-3xl border border-kmc-border bg-kmc-surface/90 p-7 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)] sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-kmc-muted2">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>

        {footer && <div className="mt-6 text-center text-sm text-kmc-muted2">{footer}</div>}
      </div>
    </div>
  );
}
