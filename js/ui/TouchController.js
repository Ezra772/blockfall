/**
 * TouchController.js
 * Menyediakan kontrol layar sentuh multi-touch melalui tombol virtual di layar
 * (dengan pointer capture agar DAS/ARR stabil) serta gesture swipe & tap di Canvas.
 */

import { ACTIONS } from '../core/Constants.js';

export class TouchController {
  /**
   * @param {object} deps
   * @param {import('../systems/InputManager.js').InputManager} deps.inputManager
   * @param {import('../systems/AudioSystem.js').AudioSystem} deps.audioSystem
   * @param {HTMLCanvasElement} deps.boardCanvas
   */
  constructor({ inputManager, audioSystem, boardCanvas }) {
    this.inputManager = inputManager;
    this.audioSystem = audioSystem;
    this.boardCanvas = boardCanvas;

    this.touchButtons = document.querySelectorAll('[data-touch-action]');
    this.hudPauseBtn = document.getElementById('btn-hud-pause');

    this._swipeState = null;
    this._bindButtons();
    this._bindCanvasGestures();
  }

  /**
   * Menghubungkan tombol virtual (D-pad & tombol aksi) dengan pointer capture multi-touch.
   */
  _bindButtons() {
    this.touchButtons.forEach((btn) => {
      const action = btn.dataset.touchAction;
      if (!action) return;

      let activePointerId = null;

      const onPress = (e) => {
        e.preventDefault();
        if (activePointerId !== null) return;
        activePointerId = e.pointerId;
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Abaikan jika browser tidak mendukung setPointerCapture
        }
        this.audioSystem.unlock();
        btn.classList.add('is-pressed');
        this.inputManager.setVirtualAction(action, true);
      };

      const onRelease = (e) => {
        if (activePointerId !== null && e.pointerId !== activePointerId) return;
        e.preventDefault();
        activePointerId = null;
        btn.classList.remove('is-pressed');
        this.inputManager.setVirtualAction(action, false);
      };

      btn.addEventListener('pointerdown', onPress);
      btn.addEventListener('pointerup', onRelease);
      btn.addEventListener('pointercancel', onRelease);
      btn.addEventListener('lostpointercapture', onRelease);
    });

    this.hudPauseBtn?.addEventListener('click', () => {
      this.audioSystem.playUiClick();
      this.inputManager.setVirtualAction(ACTIONS.PAUSE, true);
    });
  }

  /**
   * Menambahkan dukungan gesture sentuh langsung di atas papan permainan:
   * - Tap singkat: Putar Searah Jarum Jam (CW)
   * - Geser Kiri/Kanan: Geser Bidak (adaptif terhadap lebar sel layar HP)
   * - Geser Bawah: Soft Drop / Geser Bawah Cepat: Hard Drop
   * - Geser Atas: Hold Bidak
   */
  _bindCanvasGestures() {
    if (!this.boardCanvas) return;

    const HARD_DROP_VELOCITY = 0.78; // px/ms ke bawah

    const getCellStepPx = () => {
      const w = this.boardCanvas.getBoundingClientRect().width || 240;
      return Math.max(16, Math.round(w / 10));
    };

    this.boardCanvas.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'mouse') return; // Tetap gunakan keyboard untuk mouse/desktop
        this.audioSystem.unlock();
        this._swipeState = {
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          lastStepX: e.clientX,
          lastStepY: e.clientY,
          startTime: performance.now(),
          moved: false,
          cellStepPx: getCellStepPx()
        };
      },
      { passive: true }
    );

    this.boardCanvas.addEventListener(
      'pointermove',
      (e) => {
        if (!this._swipeState || e.pointerId !== this._swipeState.id) return;

        const stepPx = this._swipeState.cellStepPx;
        const dx = e.clientX - this._swipeState.lastStepX;
        const dy = e.clientY - this._swipeState.lastStepY;

        if (Math.abs(dx) >= stepPx) {
          const steps = Math.trunc(dx / stepPx);
          const action = steps < 0 ? ACTIONS.MOVE_LEFT : ACTIONS.MOVE_RIGHT;
          for (let i = 0; i < Math.abs(steps); i++) {
            this.inputManager.triggerVirtualPulse(action);
          }
          this._swipeState.lastStepX += steps * stepPx;
          this._swipeState.moved = true;
        }

        if (dy >= stepPx) {
          this.inputManager.triggerVirtualPulse(ACTIONS.SOFT_DROP);
          this._swipeState.lastStepY += stepPx;
          this._swipeState.moved = true;
        }
      },
      { passive: true }
    );

    const onPointerEnd = (e) => {
      if (!this._swipeState || e.pointerId !== this._swipeState.id) return;
      const elapsed = Math.max(1, performance.now() - this._swipeState.startTime);
      const totalDx = e.clientX - this._swipeState.startX;
      const totalDy = e.clientY - this._swipeState.startY;
      const velocityY = totalDy / elapsed;

      if (!this._swipeState.moved && Math.hypot(totalDx, totalDy) < 14) {
        // Tap singkat -> putar CW
        this.inputManager.triggerVirtualPulse(ACTIONS.ROTATE_CW);
      } else if (totalDy < -40 && Math.abs(totalDy) > Math.abs(totalDx)) {
        // Swipe ke atas -> Hold piece
        this.inputManager.triggerVirtualPulse(ACTIONS.HOLD);
      } else if (totalDy > 54 && velocityY > HARD_DROP_VELOCITY) {
        // Swipe cepat ke bawah -> Hard Drop
        this.inputManager.triggerVirtualPulse(ACTIONS.HARD_DROP);
      }

      this._swipeState = null;
    };

    this.boardCanvas.addEventListener('pointerup', onPointerEnd, { passive: true });
    this.boardCanvas.addEventListener('pointercancel', onPointerEnd, { passive: true });
  }
}
