import {
  LayoutDashboard, Users, ShieldCheck, Package, TicketPercent, CalendarDays, FileChartColumn,
  ClipboardCheck, Store, ReceiptText, Clock, ClipboardList,
} from "lucide-react";

// Menu sidebar per role. `judul`/`sub` dipakai topbar.
export const MENU_INTERNAL = {
  admin: [
    { to: "/admin", label: "Dashboard", icon: LayoutDashboard, sub: "Ringkasan operasional kafe" },
    { to: "/admin/pengguna", label: "Kelola Pengguna", icon: Users, sub: "Tambah, ubah, dan nonaktifkan akun" },
    { to: "/admin/hak-akses", label: "Hak Akses", icon: ShieldCheck, sub: "Atur role setiap akun internal" },
    { to: "/admin/stok", label: "Stok Bahan", icon: Package, sub: "Pantau dan catat stok bahan baku" },
    { to: "/admin/voucher", label: "Voucher & Reward", icon: TicketPercent, sub: "Kelola reward penukaran poin" },
    { to: "/admin/event", label: "Penanda Event", icon: CalendarDays, sub: "Tandai hari event untuk forecasting" },
    { to: "/admin/laporan", label: "Laporan Transaksi", icon: FileChartColumn, sub: "Laporan harian, mingguan, bulanan" },
    { to: "/admin/presensi", label: "Rekap Presensi", icon: ClipboardCheck, sub: "Rekap kehadiran dan denda" },
  ],
  kasir: [
    { to: "/kasir", label: "POS", icon: Store, sub: "Buat pesanan dan proses pembayaran" },
    { to: "/kasir/transaksi", label: "Transaksi", icon: ReceiptText, sub: "Transaksi per tanggal" },
    { to: "/kasir/presensi", label: "Presensi", icon: Clock, sub: "Absen masuk dan pulang" },
  ],
  staff_operasional: [
    { to: "/staff/presensi", label: "Presensi", icon: Clock, sub: "Absen masuk dan pulang" },
    { to: "/staff/lapor-stok", label: "Lapor Stok", icon: ClipboardList, sub: "Laporkan sisa stok bahan baku" },
  ],
};
