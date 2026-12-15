/**
 * SettingsController.js
 * Mengelola layar Pengaturan (Settings): pemilih tema berbasis CSS variables,
 * penyetelan DAS/ARR, sensitivitas Soft Drop, kontrol audio Web Audio API,
 * dan antarmuka interaktif Key Rebinding.
 */

import { ACTIONS } from '../core/Constants.js';

const ACTION_LABELS = {
  [ACTIONS.MOVE_LEFT]: 'Geser Kiri',
  [ACTIONS.MOVE_RIGHT]: 'Geser Kanan',
  [ACTIONS.SOFT_DROP]: 'Soft Drop',
  [ACTIONS.HARD_DROP]: 'Hard Drop',
  [ACTIONS.ROTATE_CW]: 'Putar Kanan (CW)',
  [ACTIONS.ROTATE_CCW]: 'Putar Kiri (CCW)',
  [ACTIONS.HOLD]: 'Hold Bidak',
  [ACTIONS.PAUSE]: 'Jeda (Pause)'
};

export class SettingsController {
  /**
   * @param {object} deps
   * @param {import('../systems/SaveSystem.js').SaveSystem} deps.saveSystem
   * @param {import('../systems/ThemeSystem.js').ThemeSystem} deps.themeSystem
   * @param {import('../systems/InputManager.js').InputManager} deps.inputManager
   * @param {import('../systems/AudioSystem.js').AudioSystem} deps.audioSystem
   */
  constructor({ saveSystem, themeSystem, inputManager, audioSystem }) {
    this.saveSystem = saveSystem;
    this.themeSystem = themeSystem;
    this.inputManager = inputManager;
    this.audioSystem = audioSystem;

    this.themeListEl = document.getElementById('theme-list');
    this.dasSlider = document.getElementById('setting-das');
    this.dasVal = document.getElementById('setting-das-val');
    this.arrSlider = document.getElementById('setting-arr');
    this.arrVal = document.getElementById('setting-arr-val');
    this.softDropSlider = document.getElementById('setting-softdrop');
    this.softDropVal = document.getElementById('setting-softdrop-val');
    this.volumeSlider = document.getElementById('setting-volume');
    this.volumeVal = document.getElementById('setting-volume-val');
    this.mutedCheckbox = document.getElementById('setting-muted');
    this.ghostCheckbox = document.getElementById('setting-ghost');

    this.keybindListEl = document.getElementById('keybind-list');
    this.btnResetKeybinds = document.getElementById('btn-reset-keybinds');
    this.btnCloseSettings = document.getElementById('btn-close-settings');

    this._activeRebindAction = null;
    this._onCloseCallback = null;

    this._buildThemeButtons();
    this._bindControls();
    this.syncFromSave();
  }

  /**
   * Menentukan callback ketika tombol Tutup/Simpan pada Settings ditekan.
   * @param {() => void} onClose
   */
  setOnClose(onClose) {
    this._onCloseCallback = onClose;
  }

  /**
   * Membangun tombol pilihan tema dari daftar ThemeSystem.
   */
  _buildThemeButtons() {
    if (!this.themeListEl) return;
    this.themeListEl.innerHTML = '';

    for (const theme of this.themeSystem.getThemes()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-chip';
      btn.dataset.themeId = theme.id;
      btn.innerHTML = `
        <span class="theme-chip-name">${theme.name}</span>
        <span class="theme-chip-desc">${theme.description}</span>
      `;
      btn.addEventListener('click', () => {
        this.audioSystem.playUiClick();
        this.themeSystem.applyTheme(theme.id);
        this.saveSystem.updateSettings({ theme: theme.id });
        this._highlightActiveTheme(theme.id);
      });
      this.themeListEl.appendChild(btn);
    }
  }

