/**
 * HUDController.js
 * Memperbarui elemen antarmuka HUD (skor, baris, level, timer mode, lencana Combo/B2B,
 * notifikasi callout animasi seperti T-Spin / Tetris, dan bar kontrol Replay).
 */

import { EVENTS, GAME_MODES, SIMULATION_CONFIG } from '../core/Constants.js';
import { formatNumber, formatTimeMs } from '../utils/MathUtils.js';

export class HUDController {
  /**
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;

    this.elScore = document.getElementById('hud-score');
    this.elLines = document.getElementById('hud-lines');
    this.elLevel = document.getElementById('hud-level');
    this.elTimer = document.getElementById('hud-timer');
    this.elModeBadge = document.getElementById('hud-mode-badge');
    this.elComboBadge = document.getElementById('hud-combo-badge');
    this.elB2BBadge = document.getElementById('hud-b2b-badge');
    this.elCallout = document.getElementById('board-callout');
    this.elBoardStage = document.querySelector('.board-stage');

    // Kontrol Replay di HUD
    this.elReplayBar = document.getElementById('replay-controls');
    this.elReplayTick = document.getElementById('replay-progress');
    this.elReplaySpeedBtns = document.querySelectorAll('[data-replay-speed]');
    this.elReplayExitBtn = document.getElementById('btn-replay-exit');

    this._calloutTimeout = null;
    this._stageFlashTimeout = null;
    this._lastDisplayedScore = 0;
    this.currentMode = GAME_MODES.MARATHON;
    this._bindEvents();
  }

  /**
   * Menghubungkan HUD ke event sistem dari EventBus.
   */
  _bindEvents() {
    this.eventBus.on(EVENTS.SCORE_UPDATED, (snapshot) => {
      this.updateScoreDisplay(snapshot, this.currentMode);
    });

    this.eventBus.on(EVENTS.ACTION_CALLOUT, ({
      label,
      pointsEarned,
      isB2B,
      combo,
      isPerfectClear
    }) => {
      this.showCallout(label, pointsEarned, isB2B, combo, isPerfectClear);
    });

    this.eventBus.on(EVENTS.LEVEL_UP, ({ level }) => {
      if (!this.elCallout?.classList.contains('is-visible')) {
        this.showCallout(`LEVEL ${level}`, 0, false, 0, false, 'is-levelup');
      }
      this._triggerStageFlash('is-flash-tetris');
    });

    this.eventBus.on(EVENTS.REPLAY_STARTED, () => {
      this.elReplayBar?.classList.remove('hidden');
      this._setActiveSpeedButton(1);
    });

    this.eventBus.on(EVENTS.REPLAY_FINISHED, () => {
      this.elReplayBar?.classList.add('hidden');
    });

    this.eventBus.on(EVENTS.REPLAY_SPEED_CHANGED, ({ speed }) => {
      this._setActiveSpeedButton(speed);
    });
  }

  /**
   * Menyetel label mode di HUD saat permainan dimulai.
   * @param {string} mode
   * @param {boolean} isReplay
   */
  setModeHeader(mode, isReplay = false) {
    this.currentMode = mode;
    const names = {
      [GAME_MODES.MARATHON]: 'MARATHON',
      [GAME_MODES.SPRINT]: 'SPRINT 40L',
      [GAME_MODES.ULTRA]: 'ULTRA 2M'
    };
    const label = names[mode] || 'MARATHON';
    if (this.elModeBadge) {
      this.elModeBadge.textContent = isReplay ? `REPLAY • ${label}` : label;
      this.elModeBadge.classList.toggle('is-replay', isReplay);
    }
  }

  /**
   * Memperbarui angka skor, baris, level, serta indikator Combo dan B2B.
   */
  updateScoreDisplay({ score, lines, level, combo, backToBack }, mode = null) {
    if (this.elScore) {
      this.elScore.textContent = formatNumber(score);
      if (score > this._lastDisplayedScore) {
        this.elScore.classList.remove('is-popping');
        void this.elScore.offsetWidth;
        this.elScore.classList.add('is-popping');
      }
      this._lastDisplayedScore = score;
    }
    if (this.elLevel) this.elLevel.textContent = String(level);

    if (this.elLines) {
      if (mode === GAME_MODES.SPRINT) {
        const remaining = Math.max(0, SIMULATION_CONFIG.SPRINT_TARGET_LINES - lines);
        this.elLines.textContent = `${lines} / 40 (${remaining})`;
      } else {
        this.elLines.textContent = String(lines);
      }
    }

    if (this.elComboBadge) {
      if (combo > 0) {
        this.elComboBadge.textContent = `COMBO x${combo}`;
        this.elComboBadge.classList.remove('hidden');
      } else {
        this.elComboBadge.classList.add('hidden');
      }
    }

    if (this.elB2BBadge) {
      this.elB2BBadge.classList.toggle('hidden', !backToBack);
    }
  }

