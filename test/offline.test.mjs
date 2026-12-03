// Run: node test/offline.test.mjs
// Every file the app loads must be in sw.js's offline list, or the home-screen app can't start
// with no internet (a missing module stops the whole app). This test walks the app's imports and
// the files it fetches, and compares them with FILES in sw.js.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('offline');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const rel = (from, to) => normalize(join(dirname(from), to)).replace(/\\/g, '/');

const sw = read('sw.js');
const FILES = JSON.parse(`[${/const FILES = \[([\s\S]*?)\];/.exec(sw)[1].replace(/'/g, '"')}]`);
const shell = /const SHELL = '([^']+)'/.exec(sw)[1];
ok('offline cache is named for alarmMe', shell.startsWith('alarmme-shell-'), shell);

// Walk static imports from app.js.
const needed = new Set();
const walk = (file) => {
  if (needed.has(file)) return;
  needed.add(file);
  for (const m of read(file).matchAll(/^\s*import\s[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm)) walk(rel(file, m[1]));
};
walk('app.js');
// Files the app fetches by name, and what index.html links to.
for (const m of read('app.js').matchAll(/fetch\('([^'/][^']*\.json)'/g)) needed.add(m[1]);
for (const m of read('index.html').matchAll(/(?:href|src)="([^"#:]+)"/g)) needed.add(m[1]);
needed.add('index.html');
// Files the stylesheets load (fonts).
for (const css of ['style.css', 'motion.css']) for (const m of read(css).matchAll(/url\("?([^")#:]+)"?\)/g)) needed.add(m[1]);

for (const f of [...needed].sort()) ok(`offline list has ${f}`, FILES.includes(f));
for (const f of FILES) if (f !== './') ok(`${f} exists`, existsSync(join(ROOT, f)));
check('no file listed twice', new Set(FILES).size, FILES.length);
ok('app.js registers the offline cache', /serviceWorker\.register\('sw\.js'\)/.test(read('app.js')));
ok('a script never gets the page in its place', /req\.mode === 'navigate'/.test(sw));

done();
