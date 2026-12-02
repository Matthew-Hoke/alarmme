// Run: node test/quotes.test.mjs
// The morning reading: every entry complete and sourced, every theme well stocked, a different
// reading each day (all of them before any repeats), the theme and Goggins choices respected.
import { QUOTES, THEMES, THEME_NAMES, GROUPS, GROUP_NAMES, cleanReading, pool, readingFor, spokenReading } from '../quotes.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('quotes');
const STOICS = ['Marcus Aurelius', 'Seneca', 'Epictetus'];
const isStoic = (q) => q.group === 'stoic';

// ---- the entries
check('ids are unique', new Set(QUOTES.map((q) => q.id)).size, QUOTES.length);
ok('every entry has a theme, an author, a source, a quote and a story', QUOTES.every((q) => THEMES.includes(q.theme) && q.who && q.source && q.quote && q.story));
ok('every theme and group has a name', THEMES.every((t) => THEME_NAMES[t]) && GROUPS.every((g) => GROUP_NAMES[g]));
ok('every entry is in a group', QUOTES.every((q) => GROUPS.includes(q.group)));
ok('the Stoic group is only Marcus, Seneca and Epictetus', QUOTES.filter(isStoic).every((q) => STOICS.some((n) => q.who.startsWith(n))));
for (const t of THEMES.filter((x) => x !== 'hope')) ok(`${THEME_NAMES[t]}: at least 5 Stoic readings`, QUOTES.filter((q) => q.theme === t && isStoic(q)).length >= 5);
ok('Hope: at least 6 readings', QUOTES.filter((q) => q.theme === 'hope').length >= 6);
for (const g of ['modern', 'anime']) ok(`${GROUP_NAMES[g]}: at least 6 readings, across at least 4 themes`, QUOTES.filter((q) => q.group === g).length >= 6 && new Set(QUOTES.filter((q) => q.group === g).map((q) => q.theme)).size >= 4);
ok('Sisyphus and Hermes are in', QUOTES.some((q) => /Sisyphus/.test(q.quote)) && QUOTES.some((q) => /Hermes/.test(q.who)));
ok('modern and anime lines are short quotes that name their source', QUOTES.filter((q) => q.group === 'modern' || q.group === 'anime').every((q) => q.quote.length <= 170 && q.source.length > 5));
ok('links go only to the public-domain texts', QUOTES.filter((q) => q.url).every((q) => /^(http:\/\/classics\.mit\.edu\/|https:\/\/en\.wikisource\.org\/wiki\/|https:\/\/www\.gutenberg\.org\/ebooks\/\d+$)/.test(q.url)));
ok('every Stoic quote names its public-domain translation and links the full text', QUOTES.filter(isStoic).every((q) => /^Translated by .+ \((1[78]\d\d|1917-1925)\)$/.test(q.credit)
  && /^(http:\/\/classics\.mit\.edu\/|https:\/\/en\.wikisource\.org\/wiki\/Moral_letters_to_Lucilius\/Letter_\d+$)/.test(q.url)));
ok('Goggins: short quotes from his book, no links, no long passages', QUOTES.filter((q) => q.who === 'David Goggins').every((q) => q.quote.length <= 130 && !q.url && !q.credit));
ok('Goggins practices are marked as practices (in our words, not his)', QUOTES.filter((q) => q.practice).every((q) => q.who === 'David Goggins'));
ok('stories are readable: 150 to 520 characters', QUOTES.every((q) => q.story.length >= 150 && q.story.length <= 520), QUOTES.filter((q) => q.story.length < 150 || q.story.length > 520).map((q) => `${q.id}:${q.story.length}`).join(' '));
ok('quotes fit a card: at most 200 characters', QUOTES.every((q) => q.quote.length <= 200));
ok('no markup in the text', QUOTES.every((q) => !/[<>]/.test(q.quote + q.story + q.source)));
ok('quotes in stories are balanced', QUOTES.every((q) => (q.story.match(/"/g) || []).length % 2 === 0 && (q.quote.match(/"/g) || []).length % 2 === 0));
check('the morning one is there (Meditations 5.1)', QUOTES.find((q) => q.id === 'ma-5-1').quote.startsWith('In the morning when thou risest unwillingly'), true);

