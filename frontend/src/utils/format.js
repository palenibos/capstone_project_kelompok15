const angkaFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

export const formatAngka = (n) => angkaFmt.format(Number(n) || 0);
export const formatRupiah = (n) => "Rp" + new Intl.NumberFormat("id-ID").format(Math.round(Number(n) || 0));
export const formatWaktu = (w) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(w));
export const formatJutaan = (n) => {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(v / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (v >= 1e3) return `${Math.round(v / 1e3)} rb`;
  return String(v);
};
