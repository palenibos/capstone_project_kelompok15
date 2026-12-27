import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarClock, Copy, Gift, Ticket } from "lucide-react";
import toast from "react-hot-toast";
import Button from "../components/internal/Button";
import Modal from "../components/internal/Modal";
import api, { pesanError } from "../utils/axios";
import { formatRupiah } from "../utils/format";

const JENIS = { voucher: "Voucher", menu_gratis: "Menu Gratis", event: "Event" };
const tgl = (t) => (t ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${t}T00:00:00Z`)) : "Tanpa batas");

export default function TukarPoinPage() {
  const [saldo, setSaldo] = useState(null);
  const [reward, setReward] = useState([]);
  const [filter, setFilter] = useState("semua");
  const [pilih, setPilih] = useState(null);
  const [hasil, setHasil] = useState(null);
  const [menukar, setMenukar] = useState(false);

  useEffect(() => {
    let aktif = true;
    Promise.all([api.get("/poin/saya"), api.get("/poin/reward")])
      .then(([a, b]) => {
        if (!aktif) return;
        setSaldo(a.data.saldo);
        setReward(b.data);
      })
      .catch((e) => aktif && toast.error(pesanError(e, "Reward gagal dimuat")));
    return () => {
      aktif = false;
    };
  }, []);

  const tampil = useMemo(() => (filter === "semua" ? reward : reward.filter((r) => r.jenis_reward === filter)), [reward, filter]);

  const tukar = async () => {
    setMenukar(true);
    try {
      const { data } = await api.post(`/poin/reward/${pilih.id_reward}/tukar`);
      setSaldo(data.saldo);
      setReward((rs) => rs.map((r) => (r.id_reward === pilih.id_reward ? { ...r, kuota: r.kuota - 1 } : r)).filter((r) => r.kuota > 0));
      setPilih(null);
      setHasil(data);
    } catch (e) {
      toast.error(pesanError(e, "Penukaran gagal"));
    } finally {
      setMenukar(false);
    }
  };

  const salin = async (kode) => {
    try {
      await navigator.clipboard.writeText(kode);
      toast.success("Kode disalin");
    } catch {
      toast.error("Tidak bisa menyalin, catat kodenya");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link to="/poin" aria-label="Kembali" className="rounded-lg p-1 text-kmc-muted hover:bg-kmc-surface2">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-xl font-bold lg:text-3xl">Tukar Poin</h1>
      </div>
      <p className="rounded-2xl bg-kmc-acc/10 px-4 py-3 text-sm">
        Saldo kamu: <span className="font-bold text-kmc-acc">{saldo === null ? "…" : `${saldo.toLocaleString("id-ID")} poin`}</span>
      </p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
        {["semua", "voucher", "menu_gratis", "event"].map((j) => (
          <button
            key={j}
            type="button"
            onClick={() => setFilter(j)}
            aria-pressed={filter === j}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${filter === j ? "bg-kmc-acc text-kmc-on" : "border border-kmc-border text-kmc-muted"}`}
          >
            {j === "semua" ? "Semua" : JENIS[j]}
          </button>
        ))}
      </div>

      {tampil.length === 0 ? (
        <p className="py-10 text-center text-sm text-kmc-muted2">Belum ada reward yang bisa ditukar.</p>
      ) : (
        <ul className="space-y-3 lg:grid lg:grid-cols-3 lg:gap-4 lg:space-y-0">
          {tampil.map((r) => {
            const kurang = saldo !== null ? r.poin_dibutuhkan - saldo : 0;
            return (
              <li key={r.id_reward} className="rounded-2xl border border-kmc-border bg-kmc-surface/70 p-4 lg:flex lg:flex-col">
                <div className="flex items-start gap-3 lg:flex-1">
                  <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-kmc-acc/15 text-kmc-acc">
                    {r.jenis_reward === "event" ? <Ticket size={20} /> : <Gift size={20} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold tracking-wider text-kmc-acc uppercase">{JENIS[r.jenis_reward]}</p>
                    <p className="font-semibold">{r.nama_reward}</p>
                    {r.nilai_potongan > 0 && <p className="text-xs text-kmc-muted">Potongan {formatRupiah(r.nilai_potongan)}</p>}
                    <p className="mt-1 flex items-center gap-1 text-xs text-kmc-muted2">
                      <CalendarClock size={12} /> s.d. {tgl(r.berlaku_hingga)} · sisa kuota {r.kuota}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-kmc-border pt-3">
                  <span className="text-sm font-bold">{r.poin_dibutuhkan.toLocaleString("id-ID")} poin</span>
                  {kurang > 0 ? (
                    <span className="text-xs font-semibold text-kmc-danger">Poin kurang {kurang.toLocaleString("id-ID")}</span>
                  ) : (
                    <Button className="px-4 py-2" onClick={() => setPilih(r)}>
                      Tukar
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={!!pilih}
        title={`Tukar ${pilih?.nama_reward}?`}
        onClose={() => setPilih(null)}
        width="max-w-[480px]"
        footer={
          <>
            <Button variant="outline" onClick={() => setPilih(null)}>
              Batal
            </Button>
            <Button onClick={tukar} disabled={menukar}>
              {menukar ? "Menukar…" : "Ya, tukar"}
            </Button>
          </>
        }
      >
        {pilih && (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-kmc-muted">Saldo sekarang</span>
              <span>{saldo} poin</span>
            </div>
            <div className="flex justify-between">
              <span className="text-kmc-muted">Poin digunakan</span>
              <span className="text-kmc-danger">−{pilih.poin_dibutuhkan}</span>
            </div>
            <div className="flex justify-between border-t border-kmc-border pt-2 font-bold">
              <span>Sisa poin</span>
              <span className="text-kmc-acc">{saldo - pilih.poin_dibutuhkan} poin</span>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!hasil} title="Penukaran berhasil!" onClose={() => setHasil(null)} width="max-w-[480px]">
        {hasil && (
          <div className="space-y-4 text-center">
            <p className="text-sm text-kmc-muted">{hasil.nama_reward}</p>
            <button type="button" onClick={() => salin(hasil.kode_voucher)} className="mx-auto flex items-center gap-2 rounded-2xl border-2 border-dashed border-kmc-acc px-6 py-3 text-2xl font-extrabold tracking-widest text-kmc-acc cursor-pointer">
              {hasil.kode_voucher} <Copy size={18} />
            </button>
            <p className="text-xs text-kmc-muted2">
              {hasil.jenis_reward === "event" ? "Tunjukkan kode ini ke kasir saat acara." : "Pakai di keranjang saat memesan, atau sebutkan kodenya ke kasir."} Berlaku s.d. {tgl(hasil.berlaku_hingga)}.
            </p>
            <Link to="/akun" className="inline-block text-sm font-semibold text-kmc-acc">
              Lihat Voucher Saya
            </Link>
          </div>
        )}
      </Modal>
    </div>
  );
}
