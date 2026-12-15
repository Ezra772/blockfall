/**
 * testRunner.js
 * Runner unit test ES6 sederhana tanpa dependensi eksternal.
 * Mendukung eksekusi baik melalui CLI Node.js maupun halaman browser.
 */

export function createTestSuite() {
  const suites = [];
  let currentSuite = null;

  function describe(name, fn) {
    currentSuite = { name, tests: [] };
    suites.push(currentSuite);
    fn();
    currentSuite = null;
  }

  function it(title, fn) {
    if (!currentSuite) {
      throw new Error('it() harus dipanggil di dalam describe()');
    }
    currentSuite.tests.push({ title, fn });
  }

  async function run() {
    let passed = 0;
    let failed = 0;
    const results = [];

    for (const suite of suites) {
      const suiteReport = { name: suite.name, cases: [] };
      for (const testCase of suite.tests) {
        try {
          await testCase.fn();
          passed++;
          suiteReport.cases.push({ title: testCase.title, ok: true });
        } catch (err) {
          failed++;
          suiteReport.cases.push({
            title: testCase.title,
            ok: false,
            error: err instanceof Error ? err.message : String(err)
          });
        }
      }
      results.push(suiteReport);
    }

    return { passed, failed, total: passed + failed, results };
  }

  return { describe, it, run };
}
