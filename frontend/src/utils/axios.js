import axios from "axios";
import { ambilToken, hapusSesi } from "./auth";

// Alamat backend diatur lewat VITE_API_URL (lihat frontend/.env.example).
const instance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
});

instance.interceptors.request.use((config) => {
  const token = ambilToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Token kedaluwarsa, akun dinonaktifkan, atau token tidak valid -> keluar otomatis.
instance.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error.response?.status;
    const dariLogin = error.config?.url?.includes("/login");
    if (status === 401 && ambilToken() && !dariLogin) {
      hapusSesi();
      // Setelah login ulang, kembali ke halaman yang sedang dibuka.
      const tujuan = window.location.pathname + window.location.search;
      const next = tujuan.startsWith("/login") ? "" : `&next=${encodeURIComponent(tujuan)}`;
      window.location.assign(`/login?sesi=berakhir${next}`);
    }
    return Promise.reject(error);
  }
);

// Pesan error dari backend ({ message }) atau pesan bawaan.
export function pesanError(error, cadangan = "Terjadi kesalahan, coba lagi") {
  return error.response?.data?.message || (error.request && !error.response ? "Server tidak dapat dihubungi" : cadangan);
}

export default instance;
