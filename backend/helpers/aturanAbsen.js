// Aturan "absen hanya dari jaringan kafe", disimpan di tabel pengaturan.
const { Pengaturan } = require("../models");
const { dalamJaringan } = require("./jaringan");

const KUNCI = "absen_jaringan";
const BAWAAN = { aktif: false, jaringan: [] };
const PESAN_DI_LUAR_JARINGAN = "Sambungkan ke WiFi Kosan Mantan untuk absen";

async function ambil(transaction) {
  const baris = await Pengaturan.findByPk(KUNCI, { transaction });
  return baris ? { ...BAWAAN, ...baris.nilai } : { ...BAWAAN };
}

async function simpan(nilai, transaction) {
  await Pengaturan.upsert({ kunci: KUNCI, nilai }, { transaction });
}

// { dibatasi, sesuai } untuk IP perangkat karyawan.
async function statusJaringan(ip) {
  const aturan = await ambil();
  return { dibatasi: aturan.aktif, sesuai: dalamJaringan(ip, aturan.jaringan.map((j) => j.alamat)) };
}

async function wajibDariJaringanKafe(ip) {
  const { dibatasi, sesuai } = await statusJaringan(ip);
  if (dibatasi && !sesuai) throw { name: "Forbidden", message: PESAN_DI_LUAR_JARINGAN };
}

module.exports = { ambil, simpan, statusJaringan, wajibDariJaringanKafe, PESAN_DI_LUAR_JARINGAN };
