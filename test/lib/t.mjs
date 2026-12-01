// Tiny test helper shared by test/*.test.mjs (kept in test/lib so `for t in test/*.mjs` skips it).
export function suite(title) {
  let pass = 0, fail = 0;
  const same = (a, b) => Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);
  const check = (name, got, want) => {
    const ok = same(got, want);
    ok ? pass++ : fail++;
    const show = (v) => (typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v) ?? String(v));
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (got ${show(got)}, want ${show(want)})`}`);
  };
  const ok = (name, cond, detail = '') => {
    cond ? pass++ : fail++;
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond || !detail ? '' : `  (${detail})`}`);
  };
  const done = () => {
    console.log(`\n${title}: ${pass} passed, ${fail} failed`);
    process.exitCode = fail ? 1 : 0;
  };
  return { check, ok, done };
}
