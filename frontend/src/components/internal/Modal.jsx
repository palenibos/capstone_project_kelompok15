import { useEffect, useRef } from "react";
import { X } from "lucide-react";

const BISA_FOKUS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Elemen terakhir yang difokus di luar dialog. Dicatat terpisah karena input autoFocus di dalam
// dialog sudah merebut fokus sebelum efek Modal berjalan.
let fokusLuar = null;
if (typeof document !== "undefined") {
  document.addEventListener("focusin", (e) => {
    if (!e.target.closest?.('[role="dialog"]')) fokusLuar = e.target;
  });
}

// Dialog bersama. Saat terbuka, fokus keyboard pindah ke dialog dan Tab tidak keluar darinya;
// saat ditutup, fokus kembali ke tombol yang membukanya.
export default function Modal({ open, title, subtitle, onClose, children, footer, width = "max-w-lg" }) {
  const kotak = useRef(null);

  useEffect(() => {
    if (!open) return;
    const tutup = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", tutup);
    return () => window.removeEventListener("keydown", tutup);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const diDalam = kotak.current?.contains(document.activeElement);
    const sebelumnya = diDalam ? fokusLuar : document.activeElement;
    // Elemen dengan autoFocus di dalam dialog sudah mendapat fokus lebih dulu; jangan direbut.
    if (kotak.current && !diDalam) kotak.current.focus();
    return () => {
      if (sebelumnya?.isConnected && typeof sebelumnya.focus === "function") sebelumnya.focus();
    };
  }, [open]);

  const jebakTab = (e) => {
    if (e.key !== "Tab") return;
    const daftar = [...kotak.current.querySelectorAll(BISA_FOKUS)].filter((el) => el.getClientRects().length > 0);
    if (daftar.length === 0) return e.preventDefault();
    const pertama = daftar[0];
    const terakhir = daftar[daftar.length - 1];
    const aktif = document.activeElement;
    if (e.shiftKey && (aktif === pertama || aktif === kotak.current)) {
      e.preventDefault();
      terakhir.focus();
    } else if (!e.shiftKey && aktif === terakhir) {
      e.preventDefault();
      pertama.focus();
    }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        ref={kotak}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={jebakTab}
        onMouseDown={(e) => e.stopPropagation()}
        className={`w-full ${width} max-h-[92vh] overflow-y-auto rounded-t-3xl border border-kmc-border bg-kmc-surface p-6 font-poppins text-white shadow-2xl outline-none sm:rounded-3xl`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-kmc-muted2">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-kmc-muted hover:bg-kmc-surface2 cursor-pointer" aria-label="Tutup">
            <X size={18} />
          </button>
        </div>
        {children}
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}
