/**
 * StateMachine.js
 * Implementasi Finite State Machine (FSM) untuk mengelola siklus hidup status game:
 * Menu, Playing, Paused, GameOver, dan Settings.
 */

import { EVENTS } from './Constants.js';

export class StateMachine {
  /**
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;
    /** @type {Map<string, object>} */
    this.states = new Map();
    this.currentName = null;
    this.previousName = null;
    this.currentState = null;
  }

  /**
   * Mendaftarkan objek state ke dalam mesin status.
   * Setiap state dapat mendefinisikan: onEnter(params), onExit(nextName), onUpdate(dt), onRender(alpha).
   * @param {string} name
   * @param {object} stateHandler
   */
  register(name, stateHandler) {
    this.states.set(name, stateHandler);
  }

  /**
   * Berpindah ke state baru dengan memanggil lifecycle onExit dan onEnter secara teratur.
   * @param {string} nextName
   * @param {object} [params]
   */
  change(nextName, params = {}) {
    if (!this.states.has(nextName)) {
      throw new Error(`State "${nextName}" belum terdaftar di StateMachine.`);
    }

    const prevName = this.currentName;
    if (this.currentState && typeof this.currentState.onExit === 'function') {
      this.currentState.onExit(nextName, params);
    }

    this.previousName = prevName;
    this.currentName = nextName;
    this.currentState = this.states.get(nextName);

    if (typeof this.currentState.onEnter === 'function') {
      this.currentState.onEnter(params, prevName);
    }

    this.eventBus.emit(EVENTS.STATE_CHANGED, {
      from: prevName,
      to: nextName,
      params
    });
  }

  /**
   * Memperbarui state yang sedang aktif pada setiap fixed tick.
   * @param {number} dt
   */
  update(dt) {
    if (this.currentState && typeof this.currentState.onUpdate === 'function') {
      this.currentState.onUpdate(dt);
    }
  }

  /**
   * Merender state yang sedang aktif dengan faktor interpolasi alpha.
   * @param {number} alpha
   * @param {number} now
   */
  render(alpha, now) {
    if (this.currentState && typeof this.currentState.onRender === 'function') {
      this.currentState.onRender(alpha, now);
    }
  }

  /**
   * Memeriksa apakah nama state saat ini cocok.
   * @param {string} name
   * @returns {boolean}
   */
  is(name) {
    return this.currentName === name;
  }
}
