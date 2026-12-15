/**
 * GameEngine.js
 * Orkestrator utama aplikasi Tetris. Mengintegrasikan GameLoop (fixed timestep + interpolasi),
 * StateMachine (Menu, Playing, Paused, GameOver, Settings), EventBus, seluruh entitas & sistem.
 */

import {
  ACTION_BITS,
  ACTIONS,
  BOARD_CONFIG,
  EVENTS,
  GAME_MODES,
  GAME_STATES,
  SIMULATION_CONFIG,
  getGravityIntervalMs
} from './Constants.js';
import { GameLoop } from './GameLoop.js';
import { StateMachine } from './StateMachine.js';
import { Board } from '../entities/Board.js';
import { Tetromino } from '../entities/Tetromino.js';
import { BagRandomizer } from '../entities/BagRandomizer.js';
import { PRNG } from '../utils/PRNG.js';

export class GameEngine {
  /**
   * @param {object} deps
   */
  constructor({
    eventBus,
    saveSystem,
    themeSystem,
    audioSystem,
    inputManager,
    scoreSystem,
    replaySystem,
    renderer,
    hudController,
    menuController,
    settingsController,
    touchController
  }) {
    this.eventBus = eventBus;
    this.saveSystem = saveSystem;
    this.themeSystem = themeSystem;
    this.audioSystem = audioSystem;
    this.inputManager = inputManager;
    this.scoreSystem = scoreSystem;
    this.replaySystem = replaySystem;
    this.renderer = renderer;
    this.hudController = hudController;
    this.menuController = menuController;
    this.settingsController = settingsController;
    this.touchController = touchController;

    // Entitas inti permainan
    this.board = new Board();
    this.bag = new BagRandomizer();
    /** @type {Tetromino|null} */
    this.activePiece = null;
    /** @type {string|null} */
    this.holdType = null;
    this.canHold = true;

    // Status sesi permainan aktif
    this.activeMode = GAME_MODES.MARATHON;
    this.activeStartLevel = 1;
    this.isReplayMode = false;
    this.tickCount = 0;
    this.elapsedMs = 0;
    this.gravityAccumMs = 0;
    this._settingsReturnState = GAME_STATES.MENU;

    // Mesin Status & Fixed Timestep Loop
    this.fsm = new StateMachine(this.eventBus);
    this.loop = new GameLoop({
      onUpdate: (dt) => this.fsm.update(dt),
      onRender: (alpha, now) => this.fsm.render(alpha, now)
    });

    this._registerStates();
    this._bindGlobalEvents();
    this._wireUI();
  }

  /**
   * Memulai aplikasi dengan memuat data tersimpan, tema, dan masuk ke state Menu.
   */
  boot() {
    const saved = this.saveSystem.load();
    this.themeSystem.applyTheme(saved.settings.theme);
    this.audioSystem.setVolume(saved.settings.sfxVolume);
    this.audioSystem.setMuted(saved.settings.muted);
    this.inputManager.configure({
      keybinds: saved.keybinds,
      dasMs: saved.settings.dasMs,
      arrMs: saved.settings.arrMs
    });

    if (saved.lastReplay) {
      this.replaySystem.setSavedReplay(saved.lastReplay);
    }

    this.settingsController.syncFromSave();
    this.menuController.refreshMenuStats();

    this.fsm.change(GAME_STATES.MENU);
    this.loop.start();
  }

