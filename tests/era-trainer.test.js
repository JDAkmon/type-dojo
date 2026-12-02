import assert from 'node:assert/strict';
import test from 'node:test';
import {compareEras} from '../src/era-comparison.js';
import {createEraTrainer, restoreEraTrainer, updateEraTrainer} from '../src/era-trainer-view.js';
import {freshState} from '../src/progress.js';

const reload = state => restoreEraTrainer(JSON.parse(JSON.stringify(state)));

test('A round asks about every changed matchup in both selected eras, with another matchup in between', () => {
  for (const from of ['1','2','6']) {
    for (const to of ['1','2','6'].filter(era => era !== from)) {
      const state = updateEraTrainer({from, to, round:null}, 'start');
      const {order, index, answers} = state.round;
      const keys = compareEras(from, to).changes.map(change => change.key);
      const expected = keys.flatMap(key => [`${from}/${key}`, `${to}/${key}`]);
      assert.deepEqual([...order].sort(), expected.sort());
      const orderedKeys = order.map(id => id.split('/')[1]);
      assert.ok(orderedKeys.every((key, i) => i === 0 || key !== orderedKeys[i - 1]));
      assert.equal(index, 0);
      assert.deepEqual(answers, []);
      assert.deepEqual(reload(state), state);
    }
  }
});

test('Changing a comparison keeps its eras distinct, and unknown eras or actions leave it alone', () => {
  const initial = createEraTrainer();
  assert.deepEqual(initial, {from:'2', to:'6', round:null});
  assert.equal(createEraTrainer('1').from, '1');
  const swapped = {from:'6', to:'2', round:null};
  assert.deepEqual(updateEraTrainer(initial, 'swap'), swapped);
  assert.deepEqual(updateEraTrainer(initial, 'to', '2'), swapped);
  assert.deepEqual(updateEraTrainer(initial, 'from', '6'), swapped);
  for (const [action, value] of [['to','3'], ['from',1], ['from','2'], ['to','constructor'], ['answer',1], ['next'], ['other']]) {
    assert.equal(updateEraTrainer(initial, action, value), initial);
  }
  for (const saved of [null, {}, {from:'2',to:'2'}, {from:'5',to:'6'}, {from:'1',to:6}]) {
    assert.deepEqual(restoreEraTrainer(saved, '1'), createEraTrainer('1'));
  }
});

test('A damaged or stale deck falls back to the selected comparison', () => {
  const state = updateEraTrainer(createEraTrainer(), 'start');
  const {order} = state.round;
  const stale = updateEraTrainer(createEraTrainer('1'), 'start').round.order;
  const corrupt = [
    {order:null}, {order:order.slice(1)}, {order:[...order, order[0]]},
    {order:[order[1], ...order.slice(1)]}, {order:['6/Fire>Fire', ...order.slice(1)]}, {order:stale},
    {index:-1}, {index:0.5}, {index:'0'}, {index:order.length + 1},
    {answers:null}, {index:2, answers:[1]}, {index:0, answers:[0, 1]},
    {index:order.length, answers:order.slice(1).map(() => 2)},
    {answers:[4]}, {answers:['0.5']}, {answers:[null]}
  ];
  for (const fields of corrupt) {
    const saved = {...state, round:{...state.round, ...fields}};
    assert.deepEqual(reload(saved), {from:state.from, to:state.to, round:null}, JSON.stringify(fields));
  }
});

test('Answer, feedback, next and results each survive reload without replaying a click', () => {
  let state = updateEraTrainer(createEraTrainer(), 'start');
  const order = [...state.round.order];
  const picks = [0, 0.5, 1, 2];
  assert.equal(order.length, picks.length);
  for (const [i, pick] of picks.entries()) {
    assert.equal(updateEraTrainer(state, 'next'), state);
    for (const bad of [undefined, null, 4, '00', '0.25', '', false, [1], {}]) {
      assert.equal(updateEraTrainer(state, 'answer', bad), state);
    }
    const previous = state;
    state = updateEraTrainer(state, 'answer', i % 2 ? pick : String(pick));
    assert.deepEqual(previous.round.answers, picks.slice(0, i));
    assert.deepEqual(state.round, {order, index:i, answers:picks.slice(0, i + 1)});
    assert.deepEqual(reload(state), state);
    state = reload(state);
    for (const [action, value] of [['start'], ['answer',2], ['from','1'], ['to','1'], ['swap']]) {
      assert.equal(updateEraTrainer(state, action, value), state);
    }
    state = updateEraTrainer(state, 'next');
    assert.deepEqual(state.round, {order, index:i + 1, answers:picks.slice(0, i + 1)});
    assert.deepEqual(reload(state), state);
    state = reload(state);
  }
  assert.equal(updateEraTrainer(state, 'next'), state);
  assert.equal(updateEraTrainer(state, 'answer', 0), state);
  assert.deepEqual(updateEraTrainer(state, 'compare'), createEraTrainer());
  const restarted = updateEraTrainer(state, 'start');
  assert.equal(restarted.round.index, 0);
  assert.deepEqual(restarted.round.answers, []);
});

test('Restoring a trainer copies its saved arrays and leaves existing course progress untouched', () => {
  const progress = freshState();
  progress.eras['6'].lessons.push('basics');
  progress.eras['6'].xp = 70;
  const snapshot = structuredClone(progress);
  const initial = restoreEraTrainer(progress);
  assert.deepEqual(initial, createEraTrainer());
  const saved = updateEraTrainer(updateEraTrainer(initial, 'start'), 'answer', '0');
  const restored = restoreEraTrainer(saved);
  assert.deepEqual(restored, saved);
  assert.notEqual(restored.round.order, saved.round.order);
  assert.notEqual(restored.round.answers, saved.round.answers);
  assert.deepEqual(updateEraTrainer(restored, 'compare'), initial);
  assert.deepEqual(progress, snapshot);
});
