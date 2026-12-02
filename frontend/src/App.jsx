import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { Toaster } from "react-hot-toast"
import CustomerLayout from "./layouts/CustomerLayout"
import InternalLayout from "./layouts/InternalLayout"
import RequireRole from "./components/RequireRole"
import Homepage from "./pages/Homepage"
import CategorizedMenu from "./pages/CategorizedMenu"
import LoginPage from "./pages/LoginPage"
import DaftarPage from "./pages/DaftarPage"
import MenuDetailPage from "./pages/MenuDetailPage"
import CartPage from "./pages/CartPage"
import PesananPage from "./pages/PesananPage"
import PoinPage from "./pages/PoinPage"
import TukarPoinPage from "./pages/TukarPoinPage"
import AkunPage from "./pages/AkunPage"
import KelolaPengguna from "./pages/admin/KelolaPengguna"
import HakAkses from "./pages/admin/HakAkses"
import StokBahan from "./pages/admin/StokBahan"
import Dashboard from "./pages/admin/Dashboard"
import Pos from "./pages/kasir/Pos"
import VoucherReward from "./pages/admin/VoucherReward"
import RekapPresensi from "./pages/admin/RekapPresensi"
import LaporanTransaksi from "./pages/admin/LaporanTransaksi"
import Presensi from "./pages/internal/Presensi"
import TransaksiKasir from "./pages/kasir/Transaksi"
import LaporStok from "./pages/staff/LaporStok"
import SegeraHadir from "./pages/internal/SegeraHadir"

const internal = (roles) => (
  <RequireRole roles={roles}>
    <InternalLayout />
  </RequireRole>
)

export default function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-center"
        toastOptions={{ style: { background: "#3A0B0D", color: "#fff", border: "1px solid rgba(122,42,42,0.6)", fontFamily: "Poppins, sans-serif" } }}
      />
      <Routes>
        {/* Login & daftar berdiri sendiri */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/daftar" element={<DaftarPage />} />

        {/* Halaman customer (mobile-first) */}
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<Homepage />} />
          <Route path="/menu" element={<CategorizedMenu />} />
          <Route path="/menu/:id" element={<MenuDetailPage />} />
          <Route path="/keranjang" element={<CartPage />} />
          <Route path="/poin" element={<PoinPage />} />
          <Route
            path="/poin/tukar"
            element={
              <RequireRole roles={["customer"]}>
                <TukarPoinPage />
              </RequireRole>
            }
          />
          <Route path="/akun" element={<AkunPage />} />
          <Route
            path="/pesanan/:no"
            element={
              <RequireRole roles={["customer"]}>
                <PesananPage />
              </RequireRole>
            }
          />
        </Route>
        {/* Alamat lama */}
        <Route path="/categorizedMenu" element={<Navigate to="/menu" replace />} />
        <Route path="/cart" element={<Navigate to="/keranjang" replace />} />
        <Route path="/payment" element={<Navigate to="/keranjang" replace />} />
        <Route path="/about" element={<Navigate to="/" replace />} />

        {/* Admin */}
        <Route path="/admin" element={internal(["admin"])}>
          <Route index element={<Dashboard />} />
          <Route path="pengguna" element={<KelolaPengguna />} />
          <Route path="hak-akses" element={<HakAkses />} />
          <Route path="stok" element={<StokBahan />} />
          <Route path="voucher" element={<VoucherReward />} />
          <Route path="event" element={<SegeraHadir judul="Penanda Event" tahap="Prompt 10" />} />
          <Route path="laporan" element={<LaporanTransaksi />} />
          <Route path="presensi" element={<RekapPresensi />} />
        </Route>

        {/* Kasir */}
        <Route path="/kasir" element={internal(["kasir"])}>
          <Route index element={<Pos />} />
          <Route path="transaksi" element={<TransaksiKasir />} />
          <Route path="presensi" element={<Presensi />} />
        </Route>

        {/* Staff operasional */}
        <Route path="/staff" element={internal(["staff_operasional"])}>
          <Route index element={<Navigate to="presensi" replace />} />
          <Route path="presensi" element={<Presensi />} />
          <Route path="lapor-stok" element={<LaporStok />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
