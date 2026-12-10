import assert from 'node:assert/strict';
import test from 'node:test';
import {LESSONS, dualEffectiveness} from '../src/data.js';
import {chapterSets} from '../src/curriculum.js';
import {BATTLE_SETS} from '../src/battle-data.js';
import {buildMoveSession} from '../src/battles.js';
import {buildSession, buildStudySession, freshState, lessonQuestions, recordAnswer, validateState} from '../src/progress.js';
import {advanceQuickSession, finishQuickSession, makeDailySession, makeMissedRetake, makeQuickSession, makeSession, quickTotals, restoreSession} from '../src/session.js';
import {decodeTrainingCode, encodeTrainingCode} from '../src/training-code.js';
import {updateEraTrainer} from '../src/era-trainer-view.js';
import {captureTrainingSnapshot, restoreTrainingSnapshot} from '../src/training-snapshot.js';

const copy = value => JSON.parse(JSON.stringify(value));
const random = () => .36;
const modes = ['lesson','attack','defense','immunity','dual','review','challenge','focus','moves','daily'];
const oldDay = Date.UTC(2019, 5, 17);

function startRound(mode, state) {
  const {era} = state, bucket = state.eras[era];
  if (mode === 'daily') return makeDailySession(era, oldDay);
  if (mode === 'lesson') {
    const lesson = LESSONS.find(item => item.id === 'dual');
    return makeSession(mode, era, lessonQuestions(lesson, era), lesson.id);
  }
  let questions;
  if (mode === 'moves') questions = buildMoveSession(era, bucket, 8, random);
  else if (mode === 'focus') questions = buildStudySession(era, bucket, 6, random, oldDay+1);
  else if (mode === 'challenge') {
    questions = [...buildSession('attack',era,bucket,14,random), ...buildSession('dual',era,bucket,6,random)];
  } else questions = buildSession(mode, era, bucket, 8, random, oldDay+1);
  return makeSession(mode, era, questions);
}

function answerWrong(round) {
  const question = round.questions[round.index];
  if (round.mode === 'moves') {
    const moveIndex = question.moves.findIndex(move => move.value !== question.value);
    round.answers.push({moveIndex, value:question.moves[moveIndex].value, correct:false, assisted:false});
  } else {
    round.answers.push({value:question.value === 0 ? 1 : 0, correct:false, assisted:round.hint});
  }
  round.answered = true;
  round.finalized = round.answers.length === round.questions.length;
}

function advance(round) {
  round.index++;
  round.answered = false;
  round.hint = false;
  round.retry = null;
  delete round.revealed;
}

function assertTransfer(source) {
  const snapshot = captureTrainingSnapshot(source);
  const restored = restoreTrainingSnapshot(copy(snapshot));
  assert.deepEqual(restored, snapshot);
  assert.deepEqual(restored.state, validateState(source.state));
  assert.deepEqual(restored.session, source.session ? restoreSession(source.session) : null);
  assert.deepEqual(restored.eraTrainer, source.eraTrainer ?? null);
  return restored;
}

test('All ten fixed-length quiz modes in all three eras transfer at every cursor, feedback, retry, and results screen', () => {
  for (const era of ['1','2','6']) {
    const state = freshState();
    state.era = era;
    recordAnswer(state.eras[era], 'Water>Fire', false, false, oldDay, {selected:0});
    for (const mode of modes) {
      const session = startRound(mode, state);
      const source = {view:'practice', state, session, lessonId:session.lesson};
      assert.ok(session.questions.length, mode);
      while (session.index < session.questions.length) {
        if (!['daily','challenge','moves'].includes(mode)) {
          session.hint = true;
          session.revealed = true;
        }
        assertTransfer(source);
        answerWrong(session);
        assertTransfer(source);
        if (!['daily','challenge'].includes(mode)) {
          session.retry = {choice:null, explanationOpen:true};
          assertTransfer(source);
          session.retry = {choice:mode === 'moves' ? 0 : 1};
          assertTransfer(source);
        }
        advance(session);
      }
      assertTransfer(source);
      const retake = makeMissedRetake(session);
      assert.ok(retake);
      assert.equal(assertTransfer({...source, session:retake}).lessonId, session.lesson);
    }
  }
});

