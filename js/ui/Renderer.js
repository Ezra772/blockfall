/**
 * Renderer.js
 * Mesin render HTML5 Canvas 2D dengan dukungan HiDPI (devicePixelRatio),
 * interpolasi gerak antar-tick (`alpha`), blok kotak bergradien + highlight bevel,
 * jejak hard drop, kilatan penguncian, shockwave, partikel pecahan berwarna,
 * peringatan bahaya top-out, serta preview Hold & Next Queue.
 */

import { BOARD_CONFIG, EVENTS, SIMULATION_CONFIG, TETROMINO_SHAPES } from '../core/Constants.js';
import { clamp, easeOutCubic, easeOutQuad, lerp } from '../utils/MathUtils.js';

export class Renderer {
  /**
   * @param {object} options
   * @param {HTMLCanvasElement} options.boardCanvas
   * @param {HTMLCanvasElement} options.holdCanvas
   * @param {HTMLCanvasElement} options.nextCanvas
   * @param {import('../core/EventBus.js').EventBus} options.eventBus
   * @param {import('../systems/ThemeSystem.js').ThemeSystem} options.themeSystem
   */
  constructor({ boardCanvas, holdCanvas, nextCanvas, eventBus, themeSystem }) {
    this.boardCanvas = boardCanvas;
    this.holdCanvas = holdCanvas;
    this.nextCanvas = nextCanvas;
    this.eventBus = eventBus;
    this.themeSystem = themeSystem;

    this.boardCtx = boardCanvas.getContext('2d');
    this.holdCtx = holdCanvas.getContext('2d');
    this.nextCtx = nextCanvas.getContext('2d');
    this.boardSlot = boardCanvas.closest('.board-slot');

    this.cellSize = 30;
    this.particles = [];
    this.lineFlashes = [];
    this.dropTrails = [];
    this.lockFlashes = [];
    this.shockwaves = [];
    this.kickRings = [];

    this.boardShake = 0;
    this.boardBounceY = 0;
    this.boardGlowAlpha = 0;
    this.boardGlowColor = '#22d3ee';
    this.holdFlashAlpha = 0;
    this.levelUpWaveProgress = -1;
    this._animTimeMs = 0;

    this._setupCanvases();
    this._setupResponsiveSizing();
    this._bindEvents();
  }

  /**
   * Mengonfigurasi resolusi HiDPI pada seluruh elemen canvas.
   */
  _setupCanvases() {
    const dpr = window.devicePixelRatio || 1;
    const width = BOARD_CONFIG.COLS * this.cellSize;
    const height = BOARD_CONFIG.VISIBLE_ROWS * this.cellSize;

    this._configureCanvas(this.boardCanvas, this.boardCtx, width, height, dpr);
    this._configureCanvas(this.holdCanvas, this.holdCtx, 120, 88, dpr);
    this._configureCanvas(this.nextCanvas, this.nextCtx, 120, 380, dpr);
  }

  /**
   * Menyesuaikan ukuran tampil papan secara dinamis agar pas pada layar HP maupun desktop
   * dengan rasio aspek 1:2 yang presisi tanpa distorsi.
   */
  _setupResponsiveSizing() {
    const fitBoard = () => {
      const logicalW = BOARD_CONFIG.COLS * this.cellSize;
      const logicalH = BOARD_CONFIG.VISIBLE_ROWS * this.cellSize;

      if (window.innerWidth > 720 || !this.boardSlot) {
        this.boardCanvas.style.width = `${logicalW}px`;
        this.boardCanvas.style.height = `${logicalH}px`;
        return;
      }

      const slotW = this.boardSlot.clientWidth;
      const slotH = this.boardSlot.clientHeight;
      if (slotW <= 0 || slotH <= 0) return;

      const targetH = Math.max(160, Math.floor(Math.min(slotH, slotW * 2)));
      const targetW = Math.floor(targetH / 2);

      this.boardCanvas.style.width = `${targetW}px`;
      this.boardCanvas.style.height = `${targetH}px`;
    };

    requestAnimationFrame(fitBoard);
    window.addEventListener('resize', fitBoard);
    window.addEventListener('orientationchange', () => setTimeout(fitBoard, 80));

    if (typeof ResizeObserver !== 'undefined' && this.boardSlot) {
      this._resizeObserver = new ResizeObserver(fitBoard);
      this._resizeObserver.observe(this.boardSlot);
    }
  }

