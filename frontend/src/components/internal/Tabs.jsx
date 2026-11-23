export default function Tabs({ items, value, onChange }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {items.map((it) => {
        const aktif = it.value === value;
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={aktif}
            onClick={() => onChange(it.value)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
              aktif ? "bg-kmc-acc text-kmc-on" : "border border-kmc-border text-kmc-muted hover:bg-kmc-surface2"
            }`}
          >
            {it.label}
            {it.count !== undefined && (
              <span className={`rounded-full px-1.5 text-xs ${aktif ? "bg-kmc-on/15" : "bg-white/10"}`}>{it.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
