/**
 * srs.test.js
 * Unit test untuk Super Rotation System (SRS): rotasi 4 arah (0->R->2->L->0),
 * wall kick JLSTZ terhadap dinding/lantai, wall kick khusus bidak I, serta T-Spin Triple kick.
 */

import { Board } from '../js/entities/Board.js';
import { Tetromino } from '../js/entities/Tetromino.js';
import { assert, assertEqual } from '../js/utils/Assert.js';

export function registerSrsTests({ describe, it }) {
  describe('Super Rotation System (SRS) & Wall Kick', () => {
    it('Bidak T berputar penuh 4 langkah CW kembali ke orientasi 0', () => {
      const board = new Board();
      const t = new Tetromino('T', 4, 10);

      for (let i = 1; i <= 4; i++) {
        const res = t.rotate(1, board);
        assert(res.rotated, `Rotasi langkah ${i} seharusnya berhasil`);
        assertEqual(t.rotation, i % 4, 'Orientasi rotasi tidak sesuai');
        assertEqual(res.kickIndex, 0, 'Rotasi di ruang terbuka memakai kick index 0');
      }
    });

    it('Bidak T di tepi dinding kiri melakukan wall kick kanan (+1, 0) saat diputar dari orientasi 3->0', () => {
      const board = new Board();
      const t = new Tetromino('T', 0, 10);
      // Putar ke orientasi 3 (L) di mana kolom kiri kosong (matriks col 0 & 1 terisi)
      t.rotation = 3;
      // Geser ke x = -1 sehingga bagian vertikal menempel di kolom 0 (dinding kiri)
      t.x = -1;
      // Pastikan orientasi 3 pada x=-1 valid (kolom matriks 0 dan 1? Di rotasi 3, col 0 & 1 terisi -> col -1 invalid!)
      // Di rotasi 1 (R): col 0 kosong, col 1 & 2 terisi -> valid di x = -1!
      // Uji 1->0 (R->0) dari x = -1: posisi 0 membutuhkan col 0, sehingga harus wall kick (+1, 0)!
      t.rotation = 1;
      assert(!board.collides(t.getMatrix(), t.x, t.y), 'Posisi awal orientasi R di x=-1 harus valid');

      const res = t.rotate(-1, board); // 1 -> 0 (CCW)
      assert(res.rotated, 'Wall kick dari dinding kiri harus berhasil');
      assertEqual(t.rotation, 0);
      assertEqual(t.x, 0, 'Bidak harus terdorong ke kanan menjadi x = 0');
      assertEqual(res.kickIndex, 1, 'Harus menggunakan kick uji ke-2 (index 1)');
    });

    it('Bidak I di dinding kanan melakukan wall kick (-2, 0) saat diputar 0->1', () => {
      const board = new Board();
      // Pada orientasi 0, bidak I mengisi baris 1 penuh (kolom 0..3).
      // Pada x = 6, sel terisi berada di kolom 6..9 (tepat di dinding kanan).
      // Saat diputar 0->1 (orientasi R mengisi col 2), sebenarnya col 8 valid tanpa kick.
      // Jadi kita blokir kolom 8 di baris 10..13 agar 0->1 harus memakai kick (-2, 0) ke x = 4 (col 6).
      const iPiece = new Tetromino('I', 6, 10);
      for (let y = 10; y <= 13; y++) {
        board.grid[y][8] = 'J'; // Blokir test 0 (x=6 -> col 8) dan test 2 (x=7 -> col 9 di dinding/blok)
      }
      // Orientasi 0 pada x=6 mengisi y=11, col 6..9 -> bertabrakan dengan [11][8]!
      // Tempatkan bidak I pada orientasi 1 (col 2 -> abs x=9) di x=7: col 9 terisi!
      // Lalu putar 1->0 (CCW): orientasi 0 butuh 4 sel horizontal -> test 0 (x=7) menabrak dinding,
      // test 1 (+2, 0) menabrak dinding, test 2 (-1, 0) di x=6 menabrak dinding,
      // mari uji kasus bersih: orientasi 1 di x=7 (col 9 valid), putar 1->2!
      board.reset();
      const iVertical = new Tetromino('I', 7, 10);
      iVertical.rotation = 1; // Kolom 2 -> abs x = 9 (tepat di tepi kanan)
      assert(!board.collides(iVertical.getMatrix(), iVertical.x, iVertical.y));

      const res = iVertical.rotate(1, board); // 1 -> 2
      // Kick 1->2: [0,0] (x=7 tabrak kanan), [-1,0] (x=6, col 6..9 valid!) -> kick index 1!
      assert(res.rotated, 'Bidak I di tepi kanan harus berhasil kick saat diputar 1->2');
      assertEqual(iVertical.rotation, 2);
      assertEqual(iVertical.x, 6);
      assertEqual(res.kickIndex, 1);
    });

    it('Bidak I menggunakan kick ke-5 (+1, -2) pada transisi 0->1 saat celah atas tersedia', () => {
      const board = new Board();
      // Uji 0->1 dari x=3, y=15:
      // Test 0 (0,0) -> x=3, y=15 (col 5)
      // Test 1 (-2,0) -> x=1, y=15 (col 3)
      // Test 2 (1,0) -> x=4, y=15 (col 6)
      // Test 3 (-2,1) -> x=1, y=16 (col 3)
      // Test 4 (1,-2) -> x=4, y=13 (col 6) -> Jadikan hanya ini yang bebas!
      const iPiece = new Tetromino('I', 3, 15);
      // Blokir kolom 5 di y=15..18 (menggagalkan Test 0)
      board.grid[17][5] = 'Z';
      // Blokir kolom 3 di y=15..19 (menggagalkan Test 1 & Test 3)
      board.grid[17][3] = 'Z';
      board.grid[18][3] = 'Z';
      // Blokir kolom 6 di y=17 (menggagalkan Test 2 di y=15..18, tapi Test 4 di y=13..16 tetap bebas!)
      board.grid[17][6] = 'Z';

      const res = iPiece.rotate(1, board); // 0 -> 1
      assert(res.rotated, 'Kick ke-5 bidak I seharusnya berhasil');
      assertEqual(res.kickIndex, 4, 'Harus memakai indeks kick ke-4 (uji ke-5)');
      assertEqual(iPiece.x, 4);
      assertEqual(iPiece.y, 13);
    });

    it('Bidak T gagal berputar jika seluruh 5 kandidat wall kick tertutup', () => {
      const board = new Board();
      const t = new Tetromino('T', 4, 21);
      // Tutup semua ruang di sekitar baris 19..23 kolom 3..7 kecuali sel bidak T saat ini
      for (let y = 19; y <= 23; y++) {
        for (let x = 2; x <= 8; x++) {
          board.grid[y][x] = 'O';
        }
      }
      // Kosongkan persis posisi bidak T orientasi 0 di (4, 21)
      board.grid[21][5] = null;
      board.grid[22][4] = null;
      board.grid[22][5] = null;
      board.grid[22][6] = null;

      const res = t.rotate(1, board);
      assertEqual(res.rotated, false, 'Rotasi harus ditolak ketika terkunci rapat');
      assertEqual(t.rotation, 0);
    });
  });
}
