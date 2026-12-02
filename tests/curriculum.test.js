import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chapterSets, dualApplicationSets} from '../src/curriculum.js';
import {ERAS, LESSONS, dualEffectiveness, pairsFor, typesFor} from '../src/data.js';
import {matchupKey} from '../src/matchup.js';
import {pokemonForTypes} from '../src/pokemon.js';

const eras = Object.keys(ERAS);
const chapterIds = LESSONS.map(lesson => lesson.id);
const required = era => chapterIds.map(id => chapterSets(id, era));

test('The required Ground Zero sets teach every directed single-type matchup exactly once', () => {
  const counts = {'1':225, '2':289, '6':324};
  for (const era of eras) {
    const chapters = required(era);
    const singles = chapters.slice(0, 5).flat(2);
    const expected = pairsFor(era);
    assert.equal(singles.length, counts[era]);
    assert.deepEqual(new Set(singles.map(q => q.key)), new Set(expected.map(q => q.key)));
    assert.equal(chapters[4].length === 0, era === '1');
    assert.equal(chapters[5].length, 1);
    assert.equal(chapters[5][0].length, 8);
    assert.ok(chapters[5][0].every(q => q.ds.length === 2));
    for (const sets of chapters) {
      for (const set of sets) {
        assert.ok(set.length > 0 && set.length <= 8);
        assert.ok(new Set(set.map(q => q.value)).size >= 2, 'Each scored set mixes damage outcomes');
      }
      const questions = sets.flat();
      for (const [index, q] of questions.entries()) {
        assert.equal(q.key, matchupKey(q.a, q.ds));
        assert.equal(q.value, dualEffectiveness(q.a, q.ds, era));
        if (index && q.ds.length === 1) {
          const previous = questions[index - 1];
          assert.ok(previous.a !== q.ds[0] || previous.ds[0] !== q.a, q.key + ' follows its reverse');
        }
      }
    }
  }
});

test('Chapter two revisits the starter triangle, and Poison and Fairy get early scored questions', () => {
  for (const era of eras) {
    assert.equal(chapterSets('basics', era).length, 1);
    assert.equal(chapterSets('elements', era)[1][0].key, 'Grass>Grass');
    const poison = chapterSets('strange', era)[1][0];
    assert.deepEqual([poison.key, poison.value], ['Poison>Grass', 2]);
    const later = chapterSets('later', era);
    if (era === '6') {
      assert.deepEqual(later[1].slice(0,2).map(q => [q.key, q.value]), [['Poison>Fairy', 2], ['Dark>Fairy', .5]]);
    } else {
      assert.ok(required(era).flat(2).every(q => ![q.a, ...q.ds].includes('Fairy')));
    }
  }
});

test('Each optional dual-application set uses real defending types; together they cover every application', () => {
  const totals = {'1':1485, '2':2193, '6':2592};
  for (const era of eras) {
    const sets = dualApplicationSets(era);
    const keys = new Set();
    for (const set of sets) {
      assert.ok(set.length > 0 && set.length <= 8);
      for (const q of set) {
        assert.equal(q.ds.length, 2);
        assert.ok(pokemonForTypes(q.ds, era), q.key);
        assert.equal(q.value, dualEffectiveness(q.a, q.ds, era));
        assert.ok(!keys.has(q.key), q.key + ' repeated');
        keys.add(q.key);
      }
    }
    const types = typesFor(era);
    for (const [i, first] of types.entries()) for (const second of types.slice(i + 1)) {
      const defenders = [first, second];
      const real = Boolean(pokemonForTypes(defenders, era));
      for (const attack of types) assert.equal(keys.has(matchupKey(attack, defenders)), real);
    }
    assert.equal(keys.size, totals[era]);
  }
});

test('Required and optional set numbering and question order stay stable for saved progress', () => {
  // Each digest covers every set boundary and ordered matchup, including all original opening quizzes.
  const expected = {
    '1':['1244fb3afb5783e8','13829832b62b195d'],
    '2':['67becb608c02d7d5','ffff7d91ed82e25d'],
    '6':['8adef058eacdc0ee','95e0768c83b26b79']
  };
  const keys = sets => sets.map(set => set.map(q => q.key));
  const digest = layout => createHash('sha256').update(JSON.stringify(layout)).digest('hex').slice(0,16);
  for (const era of eras) {
    assert.deepEqual([digest(required(era).map(keys)), digest(keys(dualApplicationSets(era)))], expected[era]);
  }
});
