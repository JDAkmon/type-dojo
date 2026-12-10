import {pairsFor} from './data.js';
import {matchupKey} from './matchup.js';
import {due} from './progress.js';

const charts = new Map();
export const QUICK_HISTORY_SIZE = 12;
const interveningQuestions = 3;
const recallWindow = 8;
// Pure neutral cells outnumber every other result combined. Give weaknesses
// and resistances regular airtime while keeping immunities less common.
const outcomeWeights = [[2, 3], [.5, 3], [1, 3], [0, 1]];

function chooseMatchup(pool, previous, random) {
  const options = outcomeWeights.map(([value, weight]) => ({
    weight, matches:pool.filter(q => q.value === value)
  })).filter(option => option.matches.length);
  let draw = random() * options.reduce((sum, option) => sum + option.weight, 0);
  for (const {weight, matches} of options) {
    if (draw < weight) {
      const varied = matches.filter(q => q.a !== previous?.a && q.ds[0] !== previous?.ds[0]);
      const choices = varied.length ? varied : matches;
      return choices[Math.floor(random() * choices.length)];
    }
    draw -= weight;
  }
}

export function nextQuickQuestion(era, bucket, questions = [], answers = [], random = Math.random, now = Date.now()) {
  if (!charts.has(era)) charts.set(era, pairsFor(era));
  const start = Math.max(0, answers.length - QUICK_HISTORY_SIZE);
  const recent = questions.slice(start, answers.length);
  const keys = recent.map(q => q.key);
  const previous = recent.at(-1);
  const reverse = previous && matchupKey(previous.ds[0], [previous.a]);

  // Bring a missed or assisted answer back for unaided recall. Under heavy
  // misses, leave at least one fresh draw between these scheduled returns.
  if (previous && keys.indexOf(previous.key) === keys.length - 1) {
    for (let i = Math.max(0, recent.length - recallWindow); i < recent.length - interveningQuestions; i++) {
      const answer = answers[start + i];
      if ((!answer.correct || answer.assisted) && keys.lastIndexOf(keys[i]) === i && keys[i] !== reverse) {
        return recent[i];
      }
    }
  }

  const candidates = charts.get(era).filter(q => q.key !== reverse && !keys.includes(q.key));
  const unseen = candidates.filter(q => !bucket.records[q.key]);
  const review = candidates.filter(q => {
    const record = bucket.records[q.key];
    return record && (record.moveMisses || due(record, now));
  });
  let pool = unseen;
  if (review.length && (!unseen.length || random() < .35)) pool = review;
  if (!pool.length) pool = candidates;
  return chooseMatchup(pool, previous, random);
}
