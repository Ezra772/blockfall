/**
 * Assert.js
 * Utilitas assertion ringan tanpa dependensi eksternal untuk suite unit test.
 * Dapat berjalan baik di Node.js maupun di lingkungan browser ES6 modules.
 */

export class AssertionError extends Error {
  /**
   * @param {string} message
   */
  constructor(message) {
    super(message);
    this.name = 'AssertionError';
  }
}

/**
 * Memastikan kondisi bernilai truthy.
 * @param {unknown} condition
 * @param {string} [message]
 */
export function assert(condition, message = 'Assertion gagal') {
  if (!condition) {
    throw new AssertionError(message);
  }
}

/**
 * Memastikan dua nilai primitif sama persis (strict equality ===).
 * @template T
 * @param {T} actual
 * @param {T} expected
 * @param {string} [message]
 */
export function assertEqual(actual, expected, message = '') {
  if (!Object.is(actual, expected)) {
    const prefix = message ? `${message}: ` : '';
    throw new AssertionError(
      `${prefix}Ekspektasi ${JSON.stringify(expected)}, tetapi mendapat ${JSON.stringify(actual)}`
    );
  }
}

/**
 * Memastikan dua objek/array identik secara mendalam (deep equality).
 * @param {unknown} actual
 * @param {unknown} expected
 * @param {string} [message]
 */
export function assertDeepEqual(actual, expected, message = '') {
  if (!deepEqual(actual, expected)) {
    const prefix = message ? `${message}: ` : '';
    throw new AssertionError(
      `${prefix}Deep equality gagal.\nEkspektasi: ${JSON.stringify(expected)}\nAktual:     ${JSON.stringify(actual)}`
    );
  }
}

/**
 * Pembanding rekursif untuk objek dan array sederhana.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;

  if (Array.isArray(a) !== Array.isArray(b)) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;

  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!deepEqual(a[key], b[key])) return false;
  }
  return true;
}
