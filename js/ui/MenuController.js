/**
 * MenuController.js
 * Mengelola overlay Menu Utama, Paused, dan GameOver, termasuk pemilihan mode permainan
 * (Marathon, Sprint 40 Baris, Ultra 2 Menit), statistik rekor terbaik, dan peluncur Replay.
 */

import { GAME_MODES, GAME_STATES } from '../core/Constants.js';
import { formatNumber, formatTimeMs } from '../utils/MathUtils.js';

export class MenuController {
  /**
   * @param {object} deps
   * @param {import('../systems/SaveSystem.js').SaveSystem} deps.saveSystem
   * @param {import('../systems/ReplaySystem.js').ReplaySystem} deps.replaySystem
   * @param {import('../systems/AudioSystem.js').AudioSystem} deps.audioSystem
   */
  constructor({ saveSystem, replaySystem, audioSystem }) {
    this.saveSystem = saveSystem;
    this.replaySystem = replaySystem;
    this.audioSystem = audioSystem;

    this.selectedMode = GAME_MODES.MARATHON;
    this.selectedStartLevel = saveSystem.data.settings.startLevel || 1;

    // Elemen overlay utama
    this.overlays = {
      [GAME_STATES.MENU]: document.getElementById('overlay-menu'),
      [GAME_STATES.PAUSED]: document.getElementById('overlay-paused'),
      [GAME_STATES.GAME_OVER]: document.getElementById('overlay-gameover'),
      [GAME_STATES.SETTINGS]: document.getElementById('overlay-settings')
    };

    // Elemen Menu
    this.modeCards = document.querySelectorAll('[data-mode]');
    this.startLevelInput = document.getElementById('menu-start-level');
    this.startLevelVal = document.getElementById('menu-start-level-val');
    this.btnStartGame = document.getElementById('btn-start-game');
    this.btnWatchReplay = document.getElementById('btn-watch-replay');
    this.replayMetaInfo = document.getElementById('replay-meta-info');
    this.btnOpenSettings = document.getElementById('btn-open-settings');

    // Elemen Rekor Menu
    this.elBestMarathon = document.getElementById('best-marathon');
    this.elBestSprint = document.getElementById('best-sprint');
    this.elBestUltra = document.getElementById('best-ultra');

    // Elemen Paused
    this.btnResume = document.getElementById('btn-resume-game');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseSettings = document.getElementById('btn-pause-settings');
    this.btnPauseMenu = document.getElementById('btn-pause-menu');

    // Elemen Game Over
    this.elGoTitle = document.getElementById('gameover-title');
    this.elGoSubtitle = document.getElementById('gameover-subtitle');
    this.elGoNewRecord = document.getElementById('gameover-new-record');
    this.elGoScore = document.getElementById('go-score');
    this.elGoLines = document.getElementById('go-lines');
    this.elGoTime = document.getElementById('go-time');
    this.elGoTSpins = document.getElementById('go-tspins');
    this.elGoTetrises = document.getElementById('go-tetrises');
    this.elGoCombo = document.getElementById('go-combo');
    this.btnGoReplay = document.getElementById('btn-go-replay');
    this.btnGoRestart = document.getElementById('btn-go-restart');
    this.btnGoMenu = document.getElementById('btn-go-menu');
  }