  /**
   * Menghubungkan seluruh slider dan checkbox pengaturan ke SaveSystem & InputManager.
   */
  _bindControls() {
    this.dasSlider?.addEventListener('input', () => {
      const dasMs = Number(this.dasSlider.value);
      if (this.dasVal) this.dasVal.textContent = `${dasMs} ms`;
      this.saveSystem.updateSettings({ dasMs });
      this.inputManager.configure({ dasMs });
    });

    this.arrSlider?.addEventListener('input', () => {
      const arrMs = Number(this.arrSlider.value);
      if (this.arrVal) this.arrVal.textContent = `${arrMs} ms`;
      this.saveSystem.updateSettings({ arrMs });
      this.inputManager.configure({ arrMs });
    });

    this.softDropSlider?.addEventListener('input', () => {
      const softDropFactor = Number(this.softDropSlider.value);
      if (this.softDropVal) this.softDropVal.textContent = `${softDropFactor}x`;
      this.saveSystem.updateSettings({ softDropFactor });
    });

    this.volumeSlider?.addEventListener('input', () => {
      const sfxVolume = Number(this.volumeSlider.value) / 100;
      if (this.volumeVal) this.volumeVal.textContent = `${this.volumeSlider.value}%`;
      this.saveSystem.updateSettings({ sfxVolume });
    });

    this.mutedCheckbox?.addEventListener('change', () => {
      this.saveSystem.updateSettings({ muted: this.mutedCheckbox.checked });
    });

    this.ghostCheckbox?.addEventListener('change', () => {
      this.saveSystem.updateSettings({ ghostEnabled: this.ghostCheckbox.checked });
    });

    this.btnResetKeybinds?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      this.inputManager.cancelRebind();
      this._activeRebindAction = null;
      this.saveSystem.resetKeybinds();
      this.inputManager.configure({ keybinds: this.saveSystem.data.keybinds });
      this._renderKeybinds();
    });

    this.btnCloseSettings?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      this.inputManager.cancelRebind();
      this._activeRebindAction = null;
      this._renderKeybinds();
      this._onCloseCallback?.();
    });
  }

  /**
   * Menyinkronkan nilai seluruh kontrol UI Settings dari SaveSystem.
   */
  syncFromSave() {
    const { settings } = this.saveSystem.data;

    if (this.dasSlider) this.dasSlider.value = String(settings.dasMs);
    if (this.dasVal) this.dasVal.textContent = `${settings.dasMs} ms`;

    if (this.arrSlider) this.arrSlider.value = String(settings.arrMs);
    if (this.arrVal) this.arrVal.textContent = `${settings.arrMs} ms`;

    if (this.softDropSlider) this.softDropSlider.value = String(settings.softDropFactor);
    if (this.softDropVal) this.softDropVal.textContent = `${settings.softDropFactor}x`;

    const volPct = Math.round((settings.sfxVolume ?? 0.6) * 100);
    if (this.volumeSlider) this.volumeSlider.value = String(volPct);
    if (this.volumeVal) this.volumeVal.textContent = `${volPct}%`;

    if (this.mutedCheckbox) this.mutedCheckbox.checked = Boolean(settings.muted);
    if (this.ghostCheckbox) this.ghostCheckbox.checked = Boolean(settings.ghostEnabled);

    this._highlightActiveTheme(settings.theme);
    this._renderKeybinds();
  }

  /**
   * Menyorot tombol tema yang sedang digunakan.
   * @param {string} activeThemeId
   */
  _highlightActiveTheme(activeThemeId) {
    if (!this.themeListEl) return;
    this.themeListEl.querySelectorAll('.theme-chip').forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.themeId === activeThemeId);
    });
  }

  /**
   * Merender daftar pemetaan tombol (keybindings) dengan tombol rebind interaktif.
   */
  _renderKeybinds() {
    if (!this.keybindListEl) return;
    this.keybindListEl.innerHTML = '';

    const keybinds = this.saveSystem.data.keybinds;

    for (const [action, label] of Object.entries(ACTION_LABELS)) {
      const row = document.createElement('div');
      row.className = 'keybind-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'keybind-label';
      nameEl.textContent = label;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'keybind-btn';

      const isListening = this._activeRebindAction === action;
      btn.classList.toggle('is-listening', isListening);
      btn.textContent = isListening
        ? 'Tekan tombol...'
        : this._formatKeyCode(keybinds[action]);

      btn.addEventListener('click', () => {
        this.audioSystem.playUiClick();
        this._startRebind(action);
      });

      row.appendChild(nameEl);
      row.appendChild(btn);
      this.keybindListEl.appendChild(row);
    }
  }

  /**
   * Memulai penangkapan tombol baru untuk sebuah aksi.
   * @param {string} action
   */
  _startRebind(action) {
    this._activeRebindAction = action;
    this._renderKeybinds();

    this.inputManager.listenForRebind((newCode) => {
      if (newCode) {
        // Jika tombol yang sama sudah dipakai aksi lain, tukar posisinya agar tidak konflik
        const currentBinds = { ...this.saveSystem.data.keybinds };
        const previousCodeForAction = currentBinds[action];

        for (const [otherAction, otherCode] of Object.entries(currentBinds)) {
          if (otherAction !== action && otherCode === newCode) {
            this.saveSystem.updateKeybind(otherAction, previousCodeForAction);
          }
        }

        this.saveSystem.updateKeybind(action, newCode);
        this.inputManager.configure({ keybinds: this.saveSystem.data.keybinds });
      }

      this._activeRebindAction = null;
      this._renderKeybinds();
    });
  }

  /**
   * Memformat `KeyboardEvent.code` agar mudah dibaca pengguna.
   * @param {string} code
   * @returns {string}
   */
  _formatKeyCode(code) {
    if (!code) return '-';
    return code
      .replace(/^Key/, '')
      .replace(/^Digit/, '')
      .replace('ArrowLeft', '← Left')
      .replace('ArrowRight', '→ Right')
      .replace('ArrowUp', '↑ Up')
      .replace('ArrowDown', '↓ Down');
  }
}
