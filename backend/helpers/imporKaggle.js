// Mengubah dataset publik Coffee Shop Sales (Maven Roasters) menjadi transaksi Kosan Mantan Coffee.
// Fungsi murni: tidak menyentuh database dan tidak membaca jam sistem. Penjelasan lengkap ada di
// data/kaggle/README.md.

const { mulberry32, pembuatTransaksi, pemilihItem, tambahPesananMenunggu, susunTransaksi, tanggalWib, awalHariWib } = require("./generateTransaksi");

const HARI = 24 * 3600 * 1000;
const GESER_JAM = 90 * 60 * 1000; // jam buka dataset 06.30 -> 08.00 WIB
const KOLOM_WAJIB = ["transaction_date", "transaction_time", "transaction_qty", "product_type"];

function bacaCsv(teks) {
  const baris = teks.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
  const kepala = baris[0].split(",");
  const kurang = KOLOM_WAJIB.filter((k) => !kepala.includes(k));
  if (kurang.length) throw new Error(`Kolom dataset tidak lengkap: ${kurang.join(", ")}`);
  return baris.slice(1).map((b, i) => {
    const nilai = b.split(",");
    if (nilai.length !== kepala.length) throw new Error(`Baris ${i + 2} dataset punya ${nilai.length} kolom, seharusnya ${kepala.length}`);
    return Object.fromEntries(kepala.map((k, j) => [k, nilai[j]]));
  });
}

// csv: isi file dataset; pemetaan: { product_type: nama menu }; menu: [{ id, name, price }] dari database.
function imporKaggle({ csv, pemetaan, acuan, menu, pelangganIds, kasirIds, seed }) {
  const menuPerNama = new Map(menu.map((m) => [m.name, m]));
  const tidakAda = [...new Set(Object.values(pemetaan))].filter((n) => !menuPerNama.has(n));
  if (tidakAda.length) throw new Error(`Menu di pemetaan tidak ada di database: ${tidakAda.join(", ")}`);

  const data = bacaCsv(csv);
  const tanggalAkhir = data.reduce((maks, r) => (r.transaction_date > maks ? r.transaction_date : maks), "");
  const geser = awalHariWib(tanggalWib(acuan)) - awalHariWib(tanggalAkhir); // hari terakhir dataset = hari ini

  // Baris dengan tanggal dan jam yang sama = satu pesanan. Porsi menu yang sama dijumlahkan.
  const pesanan = new Map();
  for (const r of data) {
    const nama = pemetaan[r.product_type];
    if (!nama) continue;
    const jumlah = Number(r.transaction_qty);
    if (!Number.isInteger(jumlah) || jumlah < 1) throw new Error(`Jumlah tidak valid pada transaksi ${r.transaction_id}: ${r.transaction_qty}`);
    const kunci = `${r.transaction_date} ${r.transaction_time}`;
    const isi = pesanan.get(kunci) || new Map();
    isi.set(nama, (isi.get(nama) || 0) + jumlah);
    pesanan.set(kunci, isi);
  }

  const rand = mulberry32(seed);
  const buat = pembuatTransaksi({ rand, pelangganIds, kasirIds });
  const adaPelanggan = pelangganIds.length > 0;
  const kumpulan = [];
  const urut = [...pesanan.keys()].sort();
  for (const kunci of urut) {
    const [tanggal, jam] = kunci.split(" ");
    const [h, m, d] = jam.split(":").map(Number);
    const waktu = new Date(awalHariWib(tanggal) + geser + (h * 3600 + m * 60 + d) * 1000 + GESER_JAM);
    if (waktu > acuan) continue; // hari ini: hanya sampai jam sekarang
    const items = [...pesanan.get(kunci)].map(([nama, jumlah]) => ({ menu: menuPerNama.get(nama), jumlah }));
    const sumber = adaPelanggan && rand() < 0.1 ? "website" : "kasir";
    kumpulan.push(buat(waktu, { sumber, status: "selesai" }, items));
  }

  if (adaPelanggan) tambahPesananMenunggu(kumpulan, { acuan, buat, pilihItem: pemilihItem(rand, menu) });
  return { ...susunTransaksi(kumpulan), geser_hari: Math.round(geser / HARI) };
}

module.exports = imporKaggle;
module.exports.bacaCsv = bacaCsv;
