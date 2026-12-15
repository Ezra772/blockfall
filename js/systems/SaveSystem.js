/**
 * SaveSystem.js
 * Mengelola penyimpanan persisten di localStorage dengan sistem versioning skema
 * serta pipeline migrasi data otomatis (v1 -> v2 -> v3) dan fallback aman.
 */

import {
  DEFAULT_KEYBINDS,
  DEFAULT_SETTINGS,
  EVENTS,
  GAME_MODES
} from '../core/Constants.js';

export const SAVE_STORAGE_KEY = 'tetris_arch_save_data';
export const CURRENT_SAVE_VERSION = 3;

export class SaveSystem {
  /**
   * @param {import('../core/EventBus.js').EventBus|null} [eventBus=null]
   * @param {Storage|null} [storage=null] - Dapat diinjeksi untuk pengujian
   */
  constructor(eventBus = null, storage = null) {
    this.eventBus = eventBus;
    this.storage = storage ?? this._detectStorage();
    this.data = this.createDefaultData();
  }

  /**
   * Mendeteksi ketersediaan localStorage secara aman.
   * @returns {Storage|null}
   */
  _detectStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const testKey = '__tetris_test__';
        window.localStorage.setItem(testKey, '1');
        window.localStorage.removeItem(testKey);
        return window.localStorage;
      }
    } catch {
      return null;
    }
    return null;
  }

  /**
   * Membuat struktur data default sesuai skema versi terbaru (v3).
   * @returns {object}
   */
  createDefaultData() {
    return {
      version: CURRENT_SAVE_VERSION,
      stats: {
        [GAME_MODES.MARATHON]: {
          bestScore: 0,
          bestLines: 0,
          gamesPlayed: 0
        },
        [GAME_MODES.SPRINT]: {
          bestTimeMs: null,
          completedRuns: 0,
          gamesPlayed: 0
        },
        [GAME_MODES.ULTRA]: {
          bestScore: 0,
          gamesPlayed: 0
        }
      },
      settings: { ...DEFAULT_SETTINGS },
      keybinds: { ...DEFAULT_KEYBINDS },
      lastReplay: null
    };
  }

  /**
   * Memuat data dari localStorage, memvalidasi, dan menjalankan migrasi jika versi lama ditemukan.
   * @returns {object}
   */
  load() {
    if (!this.storage) {
      this.data = this.createDefaultData();
      return this.data;
    }

    try {
      const raw = this.storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) {
        this.data = this.createDefaultData();
        this.save();
        this.eventBus?.emit(EVENTS.SAVE_LOADED, { data: this.data, migrated: false });
        return this.data;
      }

      const parsed = JSON.parse(raw);
      const originalVersion = typeof parsed?.version === 'number' ? parsed.version : 1;
      const migratedData = this.migrate(parsed);

      this.data = migratedData;

      if (originalVersion < CURRENT_SAVE_VERSION) {
        this.save();
        this.eventBus?.emit(EVENTS.SAVE_MIGRATED, {
          fromVersion: originalVersion,
          toVersion: CURRENT_SAVE_VERSION
        });
      }

      this.eventBus?.emit(EVENTS.SAVE_LOADED, {
        data: this.data,
        migrated: originalVersion < CURRENT_SAVE_VERSION
      });
      return this.data;
    } catch (err) {
      console.warn('SaveSystem: Data tersimpan rusak, mengembalikan ke default.', err);
      this.data = this.createDefaultData();
      this.save();
      return this.data;
    }
  }

  /**
   * Menjalankan pipeline migrasi skema secara berurutan dari versi lama ke versi saat ini.
   * @param {object} rawData
   * @returns {object}
   */
  migrate(rawData) {
    if (!rawData || typeof rawData !== 'object') {
      return this.createDefaultData();
    }

    let current = { ...rawData };
    let version = typeof current.version === 'number' ? current.version : 1;

    // Migrasi v1 -> v2: dari struktur datar { highScore, theme } ke struktur mode & settings
    if (version === 1) {
      current = {
        version: 2,
        scores: {
          marathon: typeof current.highScore === 'number' ? current.highScore : 0,
          sprint: null,
          ultra: 0
        },
        settings: {
          ...DEFAULT_SETTINGS,
          theme: typeof current.theme === 'string' ? current.theme : DEFAULT_SETTINGS.theme
        },
        keybinds: { ...DEFAULT_KEYBINDS }
      };
      version = 2;
    }

    // Migrasi v2 -> v3: memisahkan statistik lengkap per mode dan menambahkan slot replay
    if (version === 2) {
      const defaults = this.createDefaultData();
      current = {
        version: 3,
        stats: {
          [GAME_MODES.MARATHON]: {
            bestScore: current.scores?.marathon ?? 0,
            bestLines: 0,
            gamesPlayed: (current.scores?.marathon ?? 0) > 0 ? 1 : 0
          },
          [GAME_MODES.SPRINT]: {
            bestTimeMs: current.scores?.sprint ?? null,
            completedRuns: current.scores?.sprint ? 1 : 0,
            gamesPlayed: current.scores?.sprint ? 1 : 0
          },
          [GAME_MODES.ULTRA]: {
            bestScore: current.scores?.ultra ?? 0,
            gamesPlayed: (current.scores?.ultra ?? 0) > 0 ? 1 : 0
          }
        },
        settings: {
          ...defaults.settings,
          ...(current.settings || {})
        },
        keybinds: {
          ...defaults.keybinds,
          ...(current.keybinds || {})
        },
        lastReplay: null
      };
      version = 3;
    }

    // Normalisasi akhir untuk memastikan semua field v3 lengkap jika ada field baru
    return this._sanitizeV3(current);
  }

  /**
   * Memastikan seluruh properti skema v3 valid dan tidak memiliki nilai hilang.
   * @param {object} candidate
   * @returns {object}
   */
  _sanitizeV3(candidate) {
    const defaults = this.createDefaultData();
    return {
      version: CURRENT_SAVE_VERSION,
      stats: {
        [GAME_MODES.MARATHON]: {
          ...defaults.stats[GAME_MODES.MARATHON],
          ...(candidate.stats?.[GAME_MODES.MARATHON] || {})
        },
        [GAME_MODES.SPRINT]: {
          ...defaults.stats[GAME_MODES.SPRINT],
          ...(candidate.stats?.[GAME_MODES.SPRINT] || {})
        },
        [GAME_MODES.ULTRA]: {
          ...defaults.stats[GAME_MODES.ULTRA],
          ...(candidate.stats?.[GAME_MODES.ULTRA] || {})
        }
      },
      settings: {
        ...defaults.settings,
        ...(candidate.settings || {})
      },
      keybinds: {
        ...defaults.keybinds,
        ...(candidate.keybinds || {})
      },
      lastReplay: candidate.lastReplay ?? null
    };
  }

  /**
   * Menyimpan state saat ini ke localStorage.
   */
  save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.data));
    } catch (err) {
      // Jika kuota localStorage penuh (misalnya akibat replay panjang), coba simpan tanpa replay
      console.warn('SaveSystem: Gagal menyimpan penuh, mencoba tanpa lastReplay.', err);
      try {
        const compact = { ...this.data, lastReplay: null };
        this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(compact));
      } catch {
        // Abaikan jika penyimpanan memang tidak diizinkan
      }
    }
  }

  /**
   * Memperbarui pengaturan dan langsung menyimpannya.
   * @param {Partial<typeof DEFAULT_SETTINGS>} partialSettings
   */
  updateSettings(partialSettings) {
    this.data.settings = {
      ...this.data.settings,
      ...partialSettings
    };
    this.save();
    this.eventBus?.emit(EVENTS.SETTINGS_UPDATED, { ...this.data.settings });
  }

  /**
   * Memperbarui pemetaan tombol (keybinding) untuk aksi tertentu.
   * @param {string} action
   * @param {string} keyCode
   */
  updateKeybind(action, keyCode) {
    this.data.keybinds = {
      ...this.data.keybinds,
      [action]: keyCode
    };
    this.save();
    this.eventBus?.emit(EVENTS.SETTINGS_UPDATED, { ...this.data.settings });
  }

  /**
   * Mengembalikan pemetaan tombol ke konfigurasi bawaan.
   */
  resetKeybinds() {
    this.data.keybinds = { ...DEFAULT_KEYBINDS };
    this.save();
    this.eventBus?.emit(EVENTS.SETTINGS_UPDATED, { ...this.data.settings });
  }

  /**
   * Mencatat hasil akhir permainan untuk mode terkait dan memperbarui rekor terbaik.
   * @param {object} result
   * @param {string} result.mode
   * @param {number} result.score
   * @param {number} result.lines
   * @param {number} result.timeMs
   * @param {boolean} result.completed
   * @returns {boolean} True jika mencetak rekor baru
   */
  recordMatchResult({ mode, score, lines, timeMs, completed }) {
    let isNewRecord = false;

    if (mode === GAME_MODES.MARATHON) {
      const mStats = this.data.stats[GAME_MODES.MARATHON];
      mStats.gamesPlayed++;
      if (score > mStats.bestScore) {
        mStats.bestScore = score;
        isNewRecord = true;
      }
      if (lines > mStats.bestLines) {
        mStats.bestLines = lines;
      }
    } else if (mode === GAME_MODES.SPRINT) {
      const sStats = this.data.stats[GAME_MODES.SPRINT];
      sStats.gamesPlayed++;
      if (completed) {
        sStats.completedRuns++;
        if (sStats.bestTimeMs === null || timeMs < sStats.bestTimeMs) {
          sStats.bestTimeMs = timeMs;
          isNewRecord = true;
        }
      }
    } else if (mode === GAME_MODES.ULTRA) {
      const uStats = this.data.stats[GAME_MODES.ULTRA];
      uStats.gamesPlayed++;
      if (score > uStats.bestScore) {
        uStats.bestScore = score;
        isNewRecord = true;
      }
    }

    this.save();
    return isNewRecord;
  }

  /**
   * Menyimpan rekaman replay terakhir.
   * @param {object} replayData
   */
  saveLastReplay(replayData) {
    this.data.lastReplay = replayData;
    this.save();
  }
}
