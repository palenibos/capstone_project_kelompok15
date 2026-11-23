import { useState } from "react";

const L = 640;
const T = 240;
const PAD = { kiri: 48, kanan: 12, atas: 24, bawah: 32 };

function skala(maks) {
  if (maks <= 0) return { atas: 1, garis: [0] };
  const kasar = maks / 4;
  const pangkat = 10 ** Math.floor(Math.log10(kasar));
  const langkah = [1, 2, 2.5, 5, 10].map((m) => m * pangkat).find((s) => s >= kasar);
  return { atas: langkah * 4, garis: [0, 1, 2, 3, 4].map((i) => i * langkah) };
}

// Grafik batang SVG sederhana. data: [{ label, nilai, sorot, detail }]
export default function BarChart({ data, format = String, warna = "var(--color-kmc-red)", warnaSorot = "var(--color-kmc-acc)", judul }) {
  const [aktif, setAktif] = useState(null);
  const { atas, garis } = skala(Math.max(...data.map((d) => d.nilai), 0));
  const lebarArea = L - PAD.kiri - PAD.kanan;
  const tinggiArea = T - PAD.atas - PAD.bawah;
  const slot = lebarArea / data.length;
  const lebarBatang = Math.min(48, slot * 0.6);
  const y = (v) => PAD.atas + tinggiArea - (v / atas) * tinggiArea;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${L} ${T}`} className="w-full" role="img" aria-label={judul}>
        {garis.map((g) => (
          <g key={g}>
            <line x1={PAD.kiri} x2={L - PAD.kanan} y1={y(g)} y2={y(g)} stroke="rgba(255,255,255,0.07)" />
            <text x={PAD.kiri - 8} y={y(g) + 4} textAnchor="end" fontSize="11" fill="var(--color-kmc-muted2)">
              {format(g)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = PAD.kiri + slot * i + (slot - lebarBatang) / 2;
          const yy = y(d.nilai);
          return (
            <g key={d.label} onMouseEnter={() => setAktif(i)} onMouseLeave={() => setAktif(null)} onFocus={() => setAktif(i)} onBlur={() => setAktif(null)} tabIndex={0}>
              <rect x={PAD.kiri + slot * i} y={PAD.atas} width={slot} height={tinggiArea} fill="transparent" />
              <rect x={x} y={yy} width={lebarBatang} height={Math.max(0, PAD.atas + tinggiArea - yy)} rx="6" fill={d.sorot ? warnaSorot : warna} opacity={aktif === null || aktif === i ? 1 : 0.55} />
              <text x={x + lebarBatang / 2} y={yy - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#fff">
                {format(d.nilai)}
              </text>
              <text x={x + lebarBatang / 2} y={T - 10} textAnchor="middle" fontSize="11" fill="var(--color-kmc-muted2)">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      {aktif !== null && data[aktif].detail && (
        <div
          className="pointer-events-none absolute top-0 rounded-xl border border-kmc-border bg-kmc-bg2/95 px-3 py-2 text-xs shadow-lg"
          style={{ left: `${((PAD.kiri + slot * aktif + slot / 2) / L) * 100}%`, transform: "translateX(-50%)" }}
        >
          {data[aktif].detail}
        </div>
      )}
    </div>
  );
}
