const WARNA = ["bg-kmc-acc text-kmc-on", "bg-kmc-acc2 text-kmc-on", "bg-kmc-red text-white", "bg-kmc-surface2 text-kmc-acc"];

export default function Avatar({ nama = "", size = 36 }) {
  const inisial = nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((k) => k[0].toUpperCase())
    .join("") || "?";
  const warna = WARNA[[...nama].reduce((s, c) => s + c.charCodeAt(0), 0) % WARNA.length];
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${warna}`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {inisial}
    </span>
  );
}
