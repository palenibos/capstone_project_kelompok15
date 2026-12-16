// Menjalankan service analitik (Python) dengan virtual environment di analytics/.venv.
// Dipakai oleh `npm run dev` dan `npm run dev:analytics`. Bila .venv belum dibuat, service
// dilewati dengan petunjuk pemasangan, sementara backend dan frontend tetap berjalan.
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const folder = path.join(__dirname, "..", "analytics");
const windows = process.platform === "win32";
const python = path.join(folder, ".venv", windows ? "Scripts" : "bin", windows ? "python.exe" : "python");

if (!fs.existsSync(python)) {
  console.log("Service analitik belum dipasang, jadi tidak dijalankan. Backend dan frontend tetap berjalan.");
  console.log("Pasang sekali dari folder analytics, lalu jalankan ulang perintah ini:");
  console.log(`  ${windows ? "python" : "python3"} -m venv .venv`);
  console.log(`  ${windows ? ".venv\\Scripts\\pip" : ".venv/bin/pip"} install -r requirements-dev.txt`);
  process.exit(0);
}

// Di macOS/Linux uvicorn diberi grup proses sendiri, agar Ctrl+C tidak sampai dua kali (dari terminal
// dan dari `npm run dev`) yang membuat uvicorn mencetak traceback saat berhenti. Di Windows tidak perlu,
// dan grup terpisah justru membuka jendela baru.
const anak = spawn(python, ["-m", "uvicorn", "app.main:app", "--port", "8000"], { cwd: folder, stdio: "inherit", detached: !windows });

// `npm run dev` sudah mengirim sinyal ke uvicorn saat berhenti. Bila dijalankan sendiri
// (`npm run dev:analytics`), sinyal diteruskan dari sini setelah jeda singkat.
const teruskan = (sinyal, jeda) => setTimeout(() => anak.exitCode === null && anak.signalCode === null && anak.kill(sinyal), jeda).unref();
process.on("SIGINT", () => teruskan("SIGINT", 1500));
process.on("SIGTERM", () => teruskan("SIGTERM", 1500));
process.on("SIGHUP", () => teruskan("SIGTERM", 0)); // jendela terminal ditutup
anak.on("exit", (kode, sinyal) => process.exit(kode ?? (sinyal ? 1 : 0)));
