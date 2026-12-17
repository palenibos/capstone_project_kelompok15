export const STATUS_PESANAN = {
  menunggu_pembayaran: { label: "Menunggu pembayaran", varian: "warning" },
  diproses: { label: "Diproses", varian: "neutral" },
  siap_diambil: { label: "Siap diambil", varian: "success" },
  selesai: { label: "Selesai", varian: "success" },
  batal: { label: "Batal", varian: "danger" },
};

// Status berikutnya yang boleh dipilih kasir.
export const STATUS_BERIKUT = { diproses: "siap_diambil", siap_diambil: "selesai" };

export const LABEL_METODE = { tunai: "Tunai", qris: "QRIS", debit: "Debit" };
export const LABEL_JENIS = { dine_in: "Makan di tempat", take_away: "Bawa pulang" };
