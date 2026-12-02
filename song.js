// song.js: the alarm song, as data. sounds.js plays it; tools/make-vocals.mjs makes the sung words.
// Original tune and words. Four sung bars over C, Am, F, G, then a one-bar break, looped.

export const BPM = 126;
export const BARS = 5;                 // 4 sung + 1 break
export const EIGHTHS = BARS * 8;

// The tune, one word per note: [start eighth, length in eighths, MIDI note, word]
export const TUNE = [
  [0, 1, 76, 'rise'], [1, 1, 79, 'and'], [2, 2, 84, 'shine'], [4, 1, 83, 'wake'], [5, 1, 84, 'up'], [6, 2, 79, 'now'],
  [8, 1, 76, 'out'], [9, 1, 81, 'of'], [10, 2, 84, 'bed'], [12, 1, 83, 'on'], [13, 1, 81, 'your'], [14, 2, 76, 'feet'],
  [16, 1, 77, 'no'], [17, 1, 81, 'more'], [18, 2, 84, 'sleep'], [20, 1, 86, 'time'], [21, 1, 84, 'to'], [22, 2, 81, 'go'],
  [24, 1, 79, 'wake'], [25, 1, 83, 'up'], [26, 1, 86, 'wake'], [27, 1, 91, 'up'], [28, 2, 89, 'right'], [30, 2, 86, 'now'],
];
// The words as shown on the ringing screen, one line per bar (the break shows nothing).
export const LINES = ['Rise and shine, wake up now', 'Out of bed, on your feet', 'No more sleep, time to go', 'Wake up, wake up, right now'];

// Bass note + 3 chord notes for each bar (the break sits on G, leading back to C at the top).
export const CHORDS = [[48, 60, 64, 67], [45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62], [43, 55, 59, 62]];

export const WORDS = [...new Set(TUNE.map((n) => n[3]))];
