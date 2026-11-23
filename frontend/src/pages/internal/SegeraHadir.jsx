import { Construction } from "lucide-react";
import EmptyState from "../../components/internal/EmptyState";

// Halaman sementara untuk menu yang fiturnya dibangun di tahap berikutnya.
export default function SegeraHadir({ judul, tahap }) {
  return (
    <EmptyState icon={Construction} title={`${judul} segera hadir`}>
      Halaman ini sedang dibangun{tahap ? ` (${tahap})` : ""}. Menu lain yang sudah tersedia bisa dibuka dari sidebar.
    </EmptyState>
  );
}
