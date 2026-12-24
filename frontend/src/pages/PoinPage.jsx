import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, Gift, Info } from "lucide-react";
import { ambilUser } from "../utils/auth";
import api, { pesanError } from "../utils/axios";
import { formatRupiah, formatWaktu } from "../utils/format";

export default function PoinPage() {
  const user = ambilUser();
  const [data, setData] = useState(null);
  const [riwayat, setRiwayat] = useState([]);
  const [halaman, setHalaman] = useState(1);
  const [memuat, setMemuat] = useState(false);
  const [gagal, setGagal] = useState("");

  useEffect(() => {
    if (user?.role !== "customer") return;
    let aktif = true;
    api.get("/poin/saya").then(({ data: d }) => {
      if (!aktif) return;
      setData(d);
      setRiwayat(d.riwayat);
    }).catch((e) => aktif && setGagal(pesanError(e, "Data poin belum dapat dimuat. Coba muat ulang halaman.")));
    return () => {
      aktif = false;
    };
  }, [user?.role]);

  const muatLagi = async () => {
    setMemuat(true);
    try {
      const { data: d } = await api.get("/poin/saya", { params: { halaman: halaman + 1 } });
      setRiwayat((r) => [...r, ...d.riwayat]);
      setHalaman(d.halaman);
      setGagal("");
    } catch (e) {
      setGagal(pesanError(e, "Riwayat berikutnya gagal dimuat"));
    } finally {
      setMemuat(false);
    }
  };

  if (user?.role !== "customer") {
    return (
      <div className="space-y-4 py-10 text-center">
        <Gift size={34} className="mx-auto text-kmc-acc" />
        <h1 className="text-xl font-bold">Poin Loyalty</h1>
        <p className="text-sm text-kmc-muted2">Masuk sebagai customer untuk mengumpulkan dan menukar poin.</p>
        <Link to="/login?next=/poin" className="inline-block rounded-xl bg-kmc-acc px-5 py-2.5 text-sm font-bold text-kmc-on">
          Masuk
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-[24rem_minmax(0,1fr)] lg:items-start lg:gap-x-8 lg:gap-y-6 lg:space-y-0">
      <h1 className="text-xl font-bold lg:col-span-2 lg:text-3xl">Poin Loyalty</h1>
      {gagal && (
        <p role="alert" className="rounded-xl border border-kmc-danger/40 bg-kmc-danger/10 px-3 py-2 text-sm text-kmc-danger lg:col-span-2">
          {gagal}
        </p>
      )}
      <div className="space-y-5">
        <section className="rounded-3xl bg-gradient-to-br from-kmc-acc to-kmc-acc2 p-5 text-kmc-on">
          <p className="text-sm font-semibold opacity-80">Saldo poin</p>
          <p className="text-4xl font-extrabold">{data ? data.saldo.toLocaleString("id-ID") : "…"}</p>
          <Link to="/poin/tukar" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-kmc-on px-4 py-2.5 text-sm font-bold text-kmc-acc">
            <Gift size={16} /> Tukar Poin
          </Link>
        </section>

        <p className="flex items-start gap-2 rounded-2xl border border-kmc-border bg-kmc-surface/60 p-3 text-xs text-kmc-muted">
          <Info size={16} className="shrink-0 text-kmc-acc" />
          Dapat 1 poin setiap {formatRupiah(data?.aturan.rupiah_per_poin || 25000)} dari total yang dibayar. Poin masuk setelah pembayaran dicatat di kasir.
        </p>
      </div>

      <section>
        <h2 className="mb-2 text-base font-semibold">Riwayat Poin</h2>
        {riwayat.length === 0 ? (
          <p className="text-sm text-kmc-muted2">Belum ada riwayat poin.</p>
        ) : (
          <ul className="divide-y divide-kmc-border rounded-2xl border border-kmc-border bg-kmc-surface/60">
            {riwayat.map((r) => {
              const masuk = r.jumlah_poin > 0;
              return (
                <li key={r.id_riwayat_poin} className="flex items-center gap-3 p-3">
                  <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl ${masuk ? "bg-kmc-success/15 text-kmc-success" : "bg-kmc-danger/15 text-kmc-danger"}`}>
                    {masuk ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{r.keterangan}</p>
                    <p className="text-xs text-kmc-muted2">{formatWaktu(r.tanggal)}</p>
                  </div>
                  <span className={`text-sm font-bold ${masuk ? "text-kmc-success" : "text-kmc-danger"}`}>
                    {masuk ? "+" : ""}
                    {r.jumlah_poin}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {data && halaman < data.total_halaman && (
          <button type="button" onClick={muatLagi} disabled={memuat} className="mt-3 w-full rounded-xl border border-kmc-border py-2.5 text-sm font-semibold text-kmc-muted cursor-pointer">
            {memuat ? "Memuat…" : "Muat lebih banyak"}
          </button>
        )}
      </section>
    </div>
  );
}
