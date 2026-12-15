/**
 * PRNG.js
 * Generator bilangan acak deterministik menggunakan algoritma Mulberry32.
 * Digunakan oleh 7-bag randomizer dan ReplaySystem agar urutan bidak
 * dapat direproduksi secara identik saat pemutaran ulang (replay).
 */

export class PRNG {
  /**
   * @param {number} [seed] - Seed integer 32-bit. Jika kosong, dibuat secara acak.
   */
  constructor(seed = PRNG.generateSeed()) {
    this.initialSeed = seed >>> 0;
    this.state = this.initialSeed;
  }

  /**
   * Membuat seed acak 32-bit baru.
   * @returns {number}
   */
  static generateSeed() {
    return (Math.floor(Math.random() * 0xFFFFFFFF) ^ Date.now()) >>> 0;
  }

  /**
   * Mengembalikan nilai state ke seed awal.
   * @param {number} [newSeed] - Opsional seed baru untuk mengganti seed awal.
   */
  reset(newSeed) {
    if (typeof newSeed === 'number') {
      this.initialSeed = newSeed >>> 0;
    }
    this.state = this.initialSeed;
  }

  /**
   * Menghasilkan angka floating point deterministik dalam rentang [0, 1).
   * Algoritma Mulberry32 memiliki distribusi seragam dan cepat.
   * @returns {number}
   */
  next() {
    let t = (this.state += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Menghasilkan integer acak deterministik dalam rentang [min, max] (inklusif).
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  nextInt(min, max) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  /**
   * Mengacak array di tempat (in-place) menggunakan algoritma Fisher-Yates.
   * @template T
   * @param {T[]} array
   * @returns {T[]}
   */
  shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const temp = array[i];
      array[i] = array[j];
      array[j] = temp;
    }
    return array;
  }
}
