import {LESSONS, LESSON_RECALL_PAIRS, dualEffectiveness, typesFor} from './data.js';
import {matchupKey, spaceReversedMatchups} from './matchup.js';
import {pokemonForTypes} from './pokemon.js';

const setSize = 8;
const chaptersByEra = new Map();
const applicationsByEra = new Map();

// Dragon first appears in the Ice lesson. Ground returns for a second look in chapter three.
const introductions = [
  ['basics', ['Fire','Water','Grass']],
  ['elements', ['Electric','Ice','Ground','Dragon']],
  ['physical', ['Rock','Flying','Fighting','Bug']],
  ['strange', ['Psychic','Poison','Ghost','Normal']],
  ['later', ['Dark','Steel','Fairy']]
];

function question(attack, defenders, era) {
  return {a:attack, ds:defenders, key:matchupKey(attack, defenders), value:dualEffectiveness(attack, defenders, era)};
}

// Set zero is the original quiz. Handwritten checkpoints refer to its exact question positions.
export function lessonQuestions(lesson, era) {
  const valid = typesFor(era);
  const questions = lesson.pairs.filter(pair => pair.every(type => valid.includes(type)))
    .map(([attack, ...defenders]) => question(attack, defenders, era));
  return spaceReversedMatchups(questions);
}

function shortSets(questions) {
  const sets = [];
  let start = 0;
  for (let remaining = Math.ceil(questions.length / setSize); remaining > 0; remaining--) {
    const length = Math.ceil((questions.length - start) / remaining);
    sets.push(questions.slice(start, start + length));
    start += length;
  }
  return sets;
}

// Space each group's questions at even intervals across the result.
function interleave(groups) {
  const ranked = [];
  for (const group of groups) {
    group.forEach((q, i) => ranked.push({q, position:(i + 0.5) / group.length}));
  }
  return ranked.sort((a, b) => a.position - b.position).map(item => item.q);
}

function mixOutcomes(questions) {
  const groups = new Map();
  for (const q of questions) {
    if (!groups.has(q.value)) groups.set(q.value, []);
    groups.get(q.value).push(q);
  }
  // Neutral answers are common. Interleave them with the combined pool of
  // weaknesses, resistances, and immunities so they cannot fill a whole set.
  const neutral = groups.get(1) ?? [];
  groups.delete(1);
  return interleave([neutral, interleave(groups.values())]);
}

function buildChapters(era) {
  const types = typesFor(era);
  const chapters = new Map();
  const taught = new Set();
  for (const lesson of LESSONS) {
    const opening = lessonQuestions(lesson, era);
    chapters.set(lesson.id, opening.length ? [opening] : []);
    opening.forEach(q => taught.add(q.key));
  }
  const seen = new Set();
  for (const [id, newTypes] of introductions) {
    newTypes.filter(type => types.includes(type)).forEach(type => seen.add(type));
    // Finish the original starter triangle at the start of chapter two. Later
    // chapters lead with the matchups called out in their reading notes.
    if (id === 'basics') continue;
    const priority = id === 'elements' ? [['Grass','Grass']] : LESSON_RECALL_PAIRS[id] ?? [];
    const leading = priority.filter(([attack, defender]) =>
      seen.has(attack) && seen.has(defender) && !taught.has(matchupKey(attack, [defender])))
      .map(([attack, defender]) => question(attack, [defender], era));
    leading.forEach(q => taught.add(q.key));
    const extra = [];
    const learned = [...seen];
    // Reading diagonally through the chart varies both the attacker and defender.
    for (let diagonal = 0; diagonal < learned.length; diagonal++) {
      learned.forEach((attack, index) => {
        const defender = learned[(diagonal + learned.length - index) % learned.length];
        const key = matchupKey(attack, [defender]);
        if (!taught.has(key)) {
          extra.push(question(attack, [defender], era));
          taught.add(key);
        }
      });
    }
    chapters.get(id).push(...shortSets(spaceReversedMatchups([...leading, ...mixOutcomes(extra)])));
  }
  return chapters;
}

// Set order is part of the save format. Keep it deterministic and pin it in the curriculum tests.
export function chapterSets(lessonId, era) {
  if (!chaptersByEra.has(era)) chaptersByEra.set(era, buildChapters(era));
  return chaptersByEra.get(era).get(lessonId) ?? [];
}

export function dualApplicationSets(era) {
  if (!applicationsByEra.has(era)) {
    const types = typesFor(era);
    const defenders = types.flatMap((first, index) => types.slice(index + 1)
      .filter(second => pokemonForTypes([first, second], era)).map(second => [first, second]));
    // Step across both lists so successive questions use different attacks and targets.
    const questions = [];
    for (let row = 0; row < defenders.length; row++) {
      types.forEach((attack, index) => {
        const pair = defenders[(row + index) % defenders.length];
        questions.push(question(attack, pair, era));
      });
    }
    applicationsByEra.set(era, shortSets(mixOutcomes(questions)));
  }
  return applicationsByEra.get(era);
}
