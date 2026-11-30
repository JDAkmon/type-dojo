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

export function encodeCheckpoint({era, completed, lesson, answers, hint}) {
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
