/**
 * BagRandomizer.js
 * Implementasi 7-bag randomizer sesuai standar Tetris Guideline.
 * Setiap "tas" berisi ketujuh jenis tetromino (I, O, T, S, Z, J, L) yang diacak
 * menggunakan PRNG deterministik sehingga urutan bidak adil dan dapat di-replay.
 */

import { PIECE_TYPES } from '../core/Constants.js';
import { PRNG } from '../utils/PRNG.js';

export class BagRandomizer {
  /**
   * @param {number|PRNG} [seedOrPrng] - Seed numerik atau instans PRNG
   */
  constructor(seedOrPrng) {
    if (seedOrPrng instanceof PRNG) {
      this.prng = seedOrPrng;
    } else {
      this.prng = new PRNG(seedOrPrng);
    }

    /** @type {string[]} */
    this.queue = [];
    this._ensureBuffer(14);
  }

  /**
   * Mengembalikan seed awal yang digunakan oleh randomizer ini.
   * @returns {number}
   */
  getSeed() {
    return this.prng.initialSeed;
  }

  /**
   * Mengatur ulang randomizer dengan seed baru atau seed lama.
   * @param {number} [seed]
   */
  reset(seed) {
    this.prng.reset(seed);
    this.queue = [];
    this._ensureBuffer(14);
  }

  /**
   * Mengisi satu tas berisi 7 bidak unik lalu mengacaknya dengan Fisher-Yates.
   */
  _pushNewBag() {
    const bag = PIECE_TYPES.slice();
    this.prng.shuffle(bag);
    this.queue.push(...bag);
  }

  /**
   * Memastikan antrean selalu memiliki minimal `minSize` bidak untuk Next Queue.
   * @param {number} minSize
   */
  _ensureBuffer(minSize) {
    while (this.queue.length < minSize) {
      this._pushNewBag();
    }
  }

  /**
   * Mengambil bidak berikutnya dari antrean.
   * @returns {string} Salah satu dari 'I', 'O', 'T', 'S', 'Z', 'J', 'L'
   */
  next() {
    this._ensureBuffer(8);
    return this.queue.shift();
  }

  /**
   * Mengintip daftar bidak berikutnya tanpa mengeluarkannya dari antrean.
   * @param {number} [count=5]
   * @returns {string[]}
   */
  peek(count = 5) {
    this._ensureBuffer(count);
    return this.queue.slice(0, count);
  }
}
