import { useCallback, useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { CalendarDays, ChartColumn, ChevronLeft, ChevronRight, CreditCard, Download, Landmark, Printer, Receipt, ReceiptText, Ticket, UtensilsCrossed, Wallet } from "lucide-react";
import Button from "../../components/internal/Button";
import Card from "../../components/internal/Card";
import EmptyState from "../../components/internal/EmptyState";
import StatCard from "../../components/internal/StatCard";
import Tabs from "../../components/internal/Tabs";
import BarChart from "../../components/charts/BarChart";
import api, { pesanError } from "../../utils/axios";
import { unduhCsv } from "../../utils/csv";
import { formatAngka, formatJutaan, formatRupiah, formatWaktu } from "../../utils/format";

const PERIODE = [
  { value: "harian", label: "Harian" },
  { value: "mingguan", label: "Mingguan" },
  { value: "bulanan", label: "Bulanan" },
];
const NAMA = { harian: "Harian", mingguan: "Mingguan", bulanan: "Bulanan" };
const SEBELUMNYA = { harian: "kemarin", mingguan: "minggu lalu", bulanan: "bulan lalu" };
const INI = { harian: "Hari ini", mingguan: "Minggu ini", bulanan: "Bulan ini" };
const SATUAN = { harian: "hari", mingguan: "minggu", bulanan: "bulan" };
const KOLOM_WAKTU = { harian: "Jam", mingguan: "Hari", bulanan: "Minggu" };
const METODE = { tunai: "Tunai", qris: "QRIS", debit: "Debit", lainnya: "Tanpa data pembayaran" };

const kapital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hariIniWib = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const tgl = (t) => new Date(`${t}T00:00:00Z`);
const fmt = (t, opsi) => new Intl.DateTimeFormat("id-ID", { ...opsi, timeZone: "UTC" }).format(tgl(t));
const geserHari = (t, n) => {
  const d = tgl(t);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const geserBulan = (t, n) => {
  const d = tgl(t);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 10);
};
const senin = (t) => {
  const h = tgl(t).getUTCDay();
  return geserHari(t, h === 0 ? -6 : 1 - h);
};
// Awal periode yang memuat tanggal t (sama dengan normalisasi di server).
const awalPeriode = (p, t) => (p === "harian" ? t : p === "mingguan" ? senin(t) : `${t.slice(0, 7)}-01`);
const geserPeriode = (p, t, n) => (p === "harian" ? geserHari(t, n) : p === "mingguan" ? geserHari(senin(t), 7 * n) : geserBulan(t, n));

// "12–18 Mei 2025", "28 Apr–4 Mei 2025", "29 Des 2025–4 Jan 2026"; tanpa tahun: "1–7 Mei".
function rentangTanggal(a, b, tahun = true) {
  const th = tahun ? { year: "numeric" } : {};
  if (a === b) return fmt(a, { day: "numeric", month: "short", ...th });
  const kiri = a.slice(0, 7) === b.slice(0, 7) ? { day: "numeric" } : { day: "numeric", month: "short", ...(a.slice(0, 4) === b.slice(0, 4) ? {} : th) };
  return `${fmt(a, kiri)}–${fmt(b, { day: "numeric", month: "short", ...th })}`;
}

function judulPeriode(p, awal) {
  if (p === "harian") return fmt(awal, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (p === "mingguan") return rentangTanggal(awal, geserHari(awal, 6));
  return fmt(awal, { month: "long", year: "numeric" });
}

const jam = (j) => `${String(j).padStart(2, "0")}.00`;
function labelBaris(p, r) {
  if (p === "harian") return `${jam(r.jam)}–${jam(r.jam + 1)}`;
  if (p === "mingguan") return fmt(r.mulai, { weekday: "long", day: "numeric", month: "short" });
  return rentangTanggal(r.mulai, r.selesai, false);
}
function labelSebelumnya(p, r) {
  if (p === "harian" || !r.sebelumnya) return "";
  if (p === "mingguan") return fmt(r.sebelumnya.mulai, { weekday: "short", day: "numeric", month: "short" });
  return rentangTanggal(r.sebelumnya.mulai, r.sebelumnya.selesai, false);
}
function labelGrafik(p, r) {
  if (p === "harian") return String(r.jam).padStart(2, "0");
  if (p === "mingguan") return fmt(r.mulai, { weekday: "short" });
  return r.mulai === r.selesai ? fmt(r.mulai, { day: "numeric" }) : `${fmt(r.mulai, { day: "numeric" })}–${fmt(r.selesai, { day: "numeric" })}`;
}
const akhirPekan = (t) => [0, 6].includes(tgl(t).getUTCDay());
const namaFile = (d) => `laporan-${d.periode}-${d.periode === "bulanan" ? d.mulai.slice(0, 7) : d.mulai}`;
const teksPersen = (x) => (x === null || x === undefined ? "—" : `${x > 0 ? "+" : ""}${x.toLocaleString("id-ID")}%`);

function Perubahan({ persen }) {
  const warna = persen > 0 ? "text-kmc-success" : persen < 0 ? "text-kmc-danger" : "text-kmc-muted2";
  return <span className={`font-semibold ${warna}`}>{teksPersen(persen)}</span>;
}

const BARIS_RINGKASAN = [
  ["pendapatan", "Total pendapatan", formatRupiah],
  ["transaksi", "Jumlah transaksi", formatAngka],
  ["rata_rata", "Rata-rata per transaksi", formatRupiah],
  ["subtotal", "Penjualan menu (sebelum voucher & PBJT)", formatRupiah],
  ["potongan_voucher", "Total potongan voucher", formatRupiah],
  ["pajak_pbjt", "Total PBJT", formatRupiah],
];

// Excel berbahasa Indonesia memakai koma sebagai pemisah desimal.
const desimalCsv = (x) => (x === null || x === undefined ? "" : String(x).replace(".", ","));

function barisCsv(d) {
  const lalu = SEBELUMNYA[d.periode];
  const r = d.ringkasan;
  return [
    ["Laporan Hasil Transaksi Kosan Mantan Coffee"],
    ["Periode", NAMA[d.periode], judulPeriode(d.periode, d.mulai)],
    ["Tanggal", d.mulai, d.sampai],
    ["Pembanding", d.pembanding.mulai, d.pembanding.selesai],
    ["Catatan", "Hanya transaksi yang sudah dibayar. Nilai dalam rupiah."],
    [],
    ["Ringkasan", "Nilai", kapital(lalu), "Perubahan (%)"],
    ...BARIS_RINGKASAN.map(([k, label]) => [label, r[k].nilai, r[k].sebelumnya, desimalCsv(r[k].persen)]),
    [],
    [`Rincian per ${KOLOM_WAKTU[d.periode].toLowerCase()}`, "Transaksi", "Pendapatan", `Transaksi ${lalu}`, `Pendapatan ${lalu}`, "Perubahan (%)"],
    ...d.rincian.map((x) => [labelBaris(d.periode, x), x.transaksi, x.pendapatan, x.sebelumnya?.transaksi ?? "", x.sebelumnya?.pendapatan ?? "", desimalCsv(x.persen)]),
    [],
    ["Metode pembayaran", "Transaksi", "Pendapatan", "Porsi (%)"],
    ...d.metode_pembayaran.map((m) => [METODE[m.metode], m.transaksi, m.pendapatan, desimalCsv(m.porsi)]),
    [],
    ["Menu", "Kategori", "Terjual", "Pendapatan", "Porsi (%)"],
    ...d.menu.map((m) => [m.nama, m.kategori, m.jumlah, m.pendapatan, desimalCsv(m.porsi)]),
  ];
}

// Tampilan khusus cetak (A4, hitam di atas putih). Hanya dipasang saat mencetak.
function CetakLaporan({ d, dicetak }) {
  const p = d.periode;
  const lalu = kapital(SEBELUMNYA[p]);
  return createPortal(
    <div className="area-laporan">
      <header>
        <p className="toko">Kosan Mantan Coffee</p>
        <h1>Laporan Hasil Transaksi {NAMA[p]}</h1>
        <p>
          <b>{judulPeriode(p, d.mulai)}</b>
          {d.berjalan && p !== "harian" && ` (sampai ${fmt(d.sampai, { day: "numeric", month: "long" })})`} · dibanding {SEBELUMNYA[p]}{" "}
          {rentangTanggal(d.pembanding.mulai, d.pembanding.selesai)}
        </p>
        <p className="kecil">Hanya transaksi yang sudah dibayar. Dicetak {formatWaktu(dicetak)}.</p>
      </header>

      <section>
        <h2>Ringkasan</h2>
        <table>
          <thead>
            <tr>
              <th>Keterangan</th>
              <th className="angka">{INI[p]}</th>
              <th className="angka">{lalu}</th>
              <th className="angka">Perubahan</th>
            </tr>
          </thead>
          <tbody>
            {BARIS_RINGKASAN.map(([k, label, f]) => (
              <tr key={k}>
                <td>{label}</td>
                <td className="angka">{f(d.ringkasan[k].nilai)}</td>
                <td className="angka">{f(d.ringkasan[k].sebelumnya)}</td>
                <td className="angka">{teksPersen(d.ringkasan[k].persen)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>Rincian per {KOLOM_WAKTU[p].toLowerCase()}</h2>
        {d.rincian.length === 0 ? (
          <p className="kecil">Tidak ada transaksi.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>{KOLOM_WAKTU[p]}</th>
                <th className="angka">Transaksi</th>
                <th className="angka">Pendapatan</th>
                <th className="angka">{lalu}</th>
                <th className="angka">Perubahan</th>
              </tr>
            </thead>
            <tbody>
              {d.rincian.map((x) => (
                <tr key={x.jam ?? x.mulai}>
                  <td>{labelBaris(p, x)}</td>
                  <td className="angka">{formatAngka(x.transaksi)}</td>
                  <td className="angka">{formatRupiah(x.pendapatan)}</td>
                  <td className="angka">
                    {x.sebelumnya ? formatRupiah(x.sebelumnya.pendapatan) : "—"}
                    {labelSebelumnya(p, x) && <span className="kecil"> ({labelSebelumnya(p, x)})</span>}
                  </td>
                  <td className="angka">{teksPersen(x.persen)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="angka">{formatAngka(d.ringkasan.transaksi.nilai)}</td>
                <td className="angka">{formatRupiah(d.ringkasan.pendapatan.nilai)}</td>
                <td className="angka">{formatRupiah(d.ringkasan.pendapatan.sebelumnya)}</td>
                <td className="angka">{teksPersen(d.ringkasan.pendapatan.persen)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      <section>
        <h2>Metode pembayaran</h2>
        <table>
          <thead>
            <tr>
              <th>Metode</th>
              <th className="angka">Transaksi</th>
              <th className="angka">Pendapatan</th>
              <th className="angka">Porsi</th>
            </tr>
          </thead>
          <tbody>
            {d.metode_pembayaran.map((m) => (
              <tr key={m.metode}>
                <td>{METODE[m.metode]}</td>
                <td className="angka">{formatAngka(m.transaksi)}</td>
                <td className="angka">{formatRupiah(m.pendapatan)}</td>
                <td className="angka">{m.porsi.toLocaleString("id-ID")}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>Penjualan per menu</h2>
        {d.menu.length === 0 ? (
          <p className="kecil">Tidak ada menu terjual.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>No</th>
                <th>Menu</th>
                <th>Kategori</th>
                <th className="angka">Terjual</th>
                <th className="angka">Pendapatan</th>
                <th className="angka">Porsi</th>
              </tr>
            </thead>
            <tbody>
              {d.menu.map((m, i) => (
                <tr key={m.id_menu}>
                  <td>{i + 1}</td>
                  <td>{m.nama}</td>
                  <td>{m.kategori}</td>
                  <td className="angka">{formatAngka(m.jumlah)}</td>
                  <td className="angka">{formatRupiah(m.pendapatan)}</td>
                  <td className="angka">{m.porsi.toLocaleString("id-ID")}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="kecil">Pendapatan menu dihitung dari harga menu, sebelum potongan voucher dan PBJT.</p>
      </section>
    </div>,
    document.body
  );
}

// Laporan hasil transaksi: hanya data nyata (transaksi yang sudah dibayar), tanpa prediksi.
export default function LaporanTransaksi() {
  const [periode, setPeriode] = useState("harian");
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [hasil, setHasil] = useState(null); // { kunci, d } atau { kunci, e }
  const [dicetak, setDicetak] = useState(null);
  const kunci = `${periode}|${tanggal}`;

  const ambil = useCallback(
    () =>
      api
        .get("/laporan", { params: { periode, mulai: tanggal } })
        .then(({ data: d }) => ({ kunci: `${periode}|${tanggal}`, d }))
        .catch((e) => ({ kunci: `${periode}|${tanggal}`, e: pesanError(e, "Laporan gagal dimuat") })),
    [periode, tanggal]
  );

  useEffect(() => {
    let aktif = true;
    ambil().then((h) => aktif && setHasil(h));
    return () => {
      aktif = false;
    };
  }, [ambil]);

  const hariIni = hariIniWib();
  const awal = awalPeriode(periode, tanggal);
  const bisaMaju = geserPeriode(periode, awal, 1) <= hariIni;
  const diPeriodeIni = awal === awalPeriode(periode, hariIni);
  const pindah = (t) => setTanggal(t > hariIni ? hariIni : t);

  const memuat = hasil?.kunci !== kunci;
  const d = hasil?.d;

  const csv = () => unduhCsv(`${namaFile(d)}.csv`, barisCsv(d));
  const cetak = () => {
    flushSync(() => setDicetak(new Date()));
    const judulAsli = document.title;
    document.title = namaFile(d); // nama file bawaan saat disimpan sebagai PDF
    document.body.classList.add("cetak-laporan");
    const selesai = () => {
      document.body.classList.remove("cetak-laporan");
      document.title = judulAsli;
      setDicetak(null);
      window.removeEventListener("afterprint", selesai);
    };
    window.addEventListener("afterprint", selesai);
    window.print();
  };

  const lalu = d ? SEBELUMNYA[d.periode] : "";
  const catatan = (x, f) => `${kapital(lalu)}: ${f(x.sebelumnya)}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs items={PERIODE} value={periode} onChange={setPeriode} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={Download} onClick={csv} disabled={!d || memuat}>
            Unduh Excel (CSV)
          </Button>
          <Button icon={Printer} onClick={cetak} disabled={!d || memuat}>
            Unduh PDF
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-kmc-border bg-kmc-surface/60 p-3">
        <Button variant="outline" icon={ChevronLeft} className="px-2.5 py-2" aria-label={`${kapital(SATUAN[periode])} sebelumnya`} onClick={() => pindah(geserPeriode(periode, awal, -1))} />
        <p className="min-w-44 flex-1 text-center font-semibold text-white sm:flex-none" aria-live="polite">
          {judulPeriode(periode, awal)}
        </p>
        <Button variant="outline" icon={ChevronRight} className="px-2.5 py-2" aria-label={`${kapital(SATUAN[periode])} berikutnya`} disabled={!bisaMaju} onClick={() => pindah(geserPeriode(periode, awal, 1))} />
        {!diPeriodeIni && (
          <Button variant="ghost" className="px-3 py-2" onClick={() => setTanggal(hariIni)}>
            {INI[periode]}
          </Button>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm text-kmc-muted" title={periode === "harian" ? "Pilih tanggal" : `Pilih tanggal mana pun di ${SATUAN[periode]} yang ingin dilihat`}>
          <CalendarDays size={16} className="text-kmc-acc" />
          <span className="sr-only">Pilih tanggal</span>
          <input
            type="date"
            value={tanggal}
            max={hariIni}
            onChange={(e) => e.target.value && pindah(e.target.value)}
            className="rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3 py-2 text-sm text-white [color-scheme:dark] outline-none focus:border-kmc-acc"
          />
        </label>
      </div>

      {!d && memuat ? (
        <p className="py-16 text-center text-sm text-kmc-muted2">Memuat laporan…</p>
      ) : hasil?.e && !memuat ? (
        <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center">
          <p className="font-semibold text-kmc-danger">{hasil.e}</p>
          <Button variant="outline" onClick={() => ambil().then(setHasil)}>
            Coba lagi
          </Button>
        </div>
      ) : (
        d && (
          <div className={`space-y-5 transition-opacity ${memuat ? "opacity-50" : ""}`} aria-busy={memuat}>
            <p className="text-sm text-kmc-muted2">
              Hanya transaksi yang sudah dibayar. Dibanding {lalu} ({rentangTanggal(d.pembanding.mulai, d.pembanding.selesai)})
              {d.berjalan &&
                (d.periode === "harian"
                  ? ". Hari ini masih berjalan; pembandingnya kemarin sehari penuh."
                  : `. ${INI[d.periode]} masih berjalan, jadi data sampai ${fmt(d.sampai, { day: "numeric", month: "long" })} dibanding rentang yang sama ${lalu}.`)}
              {!d.berjalan && "."}
            </p>

            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard icon={Wallet} label="Total Pendapatan" nilai={formatRupiah(d.ringkasan.pendapatan.nilai)} persen={d.ringkasan.pendapatan.persen} pembanding={lalu} catatan={catatan(d.ringkasan.pendapatan, formatRupiah)} />
              <StatCard icon={Receipt} label="Jumlah Transaksi" nilai={formatAngka(d.ringkasan.transaksi.nilai)} persen={d.ringkasan.transaksi.persen} pembanding={lalu} catatan={catatan(d.ringkasan.transaksi, formatAngka)} />
              <StatCard icon={ChartColumn} label="Rata-rata per Transaksi" nilai={formatRupiah(d.ringkasan.rata_rata.nilai)} persen={d.ringkasan.rata_rata.persen} pembanding={lalu} catatan={catatan(d.ringkasan.rata_rata, formatRupiah)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <StatCard icon={Ticket} label="Potongan Voucher" nilai={formatRupiah(d.ringkasan.potongan_voucher.nilai)} persen={d.ringkasan.potongan_voucher.persen} pembanding={lalu} catatan={catatan(d.ringkasan.potongan_voucher, formatRupiah)} />
              <StatCard icon={Landmark} label="Total PBJT" nilai={formatRupiah(d.ringkasan.pajak_pbjt.nilai)} persen={d.ringkasan.pajak_pbjt.persen} pembanding={lalu} catatan={catatan(d.ringkasan.pajak_pbjt, formatRupiah)} />
            </div>
            <p className="text-xs text-kmc-muted2">
              Penjualan menu {formatRupiah(d.ringkasan.subtotal.nilai)} − potongan voucher {formatRupiah(d.ringkasan.potongan_voucher.nilai)} + PBJT{" "}
              {formatRupiah(d.ringkasan.pajak_pbjt.nilai)} = pendapatan {formatRupiah(d.ringkasan.pendapatan.nilai)}
            </p>

            {d.ringkasan.transaksi.nilai === 0 && d.ringkasan.transaksi.sebelumnya === 0 ? (
              <EmptyState icon={ReceiptText} title="Belum ada transaksi">
                Tidak ada transaksi yang dibayar pada periode ini maupun periode pembandingnya.
              </EmptyState>
            ) : (
              <>
                <Card icon={ChartColumn} title={`Rincian per ${KOLOM_WAKTU[d.periode].toLowerCase()}`} subtitle={`Pendapatan dibanding ${lalu}${d.periode === "harian" ? " pada jam yang sama" : ""}`}>
                  {d.rincian.length > 0 && (
                    <BarChart
                      judul={`Grafik pendapatan per ${KOLOM_WAKTU[d.periode].toLowerCase()}`}
                      format={formatJutaan}
                      data={d.rincian.map((x) => ({
                        label: labelGrafik(d.periode, x),
                        nilai: x.pendapatan,
                        sorot: d.periode === "mingguan" && akhirPekan(x.mulai),
                        detail: (
                          <>
                            <p className="font-semibold text-white">{labelBaris(d.periode, x)}</p>
                            <p className="text-kmc-muted">
                              {formatRupiah(x.pendapatan)} · {formatAngka(x.transaksi)} transaksi
                            </p>
                            <p className="text-kmc-muted2">
                              {kapital(lalu)}: {x.sebelumnya ? formatRupiah(x.sebelumnya.pendapatan) : "—"}
                            </p>
                          </>
                        ),
                      }))}
                    />
                  )}
                  <div className="mt-4 overflow-x-auto rounded-xl border border-kmc-border">
                    <table className="w-full min-w-[620px] text-sm">
                      <thead className="bg-kmc-surface2/70 text-xs text-kmc-muted2">
                        <tr>
                          <th className="px-4 py-3 text-left font-semibold uppercase">{KOLOM_WAKTU[d.periode]}</th>
                          <th className="px-4 py-3 text-right font-semibold uppercase">Transaksi</th>
                          <th className="px-4 py-3 text-right font-semibold uppercase">Pendapatan</th>
                          <th className="px-4 py-3 text-right font-semibold uppercase">{lalu}</th>
                          <th className="px-4 py-3 text-right font-semibold uppercase">Perubahan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-kmc-border">
                        {d.rincian.map((x) => (
                          <tr key={x.jam ?? x.mulai}>
                            <td className="px-4 py-2.5 font-medium text-white">{labelBaris(d.periode, x)}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{formatAngka(x.transaksi)}</td>
                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-white">{formatRupiah(x.pendapatan)}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-kmc-muted">
                              {x.sebelumnya ? formatRupiah(x.sebelumnya.pendapatan) : "—"}
                              {labelSebelumnya(d.periode, x) && <span className="block text-xs text-kmc-muted2">{labelSebelumnya(d.periode, x)}</span>}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">
                              <Perubahan persen={x.persen} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-kmc-border bg-kmc-surface2/40 font-semibold">
                        <tr>
                          <td className="px-4 py-3 text-white">Total</td>
                          <td className="px-4 py-3 text-right tabular-nums">{formatAngka(d.ringkasan.transaksi.nilai)}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-white">{formatRupiah(d.ringkasan.pendapatan.nilai)}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-kmc-muted">{formatRupiah(d.ringkasan.pendapatan.sebelumnya)}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <Perubahan persen={d.ringkasan.pendapatan.persen} />
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </Card>

                <div className="grid gap-5 xl:grid-cols-3">
                  <Card icon={CreditCard} title="Metode Pembayaran" subtitle="Porsi dari total pendapatan" className="min-w-0">
                    <ul className="space-y-4">
                      {d.metode_pembayaran.map((m) => (
                        <li key={m.metode}>
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="font-semibold text-white">{METODE[m.metode]}</span>
                            <span className="font-semibold tabular-nums text-white">{formatRupiah(m.pendapatan)}</span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-kmc-acc" style={{ width: `${m.porsi}%` }} />
                          </div>
                          <p className="mt-1 text-xs text-kmc-muted2">
                            {formatAngka(m.transaksi)} transaksi · {m.porsi.toLocaleString("id-ID")}%
                          </p>
                        </li>
                      ))}
                    </ul>
                  </Card>

                  <Card icon={UtensilsCrossed} title="Penjualan per Menu" subtitle="Pendapatan dari harga menu, sebelum potongan voucher dan PBJT" className="min-w-0 xl:col-span-2">
                    {d.menu.length === 0 ? (
                      <p className="py-8 text-center text-sm text-kmc-muted2">Tidak ada menu terjual pada periode ini.</p>
                    ) : (
                      <div className="max-h-[480px] overflow-auto rounded-xl border border-kmc-border">
                        <table className="w-full min-w-[520px] text-sm">
                          <thead className="sticky top-0 bg-kmc-surface2 text-xs text-kmc-muted2">
                            <tr>
                              <th className="px-4 py-3 text-left font-semibold uppercase">#</th>
                              <th className="px-4 py-3 text-left font-semibold uppercase">Menu</th>
                              <th className="px-4 py-3 text-right font-semibold uppercase">Terjual</th>
                              <th className="px-4 py-3 text-right font-semibold uppercase">Pendapatan</th>
                              <th className="px-4 py-3 text-right font-semibold uppercase">Porsi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-kmc-border">
                            {d.menu.map((m, i) => (
                              <tr key={m.id_menu}>
                                <td className="px-4 py-2.5 text-kmc-muted2 tabular-nums">{i + 1}</td>
                                <td className="px-4 py-2.5">
                                  <p className="font-medium text-white">{m.nama}</p>
                                  <p className="text-xs text-kmc-muted2">{m.kategori}</p>
                                </td>
                                <td className="px-4 py-2.5 text-right tabular-nums">{formatAngka(m.jumlah)}</td>
                                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-white">{formatRupiah(m.pendapatan)}</td>
                                <td className="px-4 py-2.5 text-right tabular-nums text-kmc-muted">{m.porsi.toLocaleString("id-ID")}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Card>
                </div>
              </>
            )}
          </div>
        )
      )}

      {d && dicetak && <CetakLaporan d={d} dicetak={dicetak} />}
    </div>
  );
}