test('Full training codes resume Quick Practice during play, after a miss, and after finishing a long run', async () => {
  for (const era of ['1','2','6']) {
    const state = freshState();
    state.era = era;
    const bucket = state.eras[era];
    let session = makeQuickSession(era, bucket);
    const transfer = async () => {
      const snapshot = captureTrainingSnapshot({state, session, view:'practice'});
      const code = await encodeTrainingCode(snapshot);
      const restored = restoreTrainingSnapshot(await decodeTrainingCode(code));
      assert.deepEqual(restored.session, session);
      assert.deepEqual(restored.state.eras[era].records, bucket.records);
      session = restored.session;
    };
    await transfer();
    let correct = 0;
    for (let i = 0; i < 40; i++) {
      const q = session.questions[session.index];
      const missed = i % 4 === 0;
      session.hint = i % 6 === 0;
      if (session.hint) {
        session.revealed = true;
        await transfer();
      }
      const value = missed ? (q.value === 1 ? 0 : 1) : q.value;
      recordAnswer(bucket, q.key, !missed, session.hint, oldDay+i, {selected:value});
      session.answers.push({value, correct:!missed, assisted:session.hint});
      session.answered = true;
      correct += Number(!missed);
      if (missed) await transfer();
      advanceQuickSession(session, bucket);
      assert.deepEqual(quickTotals(session), {answered:i+1, correct});
    }
    await transfer();
    assert.ok(finishQuickSession(session));
    await transfer();
    assert.deepEqual(quickTotals(session), {answered:40, correct:30});
    assert.equal(makeMissedRetake(session),null);
  }
});

test('Invalid Quick Practice totals or a missing current question are rejected on restore', () => {
  const session = makeQuickSession('6', freshState().eras['6']);
  for (const quickPast of [null, {answered:-1, correct:0}, {answered:3, correct:4}, {answered:0.5, correct:0}]) {
    assert.throws(() => restoreSession({...session, quickPast}), /Invalid Quick Practice/);
  }
  assert.throws(() => restoreSession({...session, questions:[...session.questions,...session.questions]}), /Invalid Quick Practice/);
  assert.equal(finishQuickSession(session), false);
});

test('Full transfers carry exact tricky-data inputs across every era and leave the source detached', () => {
  const state = freshState();
  for (const era of ['1','2','6']) {
    const bucket = state.eras[era];
    bucket.lessons.push('basics');
    recordAnswer(bucket, 'Fire>Grass+Water', false, false, oldDay, {selected:2});
    recordAnswer(bucket, 'Water>Fire', true, true, oldDay+1);
  }
  const restored = assertTransfer({view:'progress', state});
  for (const era of ['1','2','6']) {
    assert.deepEqual(buildStudySession(era,restored.state.eras[era],6,random,oldDay+2),
      buildStudySession(era,state.eras[era],6,random,oldDay+2));
  }
  restored.state.eras['2'].records['Fire>Grass+Water'].wrongAnswers[2] = 0;
  assert.equal(state.eras['2'].records['Fire>Grass+Water'].wrongAnswers[2], 1);
});

test('Every comparison pair and active drill position can travel alongside a bookmarked lesson review', () => {
  const state = freshState(), session = startRound('lesson', state);
  answerWrong(session);
  advance(session);
  session.reviewIndex = 0;
  for (const from of ['1','2','6']) {
    for (const to of ['1','2','6'].filter(other => other !== from)) {
      let eraTrainer = {from, to, round:null};
      const transfer = () => assertTransfer({view:'generations', state, session, lessonId:'dual', eraTrainer});
      transfer();
      eraTrainer = updateEraTrainer(eraTrainer, 'start');
      for (const id of eraTrainer.round.order) {
        transfer();
        eraTrainer = updateEraTrainer(eraTrainer, 'answer', id.startsWith('1/') ? 0 : .5);
        transfer();
        eraTrainer = updateEraTrainer(eraTrainer, 'next');
      }
      assert.equal(transfer().session.reviewIndex, 0);
      assert.equal(assertTransfer({view:'chart',state,session,eraTrainer}).lessonId, 'dual');
    }
  }
});