  /**
   * Mendaftarkan kelima state utama pada StateMachine.
   */
  _registerStates() {
    this.fsm.register(GAME_STATES.MENU, {
      onEnter: () => {
        this.replaySystem.stopPlayback();
        this.loop.setTimeScale(1);
        this.inputManager.setEnabled(false);
        this.menuController.showStateOverlay(GAME_STATES.MENU);
      },
      onRender: (alpha) => {
        this._renderScene(alpha);
      }
    });

    this.fsm.register(GAME_STATES.PLAYING, {
      onEnter: (params = {}, prevState) => {
        this.menuController.showStateOverlay(GAME_STATES.PLAYING);
        const isResuming = prevState === GAME_STATES.PAUSED && !params.restart;

        if (!isResuming) {
          this._initializeMatch(params);
        }

        if (this.isReplayMode) {
          this.inputManager.setEnabled(false);
          this.loop.setTimeScale(this.replaySystem.playbackSpeed);
        } else {
          this.inputManager.setEnabled(true);
          this.loop.setTimeScale(1);
        }
      },
      onUpdate: (dt) => {
        this._updatePlayingTick(dt);
      },
      onRender: (alpha) => {
        this._renderScene(alpha);
      }
    });

    this.fsm.register(GAME_STATES.PAUSED, {
      onEnter: () => {
        this.inputManager.setEnabled(false);
        this.loop.setTimeScale(1);
        this.menuController.showStateOverlay(GAME_STATES.PAUSED);
        this.eventBus.emit(EVENTS.GAME_PAUSED, {});
      },
      onRender: () => {
        this._renderScene(1);
      }
    });

    this.fsm.register(GAME_STATES.GAME_OVER, {
      onEnter: (summary = {}) => {
        this.inputManager.setEnabled(false);
        this.loop.setTimeScale(1);
        this.menuController.populateGameOver(summary);
        this.menuController.showStateOverlay(GAME_STATES.GAME_OVER);
        this.eventBus.emit(EVENTS.GAME_OVER, summary);
      },
      onRender: () => {
        this._renderScene(1);
      }
    });

    this.fsm.register(GAME_STATES.SETTINGS, {
      onEnter: (params = {}) => {
        this._settingsReturnState = params.returnTo || GAME_STATES.MENU;
        this.inputManager.setEnabled(false);
        this.settingsController.syncFromSave();
        this.menuController.showStateOverlay(GAME_STATES.SETTINGS);
      },
      onRender: () => {
        this._renderScene(1);
      }
    });
  }

  /**
   * Menghubungkan event global seperti aksi Pause, Replay exit, dan audio unlock.
   */
  _bindGlobalEvents() {
    this.eventBus.on(EVENTS.INPUT_ACTION, ({ action }) => {
      if (action === ACTIONS.PAUSE) {
        if (this.fsm.is(GAME_STATES.PLAYING)) {
          this.fsm.change(GAME_STATES.PAUSED);
        } else if (this.fsm.is(GAME_STATES.PAUSED)) {
          this.eventBus.emit(EVENTS.GAME_RESUMED, {});
          this.fsm.change(GAME_STATES.PLAYING);
        } else if (this.fsm.is(GAME_STATES.SETTINGS)) {
          this.fsm.change(this._settingsReturnState);
        }
      }
    });

    if (typeof window !== 'undefined') {
      const unlockOnce = () => {
        this.audioSystem.unlock();
        window.removeEventListener('pointerdown', unlockOnce);
        window.removeEventListener('keydown', unlockOnce);
      };
      window.addEventListener('pointerdown', unlockOnce);
      window.addEventListener('keydown', unlockOnce);
    }
  }

  /**
   * Menghubungkan callback UI dari MenuController, SettingsController, dan HUDController.
   */
  _wireUI() {
    this.menuController.bindActions({
      onStartGame: (mode, startLevel) => {
        this.audioSystem.unlock();
        this.fsm.change(GAME_STATES.PLAYING, { mode, startLevel, restart: true });
      },
      onWatchReplay: () => {
        const lastReplay = this.replaySystem.getLastReplay();
        if (!lastReplay) return;
        this.audioSystem.unlock();
        this.fsm.change(GAME_STATES.PLAYING, {
          mode: lastReplay.mode,
          startLevel: lastReplay.startLevel,
          replayData: lastReplay,
          restart: true
        });
      },
      onOpenSettings: (returnTo) => {
        this.fsm.change(GAME_STATES.SETTINGS, { returnTo });
      },
      onResume: () => {
        this.eventBus.emit(EVENTS.GAME_RESUMED, {});
        this.fsm.change(GAME_STATES.PLAYING);
      },
      onRestart: () => {
        this.fsm.change(GAME_STATES.PLAYING, {
          mode: this.activeMode,
          startLevel: this.activeStartLevel,
          replayData: this.isReplayMode ? this.replaySystem.getLastReplay() : null,
          restart: true
        });
      },
      onReturnMenu: () => {
        this.replaySystem.stopRecording({
          score: this.scoreSystem.score,
          lines: this.scoreSystem.lines,
          timeMs: this.elapsedMs,
          totalTicks: this.tickCount
        });
        this.fsm.change(GAME_STATES.MENU);
      }
    });

    this.settingsController.setOnClose(() => {
      this.fsm.change(this._settingsReturnState);
    });

    this.hudController.bindReplayControls({
      onSpeedChange: (speed) => {
        this.replaySystem.setPlaybackSpeed(speed);
        if (this.fsm.is(GAME_STATES.PLAYING) && this.isReplayMode) {
          this.loop.setTimeScale(speed);
        }
      },
      onExit: () => {
        this.replaySystem.stopPlayback();
        this.fsm.change(GAME_STATES.MENU);
      }
    });
  }

