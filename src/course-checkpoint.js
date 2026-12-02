import {LESSONS} from './data.js';
import {evolutionStage} from './journey.js';
import {courseStatus, lessonQuestions} from './progress.js';
import {makeSession} from './session.js';

export function captureCheckpoint(state, lessonId, activeSession) {
  const session = activeSession?.originalRound ?? activeSession;
  const era = state.era;
  const course = courseStatus(state.eras[era], era);
  const round = session?.mode === 'lesson' && session.era === era ? session : null;
  const lesson = course.available.find(item => item.id === (round?.lesson ?? lessonId));
  const checkpoint = {
    era,
    completed:course.completed.map(item => item.id),
    lesson:lesson?.id ?? null,
    answers:null,
    hint:false
  };
  if (!round || !lesson) return {checkpoint, restartedLegacy:false};

  if (round.finalized) {
    const unaided = round.answers.filter(answer => answer.correct && !answer.assisted).length;
    if (unaided >= Math.ceil(round.questions.length * .75)) checkpoint.lesson = null;
    return {checkpoint, restartedLegacy:false};
  }

  // Older tabs may have opened a different question order. Only the answered
  // prefix and the next live matchup have to agree to carry the bookmark.
  const nextIndex = round.answers.length;
  const questions = lessonQuestions(lesson, era);
  for (let index = 0; index <= nextIndex; index++) {
    if (round.questions[index]?.key !== questions[index]?.key) {
      return {checkpoint, restartedLegacy:true};
    }
  }
  checkpoint.answers = round.answers.map(({value, assisted}) => ({value, assisted}));
  checkpoint.hint = round.hint && !round.answered;
  return {checkpoint, restartedLegacy:false};
}

// The codec has already validated the era, available chapter, and answer prefix.
// Stage a new target bucket so that previewing or cancelling never writes progress.
export function prepareCheckpoint(state, checkpoint) {
  const {era} = checkpoint;
  const current = state.eras[era];
  const lessons = [...new Set([...current.lessons, ...checkpoint.completed])];
  const bucket = {...current, lessons};
  bucket.buddyStage = evolutionStage(bucket);
  const nextState = {...state, era, eras:{...state.eras, [era]:bucket}};
  const lessonId = checkpoint.lesson ?? courseStatus(bucket, era).next?.id ?? 'graduation';
  if (checkpoint.answers === null) return {state:nextState, session:null, lessonId};

  const lesson = LESSONS.find(item => item.id === lessonId);
  const questions = lessonQuestions(lesson, era);
  const session = makeSession('lesson', era, questions, lessonId);
  session.answers = checkpoint.answers.map(({value, assisted}, index) => ({
    value, assisted, correct:value === questions[index].value
  }));
  session.index = session.answers.length;
  session.hint = checkpoint.hint;
  return {state:nextState, session, lessonId};
}
