import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeCheckpoint, encodeCheckpoint} from '../src/checkpoint.js';
import {captureCheckpoint, prepareCheckpoint} from '../src/course-checkpoint.js';
import {LESSONS, typesFor} from '../src/data.js';
import {matchupKey} from '../src/matchup.js';
import {buildStudySession, courseStatus, freshState, lessonQuestions, stats, studyPlan, validateState} from '../src/progress.js';
import {makeSession} from '../src/session.js';
import {decodeTrainingCode, encodeTrainingCode} from '../src/training-code.js';
import {captureTrainingSnapshot, restoreTrainingSnapshot} from '../src/training-snapshot.js';

const now = Date.UTC(2026, 3, 24);
const counts = {'1':1800, '2':2601, '6':3078};

function populateChart(bucket, era) {
  const types = typesFor(era);
  const defenders = types.flatMap((first, index) => [
    [first], ...types.slice(index + 1).map(second => [first, second])
  ]);
  let index = 0;
  for (const attack of types) for (const pair of defenders) {
    // Include records earned only in move-choice battles, unresolved misses,
    // aided answers and retained mastery. Tied timestamps also test key order.
    const status = index++ % 4;
    const last = now - (index % 137) * 1000;
    const missed = status === 1;
    const moveOnly = status === 0;
    const correct = [0,1,2,4][status];
    bucket.records[matchupKey(attack, pair)] = {
      attempts:correct + Number(missed), correct, streak:status === 3 ? 4 : 0,
      retained:status === 3, assisted:Number(status === 2),
      last, due:last + (status === 3 ? 86400000 : 0),
      wrongAnswers:missed ? {'0':1} : {},
      lastMistake:moveOnly || missed ? {
        kind:moveOnly ? 'move' : 'multiplier',
        selected:moveOnly ? null : 0, betterType:moveOnly ? 'Fire' : null, at:last
      } : null,
      moveMisses:Number(moveOnly)
    };
    bucket.xp += correct * 10 + Number(missed) * 2;
    if (moveOnly) bucket.battles.attempts++;
  }
  bucket.lessons = courseStatus(bucket,era).available.map(lesson => lesson.id);
  assert.equal(Object.keys(bucket.records).length, counts[era]);
}

test('Full codes preserve every legal matchup, tie ordering and tricky selection alongside a late dual quiz', async t => {
  const state = freshState();
  for (const era of Object.keys(counts)) populateChart(state.eras[era], era);
  const lesson = LESSONS.find(entry => entry.id === 'dual');
  const questions = lessonQuestions(lesson, state.era);
  const session = makeSession('lesson', state.era, questions, lesson.id);
  session.index = questions.length - 1;
  session.answers = questions.slice(0,-1).map((q,i) => ({value:q.value,correct:true,assisted:i % 2 === 1}));
  session.hint = true;
  session.revealed = true;

  const source = captureTrainingSnapshot({state, session, lessonId:lesson.id, view:'practice'});
  const code = await encodeTrainingCode(source);
  const transferred = restoreTrainingSnapshot(await decodeTrainingCode(code));
  assert.deepEqual(transferred, source);
  const expectedState = validateState(state);
  assert.deepEqual(transferred.state, expectedState);
  for (const era of Object.keys(counts)) {
    const before = expectedState.eras[era], after = transferred.state.eras[era];
    assert.deepEqual(Object.keys(after.records), Object.keys(before.records));
    assert.deepEqual(stats(after,era,now), stats(before,era,now));
    assert.deepEqual(studyPlan(era,after,6,now), studyPlan(era,before,6,now));
    assert.deepEqual(buildStudySession(era,after,6,()=>.5,now), buildStudySession(era,before,6,()=>.5,now));
  }
  t.diagnostic(`7,479 matchup records: ${JSON.stringify(source).length} JSON characters, ${code.length} code characters`);

  // The very same source still fits on a handwritten quick ticket when the
  // student wants only their lesson. Opening it leaves existing records alone.
  const {checkpoint} = captureCheckpoint(state, lesson.id, session);
  const quick = encodeCheckpoint(checkpoint);
  assert.match(quick, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const course = prepareCheckpoint(freshState(), decodeCheckpoint(quick));
  assert.deepEqual(course.session.answers, session.answers);
  assert.equal(course.session.index, session.index);
  assert.equal(course.session.hint, session.hint);
  assert.deepEqual(course.state.eras[state.era].records, {});
});

test('Legacy dual-key merges accept exact counter sums and reject overflow before a code can be issued', async () => {
  const max = Number.MAX_SAFE_INTEGER;
  function withAliases(first, second) {
    const state = freshState();
    const record = {attempts:0,correct:0,streak:0,last:now,due:now};
    state.eras['6'].records = {
      'Water>Grass+Fire':{...record,...first},
      'Water>Fire+Grass':{...record,...second}
    };
    return {state,view:'progress'};
  }
  const atLimit = withAliases(
    {attempts:max-1,wrongAnswers:{2:max-1},assisted:max-1,moveMisses:max-1},
    {attempts:1,wrongAnswers:{2:1},assisted:1,moveMisses:1}
  );
  const code = await encodeTrainingCode(captureTrainingSnapshot(atLimit));
  const restored = restoreTrainingSnapshot(await decodeTrainingCode(code));
  const record = restored.state.eras['6'].records['Water>Fire+Grass'];
  assert.equal(record.attempts, max);
  assert.equal(record.wrongAnswers[2], max);
  assert.equal(record.assisted, max);
  assert.equal(record.moveMisses, max);
  for (const [first, second] of [
    [{attempts:max},{attempts:1}],
    [{attempts:max,correct:max},{attempts:1,correct:1}],
    [{attempts:max,wrongAnswers:{2:max}},{attempts:1,wrongAnswers:{2:1}}],
    [{assisted:max},{assisted:1}],
    [{moveMisses:max},{moveMisses:1}],
    [{attempts:max,wrongAnswers:{0:max,2:1}},{}]
  ]) {
    const source = withAliases(first,second);
    assert.throws(() => validateState(source.state), /safe integer/);
    assert.throws(() => captureTrainingSnapshot(source), /safe integer/);
  }
});
