import test from 'node:test';
import assert from 'node:assert/strict';
import {LESSONS} from '../src/data.js';
import {lessonQuestions} from '../src/progress.js';
import {makeSession, restoreSession, stepLessonReview} from '../src/session.js';

test('Lesson review preserves the live question and answers across reload', () => {
  const lesson = LESSONS[0];
  const questions = lessonQuestions(lesson, '6');
  const session = makeSession('lesson', '6', questions, lesson.id);
  assert.equal(stepLessonReview(session, -1), false);
  assert.equal(stepLessonReview(session, 1), false);

  session.index = 2;
  session.hint = true;
  session.answers = questions.slice(0, 2).map(q => ({value:q.value, correct:true, assisted:false}));
  const oldSnapshot = {...session};
  delete oldSnapshot.reviewIndex;
  assert.deepEqual(restoreSession(oldSnapshot), session);
  assert.equal(stepLessonReview(session, -1), true);
  assert.equal(session.reviewIndex, 1);
  assert.equal(stepLessonReview(session, -1), true);
  assert.equal(session.reviewIndex, 0);
  assert.equal(stepLessonReview(session, -1), false);

  const restored = restoreSession(JSON.parse(JSON.stringify(session)));
  assert.deepEqual(restored, session);
  assert.throws(() => restoreSession({...session, reviewIndex:2}), /review position/);
  assert.throws(() => restoreSession({...session, mode:'attack', lesson:null}), /review position/);
  assert.equal(stepLessonReview(restored, 1), true);
  assert.equal(restored.reviewIndex, 1);
  assert.equal(stepLessonReview(restored, 1), true);
  assert.equal(restored.reviewIndex, null);
  assert.equal(restored.index, 2);
  assert.equal(restored.hint, true);
  assert.deepEqual(restored.answers, session.answers);
});
