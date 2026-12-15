/**
 * Constants.js
 * Pusat definisi konstanta game Tetris Guideline: dimensi papan, tabel rotasi SRS,
 * wall kick offset, kurva gravitasi, aturan skor, bitmask aksi replay, dan konfigurasi default.
 */

export const BOARD_CONFIG = Object.freeze({
  COLS: 10,
  VISIBLE_ROWS: 20,
  BUFFER_ROWS: 4,
  TOTAL_ROWS: 24, // 4 baris buffer tersembunyi di atas + 20 baris terlihat
  SPAWN_X: 3,
  SPAWN_Y: 2,     // Memunculkan bidak di perbatasan buffer (baris 2-4)
  NEXT_QUEUE_SIZE: 5
});

export const SIMULATION_CONFIG = Object.freeze({
  FIXED_FPS: 60,
  FIXED_DT: 1000 / 60,       // ~16.6667 ms per tick simulasi
  MAX_FRAME_DELTA: 250,      // Mencegah spiral of death saat tab tidak aktif
  LOCK_DELAY_MS: 500,        // Waktu tunda sebelum bidak terkunci di permukaan
  MAX_LOCK_RESETS: 15,       // Batas maksimal reset lock delay (aturan move-reset)
  SPRINT_TARGET_LINES: 40,
  ULTRA_DURATION_MS: 120000  // 2 menit = 120.000 ms
});

export const GAME_STATES = Object.freeze({
  MENU: 'Menu',
  PLAYING: 'Playing',
  PAUSED: 'Paused',
  GAME_OVER: 'GameOver',
  SETTINGS: 'Settings'
});

export const GAME_MODES = Object.freeze({
  MARATHON: 'marathon',
  SPRINT: 'sprint',
  ULTRA: 'ultra'
});

/**
 * Daftar event sistem yang disalurkan melalui EventBus.
 */
export const EVENTS = Object.freeze({
  STATE_CHANGED: 'state:changed',
  GAME_STARTED: 'game:started',
  GAME_PAUSED: 'game:paused',
  GAME_RESUMED: 'game:resumed',
  GAME_OVER: 'game:over',
  PIECE_SPAWNED: 'piece:spawned',
  PIECE_MOVED: 'piece:moved',
  PIECE_ROTATED: 'piece:rotated',
  PIECE_HELD: 'piece:held',
  PIECE_LOCKED: 'piece:locked',
  HARD_DROP: 'piece:hardDrop',
  LINES_CLEARED: 'board:linesCleared',
  SCORE_UPDATED: 'score:updated',
  LEVEL_UP: 'score:levelUp',
  ACTION_CALLOUT: 'ui:actionCallout',
  INPUT_ACTION: 'input:action',
  SETTINGS_UPDATED: 'settings:updated',
  THEME_CHANGED: 'theme:changed',
  SAVE_LOADED: 'save:loaded',
  SAVE_MIGRATED: 'save:migrated',
  REPLAY_STARTED: 'replay:started',
  REPLAY_FINISHED: 'replay:finished',
  REPLAY_SPEED_CHANGED: 'replay:speedChanged'
});

/**
 * Bitmask aksi untuk perekaman ReplaySystem yang hemat memori & deterministik.
 */
export const ACTION_BITS = Object.freeze({
  MOVE_LEFT: 1 << 0,
  MOVE_RIGHT: 1 << 1,
  SOFT_DROP: 1 << 2,
  HARD_DROP: 1 << 3,
  ROTATE_CW: 1 << 4,
  ROTATE_CCW: 1 << 5,
  HOLD: 1 << 6,
  SOFT_DROP_STEP: 1 << 7
});

export const ACTIONS = Object.freeze({
  MOVE_LEFT: 'moveLeft',
  MOVE_RIGHT: 'moveRight',
  SOFT_DROP: 'softDrop',
  HARD_DROP: 'hardDrop',
  ROTATE_CW: 'rotateCW',
  ROTATE_CCW: 'rotateCCW',
  HOLD: 'hold',
  PAUSE: 'pause'
});

export const PIECE_TYPES = Object.freeze(['I', 'O', 'T', 'S', 'Z', 'J', 'L']);

/**
 * Matriks bentuk Tetromino standar SRS untuk 4 orientasi:
 * 0 = Spawn (Utara), 1 = R (Timur), 2 = 2 (Selatan), 3 = L (Barat)
 */
export const TETROMINO_SHAPES = Object.freeze({
  I: [
    [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ],
    [
      [0, 0, 1, 0],
      [0, 0, 1, 0],
      [0, 0, 1, 0],
      [0, 0, 1, 0]
    ],
    [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0]
    ],
    [
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0]
    ]
  ],
  O: [
    [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ],
    [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ],
    [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ],
    [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ]
  ],
  T: [
    [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0]
    ],
    [
      [0, 1, 0],
      [0, 1, 1],
      [0, 1, 0]
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [0, 1, 0]
    ],
    [
      [0, 1, 0],
      [1, 1, 0],
      [0, 1, 0]
    ]
  ],
  S: [
    [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0]
    ],
    [
      [0, 1, 0],
      [0, 1, 1],
      [0, 0, 1]
    ],
    [
      [0, 0, 0],
      [0, 1, 1],
      [1, 1, 0]
    ],
    [
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0]
    ]
  ],
  Z: [
    [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0]
    ],
    [
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0]
    ],
    [
      [0, 0, 0],
      [1, 1, 0],
      [0, 1, 1]
    ],
    [
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0]
    ]
  ],
  J: [
    [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0]
    ],
    [
      [0, 1, 1],
      [0, 1, 0],
      [0, 1, 0]
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 1]
    ],
    [
      [0, 1, 0],
      [0, 1, 0],
      [1, 1, 0]
    ]
  ],
  L: [
    [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0]
    ],
    [
      [0, 1, 0],
      [0, 1, 0],
      [0, 1, 1]
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [1, 0, 0]
    ],
    [
      [1, 1, 0],
      [0, 1, 0],
      [0, 1, 0]
    ]
  ]
});

