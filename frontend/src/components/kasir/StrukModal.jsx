import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import Modal from "../internal/Modal";
import Button from "../internal/Button";
import api, { pesanError } from "../../utils/axios";
import { LABEL_JENIS, LABEL_METODE } from "../../utils/statusPesanan";

const rp = (n) => new Intl.NumberFormat("id-ID").format(n);
const waktu = (w) =>
  new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(w));

function Baris({ kiri, kanan, tebal }) {
  return (
    <div className={`flex justify-between gap-2 ${tebal ? "font-bold" : ""}`}>
      <span>{kiri}</span>
      <span className="text-right">{kanan}</span>
    </div>
  );
}

// Isi struk (dipakai untuk pratinjau di modal dan salinan yang dicetak).
function IsiStruk({ s }) {
  return (
    <>
        <div className="text-center">
          <p className="text-[13px] font-bold">{s.kafe.nama}</p>
          <p>{s.kafe.alamat}</p>
          <p>{s.kafe.telepon}</p>
        </div>
        <hr className="my-2 border-dashed border-black" />
        <Baris kiri="No" kanan={s.no_transaksi} />
        <Baris kiri="Waktu" kanan={waktu(s.pembayaran.waktu_bayar)} />
        <Baris kiri="Kasir" kanan={s.kasir} />
        {s.pelanggan && <Baris kiri="Customer" kanan={s.pelanggan.nama} />}
        <Baris kiri="Jenis" kanan={LABEL_JENIS[s.jenis_pesanan]} />
        <hr className="my-2 border-dashed border-black" />
        {s.items.map((i, k) => (
          <div key={k} className="mb-1">
            <p>{i.nama}</p>
            {i.catatan_item && <p className="pl-2">- {i.catatan_item}</p>}
            <Baris kiri={`  ${i.jumlah} x ${rp(i.harga_satuan)}`} kanan={rp(i.subtotal)} />
          </div>
        ))}
        <hr className="my-2 border-dashed border-black" />
        <Baris kiri="Subtotal" kanan={rp(s.subtotal)} />
        {s.potongan_voucher > 0 && <Baris kiri="Potongan voucher" kanan={`-${rp(s.potongan_voucher)}`} />}
        <Baris kiri="PBJT 10%" kanan={rp(s.pajak_pbjt)} />
        <Baris kiri="TOTAL" kanan={rp(s.total)} tebal />
        <hr className="my-2 border-dashed border-black" />
        <Baris kiri={LABEL_METODE[s.pembayaran.metode_pembayaran]} kanan={rp(s.pembayaran.nominal_bayar)} />
        <Baris kiri="Kembalian" kanan={rp(s.pembayaran.kembalian)} />
        {s.poin_didapat ? <Baris kiri="Poin didapat" kanan={`+${s.poin_didapat}`} /> : null}
        <hr className="my-2 border-dashed border-black" />
        <p className="text-center">Terima kasih!</p>
        <p className="text-center">Simpan struk ini sebagai bukti pembayaran.</p>
    </>
  );
}

// Pratinjau & cetak struk 58mm. Saat mencetak, hanya .area-struk yang tampil (lihat index.css).
export default function StrukModal({ idTransaksi, onTutup }) {
  const [s, setS] = useState(null);
  const [gagal, setGagal] = useState("");

  useEffect(() => {
    let aktif = true;
    api
      .get(`/pos/transaksi/${idTransaksi}/struk`)
      .then(({ data }) => aktif && setS(data))
      .catch((e) => aktif && setGagal(pesanError(e, "Struk tidak dapat dimuat")));
    return () => {
      aktif = false;
    };
  }, [idTransaksi]);

  const pratinjau = useRef(null);

  // Tinggi kertas mengikuti panjang struk agar tercetak satu halaman 58 mm tanpa sisa kertas kosong.
  const cetak = () => {
    const tinggiMm = Math.ceil((pratinjau.current.offsetHeight * 25.4) / 96) + 4;
    const ukuran = document.createElement("style");
    ukuran.textContent = `@page { size: 58mm ${tinggiMm}mm; margin: 0; }`;
    document.head.appendChild(ukuran);
    document.body.classList.add("cetak-struk");
    const selesai = () => {
      document.body.classList.remove("cetak-struk");
      ukuran.remove();
      window.removeEventListener("afterprint", selesai);
    };
    window.addEventListener("afterprint", selesai);
    window.print();
  };

  return (
    <Modal
      open
      title="Struk"
      subtitle="Pratinjau kertas 58 mm"
      onClose={onTutup}
      width="max-w-sm"
      footer={
        <>
          <Button variant="outline" onClick={onTutup}>
            Tutup
          </Button>
          <Button icon={Printer} onClick={cetak} disabled={!s}>
            Cetak
          </Button>
        </>
      }
    >
      {gagal && <p className="text-sm text-kmc-danger">{gagal}</p>}
      {!s && !gagal && <p className="text-sm text-kmc-muted2">Memuat struk…</p>}
      {s && (
        <div ref={pratinjau} className="mx-auto w-[58mm] bg-white p-3 font-mono text-[11px] leading-snug text-black">
          <IsiStruk s={s} />
        </div>
      )}
      {/* Salinan untuk dicetak, dipasang langsung di body agar halaman lain bisa disembunyikan (lihat index.css). */}
      {s && createPortal(<div className="area-struk w-[58mm] bg-white p-3 font-mono text-[11px] leading-snug text-black"><IsiStruk s={s} /></div>, document.body)}
    </Modal>
  );
}
