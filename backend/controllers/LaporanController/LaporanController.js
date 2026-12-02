const { sequelize } = require("../../models");
const tanggalWib = require("../../helpers/tanggalWib");
const { sekarang } = require("../../helpers/waktu");
const { DIBAYAR, TANGGAL, JAM, persen } = require("../../helpers/penjualan");
const { geserTanggal: geser, seninDari, tanggalValid } = require("../../helpers/presensi");

const PERIODE = ["harian", "mingguan", "bulanan"];
const METODE = ["tunai", "qris", "debit"];
const KOLOM = ["transaksi", "pendapatan", "subtotal", "potongan_voucher", "pajak_pbjt"];

// Baris rincian sebagai [hari ke-a, hari ke-b] dari awal periode. Harian dirinci per jam.
const KELOMPOK = {
  mingguan: Array.from({ length: 7 }, (_, i) => [i, i]),
  bulanan: [[0, 6], [7, 13], [14, 20], [21, 27], [28, 30]],
};

const pilih = (sql, replacements) => sequelize.query(sql, { replacements, type: sequelize.QueryTypes.SELECT });
const lebihAwal = (a, b) => (a < b ? a : b);
const selisihHari = (dari, sampai) => Math.round((Date.parse(`${sampai}T00:00:00Z`) - Date.parse(`${dari}T00:00:00Z`)) / 864e5);
const porsi = (bagian, total) => (total ? Math.round((bagian / total) * 1000) / 10 : 0);
const rata = (x) => (x.transaksi ? Math.round(x.pendapatan / x.transaksi) : 0);
const banding = (nilai, sebelumnya) => ({ nilai, sebelumnya, persen: persen(nilai, sebelumnya) });

