/**
 * runAllTests.js
 * Runner CLI Node.js untuk menjalankan seluruh suite unit test secara otomatis.
 * Jalankan dengan perintah: `node tests/runAllTests.js`
 */

import { createTestSuite } from './testRunner.js';
import { registerSrsTests } from './srs.test.js';
import { registerCollisionTests } from './collision.test.js';
import { registerLineClearTests } from './lineClear.test.js';

const suite = createTestSuite();
registerSrsTests(suite);
registerCollisionTests(suite);
registerLineClearTests(suite);

const report = await suite.run();

console.log('\n=== HASIL UNIT TEST TETRIS ES6 ===\n');
for (const group of report.results) {
  console.log(`[Suite] ${group.name}`);
  for (const c of group.cases) {
    if (c.ok) {
      console.log(`  PASS  ${c.title}`);
    } else {
      console.error(`  FAIL  ${c.title}\n        -> ${c.error}`);
    }
  }
  console.log('');
}

console.log(`Ringkasan: ${report.passed}/${report.total} lulus, ${report.failed} gagal.`);

if (report.failed > 0) {
  process.exit(1);
}