  /**
   * Mempersiapkan papan, randomizer, skor, dan perekaman/pemutaran replay untuk sesi baru.
   */
  _initializeMatch(params) {
    const replayData = params.replayData || null;
    this.isReplayMode = Boolean(replayData);

    this.activeMode = replayData ? replayData.mode : (params.mode || GAME_MODES.MARATHON);
    this.activeStartLevel = replayData
      ? replayData.startLevel
      : (this.activeMode === GAME_MODES.MARATHON ? (params.startLevel || 1) : 1);

    const seed = replayData ? replayData.seed : PRNG.generateSeed();

    this.board.reset();
    this.bag.reset(seed);
    this.scoreSystem.reset(this.activeStartLevel);
    this.renderer.resetEffects();

    this.activePiece = null;
    this.holdType = null;
    this.canHold = true;
    this.tickCount = 0;
    this.elapsedMs = 0;
    this.gravityAccumMs = 0;

    if (this.isReplayMode) {
      this.replaySystem.startPlayback(replayData);
    } else {
      this.replaySystem.stopPlayback();
      this.replaySystem.startRecording({
        mode: this.activeMode,
        startLevel: this.activeStartLevel,
        seed
      });
    }

    this.hudController.setModeHeader(this.activeMode, this.isReplayMode);
    this.hudController.updateScoreDisplay(this.scoreSystem.getSnapshot(), this.activeMode);
    this.hudController.updateTimer(this.activeMode, 0);

    this._spawnPiece();
    this.eventBus.emit(EVENTS.GAME_STARTED, {
      mode: this.activeMode,
      seed,
      isReplay: this.isReplayMode
    });
  }

  /**
   * Memunculkan bidak baru dari 7-bag randomizer atau dari slot Hold.
   * @param {string} [forcedType]
   * @returns {boolean} False jika posisi spawn bertabrakan (Block Out / Game Over)
   */
  _spawnPiece(forcedType = null) {
    const type = forcedType || this.bag.next();
    const piece = new Tetromino(type, BOARD_CONFIG.SPAWN_X, BOARD_CONFIG.SPAWN_Y);

    if (this.board.collides(piece.getMatrix(), piece.x, piece.y)) {
      this.activePiece = null;
      return false;
    }

    piece.snapshotPosition();
    this.activePiece = piece;
    this.gravityAccumMs = 0;
    this.eventBus.emit(EVENTS.PIECE_SPAWNED, { type });
    return true;
  }

