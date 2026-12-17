import { useState } from "react";
import { Coffee } from "lucide-react";

// Foto menu dengan cadangan ikon bila gambar gagal dimuat.
export default function FotoMenu({ src, alt, className = "" }) {
  const [gagal, setGagal] = useState(false);
  if (!src || gagal) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-br from-kmc-surface2 to-kmc-bg2 text-kmc-acc/70 ${className}`} role="img" aria-label={alt}>
        <Coffee size={34} />
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setGagal(true)} className={`object-cover ${className}`} />;
}
