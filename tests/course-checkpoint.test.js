import test from 'node:test';
import assert from 'node:assert/strict';
import {LESSONS} from '../src/data.js';
import {captureCheckpoint, prepareCheckpoint} from '../src/course-checkpoint.js';
import {courseStatus, freshState, lessonQuestions, recordAnswer} from '../src/progress.js';
import {finalizeSession, makeSession, restoreSession} from '../src/session.js';

function lessonRound(era, id) {
  const lesson = LESSONS.find(item => item.id === id);
  return makeSession('lesson', era, lessonQuestions(lesson, era), id);
}

function firstAnswer(question, correct = true, assisted = false) {
  const value = correct ? question.value : question.value === 0 ? 1 : 0;
  return {value, correct, assisted};
}

test('Every available quiz position resumes its real first answers and next matchup; hints and XP stay accurate', () => {
  for (const era of ['1','2','6']) {
    const source = freshState();
    source.era = era;
    for (const lesson of courseStatus(source.eras[era], era).available) {
      const round = lessonRound(era, lesson.id);
      for (let i = 0; i < round.questions.length; i++) {
        round.index = i;
        round.hint = i % 2 === 0;
        round.reviewIndex = i > 0 ? i - 1 : null;
        const {checkpoint, restartedLegacy} = captureCheckpoint(source, lesson.id, round);
        const result = prepareCheckpoint(freshState(), checkpoint);
        assert.equal(restartedLegacy, false);
        assert.equal(result.lessonId, lesson.id);
        assert.equal(result.session.index, i);
        assert.equal(result.session.questions[i].key, round.questions[i].key);
        assert.deepEqual(result.session.answers, round.answers);
        assert.equal(result.session.hint, round.hint);
        assert.equal(result.session.reviewIndex, null);
        assert.equal(result.state.eras[era].xp, 0);
        assert.deepEqual(result.state.eras[era].records, {});
        assert.deepEqual(restoreSession(result.session), result.session);
        round.answers.push(firstAnswer(round.questions[i], i % 3 !== 0, round.hint));
      }
    }
  }
});

test('Checkpoint on feedback or during an unscored retry advances only the original scored answer', () => {
  const state = freshState();
  const round = lessonRound('6', 'dual');
  round.answers.push(firstAnswer(round.questions[0], false, true));
  round.answered = true;
  round.hint = true;
  for (const retry of [null, {choice:null}, {choice:round.questions[0].value}]) {
    round.retry = retry;
    const {checkpoint} = captureCheckpoint(state, round.lesson, round);
    const {session} = prepareCheckpoint(state, checkpoint);
    assert.deepEqual(session.answers, round.answers);
    assert.equal(session.index, 1);
    assert.equal(session.hint, false);
    assert.equal(session.retry, null);
    assert.equal(session.answered, false);
  }
});

test('Finishing a transferred lesson uses the whole first-attempt score and awards XP only for new answers', () => {
  for (const importedUnaided of [2,3]) {
    const source = freshState();
    const round = lessonRound('6','basics');
    round.index = 5;
    round.answers = round.questions.slice(0,5).map((q,i) => firstAnswer(q, i !== 4, i >= importedUnaided));
    const {checkpoint} = captureCheckpoint(source, round.lesson, round);
    const {state,session} = prepareCheckpoint(freshState(), checkpoint);
    const bucket = state.eras['6'];
    for (const q of session.questions.slice(session.index)) {
      session.answers.push(firstAnswer(q));
      recordAnswer(bucket, q.key, true, false, 1000);
    }
    assert.equal(finalizeSession(session, bucket), true);
    assert.equal(bucket.lessons.includes('basics'), importedUnaided === 3);
    assert.equal(bucket.xp, 30);
    assert.equal(Object.keys(bucket.records).length, 3);
    assert.equal(finalizeSession(session, bucket), false);
  }
});

