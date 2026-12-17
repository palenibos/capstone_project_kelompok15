import { Navigate, useLocation } from "react-router-dom";
import { ambilToken, ambilUser, berandaUntuk } from "../utils/auth";

// Hanya meloloskan pengguna yang login dengan salah satu role di `roles`.
// Backend tetap memeriksa ulang setiap permintaan; ini hanya untuk navigasi.
export default function RequireRole({ roles, children }) {
  const lokasi = useLocation();
  const user = ambilUser();

  if (!ambilToken() || !user) {
    const tujuan = encodeURIComponent(lokasi.pathname + lokasi.search);
    return <Navigate to={`/login?next=${tujuan}`} replace />;
  }
  if (!roles.includes(user.role)) {
    return <Navigate to={berandaUntuk(user.role)} replace />;
  }
  return children;
}
