import { Minus, Plus } from "lucide-react";

export default function Stepper({ nilai, onUbah, min = 1, max = 20, label = "" }) {
  const tombol = "inline-flex size-8 items-center justify-center rounded-lg bg-kmc-surface2 text-white transition hover:bg-kmc-border disabled:opacity-40 cursor-pointer";
  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-kmc-border bg-kmc-bg2/70 p-1">
      <button type="button" className={tombol} onClick={() => onUbah(nilai - 1)} disabled={nilai <= min && min > 0} aria-label={`Kurangi jumlah ${label}`}>
        <Minus size={14} />
      </button>
      <span className="w-8 text-center text-sm font-semibold" aria-live="polite">
        {nilai}
      </span>
      <button type="button" className={tombol} onClick={() => onUbah(nilai + 1)} disabled={nilai >= max} aria-label={`Tambah jumlah ${label}`}>
        <Plus size={14} />
      </button>
    </div>
  );
}