  /**
   * Satu langkah simulasi deterministik (Fixed Timestep 60Hz).
   * @param {number} dt
   */
  _updatePlayingTick(dt) {
    this.renderer.updateEffects(dt);

    if (!this.activePiece) return;

    // Simpan posisi awal tick untuk interpolasi render
    this.activePiece.snapshotPosition();

    const currentTick = this.tickCount;
    let bitmask = 0;

    if (this.isReplayMode) {
      bitmask = this.replaySystem.getBitmaskForTick(currentTick);
      const replayData = this.replaySystem.getLastReplay();
      if (replayData) {
        this.hudController.updateReplayProgress(currentTick, replayData.totalTicks);
      }
    } else {
      bitmask = this.inputManager.sampleTick(dt);
      this.replaySystem.recordTick(currentTick, bitmask);
    }

    this.tickCount++;
    this.elapsedMs += dt;
    this.hudController.updateTimer(this.activeMode, this.elapsedMs);

    // 1. Proses Hold Piece
    if ((bitmask & ACTION_BITS.HOLD) !== 0 && this.canHold) {
      this._performHold();
      if (!this.activePiece) return;
    }

    // 2. Proses Gerakan Horizontal (DAS/ARR sudah disaring oleh InputManager)
    if ((bitmask & ACTION_BITS.MOVE_LEFT) !== 0) {
      if (this.activePiece.move(-1, 0, this.board)) {
        this.eventBus.emit(EVENTS.PIECE_MOVED, { dx: -1, dy: 0, isSoftDrop: false });
      }
    }
    if ((bitmask & ACTION_BITS.MOVE_RIGHT) !== 0) {
      if (this.activePiece.move(1, 0, this.board)) {
        this.eventBus.emit(EVENTS.PIECE_MOVED, { dx: 1, dy: 0, isSoftDrop: false });
      }
    }

    // 3. Proses Rotasi SRS (CW & CCW)
    if ((bitmask & ACTION_BITS.ROTATE_CW) !== 0) {
      const res = this.activePiece.rotate(1, this.board);
      if (res.rotated) {
        this.eventBus.emit(EVENTS.PIECE_ROTATED, {
          ...res,
          x: this.activePiece.x,
          y: this.activePiece.y,
          type: this.activePiece.type
        });
      }
    }
    if ((bitmask & ACTION_BITS.ROTATE_CCW) !== 0) {
      const res = this.activePiece.rotate(-1, this.board);
      if (res.rotated) {
        this.eventBus.emit(EVENTS.PIECE_ROTATED, {
          ...res,
          x: this.activePiece.x,
          y: this.activePiece.y,
          type: this.activePiece.type
        });
      }
    }

    // 4. Proses Hard Drop (langsung jatuh ke posisi Ghost dan mengunci bidak)
    if ((bitmask & ACTION_BITS.HARD_DROP) !== 0) {
      const startY = this.activePiece.y;
      const ghostY = this.board.getGhostY(this.activePiece);
      const cellsDropped = Math.max(0, ghostY - startY);

      this.activePiece.y = ghostY;
      this.activePiece.snapshotPosition();
      if (cellsDropped > 0) {
        this.activePiece.lastActionWasRotation = false;
        this.scoreSystem.addDropPoints('hard', cellsDropped);
      }

      this.eventBus.emit(EVENTS.HARD_DROP, {
        x: this.activePiece.x,
        fromY: startY,
        toY: ghostY,
        cells: cellsDropped,
        matrix: this.activePiece.getMatrix(),
        type: this.activePiece.type
      });

      this._lockActivePiece();
      return;
    }

    // 5. Proses Gravitasi, Soft Drop berkesinambungan, dan Soft Drop 1-langkah (swipe)
    if ((bitmask & ACTION_BITS.SOFT_DROP_STEP) !== 0) {
      if (this.activePiece.move(0, 1, this.board)) {
        this.scoreSystem.addDropPoints('soft', 1);
        this.eventBus.emit(EVENTS.PIECE_MOVED, { dx: 0, dy: 1, isSoftDrop: true });
      }
    }

    const baseInterval = getGravityIntervalMs(this.scoreSystem.level);
    const isSoftDrop = (bitmask & ACTION_BITS.SOFT_DROP) !== 0;
    const softFactor = this.saveSystem.data.settings.softDropFactor || 20;

    this.gravityAccumMs += dt * (isSoftDrop ? softFactor : 1);
    while (this.gravityAccumMs >= baseInterval) {
      this.gravityAccumMs -= baseInterval;
      if (this.activePiece.move(0, 1, this.board)) {
        if (isSoftDrop) {
          this.scoreSystem.addDropPoints('soft', 1);
          this.eventBus.emit(EVENTS.PIECE_MOVED, { dx: 0, dy: 1, isSoftDrop: true });
        }
      } else {
        this.gravityAccumMs = 0;
        break;
      }
    }

    // 6. Proses Lock Delay ketika bidak menyentuh permukaan
    if (this.board.isGrounded(this.activePiece)) {
      this.activePiece.lockTimerMs += dt;
      if (this.activePiece.lockTimerMs >= SIMULATION_CONFIG.LOCK_DELAY_MS) {
        this._lockActivePiece();
        return;
      }
    } else {
      this.activePiece.lockTimerMs = 0;
    }

    // 7. Cek batas waktu mode Ultra & selesai replay
    if (
      this.activeMode === GAME_MODES.ULTRA &&
      this.elapsedMs >= SIMULATION_CONFIG.ULTRA_DURATION_MS
    ) {
      this._finishGame(true);
      return;
    }

    if (this.isReplayMode && this.replaySystem.isPlaybackComplete(this.tickCount)) {
      this._finishGame(false);
    }
  }

