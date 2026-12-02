import test from 'node:test';
import assert from 'node:assert/strict';
import {ERAS, LESSONS, effectiveness, multiplier} from '../src/data.js';
import {lessonQuestions} from '../src/progress.js';
import {lessonTypeChart} from '../src/type-chart.js';

const labels = {badge: type => type, typeIcon: () => ''};
const chartFor = (id, era) => lessonTypeChart(lessonQuestions(LESSONS.find(l => l.id === id), era), era, labels);

test('Each single-type lesson chart covers precisely its attack and defense axes in the current era', () => {
  for (const era of Object.keys(ERAS)) {
    for (const lesson of LESSONS.filter(l => l.id !== 'dual')) {
      const questions = lessonQuestions(lesson, era);
      const chart = lessonTypeChart(questions, era, labels);
      if (!questions.length) {
        assert.equal(chart, '');
        continue;
      }
      const attackers = new Set(questions.map(q => q.a));
      const defenders = new Set(questions.map(q => q.ds[0]));
      const cells = [...chart.matchAll(/data-pair="([^"]+)"[^>]*>([^<]+)<\/button>/g)];
      const expected = new Map();
      for (const a of attackers) for (const d of defenders) expected.set(a + '>' + d, multiplier(effectiveness(a, d, era)));
      assert.equal(cells.length, expected.size);
      assert.deepEqual(new Map(cells.map(([,pair,damage]) => [pair, damage])), expected);
      assert.ok(chart.includes(ERAS[era].name));
      assert.equal((chart.match(/scope="row"/g) ?? []).length, attackers.size);
      assert.equal((chart.match(/scope="col"/g) ?? []).length, defenders.size + 1);
    }
  }
});

test('Lesson charts reflect historical chart changes and include combinations between quiz examples', () => {
  assert.match(chartFor('basics', '1'), /Grass attacks Grass: ½×/);
  assert.match(chartFor('elements', '1'), /Ice attacks Fire: 1×/);
  assert.match(chartFor('elements', '2'), /Ice attacks Fire: ½×/);
  assert.match(chartFor('strange', '1'), /Ghost attacks Psychic: 0×/);
  assert.match(chartFor('strange', '6'), /Ghost attacks Psychic: 2×/);
  assert.equal(chartFor('later', '1'), '');
  assert.doesNotMatch(chartFor('later', '2'), /Fairy/);
  assert.match(chartFor('later', '2'), /Ghost attacks Steel: ½×/);
  assert.match(chartFor('later', '6'), /Ghost attacks Steel: 1×/);
  assert.match(chartFor('later', '6'), /Dragon attacks Fairy: 0×/);
});

test('Dual-type charts show each taught defender pair and multiply the two parts in reading order', () => {
  for (const era of Object.keys(ERAS)) {
    const questions = lessonQuestions(LESSONS.find(l => l.id === 'dual'), era);
    const chart = chartFor('dual', era);
    const rows = [...chart.matchAll(/<tr>\s*<th scope="row">[\s\S]*?<\/tr>/g)];
    assert.equal(rows.length, questions.length);
    for (const [index, {a, ds, key, value}] of questions.entries()) {
      const row = rows[index][0];
      const factors = ds.map(d => multiplier(effectiveness(a, d, era)).slice(0, -1));
      assert.ok(row.includes(factors.join(' × ') + ' ='));
      assert.ok(row.includes(`data-pair="${key}"`));
      assert.ok(row.includes(`${a} attacks ${ds.join(' / ')}: ${multiplier(value)}`));
    }
  }
});
