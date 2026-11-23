// Opsi minuman tanpa biaya tambahan; disimpan sebagai catatan_item.
export const OPSI = {
  suhu: ["Dingin", "Panas"],
  gula: ["Gula normal", "Less sugar"],
};

export const punyaOpsi = (menu) => ["Kopi", "Non-Kopi"].includes(menu?.Category?.name || menu?.kategori);

export const catatanOpsi = ({ suhu, gula }) => [suhu, gula].filter(Boolean).join(" · ");
