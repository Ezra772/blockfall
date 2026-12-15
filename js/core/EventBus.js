/**
 * EventBus.js
 * Sistem komunikasi publish/subscribe terpusat antar modul tanpa ketergantungan langsung (decoupled).
 * Mendukung prioritas listener, one-time listener (`once`), dan penghapusan listener yang aman.
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Array<{callback: Function, priority: number, once: boolean}>>} */
    this.listeners = new Map();
  }

  /**
   * Mendaftarkan listener untuk sebuah event.
   * @param {string} eventName - Nama event dari Constants.EVENTS
   * @param {Function} callback - Fungsi penangan event
   * @param {{ priority?: number, once?: boolean }} [options]
   * @returns {() => void} Fungsi unsubscribe untuk membatalkan langganan
   */
  on(eventName, callback, options = {}) {
    if (typeof callback !== 'function') {
      throw new TypeError('Callback EventBus harus berupa fungsi.');
    }

    const { priority = 0, once = false } = options;

    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, []);
    }

    const entry = { callback, priority, once };
    const list = this.listeners.get(eventName);
    list.push(entry);

    // Urutkan berdasarkan prioritas tertinggi lebih dahulu
    list.sort((a, b) => b.priority - a.priority);

    return () => this.off(eventName, callback);
  }

  /**
   * Mendaftarkan listener yang hanya dijalankan satu kali saat event dipancarkan.
   * @param {string} eventName
   * @param {Function} callback
   * @param {number} [priority=0]
   * @returns {() => void}
   */
  once(eventName, callback, priority = 0) {
    return this.on(eventName, callback, { priority, once: true });
  }

  /**
   * Menghapus listener tertentu dari sebuah event.
   * @param {string} eventName
   * @param {Function} callback
   */
  off(eventName, callback) {
    const list = this.listeners.get(eventName);
    if (!list) return;

    const filtered = list.filter((entry) => entry.callback !== callback);
    if (filtered.length === 0) {
      this.listeners.delete(eventName);
    } else {
      this.listeners.set(eventName, filtered);
    }
  }

  /**
   * Memancarkan event secara sinkron ke seluruh listener terdaftar.
   * @param {string} eventName
   * @param {*} [payload]
   */
  emit(eventName, payload) {
    const list = this.listeners.get(eventName);
    if (!list || list.length === 0) return;

    // Salin array agar aman jika ada listener yang memanggil off/once di dalam handler
    const snapshot = list.slice();
    for (const entry of snapshot) {
      if (entry.once) {
        this.off(eventName, entry.callback);
      }
      entry.callback(payload);
    }
  }

  /**
   * Menghapus seluruh listener (berguna saat reset atau pengujian).
   * @param {string} [eventName] - Jika diisi, hanya menghapus event tersebut
   */
  clear(eventName) {
    if (eventName) {
      this.listeners.delete(eventName);
    } else {
      this.listeners.clear();
    }
  }
}