  /**
   * Memperbarui tampilan waktu (naik untuk Marathon/Sprint, hitung mundur untuk Ultra).
   * @param {string} mode
   * @param {number} elapsedMs
   */
  updateTimer(mode, elapsedMs) {
    if (!this.elTimer) return;
    if (mode === GAME_MODES.ULTRA) {
      const remaining = Math.max(0, SIMULATION_CONFIG.ULTRA_DURATION_MS - elapsedMs);
      this.elTimer.textContent = formatTimeMs(remaining);
      this.elTimer.classList.toggle('is-warning', remaining <= 15000);
    } else {
      this.elTimer.textContent = formatTimeMs(elapsedMs);
      this.elTimer.classList.remove('is-warning');
    }
  }

  /**
   * Memperbarui persentase progres saat pemutaran ulang replay.
   * @param {number} currentTick
   * @param {number} totalTicks
   */
  updateReplayProgress(currentTick, totalTicks) {
    if (!this.elReplayTick || totalTicks <= 0) return;
    const pct = Math.min(100, Math.floor((currentTick / totalTicks) * 100));
    this.elReplayTick.textContent = `${pct}%`;
  }

  /**
   * Menampilkan callout mengambang di atas papan (misal "T-SPIN DOUBLE +1,200").
   */
  showCallout(label, pointsEarned, isB2B, combo, isPerfectClear = false, forcedVariant = '') {
    if (!this.elCallout) return;

    const extras = [];
    if (isB2B) extras.push('BACK-TO-BACK');
    if (combo > 0) extras.push(`COMBO ${combo}`);

    this.elCallout.innerHTML = `
      <span class="callout-title">${label}</span>
      ${extras.length ? `<span class="callout-sub">${extras.join(' • ')}</span>` : ''}
      ${pointsEarned > 0 ? `<span class="callout-pts">+${formatNumber(pointsEarned)}</span>` : ''}
    `;

    this.elCallout.classList.remove('is-visible', 'is-tspin', 'is-tetris', 'is-allclear', 'is-levelup');
    if (forcedVariant) {
      this.elCallout.classList.add(forcedVariant);
    } else if (isPerfectClear) {
      this.elCallout.classList.add('is-allclear');
      this._triggerStageFlash('is-flash-tetris');
    } else if (label.includes('T-SPIN')) {
      this.elCallout.classList.add('is-tspin');
      this._triggerStageFlash('is-flash-tspin');
    } else if (label.includes('TETRIS')) {
      this.elCallout.classList.add('is-tetris');
      this._triggerStageFlash('is-flash-tetris');
    }

    // Paksa reflow agar animasi CSS dapat diputar ulang secara instan
    void this.elCallout.offsetWidth;
    this.elCallout.classList.add('is-visible');

    clearTimeout(this._calloutTimeout);
    this._calloutTimeout = setTimeout(() => {
      this.elCallout.classList.remove('is-visible');
    }, 1150);
  }

  /**
   * Memicu kilau bingkai luar board-stage pada aksi besar (Tetris / T-Spin / Level Up).
   * @param {string} flashClass
   */
  _triggerStageFlash(flashClass) {
    if (!this.elBoardStage) return;
    this.elBoardStage.classList.remove('is-flash-tetris', 'is-flash-tspin');
    void this.elBoardStage.offsetWidth;
    this.elBoardStage.classList.add(flashClass);

    clearTimeout(this._stageFlashTimeout);
    this._stageFlashTimeout = setTimeout(() => {
      this.elBoardStage.classList.remove('is-flash-tetris', 'is-flash-tspin');
    }, 450);
  }

  /**
   * Menandai tombol kecepatan replay yang sedang aktif.
   * @param {number} speed
   */
  _setActiveSpeedButton(speed) {
    this.elReplaySpeedBtns.forEach((btn) => {
      const btnSpeed = Number(btn.dataset.replaySpeed);
      btn.classList.toggle('is-active', btnSpeed === speed);
    });
  }

  /**
   * Mendaftarkan callback tombol kontrol replay (kecepatan & keluar).
   */
  bindReplayControls({ onSpeedChange, onExit }) {
    this.elReplaySpeedBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        onSpeedChange(Number(btn.dataset.replaySpeed));
      });
    });

    this.elReplayExitBtn?.addEventListener('click', () => {
      onExit();
    });
  }
}