/**
 * Tabel Wall Kick Super Rotation System (SRS) dalam koordinat layar (+X kanan, +Y bawah).
 * Catatan: Nilai Y adalah negasi dari spesifikasi SRS Guideline (+Y atas).
 */
export const SRS_WALL_KICKS_JLSTZ = Object.freeze({
  '0->1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1->0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1->2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2->1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2->3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3->2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3->0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0->3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]
});

export const SRS_WALL_KICKS_I = Object.freeze({
  '0->1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1->0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1->2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2->1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2->3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3->2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3->0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0->3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]
});

/**
 * Koordinat sudut diagonal relatif terhadap matriks 3x3 T-Piece (pusat di [1, 1]).
 * Digunakan untuk mendeteksi aturan 3-corner T-Spin dan membedakan Full vs Mini.
 */
export const T_CORNERS = Object.freeze({
  ALL: [
    [0, 0], // Kiri-Atas
    [2, 0], // Kanan-Atas
    [0, 2], // Kiri-Bawah
    [2, 2]  // Kanan-Bawah
  ],
  // Indeks sudut depan berdasarkan orientasi T-Piece (0, 1, 2, 3)
  FRONT_BY_ROTATION: {
    0: [[0, 0], [2, 0]],
    1: [[2, 0], [2, 2]],
    2: [[0, 2], [2, 2]],
    3: [[0, 0], [0, 2]]
  }
});

/**
 * Tabel dasar skor modern (dikalikan level aktif).
 */
export const SCORING_TABLE = Object.freeze({
  SINGLE: 100,
  DOUBLE: 300,
  TRIPLE: 500,
  TETRIS: 800,
  T_SPIN_MINI_ZERO: 100,
  T_SPIN_MINI_SINGLE: 200,
  T_SPIN_MINI_DOUBLE: 400,
  T_SPIN_ZERO: 400,
  T_SPIN_SINGLE: 800,
  T_SPIN_DOUBLE: 1200,
  T_SPIN_TRIPLE: 1600,
  COMBO_BASE: 50,
  B2B_MULTIPLIER: 1.5,
  SOFT_DROP_PER_CELL: 1,
  HARD_DROP_PER_CELL: 2,
  PERFECT_CLEAR_BONUS: 3000
});

/**
 * Menghitung interval jatuh gravitasi dalam milidetik berdasarkan level (rumus Tetris Worlds).
 * @param {number} level
 * @returns {number} Interval dalam ms per 1 baris turun
 */
export function getGravityIntervalMs(level) {
  const clampedLevel = Math.max(1, Math.min(20, level));
  const secondsPerRow = Math.pow(0.8 - (clampedLevel - 1) * 0.007, clampedLevel - 1);
  return Math.max(16.67, secondsPerRow * 1000);
}

export const DEFAULT_KEYBINDS = Object.freeze({
  [ACTIONS.MOVE_LEFT]: 'ArrowLeft',
  [ACTIONS.MOVE_RIGHT]: 'ArrowRight',
  [ACTIONS.SOFT_DROP]: 'ArrowDown',
  [ACTIONS.HARD_DROP]: 'Space',
  [ACTIONS.ROTATE_CW]: 'ArrowUp',
  [ACTIONS.ROTATE_CCW]: 'KeyZ',
  [ACTIONS.HOLD]: 'KeyC',
  [ACTIONS.PAUSE]: 'Escape'
});

export const DEFAULT_SETTINGS = Object.freeze({
  dasMs: 133,          // Delayed Auto Shift default (~8 frame)
  arrMs: 25,           // Auto Repeat Rate default
  softDropFactor: 20,  // Pengali kecepatan saat soft drop
  sfxVolume: 0.6,
  muted: false,
  ghostEnabled: true,
  theme: 'obsidian-neon',
  startLevel: 1
});

export const AVAILABLE_THEMES = Object.freeze([
  { id: 'obsidian-neon', name: 'Obsidian Neon', description: 'Gelap presisi dengan blok bercahaya tajam' },
  { id: 'editorial-paper', name: 'Editorial Paper', description: 'Terang minimalis bergaya Bauhaus cetak' },
  { id: 'phosphor-terminal', name: 'Phosphor CRT', description: 'Monitor terminal retro fosfor zamrud' },
  { id: 'nordic-dusk', name: 'Nordic Dusk', description: 'Indigo senja dengan aksen koral & teal' }
]);