  /**
   * Menukar bidak aktif dengan slot Hold (hanya sekali per jatuhan bidak).
   */
  _performHold() {
    if (!this.activePiece || !this.canHold) return;
    const currentType = this.activePiece.type;
    const swappedType = this.holdType;
    this.holdType = currentType;
    this.canHold = false;

    this.eventBus.emit(EVENTS.PIECE_HELD, { held: currentType, swapped: swappedType });

    if (!this._spawnPiece(swappedType)) {
      this._finishGame(false);
    }
  }

  /**
   * Mengunci bidak aktif ke papan, menghitung T-Spin, membersihkan baris, memperbarui skor,
   * lalu memunculkan bidak berikutnya.
   */
  _lockActivePiece() {
    if (!this.activePiece) return;

    const tSpinEval = this.board.evaluateTSpin(this.activePiece);
    const lockResult = this.board.lockPiece(this.activePiece);
    this.eventBus.emit(EVENTS.PIECE_LOCKED, {
      type: this.activePiece.type,
      cells: lockResult.cells
    });

    const clearResult = this.board.clearLines();
    if (clearResult.count > 0) {
      this.eventBus.emit(EVENTS.LINES_CLEARED, {
        count: clearResult.count,
        clearedRows: clearResult.clearedRows,
        clearedRowDetails: clearResult.clearedRowDetails,
        isTSpin: tSpinEval.isTSpin,
        isPerfectClear: clearResult.isPerfectClear,
        combo: this.scoreSystem.combo + 1
      });
    }

    this.scoreSystem.processLock({
      linesCleared: clearResult.count,
      isTSpin: tSpinEval.isTSpin,
      isMini: tSpinEval.isMini,
      isPerfectClear: clearResult.isPerfectClear,
      autoLevelUp: this.activeMode === GAME_MODES.MARATHON
    });

    // Cek kemenangan mode Sprint 40 baris
    if (
      this.activeMode === GAME_MODES.SPRINT &&
      this.scoreSystem.lines >= SIMULATION_CONFIG.SPRINT_TARGET_LINES
    ) {
      this.activePiece = null;
      this._finishGame(true);
      return;
    }

    // Cek kondisi Lock Out (seluruh bidak terkunci di atas baris terlihat)
    if (lockResult.lockedOut) {
      this.activePiece = null;
      this._finishGame(false);
      return;
    }

    this.canHold = true;
    if (!this._spawnPiece()) {
      this._finishGame(false);
    }
  }

  /**
   * Mengakhiri sesi permainan, menyimpan replay & skor tertinggi, lalu berpindah ke state GameOver.
   * @param {boolean} completed - True jika target mode tercapai (Sprint 40L / Ultra 2m)
   */
  _finishGame(completed) {
    const scoreSnap = this.scoreSystem.getSnapshot();
    const summary = {
      mode: this.activeMode,
      score: scoreSnap.score,
      lines: scoreSnap.lines,
      level: scoreSnap.level,
      timeMs: this.elapsedMs,
      tSpins: scoreSnap.tSpins,
      tetrises: scoreSnap.tetrises,
      maxCombo: scoreSnap.maxCombo,
      completed,
      isReplay: this.isReplayMode,
      isNewRecord: false
    };

    if (this.isReplayMode) {
      this.replaySystem.stopPlayback();
    } else {
      const recorded = this.replaySystem.stopRecording({
        score: summary.score,
        lines: summary.lines,
        timeMs: summary.timeMs,
        totalTicks: this.tickCount
      });

      if (recorded) {
        this.saveSystem.saveLastReplay(recorded);
      }

      summary.isNewRecord = this.saveSystem.recordMatchResult({
        mode: this.activeMode,
        score: summary.score,
        lines: summary.lines,
        timeMs: summary.timeMs,
        completed
      });
    }

    this.fsm.change(GAME_STATES.GAME_OVER, summary);
  }

  /**
   * Memanggil Renderer dengan kondisi papan & faktor interpolasi terbaru.
   * @param {number} alpha
   */
  _renderScene(alpha) {
    this.renderer.render({
      board: this.board,
      activePiece: this.activePiece,
      holdType: this.holdType,
      canHold: this.canHold,
      nextQueue: this.bag.peek(BOARD_CONFIG.NEXT_QUEUE_SIZE),
      ghostEnabled: Boolean(this.saveSystem.data.settings.ghostEnabled),
      alpha
    });
  }
}
