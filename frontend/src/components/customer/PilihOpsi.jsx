import { OPSI } from "./opsiMenu";

function Grup({ judul, pilihan, nilai, onUbah }) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-semibold text-kmc-muted">{judul}</legend>
      <div className="grid grid-cols-2 gap-2">
        {pilihan.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={nilai === p}
            onClick={() => onUbah(p)}
            className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
              nilai === p ? "border-kmc-acc bg-kmc-acc/15 text-kmc-acc" : "border-kmc-border text-kmc-muted hover:bg-kmc-surface2"
            }`}
          >
            {p}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function PilihOpsi({ nilai, onUbah }) {
  return (
    <div className="space-y-4">
      <Grup judul="Suhu" pilihan={OPSI.suhu} nilai={nilai.suhu} onUbah={(suhu) => onUbah({ ...nilai, suhu })} />
      <Grup judul="Gula" pilihan={OPSI.gula} nilai={nilai.gula} onUbah={(gula) => onUbah({ ...nilai, gula })} />
    </div>
  );
}
