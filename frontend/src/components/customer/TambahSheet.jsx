import { useState } from "react";
import toast from "react-hot-toast";
import Modal from "../internal/Modal";
import Button from "../internal/Button";
import FotoMenu from "./FotoMenu";
import PilihOpsi from "./PilihOpsi";
import Stepper from "./Stepper";
import { catatanOpsi, opsiAwal, opsiMenu } from "./opsiMenu";
import { sisaBolehTambah, tambahKeKeranjang, useKeranjang } from "../../utils/keranjang";
import { formatRupiah } from "../../utils/format";

// Bottom sheet memilih opsi minuman dan jumlah sebelum masuk keranjang.
export default function TambahSheet({ menu, onTutup }) {
  const [opsi, setOpsi] = useState(() => opsiAwal(menu));
  const [jumlah, setJumlah] = useState(1);
  const maks = sisaBolehTambah(menu, useKeranjang());

  const tambah = () => {
    const masuk = tambahKeKeranjang(menu, Math.min(jumlah, maks), catatanOpsi(menu, opsi));
    if (masuk) toast.success(`${masuk}× ${menu.name} masuk keranjang`);
    else toast.error(`Stok ${menu.name} di keranjang sudah maksimal`);
    onTutup();
  };

  return (
    <Modal open title={menu.name} subtitle={formatRupiah(menu.price)} onClose={onTutup} width="max-w-[480px]">
      <div className="space-y-5">
        <FotoMenu src={menu.imgUrl} alt={menu.name} className="h-40 w-full rounded-2xl" />
        <PilihOpsi opsi={opsiMenu(menu)} nilai={opsi} onUbah={setOpsi} />
        <div className="flex items-center justify-between">
          <span className="text-sm text-kmc-muted">Jumlah</span>
          <Stepper nilai={Math.min(jumlah, Math.max(1, maks))} max={Math.max(1, maks)} onUbah={(n) => setJumlah(Math.max(1, n))} label={menu.name} />
        </div>
        {menu.sisa_porsi !== null && menu.sisa_porsi !== undefined && menu.sisa_porsi <= 5 && (
          <p className="text-xs text-kmc-acc">Sisa {menu.sisa_porsi} porsi{maks < menu.sisa_porsi ? `, ${menu.sisa_porsi - maks} sudah di keranjang` : ""}</p>
        )}
        <Button className="w-full py-3" onClick={tambah} disabled={maks <= 0}>
          {maks <= 0 ? "Stok di keranjang sudah maksimal" : `Tambah ke Keranjang · ${formatRupiah(menu.price * Math.min(jumlah, maks))}`}
        </Button>
      </div>
    </Modal>
  );
}
