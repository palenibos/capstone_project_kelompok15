import { Clock3, MapPin, Phone } from "lucide-react";

// Alamat, telepon, dan jam buka di bawah halaman customer (layout desktop).
// Alamat dan telepon di struk diatur di backend/config/kafe.js.
export default function InfoKafe() {
  return (
    <footer className="hidden border-t border-kmc-border bg-kmc-bg2/80 lg:block">
      <div className="mx-auto grid max-w-6xl grid-cols-3 gap-6 px-8 py-6 text-xs text-kmc-muted2">
        <p className="flex items-start gap-2">
          <MapPin size={15} className="shrink-0 text-kmc-acc" />
          Jl. Nyi Mas Melati No. 10, Sukarasa, Kota Tangerang, Banten 15111
        </p>
        <p className="flex items-start gap-2">
          <Clock3 size={15} className="shrink-0 text-kmc-acc" />
          <span>
            Senin – Jumat 09.00 – 23.00
            <br />
            Sabtu – Minggu 08.00 – 00.00
          </span>
        </p>
        <p className="flex items-start gap-2">
          <Phone size={15} className="shrink-0 text-kmc-acc" />
          0851-8365-2040
        </p>
      </div>
    </footer>
  );
}
