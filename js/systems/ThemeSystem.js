/**
 * ThemeSystem.js
 * Mengelola pergantian tema berbasis CSS Variables secara dinamis dan menyinkronkan
 * palet warna yang terbaca dari DOM ke Canvas Renderer.
 */

import { AVAILABLE_THEMES, EVENTS } from '../core/Constants.js';

export class ThemeSystem {
  /**
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(eventBus) {
    this.eventBus = eventBus;
    this.currentThemeId = AVAILABLE_THEMES[0].id;
    this.palette = this._getFallbackPalette();
  }

  /**
   * Mengembalikan daftar seluruh tema yang tersedia.
   */
  getThemes() {
    return AVAILABLE_THEMES;
  }

  /**
   * Menerapkan tema ke elemen root (`data-theme`) lalu membaca CSS variables terbaru.
   * @param {string} themeId
   */
  applyTheme(themeId) {
    const valid = AVAILABLE_THEMES.some((t) => t.id === themeId);
    const resolvedId = valid ? themeId : AVAILABLE_THEMES[0].id;
    this.currentThemeId = resolvedId;

    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', resolvedId);
      this.palette = this._readPaletteFromCSS();
    }

    this.eventBus.emit(EVENTS.THEME_CHANGED, {
      themeId: resolvedId,
      palette: this.palette
    });
  }

  /**
   * Mengambil palet warna aktif untuk digunakan oleh Canvas Renderer.
   */
  getPalette() {
    return this.palette;
  }

  /**
   * Membaca variabel CSS aktif menggunakan getComputedStyle agar Canvas dan CSS selalu serasi.
   * @returns {object}
   */
  _readPaletteFromCSS() {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return this._getFallbackPalette();
    }

    const styles = getComputedStyle(document.documentElement);
    const read = (varName, fallback) => {
      const val = styles.getPropertyValue(varName).trim();
      return val || fallback;
    };

    return {
      canvasBg: read('--canvas-bg', '#0b0f17'),
      canvasGrid: read('--canvas-grid', 'rgba(255, 255, 255, 0.05)'),
      canvasBorder: read('--border-strong', 'rgba(255, 255, 255, 0.14)'),
      ghostStroke: read('--ghost-stroke', 'rgba(255, 255, 255, 0.35)'),
      ghostFill: read('--ghost-fill', 'rgba(255, 255, 255, 0.08)'),
      accent: read('--accent', '#22d3ee'),
      textPrimary: read('--text-primary', '#f8fafc'),
      pieces: {
        I: read('--tetro-I', '#22d3ee'),
        O: read('--tetro-O', '#facc15'),
        T: read('--tetro-T', '#c084fc'),
        S: read('--tetro-S', '#4ade80'),
        Z: read('--tetro-Z', '#fb7185'),
        J: read('--tetro-J', '#60a5fa'),
        L: read('--tetro-L', '#fb923c')
      }
    };
  }

  /**
   * Palet cadangan apabila dijalankan di luar lingkungan DOM.
   */
  _getFallbackPalette() {
    return {
      canvasBg: '#0b0f17',
      canvasGrid: 'rgba(255, 255, 255, 0.05)',
      canvasBorder: 'rgba(255, 255, 255, 0.14)',
      ghostStroke: 'rgba(255, 255, 255, 0.35)',
      ghostFill: 'rgba(255, 255, 255, 0.08)',
      accent: '#22d3ee',
      textPrimary: '#f8fafc',
      pieces: {
        I: '#22d3ee',
        O: '#facc15',
        T: '#c084fc',
        S: '#4ade80',
        Z: '#fb7185',
        J: '#60a5fa',
        L: '#fb923c'
      }
    };
  }
}
