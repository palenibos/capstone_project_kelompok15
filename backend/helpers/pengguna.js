const { Op } = require("sequelize");
const { User } = require("../models");

const ROLE_INTERNAL = ["admin", "kasir", "staff_operasional"];
const JABATAN_BAWAAN = { kasir: "Kasir", staff_operasional: "Staff Operasional" };

// Bentuk data pengguna yang dikirim ke frontend (tanpa password).
function formatPengguna(user) {
  const k = user.Karyawan;
  const p = user.Pelanggan;
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phoneNumber: user.phoneNumber,
    address: user.address,
    role: user.role,
    isActive: user.isActive,
    jabatan: k ? k.jabatan : null,
    jam_masuk_jadwal: k ? k.jam_masuk_jadwal : null,
    no_hp: p ? p.no_hp : null,
    saldo_poin: p ? p.saldo_poin : null,
    createdAt: user.createdAt,
  };
}

const teks = (v) => (typeof v === "string" ? v.trim() : v);

function wajib(nilai, pesan) {
  if (nilai === undefined || nilai === null || nilai === "") throw { name: "BadRequest", message: pesan };
  if (typeof nilai !== "string") throw { name: "BadRequest", message: pesan };
}

function cekPassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    throw { name: "BadRequest", message: "Password minimal 8 karakter" };
  }
}

// Nomor HP disimpan dalam bentuk baku 08xxxxxxxxxx (tanpa spasi/strip, +62 menjadi 0)
// agar pencarian customer di kasir selalu cocok. Kosong -> null.
function normalHp(nilai) {
  if (nilai === undefined || nilai === null) return null;
  if (typeof nilai !== "string") throw { name: "BadRequest", message: "Nomor HP diawali 0, 9–14 digit" };
  let hp = nilai.replace(/[\s.()-]/g, "");
  if (hp === "") return null;
  if (hp.startsWith("+62")) hp = "0" + hp.slice(3);
  else if (hp.startsWith("62")) hp = "0" + hp.slice(2);
  if (!/^0\d{8,13}$/.test(hp)) throw { name: "BadRequest", message: "Nomor HP diawali 0, 9–14 digit" };
  return hp;
}

// Email dan username tidak boleh sama dengan akun lain (kecuali akun itu sendiri).
async function cekUnik({ email, username }, kecualiId, transaction) {
  const bukanDiri = kecualiId ? { id: { [Op.ne]: kecualiId } } : {};
  if (email && (await User.findOne({ where: { email, ...bukanDiri }, transaction }))) {
    throw { name: "BadRequest", message: "Email sudah terdaftar" };
  }
  if (username && (await User.findOne({ where: { username, ...bukanDiri }, transaction }))) {
    throw { name: "BadRequest", message: "Username sudah dipakai" };
  }
}

module.exports = { ROLE_INTERNAL, JABATAN_BAWAAN, formatPengguna, teks, wajib, cekPassword, cekUnik, normalHp };