function akhirBulan(tanggal) {
  const d = new Date(`${tanggal.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}

// Awal–akhir periode dari tanggal mana pun di dalamnya, beserta periode sebelumnya sebagai pembanding.
function rentang(periode, t) {
  if (periode === "harian") return { mulai: t, selesai: t, pembanding: { mulai: geser(t, -1), selesai: geser(t, -1) } };
  if (periode === "mingguan") {
    const senin = seninDari(t);
    return { mulai: senin, selesai: geser(senin, 6), pembanding: { mulai: geser(senin, -7), selesai: geser(senin, -1) } };
  }
  const awal = `${t.slice(0, 7)}-01`;
  const akhirLalu = geser(awal, -1);
  return { mulai: awal, selesai: akhirBulan(awal), pembanding: { mulai: `${akhirLalu.slice(0, 7)}-01`, selesai: akhirLalu } };
}

// Jumlahkan baris per tanggal dalam rentang [dari, sampai].
function jumlahkan(perTanggal, dari, sampai) {
  const hasil = Object.fromEntries(KOLOM.map((k) => [k, 0]));
  for (const b of perTanggal) {
    if (b.tanggal < dari || b.tanggal > sampai) continue;
    for (const k of KOLOM) hasil[k] += Number(b[k]);
  }
  return hasil;
}

function rincianPerJam(perJam, tanggal, tanggalLalu) {
  const ambil = (t, jam) => {
    const b = perJam.find((x) => x.tanggal === t && x.jam === jam);
    return { transaksi: b ? b.transaksi : 0, pendapatan: b ? Number(b.pendapatan) : 0 };
  };
  const jamAda = perJam.map((b) => b.jam);
  if (!jamAda.length) return [];
  const dari = Math.min(...jamAda);
  return Array.from({ length: Math.max(...jamAda) - dari + 1 }, (_, i) => {
    const jam = dari + i;
    const ini = ambil(tanggal, jam);
    const lalu = ambil(tanggalLalu, jam);
    return { jam, ...ini, sebelumnya: lalu, persen: persen(ini.pendapatan, lalu.pendapatan) };
  });
}

function rincianPerTanggal(periode, perTanggal, mulai, sampai, pembanding) {
  const kelompok = KELOMPOK[periode].filter(([a]) => geser(mulai, a) <= sampai);
  return kelompok.map(([a, b], i) => {
    const baris = { mulai: geser(mulai, a), selesai: lebihAwal(geser(mulai, b), sampai) };
    const isi = jumlahkan(perTanggal, baris.mulai, baris.selesai);
    // Baris terakhir menampung sisa hari periode pembanding (mis. 29–31 Januari saat melihat Februari).
    const lm = geser(pembanding.mulai, a);
    const ls = i === kelompok.length - 1 ? pembanding.selesai : lebihAwal(geser(pembanding.mulai, b), pembanding.selesai);
    let sebelumnya = null;
    if (lm <= pembanding.selesai) {
      const lalu = jumlahkan(perTanggal, lm, ls);
      sebelumnya = { mulai: lm, selesai: ls, transaksi: lalu.transaksi, pendapatan: lalu.pendapatan };
    }
    return { ...baris, transaksi: isi.transaksi, pendapatan: isi.pendapatan, sebelumnya, persen: sebelumnya ? persen(isi.pendapatan, sebelumnya.pendapatan) : null };
  });
}

class LaporanController {
  // GET /laporan?periode=harian|mingguan|bulanan&mulai=YYYY-MM-DD
  // mulai boleh tanggal mana pun di dalam periode; server menormalkannya (minggu Senin–Minggu, bulan tanggal 1–akhir).
  static async lihat(req, res, next) {
    try {
      const periode = req.query.periode || "harian";
      if (!PERIODE.includes(periode)) throw { name: "BadRequest", message: "Periode harus harian, mingguan, atau bulanan" };
      const hariIni = tanggalWib(0, sekarang());
      const tanggal = req.query.mulai || hariIni;
      if (!tanggalValid(tanggal)) throw { name: "BadRequest", message: "Format tanggal harus YYYY-MM-DD" };

      const { mulai, selesai, pembanding } = rentang(periode, tanggal);
      if (mulai > hariIni) throw { name: "BadRequest", message: "Laporan hanya tersedia sampai hari ini" };
      const berjalan = selesai >= hariIni;
      const sampai = berjalan ? hariIni : selesai;
      // Minggu/bulan yang masih berjalan dibanding rentang yang sama di periode sebelumnya.
      // Harian dibanding kemarin sehari penuh, sama seperti dashboard.
      if (berjalan && periode !== "harian") {
        pembanding.selesai = lebihAwal(pembanding.selesai, geser(pembanding.mulai, selisihHari(mulai, sampai)));
      }

      const syarat = `${DIBAYAR} AND ${TANGGAL} BETWEEN :dari AND :sampai`;
      const [perTanggal, perJam, perMetode, perMenu] = await Promise.all([
        pilih(
          `SELECT to_char(${TANGGAL}, 'YYYY-MM-DD') AS tanggal, count(*)::int AS transaksi,
                  sum(t.total)::bigint AS pendapatan, sum(t.subtotal)::bigint AS subtotal,
                  sum(t.potongan_voucher)::bigint AS potongan_voucher, sum(t.pajak_pbjt)::bigint AS pajak_pbjt
           FROM transaksi t WHERE ${syarat} GROUP BY 1`,
          { dari: pembanding.mulai, sampai }
        ),
        periode === "harian"
          ? pilih(
              `SELECT to_char(${TANGGAL}, 'YYYY-MM-DD') AS tanggal, ${JAM} AS jam, count(*)::int AS transaksi, sum(t.total)::bigint AS pendapatan
               FROM transaksi t WHERE ${syarat} GROUP BY 1, 2`,
              { dari: pembanding.mulai, sampai }
            )
          : [],
        pilih(
          `SELECT coalesce(p.metode_pembayaran::text, 'lainnya') AS metode, count(*)::int AS transaksi, sum(t.total)::bigint AS pendapatan
           FROM transaksi t LEFT JOIN pembayaran p ON p.id_transaksi = t.id_transaksi
           WHERE ${syarat} GROUP BY 1`,
          { dari: mulai, sampai }
        ),
        pilih(
          `SELECT c.id AS id_menu, c.name AS nama, k.name AS kategori, sum(d.jumlah)::int AS jumlah, sum(d.subtotal)::bigint AS pendapatan
           FROM detail_transaksi d
           JOIN transaksi t ON t.id_transaksi = d.id_transaksi
           JOIN "Cuisines" c ON c.id = d.id_menu
           LEFT JOIN "Categories" k ON k.id = c."categoryId"
           WHERE ${syarat}
           GROUP BY c.id, k.name ORDER BY jumlah DESC, pendapatan DESC, c.name`,
          { dari: mulai, sampai }
        ),
      ]);

      const ini = jumlahkan(perTanggal, mulai, sampai);
      const lalu = jumlahkan(perTanggal, pembanding.mulai, pembanding.selesai);
      const metodeAda = Object.fromEntries(perMetode.map((m) => [m.metode, m]));
      // "lainnya" hanya muncul bila ada transaksi dibayar tanpa catatan pembayaran.
      const daftarMetode = metodeAda.lainnya ? [...METODE, "lainnya"] : METODE;

      res.status(200).json({
        periode,
        mulai,
        selesai,
        sampai,
        berjalan,
        pembanding,
        ringkasan: {
          pendapatan: banding(ini.pendapatan, lalu.pendapatan),
          transaksi: banding(ini.transaksi, lalu.transaksi),
          rata_rata: banding(rata(ini), rata(lalu)),
          subtotal: banding(ini.subtotal, lalu.subtotal),
          potongan_voucher: banding(ini.potongan_voucher, lalu.potongan_voucher),
          pajak_pbjt: banding(ini.pajak_pbjt, lalu.pajak_pbjt),
        },
        rincian: periode === "harian" ? rincianPerJam(perJam, mulai, pembanding.mulai) : rincianPerTanggal(periode, perTanggal, mulai, sampai, pembanding),
        metode_pembayaran: daftarMetode.map((metode) => {
          const pendapatan = Number(metodeAda[metode]?.pendapatan || 0);
          return { metode, transaksi: metodeAda[metode]?.transaksi || 0, pendapatan, porsi: porsi(pendapatan, ini.pendapatan) };
        }),
        menu: perMenu.map((m) => {
          const pendapatan = Number(m.pendapatan);
          return { id_menu: m.id_menu, nama: m.nama, kategori: m.kategori, jumlah: m.jumlah, pendapatan, porsi: porsi(pendapatan, ini.subtotal) };
        }),
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = LaporanController;
