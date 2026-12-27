import { Link } from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { hitungTotal, useKeranjang } from "../../utils/keranjang";
import { formatRupiah } from "../../utils/format";

// Bar keranjang melayang di atas navigasi bawah; di desktop menjadi tombol di pojok kanan bawah.
export default function BarKeranjang() {
  const { jumlahItem, subtotal } = hitungTotal(useKeranjang());
  if (!jumlahItem) return null;
  return (
    <div className="fixed inset-x-0 bottom-[68px] z-30 mx-auto max-w-[480px] px-4 lg:right-8 lg:bottom-8 lg:left-auto lg:mx-0 lg:px-0">
      <Link to="/keranjang" className="flex items-center justify-between rounded-2xl bg-kmc-acc px-4 py-3 text-kmc-on shadow-[0_12px_30px_-10px_rgba(255,197,49,0.6)] lg:gap-6">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <ShoppingBag size={18} /> {jumlahItem} item
        </span>
        <span className="text-sm font-bold">{formatRupiah(subtotal)} · Lihat Keranjang</span>
      </Link>
    </div>
  );
}
