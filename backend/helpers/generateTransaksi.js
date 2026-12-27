// Generator transaksi contoh yang deterministik (seed tetap -> hasil sama).
// Fungsi murni: tidak menyentuh database dan tidak membaca jam sistem.

const JAM = 3600 * 1000;
const WIB = 7 * JAM; // UTC+7, tanpa DST
const JAM_BUKA = 8;
const JAM_TUTUP = 22;

// Masa gajian: tanggal 25-27 (gaji swasta) dan 1-3 (gaji PNS). Penjualan lebih ramai di hari-hari ini.
const TANGGAL_GAJIAN = new Set([25, 26, 27, 1, 2, 3]);

const BOBOT_MENU = {
  "Kopi Kenangan Mantan (Signature)": 5,
  "Americano / Long Black": 4,
  "Flavour Americano": 2,
  "Jiwa Mantan Pisang": 3,
  "V60 Single Origin Nusantara": 2,
  "Japanese Iced Coffee": 2,
  "Caramel Macchiato Velvet": 3,
  "Dark Choco Hazelnut": 3,
  Mariposa: 1.5,
  "Tahu Aci": 2,
  "Tahu Bakso": 1.5,
  Churros: 1.5,
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tanggal WIB (YYYY-MM-DD) dari sebuah Date.
const tanggalWib = (d) => new Date(d.getTime() + WIB).toISOString().slice(0, 10);

// Awal hari (00.00 WIB) dalam milidetik UTC untuk tanggal WIB tertentu.
function awalHariWib(tanggal) {
  const [y, m, d] = tanggal.split("-").map(Number);
  return Date.UTC(y, m - 1, d) - WIB;
}

function geserHari(tanggal, n) {
  return new Date(awalHariWib(tanggal) + WIB + n * 24 * JAM).toISOString().slice(0, 10);
}

// Memilih 1-4 menu acak (berbobot popularitas) dengan 1-2 porsi tiap menu.
function pemilihItem(rand, menu) {
  const acak = (min, maks) => min + Math.floor(rand() * (maks - min + 1));
  return function pilihItem() {
    const tersisa = menu.map((m) => ({ m, w: BOBOT_MENU[m.name] ?? 1 }));
    const banyak = Math.min(acak(1, 4), tersisa.length);
    const hasil = [];
    for (let i = 0; i < banyak; i++) {
      const totalBobot = tersisa.reduce((s, x) => s + x.w, 0);
      let r = rand() * totalBobot;
      let idx = tersisa.findIndex((x) => (r -= x.w) < 0);
      if (idx === -1) idx = tersisa.length - 1;
      hasil.push(tersisa[idx].m);
      tersisa.splice(idx, 1);
    }
    return hasil.map((m) => ({ menu: m, jumlah: acak(1, 2) }));
  };
}

// Membuat satu transaksi beserta detail dan pembayarannya. items: [{ menu: { id, price }, jumlah }].
// Pelanggan, jenis pesanan, kasir, dan metode pembayaran diisi acak dari `rand`.
function pembuatTransaksi({ rand, pelangganIds, kasirIds }) {
  const pilih = (arr) => arr[Math.floor(rand() * arr.length)];
  const adaPelanggan = pelangganIds.length > 0;
  return function buat(waktu, { sumber, status }, items) {
    const idPelanggan =
      sumber === "website" ? pilih(pelangganIds) : adaPelanggan && rand() < 0.1 ? pilih(pelangganIds) : null;
    const jenis = rand() < 0.6 ? "dine_in" : "take_away";
    const detail = items.map(({ menu: m, jumlah }) => ({
      id_menu: m.id,
      jumlah,
      harga_satuan: m.price,
      subtotal: m.price * jumlah,
      catatan_item: null,
    }));
    const subtotal = detail.reduce((s, x) => s + x.subtotal, 0);
    const potongan = 0;
    const pajak = Math.round(0.1 * (subtotal - potongan));
    const total = subtotal - potongan + pajak;
    const selesai = status === "selesai";

    let pembayaran = null;
    if (selesai) {
      const r = rand();
      const metode = r < 0.45 ? "tunai" : r < 0.85 ? "qris" : "debit";
      let nominal = total;
      if (metode === "tunai") {
        const pecahan = rand() < 0.5 ? 5000 : 10000;
        nominal = Math.ceil(total / pecahan) * pecahan;
      }
      pembayaran = {
        metode_pembayaran: metode,
        nominal_bayar: nominal,
        kembalian: nominal - total,
        status_pembayaran: "lunas",
        waktu_bayar: waktu,
      };
    }

    return {
      baris: {
        id_pelanggan: idPelanggan,
        id_karyawan: selesai ? pilih(kasirIds) : null,
        id_penukaran: null,
        tanggal_waktu: waktu,
        sumber_pesanan: sumber,
        jenis_pesanan: jenis,
        status_pesanan: status,
        subtotal,
        potongan_voucher: potongan,
        pajak_pbjt: pajak,
        total,
        catatan: null,
        createdAt: waktu,
        updatedAt: waktu,
      },
      detail,
      pembayaran,
    };
  };
}

// Pesanan website yang menunggu pembayaran beberapa menit sebelum `acuan`, untuk contoh alur pesanan.
function tambahPesananMenunggu(kumpulan, { acuan, buat, pilihItem }) {
  for (const menit of [20, 12, 5]) {
    const waktu = new Date(acuan.getTime() - menit * 60 * 1000);
    kumpulan.push(buat(waktu, { sumber: "website", status: "menunggu_pembayaran" }, pilihItem()));
  }
}

// Mengurutkan transaksi menurut waktu lalu memberi id dan nomor transaksi.
function susunTransaksi(kumpulan) {
  kumpulan.sort((a, b) => a.baris.tanggal_waktu - b.baris.tanggal_waktu);
  const transaksi = [];
  const detail = [];
  const pembayaran = [];
  kumpulan.forEach((t, i) => {
    const id = i + 1;
    transaksi.push({ id_transaksi: id, no_transaksi: `TRX-${String(id).padStart(4, "0")}`, ...t.baris });
    for (const d of t.detail) detail.push({ id_transaksi: id, ...d });
    if (t.pembayaran) pembayaran.push({ id_transaksi: id, ...t.pembayaran });
  });
  return { transaksi, detail, pembayaran };
}

function generateTransaksi({ hari, acuan, menu, pelangganIds, kasirIds, tanggalEvent = [], seed }) {
  const rand = mulberry32(seed);
  const acak = (min, maks) => min + Math.floor(rand() * (maks - min + 1));
  const adaPelanggan = pelangganIds.length > 0;
  const hariEvent = new Set(tanggalEvent);
  const pilihItem = pemilihItem(rand, menu);
  const buat = pembuatTransaksi({ rand, pelangganIds, kasirIds });

  const hariIni = tanggalWib(acuan);
  const kumpulan = [];

  for (let i = hari - 1; i >= 0; i--) {
    const tanggal = geserHari(hariIni, -i);
    const buka = awalHariWib(tanggal) + JAM_BUKA * JAM;
    const tutup = awalHariWib(tanggal) + JAM_TUTUP * JAM;
    const hariMinggu = new Date(awalHariWib(tanggal) + WIB).getUTCDay();

    let jumlah = acak(100, 150);
    if (hariMinggu === 0 || hariMinggu === 6) jumlah *= 1.25;
    if (hariEvent.has(tanggal)) jumlah *= 1.4;
    if (TANGGAL_GAJIAN.has(Number(tanggal.slice(8, 10)))) jumlah *= 1.15;

    let batas = tutup;
    if (i === 0) {
      const porsi = Math.min(Math.max((acuan.getTime() - buka) / (tutup - buka), 0), 1);
      jumlah *= porsi;
      batas = Math.min(tutup, acuan.getTime());
    }
    jumlah = Math.round(jumlah);

    for (let k = 0; k < jumlah; k++) {
      const waktu = new Date(Math.floor((buka + rand() * (batas - buka)) / 1000) * 1000);
      const sumber = adaPelanggan && rand() < 0.1 ? "website" : "kasir";
      kumpulan.push(buat(waktu, { sumber, status: "selesai" }, pilihItem()));
    }
  }

  if (adaPelanggan) tambahPesananMenunggu(kumpulan, { acuan, buat, pilihItem });

  return susunTransaksi(kumpulan);
}

module.exports = generateTransaksi;
module.exports.mulberry32 = mulberry32;
module.exports.TANGGAL_GAJIAN = TANGGAL_GAJIAN;
module.exports.pembuatTransaksi = pembuatTransaksi;
module.exports.pemilihItem = pemilihItem;
module.exports.tambahPesananMenunggu = tambahPesananMenunggu;
module.exports.susunTransaksi = susunTransaksi;
module.exports.tanggalWib = tanggalWib;
module.exports.awalHariWib = awalHariWib;
module.exports.geserHari = geserHari;
