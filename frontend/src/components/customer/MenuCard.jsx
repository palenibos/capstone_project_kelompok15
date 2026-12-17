import { Link } from "react-router-dom";
import { Heart, Plus } from "lucide-react";
import FotoMenu from "./FotoMenu";
import { formatRupiah } from "../../utils/format";

export default function MenuCard({ menu, favorit, onFavorit, onTambah }) {
  const habis = !menu.isAvailable;
  return (
    <article className={`overflow-hidden rounded-2xl border border-kmc-border bg-kmc-surface/80 ${habis ? "opacity-55" : ""}`}>
      <div className="relative">
        <Link to={`/menu/${menu.id}`} aria-label={`Lihat ${menu.name}`}>
          <FotoMenu src={menu.imgUrl} alt={menu.name} className="aspect-square w-full" />
        </Link>
        {onFavorit && (
          <button
            type="button"
            onClick={() => onFavorit(menu.id)}
            aria-pressed={favorit}
            aria-label={favorit ? `Hapus ${menu.name} dari favorit` : `Tambah ${menu.name} ke favorit`}
            className="absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-full bg-black/45 backdrop-blur cursor-pointer"
          >
            <Heart size={15} className={favorit ? "fill-kmc-red text-kmc-red" : "text-white"} />
          </button>
        )}
        {habis && <span className="absolute top-2 left-2 rounded-full bg-kmc-danger px-2.5 py-0.5 text-[10px] font-bold">Habis</span>}
        {!habis && menu.sisa_porsi !== null && menu.sisa_porsi !== undefined && menu.sisa_porsi <= 5 && (
          <span className="absolute top-2 left-2 rounded-full bg-kmc-acc px-2.5 py-0.5 text-[10px] font-bold text-kmc-on">Sisa {menu.sisa_porsi}</span>
        )}
      </div>
      <div className="space-y-1 p-3">
        <p className="text-[10px] font-semibold tracking-wider text-kmc-acc uppercase">{menu.Category?.name}</p>
        <Link to={`/menu/${menu.id}`} className="line-clamp-2 min-h-[2.5rem] text-sm leading-tight font-semibold">
          {menu.name}
        </Link>
        <div className="flex items-center justify-between pt-1">
          <p className="text-sm font-bold">{formatRupiah(menu.price)}</p>
          <button
            type="button"
            disabled={habis}
            onClick={() => onTambah(menu)}
            aria-label={`Tambah ${menu.name} ke keranjang`}
            className="inline-flex size-8 items-center justify-center rounded-xl bg-kmc-acc text-kmc-on transition disabled:cursor-not-allowed disabled:bg-kmc-surface2 disabled:text-kmc-muted2 cursor-pointer"
          >
            <Plus size={17} strokeWidth={2.6} />
          </button>
        </div>
      </div>
    </article>
  );
}
