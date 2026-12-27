const fs = require("fs");
const path = require("path");
const imporKaggle = require("../helpers/imporKaggle");

const menu = [
  { id: 1, name: "Kopi Kenangan Mantan (Signature)", price: 24000 },
  { id: 2, name: "Caramel Macchiato Velvet", price: 29000 },
  { id: 3, name: "Churros", price: 20000 },
];
const pemetaan = { "Gourmet brewed coffee": "Kopi Kenangan Mantan (Signature)", "Barista Espresso": "Caramel Macchiato Velvet", Pastry: "Churros", Scone: "Churros" };
const KEPALA = "transaction_id,transaction_date,transaction_time,transaction_qty,store_id,store_location,product_id,unit_price,product_category,product_type,product_detail";
const csv = [
  KEPALA,
  "1,2023-06-29,07:00:00,2,8,Hell's Kitchen,32,3,Coffee,Gourmet brewed coffee,Ethiopia Rg",
  "2,2023-06-29,07:00:00,1,8,Hell's Kitchen,69,3.5,Bakery,Pastry,Croissant",
  "3,2023-06-29,07:00:00,1,8,Hell's Kitchen,70,3.25,Bakery,Scone,Ginger Scone",
  "4,2023-06-29,09:15:30,1,8,Hell's Kitchen,57,3.1,Tea,Brewed Chai tea,Spicy Eye Opener Chai Lg",
  "5,2023-06-30,06:30:00,1,8,Hell's Kitchen,40,3.75,Coffee,Barista Espresso,Latte",
  "6,2023-06-30,20:00:00,1,8,Hell's Kitchen,40,3.75,Coffee,Barista Espresso,Latte",
].join("\n");
// 2026-12-04 12.00 WIB
const dasar = { csv, pemetaan, acuan: new Date("2026-12-04T05:00:00Z"), menu, pelangganIds: [], kasirIds: [7, 8], seed: 1 };
const wib = (d) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 19).replace("T", " ");

test("baris dengan tanggal dan jam sama digabung menjadi satu transaksi", () => {
  const { transaksi, detail } = imporKaggle(dasar);
  const pertama = detail.filter((d) => d.id_transaksi === transaksi[0].id_transaksi);
  // Pastry + Scone sama-sama Churros -> porsinya dijumlahkan
  expect(pertama).toEqual([
    expect.objectContaining({ id_menu: 1, jumlah: 2, harga_satuan: 24000, subtotal: 48000 }),
    expect.objectContaining({ id_menu: 3, jumlah: 2, harga_satuan: 20000, subtotal: 40000 }),
  ]);
  expect(transaksi[0]).toMatchObject({ subtotal: 88000, pajak_pbjt: 8800, total: 96800, status_pesanan: "selesai", sumber_pesanan: "kasir" });
});

test("produk tanpa padanan menu tidak diimpor", () => {
  const { transaksi, detail } = imporKaggle(dasar);
  // transaksi 09.15 hanya berisi chai -> hilang; transaksi 20.00 hari terakhir lewat dari jam sekarang
  expect(transaksi).toHaveLength(2);
  expect(detail.every((d) => [1, 2, 3].includes(d.id_menu))).toBe(true);
});

test("hari terakhir dataset menjadi hari ini dan jam digeser 1,5 jam", () => {
  const { transaksi, geser_hari } = imporKaggle(dasar);
  expect(transaksi.map((t) => wib(t.tanggal_waktu))).toEqual(["2026-12-03 08:30:00", "2026-12-04 08:00:00"]);
  expect(geser_hari).toBe(1253);
});

test("transaksi setelah jam sekarang tidak diimpor", () => {
  const malam = imporKaggle({ ...dasar, acuan: new Date("2026-12-04T15:00:00Z") }); // 22.00 WIB
  expect(malam.transaksi.map((t) => wib(t.tanggal_waktu))).toContain("2026-12-04 21:30:00");
});

test("hasil identik untuk masukan yang sama dan pembayaran lengkap", () => {
  expect(imporKaggle(dasar)).toEqual(imporKaggle(dasar));
  const { transaksi, pembayaran } = imporKaggle(dasar);
  expect(pembayaran).toHaveLength(transaksi.length);
  for (const p of pembayaran) {
    expect(["tunai", "qris", "debit"]).toContain(p.metode_pembayaran);
    expect(p.status_pembayaran).toBe("lunas");
  }
  expect(transaksi.every((t) => [7, 8].includes(t.id_karyawan))).toBe(true);
});

test("pesanan website menunggu pembayaran ditambahkan bila ada pelanggan", () => {
  const { transaksi } = imporKaggle({ ...dasar, pelangganIds: [1, 2] });
  expect(transaksi.filter((t) => t.status_pesanan === "menunggu_pembayaran")).toHaveLength(3);
  expect(transaksi.map((t) => t.id_transaksi)).toEqual(transaksi.map((_, i) => i + 1));
});

test("menolak pemetaan ke menu yang tidak ada dan dataset yang rusak", () => {
  expect(() => imporKaggle({ ...dasar, pemetaan: { Pastry: "Donat" } })).toThrow("Menu di pemetaan tidak ada di database: Donat");
  expect(() => imporKaggle({ ...dasar, csv: "transaction_id,transaction_date\n1,2023-06-30" })).toThrow("Kolom dataset tidak lengkap: transaction_time, transaction_qty, product_type");
  expect(() => imporKaggle({ ...dasar, csv: `${KEPALA}\n1,2023-06-30,07:00:00,2` })).toThrow("Baris 2 dataset punya 4 kolom, seharusnya 11");
});

test("dataset di repo: 181 hari, berakhir hari ini, semua menu pemetaan ada di seed", () => {
  const folder = path.join(__dirname, "..", "data", "kaggle");
  const peta = JSON.parse(fs.readFileSync(path.join(folder, "pemetaan-menu.json"), "utf8")).menu;
  const seedMenu = require("../data/cuisine.json").map((m, i) => ({ id: i + 1, name: m.name, price: m.price }));
  const { transaksi, detail } = imporKaggle({
    ...dasar,
    csv: fs.readFileSync(path.join(folder, "coffee-shop-sales-hells-kitchen.csv"), "utf8"),
    pemetaan: peta,
    menu: seedMenu,
    acuan: new Date("2026-12-04T16:59:00Z"), // 23.59 WIB
  });
  const hari = new Set(transaksi.map((t) => wib(t.tanggal_waktu).slice(0, 10)));
  expect(hari.size).toBe(181);
  expect([...hari].sort().at(-1)).toBe("2026-12-04");
  const jam = transaksi.map((t) => Number(wib(t.tanggal_waktu).slice(11, 13)));
  expect(Math.min(...jam)).toBe(8);
  expect(Math.max(...jam)).toBe(22);
  expect(new Set(detail.map((d) => d.id_menu)).size).toBe(12);
});
