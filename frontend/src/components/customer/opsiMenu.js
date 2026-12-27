// Pilihan minuman tanpa biaya tambahan; disimpan sebagai catatan_item.
const SUHU = { kunci: "suhu", judul: "Suhu", pilihan: ["Dingin", "Panas"] };
const GULA = { kunci: "gula", judul: "Gula", pilihan: ["Gula normal", "Less sugar"] };
const RASA = { kunci: "rasa", judul: "Rasa", pilihan: ["Aplicano", "Bluecano", "Cranberrycano"] };

const OPSI_KATEGORI = {
  "Espresso Based": [SUHU, GULA],
  "Artisan Coffee & Non-Coffee": [SUHU, GULA],
};

// Menu yang pilihannya berbeda dari kategorinya: hanya disajikan dingin, atau punya varian rasa.
const OPSI_MENU = {
  "Flavour Americano": [RASA],
  "Jiwa Mantan Pisang": [GULA],
  Mariposa: [],
};

export const opsiMenu = (menu) => OPSI_MENU[menu?.name] ?? OPSI_KATEGORI[menu?.Category?.name || menu?.kategori] ?? [];

export const punyaOpsi = (menu) => opsiMenu(menu).length > 0;

export const opsiAwal = (menu) => Object.fromEntries(opsiMenu(menu).map((o) => [o.kunci, o.pilihan[0]]));

export const catatanOpsi = (menu, nilai) => opsiMenu(menu).map((o) => nilai[o.kunci]).filter(Boolean).join(" · ");
