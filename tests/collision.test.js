/**
 * collision.test.js
 * Unit test untuk logika tumbukan (collision) papan, batas dinding/dasar,
 * blok terkunci, kalkulasi Ghost Piece, dan kondisi Lock Out.
 */

import { BOARD_CONFIG } from '../js/core/Constants.js';
import { Board } from '../js/entities/Board.js';
import { Tetromino } from '../js/entities/Tetromino.js';
import { assert, assertEqual } from '../js/utils/Assert.js';

export function registerCollisionTests({ describe, it }) {
  describe('Logika Collision & Batas Papan', () => {
    it('Mendeteksi tumbukan dengan dinding kiri, dinding kanan, dan dasar papan', () => {
      const board = new Board();
      const o = new Tetromino('O', 0, 10);
      // Matriks O mengisi kolom 1 & 2 -> di x = -1 sel kiri tepat di col 0 (valid)
      assertEqual(board.collides(o.getMatrix(), -1, 10), false);
      // Di x = -2 sel kiri keluar ke col -1 (tumbukan dinding kiri)
      assertEqual(board.collides(o.getMatrix(), -2, 10), true);
      // Di x = 7 sel kanan di col 9 (valid), di x = 8 keluar ke col 10 (tumbukan kanan)
      assertEqual(board.collides(o.getMatrix(), 7, 10), false);
      assertEqual(board.collides(o.getMatrix(), 8, 10), true);
      // Matriks O mengisi baris 0 & 1 -> di y = 22 sel bawah di row 23 (valid), di y = 23 keluar ke row 24
      assertEqual(board.collides(o.getMatrix(), 3, 22), false);
      assertEqual(board.collides(o.getMatrix(), 3, 23), true);
    });

    it('Mendeteksi tumbukan terhadap blok yang sudah terkunci dan menghentikan gerakan', () => {
      const board = new Board();
      board.grid[15][5] = 'L';

      const t = new Tetromino('T', 4, 13);
      // T orientasi 0 di (4, 13) menempati (5,13), (4,14), (5,14), (6,14) -> belum menabrak (5,15)
      assertEqual(t.move(0, 1, board), false, 'Harus berhenti tepat di atas blok [15][5]');
      assertEqual(t.y, 13);
      assert(board.isGrounded(t), 'Bidak harus berstatus grounded');
    });

    it('Menghitung posisi Ghost Piece dengan akurat di atas tumpukan blok', () => {
      const board = new Board();
      // Taruh penghalang di baris 20 kolom 4
      board.grid[20][4] = 'I';

      const o = new Tetromino('O', 3, 4); // O mengisi kolom 4 & 5, baris y & y+1
      const ghostY = board.getGhostY(o);
      // Baris terbawah O (ghostY + 1) harus berhenti di baris 19 -> ghostY = 18
      assertEqual(ghostY, 18);
    });

    it('Mendeteksi Lock Out apabila bidak terkunci seluruhnya di area buffer atas', () => {
      const board = new Board();
      const iPiece = new Tetromino('I', 3, 1); // Orientasi 0: baris terisi di y = 1 + 1 = 2 (< BUFFER_ROWS=4)
      const result = board.lockPiece(iPiece);

      assertEqual(result.lockedOut, true, 'Terkunci di baris < 4 harus memicu lockedOut');
      assertEqual(result.cells.length, 4);
      assertEqual(board.grid[2][3], 'I');
      assertEqual(board.grid[2][6], 'I');
    });
  });
}
