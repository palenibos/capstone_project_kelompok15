import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Gift } from "lucide-react";
import { ambilUser } from "../utils/auth";
import api from "../utils/axios";

// Sementara: saldo poin saja. Riwayat & penukaran poin menyusul (Prompt 6).
export default function PoinPage() {
  const user = ambilUser();
  const [saldo, setSaldo] = useState(null);

  useEffect(() => {
    if (user?.role !== "customer") return;
    let aktif = true;
    api.get("/me").then(({ data }) => aktif && setSaldo(data.saldo_poin ?? 0)).catch(() => {});
    return () => {
      aktif = false;
    };
  }, [user?.role]);

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Poin Loyalty</h1>
      {user?.role === "customer" ? (
        <section className="rounded-3xl bg-gradient-to-br from-kmc-acc to-kmc-acc2 p-5 text-kmc-on">
          <p className="text-sm font-semibold opacity-80">Saldo poin</p>
          <p className="text-4xl font-extrabold">{saldo ?? "…"}</p>
        </section>
      ) : (
        <section className="rounded-2xl border border-kmc-border bg-kmc-surface/70 p-5 text-sm text-kmc-muted">
          <Link to="/login?next=/poin" className="font-semibold text-kmc-acc">
            Masuk
          </Link>{" "}
          untuk melihat poinmu.
        </section>
      )}
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-kmc-border px-6 py-10 text-center">
        <Gift size={30} className="text-kmc-acc" />
        <p className="font-semibold">Penukaran poin segera hadir</p>
        <p className="text-sm text-kmc-muted2">Poin akan bertambah setiap transaksi yang dibayar di kasir, lalu bisa ditukar dengan voucher.</p>
      </section>
    </div>
  );
}
