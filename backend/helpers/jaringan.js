// Alat bantu alamat jaringan (IP) untuk aturan "absen hanya dari WiFi kafe".
// Server tidak bisa melihat nama WiFi; yang terlihat adalah alamat IP perangkat. Semua perangkat di WiFi
// kafe keluar ke internet lewat IP publik yang sama, atau (bila server ada di jaringan kafe) memakai IP
// lokal dalam satu jaringan, mis. 192.168.1.0/24.
const net = require("net");

const PREFIX_MIN = { 4: 16, 6: 48 }; // rentang lebih luas dari ini ditolak

// IPv4 yang dibungkus IPv6 (::ffff:1.2.3.4) → 1.2.3.4; ::1 disamakan dengan 127.0.0.1.
function normalisasiIp(ip) {
  let s = String(ip ?? "").trim().toLowerCase();
  if (s.startsWith("::ffff:") && net.isIPv4(s.slice(7))) s = s.slice(7);
  return s === "::1" ? "127.0.0.1" : s;
}

// "1.2.3.4" atau "1.2.3.0/24" → { ip, prefix, versi, maks }; null bila tidak valid.
function uraiAlamat(teks) {
  const [ipTeks, prefixTeks, ...sisa] = String(teks ?? "").trim().split("/");
  if (sisa.length) return null;
  const ip = normalisasiIp(ipTeks);
  const versi = net.isIP(ip);
  if (!versi) return null;
  const maks = versi === 4 ? 32 : 128;
  if (prefixTeks === undefined) return { ip, prefix: maks, versi, maks };
  if (!/^\d{1,3}$/.test(prefixTeks) || Number(prefixTeks) > maks) return null;
  return { ip, prefix: Number(prefixTeks), versi, maks };
}

const teksAlamat = (u) => (u.prefix === u.maks ? u.ip : `${u.ip}/${u.prefix}`);

// Validasi alamat dari admin; mengembalikan bentuk baku atau melempar BadRequest.
function cekAlamat(teks) {
  const u = uraiAlamat(teks);
  const asli = String(teks ?? "").trim();
  if (!u) throw { name: "BadRequest", message: `Alamat jaringan ${asli} tidak valid. Contoh: 203.0.113.5 atau 192.168.1.0/24` };
  if (u.prefix < PREFIX_MIN[u.versi]) throw { name: "BadRequest", message: `Rentang jaringan ${asli} terlalu luas` };
  return teksAlamat(u);
}

function dalamJaringan(ip, daftar) {
  const alamat = normalisasiIp(ip);
  const versi = net.isIP(alamat);
  if (!versi) return false;
  const blok = new net.BlockList();
  for (const teks of daftar) {
    const u = uraiAlamat(teks);
    if (!u) continue;
    const tipe = u.versi === 4 ? "ipv4" : "ipv6";
    if (u.prefix === u.maks) blok.addAddress(u.ip, tipe);
    else blok.addSubnet(u.ip, u.prefix, tipe);
  }
  return blok.check(alamat, versi === 4 ? "ipv4" : "ipv6");
}

// 8 kelompok heksadesimal dari alamat IPv6 (tanpa IPv4 tersemat).
function kelompokIpv6(ip) {
  const [kepala, ekor] = ip.split("::");
  const a = kepala ? kepala.split(":") : [];
  const b = ekor !== undefined && ekor ? ekor.split(":") : [];
  return [...a, ...Array(8 - a.length - b.length).fill("0"), ...b];
}

// Saran isian dari IP perangkat admin: IP lokal → jaringan /24-nya; IPv6 → /64; IP publik → IP itu sendiri.
function saranJaringan(ip) {
  const s = normalisasiIp(ip);
  if (net.isIPv4(s)) {
    const [a, b, c] = s.split(".").map(Number);
    const lokal = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
    return lokal ? `${a}.${b}.${c}.0/24` : s;
  }
  if (net.isIPv6(s) && !s.includes(".")) {
    const g = kelompokIpv6(s).slice(0, 4).map((x) => x.replace(/^0+(?=.)/, ""));
    return `${g.join(":")}::/64`;
  }
  return s;
}

const ipKlien = (req) => normalisasiIp(req.ip);

// Nilai TRUST_PROXY untuk app.set("trust proxy"). Kosong/0/false = mati: header X-Forwarded-For
// diabaikan sehingga IP tidak bisa dipalsukan. "true" dibaca sebagai 1 proxy, bukan "percaya semua",
// karena "percaya semua" memakai IP paling kiri yang dikirim perangkat sendiri.
function nilaiTrustProxy(teks) {
  const t = String(teks ?? "").trim().toLowerCase();
  if (["", "0", "false", "no", "off"].includes(t)) return false;
  if (["true", "yes", "on"].includes(t)) return 1;
  if (/^\d+$/.test(t)) return Number(t);
  return String(teks).trim(); // daftar IP/subnet proxy, mis. "loopback" atau "10.0.0.1"
}

module.exports = { normalisasiIp, cekAlamat, dalamJaringan, saranJaringan, ipKlien, nilaiTrustProxy };
