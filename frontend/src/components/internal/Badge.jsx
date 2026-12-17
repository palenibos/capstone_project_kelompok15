const GAYA = {
  success: "bg-kmc-success/15 text-kmc-success border-kmc-success/30",
  warning: "bg-kmc-acc/15 text-kmc-acc border-kmc-acc/30",
  danger: "bg-kmc-danger/15 text-kmc-danger border-kmc-danger/30",
  neutral: "bg-white/5 text-kmc-muted border-kmc-border",
};

export default function Badge({ variant = "neutral", children }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${GAYA[variant]}`}>
      {children}
    </span>
  );
}
