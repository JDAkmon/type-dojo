import assert from 'node:assert/strict';
import test from 'node:test';
import {LESSONS} from '../src/data.js';
import {chapterSets, dualApplicationSets} from '../src/curriculum.js';
import {encodeCheckpoint, decodeCheckpoint} from '../src/checkpoint.js';
import {captureCheckpoint, prepareCheckpoint} from '../src/course-checkpoint.js';
import {freshState, passedLessonSets, resetProgress, validateState} from '../src/progress.js';
import {makeSession, finalizeSession, restoreSession} from '../src/session.js';
import {captureTrainingSnapshot, restoreTrainingSnapshot} from '../src/training-snapshot.js';

function withRound(era, lesson, index, applications = false) {
  const state = freshState();
  state.era = era;
  const bucket = state.eras[era];
  const sets = applications ? dualApplicationSets(era) : chapterSets(lesson, era);
  if (index || applications) bucket.lessons = [lesson];
  if (applications && index) bucket.dualSets = index;
  if (!applications && index > 1) bucket.lessonSets = {[lesson]:index};
  const round = makeSession('lesson', era, sets[index], lesson);
  if (applications) round.dualSet = index;
  else if (index) round.lessonSet = index;
  return {round, state};
}

test('Every scored set and every handwritten answer prefix round-trip under every chart', () => {
  for (const era of ['1','2','6']) {
    const tracks = [...LESSONS.map(l => [l.id, chapterSets(l.id, era), false]),
      ['dual', dualApplicationSets(era), true]];
    for (const [lesson, sets, applications] of tracks) {
      for (const [index, set] of sets.entries()) {
        const {state, round} = withRound(era, lesson, index, applications);
        for (const [i, q] of set.entries()) {
          round.index = i;
          round.hint = i % 2 === 0;
          const {checkpoint} = captureCheckpoint(state, lesson, round);
          const code = encodeCheckpoint(checkpoint);
          assert.equal(code.startsWith('G2-'), Boolean(index || applications));
          const decoded = decodeCheckpoint(code.toLowerCase().replaceAll('-',''));
          assert.deepEqual(decoded, checkpoint);
          const restored = prepareCheckpoint(freshState(), decoded);
          assert.deepEqual(restoreSession(restored.session), round);
          assert.deepEqual(restored.state.eras[era].records, {});
          assert.equal(restored.state.eras[era].xp, 0);
          const choices = q.ds.length === 2 ? [0,.25,.5,1,2,4] : [0,.5,1,2];
          const value = choices[(i+index) % choices.length];
          round.answers.push({value, assisted:round.hint, correct:value===q.value});
        }
      }
    }
  }
});

test('Required and applied sets carry score, feedback, retry and original questions in full codes', () => {
  for (const era of ['1','2','6']) for (const applications of [false, true]) {
    const lesson = applications ? 'dual' : 'strange';
    const sets = applications ? dualApplicationSets(era) : chapterSets(lesson, era);
    for (const index of [1, sets.length-1]) {
      const {state, round} = withRound(era, lesson, index, applications);
      round.index = 1;
      round.answers = round.questions.slice(0,2).map(q => ({value:q.value === 0 ? 1 : 0, correct:false, assisted:true}));
      round.hint = round.answered = true;
      round.retry = {choice:null, explanationOpen:true};
      const full = captureTrainingSnapshot({state, session:round, lessonId:lesson, view:'chart'});
      const result = restoreTrainingSnapshot(JSON.parse(JSON.stringify(full)));
      assert.deepEqual(result.session, round);
      assert.deepEqual(result.state, validateState(state));
      const bad = structuredClone(round);
      if (applications) bad.dualSet++;
      else bad.lessonSet++;
      assert.throws(() => restoreSession(bad), /Invalid lesson/);
    }
  }
});

test('G2 completion merges by chapter and keeps local applications, XP and attempts', () => {
  const {state, round} = withRound('6','later',3);
  state.eras['6'].dualSets = 324;
  round.answers = round.questions.map(q => ({value:q.value,correct:true,assisted:false}));
  finalizeSession(round, state.eras['6']);
  assert.equal(passedLessonSets(state.eras['6'],'later','6'), 4);
  const quick = decodeCheckpoint(encodeCheckpoint(captureCheckpoint(state,'later',round).checkpoint));
  const target = freshState();
  target.eras['6'].lessons = ['physical','later'];
  target.eras['6'].lessonSets = {physical:3, later:5};
  target.eras['6'].dualSets = 10;
  target.eras['6'].xp = 40;
  const received = prepareCheckpoint(target,quick);
  assert.deepEqual(received.state.eras['6'].lessonSets, {physical:3, later:5});
  assert.equal(received.state.eras['6'].dualSets, 324);
  assert.equal(received.state.eras['6'].xp, 40);
  assert.deepEqual(prepareCheckpoint(received.state,quick), received);
  assert.deepEqual(validateState(received.state), received.state);
});

test('Mistyped codes, unsupported sets, tier skips and impossible advancements are rejected', () => {
  const {state, round} = withRound('6','later',1);
  const {checkpoint} = captureCheckpoint(state, 'later', round);
  const code = encodeCheckpoint(checkpoint);
  for (const [i,symbol] of [...code].entries()) {
    if (symbol === '-' || i < 3) continue;
    assert.throws(() => decodeCheckpoint(code.slice(0,i) + (symbol === 'Z' ? 'Y' : 'Z') + code.slice(i+1)));
  }
  for (const overrides of [{lessonSet:4}, {dualSet:1}, {lessonSets:{later:19}}, {dualSets:325},
    {answers:Array(8).fill({value:2,assisted:false})}, {answers:[{value:4,assisted:true}]},
    {lesson:'dual',dualSet:2,lessonSet:undefined,dualSets:1}]) {
    assert.throws(() => encodeCheckpoint({...checkpoint,...overrides}));
  }
});

test('A reset on another device tab preserves valid quick notes and a full checkpoint for the active set', () => {
  for (const applications of [false, true]) {
    const lesson = applications ? 'dual' : 'later';
    const {state, round} = withRound('6', lesson, 2, applications);
    resetProgress(state,'6','lessons');
    const {checkpoint, restartedLegacy} = captureCheckpoint(state,lesson,round);
    assert.equal(restartedLegacy, true);
    assert.deepEqual(prepareCheckpoint(state,decodeCheckpoint(encodeCheckpoint(checkpoint))), {state,session:null,lessonId:lesson});
    const full = captureTrainingSnapshot({state,session:round,view:'practice',lessonId:lesson});
    assert.deepEqual(full.session, round);
    assert.deepEqual(full.state, validateState(state));
  }
});
