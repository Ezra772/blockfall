/**
 * lineClear.test.js
 * Unit test untuk penghapusan baris (Single hingga Tetris), Perfect Clear,
 * evaluasi T-Spin (Mini vs Full), scoring B2B & Combo, serta migrasi SaveSystem.
 */

import { ACTION_BITS, ACTIONS, BOARD_CONFIG } from '../js/core/Constants.js';
import { EventBus } from '../js/core/EventBus.js';
import { Board } from '../js/entities/Board.js';
import { Tetromino } from '../js/entities/Tetromino.js';
import { InputManager } from '../js/systems/InputManager.js';
import { ScoreSystem } from '../js/systems/ScoreSystem.js';
import { SaveSystem, CURRENT_SAVE_VERSION } from '../js/systems/SaveSystem.js';
import { assert, assertDeepEqual, assertEqual } from '../js/utils/Assert.js';

export function registerLineClearTests({ describe, it }) {
  describe('Line Clear, T-Spin Detection & Scoring', () => {
    it('Menghapus satu baris penuh dan menurunkan blok di atasnya dengan benar', () => {
      const board = new Board();
      // Isi penuh baris paling bawah (row 23)
      board.setRow(23, Array(BOARD_CONFIG.COLS).fill('J'));
      // Taruh satu blok penanda di baris 22 kolom 4
      board.grid[22][4] = 'T';

      const res = board.clearLines();
      assertEqual(res.count, 1);
      assertDeepEqual(res.clearedRows, [23]);
      assertEqual(res.isPerfectClear, false);
      assertEqual(board.grid[23][4], 'T', 'Blok di baris 22 harus turun ke baris 23');
      assertEqual(board.grid[22][4], null, 'Baris 22 lama harus menjadi kosong');
    });

    it('Mendeteksi Tetris (4 baris sekaligus) dan status Perfect Clear jika papan kosong total', () => {
      const board = new Board();
      for (let y = 20; y <= 23; y++) {
        board.setRow(y, Array(BOARD_CONFIG.COLS).fill('I'));
      }

      const res = board.clearLines();
      assertEqual(res.count, 4);
      assertDeepEqual(res.clearedRows, [20, 21, 22, 23]);
      assertEqual(res.isPerfectClear, true);
    });

    it('Mendeteksi Full T-Spin Double menggunakan aturan 3-corner', () => {
      const board = new Board();
      // Siapkan T-Spin Double slot di baris 21..23:
      // Matriks T orientasi 2 (menghadap bawah) di x=3, y=21 menempati:
      // row 22: col 3,4,5 | row 23: col 4
      // Sudut diagonal di sekitar (3,21) adalah (3,21), (5,21), (3,23), (5,23).
      // Sudut depan (rotasi 2) adalah (3,23) dan (5,23).
      board.grid[21][3] = 'L'; // sudut belakang kiri terisi (overhang!)
      board.grid[23][3] = 'J'; // sudut depan kiri terisi
      board.grid[23][5] = 'J'; // sudut depan kanan terisi

      const t = new Tetromino('T', 3, 21);
      t.rotation = 2;
      t.lastActionWasRotation = true;
      t.lastKickIndex = 0;

      const evalResult = board.evaluateTSpin(t);
      assertEqual(evalResult.isTSpin, true);
      assertEqual(evalResult.isMini, false, 'Kedua sudut depan terisi -> harus Full T-Spin');
    });

    it('Mendeteksi T-Spin Mini ketika hanya 1 sudut depan terisi dan kick index < 4', () => {
      const board = new Board();
      // T orientasi 0 (menghadap atas) di x=3, y=21:
      // Sudut depan: (3,21) & (5,21). Sudut belakang: (3,23) & (5,23) -> di lantai!
      board.grid[21][3] = 'S'; // Hanya 1 sudut depan terisi
      board.grid[23][3] = 'Z'; // Belakang kiri terisi
      board.grid[23][5] = 'Z'; // Belakang kanan terisi

      const t = new Tetromino('T', 3, 21);
      t.rotation = 0;
      t.lastActionWasRotation = true;
      t.lastKickIndex = 1;

      const evalResult = board.evaluateTSpin(t);
      assertEqual(evalResult.isTSpin, true);
      assertEqual(evalResult.isMini, true, 'Hanya 1 sudut depan terisi -> T-Spin Mini');
    });

    it('Menghitung skor Back-to-Back (1.5x) dan Combo secara akurat pada ScoreSystem', () => {
      const scoreSys = new ScoreSystem();
      scoreSys.reset(1);

      // 1. Tetris pertama: 800 * 1 = 800, B2B aktif, combo = 0
      const first = scoreSys.processLock({ linesCleared: 4 });
      assertEqual(first.pointsEarned, 800);
      assertEqual(first.isB2BApplied, false);
      assertEqual(scoreSys.backToBack, true);

      // 2. T-Spin Double berturut-turut: (1200 * 1.5) + (50 * 1) = 1850
      const second = scoreSys.processLock({
        linesCleared: 2,
        isTSpin: true,
        isMini: false
      });
      assertEqual(second.isB2BApplied, true);
      assertEqual(second.comboCount, 1);
      assertEqual(second.pointsEarned, 1850);
      assertEqual(scoreSys.score, 2650);
    });

    it('SaveSystem memigrasikan data skema v1 -> v3 tanpa kehilangan rekor & tema', () => {
      const saveSys = new SaveSystem(null, null);
      const legacyV1 = {
        version: 1,
        highScore: 42500,
        theme: 'editorial-paper'
      };

      const migrated = saveSys.migrate(legacyV1);
      assertEqual(migrated.version, CURRENT_SAVE_VERSION);
      assertEqual(migrated.stats.marathon.bestScore, 42500);
      assertEqual(migrated.settings.theme, 'editorial-paper');
      assert(typeof migrated.settings.dasMs === 'number', 'Settings default harus terisi');
      assert(typeof migrated.keybinds.hardDrop === 'string', 'Keybinds default harus terisi');
    });

    it('InputManager melepas status tombol virtual panah & softDrop secara bersih', () => {
      const input = new InputManager(new EventBus());
      input.setEnabled(true);

      input.setVirtualAction(ACTIONS.SOFT_DROP, true);
      input.setVirtualAction(ACTIONS.MOVE_LEFT, true);
      const activeMask = input.sampleTick(16.67);
      assert((activeMask & ACTION_BITS.SOFT_DROP) !== 0, 'Soft drop harus aktif saat ditekan');
      assert((activeMask & ACTION_BITS.MOVE_LEFT) !== 0, 'Geser kiri harus aktif saat ditekan');

      input.setVirtualAction(ACTIONS.SOFT_DROP, false);
      input.setVirtualAction(ACTIONS.MOVE_LEFT, false);
      const releasedMask = input.sampleTick(16.67);
      assertEqual(releasedMask, 0, 'Tidak boleh ada bit aksi tersisa setelah tombol dilepas');
    });
  });
}
