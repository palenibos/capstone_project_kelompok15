// Tanggal hari ini (zona WIB, UTC+7) digeser n hari, format YYYY-MM-DD.
module.exports = function tanggalWib(n = 0, acuan = new Date()) {
  return new Date(acuan.getTime() + 7 * 3600 * 1000 + n * 24 * 3600 * 1000).toISOString().slice(0, 10);
};
