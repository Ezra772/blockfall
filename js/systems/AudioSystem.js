/**
 * AudioSystem.js
 * Synthesizer efek suara prosedural menggunakan Web Audio API murni tanpa aset eksternal.
 * Mendengarkan event dari EventBus untuk menghasilkan bunyi gerakan, rotasi,
 * hard drop, T-Spin, Tetris, level up, dan game over.
 */

import { EVENTS } from '../core/Constants.js';

export class AudioSystem {
  /**
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;
    this.ctx = null;
    this.masterGain = null;
    this.volume = 0.6;
    this.muted = false;

    this._bindEvents();
  }

  /**
   * Berlangganan event game yang memicu efek audio.
   */
  _bindEvents() {
    this.eventBus.on(EVENTS.PIECE_MOVED, ({ isSoftDrop }) => {
      if (isSoftDrop) {
        this._playTone(180, 140, 0.035, 'triangle', 0.14);
      } else {
        this._playTone(260, 300, 0.03, 'sine', 0.12);
      }
    });

    this.eventBus.on(EVENTS.PIECE_ROTATED, ({ kickIndex }) => {
      const baseFreq = kickIndex > 0 ? 480 : 390;
      this._playTone(baseFreq, baseFreq * 1.35, 0.055, 'triangle', 0.18);
    });

    this.eventBus.on(EVENTS.PIECE_HELD, () => {
      this._playTone(320, 480, 0.06, 'sine', 0.18);
      this._playTone(480, 620, 0.07, 'sine', 0.14, 0.045);
    });

    this.eventBus.on(EVENTS.HARD_DROP, ({ cells }) => {
      const freq = Math.min(185, 115 + (cells || 0) * 3);
      this._playTone(freq, 46, 0.095, 'sawtooth', 0.24);
      this._playNoiseBurst(0.055, 650, 0.16);
    });

    this.eventBus.on(EVENTS.PIECE_LOCKED, () => {
      this._playTone(140, 95, 0.045, 'square', 0.08);
    });

    this.eventBus.on(EVENTS.LINES_CLEARED, ({ count, isTSpin, isPerfectClear, combo }) => {
      this._playLineClearSound(count, isTSpin, combo, isPerfectClear);
    });

    this.eventBus.on(EVENTS.LEVEL_UP, () => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this._playTone(freq, freq * 1.02, 0.12, 'triangle', 0.22, idx * 0.055);
      });
    });

    this.eventBus.on(EVENTS.GAME_OVER, () => {
      const notes = [392.0, 349.23, 311.13, 261.63];
      notes.forEach((freq, idx) => {
        this._playTone(freq, freq * 0.92, 0.2, 'sawtooth', 0.18, idx * 0.11);
      });
    });

    this.eventBus.on(EVENTS.SETTINGS_UPDATED, (settings) => {
      if (typeof settings.sfxVolume === 'number') {
        this.setVolume(settings.sfxVolume);
      }
      if (typeof settings.muted === 'boolean') {
        this.setMuted(settings.muted);
      }
    });
  }

  /**
   * Menginisialisasi atau melanjutkan AudioContext setelah interaksi pengguna pertama.
   */
  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this._applyGain();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Mengatur tingkat volume utama (0.0 sampai 1.0).
   * @param {number} volume
   */
  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume));
    this._applyGain();
  }

  /**
   * Mengatur mode senyap (mute).
   * @param {boolean} muted
   */
  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyGain();
  }

  /**
   * Memperbarui node masterGain.
   */
  _applyGain() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setValueAtTime(target, this.ctx.currentTime);
  }

  /**
   * Memainkan bunyi konfirmasi UI ringan.
   */
  playUiClick() {
    this.unlock();
    this._playTone(540, 680, 0.04, 'sine', 0.14);
  }

  /**
   * Menghasilkan nada osilator tunggal dengan amplop attack/decay cepat.
   * @param {number} startFreq
   * @param {number} endFreq
   * @param {number} durationSec
   * @param {OscillatorType} waveType
   * @param {number} peakGain
   * @param {number} [delaySec=0]
   */
  _playTone(startFreq, endFreq, durationSec, waveType, peakGain, delaySec = 0) {
    if (this.muted || this.volume <= 0) return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = waveType;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  /**
   * Menghasilkan suara harmonik khusus saat membersihkan baris, Tetris, T-Spin, atau All Clear.
   * @param {number} count
   * @param {boolean} isTSpin
   * @param {number} combo
   * @param {boolean} [isPerfectClear=false]
   */
  _playLineClearSound(count, isTSpin, combo, isPerfectClear = false) {
    // Naikkan nada dasar secara bertahap seiring meningkatnya combo
    const comboSemitoneBoost = Math.pow(1.059463, Math.min(combo, 10));

    if (isPerfectClear) {
      this._playNoiseBurst(0.14, 1800, 0.22);
      const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      fanfare.forEach((freq, i) => {
        this._playTone(freq, freq * 1.02, 0.22, 'triangle', 0.24, i * 0.045);
      });
      return;
    }

    if (count >= 4 || isTSpin) {
      this._playNoiseBurst(0.1, 1400, 0.18);
      const chord = isTSpin
        ? [440, 554.37, 659.25, 880]
        : [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, i) => {
        const f = freq * comboSemitoneBoost;
        this._playTone(f, f * 1.03, 0.18, 'triangle', 0.24, i * 0.035);
      });
    } else if (count > 0) {
      this._playNoiseBurst(0.06, 950, 0.1);
      const base = (360 + count * 70) * comboSemitoneBoost;
      this._playTone(base, base * 1.25, 0.11, 'triangle', 0.22);
      if (count >= 2) {
        this._playTone(base * 1.25, base * 1.5, 0.12, 'sine', 0.18, 0.04);
      }
    }
  }

  /**
   * Menghasilkan letupan white noise terfilter untuk efek benturan Hard Drop & pecahan baris.
   * @param {number} durationSec
   * @param {number} filterFreq
   * @param {number} peakGain
   */
  _playNoiseBurst(durationSec, filterFreq, peakGain) {
    if (this.muted || this.volume <= 0) return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * durationSec));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, this.ctx.currentTime);
    filter.Q.setValueAtTime(1.2, this.ctx.currentTime);

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    source.start(now);
    source.stop(now + durationSec + 0.01);
  }
}
