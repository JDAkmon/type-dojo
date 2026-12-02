import test from 'node:test';
import assert from 'node:assert/strict';
import {LESSONS} from '../src/data.js';
import {freshState,lessonQuestions,buildSession} from '../src/progress.js';
import {buildMoveSession} from '../src/battles.js';
import {makeSession,makeDailySession,makeMissedRetake,finalizeSession,restoreSession,resumeStudySession,canRetry} from '../src/session.js';
import {captureCheckpoint,prepareCheckpoint} from '../src/course-checkpoint.js';

const answer = q => ({value:q.value,correct:true,assisted:false});

test('Resuming an older study plan drops unfamiliar pending questions without transferring a hint or rewriting answers', () => {
  const era = '1', bucket = freshState().eras[era];
  const [first, next, last] = lessonQuestions(LESSONS[0], era);
  const [unfamiliar, other] = lessonQuestions(LESSONS[1], era);
  bucket.lessons.push('basics');
  const original = makeSession('focus', era, [first, unfamiliar, next, other, last]);
  original.answers.push(answer(first));
  original.index = 1;
  original.hint = true;
  original.revealed = true;
  const before = structuredClone(bucket);
  const resumed = resumeStudySession(restoreSession(original), bucket);
  assert.deepEqual(resumed.questions, [first, next, last]);
  assert.deepEqual(resumed.answers, original.answers);
  assert.equal(resumed.index, 1);
  assert.equal(resumed.hint, false);
  assert.equal(resumed.revealed, undefined);
  assert.deepEqual(restoreSession(resumed), resumed);

  // If the same question is still on screen, keep its open hint.
  const keep = resumeStudySession({...original,questions:[first, next, unfamiliar]}, bucket);
  assert.equal(keep.hint, true);
  assert.equal(keep.revealed, true);
  assert.deepEqual(keep.questions, [first, next]);
  assert.deepEqual(bucket, before);
});

test('A pruned study plan can finish on feedback or results, without scoring skipped questions', () => {
  const era = '2', bucket = freshState().eras[era];
  const questions = lessonQuestions(LESSONS[1], era).slice(0, 2);
  const session = makeSession('focus', era, questions);
  const before = structuredClone(bucket);
  assert.equal(resumeStudySession(session, bucket), null);
  session.answers = [{value:0, correct:false, assisted:true}];
  session.answered = true;
  session.hint = true;
  session.retry = {choice:null, explanationOpen:true};
  const lastFeedback = resumeStudySession(restoreSession(session), bucket);
  assert.equal(lastFeedback.finalized, true);
  assert.equal(lastFeedback.index, 0);
  assert.ok(canRetry(lastFeedback));
  assert.deepEqual(lastFeedback.retry, session.retry);
  assert.deepEqual(restoreSession(lastFeedback), lastFeedback);

  const onNext = {...session, index:1, answered:false, hint:false, retry:null};
  const results = resumeStudySession(restoreSession(onNext), bucket);
  assert.equal(results.index, results.questions.length);
  assert.deepEqual(results.answers, session.answers);
  assert.deepEqual(restoreSession(results), results);
  assert.equal(resumeStudySession(results, bucket), results);
  const mixedPractice = {...onNext, mode:'attack'};
  assert.equal(resumeStudySession(mixedPractice, bucket), mixedPractice);
  assert.deepEqual(bucket, before);
});

function finishForTest(round, wrongIndices, bucket) {
  round.answers = round.questions.map((q, index) => {
    if (q.moves) {
      const moveIndex = q.moves.findIndex(m => (m.value !== q.value) === wrongIndices.includes(index));
      return {moveIndex, value:q.moves[moveIndex].value, correct:!wrongIndices.includes(index), assisted:false};
    }
    return wrongIndices.includes(index) ? {value:q.value === 0 ? 1 : 0, correct:false, assisted:false} : answer(q);
  });
  round.index = round.questions.length;
  finalizeSession(round, bucket);
}

