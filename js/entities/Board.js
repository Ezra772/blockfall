/**
 * Board.js
 * Representasi matriks papan Tetris (10 kolom x 24 baris: 4 baris buffer + 20 baris terlihat).
 * Menangani deteksi tumbukan (collision), penguncian bidak, pembersihan baris (line clear),
 * evaluasi T-Spin 3-corner rule, dan perhitungan posisi Ghost Piece.
 */

import { BOARD_CONFIG, T_CORNERS } from '../core/Constants.js';

export class Board {
  /**
   * @param {number} [cols=BOARD_CONFIG.COLS]
   * @param {number} [rows=BOARD_CONFIG.TOTAL_ROWS]
   * @param {number} [bufferRows=BOARD_CONFIG.BUFFER_ROWS]
   */
  constructor(
    cols = BOARD_CONFIG.COLS,
    rows = BOARD_CONFIG.TOTAL_ROWS,
    bufferRows = BOARD_CONFIG.BUFFER_ROWS
  ) {
    this.cols = cols;
    this.rows = rows;
    this.bufferRows = bufferRows;
    /** @type {Array<Array<string|null>>} */
    this.grid = this._createEmptyGrid();
  }

  /**
   * Membuat matriks kosong berukuran rows x cols berisi null.
   * @returns {Array<Array<string|null>>}
   */
  _createEmptyGrid() {
    return Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
  }

  /**
   * Mengosongkan seluruh isi papan.
   */
  reset() {
    this.grid = this._createEmptyGrid();
  }

  /**
   * Memeriksa apakah koordinat sel (x, y) berada dalam batas kolom dan tidak melebihi dasar papan.
   * Area di atas baris 0 (y < 0) dianggap bebas selama masih dalam batas kolom.
   * @param {number} x
   * @param {number} y
   * @returns {boolean}
   */
  isOccupied(x, y) {
    if (x < 0 || x >= this.cols || y >= this.rows) {
      return true;
    }
    if (y < 0) {
      return false;
    }
    return this.grid[y][x] !== null;
  }

  /**
   * Memeriksa apakah matriks bidak pada posisi (offsetX, offsetY) bertabrakan
   * dengan dinding, dasar papan, atau blok yang sudah terkunci.
   * @param {number[][]} matrix
   * @param {number} offsetX
   * @param {number} offsetY
   * @returns {boolean} True jika terjadi tumbukan
   */
  collides(matrix, offsetX, offsetY) {
    for (let r = 0; r < matrix.length; r++) {
      const row = matrix[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] !== 0) {
          if (this.isOccupied(offsetX + c, offsetY + r)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  /**
   * Mengunci bidak ke dalam grid papan.
   * @param {import('./Tetromino.js').Tetromino} tetromino
   * @returns {{ lockedOut: boolean, cells: Array<{x: number, y: number}> }}
   */
  lockPiece(tetromino) {
    const matrix = tetromino.getMatrix();
    const cells = [];
    let allAboveVisible = true;

    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] !== 0) {
          const boardX = tetromino.x + c;
          const boardY = tetromino.y + r;

          if (boardY >= 0 && boardY < this.rows && boardX >= 0 && boardX < this.cols) {
            this.grid[boardY][boardX] = tetromino.type;
            cells.push({ x: boardX, y: boardY });
          }

          if (boardY >= this.bufferRows) {
            allAboveVisible = false;
          }
        }
      }
    }

    return {
      lockedOut: allAboveVisible,
      cells
    };
  }

  /**
   * Memindai seluruh papan, menghapus baris yang penuh, dan menurunkan baris di atasnya.
   * @returns {{ count: number, clearedRows: number[], isPerfectClear: boolean }}
   */
  clearLines() {
    const clearedRows = [];
    const clearedRowDetails = [];
    const remainingRows = [];

    for (let y = 0; y < this.rows; y++) {
      const isFull = this.grid[y].every((cell) => cell !== null);
      if (isFull) {
        clearedRows.push(y);
        clearedRowDetails.push({ y, cells: this.grid[y].slice() });
      } else {
        remainingRows.push(this.grid[y]);
      }
    }

    const count = clearedRows.length;
    if (count > 0) {
      const newEmptyRows = Array.from({ length: count }, () => Array(this.cols).fill(null));
      this.grid = [...newEmptyRows, ...remainingRows];
    }

    const isPerfectClear =
      count > 0 &&
      this.grid.every((row) => row.every((cell) => cell === null));

    return {
      count,
      clearedRows,
      clearedRowDetails,
      isPerfectClear
    };
  }

  /**
   * Mengevaluasi apakah penguncian T-Piece memenuhi syarat T-Spin atau T-Spin Mini
   * berdasarkan aturan resmi 3-corner dan indeks wall kick terakhir.
   * @param {import('./Tetromino.js').Tetromino} tetromino
   * @returns {{ isTSpin: boolean, isMini: boolean }}
   */
  evaluateTSpin(tetromino) {
    if (tetromino.type !== 'T' || !tetromino.lastActionWasRotation) {
      return { isTSpin: false, isMini: false };
    }

    // Hitung jumlah sudut diagonal yang terisi (termasuk dinding & lantai)
    let occupiedCorners = 0;
    for (const [cx, cy] of T_CORNERS.ALL) {
      if (this.isOccupied(tetromino.x + cx, tetromino.y + cy)) {
        occupiedCorners++;
      }
    }

    if (occupiedCorners < 3) {
      return { isTSpin: false, isMini: false };
    }

    // Periksa dua sudut depan sesuai arah hadap T-Piece saat ini
    const frontCorners = T_CORNERS.FRONT_BY_ROTATION[tetromino.rotation];
    let frontOccupied = 0;
    for (const [fx, fy] of frontCorners) {
      if (this.isOccupied(tetromino.x + fx, tetromino.y + fy)) {
        frontOccupied++;
      }
    }

    // Aturan SRS Guideline: jika kedua sudut depan terisi ATAU menggunakan kick ke-5 (index 4),
    // maka diklasifikasikan sebagai Full T-Spin; jika tidak, maka T-Spin Mini.
    const isMini = frontOccupied < 2 && tetromino.lastKickIndex !== 4;

    return {
      isTSpin: true,
      isMini
    };
  }

  /**
   * Menghitung koordinat Y paling bawah di mana bidak masih valid (untuk Ghost Piece & Hard Drop).
   * @param {import('./Tetromino.js').Tetromino} tetromino
   * @returns {number}
   */
  getGhostY(tetromino) {
    const matrix = tetromino.getMatrix();
    let ghostY = tetromino.y;

    while (!this.collides(matrix, tetromino.x, ghostY + 1)) {
      ghostY++;
    }

    return ghostY;
  }

  /**
   * Memeriksa apakah bidak sedang menempel di permukaan di bawahnya (grounded).
   * @param {import('./Tetromino.js').Tetromino} tetromino
   * @returns {boolean}
   */
  isGrounded(tetromino) {
    return this.collides(tetromino.getMatrix(), tetromino.x, tetromino.y + 1);
  }

  /**
   * Mengisi pola baris tertentu secara langsung (helper untuk debugging atau unit test).
   * @param {number} y - Indeks baris absolut (0..23)
   * @param {Array<string|null>} rowData
   */
  setRow(y, rowData) {
    if (y >= 0 && y < this.rows && rowData.length === this.cols) {
      this.grid[y] = rowData.slice();
    }
  }
}
