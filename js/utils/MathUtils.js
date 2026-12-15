/**
 * MathUtils.js
 * Kumpulan fungsi matematika pembantu untuk interpolasi, pembatasan nilai,
 * easing animasi, dan pemformatan waktu/angka pada HUD.
 */

/**
 * Membatasi nilai agar tetap berada di dalam rentang [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Interpolasi linier antara dua nilai berdasarkan faktor alpha [0, 1].
 * @param {number} start
 * @param {number} end
 * @param {number} alpha
 * @returns {number}
 */
export function lerp(start, end, alpha) {
  return start + (end - start) * alpha;
}

/**
 * Fungsi easing kubik melambat di akhir (ease-out) untuk animasi UI/partikel.
 * @param {number} t - Nilai ternormalisasi [0, 1]
 * @returns {number}
 */
export function easeOutCubic(t) {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

/**
 * Fungsi easing kuadratik melambat di akhir.
 * @param {number} t - Nilai ternormalisasi [0, 1]
 * @returns {number}
 */
export function easeOutQuad(t) {
  const clamped = clamp(t, 0, 1);
  return 1 - (1 - clamped) * (1 - clamped);
}

/**
 * Memformat milidetik menjadi string MM:SS.CC (menit:detik.sentidetik).
 * @param {number} ms
 * @returns {string}
 */
export function formatTimeMs(ms) {
  const safeMs = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(safeMs / 60000);
  const seconds = Math.floor((safeMs % 60000) / 1000);
  const centis = Math.floor((safeMs % 1000) / 10);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const cc = String(centis).padStart(2, '0');
  return `${mm}:${ss}.${cc}`;
}

/**
 * Memformat angka besar dengan pemisah ribuan.
 * @param {number} value
 * @returns {string}
 */
export function formatNumber(value) {
  return Math.floor(value).toLocaleString('en-US');
}
