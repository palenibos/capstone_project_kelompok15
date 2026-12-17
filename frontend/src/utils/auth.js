// Sesi login disimpan di localStorage: token dan data user (id, username, email, fullName, role).
const KUNCI_TOKEN = "token";
const KUNCI_USER = "user";

export const BERANDA_ROLE = {
  admin: "/admin",
  kasir: "/kasir",
  staff_operasional: "/staff/presensi",
  customer: "/",
};

export const LABEL_ROLE = {
  admin: "Admin",
  kasir: "Kasir",
  staff_operasional: "Staff Operasional",
  customer: "Customer",
};

export function simpanSesi({ access_token, user }) {
  localStorage.setItem(KUNCI_TOKEN, access_token);
  localStorage.setItem(KUNCI_USER, JSON.stringify(user));
}

export function perbaruiUser(user) {
  localStorage.setItem(KUNCI_USER, JSON.stringify(user));
}

export function ambilToken() {
  return localStorage.getItem(KUNCI_TOKEN);
}

export function ambilUser() {
  try {
    return JSON.parse(localStorage.getItem(KUNCI_USER));
  } catch {
    return null;
  }
}

export function hapusSesi() {
  localStorage.removeItem(KUNCI_TOKEN);
  localStorage.removeItem(KUNCI_USER);
  // sisa kunci dari halaman login lama
  localStorage.removeItem("role");
}

export function berandaUntuk(role) {
  return BERANDA_ROLE[role] || "/";
}