test('The Lotad dual-type move battle, shuffled choices and missed-question retake retain their original identities', () => {
  const state = freshState(), set = BATTLE_SETS['6'].find(s => s.pokemonId === 7);
  const ds = ['Water','Grass'];
  const moves = [...set.moves].reverse().map(move => ({...move, value:dualEffectiveness(move.type, ds, '6')}));
  const value = Math.max(...moves.map(m => m.value));
  const a = moves.find(m => m.value === value).type;
  const session = makeSession('moves', '6', [{...set, targetId:270, a, ds, value, moves}]);
  answerWrong(session);
  advance(session);
  const retake = makeMissedRetake(session);
  answerWrong(retake);
  const saved = assertTransfer({state, view:'practice', session:retake, lessonId:'dual'});
  assert.equal(saved.lessonId, null);
  assert.equal(saved.session.questions[0].targetId,270);
  assert.deepEqual(saved.session.originalRound.questions[0].moves.map(m => m.moveId), moves.map(m => m.moveId));
});

test('Legacy progress normalizes through the normal save validator; all seven routes retain valid bookmarks', () => {
  const state = freshState();
  delete state.eras['6'].battles;
  delete state.eras['2'].daily;
  state.eras['1'].records['Fire>Water+Grass'] = {attempts:3,correct:3,streak:3,last:1000,due:2000};
  for (const view of ['home','learn','practice','library','chart','generations','progress']) {
    const reading = ['learn','chart','generations'].includes(view);
    const saved = assertTransfer({state,view,lessonId:'basics',eraTrainer:{from:'2',to:'6',round:null}});
    assert.equal(saved.lessonId, reading ? 'basics' : null);
    assert.equal(saved.state.eras['1'].records['Fire>Grass+Water'].retained, true);
  }
  state.eras['6'].lessons = LESSONS.map(l => l.id);
  assert.equal(assertTransfer({state,view:'chart',lessonId:'graduation'}).lessonId, 'elements', 'Old graduation continues in the expanded course');
  state.eras['6'].lessonSets = Object.fromEntries(LESSONS
    .map(l => [l.id,chapterSets(l.id,'6').length]).filter(([,count]) => count > 1));
  assert.equal(assertTransfer({state,view:'chart',lessonId:'graduation'}).lessonId, 'graduation');
});

test('Full snapshot rejects incompatible routes, corrupt decks, incomplete records, and invalid round data', () => {
  const state = freshState();
  const base = captureTrainingSnapshot({state, view:'home'});
  const quiz = startRound('lesson',state);
  const drill = updateEraTrainer({from:'2',to:'6',round:null}, 'start');
  const malformed = [
    null, {}, {...base,extra:0}, {...base,version:1}, {...base,view:'unknown'},
    {...base,state:{...state,era:'4'}}, {...base,lessonId:'basics'},
    {...base,view:'learn',lessonId:'graduation'}, {...base,view:'generations'},
    {...base,view:'chart',session:quiz,lessonId:null},
    {...base,view:'chart',session:startRound('attack',state)},
    {...base,view:'practice',session:{...quiz,era:'1'}, lessonId:'dual'},
    {...base,view:'practice',session:{...quiz,index:2},lessonId:'dual'},
    {...base,eraTrainer:null,view:'learn',lessonId:{id:'basics'}},
    ...[false, {}, {...drill,from:'bogus'}, {...drill,to:'2'}, {...drill,round:false},
      {...drill,round:{...drill.round,order:[]}}, {...drill,round:{...drill.round,answers:[8]}}]
      .map(eraTrainer => ({...base,eraTrainer}))
  ];
  for (const bad of malformed) assert.throws(() => restoreTrainingSnapshot(bad));
  const stateCopy = copy(state);
  stateCopy.eras['6'].records['Water>Fire'] = {attempts:1};
  assert.throws(() => restoreTrainingSnapshot({...base,state:stateCopy}));
});

test('An outdated full checkpoint filters unstudied tricky questions before showing the restored round', () => {
  const state = freshState();
  const questions = lessonQuestions(LESSONS[0], '6').slice(0, 3);
  const session = makeSession('focus','6',questions);
  const source = {version:2, state, session, view:'practice', lessonId:null, eraTrainer:null};
  const beginner = restoreTrainingSnapshot(source);
  assert.equal(beginner.view, 'learn');
  assert.equal(beginner.lessonId, 'basics');
  assert.equal(beginner.session, null);
  recordAnswer(state.eras['6'], questions[1].key, false, false, oldDay);
  const restored = restoreTrainingSnapshot(source);
  assert.deepEqual(restored.session.questions.map(q => q.key), [questions[1].key]);
  for (const ds of [[], ['Grass','Grass'], ['Water','Ice','Fire']]) {
    assert.throws(() => restoreTrainingSnapshot({...source, session:{...session, questions:[{a:'Fire',ds}]}}));
  }
});