// ---- choosing
check('defaults: every theme and group, read aloud', cleanReading(undefined), { themes: THEMES, groups: GROUPS, voice: true });
check('an older "Goggins off" setting still leaves him out', cleanReading({ goggins: false }).groups, ['stoic', 'modern', 'anime']);
check('no groups left: all of them', cleanReading({ groups: [] }).groups, GROUPS);
check('unknown themes are dropped', cleanReading({ themes: ['angst', 'bogus'] }).themes, ['angst']);
check('no themes left: all of them', cleanReading({ themes: [] }).themes, THEMES);
check('everything', pool(null).length, QUOTES.length);
ok('one theme only', pool({ themes: ['gratitude'] }).every((q) => q.theme === 'gratitude'));
ok('Goggins off', pool({ goggins: false }).every((q) => q.who !== 'David Goggins') && pool({ goggins: false }).length < QUOTES.length);
ok('anime only', pool({ groups: ['anime'] }).every((q) => q.group === 'anime') && pool({ groups: ['anime'] }).length >= 6);
ok('a theme with nothing from those groups falls back to any theme', pool({ themes: ['hope'], groups: ['goggins'] }).length > 0 && pool({ themes: ['hope'], groups: ['goggins'] }).every((q) => q.group === 'goggins'));

const day = (n) => { const d = new Date(Date.UTC(2026, 11, 2 + n)); return d.toISOString().slice(0, 10); };
check('same day, same reading', readingFor(day(0), null).id, readingFor(day(0), null).id);
ok('the next day, a different one', readingFor(day(0), null).id !== readingFor(day(1), null).id);
check('every reading comes up before any repeats', new Set(Array.from({ length: QUOTES.length }, (_, i) => readingFor(day(i), null).id)).size, QUOTES.length);
ok('"Another" moves to the next one', readingFor(day(0), null, 1).id === readingFor(day(1), null).id);
ok('themes mix from day to day', new Set(Array.from({ length: 6 }, (_, i) => readingFor(day(i), null).theme)).size >= 3);
ok('respects the themes you picked', Array.from({ length: 30 }, (_, i) => readingFor(day(i), { themes: ['sin'], goggins: false })).every((q) => q.theme === 'sin' && q.who !== 'David Goggins'));
ok('and the groups', Array.from({ length: 30 }, (_, i) => readingFor(day(i), { groups: ['modern', 'anime'] })).every((q) => q.group === 'modern' || q.group === 'anime'));
ok('works far in the past and future', !!readingFor('1999-01-01', null) && !!readingFor('2099-12-31', null));

// ---- read aloud
check('said aloud: the quote, then who said it', spokenReading(QUOTES.find((q) => q.id === 'ma-10-16')), 'No longer talk at all about the kind of man that a good man ought to be, but be such. Marcus Aurelius.');
check('a quoted saying drops the quote marks', spokenReading(QUOTES.find((q) => q.id === 'se-5')), 'Cease to hope, he says, and you will cease to fear. Seneca, quoting Hecato.');
check('a cut-off quote ends cleanly', spokenReading(QUOTES.find((q) => q.id === 'se-81')), 'The ungrateful man tortures and torments himself. Seneca.');
check('and starts cleanly', spokenReading(QUOTES.find((q) => q.id === 'ma-5-20')).startsWith('the mind converts'), true);
check('a practice starts with its name', spokenReading(QUOTES.find((q) => q.id === 'dg-mirror')).startsWith('The Accountability Mirror, from David Goggins. Put your goals'), true);
check('anime: the line, then the character', spokenReading(QUOTES.find((q) => q.id === 'anime-lee')), 'A dropout will beat a genius through hard work. Rock Lee.');
ok('every reading can be said', QUOTES.every((q) => /[.!?] [^ ].*\.$/.test(spokenReading(q)) && !/…|"/.test(spokenReading(q))));
check('nothing: says nothing', spokenReading(null), '');

done();
