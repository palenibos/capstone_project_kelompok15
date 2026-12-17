const GAYA = {
  primary: "bg-kmc-acc text-kmc-on hover:brightness-105 shadow-[0_6px_20px_-8px_rgba(255,197,49,0.6)]",
  outline: "border border-kmc-border text-kmc-muted hover:bg-kmc-surface2",
  ghost: "text-kmc-muted hover:bg-kmc-surface2",
  danger: "bg-kmc-danger/15 text-kmc-danger border border-kmc-danger/40 hover:bg-kmc-danger/25",
};

export default function Button({ variant = "primary", icon: Icon, className = "", children, ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${GAYA[variant]} ${className}`}
      {...props}
    >
      {Icon && <Icon size={16} strokeWidth={2.2} />}
      {children}
    </button>
  );
}
