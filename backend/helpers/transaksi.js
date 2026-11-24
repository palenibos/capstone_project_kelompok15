const { Cuisine, Transaksi, DetailTransaksi, Pembayaran, Pelanggan, Karyawan, User, PenukaranPoin, Reward } = require("../models");
const { validasiVoucher } = require("./voucher");
const { tambahPoinTransaksi } = require("./poin");
const { kurangiStokDariTransaksi, cekStokPesanan } = require("./stok");

const STATUS_DIBAYAR = ["diproses", "siap_diambil", "selesai"];
const JENIS = ["dine_in", "take_away"];
const METODE = ["tunai", "qris", "debit"];

const nama = (u) => (u ? u.fullName || u.username : null);

const sertakanLengkap = [
  { model: DetailTransaksi, as: "detail", include: [{ model: Cuisine, attributes: ["name", "imgUrl"] }] },
  { model: Pembayaran },
  { model: Pelanggan, include: [{ model: User, attributes: ["fullName", "username"] }] },
  { model: Karyawan, include: [{ model: User, attributes: ["fullName", "username"] }] },
  { model: PenukaranPoin, include: [{ model: Reward, attributes: ["nama_reward"] }] },
];

function formatTransaksi(t) {
  const p = t.Pembayaran;
  return {
    id_transaksi: t.id_transaksi,
    no_transaksi: t.no_transaksi,
    tanggal_waktu: t.tanggal_waktu,
    sumber_pesanan: t.sumber_pesanan,
    jenis_pesanan: t.jenis_pesanan,
    status_pesanan: t.status_pesanan,
    subtotal: t.subtotal,
    potongan_voucher: t.potongan_voucher,
    pajak_pbjt: t.pajak_pbjt,
    total: t.total,
    catatan: t.catatan,
    pelanggan: t.Pelanggan ? { id_pelanggan: t.Pelanggan.id_pelanggan, nama: nama(t.Pelanggan.User), no_hp: t.Pelanggan.no_hp } : null,
    kasir: t.Karyawan ? nama(t.Karyawan.User) : null,
    voucher: t.PenukaranPoin ? { kode_voucher: t.PenukaranPoin.kode_voucher, nama_reward: t.PenukaranPoin.Reward?.nama_reward } : null,
    pembayaran: p
      ? { metode_pembayaran: p.metode_pembayaran, nominal_bayar: p.nominal_bayar, kembalian: p.kembalian, waktu_bayar: p.waktu_bayar }
      : null,
    // Urut sesuai urutan dimasukkan (database tidak menjamin urutan baris hasil include).
    items: [...(t.detail || [])].sort((a, b) => a.id_detail - b.id_detail).map((d) => ({
      id_menu: d.id_menu,
      nama: d.Cuisine?.name,
      imgUrl: d.Cuisine?.imgUrl,
      jumlah: d.jumlah,
      harga_satuan: d.harga_satuan,
      subtotal: d.subtotal,
      catatan_item: d.catatan_item,
    })),
  };
}