test('Restoring merged chapter credit leaves local history and other eras alone, including repeat imports', () => {
  const device = freshState();
  device.eras['1'].lessons.push('physical');
  device.eras['2'].lessons.push('elements');
  const local = device.eras['2'];
  recordAnswer(local, 'Water>Fire', true, false, 1000);
  local.battles = {attempts:2, correct:1};
  local.daily = {'2026-03-17':3};
  local.challenge = {attempts:1,bestCorrect:10,lastCorrect:10,lastAt:1000,passedAt:null};
  const before = structuredClone(device);
  const source = freshState();
  source.era = '2';
  source.eras['2'].lessons.push('basics','strange');
  const {checkpoint} = captureCheckpoint(source, null, null);
  const result = prepareCheckpoint(device, checkpoint);
  assert.deepEqual(device, before);
  assert.equal(result.state.era, '2');
  assert.equal(result.lessonId, 'elements', 'The local opening quiz counts as the first set in this chapter');
  assert.equal(result.session, null);
  assert.deepEqual(result.state.eras['2'], {
    ...before.eras['2'], lessons:['elements','basics','strange'], buddyStage:1
  });
  assert.deepEqual(result.state.eras['1'], before.eras['1']);
  assert.deepEqual(result.state.eras['6'], before.eras['6']);
  assert.deepEqual(prepareCheckpoint(result.state, checkpoint), result);
});

test('Legacy Gen I extra completions are excluded from codes and local credit survives restore', () => {
  const state = freshState();
  state.era = '1';
  state.eras['1'].lessons = LESSONS.map(lesson => lesson.id);
  const landing = captureCheckpoint(state, 'graduation', null).checkpoint;
  assert.equal(landing.completed.includes('later'), false);
  assert.equal(landing.completed.length, 5);
  assert.equal(landing.lesson, null);
  assert.equal(prepareCheckpoint(freshState(), landing).lessonId, 'elements');
  assert.deepEqual(prepareCheckpoint(state, landing).state.eras['1'].lessons, state.eras['1'].lessons);
});

test('Reading a completed chapter, opening the course from practice, and starting a quiz have distinct bookmarks', () => {
  const state = freshState();
  state.eras['6'].lessons.push('physical');
  const reading = captureCheckpoint(state, 'physical', null).checkpoint;
  assert.equal(reading.lesson, 'physical');
  assert.equal(reading.answers, null);
  assert.equal(prepareCheckpoint(state, reading).lessonId, 'physical');
  assert.equal(prepareCheckpoint(state, reading).session, null);
  const firstQuestion = captureCheckpoint(state, 'physical', lessonRound('6','physical')).checkpoint;
  assert.deepEqual(firstQuestion.answers, []);
  assert.equal(prepareCheckpoint(state, firstQuestion).session.index, 0);
  for (const session of [null, makeSession('daily','6',[]), lessonRound('2','dual')]) {
    const landing = captureCheckpoint(state, null, session).checkpoint;
    assert.equal(landing.lesson, null);
    assert.deepEqual(landing.completed, ['physical']);
    assert.equal(prepareCheckpoint(state, landing).lessonId, 'basics');
  }
});

test('Passing or failing the final question, including a failed retake, gives a truthful next step', () => {
  for (const unaided of [4,5]) {
    for (const alreadyCompleted of [false,true]) {
      const state = freshState();
      state.era = '2';
      const round = lessonRound('2','later');
      assert.equal(round.questions.length, 6);
      if (alreadyCompleted) state.eras['2'].lessons.push('later');
      round.answers = round.questions.map((q,i) => firstAnswer(q, true, i >= unaided));
      round.index = 5;
      round.answered = true;
      finalizeSession(round, state.eras['2']);
      for (const onResults of [false,true]) {
        if (onResults) {
          round.index++;
          round.answered = false;
        }
        const {checkpoint} = captureCheckpoint(state, round.lesson, round);
        assert.equal(checkpoint.lesson, 'later');
        assert.equal(checkpoint.completed.includes('later'), alreadyCompleted || unaided === 5);
        assert.equal(checkpoint.answers, null);
        assert.equal(prepareCheckpoint(freshState(), checkpoint).lessonId, 'later');
      }
    }
  }
});

test('A legacy question reorder after the bookmark is safe; a changed answered or next matchup returns to notes', () => {
  const state = freshState();
  for (const swap of [0,1,2,3]) {
    const round = lessonRound('6','physical');
    [round.questions[swap],round.questions[swap+1]] = [round.questions[swap+1],round.questions[swap]];
    round.answers = round.questions.slice(0,2).map(q => firstAnswer(q));
    round.index = 2;
    round.hint = true;
    const legacy = restoreSession(round);
    const {checkpoint, restartedLegacy} = captureCheckpoint(state, 'physical', legacy);
    assert.equal(restartedLegacy, swap < 3);
    assert.equal(checkpoint.lesson, 'physical');
    assert.equal(checkpoint.hint, swap === 3);
    if (swap < 3) assert.equal(checkpoint.answers, null);
    else assert.deepEqual(prepareCheckpoint(state, checkpoint).session.answers, legacy.answers);
  }
});
