/**
 * GameLoop.js
 * Loop permainan berbasis Fixed Timestep (60Hz) dengan akumulator waktu dan
 * faktor interpolasi render (`alpha`) agar animasi mulus di monitor 60Hz, 120Hz, maupun 144Hz
 * tanpa memengaruhi determinisme logika simulasi.
 */

import { SIMULATION_CONFIG } from './Constants.js';

export class GameLoop {
  /**
   * @param {object} callbacks
   * @param {(dt: number) => void} callbacks.onUpdate - Dipanggil setiap langkah simulasi tetap
   * @param {(alpha: number, now: number) => void} callbacks.onRender - Dipanggil setiap frame animasi
   * @param {number} [fixedDt=SIMULATION_CONFIG.FIXED_DT]
   */
  constructor({ onUpdate, onRender }, fixedDt = SIMULATION_CONFIG.FIXED_DT) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
    this.fixedDt = fixedDt;

    this.running = false;
    this.rafId = null;
    this.lastTime = 0;
    this.accumulator = 0;
    this.timeScale = 1; // Mendukung percepatan pemutaran replay (1x, 2x, 4x)
  }

  /**
   * Mengatur faktor kecepatan simulasi (berguna untuk replay).
   * @param {number} scale
   */
  setTimeScale(scale) {
    this.timeScale = Math.max(0.25, Math.min(8, scale));
  }

  /**
   * Memulai loop requestAnimationFrame.
   */
  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;

    const tick = (now) => {
      if (!this.running) return;

      let frameDelta = now - this.lastTime;
      this.lastTime = now;

      // Batasi delta maksimum agar simulasi tidak melompat jauh saat tab berpindah fokus
      if (frameDelta > SIMULATION_CONFIG.MAX_FRAME_DELTA) {
        frameDelta = SIMULATION_CONFIG.MAX_FRAME_DELTA;
      }

      this.accumulator += frameDelta * this.timeScale;

      // Jalankan langkah simulasi tetap sebanyak akumulator mencukupi
      let steps = 0;
      const maxStepsPerFrame = 16;
      while (this.accumulator >= this.fixedDt && steps < maxStepsPerFrame) {
        this.onUpdate(this.fixedDt);
        this.accumulator -= this.fixedDt;
        steps++;
      }

      // Jika masih tersisa terlalu banyak di akumulator, buang sisanya agar tidak macet
      if (steps >= maxStepsPerFrame) {
        this.accumulator = 0;
      }

      // Hitung faktor interpolasi [0, 1] untuk posisi visual antar-tick
      const alpha = Math.max(0, Math.min(1, this.accumulator / this.fixedDt));
      this.onRender(alpha, now);

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  /**
   * Menghentikan loop animasi secara bersih.
   */
  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
