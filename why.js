// why.js: the type-your-why check, saved reasons, and the mornings streak.
// Pure functions, no DOM, so it can be tested in Node (see test/why.test.mjs).
// (What the coach says lives in dialogue.js; the profile and wake link in purpose.js.)

export const WHY_MAX = 60;   // characters
export const MOVE_MAX = 50;
export const SAVED_MAX = 6;  // how many past reasons to keep as quick picks
const FALLBACK = 'I am up';

// One word, lowercased, accents and punctuation removed ("Gym," -> "gym", "7:30" -> "730").
const normWord = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '');

// What you have to type to turn the alarm off. With no usable reason it's "I am up".
export function whyTarget(why) {
  const w = (why || '').trim();
  return w && normWord(w) ? w : FALLBACK;
}

// Edit distance (insertions, deletions, swaps of one letter).
export function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Half-asleep thumbs make typos: short words must be exact, 4+ letters allow 1 typo, 8+ allow 2.
export function wordClose(want, got) {
  if (want === got) return true;
  const tol = want.length >= 8 ? 2 : want.length >= 4 ? 1 : 0;
  return tol > 0 && Math.abs(want.length - got.length) <= tol && lev(want, got) <= tol;
}

// How much of the target has been typed, word by word, in order.
// Returns { tokens: [{ text, need, ok }], done, total, complete }.
export function whyProgress(target, typed) {
  const got = (typed || '').split(/\s+/).map(normWord).filter(Boolean);
  let k = 0;
  const tokens = target.trim().split(/\s+/).filter(Boolean).map((text) => {
    const w = normWord(text);
    if (!w) return { text, need: false, ok: true }; // "&", "-", emoji: nothing to type
    const g = got[k++];
    return { text, need: true, ok: g !== undefined && wordClose(w, g) };
  });
  const need = tokens.filter((t) => t.need);
  const done = need.filter((t) => t.ok).length;
  return { tokens, done, total: need.length, complete: need.length > 0 && done === need.length };
}

// Keeps a short list of past reasons for one-tap reuse (newest first, no repeats).
export function rememberWhy(list, why, max = SAVED_MAX) {
  const w = (why || '').trim();
  if (!w) return (list || []).slice(0, max);
  return [w, ...(list || []).filter((x) => x.toLowerCase() !== w.toLowerCase())].slice(0, max);
}

// Said when the alarm is armed at night.
export function bedtimeLine({ name, why, time }) {
  const n = (name || '').trim(), w = (why || '').trim();
  return `Alarm set for ${time}.${w ? ` Tomorrow you're getting up to ${w}.` : ''} Good night${n ? ', ' + n : ''}.`;
}

// ---------------------------------------------------------------- mornings log
export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Mornings in a row you got up, counting today if you're already up, otherwise ending yesterday.
export function streak(times, now = Date.now()) {
  const days = new Set((times || []).map(dayKey));
  const d = new Date(now);
  d.setHours(12, 0, 0, 0);
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d.getTime()))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
