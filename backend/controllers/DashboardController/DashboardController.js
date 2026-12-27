const { sequelize } = require("../../models");
const tanggalWib = require("../../helpers/tanggalWib");
const { DIBAYAR, TANGGAL, persen } = require("../../helpers/penjualan");
const { tanggalValid } = require("../../helpers/presensi");

const pilih = (sql, replacements) => sequelize.query(sql, { replacements, type: sequelize.QueryTypes.SELECT });

function geser(tanggal, n) {
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

class DashboardController {
  // GET /dashboard?tanggal=YYYY-MM-DD (default hari ini, WIB)
  static async ringkasan(req, res, next) {
    try {
      const tanggal = req.query.tanggal || tanggalWib(0);
      if (!tanggalValid(tanggal)) {
        throw { name: "BadRequest", message: "Format tanggal harus YYYY-MM-DD" };
      }
      const kemarin = geser(tanggal, -1);
      const awalMinggu = geser(tanggal, -6);
      const awalBulan = `${tanggal.slice(0, 8)}01`;

      const [harian, terlaris, prediksi, presensi, forecasting, kebutuhan, evaluasi] = await Promise.all([
        pilih(
          `SELECT to_char(g::date, 'YYYY-MM-DD') AS tanggal,
                  coalesce(sum(t.total), 0)::bigint AS pendapatan, count(t.id_transaksi)::int AS transaksi
           FROM generate_series(:dari::date, :sampai::date, '1 day') g
           LEFT JOIN transaksi t ON ${TANGGAL} = g::date AND ${DIBAYAR}
           GROUP BY g ORDER BY g`,
          { dari: geser(tanggal, -7), sampai: tanggal }
        ),
        pilih(
          `SELECT c.id, c.name, sum(d.jumlah)::int AS terjual, sum(d.subtotal)::bigint AS pendapatan
           FROM detail_transaksi d
           JOIN transaksi t ON t.id_transaksi = d.id_transaksi
           JOIN "Cuisines" c ON c.id = d.id_menu
           WHERE ${DIBAYAR} AND ${TANGGAL} BETWEEN :awal AND :akhir
           GROUP BY c.id ORDER BY terjual DESC, c.id LIMIT 5`,
          { awal: awalBulan, akhir: tanggal }
        ),
        pilih(
          `SELECT p.id_menu, c.name, p.perkiraan_porsi, p.dibuat_pada,
                  to_char(p.periode_mulai, 'YYYY-MM-DD') AS periode_mulai, to_char(p.periode_selesai, 'YYYY-MM-DD') AS periode_selesai
           FROM prediksi_menu p JOIN "Cuisines" c ON c.id = p.id_menu
           WHERE p.dibuat_pada = (SELECT max(dibuat_pada) FROM prediksi_menu)
           ORDER BY p.perkiraan_porsi DESC LIMIT 5`
        ),
        pilih(
          `SELECT k.id_karyawan, coalesce(u."fullName", u.username) AS nama, k.jabatan,
                  count(p.id_presensi)::int AS hadir,
                  count(p.id_presensi) FILTER (WHERE p.menit_terlambat > 0)::int AS terlambat,
                  coalesce(sum(p.menit_terlambat), 0)::int AS menit_terlambat,
                  coalesce(sum(p.denda), 0)::int AS denda,
                  bool_or(p.tanggal = :tanggal AND p.menit_terlambat > 0) AS terlambat_hari_ini
           FROM presensi p
           JOIN karyawan k ON k.id_karyawan = p.id_karyawan
           JOIN "Users" u ON u.id = k.id_pengguna
           WHERE p.tanggal BETWEEN :awal AND :akhir
           GROUP BY k.id_karyawan, u."fullName", u.username, k.jabatan
           ORDER BY terlambat DESC, denda DESC, nama`,
          { awal: awalBulan, akhir: tanggal, tanggal }
        ),
        pilih(
          `SELECT to_char(f.tanggal_prediksi, 'YYYY-MM-DD') AS tanggal, f.perkiraan_transaksi, f.perkiraan_pendapatan::bigint AS perkiraan_pendapatan,
                  e.nama_event AS event, f.dibuat_pada
           FROM hasil_forecasting f LEFT JOIN event e ON e.id_event = f.id_event
           WHERE f.tanggal_prediksi >= :tanggal AND f.tanggal_prediksi < :tanggal::date + 30
             AND f.dibuat_pada = (SELECT max(dibuat_pada) FROM hasil_forecasting)
           ORDER BY f.tanggal_prediksi`,
          { tanggal }
        ),
        pilih(
          `SELECT b.id_bahan, b.nama_bahan, b.satuan, sum(fb.perkiraan_kebutuhan) AS kebutuhan, b.stok_saat_ini
           FROM forecast_bahan fb
           JOIN hasil_forecasting f ON f.id_forecast = fb.id_forecast
           JOIN bahan_baku b ON b.id_bahan = fb.id_bahan
           WHERE f.tanggal_prediksi >= :tanggal AND f.tanggal_prediksi < :tanggal::date + 7
             AND f.dibuat_pada = (SELECT max(dibuat_pada) FROM hasil_forecasting)
           GROUP BY b.id_bahan ORDER BY b.nama_bahan`,
          { tanggal }
        ),
        pilih(
          `SELECT model, algoritma, mae::float AS mae, rmse::float AS rmse, mape::float AS mape, mape_pembanding::float AS mape_pembanding, jumlah_latih, jumlah_uji,
                  to_char(data_mulai, 'YYYY-MM-DD') AS data_mulai, to_char(data_selesai, 'YYYY-MM-DD') AS data_selesai, dibuat_pada
           FROM evaluasi_model
           WHERE dibuat_pada = (SELECT max(dibuat_pada) FROM evaluasi_model)
           ORDER BY id_evaluasi`
        ),
      ]);

      const perHari = harian.map((h) => {
        const hariKe = new Date(`${h.tanggal}T00:00:00Z`).getUTCDay();
        return { tanggal: h.tanggal, pendapatan: Number(h.pendapatan), transaksi: h.transaksi, akhir_pekan: hariKe === 0 || hariKe === 6 };
      });
      const ini = perHari.find((h) => h.tanggal === tanggal);
      const lalu = perHari.find((h) => h.tanggal === kemarin);
      const rata = (h) => (h.transaksi ? Math.round(h.pendapatan / h.transaksi) : 0);

      res.status(200).json({
        tanggal,
        ringkasan: {
          pendapatan: { nilai: ini.pendapatan, kemarin: lalu.pendapatan, persen: persen(ini.pendapatan, lalu.pendapatan) },
          transaksi: { nilai: ini.transaksi, kemarin: lalu.transaksi, persen: persen(ini.transaksi, lalu.transaksi) },
          rata_rata: { nilai: rata(ini), kemarin: rata(lalu), persen: persen(rata(ini), rata(lalu)) },
          terlambat_hari_ini: presensi.filter((p) => p.terlambat_hari_ini).length,
          denda_bulan_ini: presensi.reduce((s, p) => s + p.denda, 0),
        },
        penjualan_7_hari: perHari.filter((h) => h.tanggal >= awalMinggu),
        menu_terlaris: terlaris.map((m) => ({ id: m.id, name: m.name, terjual: m.terjual, pendapatan: Number(m.pendapatan) })),
        prediksi_menu: {
          diperbarui: prediksi[0]?.dibuat_pada || null,
          items: prediksi.map((p) => ({ id_menu: p.id_menu, name: p.name, perkiraan_porsi: p.perkiraan_porsi, periode_mulai: p.periode_mulai, periode_selesai: p.periode_selesai })),
        },
        rekap_presensi: presensi.map(({ terlambat_hari_ini, ...p }) => p),
        forecasting: forecasting.map((f) => ({ tanggal: f.tanggal, perkiraan_transaksi: f.perkiraan_transaksi, perkiraan_pendapatan: Number(f.perkiraan_pendapatan), event: f.event })),
        evaluasi_model: {
          diperbarui: evaluasi[0]?.dibuat_pada || null,
          items: evaluasi.map(({ dibuat_pada, ...e }) => e),
        },
        kebutuhan_bahan: kebutuhan.map((b) => {
          // Dibulatkan ke atas: tidak ada 0,4 pcs, dan pembulatan ke atas aman untuk keputusan restok.
          const butuh = Math.ceil(Number(b.kebutuhan) - 1e-9);
          const stok = Number(b.stok_saat_ini);
          return { id_bahan: b.id_bahan, nama_bahan: b.nama_bahan, satuan: b.satuan, kebutuhan: butuh, stok_saat_ini: stok, status: stok < butuh ? "restok" : "cukup" };
        }),
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = DashboardController;
