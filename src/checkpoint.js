import {chapterSets, dualApplicationSets} from './curriculum.js';

// Version 1 is a fixed curriculum. Keep these slots, question order and answer
// choices stable for codes people have already written down (see the fixtures).
const LESSON_IDS = ['basics', 'elements', 'physical', 'strange', 'later', 'dual'];
const SINGLE = [0, 0.5, 1, 2];
const DUAL = [0, 0.25, 0.5, 1, 2, 4];
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CHECK_MODULUS = 37;
const CHECK_RESIDUE = 17;
const NEXT_VERSION = 2 ** 34;

// A position is the course landing, a chapter's reading page, or an unfinished
// quiz with its exact first answers and the current question's hint flag.
let nextEraStart = 0;
const layouts = ['1', '2', '6'].map(era => {
  let positionCount = 1;
  const chapters = [];
  for (const id of LESSON_IDS) {
    if (era === '1' && id === 'later') continue;
    const length = era === '2' && id === 'later' ? 6 : 8;
    const choices = id === 'dual' ? DUAL : SINGLE;
    const radix = choices.length * 2;
    const prefixCount = (radix ** length - 1) / (radix - 1);
    chapters.push({id, length, choices, radix, start: positionCount});
    positionCount += 1 + 2 * prefixCount;
  }
  const start = nextEraStart;
  nextEraStart += positionCount * 2 ** chapters.length;
  return {era, chapters, positionCount, start, end: nextEraStart};
});

function invalidCheckpoint() {
  return new Error('This Ground Zero checkpoint is invalid.');
}

export function encodeCheckpoint(checkpoint) {
  if (hasExpandedProgress(checkpoint)) return encodeSetCheckpoint(checkpoint);
  const {era, completed, lesson, answers, hint} = checkpoint;
  const layout = layouts.find(item => item.era === era);
  if (!layout || !Array.isArray(completed) || typeof hint !== 'boolean') throw invalidCheckpoint();
  let completedMask = 0;
  for (const id of completed) {
    const index = layout.chapters.findIndex(chapter => chapter.id === id);
    if (index < 0 || (completedMask & (1 << index))) throw invalidCheckpoint();
    completedMask |= 1 << index;
  }

  let position = 0;
  if (lesson === null) {
    if (answers !== null || hint) throw invalidCheckpoint();
  } else {
    const chapter = layout.chapters.find(item => item.id === lesson);
    if (!chapter) throw invalidCheckpoint();
    position = chapter.start;
    if (answers === null) {
      if (hint) throw invalidCheckpoint();
    } else {
      if (!Array.isArray(answers) || answers.length >= chapter.length) throw invalidCheckpoint();
      let prefix = 0;
      for (const answer of answers) {
        const choice = chapter.choices.indexOf(answer?.value);
        if (choice < 0 || typeof answer.assisted !== 'boolean') throw invalidCheckpoint();
        // Bijective digits 1..radix distinguish no answers from leading zero choices.
        prefix = prefix * chapter.radix + 1 + 2 * choice + Number(answer.assisted);
      }
      position += 1 + 2 * prefix + Number(hint);
    }
  }

  const payload = layout.start + completedMask * layout.positionCount + position;
  // Every code has the same residue mod 37. Since 32 and 31 are coprime
  // to 37, a single changed digit or adjacent transposition always fails.
  let word = payload * CHECK_MODULUS + CHECK_RESIDUE;
  let code = '';
  for (let i = 0; i < 8; i++) {
    code = ALPHABET[word % 32] + code;
    word = Math.floor(word / 32);
  }
  return code.slice(0, 4) + '-' + code.slice(4);
}

