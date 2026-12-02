import assert from 'node:assert/strict';
import test from 'node:test';
import {compareEras} from '../src/era-comparison.js';

// These compare only types present in both charts. The attack comes first.
const originalChanges = [
  ['Ice>Fire', 1, .5],
  ['Poison>Bug', 2, 1],
  ['Bug>Poison', 2, .5],
  ['Ghost>Psychic', 0, 2]
];
const steelChanges = [
  ['Ghost>Steel', .5, 1],
  ['Dark>Steel', .5, 1]
];
for (const [fromEra, toEra, expected, newTypes] of [
  ['1', '2', originalChanges, ['Dark', 'Steel']],
  ['2', '6', steelChanges, ['Fairy']],
  ['1', '6', originalChanges, ['Dark', 'Steel', 'Fairy']]
]) {
  test(`Comparing eras ${fromEra} and ${toEra} isolates all shared-type exceptions in both directions`, () => {
    for (const swap of [false, true]) {
      const result = swap ? compareEras(toEra, fromEra) : compareEras(fromEra, toEra);
      assert.deepEqual(result.addedTypes, swap ? [] : newTypes);
      assert.deepEqual(result.removedTypes, swap ? newTypes : []);
      assert.deepEqual(result.changes, expected.map(([key, oldValue, newValue]) => {
        const [a, defender] = key.split('>');
        return {a, ds:[defender], key, before:swap ? newValue : oldValue, value:swap ? oldValue : newValue};
      }));
    }
  });
}

test('Comparing a chart to itself produces no exceptions; unknown eras are rejected', () => {
  for (const era of ['1','2','6']) {
    assert.deepEqual(compareEras(era, era), {changes:[], addedTypes:[], removedTypes:[]});
  }
  for (const era of [undefined, '3', 'constructor', 1]) {
    assert.throws(() => compareEras(era, '6'), /Unknown chart era/);
    assert.throws(() => compareEras('6', era), /Unknown chart era/);
  }
});
