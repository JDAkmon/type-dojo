import test from 'node:test';
import assert from 'node:assert/strict';
import {effectiveness, pairsFor} from '../src/data.js';
import {freshState, recordAnswer} from '../src/progress.js';
import {nextQuickQuestion} from '../src/quick-practice.js';

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

for (const era of ['1', '2', '6']) {
  test(`Quick Practice can keep going through every chart cell in era ${era}`, () => {
    const bucket = freshState().eras[era], random = seededRandom(78);
    const questions = [], answers = [], seen = new Set(), outcomes = new Set();
    const total = pairsFor(era).length;
    for (let i = 0; i < total * 2; i++) {
      const q = nextQuickQuestion(era, bucket, questions, answers, random, 1000 + i);
      assert.equal(q.value, effectiveness(q.a, q.ds[0], era));
      assert.equal(q.ds.length, 1);
      assert.ok(!questions.some(previous => previous.key === q.key), 'clean answers get breathing room');
      const previous = questions.at(-1);
      if (previous) assert.ok(q.a !== previous.ds[0] || q.ds[0] !== previous.a, 'no adjacent reversed pairs');
      seen.add(q.key);
      if (i < 30) outcomes.add(q.value);
      recordAnswer(bucket, q.key, true, false, 1000 + i);
      questions.push(q);
      answers.push({correct:true, assisted:false});
      if (questions.length > 12) { questions.shift(); answers.shift(); }
    }
    assert.equal(seen.size, total);
    assert.deepEqual(outcomes, new Set([0, .5, 1, 2]));
  });
}

test('Quick Practice revisits a missed or hinted answer after intervening matchups', () => {
  for (const result of [{correct:false, assisted:false}, {correct:true, assisted:true}]) {
    const bucket = freshState().eras['6'], random = seededRandom(2026);
    const questions = [], answers = [];
    for (let i = 0; i < 16; i++) {
      const q = nextQuickQuestion('6', bucket, questions, answers, random, i);
      const answer = i === 0 ? result : {correct:true, assisted:false};
      questions.push(q);
      answers.push(answer);
      recordAnswer(bucket, q.key, answer.correct, answer.assisted, i);
    }
    const visits = questions.flatMap((q, i) => q.key === questions[0].key ? [i] : []);
    assert.equal(visits.length, 2);
    assert.ok(visits[1] === 4 || visits[1] === 5);
  }
});

test('Quick Practice can use saved weaknesses or introduce a fresh matchup on a new visit', () => {
  const bucket = freshState().eras['6'];
  recordAnswer(bucket, 'Poison>Fairy', false, false, 1000);
  assert.equal(nextQuickQuestion('6', bucket, [], [], () => 0, 2000).key, 'Poison>Fairy');
  assert.notEqual(nextQuickQuestion('6', bucket, [], [], () => .9, 2000).key, 'Poison>Fairy');
});

test('Quick Practice keeps introducing eligible questions through a long string of misses', () => {
  const bucket = freshState().eras['1'], random = seededRandom(87);
  const questions = [], answers = [];
  for (let i = 0; i < 240; i++) {
    const q = nextQuickQuestion('1', bucket, questions, answers, random, i);
    const last = questions.at(-1);
    if (last) assert.ok(q.a !== last.ds[0] || q.ds[0] !== last.a);
    assert.ok(!questions.slice(-3).some(previous => previous.key === q.key));
    questions.push(q);
    answers.push({correct:false, assisted:false});
    recordAnswer(bucket, q.key, false, false, i);
  }
  assert.ok(new Set(questions.map(q => q.key)).size > 45);
});