export function decodeCheckpoint(code) {
  if (typeof code === 'string' && /^G2/i.test(code.trim()) && code.trim().replace(/[ -]/g, '').length !== 8) {
    return decodeSetCheckpoint(code.trim().toUpperCase());
  }
  if (typeof code !== 'string' || !/^[a-zA-Z0-9]{4}[- ]?[a-zA-Z0-9]{4}$/.test(code.trim())) {
    throw new Error('Enter the eight letters and numbers from your checkpoint.');
  }
  const digits = code.trim().toUpperCase().replace(/[- ]/, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  let word = 0;
  for (const digit of digits) {
    const value = ALPHABET.indexOf(digit);
    if (value < 0) throw invalidCheckpoint();
    word = word * 32 + value;
  }
  if (word % CHECK_MODULUS !== CHECK_RESIDUE) throw new Error('Check the characters in your checkpoint and try again.');
  const payload = Math.floor(word / CHECK_MODULUS);
  if (payload >= NEXT_VERSION) throw new Error('This checkpoint version is unsupported.');
  const layout = layouts.find(item => payload < item.end);
  if (!layout) throw invalidCheckpoint();

  const offset = payload - layout.start;
  const completedMask = Math.floor(offset / layout.positionCount);
  const position = offset % layout.positionCount;
  const completed = layout.chapters.filter((_, i) => completedMask & (1 << i)).map(chapter => chapter.id);
  const checkpoint = {era: layout.era, completed, lesson: null, answers: null, hint: false};
  if (position === 0) return checkpoint;
  const chapter = layout.chapters.findLast(item => item.start <= position);
  checkpoint.lesson = chapter.id;
  if (position === chapter.start) return checkpoint;

  const quizPosition = position - chapter.start - 1;
  checkpoint.hint = quizPosition % 2 === 1;
  checkpoint.answers = [];
  let prefix = Math.floor(quizPosition / 2);
  while (prefix > 0) {
    const digit = (prefix - 1) % chapter.radix;
    checkpoint.answers.unshift({value: chapter.choices[Math.floor(digit / 2)], assisted: digit % 2 === 1});
    prefix = Math.floor((prefix - 1) / chapter.radix);
  }
  return checkpoint;
}

function hasExpandedProgress(checkpoint) {
  return !!(Object.keys(checkpoint.lessonSets ?? {}).length || checkpoint.dualSets ||
    checkpoint.lessonSet !== undefined || checkpoint.dualSet !== undefined);
}

// G2 keeps the six chapter slots in V1 order. Fields are packed low bits first.
// A final 1 bit preserves leading zeros; the mod-37 check detects mistyped symbols.
function encodeSetCheckpoint(checkpoint) {
  const {era, completed, lesson, answers, hint, lessonSets = {}, dualSets = 0, lessonSet, dualSet} = checkpoint;
  const eraIndex = ['1','2','6'].indexOf(era);
  if (eraIndex < 0 || !Array.isArray(completed) || new Set(completed).size !== completed.length ||
      completed.some(id => !LESSON_IDS.includes(id)) || typeof hint !== 'boolean' ||
      !lessonSets || typeof lessonSets !== 'object' || Array.isArray(lessonSets) ||
      Object.entries(lessonSets).some(([id,count]) => !completed.includes(id) || !Number.isInteger(count) || count < 2)) {
    throw invalidCheckpoint();
  }
  let bits = 0n, offset = 0n;
  function put(value, width) {
    if (!Number.isInteger(value) || value < 0 || value >= 2 ** width) throw invalidCheckpoint();
    bits |= BigInt(value) << offset;
    offset += BigInt(width);
  }
  put(eraIndex, 2);
  for (const id of LESSON_IDS) {
    const count = lessonSets[id] ?? Number(completed.includes(id));
    if (count > chapterSets(id, era).length) throw invalidCheckpoint();
    put(Math.min(count, 3), 2);
    if (count >= 3) put(count - 3, 5);
  }
  put(Number(dualSets !== 0), 1);
  if (dualSets !== 0) {
    if (dualSets > dualApplicationSets(era).length) throw invalidCheckpoint();
    put(dualSets, 9);
  }
  const slot = lesson === null ? 0 : LESSON_IDS.indexOf(lesson) + 1;
  if (lesson !== null && (!slot || !chapterSets(lesson, era).length)) throw invalidCheckpoint();
  put(slot, 3);
  if (answers === null) {
    if (hint || lessonSet !== undefined || dualSet !== undefined) throw invalidCheckpoint();
    if (slot) put(0, 2); // Lesson notes
  } else {
    if (!slot || !Array.isArray(answers)) throw invalidCheckpoint();
    const kind = dualSet !== undefined ? 3 : lessonSet !== undefined ? 2 : 1;
    const completedSets = lessonSets[lesson] ?? Number(completed.includes(lesson));
    put(kind, 2);
    if (kind === 2) {
      if (lessonSet < 1 || lessonSet > completedSets) throw invalidCheckpoint();
      put(lessonSet, 5);
    } else if (kind === 3) {
      if (lesson !== 'dual' || lessonSet !== undefined || dualSet > dualSets) throw invalidCheckpoint();
      put(dualSet, 9);
    }
    const set = kind === 3 ? dualApplicationSets(era)[dualSet] : chapterSets(lesson, era)[lessonSet ?? 0];
    if (!set || answers.length >= set.length) throw invalidCheckpoint();
    put(answers.length, 3);
    put(Number(hint), 1);
    for (const [index, answer] of answers.entries()) {
      if (typeof answer?.assisted !== 'boolean') throw invalidCheckpoint();
      const choices = set[index].ds.length === 2 ? DUAL : SINGLE;
      const digit = choices.indexOf(answer.value);
      put(digit * 2 + Number(answer.assisted), choices === DUAL ? 4 : 3);
    }
  }
  put(1, 1);
  let word = bits * 37n + 17n, digits = '';
  while (word) {
    digits = ALPHABET[Number(word % 32n)] + digits;
    word /= 32n;
  }
  // Keep every G2 ticket distinguishable from a V1 ticket even without separators.
  return 'G2-' + digits.padStart(7,'0').match(/.{1,4}/g).join('-');
}

function decodeSetCheckpoint(code) {
  if (code.length > 40 || !/^G2[0-9A-Z -]+$/.test(code)) throw invalidCheckpoint();
  const digits = code.slice(2).replace(/[ -]/g,'').replaceAll('O','0').replace(/[IL]/g,'1');
  let word = 0n;
  for (const symbol of digits) {
    const digit = ALPHABET.indexOf(symbol);
    if (digit < 0) throw invalidCheckpoint();
    word = word * 32n + BigInt(digit);
  }
  if (word % 37n !== 17n) throw invalidCheckpoint();
  let bits = word / 37n;
  function take(width) {
    const radix = 2n ** BigInt(width);
    const value = Number(bits % radix);
    bits /= radix;
    return value;
  }
  const era = ['1','2','6'][take(2)];
  if (!era) throw invalidCheckpoint();
  const checkpoint = {era, completed:[], lesson:null, answers:null, hint:false};
  for (const id of LESSON_IDS) {
    let count = take(2);
    if (count === 3) count += take(5);
    if (count) checkpoint.completed.push(id);
    if (count > 1) (checkpoint.lessonSets ??= {})[id] = count;
  }
  if (take(1)) checkpoint.dualSets = take(9);
  const slot = take(3);
  if (slot) {
    checkpoint.lesson = LESSON_IDS[slot - 1];
    if (!checkpoint.lesson) throw invalidCheckpoint();
    const kind = take(2);
    if (kind) {
      if (kind === 2) checkpoint.lessonSet = take(5);
      if (kind === 3) checkpoint.dualSet = take(9);
      const set = kind === 3 ? dualApplicationSets(era)[checkpoint.dualSet] : chapterSets(checkpoint.lesson, era)[checkpoint.lessonSet ?? 0];
      const length = take(3);
      if (!set || length >= set.length) throw invalidCheckpoint();
      checkpoint.hint = !!take(1);
      checkpoint.answers = [];
      for (let i=0; i<length; i++) {
        const choices = set[i].ds.length === 2 ? DUAL : SINGLE;
        const digit = take(choices === DUAL ? 4 : 3);
        checkpoint.answers.push({value:choices[Math.floor(digit / 2)], assisted:!!(digit % 2)});
      }
    }
  }
  // Check cross-field bounds and reject alternate spellings of the binary payload.
  if (bits !== 1n || !hasExpandedProgress(checkpoint) ||
      encodeSetCheckpoint(checkpoint).slice(3).replaceAll('-','') !== digits) throw invalidCheckpoint();
  return checkpoint;
}