test('Missed-only retakes narrow after each summary, keep one original quiz, and use first answers', () => {
  const bucket = freshState().eras['6'];
  const questions = lessonQuestions(LESSONS[0], '6');
  const round = makeSession('lesson','6',questions,'basics');
  assert.equal(makeMissedRetake(round), null);
  finishForTest(round, [1,3,4], bucket);
  round.answers[0].assisted = true;
  const original = structuredClone(round);
  const first = makeMissedRetake(round);
  assert.deepEqual(first.questions, [questions[1],questions[3],questions[4]]);
  assert.deepEqual(restoreSession(first), first);
  assert.equal(first.lesson, null);
  finishForTest(first, [1], bucket);
  const second = makeMissedRetake(first);
  assert.deepEqual(second.questions, [questions[3]]);
  assert.equal(second.originalRound, round);
  assert.deepEqual(restoreSession(second), second);
  finishForTest(second, [], bucket);
  assert.equal(makeMissedRetake(second), null);
  assert.deepEqual(round, original);
  assert.deepEqual(bucket.lessons, []);
  assert.throws(() => restoreSession({...first,questions:[questions[0]],answers:[],index:0,finalized:false}), /retake question/);
  assert.throws(() => restoreSession({...second,originalRound:first}), /retake/);
});

test('A Ground Zero checkpoint opened in a retake returns to the same course destination as the full result', () => {
  for (const era of ['1','2','6']) for (const misses of [[0,1], [0,1,2]]) {
    const state = freshState();
    state.era = era;
    const lesson = LESSONS[2];
    const round = makeSession('lesson',era,lessonQuestions(lesson,era),lesson.id);
    finishForTest(round, misses, state.eras[era]);
    const retake = restoreSession(makeMissedRetake(round));
    const original = captureCheckpoint(state,lesson.id,round);
    const capture = captureCheckpoint(state,null,retake);
    assert.deepEqual(capture,original);
    const restored = prepareCheckpoint(freshState(),capture.checkpoint);
    assert.equal(restored.lessonId,lesson.id, 'A passed opening set continues into this chapter’s next set');
    assert.equal(restored.session,null);
  }
});

test('Daily and challenge retakes preserve their original score and cannot award a second attempt or badge', () => {
  const bucket = freshState().eras['2'];
  const daily = makeDailySession('2', 1700000000000);
  const challenge = makeSession('challenge','2',[...buildSession('attack','2',bucket,14), ...buildSession('dual','2',bucket,6)]);
  for (const round of [daily, challenge]) {
    finishForTest(round, [0,1,2,3,4], bucket);
    const before = structuredClone(bucket);
    const retake = makeMissedRetake(round);
    assert.equal(retake.mode, 'attack');
    finishForTest(retake, [], bucket);
    assert.deepEqual(restoreSession(retake).originalRound.answers, round.answers);
    assert.deepEqual(bucket, before);
  }
});

test('Move retakes preserve the original battles and ordered moves across reload, including tied best moves', () => {
  const bucket = freshState().eras['6'];
  const round = makeSession('moves','6',buildMoveSession('6',bucket,8,()=>.5));
  finishForTest(round, [0,2], bucket);
  const retake = makeMissedRetake(round);
  const restored = restoreSession(retake);
  assert.equal(restored.mode,'moves');
  assert.ok(restored.questions.some(q => q.moves.filter(move => move.value === q.value).length > 1));
  assert.deepEqual(restored.questions.map(q=>q.moves), [round.questions[0].moves,round.questions[2].moves]);
  assert.deepEqual(restored.originalRound.answers,round.answers);
  const changed = structuredClone(retake);
  changed.questions[0].moves.reverse();
  assert.throws(() => restoreSession(changed), /retake question/);
});

