/**
 * InputManager.js
 * Mengelola seluruh input keyboard dan sentuh (virtual/swipe), mendukung key rebinding dinamis,
 * serta implementasi presisi DAS (Delayed Auto Shift) dan ARR (Auto Repeat Rate) per tick simulasi.
 */

import {
  ACTION_BITS,
  ACTIONS,
  DEFAULT_KEYBINDS,
  DEFAULT_SETTINGS,
  EVENTS
} from '../core/Constants.js';

export class InputManager {
  /**
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;

    this.keybinds = { ...DEFAULT_KEYBINDS };
    /** @type {Map<string, string>} Pemetaan balik keyCode -> actionName */
    this.codeToAction = new Map();
    this._rebuildReverseMap();

    this.dasMs = DEFAULT_SETTINGS.dasMs;
    this.arrMs = DEFAULT_SETTINGS.arrMs;

    // Status tombol fisik & virtual yang sedang ditekan
    this._heldActions = new Set();
    this._virtualHeld = new Set();
    this._pendingEdgeBits = 0;

    // State internal DAS/ARR horizontal
    this._lastHorizontalDir = 0; // -1 kiri, 1 kanan, 0 tidak ada
    this._prevActiveDir = 0;
    this._dasElapsed = 0;
    this._arrElapsed = 0;

