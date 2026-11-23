import axios from "axios";

// Alamat backend diatur lewat VITE_API_URL (lihat frontend/.env.example).
const instance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
});

export default instance;
