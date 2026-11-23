export default function Card({ icon: Icon, title, subtitle, action, className = "", children }) {
  return (
    <section className={`rounded-2xl border border-kmc-border bg-kmc-surface/80 p-5 shadow-[0_10px_30px_-15px_rgba(0,0,0,0.6)] ${className}`}>
      {(title || action) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {Icon && (
              <span className="mt-0.5 inline-flex size-9 items-center justify-center rounded-xl bg-kmc-acc/15 text-kmc-acc">
                <Icon size={18} />
              </span>
            )}
            <div>
              <h2 className="text-base font-semibold text-white">{title}</h2>
              {subtitle && <p className="text-xs text-kmc-muted2">{subtitle}</p>}
            </div>
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