    // Mode penangkapan tombol untuk key rebinding di Settings
    this._rebindCallback = null;
    this._enabled = true;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = this._handleBlur.bind(this);

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
    }
  }

  /**
   * Memperbarui peta terbalik dari kode tombol keyboard ke nama aksi game.
   */
  _rebuildReverseMap() {
    this.codeToAction.clear();
    for (const [action, code] of Object.entries(this.keybinds)) {
      if (code) {
        this.codeToAction.set(code, action);
      }
    }
  }

  /**
   * Menerapkan konfigurasi keybinds & DAS/ARR baru dari SaveSystem/Settings.
   * @param {object} config
   * @param {Record<string, string>} [config.keybinds]
   * @param {number} [config.dasMs]
   * @param {number} [config.arrMs]
   */
  configure({ keybinds, dasMs, arrMs }) {
    if (keybinds) {
      this.keybinds = { ...DEFAULT_KEYBINDS, ...keybinds };
      this._rebuildReverseMap();
    }
    if (typeof dasMs === 'number') {
      this.dasMs = Math.max(20, Math.min(400, dasMs));
    }
    if (typeof arrMs === 'number') {
      this.arrMs = Math.max(0, Math.min(150, arrMs));
    }
  }

  /**
   * Memulai penangkapan tombol berikutnya untuk mengganti keybind suatu aksi.
   * @param {(code: string | null) => void} callback - Menerima e.code atau null jika dibatalkan
   */
  listenForRebind(callback) {
    this._rebindCallback = callback;
  }

  /**
   * Membatalkan mode penangkapan keybind.
   */
  cancelRebind() {
    this._rebindCallback = null;
  }

  /**
   * Mengaktifkan atau menonaktifkan pemrosesan input gameplay.
   * @param {boolean} enabled
   */
  setEnabled(enabled) {
    this._enabled = enabled;
    if (!enabled) {
      this.resetStates();
    }
  }

  /**
   * Mengosongkan semua state tombol tertahan (misalnya saat Pause atau pindah state).
   */
  resetStates() {
    this._heldActions.clear();
    this._virtualHeld.clear();
    this._pendingEdgeBits = 0;
    this._lastHorizontalDir = 0;
    this._prevActiveDir = 0;
    this._dasElapsed = 0;
    this._arrElapsed = 0;
  }

  /**
   * Menangani event keydown browser.
   * @param {KeyboardEvent} e
   */
  _handleKeyDown(e) {
    // Jika sedang menunggu rebind di Settings, tangkap tombol apa pun
    if (this._rebindCallback) {
      e.preventDefault();
      e.stopPropagation();
      const cb = this._rebindCallback;
      this._rebindCallback = null;
      cb(e.code === 'Escape' ? null : e.code);
      return;
    }

    const action = this.codeToAction.get(e.code);
    if (!action) return;

    // Cegah scroll halaman saat menekan tombol panah atau spasi
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.repeat) return;

    // Aksi Pause dipancarkan langsung agar tetap responsif saat game di-pause
    if (action === ACTIONS.PAUSE) {
      this.eventBus.emit(EVENTS.INPUT_ACTION, { action: ACTIONS.PAUSE });
      return;
    }

    if (!this._enabled) return;

    this._onActionPressed(action, false);
  }

  /**
   * Menangani event keyup browser.
   * @param {KeyboardEvent} e
   */
  _handleKeyUp(e) {
    const action = this.codeToAction.get(e.code);
    if (!action) return;

    this._heldActions.delete(action);
    this._updateHorizontalPriorityOnRelease(action);
  }

  /**
   * Menjaga keamanan state apabila jendela kehilangan fokus.
   */
  _handleBlur() {
    this.resetStates();
  }

  /**
   * Dipanggil saat aksi mulai ditekan (baik dari keyboard maupun sentuh).
   * @param {string} action
   * @param {boolean} [isVirtual=false] - True jika berasal dari tombol sentuh virtual
   */
  _onActionPressed(action, isVirtual = false) {
    if (!isVirtual) {
      this._heldActions.add(action);
    }

    if (action === ACTIONS.MOVE_LEFT) {
      this._lastHorizontalDir = -1;
    } else if (action === ACTIONS.MOVE_RIGHT) {
      this._lastHorizontalDir = 1;
    } else if (action === ACTIONS.HARD_DROP) {
      this._pendingEdgeBits |= ACTION_BITS.HARD_DROP;
    } else if (action === ACTIONS.ROTATE_CW) {
      this._pendingEdgeBits |= ACTION_BITS.ROTATE_CW;
    } else if (action === ACTIONS.ROTATE_CCW) {
      this._pendingEdgeBits |= ACTION_BITS.ROTATE_CCW;
    } else if (action === ACTIONS.HOLD) {
      this._pendingEdgeBits |= ACTION_BITS.HOLD;
    }
  }

  /**
   * Mengatur prioritas arah horizontal saat salah satu tombol arah dilepas.
   * @param {string} releasedAction
   */
  _updateHorizontalPriorityOnRelease(releasedAction) {
    const leftHeld = this._isActionHeld(ACTIONS.MOVE_LEFT);
    const rightHeld = this._isActionHeld(ACTIONS.MOVE_RIGHT);

    if (releasedAction === ACTIONS.MOVE_LEFT && rightHeld) {
      this._lastHorizontalDir = 1;
    } else if (releasedAction === ACTIONS.MOVE_RIGHT && leftHeld) {
      this._lastHorizontalDir = -1;
    } else if (!leftHeld && !rightHeld) {
      this._lastHorizontalDir = 0;
    }
  }

  /**
   * Mengubah status tombol virtual (digunakan oleh TouchController).
   * @param {string} action
   * @param {boolean} pressed
   */
  setVirtualAction(action, pressed) {
    if (action === ACTIONS.PAUSE) {
      if (pressed) {
        this.eventBus.emit(EVENTS.INPUT_ACTION, { action: ACTIONS.PAUSE });
      }
      return;
    }

    if (!this._enabled) return;

    if (pressed) {
      if (!this._virtualHeld.has(action)) {
        this._virtualHeld.add(action);
        this._onActionPressed(action, true);
      }
    } else {
      this._virtualHeld.delete(action);
      this._updateHorizontalPriorityOnRelease(action);
    }
  }

  /**
   * Memicu aksi satu kali dari gesture sentuh (misal swipe atau tap cepat).
   * @param {string} action
   */
  triggerVirtualPulse(action) {
    if (!this._enabled) return;
    if (action === ACTIONS.HARD_DROP) this._pendingEdgeBits |= ACTION_BITS.HARD_DROP;
    if (action === ACTIONS.ROTATE_CW) this._pendingEdgeBits |= ACTION_BITS.ROTATE_CW;
    if (action === ACTIONS.ROTATE_CCW) this._pendingEdgeBits |= ACTION_BITS.ROTATE_CCW;
    if (action === ACTIONS.HOLD) this._pendingEdgeBits |= ACTION_BITS.HOLD;
    if (action === ACTIONS.MOVE_LEFT) this._pendingEdgeBits |= ACTION_BITS.MOVE_LEFT;
    if (action === ACTIONS.MOVE_RIGHT) this._pendingEdgeBits |= ACTION_BITS.MOVE_RIGHT;
    if (action === ACTIONS.SOFT_DROP) this._pendingEdgeBits |= ACTION_BITS.SOFT_DROP_STEP;
  }

  /**
   * Memeriksa apakah suatu aksi sedang ditahan (fisik atau virtual).
   * @param {string} action
   * @returns {boolean}
   */
  _isActionHeld(action) {
    return this._heldActions.has(action) || this._virtualHeld.has(action);
  }

  /**
   * Mengambil bitmask aksi untuk satu fixed tick simulasi, sekaligus memproses timer DAS/ARR.
   * @param {number} dt - Delta waktu fixed tick dalam ms
   * @returns {number} Bitmask ACTION_BITS
   */
  sampleTick(dt) {
    let bitmask = this._pendingEdgeBits;
    this._pendingEdgeBits = 0;

    // Tentukan arah horizontal aktif berdasarkan penekanan terakhir
    const leftHeld = this._isActionHeld(ACTIONS.MOVE_LEFT);
    const rightHeld = this._isActionHeld(ACTIONS.MOVE_RIGHT);
    let activeDir = 0;

    if (leftHeld && rightHeld) {
      activeDir = this._lastHorizontalDir || 1;
    } else if (leftHeld) {
      activeDir = -1;
    } else if (rightHeld) {
      activeDir = 1;
    }

    if (activeDir !== 0) {
      if (activeDir !== this._prevActiveDir) {
        // Baru ditekan atau berpindah arah: geser 1 kali seketika, mulai DAS
        bitmask |= activeDir === -1 ? ACTION_BITS.MOVE_LEFT : ACTION_BITS.MOVE_RIGHT;
        this._dasElapsed = 0;
        this._arrElapsed = 0;
      } else {
        this._dasElapsed += dt;
        if (this._dasElapsed >= this.dasMs) {
          if (this.arrMs <= 0) {
            // ARR 0ms: geser cepat setiap tick simulasi (60Hz)
            bitmask |= activeDir === -1 ? ACTION_BITS.MOVE_LEFT : ACTION_BITS.MOVE_RIGHT;
          } else {
            this._arrElapsed += dt;
            if (this._arrElapsed >= this.arrMs) {
              this._arrElapsed -= this.arrMs;
              bitmask |= activeDir === -1 ? ACTION_BITS.MOVE_LEFT : ACTION_BITS.MOVE_RIGHT;
            }
          }
        }
      }
    } else {
      this._dasElapsed = 0;
      this._arrElapsed = 0;
    }

    this._prevActiveDir = activeDir;

    if (this._isActionHeld(ACTIONS.SOFT_DROP)) {
      bitmask |= ACTION_BITS.SOFT_DROP;
    }

    return bitmask;
  }

  /**
   * Melepas event listener global saat aplikasi dihancurkan.
   */
  destroy() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._onBlur);
    }
  }
}