// Membuat transaksi + detail dengan harga dari database. Status awal menunggu pembayaran.
async function buatTransaksi({ items, jenis_pesanan, sumber, id_pelanggan = null, catatan, kode_voucher }, transaction) {
  if (!Array.isArray(items) || items.length === 0) throw { name: "BadRequest", message: "Keranjang masih kosong" };
  if (!JENIS.includes(jenis_pesanan)) throw { name: "BadRequest", message: "Jenis pesanan harus Makan di Tempat atau Bawa Pulang" };
  for (const it of items) {
    if (!Number.isInteger(it?.jumlah) || it.jumlah < 1 || it.jumlah > 20) throw { name: "BadRequest", message: "Jumlah setiap menu 1 sampai 20" };
  }

  const ids = [...new Set(items.map((it) => Number(it.id_menu)))].filter(Number.isInteger);
  const menu = await Cuisine.findAll({ where: { id: ids }, transaction });
  const perId = Object.fromEntries(menu.map((m) => [m.id, m]));
  const detail = items.map((it) => {
    const m = perId[Number(it.id_menu)];
    if (!m) throw { name: "BadRequest", message: "Menu tidak ditemukan" };
    if (!m.isAvailable) throw { name: "BadRequest", message: `${m.name} sedang habis` };
    const cat = typeof it.catatan_item === "string" && it.catatan_item.trim() ? it.catatan_item.trim().slice(0, 120) : null;
    return { id_menu: m.id, jumlah: it.jumlah, harga_satuan: m.price, subtotal: m.price * it.jumlah, catatan_item: cat };
  });

  await cekStokPesanan(detail.map((d) => ({ id_menu: d.id_menu, nama: perId[d.id_menu].name, jumlah: d.jumlah })), transaction);

  const subtotal = detail.reduce((s, d) => s + d.subtotal, 0);
  let potongan = 0;
  let id_penukaran = null;
  if (typeof kode_voucher === "string" && kode_voucher.trim()) {
    const v = await validasiVoucher({ kode: kode_voucher, id_pelanggan, subtotal, mode: sumber }, transaction);
    potongan = v.potongan;
    id_penukaran = v.penukaran.id_penukaran;
    id_pelanggan = id_pelanggan || v.id_pelanggan; // POS tanpa no HP: transaksi milik pemilik voucher
  }
  // PBJT 10% dihitung dari subtotal setelah potongan voucher.
  const pajak = Math.round(0.1 * (subtotal - potongan));
  const sekarang = new Date();

  // Nomor transaksi diturunkan dari id agar selalu unik dan berurutan.
  const t = await Transaksi.create(
    {
      no_transaksi: `TMP-${sekarang.getTime()}-${Math.random().toString(36).slice(2, 10)}`,
      id_pelanggan,
      id_penukaran,
      tanggal_waktu: sekarang,
      sumber_pesanan: sumber,
      jenis_pesanan,
      status_pesanan: "menunggu_pembayaran",
      subtotal,
      potongan_voucher: potongan,
      pajak_pbjt: pajak,
      total: subtotal - potongan + pajak,
      catatan: typeof catatan === "string" && catatan.trim() ? catatan.trim().slice(0, 200) : null,
    },
    { transaction }
  );
  await t.update({ no_transaksi: `TRX-${String(t.id_transaksi).padStart(4, "0")}` }, { transaction });
  await DetailTransaksi.bulkCreate(detail.map((d) => ({ ...d, id_transaksi: t.id_transaksi })), { transaction });
  return t;
}

// Mencatat pembayaran di kasir: simpan pembayaran, status -> diproses, isi kasir, kurangi stok.
async function catatPembayaran(t, pembayaran, kasirUserId, transaction) {
  const metode = typeof pembayaran?.metode === "string" ? pembayaran.metode.toLowerCase() : null;
  if (!METODE.includes(metode)) throw { name: "BadRequest", message: "Metode pembayaran harus tunai, QRIS, atau debit" };
  if (t.status_pesanan === "batal") throw { name: "BadRequest", message: "Pesanan sudah dibatalkan" };
  if (t.status_pesanan !== "menunggu_pembayaran") throw { name: "BadRequest", message: "Pesanan sudah dibayar" };

  let nominal = t.total;
  if (metode === "tunai") {
    const n = pembayaran.nominal_bayar;
    if (n === undefined || n === null || n === "") throw { name: "BadRequest", message: "Nominal uang tunai wajib diisi" };
    if (!Number.isInteger(n)) throw { name: "BadRequest", message: "Nominal uang tunai harus bilangan bulat" };
    if (n < t.total) throw { name: "BadRequest", message: "Uang tunai kurang dari total" };
    nominal = n;
  }

  // Stok bisa berubah sejak pesanan website dibuat, jadi dicek ulang saat dibayar.
  const detail = await DetailTransaksi.findAll({ where: { id_transaksi: t.id_transaksi }, include: [{ model: Cuisine, attributes: ["name"] }], transaction });
  await cekStokPesanan(detail.map((d) => ({ id_menu: d.id_menu, nama: d.Cuisine?.name, jumlah: d.jumlah })), transaction);

  const kasir = await Karyawan.findOne({ where: { id_pengguna: kasirUserId }, transaction });
  if (!kasir) throw { name: "BadRequest", message: "Akun kasir belum terdaftar sebagai karyawan" };

  await Pembayaran.create(
    { id_transaksi: t.id_transaksi, metode_pembayaran: metode, nominal_bayar: nominal, kembalian: nominal - t.total, status_pembayaran: "lunas", waktu_bayar: new Date() },
    { transaction }
  );
  if (t.id_penukaran) {
    const v = await PenukaranPoin.findByPk(t.id_penukaran, { transaction, lock: transaction.LOCK.UPDATE });
    if (v.status_penukaran !== "aktif") throw { name: "BadRequest", message: "Voucher pada pesanan ini sudah tidak berlaku" };
    await v.update({ status_penukaran: "terpakai" }, { transaction });
  }
  await t.update({ status_pesanan: "diproses", id_karyawan: kasir.id_karyawan }, { transaction });
  await kurangiStokDariTransaksi(t, kasirUserId, transaction);
  await tambahPoinTransaksi(t, transaction);
}

module.exports = { STATUS_DIBAYAR, sertakanLengkap, formatTransaksi, buatTransaksi, catatPembayaran };
