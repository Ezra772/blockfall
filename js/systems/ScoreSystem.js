/**
 * ScoreSystem.js
 * Mengelola perhitungan skor Tetris modern: line clear dasar, T-Spin (Mini & Full),
 * Back-to-Back (B2B), Combo (Ren), Soft/Hard drop, Perfect Clear, dan progresi level.
 */

import { EVENTS, SCORING_TABLE } from '../core/Constants.js';

export class ScoreSystem {
  /**
   * @param {import('../core/EventBus.js').EventBus|null} [eventBus=null]
   */
  constructor(eventBus = null) {
    this.eventBus = eventBus;
    this.reset(1);
  }

  /**
   * Mengatur ulang seluruh statistik skor ke kondisi awal sesi permainan.
   * @param {number} [startLevel=1]
   */
  reset(startLevel = 1) {
    this.startLevel = Math.max(1, startLevel);
    this.level = this.startLevel;
    this.score = 0;
    this.lines = 0;
    this.combo = -1;       // -1 berarti tidak ada rangkaian combo aktif
    this.maxCombo = 0;
    this.backToBack = false;
    this.tetrises = 0;
    this.tSpins = 0;
    this.perfectClears = 0;
    this._emitUpdate();
  }

  /**
   * Menambahkan poin dari aksi Soft Drop atau Hard Drop.
   * @param {'soft' | 'hard'} dropType
   * @param {number} cellsDropped
   */
  addDropPoints(dropType, cellsDropped) {
    if (cellsDropped <= 0) return;
    const rate =
      dropType === 'hard'
        ? SCORING_TABLE.HARD_DROP_PER_CELL
        : SCORING_TABLE.SOFT_DROP_PER_CELL;
    this.score += cellsDropped * rate;
    this._emitUpdate();
  }

  /**
   * Mengevaluasi dan menerapkan skor setelah bidak terkunci di papan.
   * @param {object} params
   * @param {number} params.linesCleared
   * @param {boolean} [params.isTSpin=false]
   * @param {boolean} [params.isMini=false]
   * @param {boolean} [params.isPerfectClear=false]
   * @param {boolean} [params.autoLevelUp=true] - True untuk Marathon, false/opsional untuk mode lain
   * @returns {{
   *   pointsEarned: number,
   *   label: string,
   *   isB2BApplied: boolean,
   *   comboCount: number,
   *   leveledUp: boolean
   * }}
   */
  processLock({
    linesCleared,
    isTSpin = false,
    isMini = false,
    isPerfectClear = false,
    autoLevelUp = true
  }) {
    let basePoints = 0;
    let label = '';
    let isDifficultClear = false;

    if (isTSpin) {
      this.tSpins++;
      if (isMini) {
        if (linesCleared === 0) {
          basePoints = SCORING_TABLE.T_SPIN_MINI_ZERO;
          label = 'T-SPIN MINI';
        } else if (linesCleared === 1) {
          basePoints = SCORING_TABLE.T_SPIN_MINI_SINGLE;
          label = 'T-SPIN MINI SINGLE';
          isDifficultClear = true;
        } else {
          basePoints = SCORING_TABLE.T_SPIN_MINI_DOUBLE;
          label = 'T-SPIN MINI DOUBLE';
          isDifficultClear = true;
        }
      } else {
        if (linesCleared === 0) {
          basePoints = SCORING_TABLE.T_SPIN_ZERO;
          label = 'T-SPIN';
        } else if (linesCleared === 1) {
          basePoints = SCORING_TABLE.T_SPIN_SINGLE;
          label = 'T-SPIN SINGLE';
          isDifficultClear = true;
        } else if (linesCleared === 2) {
          basePoints = SCORING_TABLE.T_SPIN_DOUBLE;
          label = 'T-SPIN DOUBLE';
          isDifficultClear = true;
        } else if (linesCleared >= 3) {
          basePoints = SCORING_TABLE.T_SPIN_TRIPLE;
          label = 'T-SPIN TRIPLE';
          isDifficultClear = true;
        }
      }
    } else if (linesCleared > 0) {
      if (linesCleared === 1) {
        basePoints = SCORING_TABLE.SINGLE;
        label = 'SINGLE';
      } else if (linesCleared === 2) {
        basePoints = SCORING_TABLE.DOUBLE;
        label = 'DOUBLE';
      } else if (linesCleared === 3) {
        basePoints = SCORING_TABLE.TRIPLE;
        label = 'TRIPLE';
      } else if (linesCleared >= 4) {
        basePoints = SCORING_TABLE.TETRIS;
        label = 'TETRIS';
        isDifficultClear = true;
        this.tetrises++;
      }
    }

    let pointsEarned = basePoints * this.level;
    let isB2BApplied = false;

    // Evaluasi Back-to-Back (berlaku untuk pembersihan sulit berturut-turut)
    if (linesCleared > 0) {
      if (isDifficultClear) {
        if (this.backToBack) {
          pointsEarned = Math.floor(pointsEarned * SCORING_TABLE.B2B_MULTIPLIER);
          isB2BApplied = true;
        }
        this.backToBack = true;
      } else {
        // Pembersihan baris non-sulit memutus rantai Back-to-Back
        this.backToBack = false;
      }

      // Evaluasi Combo (Ren)
      this.combo++;
      if (this.combo > 0) {
        pointsEarned += SCORING_TABLE.COMBO_BASE * this.combo * this.level;
        if (this.combo > this.maxCombo) {
          this.maxCombo = this.combo;
        }
      }
    } else {
      // Mengunci tanpa membersihkan baris memutus rantai Combo (tetapi T-Spin 0 baris tidak memutus B2B)
      this.combo = -1;
    }

    if (isPerfectClear) {
      this.perfectClears++;
      pointsEarned += SCORING_TABLE.PERFECT_CLEAR_BONUS * this.level;
      label = label ? `${label} + ALL CLEAR!` : 'ALL CLEAR!';
    }

    this.score += pointsEarned;
    this.lines += linesCleared;

    let leveledUp = false;
    if (autoLevelUp && linesCleared > 0) {
      const targetLevel = this.startLevel + Math.floor(this.lines / 10);
      if (targetLevel > this.level) {
        this.level = targetLevel;
        leveledUp = true;
        this.eventBus?.emit(EVENTS.LEVEL_UP, { level: this.level });
      }
    }

    if (label) {
      this.eventBus?.emit(EVENTS.ACTION_CALLOUT, {
        label,
        pointsEarned,
        isB2B: isB2BApplied,
        combo: this.combo,
        isPerfectClear
      });
    }

    this._emitUpdate();

    return {
      pointsEarned,
      label,
      isB2BApplied,
      comboCount: Math.max(0, this.combo),
      leveledUp
    };
  }

  /**
   * Mengirimkan snapshot status skor saat ini melalui EventBus.
   */
  _emitUpdate() {
    this.eventBus?.emit(EVENTS.SCORE_UPDATED, this.getSnapshot());
  }

  /**
   * Mengembalikan ringkasan skor saat ini.
   */
  getSnapshot() {
    return {
      score: this.score,
      lines: this.lines,
      level: this.level,
      combo: Math.max(0, this.combo),
      maxCombo: this.maxCombo,
      backToBack: this.backToBack,
      tetrises: this.tetrises,
      tSpins: this.tSpins,
      perfectClears: this.perfectClears
    };
  }
}
