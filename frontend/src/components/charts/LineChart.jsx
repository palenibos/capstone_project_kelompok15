import { useState } from "react";

const L = 640;
const T = 240;
const PAD = { kiri: 48, kanan: 12, atas: 20, bawah: 32 };

// Grafik garis SVG. data: [{ label, nilai, tanda?, detail }] — `tanda` = nama event (garis kuning putus-putus).
export default function LineChart({ data, format = String, judul }) {
  const [aktif, setAktif] = useState(null);
  const maks = Math.max(...data.map((d) => d.nilai), 1) * 1.15;
  const lebar = L - PAD.kiri - PAD.kanan;
  const tinggi = T - PAD.atas - PAD.bawah;
  const x = (i) => PAD.kiri + (data.length === 1 ? lebar / 2 : (i / (data.length - 1)) * lebar);
  const y = (v) => PAD.atas + tinggi - (v / maks) * tinggi;
  const jalur = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.nilai)}`).join(" ");
  const tiapLabel = Math.ceil(data.length / 8);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${L} ${T}`} className="w-full" role="img" aria-label={judul}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PAD.kiri} x2={L - PAD.kanan} y1={y(maks * f)} y2={y(maks * f)} stroke="rgba(255,255,255,0.07)" />
            <text x={PAD.kiri - 8} y={y(maks * f) + 4} textAnchor="end" fontSize="11" fill="var(--color-kmc-muted2)">
              {format(maks * f)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          d.tanda ? <line key={`e${i}`} x1={x(i)} x2={x(i)} y1={PAD.atas} y2={PAD.atas + tinggi} stroke="var(--color-kmc-acc)" strokeDasharray="4 4" /> : null
        )}
        <path d={jalur} fill="none" stroke="var(--color-kmc-acc2)" strokeWidth="2.5" />
        {data.map((d, i) => (
          <g key={d.label} onMouseEnter={() => setAktif(i)} onMouseLeave={() => setAktif(null)}>
            <rect x={x(i) - lebar / data.length / 2} y={PAD.atas} width={lebar / data.length} height={tinggi} fill="transparent" />
            <circle cx={x(i)} cy={y(d.nilai)} r={aktif === i ? 5 : d.tanda ? 4 : 2.5} fill={d.tanda ? "var(--color-kmc-acc)" : "var(--color-kmc-acc2)"} />
            {i % tiapLabel === 0 && (
              <text x={x(i)} y={T - 10} textAnchor="middle" fontSize="11" fill="var(--color-kmc-muted2)">
                {d.label}
              </text>
            )}
          </g>
        ))}
      </svg>
      {aktif !== null && (
        <div
          className="pointer-events-none absolute top-0 rounded-xl border border-kmc-border bg-kmc-bg2/95 px-3 py-2 text-xs shadow-lg"
          style={{ left: `${(x(aktif) / L) * 100}%`, transform: "translateX(-50%)" }}
        >
          {data[aktif].detail}
        </div>
      )}
    </div>
  );
}
