import { TrendingDown, TrendingUp } from "lucide-react";

export default function StatCard({ icon: Icon, label, nilai, persen, catatan, pembanding = "kemarin" }) {
  const naik = persen > 0;
  return (
    <div className="rounded-2xl border border-kmc-border bg-kmc-surface/80 p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-kmc-muted2">{label}</p>
        {Icon && (
          <span className="inline-flex size-9 items-center justify-center rounded-xl bg-kmc-acc/15 text-kmc-acc">
            <Icon size={18} />
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-bold">{nilai}</p>
      {persen !== undefined && persen !== null ? (
        <p className={`mt-1 flex items-center gap-1 text-xs font-semibold ${naik ? "text-kmc-success" : persen < 0 ? "text-kmc-danger" : "text-kmc-muted2"}`}>
          {naik ? <TrendingUp size={14} /> : persen < 0 ? <TrendingDown size={14} /> : null}
          {naik ? "+" : ""}
          {persen.toLocaleString("id-ID")}% <span className="font-normal text-kmc-muted2">dibanding {pembanding}</span>
        </p>
      ) : (
        <p className="mt-1 text-xs text-kmc-muted2">{catatan || "Belum ada pembanding"}</p>
      )}
    </div>
  );
}