test('A retry can resume only on a missed practice answer and preserves the original result',()=>{
  const questions = lessonQuestions(LESSONS[0],'6');
  const s = makeSession('lesson','6',questions,'basics');
  const wrong = questions[0].value === 0 ? 1 : 0;
  assert.equal(canRetry(s),false);
  s.answers.push({value:wrong,correct:false,assisted:false});
  s.answered = true;
  assert.equal(canRetry(s),true);
  for (const choice of [null,wrong,questions[0].value]) {
    const restored = restoreSession({...s,retry:{choice}});
    assert.deepEqual(restored.retry,{choice});
    assert.deepEqual(restored.answers,s.answers);
  }
  assert.throws(()=>restoreSession({...s,retry:{choice:9}}));
  assert.deepEqual(restoreSession({...s,retry:{choice:null,explanationOpen:true}}).retry,{choice:null,explanationOpen:true});
  assert.deepEqual(restoreSession({...s,retry:{choice:wrong,explanationOpen:true}}).retry,{choice:wrong});
  assert.throws(()=>restoreSession({...s,answers:[answer(questions[0])],retry:{choice:null}}));
  assert.equal(canRetry({...s,mode:'challenge'}),false);
  assert.equal(canRetry({...s,mode:'daily'}),false);
  const legacy = {...s};
  delete legacy.retry;
  assert.deepEqual(restoreSession(legacy),s);
});

test('Lesson credit is committed on the final answer, once, with the unaided threshold',()=>{
  for(const assisted of [2,3]){
    const bucket=freshState().eras['6'],qs=lessonQuestions(LESSONS[0],'6');
    const s=makeSession('lesson','6',qs,'basics');
    s.answers=qs.slice(0,-1).map(answer);
    assert.equal(finalizeSession(s,bucket),false);assert.deepEqual(bucket.lessons,[]);
    s.answers.push(answer(qs.at(-1)));
    s.answers.slice(0,assisted).forEach(a=>a.assisted=true);
    assert.equal(finalizeSession(s,bucket),true);
    assert.deepEqual(bucket.lessons,assisted===2?['basics']:[]);
    assert.equal(finalizeSession(s,bucket),false);
  }
});

test('Challenge credit survives reload on the last feedback without counting another attempt',()=>{
  const bucket=freshState().eras['6'];
  const qs=[...buildSession('attack','6',bucket,14),...buildSession('dual','6',bucket,6)];
  const s=makeSession('challenge','6',qs);
  s.answers=qs.map(answer);s.index=19;s.answered=true;
  finalizeSession(s,bucket,1000);
  assert.equal(bucket.challenge.bestCorrect,20);assert.equal(bucket.challenge.passedAt,1000);
  const restored=restoreSession(JSON.parse(JSON.stringify(s)));
  assert.equal(finalizeSession(restored,bucket,2000),false);
  assert.equal(bucket.challenge.attempts,1);
});

test('Partial quizzes preserve question order, hints, answers, and type focus',()=>{
  const focused=lessonQuestions(LESSONS[0],'6').filter(q=>q.a==='Water');
  const s=makeSession('attack','6',focused,null,'Water');
  s.answers=[answer(focused[0])];s.index=1;s.hint=true;
  assert.deepEqual(restoreSession(JSON.parse(JSON.stringify(s))),s);
  assert.throws(()=>restoreSession({...s,index:99}));
  assert.throws(()=>restoreSession({...s,focusType:'Fire'}));
  assert.throws(()=>restoreSession({...s,era:'__proto__'}));
});

test('Restored move battles use trusted learnsets and reject unknown or duplicate options',()=>{
  for(const era of ['1','2','6']){
    const s=makeSession('moves',era,buildMoveSession(era,freshState().eras[era]));
    const q=s.questions[0];
    s.answers=[{value:q.moves[0].value,correct:q.moves[0].value===q.value,assisted:false,moveIndex:0}];s.answered=true;
    const changed=structuredClone(s);changed.questions[0].moves[0].move='<script>bad</script>';
    changed.questions[0].moves[0].moveSource='javascript:bad';
    const restored=restoreSession(changed);
    assert.equal(restored.questions[0].moves[0].move,q.moves[0].move);
    assert.equal(restored.questions[0].moves[0].moveSource,q.moves[0].moveSource);
    assert.deepEqual(restored.answers,s.answers);
    changed.questions[0].moves[0].moveId=-1;assert.throws(()=>restoreSession(changed));
    changed.questions[0].moves[0]=changed.questions[0].moves[1];assert.throws(()=>restoreSession(changed));
  }
});
