import { useState } from "react";
import toast from "react-hot-toast";
import Modal from "../internal/Modal";
import Button from "../internal/Button";
import FotoMenu from "./FotoMenu";
import PilihOpsi from "./PilihOpsi";
import Stepper from "./Stepper";
import { catatanOpsi } from "./opsiMenu";
import { tambahKeKeranjang } from "../../utils/keranjang";
import { formatRupiah } from "../../utils/format";

// Bottom sheet memilih opsi minuman dan jumlah sebelum masuk keranjang.
export default function TambahSheet({ menu, onTutup }) {
  const [opsi, setOpsi] = useState({ suhu: "Dingin", gula: "Gula normal" });
  const [jumlah, setJumlah] = useState(1);

  const tambah = () => {
    tambahKeKeranjang(menu, jumlah, catatanOpsi(opsi));
    toast.success(`${jumlah}× ${menu.name} masuk keranjang`);
    onTutup();
  };

  return (
    <Modal open title={menu.name} subtitle={formatRupiah(menu.price)} onClose={onTutup} width="max-w-[480px]">
      <div className="space-y-5">
        <FotoMenu src={menu.imgUrl} alt={menu.name} className="h-40 w-full rounded-2xl" />
        <PilihOpsi nilai={opsi} onUbah={setOpsi} />
        <div className="flex items-center justify-between">
          <span className="text-sm text-kmc-muted">Jumlah</span>
          <Stepper nilai={jumlah} onUbah={(n) => setJumlah(Math.max(1, n))} label={menu.name} />
        </div>
        <Button className="w-full py-3" onClick={tambah}>
          Tambah ke Keranjang · {formatRupiah(menu.price * jumlah)}
        </Button>
      </div>
    </Modal>
  );
}
