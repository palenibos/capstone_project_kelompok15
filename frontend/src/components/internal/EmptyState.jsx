export default function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-kmc-border px-6 py-14 text-center">
      {Icon && (
        <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-kmc-acc/10 text-kmc-acc">
          <Icon size={26} />
        </span>
      )}
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {children && <p className="max-w-md text-sm text-kmc-muted2">{children}</p>}
    </div>
  );
}
