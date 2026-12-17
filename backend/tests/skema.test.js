const { sequelize, Transaksi, DetailTransaksi, User } = require("../models");
afterAll(() => sequelize.close());

const TABEL = ["karyawan","pelanggan","presensi","bahan_baku","resep","riwayat_stok","transaksi","detail_transaksi",
  "pembayaran","reward","penukaran_poin","riwayat_poin","event","prediksi_menu","hasil_forecasting","forecast_bahan","jadwal_shift","pengaturan","evaluasi_model"];

test("semua tabel ERD ada", async () => {
  const [rows] = await sequelize.query(`SELECT table_name AS nama FROM information_schema.tables WHERE table_schema='public'`);
  const ada = rows.map((r) => r.nama);
  for (const t of TABEL) expect(ada).toContain(t);
});

test("ENUM status_pesanan hanya menerima nilai ERD", async () => {
  const sisip = (status) => sequelize.query(
    // id eksplisit agar tidak memakai nomor sequence (tes seed memeriksa sequence)
    `INSERT INTO transaksi(id_transaksi,no_transaksi,tanggal_waktu,sumber_pesanan,jenis_pesanan,status_pesanan,subtotal,potongan_voucher,pajak_pbjt,total,"createdAt","updatedAt")
     VALUES (-1,'X-${status}',now(),'kasir','dine_in','${status}',0,0,0,0,now(),now())`
  );
  await sisip("batal");
  await sequelize.query(`DELETE FROM transaksi WHERE no_transaksi='X-batal'`);
  await expect(sequelize.query(
    `INSERT INTO transaksi(id_transaksi,no_transaksi,tanggal_waktu,sumber_pesanan,jenis_pesanan,status_pesanan,subtotal,potongan_voucher,pajak_pbjt,total,"createdAt","updatedAt")
     VALUES (-2,'X-1',now(),'kasir','dine_in','dibayar',0,0,0,0,now(),now())`
  )).rejects.toThrow();
});

test("asosiasi model terpasang", () => {
  expect(Transaksi.associations.detail.target).toBe(DetailTransaksi);
  expect(Object.keys(User.associations)).toEqual(expect.arrayContaining(["Karyawan", "Pelanggan"]));
});

test("Cuisines.authorId boleh NULL dan hanya punya satu FK", async () => {
  const [[kolom]] = await sequelize.query(
    `SELECT is_nullable FROM information_schema.columns WHERE table_name='Cuisines' AND column_name='authorId'`
  );
  expect(kolom.is_nullable).toBe("YES");
  const [[fk]] = await sequelize.query(
    `SELECT count(*)::int AS n FROM information_schema.table_constraints tc
     JOIN information_schema.key_column_usage k ON k.constraint_name = tc.constraint_name
     WHERE tc.table_name='Cuisines' AND tc.constraint_type='FOREIGN KEY' AND k.column_name='authorId'`
  );
  expect(fk.n).toBe(1);
});