  /**
   * Menghubungkan seluruh tombol menu dengan callback aksi dari GameEngine.
   */
  bindActions({
    onStartGame,
    onWatchReplay,
    onOpenSettings,
    onResume,
    onRestart,
    onReturnMenu
  }) {
    this.modeCards.forEach((card) => {
      card.addEventListener('click', () => {
        this.audioSystem.playUiClick();
        this.selectedMode = card.dataset.mode;
        this._updateModeSelectionUI();
      });
    });

    if (this.startLevelInput) {
      this.startLevelInput.value = String(this.selectedStartLevel);
      this._updateStartLevelLabel();
      this.startLevelInput.addEventListener('input', () => {
        this.selectedStartLevel = Number(this.startLevelInput.value);
        this._updateStartLevelLabel();
        this.saveSystem.updateSettings({ startLevel: this.selectedStartLevel });
      });
    }

    this.btnStartGame?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onStartGame(this.selectedMode, this.selectedStartLevel);
    });

    this.btnWatchReplay?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onWatchReplay();
    });

    this.btnOpenSettings?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onOpenSettings(GAME_STATES.MENU);
    });

    this.btnResume?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onResume();
    });

    this.btnPauseRestart?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onRestart();
    });

    this.btnPauseSettings?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onOpenSettings(GAME_STATES.PAUSED);
    });

    this.btnPauseMenu?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onReturnMenu();
    });

    this.btnGoReplay?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onWatchReplay();
    });

    this.btnGoRestart?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onRestart();
    });

    this.btnGoMenu?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      onReturnMenu();
    });

    this._updateModeSelectionUI();
    this.refreshMenuStats();
  }

  /**
   * Menampilkan overlay sesuai state aktif dan menyembunyikan sisanya.
   * @param {string} activeState
   */
  showStateOverlay(activeState) {
    for (const [stateName, el] of Object.entries(this.overlays)) {
      if (!el) continue;
      el.classList.toggle('hidden', stateName !== activeState);
    }

    if (activeState === GAME_STATES.MENU) {
      this.refreshMenuStats();
    }
  }

  /**
   * Memperbarui tampilan statistik rekor terbaik & ketersediaan tombol Replay di Menu Utama.
   */
  refreshMenuStats() {
    const stats = this.saveSystem.data.stats;
    if (this.elBestMarathon) {
      this.elBestMarathon.textContent = formatNumber(stats[GAME_MODES.MARATHON].bestScore);
    }
    if (this.elBestSprint) {
      const bestTime = stats[GAME_MODES.SPRINT].bestTimeMs;
      this.elBestSprint.textContent = bestTime !== null ? formatTimeMs(bestTime) : '--:--.--';
    }
    if (this.elBestUltra) {
      this.elBestUltra.textContent = formatNumber(stats[GAME_MODES.ULTRA].bestScore);
    }

    const lastReplay = this.replaySystem.getLastReplay();
    if (this.btnWatchReplay) {
      this.btnWatchReplay.disabled = !lastReplay;
      if (this.replayMetaInfo) {
        this.replayMetaInfo.textContent = lastReplay
          ? `${lastReplay.mode.toUpperCase()} • ${formatNumber(lastReplay.finalScore)} pts (${lastReplay.finalLines}L)`
          : 'Belum ada rekaman tersimpan';
      }
    }
  }

  /**
   * Mengisi ringkasan statistik pada layar Game Over.
   * @param {object} summary
   */
  populateGameOver(summary) {
    const isVictory = summary.completed;
    const isReplay = summary.isReplay;

    if (this.elGoTitle) {
      if (isReplay) {
        this.elGoTitle.textContent = 'REPLAY SELESAI';
      } else if (isVictory) {
        this.elGoTitle.textContent =
          summary.mode === GAME_MODES.SPRINT ? 'SPRINT 40L SELESAI!' : 'WAKTU ULTRA HABIS!';
      } else {
        this.elGoTitle.textContent = 'GAME OVER';
      }
    }

    if (this.elGoSubtitle) {
      const modeNames = {
        [GAME_MODES.MARATHON]: 'Marathon Mode',
        [GAME_MODES.SPRINT]: 'Sprint 40 Baris',
        [GAME_MODES.ULTRA]: 'Ultra 2 Menit'
      };
      this.elGoSubtitle.textContent = modeNames[summary.mode] || 'Tetris';
    }

    if (this.elGoNewRecord) {
      this.elGoNewRecord.classList.toggle('hidden', !summary.isNewRecord || isReplay);
    }

    if (this.elGoScore) this.elGoScore.textContent = formatNumber(summary.score);
    if (this.elGoLines) this.elGoLines.textContent = String(summary.lines);
    if (this.elGoTime) this.elGoTime.textContent = formatTimeMs(summary.timeMs);
    if (this.elGoTSpins) this.elGoTSpins.textContent = String(summary.tSpins);
    if (this.elGoTetrises) this.elGoTetrises.textContent = String(summary.tetrises);
    if (this.elGoCombo) this.elGoCombo.textContent = String(summary.maxCombo);

    if (this.btnGoReplay) {
      this.btnGoReplay.disabled = !this.replaySystem.getLastReplay();
    }
  }

  /**
   * Menyorot kartu mode permainan yang sedang dipilih.
   */
  _updateModeSelectionUI() {
    this.modeCards.forEach((card) => {
      card.classList.toggle('is-selected', card.dataset.mode === this.selectedMode);
    });

    // Level awal hanya relevan pada mode Marathon (Sprint/Ultra standar mulai di level 1)
    if (this.startLevelInput) {
      const levelRow = this.startLevelInput.closest('.level-selector-row');
      if (levelRow) {
        levelRow.classList.toggle('is-dimmed', this.selectedMode !== GAME_MODES.MARATHON);
      }
    }
  }

  _updateStartLevelLabel() {
    if (this.startLevelVal) {
      this.startLevelVal.textContent = String(this.selectedStartLevel);
    }
  }
}
