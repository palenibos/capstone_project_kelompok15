import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox, Search, ShoppingCart, Ticket, TicketPercent, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import Badge from "../../components/internal/Badge";
import Button from "../../components/internal/Button";
import Modal from "../../components/internal/Modal";
import Tabs from "../../components/internal/Tabs";
import FotoMenu from "../../components/customer/FotoMenu";
import Stepper from "../../components/customer/Stepper";
import ModalBayar from "../../components/kasir/ModalBayar";
import StrukModal from "../../components/kasir/StrukModal";
import api, { pesanError } from "../../utils/axios";
import { formatRupiah, formatWaktu } from "../../utils/format";
import { LABEL_JENIS } from "../../utils/statusPesanan";

const tanggalBerlaku = (t) =>
  t ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`)) : "Tanpa batas";

const JENIS = [
  { value: "dine_in", label: "Makan di Tempat" },
  { value: "take_away", label: "Bawa Pulang" },
];

function hitung(items, nilaiVoucher = 0) {
  const subtotal = items.reduce((s, i) => s + i.price * i.jumlah, 0);
  const potongan = Math.min(nilaiVoucher, subtotal);
  const pajak = Math.round(0.1 * (subtotal - potongan));
  return { subtotal, potongan, pajak, total: subtotal - potongan + pajak };
}

export default function Pos() {
  const [tab, setTab] = useState("baru");
  const [menu, setMenu] = useState([]);
  const [kategori, setKategori] = useState("Semua");
  const [cari, setCari] = useState("");
  const [pesanan, setPesanan] = useState([]); // { id_menu, name, price, imgUrl, jumlah, catatan_item }
  const [jenis, setJenis] = useState("dine_in");
  const [noHp, setNoHp] = useState("");
  const [kodeVoucher, setKodeVoucher] = useState("");
  const [voucher, setVoucher] = useState(null); // hasil cek voucher
  const [cekVoucher, setCekVoucher] = useState(false);
  const [tiket, setTiket] = useState(null); // tiket event yang sedang dicek
  const [memakaiTiket, setMemakaiTiket] = useState(false);
  const [masuk, setMasuk] = useState([]);
  const [bayar, setBayar] = useState(null); // { mode: "baru" } | { mode: "masuk", pesanan }
  const [berhasil, setBerhasil] = useState(null); // transaksi terakhir
  const [struk, setStruk] = useState(null);

  const ambilMenu = useCallback(
    () =>
      api
        .get("/menu")
        .then(({ data }) => setMenu(data))
        .catch((e) => toast.error(pesanError(e, "Menu gagal dimuat"))),
    []
  );
  const ambilMasuk = useCallback(
    () =>
      api
        .get("/pos/pesanan-masuk")
        .then(({ data }) => setMasuk(data))
        .catch(() => {}),
    []
  );

  useEffect(() => {
    let aktif = true;
    Promise.all([api.get("/menu"), api.get("/pos/pesanan-masuk")])
      .then(([m, p]) => {
        if (!aktif) return;
        setMenu(m.data);
        setMasuk(p.data);
      })
      .catch((e) => aktif && toast.error(pesanError(e, "Data POS gagal dimuat")));
    const timer = setInterval(() => {
      api.get("/pos/pesanan-masuk").then(({ data }) => aktif && setMasuk(data)).catch(() => {});
    }, 15000);
    return () => {
      aktif = false;
      clearInterval(timer);
    };
  }, []);

  const daftarKategori = useMemo(() => ["Semua", ...new Set(menu.map((m) => m.Category?.name).filter(Boolean))], [menu]);
  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return menu.filter((m) => (kategori === "Semua" || m.Category?.name === kategori) && (!kata || m.name.toLowerCase().includes(kata)));
  }, [menu, kategori, cari]);

  const maksMenu = (id) => {
    const m = menu.find((x) => x.id === id);
    return Math.min(20, m?.sisa_porsi ?? 20);
  };
  const tambah = (m) => {
    if (!m.isAvailable) return;
    const ada = pesanan.find((i) => i.id_menu === m.id);
    const maks = maksMenu(m.id);
    if ((ada?.jumlah || 0) >= maks) return toast.error(maks < 20 ? `${m.name} hanya tersisa ${maks} porsi` : "Maksimal 20 porsi per menu");
    setPesanan((p) =>
      ada
        ? p.map((i) => (i.id_menu === m.id ? { ...i, jumlah: i.jumlah + 1 } : i))
        : [...p, { id_menu: m.id, name: m.name, price: m.price, imgUrl: m.imgUrl, jumlah: 1, catatan_item: "" }]
    );
  };
  const ubah = (id, perubahan) => setPesanan((p) => p.map((i) => (i.id_menu === id ? { ...i, ...perubahan } : i)).filter((i) => i.jumlah > 0));
  const { subtotal, potongan, pajak, total } = hitung(pesanan, voucher?.nilai_potongan || 0);

  const pakaiVoucher = async () => {
    if (!kodeVoucher.trim()) return;
    setCekVoucher(true);
    try {
      const { data } = await api.post("/pos/voucher/cek", { kode_voucher: kodeVoucher.trim(), no_hp: noHp.trim() });
      // Tiket event bukan potongan belanja: kasir cukup menandainya terpakai.
      if (data.jenis_reward === "event") return setTiket(data);
      setVoucher(data);
      setKodeVoucher(data.kode_voucher);
      toast.success(`Voucher ${data.nama_reward} milik ${data.pelanggan.nama}`);
    } catch (e) {
      setVoucher(null);
      toast.error(pesanError(e, "Voucher tidak valid"));
    } finally {
      setCekVoucher(false);
    }
  };
  const tandaiTiket = async () => {
    setMemakaiTiket(true);
    try {
      const { data } = await api.post("/pos/voucher/tiket", { kode_voucher: tiket.kode_voucher });
      toast.success(`${data.nama_reward} milik ${data.pelanggan.nama} ditandai terpakai`);
      setTiket(null);
      setKodeVoucher("");
    } catch (e) {
      toast.error(pesanError(e, "Tiket gagal ditandai"));
    } finally {
      setMemakaiTiket(false);
    }
  };
  const lepasVoucher = () => {
    setVoucher(null);
    setKodeVoucher("");
  };

  const kirimBaru = async (pembayaran) => {
    try {
      const { data } = await api.post("/pos/transaksi", {
        jenis_pesanan: jenis,
        no_hp: noHp.trim(),
        items: pesanan.map((i) => ({ id_menu: i.id_menu, jumlah: i.jumlah, catatan_item: i.catatan_item })),
        kode_voucher: voucher?.kode_voucher,
        pembayaran,
      });
      setPesanan([]);
      setNoHp("");
      lepasVoucher();
      setBayar(null);
      setBerhasil(data);
      ambilMenu();
      return null;
    } catch (e) {
      return pesanError(e, "Pembayaran gagal");
    }
  };

  const kirimMasuk = async (pembayaran) => {
    try {
      const { data } = await api.post(`/pos/transaksi/${bayar.pesanan.id_transaksi}/bayar`, pembayaran);
      setBayar(null);
      setBerhasil(data);
      ambilMasuk();
      ambilMenu();
      return null;
    } catch (e) {
      return pesanError(e, "Pembayaran gagal");
    }
  };

  const rincianMasuk = (p) => (
    <div className="rounded-xl border border-kmc-border p-3 text-sm">
      <p className="font-semibold">
        {p.no_transaksi} · {p.pelanggan?.nama} <span className="text-xs font-normal text-kmc-muted2">({LABEL_JENIS[p.jenis_pesanan]})</span>
      </p>
      <ul className="mt-1 text-kmc-muted">
        {p.items.map((i, k) => (
          <li key={k}>
            {i.jumlah}× {i.nama}
            {i.catatan_item && <span className="text-xs text-kmc-muted2"> · {i.catatan_item}</span>}
          </li>
        ))}
      </ul>
      {p.voucher && (
        <p className="mt-1 text-xs text-kmc-success">
          Voucher {p.voucher.kode_voucher}: −{formatRupiah(p.potongan_voucher)}
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "baru", label: "Pesanan Baru" },
          { value: "masuk", label: "Pesanan Masuk", count: masuk.length },
        ]}
      />

      {tab === "masuk" ? (
        masuk.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-kmc-border py-14 text-center">
            <Inbox size={30} className="text-kmc-acc" />
            <p className="font-semibold">Tidak ada pesanan website yang menunggu pembayaran</p>
            <p className="text-sm text-kmc-muted2">Daftar diperbarui otomatis setiap 15 detik.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {masuk.map((p) => (
              <article key={p.id_transaksi} className="flex flex-col rounded-2xl border border-kmc-border bg-kmc-surface/80 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold text-kmc-acc">{p.no_transaksi}</p>
                    <p className="text-xs text-kmc-muted2">{formatWaktu(p.tanggal_waktu)}</p>
                  </div>
                  <Badge variant="warning">{LABEL_JENIS[p.jenis_pesanan]}</Badge>
                </div>
                <p className="mt-2 text-sm font-semibold">{p.pelanggan?.nama}</p>
                <ul className="mt-1 flex-1 text-sm text-kmc-muted">
                  {p.items.map((i, k) => (
                    <li key={k}>
                      {i.jumlah}× {i.nama}
                      {i.catatan_item && <span className="text-xs text-kmc-muted2"> · {i.catatan_item}</span>}
                    </li>
                  ))}
                </ul>
                {p.catatan && <p className="mt-2 text-xs text-kmc-muted2">Catatan: {p.catatan}</p>}
                <div className="mt-3 flex items-center justify-between border-t border-kmc-border pt-3">
                  <span className="font-bold">{formatRupiah(p.total)}</span>
                  <Button className="px-3 py-2" onClick={() => setBayar({ mode: "masuk", pesanan: p })}>
                    Proses Pembayaran
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="space-y-3">
            <label className="relative block">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-kmc-muted2" />
              <input
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Cari menu"
                aria-label="Cari menu"
                className="w-full rounded-xl border border-kmc-border bg-kmc-bg2/60 py-2.5 pr-3 pl-9 text-sm text-white outline-none focus:border-kmc-acc"
              />
            </label>
            <Tabs value={kategori} onChange={setKategori} items={daftarKategori.map((k) => ({ value: k, label: k }))} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {tampil.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => tambah(m)}
                  disabled={!m.isAvailable}
                  aria-label={`Tambah ${m.name}`}
                  className="overflow-hidden rounded-2xl border border-kmc-border bg-kmc-surface/80 text-left transition hover:border-kmc-acc disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <div className="relative">
                    <FotoMenu src={m.imgUrl} alt={m.name} className="aspect-[4/3] w-full" />
                    {!m.isAvailable && <span className="absolute top-2 left-2 rounded-full bg-kmc-danger px-2 py-0.5 text-[10px] font-bold">Habis</span>}
                    {m.isAvailable && m.sisa_porsi !== null && m.sisa_porsi <= 5 && (
                      <span className="absolute top-2 left-2 rounded-full bg-kmc-acc px-2 py-0.5 text-[10px] font-bold text-kmc-on">Sisa {m.sisa_porsi}</span>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-semibold">{m.name}</p>
                    <p className="text-sm text-kmc-acc">{formatRupiah(m.price)}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <aside className="flex flex-col rounded-2xl border border-kmc-border bg-kmc-surface/80 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-8rem)]">
            <h2 className="flex items-center gap-2 font-semibold">
              <ShoppingCart size={18} className="text-kmc-acc" /> Pesanan Aktif
            </h2>
            <div className="mt-3 flex-1 space-y-2 overflow-y-auto">
              {pesanan.length === 0 ? (
                <p className="py-10 text-center text-sm text-kmc-muted2">Klik menu di kiri untuk menambahkan.</p>
              ) : (
                pesanan.map((i) => (
                  <div key={i.id_menu} className="rounded-xl bg-white/5 p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{i.name}</p>
                        <p className="text-xs text-kmc-muted2">{formatRupiah(i.price)}</p>
                      </div>
                      <button type="button" onClick={() => ubah(i.id_menu, { jumlah: 0 })} aria-label={`Hapus ${i.name}`} className="p-1 text-kmc-muted2 hover:text-kmc-danger cursor-pointer">
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        value={i.catatan_item}
                        onChange={(e) => ubah(i.id_menu, { catatan_item: e.target.value })}
                        placeholder="Catatan (dingin, less sugar)"
                        aria-label={`Catatan ${i.name}`}
                        className="min-w-0 flex-1 rounded-lg border border-kmc-border bg-kmc-bg2/60 px-2.5 py-1.5 text-xs text-white outline-none focus:border-kmc-acc"
                      />
                      <Stepper nilai={i.jumlah} min={0} max={maksMenu(i.id_menu)} onUbah={(n) => ubah(i.id_menu, { jumlah: Math.min(n, maksMenu(i.id_menu)) })} label={i.name} />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-3 space-y-3 border-t border-kmc-border pt-3">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Jenis pesanan">
                {JENIS.map((j) => (
                  <button
                    key={j.value}
                    type="button"
                    role="radio"
                    aria-checked={jenis === j.value}
                    onClick={() => setJenis(j.value)}
                    className={`rounded-xl border py-2 text-xs font-semibold cursor-pointer ${jenis === j.value ? "border-kmc-acc bg-kmc-acc text-kmc-on" : "border-kmc-border text-kmc-muted"}`}
                  >
                    {j.label}
                  </button>
                ))}
              </div>
              <input
                value={noHp}
                onChange={(e) => setNoHp(e.target.value)}
                inputMode="numeric"
                placeholder="No HP customer (opsional, untuk poin)"
                aria-label="Nomor HP customer"
                className="w-full rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3 py-2 text-sm text-white outline-none focus:border-kmc-acc"
              />
              {voucher ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-kmc-success/40 bg-kmc-success/10 px-3 py-2 text-xs">
                  <span>
                    <TicketPercent size={14} className="mr-1 inline text-kmc-success" />
                    <span className="font-bold">{voucher.kode_voucher}</span> · {voucher.nama_reward} · {voucher.pelanggan.nama}
                  </span>
                  <button type="button" onClick={lepasVoucher} aria-label="Lepas voucher" className="text-kmc-muted hover:text-white cursor-pointer">
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    value={kodeVoucher}
                    onChange={(e) => setKodeVoucher(e.target.value.toUpperCase())}
                    onKeyDown={(e) => e.key === "Enter" && pakaiVoucher()}
                    placeholder="Kode voucher / tiket (KMC-XXXX)"
                    aria-label="Kode voucher"
                    className="min-w-0 flex-1 rounded-xl border border-kmc-border bg-kmc-bg2/60 px-3 py-2 text-sm text-white outline-none focus:border-kmc-acc"
                  />
                  <Button variant="outline" className="px-3 py-2" onClick={pakaiVoucher} disabled={cekVoucher || !kodeVoucher.trim()}>
                    Pakai
                  </Button>
                </div>
              )}
              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-kmc-muted">
                  <span>Subtotal</span>
                  <span>{formatRupiah(subtotal)}</span>
                </div>
                {potongan > 0 && (
                  <div className="flex justify-between text-kmc-success">
                    <span>Potongan voucher</span>
                    <span>−{formatRupiah(potongan)}</span>
                  </div>
                )}
                <div className="flex justify-between text-kmc-muted">
                  <span>PBJT 10%</span>
                  <span>{formatRupiah(pajak)}</span>
                </div>
                <div className="flex justify-between text-base font-bold">
                  <span>Total</span>
                  <span className="text-kmc-acc">{formatRupiah(total)}</span>
                </div>
              </div>
              <Button className="w-full py-3" disabled={pesanan.length === 0} onClick={() => setBayar({ mode: "baru" })}>
                Proses Pembayaran
              </Button>
            </div>
          </aside>
        </div>
      )}

      {bayar?.mode === "baru" && <ModalBayar total={total} onBatal={() => setBayar(null)} onKonfirmasi={kirimBaru} />}
      {bayar?.mode === "masuk" && (
        <ModalBayar
          total={bayar.pesanan.total}
          judul={`Bayar ${bayar.pesanan.no_transaksi}`}
          rincian={rincianMasuk(bayar.pesanan)}
          onBatal={() => setBayar(null)}
          onKonfirmasi={kirimMasuk}
        />
      )}

      <Modal
        open={!!berhasil}
        title="Pembayaran berhasil"
        subtitle={berhasil ? `${berhasil.no_transaksi} · status Diproses` : ""}
        onClose={() => setBerhasil(null)}
        width="max-w-sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setBerhasil(null)}>
              Pesanan Baru
            </Button>
            <Button
              onClick={() => {
                setStruk(berhasil.id_transaksi);
                setBerhasil(null);
              }}
            >
              Cetak Struk
            </Button>
          </>
        }
      >
        {berhasil && (
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-kmc-muted">Total</span>
              <span className="font-bold">{formatRupiah(berhasil.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-kmc-muted">Dibayar</span>
              <span>{formatRupiah(berhasil.pembayaran.nominal_bayar)}</span>
            </div>
            <div className="flex justify-between text-base">
              <span className="text-kmc-muted">Kembalian</span>
              <span className="font-bold text-kmc-success">{formatRupiah(berhasil.pembayaran.kembalian)}</span>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!tiket}
        title="Tiket event"
        subtitle="Tandai terpakai saat customer masuk ke acara. Tiket hanya bisa dipakai sekali."
        onClose={() => !memakaiTiket && setTiket(null)}
        width="max-w-sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setTiket(null)} disabled={memakaiTiket}>
              Batal
            </Button>
            <Button onClick={tandaiTiket} disabled={memakaiTiket}>
              {memakaiTiket ? "Menandai…" : "Tandai sudah dipakai"}
            </Button>
          </>
        }
      >
        {tiket && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-3 rounded-2xl border border-kmc-acc/40 bg-kmc-acc/10 p-3">
              <Ticket size={22} className="shrink-0 text-kmc-acc" />
              <div className="min-w-0">
                <p className="font-semibold">{tiket.nama_reward}</p>
                <p className="font-mono text-xs text-kmc-acc">{tiket.kode_voucher}</p>
              </div>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-kmc-muted">Milik</span>
              <span className="text-right">{tiket.pelanggan.nama}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-kmc-muted">Berlaku s.d.</span>
              <span>{tanggalBerlaku(tiket.berlaku_hingga)}</span>
            </div>
          </div>
        )}
      </Modal>

      {struk && <StrukModal idTransaksi={struk} onTutup={() => setStruk(null)} />}
    </div>
  );
}
