const KOTAK =
  "w-full rounded-xl border bg-kmc-bg2/60 px-3.5 py-2.5 text-sm text-white placeholder:text-kmc-muted2/60 outline-none transition focus:border-kmc-acc focus:ring-2 focus:ring-kmc-acc/25";

function Bingkai({ label, error, hint, htmlFor, children }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={htmlFor} className="block text-xs font-semibold text-kmc-muted">
          {label}
        </label>
      )}
      {children}
      {error ? <p className="text-xs text-kmc-danger">{error}</p> : hint && <p className="text-xs text-kmc-muted2">{hint}</p>}
    </div>
  );
}

export function Input({ label, error, hint, id, className = "", ...props }) {
  return (
    <Bingkai label={label} error={error} hint={hint} htmlFor={id}>
      <input id={id} className={`${KOTAK} ${error ? "border-kmc-danger" : "border-kmc-border"} ${className}`} {...props} />
    </Bingkai>
  );
}

export function Select({ label, error, hint, id, children, className = "", ...props }) {
  return (
    <Bingkai label={label} error={error} hint={hint} htmlFor={id}>
      <select id={id} className={`${KOTAK} ${error ? "border-kmc-danger" : "border-kmc-border"} ${className}`} {...props}>
        {children}
      </select>
    </Bingkai>
  );
}
