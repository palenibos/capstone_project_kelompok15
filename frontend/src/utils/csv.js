// CSV dengan pemisah titik koma (cocok untuk Excel berbahasa Indonesia) dan BOM UTF-8.
// Teks yang diawali = + - @ diberi tanda kutip satu agar tidak dibaca Excel sebagai rumus,
// kecuali angka biasa seperti "-12,5" yang tetap harus terbaca sebagai angka.
export function unduhCsv(namaFile, baris) {
  const sel = (v) => {
    let t = String(v ?? "");
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(t) && !/^-?\d+(,\d+)?$/.test(t)) t = `'${t}`;
    return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  const isi = baris.map((b) => b.map(sel).join(";")).join("\n");
  const url = URL.createObjectURL(new Blob(["﻿" + isi], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
