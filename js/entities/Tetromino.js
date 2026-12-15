/**
 * Tetromino.js
 * Entitas bidak aktif yang menyimpan tipe, posisi grid, posisi frame sebelumnya (untuk interpolasi),
 * orientasi rotasi (0..3), pelacakan T-Spin, dan implementasi penuh Super Rotation System (SRS).
 */

import {
  BOARD_CONFIG,
  SIMULATION_CONFIG,
  SRS_WALL_KICKS_I,
  SRS_WALL_KICKS_JLSTZ,
  TETROMINO_SHAPES
} from '../core/Constants.js';

export class Tetromino {
  /**
   * @param {string} type - Salah satu dari 'I', 'O', 'T', 'S', 'Z', 'J', 'L'
   * @param {number} [x=BOARD_CONFIG.SPAWN_X]
   * @param {number} [y=BOARD_CONFIG.SPAWN_Y]
   */
  constructor(type, x = BOARD_CONFIG.SPAWN_X, y = BOARD_CONFIG.SPAWN_Y) {
    if (!TETROMINO_SHAPES[type]) {
      throw new Error(`Tipe tetromino tidak dikenal: "${type}"`);
    }

    this.type = type;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.rotation = 0;

    // Metadata untuk deteksi T-Spin & aturan move-reset lock delay
    this.lastActionWasRotation = false;
    this.lastKickIndex = 0;
    this.lockTimerMs = 0;
    this.lockResets = 0;
    this.lowestYReached = y;
  }

  /**
   * Menyimpan posisi saat ini sebagai posisi frame sebelumnya sebelum tick simulasi berjalan,
   * digunakan oleh Renderer untuk interpolasi render antar-tick.
   */
  snapshotPosition() {
    this.prevX = this.x;
    this.prevY = this.y;
  }

  /**
   * Mengambil matriks bentuk bidak sesuai orientasi rotasi tertentu.
   * @param {number} [rotation=this.rotation]
   * @returns {number[][]}
   */
  getMatrix(rotation = this.rotation) {
    return TETROMINO_SHAPES[this.type][rotation];
  }

  /**
   * Menggeser bidak secara relatif (dx, dy) jika tidak terjadi tumbukan di papan.
   * @param {number} dx
   * @param {number} dy
   * @param {import('./Board.js').Board} board
   * @returns {boolean} True jika perpindahan berhasil
   */
  move(dx, dy, board) {
    const nextX = this.x + dx;
    const nextY = this.y + dy;

    if (board.collides(this.getMatrix(), nextX, nextY)) {
      return false;
    }

    this.x = nextX;
    this.y = nextY;
    this.lastActionWasRotation = false;

    if (dy > 0 && this.y > this.lowestYReached) {
      // Mencapai baris lebih rendah mereset kuota lock-reset sesuai aturan modern
      this.lowestYReached = this.y;
      this.lockTimerMs = 0;
      this.lockResets = 0;
    } else if (dx !== 0) {
      this._tryResetLockDelay(board);
    }

    return true;
  }

  /**
   * Memutar bidak menggunakan Super Rotation System (SRS) lengkap dengan 5 uji wall kick.
   * @param {1 | -1} direction - +1 untuk searah jarum jam (CW), -1 untuk berlawanan (CCW)
   * @param {import('./Board.js').Board} board
   * @returns {{ rotated: boolean, kickIndex: number, dx: number, dy: number, from: number, to: number }}
   */
  rotate(direction, board) {
    const fromRot = this.rotation;
    const toRot = (fromRot + direction + 4) % 4;

    // Bidak O secara geometris simetris pada kotak 4x4 dan tidak melakukan wall kick
    if (this.type === 'O') {
      this.rotation = toRot;
      this.lastActionWasRotation = true;
      this.lastKickIndex = 0;
      return { rotated: true, kickIndex: 0, dx: 0, dy: 0, from: fromRot, to: toRot };
    }

    const nextMatrix = this.getMatrix(toRot);
    const transitionKey = `${fromRot}->${toRot}`;
    const kickTable = this.type === 'I' ? SRS_WALL_KICKS_I : SRS_WALL_KICKS_JLSTZ;
    const kicks = kickTable[transitionKey];

    for (let i = 0; i < kicks.length; i++) {
      const [kx, ky] = kicks[i];
      const testX = this.x + kx;
      const testY = this.y + ky;

      if (!board.collides(nextMatrix, testX, testY)) {
        this.x = testX;
        this.y = testY;
        this.rotation = toRot;
        this.lastActionWasRotation = true;
        this.lastKickIndex = i;

        if (this.y > this.lowestYReached) {
          this.lowestYReached = this.y;
          this.lockTimerMs = 0;
          this.lockResets = 0;
        } else {
          this._tryResetLockDelay(board);
        }

        return {
          rotated: true,
          kickIndex: i,
          dx: kx,
          dy: ky,
          from: fromRot,
          to: toRot
        };
      }
    }

    return {
      rotated: false,
      kickIndex: -1,
      dx: 0,
      dy: 0,
      from: fromRot,
      to: toRot
    };
  }

  /**
   * Mereset timer lock delay apabila bidak sedang menyentuh permukaan dan masih memiliki kuota reset.
   * @param {import('./Board.js').Board} board
   */
  _tryResetLockDelay(board) {
    if (board.isGrounded(this) && this.lockResets < SIMULATION_CONFIG.MAX_LOCK_RESETS) {
      this.lockTimerMs = 0;
      this.lockResets++;
    }
  }
}
