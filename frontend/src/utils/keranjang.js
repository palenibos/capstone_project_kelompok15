import { useSyncExternalStore } from "react";

// Keranjang customer di localStorage, dibagikan ke semua halaman lewat useKeranjang().
const KUNCI = "keranjang";
const pendengar = new Set();

function baca() {
  try {
    const v = JSON.parse(localStorage.getItem(KUNCI));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

let isi = baca();

function tulis(items) {
  isi = items;
  try {
    localStorage.setItem(KUNCI, JSON.stringify(items));
  } catch {
    // penyimpanan penuh/diblokir: keranjang tetap berlaku selama halaman terbuka
  }
  pendengar.forEach((f) => f());
}

export const kunciItem = (id_menu, catatan_item) => `${id_menu}|${catatan_item || ""}`;

export function tambahKeKeranjang(menu, jumlah = 1, catatan_item = "") {
  const kunci = kunciItem(menu.id, catatan_item);
  const ada = isi.find((i) => i.kunci === kunci);
  if (ada) {
    tulis(isi.map((i) => (i.kunci === kunci ? { ...i, jumlah: Math.min(20, i.jumlah + jumlah) } : i)));
  } else {
    tulis([...isi, { kunci, id_menu: menu.id, name: menu.name, price: menu.price, imgUrl: menu.imgUrl, jumlah: Math.min(20, jumlah), catatan_item }]);
  }
}

export function ubahJumlah(kunci, jumlah) {
  if (jumlah <= 0) return hapusItem(kunci);
  tulis(isi.map((i) => (i.kunci === kunci ? { ...i, jumlah: Math.min(20, jumlah) } : i)));
}

export function hapusItem(kunci) {
  tulis(isi.filter((i) => i.kunci !== kunci));
}

export function kosongkanKeranjang() {
  tulis([]);
}

// Sama dengan perhitungan server: PBJT 10% dari subtotal setelah potongan.
export function hitungTotal(items, potongan = 0) {
  const subtotal = items.reduce((s, i) => s + i.price * i.jumlah, 0);
  const pajak = Math.round(0.1 * (subtotal - potongan));
  return { subtotal, potongan, pajak, total: subtotal - potongan + pajak, jumlahItem: items.reduce((s, i) => s + i.jumlah, 0) };
}

function berlangganan(f) {
  pendengar.add(f);
  const dariTabLain = (e) => {
    if (e.key === KUNCI) {
      isi = baca();
      f();
    }
  };
  window.addEventListener("storage", dariTabLain);
  return () => {
    pendengar.delete(f);
    window.removeEventListener("storage", dariTabLain);
  };
}

export function useKeranjang() {
  return useSyncExternalStore(berlangganan, () => isi);
}
