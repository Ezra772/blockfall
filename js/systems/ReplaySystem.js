/**
 * ReplaySystem.js
 * Merekam input aksi per tick simulasi tetap (60Hz) bersama seed PRNG awal dan metadata mode,
 * lalu memutar ulang permainan secara deterministik tanpa penyimpangan frame.
 */

import { EVENTS, SIMULATION_CONFIG } from '../core/Constants.js';

export class ReplaySystem {
  /**
   * @param {import('../core/EventBus.js').EventBus|null} [eventBus=null]
   */
  constructor(eventBus = null) {
    this.eventBus = eventBus;
    this.isRecording = false;
    this.isPlayingBack = false;
    this.playbackSpeed = 1;

    this._activeRecording = null;
    this._playbackData = null;
    this._playbackCursor = 0;
    this._lastCompletedReplay = null;
  }

  /**
   * Memulai sesi perekaman baru.
   * @param {object} meta
   * @param {string} meta.mode
   * @param {number} meta.startLevel
   * @param {number} meta.seed
   */
  startRecording({ mode, startLevel, seed }) {
    this.isPlayingBack = false;
    this.isRecording = true;
    this._activeRecording = {
      version: 1,
      mode,
      startLevel,
      seed: seed >>> 0,
      fixedFps: SIMULATION_CONFIG.FIXED_FPS,
      recordedAt: new Date().toISOString(),
      totalTicks: 0,
      finalScore: 0,
      finalLines: 0,
      finalTimeMs: 0,
      // Menyimpan hanya tick yang memiliki aksi (bitmask !== 0) agar ukuran data ringkas
      frames: []
    };
  }

  /**
   * Mencatat bitmask input untuk tick simulasi tertentu.
   * @param {number} tick
   * @param {number} bitmask
   */
  recordTick(tick, bitmask) {
    if (!this.isRecording || !this._activeRecording) return;
    if (bitmask !== 0) {
      this._activeRecording.frames.push([tick, bitmask]);
    }
    this._activeRecording.totalTicks = tick + 1;
  }

  /**
   * Menghentikan perekaman dan menyimpan hasilnya sebagai replay terakhir.
   * @param {{ score: number, lines: number, timeMs: number, totalTicks: number }} summary
   * @returns {object|null} Data replay final
   */
  stopRecording(summary = {}) {
    if (!this.isRecording || !this._activeRecording) return null;
    this.isRecording = false;
    this._activeRecording.finalScore = summary.score ?? 0;
    this._activeRecording.finalLines = summary.lines ?? 0;
    this._activeRecording.finalTimeMs = summary.timeMs ?? 0;
    if (typeof summary.totalTicks === 'number') {
      this._activeRecording.totalTicks = summary.totalTicks;
    }

    this._lastCompletedReplay = this._activeRecording;
    this._activeRecording = null;
    return this._lastCompletedReplay;
  }

  /**
   * Mengisi replay tersimpan dari SaveSystem saat aplikasi dimuat.
   * @param {object|null} replayData
   */
  setSavedReplay(replayData) {
    if (replayData && Array.isArray(replayData.frames) && typeof replayData.seed === 'number') {
      this._lastCompletedReplay = replayData;
    }
  }

  /**
   * Mengambil data replay terakhir yang tersedia.
   * @returns {object|null}
   */
  getLastReplay() {
    return this._lastCompletedReplay;
  }

  /**
   * Memulai mode pemutaran ulang (playback) dari data replay yang valid.
   * @param {object} [replayData=this._lastCompletedReplay]
   * @returns {object|null}
   */
  startPlayback(replayData = this._lastCompletedReplay) {
    if (!replayData || !Array.isArray(replayData.frames)) {
      return null;
    }
    this.isRecording = false;
    this.isPlayingBack = true;
    this.playbackSpeed = 1;
    this._playbackData = replayData;
    this._playbackCursor = 0;

    this.eventBus?.emit(EVENTS.REPLAY_STARTED, {
      mode: replayData.mode,
      totalTicks: replayData.totalTicks,
      seed: replayData.seed
    });

    return replayData;
  }

  /**
   * Mengambil bitmask input yang terekam pada tick tertentu dalam kompleksitas O(1).
   * @param {number} tick
   * @returns {number}
   */
  getBitmaskForTick(tick) {
    if (!this.isPlayingBack || !this._playbackData) return 0;

    const frames = this._playbackData.frames;
    while (
      this._playbackCursor < frames.length &&
      frames[this._playbackCursor][0] < tick
    ) {
      this._playbackCursor++;
    }

    if (
      this._playbackCursor < frames.length &&
      frames[this._playbackCursor][0] === tick
    ) {
      const mask = frames[this._playbackCursor][1];
      this._playbackCursor++;
      return mask;
    }

    return 0;
  }

  /**
   * Memeriksa apakah durasi tick rekaman sudah habis.
   * @param {number} tick
   * @returns {boolean}
   */
  isPlaybackComplete(tick) {
    if (!this.isPlayingBack || !this._playbackData) return false;
    return tick >= this._playbackData.totalTicks;
  }

  /**
   * Mengubah kecepatan pemutaran ulang (1x, 2x, 4x).
   * @param {number} speed
   */
  setPlaybackSpeed(speed) {
    this.playbackSpeed = speed;
    this.eventBus?.emit(EVENTS.REPLAY_SPEED_CHANGED, { speed });
  }

  /**
   * Menghentikan mode pemutaran ulang.
   */
  stopPlayback() {
    if (!this.isPlayingBack) return;
    this.isPlayingBack = false;
    this._playbackData = null;
    this._playbackCursor = 0;
    this.playbackSpeed = 1;
    this.eventBus?.emit(EVENTS.REPLAY_FINISHED, {});
  }
}