  /**
   * Menyesuaikan ukuran piksel fisik canvas dan penskalaan konteks 2D.
   */
  _configureCanvas(canvas, ctx, logicalW, logicalH, dpr) {
    canvas.width = Math.floor(logicalW * dpr);
    canvas.height = Math.floor(logicalH * dpr);
    canvas.style.width = `${logicalW}px`;
    canvas.style.height = `${logicalH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Berlangganan efek visual (partikel, kilatan baris, lock flash, shockwave, wall kick) via EventBus.
   */
  _bindEvents() {
    this.eventBus.on(EVENTS.LINES_CLEARED, ({
      clearedRows,
      clearedRowDetails,
      count,
      isTSpin,
      isPerfectClear
    }) => {
      const palette = this.themeSystem.getPalette();
      const isSpecial = count >= 4 || isTSpin || isPerfectClear;
      const detailsMap = new Map(
        (clearedRowDetails || []).map((item) => [item.y, item.cells])
      );

      for (const absRow of clearedRows) {
        const visibleRow = absRow - BOARD_CONFIG.BUFFER_ROWS;
        if (visibleRow < 0) continue;

        this.lineFlashes.push({
          row: visibleRow,
          ageMs: 0,
          durationMs: isSpecial ? 320 : 240,
          isSpecial
        });

        const rowCells = detailsMap.get(absRow);

        // Ciptakan partikel pecahan berputar sesuai warna asli tiap blok
        for (let c = 0; c < BOARD_CONFIG.COLS; c++) {
          const cellType = rowCells ? rowCells[c] : null;
          const blockColor = (cellType && palette.pieces[cellType]) || palette.accent;
          const px = (c + 0.5) * this.cellSize;
          const py = (visibleRow + 0.5) * this.cellSize;
          const shardCount = isSpecial ? 4 : 2;

          for (let i = 0; i < shardCount; i++) {
            const speedScale = isSpecial ? 1.35 : 1;
            this.particles.push({
              x: px + (Math.random() - 0.5) * 10,
              y: py + (Math.random() - 0.5) * 10,
              vx: (Math.random() - 0.5) * 260 * speedScale,
              vy: (-40 - Math.random() * 190) * speedScale,
              size: 4 + Math.random() * 5,
              angle: Math.random() * Math.PI * 2,
              vAngle: (Math.random() - 0.5) * 14,
              color: i === 0 && isSpecial ? '#ffffff' : blockColor,
              ageMs: 0,
              durationMs: 380 + Math.random() * 240,
              gravity: 480
            });
          }
        }
      }

      if (isSpecial) {
        const avgRow = clearedRows.reduce((s, r) => s + r, 0) / Math.max(1, clearedRows.length);
        const centerY = (avgRow - BOARD_CONFIG.BUFFER_ROWS + 0.5) * this.cellSize;
        const centerX = (BOARD_CONFIG.COLS * this.cellSize) / 2;

        this.boardShake = isPerfectClear ? 8 : 5.5;
        this.boardGlowColor = isTSpin ? palette.pieces.T : palette.accent;
        this.boardGlowAlpha = 0.45;

        this.shockwaves.push({
          x: centerX,
          y: clamp(centerY, 40, BOARD_CONFIG.VISIBLE_ROWS * this.cellSize - 40),
          maxRadius: isPerfectClear ? 340 : 250,
          color: this.boardGlowColor,
          ageMs: 0,
          durationMs: 420
        });
      }
    });

    this.eventBus.on(EVENTS.HARD_DROP, ({ x, fromY, toY, matrix, type, cells }) => {
      const palette = this.themeSystem.getPalette();
      const color = palette.pieces[type] || palette.accent;

      if (toY > fromY) {
        this.dropTrails.push({
          x,
          fromY: fromY - BOARD_CONFIG.BUFFER_ROWS,
          toY: toY - BOARD_CONFIG.BUFFER_ROWS,
          matrix,
          color,
          ageMs: 0,
          durationMs: 180
        });
      }

      // Percikan benturan halus di tepi bawah sel pendaratan
      for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix[r].length; c++) {
          if (matrix[r][c] !== 0) {
            const visY = toY + r - BOARD_CONFIG.BUFFER_ROWS;
            if (visY < 0) continue;
            const sparkX = (x + c + 0.5) * this.cellSize;
            const sparkY = (visY + 0.95) * this.cellSize;

            for (let s = 0; s < 2; s++) {
              this.particles.push({
                x: sparkX,
                y: sparkY,
                vx: (Math.random() - 0.5) * 130,
                vy: -25 - Math.random() * 75,
                size: 2.5 + Math.random() * 2.5,
                angle: 0,
                vAngle: 0,
                color,
                ageMs: 0,
                durationMs: 190 + Math.random() * 90,
                gravity: 260
              });
            }
          }
        }
      }

      this.boardBounceY = Math.min(4.5, 1.5 + (cells || 0) * 0.16);
      this.boardShake = Math.max(this.boardShake, 2.2);
    });

    this.eventBus.on(EVENTS.PIECE_LOCKED, ({ type, cells }) => {
      const palette = this.themeSystem.getPalette();
      const color = palette.pieces[type] || palette.accent;
      const visibleCells = (cells || []).filter((c) => c.y >= BOARD_CONFIG.BUFFER_ROWS);
      if (visibleCells.length > 0) {
        this.lockFlashes.push({
          cells: visibleCells,
          color,
          ageMs: 0,
          durationMs: 210
        });
      }
    });

    this.eventBus.on(EVENTS.PIECE_ROTATED, ({ kickIndex, x, y, type }) => {
      if (kickIndex > 0 && typeof x === 'number' && typeof y === 'number') {
        const palette = this.themeSystem.getPalette();
        const color = palette.pieces[type] || palette.accent;
        const visY = y - BOARD_CONFIG.BUFFER_ROWS;
        this.kickRings.push({
          x: (x + 1.5) * this.cellSize,
          y: (visY + 1.5) * this.cellSize,
          color,
          ageMs: 0,
          durationMs: 220
        });
      }
    });

    this.eventBus.on(EVENTS.PIECE_HELD, () => {
      this.holdFlashAlpha = 0.75;
    });

    this.eventBus.on(EVENTS.LEVEL_UP, () => {
      const palette = this.themeSystem.getPalette();
      this.levelUpWaveProgress = 0;
      this.boardGlowColor = palette.accent;
      this.boardGlowAlpha = 0.42;
    });
  }

  /**
   * Menghapus seluruh efek visual sementara (saat memulai permainan baru).
   */
  resetEffects() {
    this.particles = [];
    this.lineFlashes = [];
    this.dropTrails = [];
    this.lockFlashes = [];
    this.shockwaves = [];
    this.kickRings = [];
    this.boardShake = 0;
    this.boardBounceY = 0;
    this.boardGlowAlpha = 0;
    this.holdFlashAlpha = 0;
    this.levelUpWaveProgress = -1;
  }

  /**
   * Memperbarui animasi efek visual pada setiap fixed tick simulasi.
   * @param {number} dt
   */
  updateEffects(dt) {
    const dtSec = dt / 1000;
    this._animTimeMs += dt;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.ageMs += dt;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= 0.985;
      p.vy += (p.gravity ?? 420) * dtSec;
      p.angle += p.vAngle * dtSec;
      if (p.ageMs >= p.durationMs) {
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.lineFlashes.length - 1; i >= 0; i--) {
      this.lineFlashes[i].ageMs += dt;
      if (this.lineFlashes[i].ageMs >= this.lineFlashes[i].durationMs) {
        this.lineFlashes.splice(i, 1);
      }
    }

    for (let i = this.dropTrails.length - 1; i >= 0; i--) {
      this.dropTrails[i].ageMs += dt;
      if (this.dropTrails[i].ageMs >= this.dropTrails[i].durationMs) {
        this.dropTrails.splice(i, 1);
      }
    }

    for (let i = this.lockFlashes.length - 1; i >= 0; i--) {
      this.lockFlashes[i].ageMs += dt;
      if (this.lockFlashes[i].ageMs >= this.lockFlashes[i].durationMs) {
        this.lockFlashes.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].ageMs += dt;
      if (this.shockwaves[i].ageMs >= this.shockwaves[i].durationMs) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.kickRings.length - 1; i >= 0; i--) {
      this.kickRings[i].ageMs += dt;
      if (this.kickRings[i].ageMs >= this.kickRings[i].durationMs) {
        this.kickRings.splice(i, 1);
      }
    }

    if (this.boardShake > 0) {
      this.boardShake = Math.max(0, this.boardShake - dt * 0.028);
    }

    if (this.boardBounceY > 0) {
      this.boardBounceY = Math.max(0, this.boardBounceY - dt * 0.032);
    }

    if (this.boardGlowAlpha > 0) {
      this.boardGlowAlpha = Math.max(0, this.boardGlowAlpha - dt * 0.0014);
    }

    if (this.holdFlashAlpha > 0) {
      this.holdFlashAlpha = Math.max(0, this.holdFlashAlpha - dt * 0.003);
    }

    if (this.levelUpWaveProgress >= 0) {
      this.levelUpWaveProgress += dt / 520;
      if (this.levelUpWaveProgress >= 1) {
        this.levelUpWaveProgress = -1;
      }
    }
  }

  /**
   * Merender papan utama, ghost piece, bidak aktif (terinterpolasi), serta panel Hold & Next.
   * @param {object} scene
   * @param {import('../entities/Board.js').Board} scene.board
   * @param {import('../entities/Tetromino.js').Tetromino|null} scene.activePiece
   * @param {string|null} scene.holdType
   * @param {boolean} scene.canHold
   * @param {string[]} scene.nextQueue
   * @param {boolean} scene.ghostEnabled
   * @param {number} scene.alpha - Faktor interpolasi [0, 1]
   */
  render({ board, activePiece, holdType, canHold, nextQueue, ghostEnabled, alpha }) {
    const palette = this.themeSystem.getPalette();
    this._renderBoard(board, activePiece, ghostEnabled, alpha, palette);
    this._renderHold(holdType, canHold, palette);
    this._renderNextQueue(nextQueue, palette);
  }

  /**
   * Merender grid papan utama 10x20 dan seluruh efek di dalamnya.
   */
  _renderBoard(board, activePiece, ghostEnabled, alpha, palette) {
    const ctx = this.boardCtx;
    const width = BOARD_CONFIG.COLS * this.cellSize;
    const height = BOARD_CONFIG.VISIBLE_ROWS * this.cellSize;

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // Latar belakang papan
    ctx.fillStyle = palette.canvasBg;
    ctx.fillRect(0, 0, width, height);

    // Efek getar dan pantulan vertikal halus saat Tetris / Hard Drop
    const shakeX = this.boardShake > 0.1 ? (Math.random() - 0.5) * this.boardShake : 0;
    const shakeY = this.boardShake > 0.1 ? (Math.random() - 0.5) * this.boardShake : 0;
    if (shakeX !== 0 || shakeY !== 0 || this.boardBounceY > 0.05) {
      ctx.translate(shakeX, shakeY + this.boardBounceY);
    }

    // Garis kisi papan
    this._drawGrid(ctx, width, height, palette);

    // Peringatan visual jika tumpukan mencapai zona bahaya (4 baris teratas terlihat)
    this._drawDangerZone(ctx, board, width);

    // Jejak cahaya Hard Drop
    this._drawDropTrails(ctx);

    // Blok yang sudah terkunci di papan (baris terlihat: BUFFER_ROWS .. TOTAL_ROWS - 1)
    for (let y = BOARD_CONFIG.BUFFER_ROWS; y < BOARD_CONFIG.TOTAL_ROWS; y++) {
      const visibleY = y - BOARD_CONFIG.BUFFER_ROWS;
      for (let x = 0; x < BOARD_CONFIG.COLS; x++) {
        const cellType = board.grid[y][x];
        if (cellType) {
          const color = palette.pieces[cellType] || palette.accent;
          this._drawBevelBlock(
            ctx,
            x * this.cellSize,
            visibleY * this.cellSize,
            this.cellSize,
            color,
            1
          );
        }
      }
    }

    // Kilatan sel yang baru terkunci
    this._drawLockFlashes(ctx);

    // Ghost Piece dan Bidak Aktif
    if (activePiece) {
      const matrix = activePiece.getMatrix();
      const ghostY = board.getGhostY(activePiece);

      if (ghostEnabled && ghostY > activePiece.y) {
        this._drawGhostPiece(ctx, matrix, activePiece.x, ghostY, activePiece.type, palette);
      }

      // Hitung posisi terinterpolasi untuk pergerakan halus antar-tick
      const interpX = lerp(activePiece.prevX, activePiece.x, alpha);
      const rawInterpY = lerp(activePiece.prevY, activePiece.y, alpha);
      const interpY = Math.min(rawInterpY, ghostY);

      // Kilau halus ketika bidak menyentuh dasar dan lock delay hampir habis
      const lockProgress = clamp(activePiece.lockTimerMs / SIMULATION_CONFIG.LOCK_DELAY_MS, 0, 1);
      const pieceAlpha = 1 - lockProgress * 0.25;
      const color = palette.pieces[activePiece.type] || palette.accent;

      for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix[r].length; c++) {
          if (matrix[r][c] !== 0) {
            const drawY = interpY + r - BOARD_CONFIG.BUFFER_ROWS;
            if (drawY > -1) {
              this._drawBevelBlock(
                ctx,
                (interpX + c) * this.cellSize,
                drawY * this.cellSize,
                this.cellSize,
                color,
                pieceAlpha
              );
              if (lockProgress > 0.05) {
                ctx.fillStyle = `rgba(255, 255, 255, ${lockProgress * 0.28})`;
                ctx.fillRect(
                  (interpX + c) * this.cellSize + 2,
                  drawY * this.cellSize + 2,
                  this.cellSize - 4,
                  this.cellSize - 4
                );
              }
            }
          }
        }
      }
    }

    // Gelombang kejut, cincin wall kick, kilatan baris, gelombang level up, dan partikel
    this._drawKickRings(ctx);
    this._drawShockwaves(ctx);
    this._drawLineFlashes(ctx, width, palette);
    this._drawLevelUpWave(ctx, width, height, palette);
    this._drawParticles(ctx);

    // Kilau bingkai dalam saat aksi spesial (Tetris / T-Spin / Level Up)
    if (this.boardGlowAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.boardGlowAlpha;
      ctx.strokeStyle = this.boardGlowColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, width - 4, height - 4);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Menggambar garis kisi halus pada papan.
   */
  _drawGrid(ctx, width, height, palette) {
    ctx.strokeStyle = palette.canvasGrid;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = 1; x < BOARD_CONFIG.COLS; x++) {
      const px = x * this.cellSize + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
    }

    for (let y = 1; y < BOARD_CONFIG.VISIBLE_ROWS; y++) {
      const py = y * this.cellSize + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
    }

    ctx.stroke();
  }

  /**
   * Menampilkan vinyet peringatan merah lembut di tepi atas saat tumpukan mendekati batas.
   */
  _drawDangerZone(ctx, board, width) {
    let hasDanger = false;
    for (let y = BOARD_CONFIG.BUFFER_ROWS; y < BOARD_CONFIG.BUFFER_ROWS + 4; y++) {
      if (board.grid[y].some((cell) => cell !== null)) {
        hasDanger = true;
        break;
      }
    }
    if (!hasDanger) return;

    const pulse = 0.14 + 0.09 * Math.sin(this._animTimeMs * 0.008);
    const grad = ctx.createLinearGradient(0, 0, 0, this.cellSize * 4);
    grad.addColorStop(0, `rgba(251, 113, 133, ${pulse})`);
    grad.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, this.cellSize * 4);
  }

  /**
   * Menggambar satu kotak blok dengan gradien linear, highlight bevel atas-kiri,
   * bayangan bevel bawah-kanan, dan faset tengah.
   */
  _drawBevelBlock(ctx, px, py, size, baseColor, opacity = 1) {
    const pad = 1;
    const x = px + pad;
    const y = py + pad;
    const s = size - pad * 2;
    const radius = Math.max(2, Math.floor(s * 0.14));

    ctx.save();
    ctx.globalAlpha = opacity;

    this._roundRectPath(ctx, x, y, s, s, radius);

    const grad = ctx.createLinearGradient(x, y, x + s, y + s);
    grad.addColorStop(0, baseColor);
    grad.addColorStop(1, baseColor);
    ctx.fillStyle = grad;
    ctx.fill();

    const sheen = ctx.createLinearGradient(x, y, x, y + s);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
    sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.05)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
    ctx.fillStyle = sheen;
    ctx.fill();

    // Highlight tepi atas dan kiri
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x + radius, y + 1);
    ctx.lineTo(x + s - radius, y + 1);
    ctx.moveTo(x + 1, y + radius);
    ctx.lineTo(x + 1, y + s - radius);
    ctx.stroke();

    // Bayangan tepi bawah dan kanan
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.moveTo(x + radius, y + s - 1);
    ctx.lineTo(x + s - radius, y + s - 1);
    ctx.moveTo(x + s - 1, y + radius);
    ctx.lineTo(x + s - 1, y + s - radius);
    ctx.stroke();

    // Faset tengah
    const inset = Math.max(4, Math.floor(s * 0.22));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(x + inset, y + inset, s - inset * 2, s - inset * 2);

    ctx.restore();
  }

  /**
   * Menggambar bayangan Ghost Piece sebagai penunjuk lokasi pendaratan.
   */
  _drawGhostPiece(ctx, matrix, gridX, gridY, type, palette) {
    const color = palette.pieces[type] || palette.ghostStroke;
    ctx.save();

    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] !== 0) {
          const visY = gridY + r - BOARD_CONFIG.BUFFER_ROWS;
          if (visY < 0) continue;

          const x = (gridX + c) * this.cellSize + 2;
          const y = visY * this.cellSize + 2;
          const s = this.cellSize - 4;

          ctx.fillStyle = palette.ghostFill;
          this._roundRectPath(ctx, x, y, s, s, 3);
          ctx.fill();

          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }

    ctx.restore();
  }

  /**
   * Menggambar efek jejak vertikal setelah Hard Drop.
   */
  _drawDropTrails(ctx) {
    for (const trail of this.dropTrails) {
      const progress = clamp(trail.ageMs / trail.durationMs, 0, 1);
      const alpha = (1 - easeOutCubic(progress)) * 0.28;
      if (alpha <= 0.01) continue;

      ctx.save();
      for (let r = 0; r < trail.matrix.length; r++) {
        for (let c = 0; c < trail.matrix[r].length; c++) {
          if (trail.matrix[r][c] !== 0) {
            const x = (trail.x + c) * this.cellSize + 3;
            const top = Math.max(0, (trail.fromY + r) * this.cellSize);
            const bottom = (trail.toY + r) * this.cellSize;
            const h = Math.max(0, bottom - top);

            if (h > 0) {
              const grad = ctx.createLinearGradient(0, top, 0, bottom);
              grad.addColorStop(0, 'rgba(255,255,255,0)');
              grad.addColorStop(1, trail.color);
              ctx.globalAlpha = alpha;
              ctx.fillStyle = grad;
              ctx.fillRect(x, top, this.cellSize - 6, h);
            }
          }
        }
      }
      ctx.restore();
    }
  }

  /**
   * Menggambar kilatan putih lembut pada sel yang baru saja terkunci.
   */
  _drawLockFlashes(ctx) {
    for (const lockFlash of this.lockFlashes) {
      const t = clamp(lockFlash.ageMs / lockFlash.durationMs, 0, 1);
      const alpha = (1 - easeOutQuad(t)) * 0.65;
      const expand = t * 4;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;

      for (const cell of lockFlash.cells) {
        const visY = cell.y - BOARD_CONFIG.BUFFER_ROWS;
        if (visY < 0) continue;
        const x = cell.x * this.cellSize;
        const y = visY * this.cellSize;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(x + 1, y + 1, this.cellSize - 2, this.cellSize - 2);
        ctx.strokeRect(
          x - expand * 0.5,
          y - expand * 0.5,
          this.cellSize + expand,
          this.cellSize + expand
        );
      }
      ctx.restore();
    }
  }

  /**
   * Menggambar cincin denyut halus saat SRS wall kick berhasil dilakukan.
   */
  _drawKickRings(ctx) {
    for (const ring of this.kickRings) {
      const t = clamp(ring.ageMs / ring.durationMs, 0, 1);
      const radius = 8 + easeOutCubic(t) * 28;
      const alpha = (1 - t) * 0.65;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Menggambar gelombang kejut radial saat Tetris, T-Spin, atau Perfect Clear terjadi.
   */
  _drawShockwaves(ctx) {
    for (const wave of this.shockwaves) {
      const t = clamp(wave.ageMs / wave.durationMs, 0, 1);
      const radius = 14 + easeOutCubic(t) * wave.maxRadius;
      const alpha = (1 - easeOutQuad(t)) * 0.55;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = wave.color;
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Menggambar kilatan sapuan cahaya pada baris yang baru dihapus.
   */
  _drawLineFlashes(ctx, width, palette) {
    for (const flash of this.lineFlashes) {
      const t = clamp(flash.ageMs / flash.durationMs, 0, 1);
      const alpha = (1 - easeOutCubic(t)) * (flash.isSpecial ? 0.9 : 0.7);
      const y = flash.row * this.cellSize;
      const shrink = t * (this.cellSize * 0.65);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = flash.isSpecial ? palette.accent : '#ffffff';
      ctx.fillRect(0, y + shrink * 0.5, width, Math.max(2, this.cellSize - shrink));

      // Sapuan garis putih tajam dari tengah ke tepi papan
      const sweepWidth = width * easeOutCubic(Math.min(1, t * 1.4));
      const sweepX = (width - sweepWidth) * 0.5;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sweepX, y + this.cellSize * 0.35, sweepWidth, this.cellSize * 0.3);
      ctx.restore();
    }
  }

  /**
   * Menggambar gelombang cahaya naik dari bawah ke atas saat Level Up.
   */
  _drawLevelUpWave(ctx, width, height, palette) {
    if (this.levelUpWaveProgress < 0) return;
    const t = this.levelUpWaveProgress;
    const bandY = lerp(height, -40, easeOutCubic(t));
    const alpha = (1 - t) * 0.45;

    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createLinearGradient(0, bandY - 36, 0, bandY + 36);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, palette.accent);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, bandY - 36, width, 72);
    ctx.restore();
  }

  /**
   * Menggambar partikel pecahan blok berputar.
   */
  _drawParticles(ctx) {
    for (const p of this.particles) {
      const t = clamp(p.ageMs / p.durationMs, 0, 1);
      const scale = 1 - t * 0.45;
      const s = p.size * scale;

      ctx.save();
      ctx.globalAlpha = 1 - easeOutCubic(t);
      ctx.translate(p.x, p.y);
      if (p.angle !== 0) {
        ctx.rotate(p.angle);
      }
      ctx.fillStyle = p.color;
      ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
      ctx.restore();
    }
  }

  /**
   * Merender bidak di slot Hold disertai kilatan saat bertukar.
   */
  _renderHold(holdType, canHold, palette) {
    const ctx = this.holdCtx;
    const w = 120;
    const h = 88;
    ctx.clearRect(0, 0, w, h);

    if (this.holdFlashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.holdFlashAlpha * 0.28;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (!holdType) return;
    const opacity = canHold ? 1 : 0.38;
    this._drawCenteredPreviewPiece(ctx, holdType, w / 2, h / 2, 20, palette, opacity);
  }

  /**
   * Merender daftar 5 bidak berikutnya pada Next Queue.
   */
  _renderNextQueue(nextQueue, palette) {
    const ctx = this.nextCtx;
    const w = 120;
    const h = 380;
    ctx.clearRect(0, 0, w, h);

    const slotHeight = h / Math.max(1, nextQueue.length);
    nextQueue.forEach((type, idx) => {
      const centerY = slotHeight * (idx + 0.5);
      const blockSize = idx === 0 ? 20 : 17;
      this._drawCenteredPreviewPiece(ctx, type, w / 2, centerY, blockSize, palette, 1);
    });
  }

  /**
   * Menggambar satu bidak secara terpusat berdasarkan bounding box sel aktifnya.
   */
  _drawCenteredPreviewPiece(ctx, type, centerX, centerY, blockSize, palette, opacity) {
    const matrix = TETROMINO_SHAPES[type][0];
    let minC = 4;
    let maxC = -1;
    let minR = 4;
    let maxR = -1;

    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] !== 0) {
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
        }
      }
    }

    const pieceCols = maxC - minC + 1;
    const pieceRows = maxR - minR + 1;
    const startX = centerX - (pieceCols * blockSize) / 2;
    const startY = centerY - (pieceRows * blockSize) / 2;
    const color = palette.pieces[type] || palette.accent;

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (matrix[r][c] !== 0) {
          this._drawBevelBlock(
            ctx,
            startX + (c - minC) * blockSize,
            startY + (r - minR) * blockSize,
            blockSize,
            color,
            opacity
          );
        }
      }
    }
  }

  /**
   * Helper membuat path persegi dengan sudut membulat.
   */
  _roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
