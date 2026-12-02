import {evolutionStage} from './journey.js';
import {courseStatus, passedLessonSets} from './progress.js';
import {makeSession, questionsForLessonSet} from './session.js';

export function captureCheckpoint(state, lessonId, activeSession) {
  const session = activeSession?.originalRound ?? activeSession;
  const era = state.era;
  const bucket = state.eras[era];
  const course = courseStatus(bucket, era);
  const round = session?.mode === 'lesson' && session.era === era ? session : null;
  const lesson = course.available.find(item => item.id === (round?.lesson ?? lessonId));
  const checkpoint = {
    era,
    completed:course.available.filter(item => bucket.lessons.includes(item.id)).map(item => item.id),
    lesson:lesson?.id ?? null,
    answers:null,
    hint:false
  };
  if (Object.keys(bucket.lessonSets ?? {}).length) checkpoint.lessonSets = {...bucket.lessonSets};
  if (bucket.dualSets) checkpoint.dualSets = bucket.dualSets;
  if (!round || !lesson) return {checkpoint, restartedLegacy:false};
  // A different tab may have reset these sets while this tab still owns its quiz.
  if (round.lessonSet > passedLessonSets(bucket, lesson.id, era) || round.dualSet > (bucket.dualSets ?? 0)) {
    return {checkpoint, restartedLegacy:true};
  }

  if (round.finalized) {
    const unaided = round.answers.filter(answer => answer.correct && !answer.assisted).length;
    const passed = unaided >= Math.ceil(round.questions.length * .75);
    if (round.dualSet !== undefined) {
      // A handwritten code carries an application set directly, including a repeat
      // of the last one; opening generic chapter notes would lose this bookmark.
      const next = passed ? Math.min(round.dualSet + 1, bucket.dualSets ?? 0) : round.dualSet;
      if (questionsForLessonSet(lesson.id, era, {dualSet:next})) {
        checkpoint.dualSet = next;
        checkpoint.answers = [];
      }
    } else if (passed) {
      checkpoint.lesson = course.completed.some(item => item.id === lesson.id) ? null : lesson.id;
    } else if (round.lessonSet !== undefined) {
      checkpoint.lessonSet = round.lessonSet;
      checkpoint.answers = [];
    }
    return {checkpoint, restartedLegacy:false};
  }

  // Older tabs may have opened a different question order. Only the answered
  // prefix and the next live matchup have to agree to carry the bookmark.
  const nextIndex = round.answers.length;
  const questions = questionsForLessonSet(lesson.id, era, round);
  for (let index = 0; index <= nextIndex; index++) {
    if (round.questions[index]?.key !== questions[index]?.key) {
      return {checkpoint, restartedLegacy:true};
    }
  }
  if (round.lessonSet !== undefined) checkpoint.lessonSet = round.lessonSet;
  if (round.dualSet !== undefined) checkpoint.dualSet = round.dualSet;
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
  if (checkpoint.lessonSets) {
    bucket.lessonSets = {...current.lessonSets};
    for (const [id, count] of Object.entries(checkpoint.lessonSets)) {
      bucket.lessonSets[id] = Math.max(count, bucket.lessonSets[id] ?? 0);
    }
  }
  if (checkpoint.dualSets) bucket.dualSets = Math.max(current.dualSets ?? 0, checkpoint.dualSets);
  bucket.buddyStage = evolutionStage(bucket);
  const nextState = {...state, era, eras:{...state.eras, [era]:bucket}};
  const lessonId = checkpoint.lesson ?? courseStatus(bucket, era).next?.id ?? 'graduation';
  if (checkpoint.answers === null) return {state:nextState, session:null, lessonId};

  const questions = questionsForLessonSet(lessonId, era, checkpoint);
  const session = makeSession('lesson', era, questions, lessonId);
  if (checkpoint.lessonSet !== undefined) session.lessonSet = checkpoint.lessonSet;
  if (checkpoint.dualSet !== undefined) session.dualSet = checkpoint.dualSet;
  session.answers = checkpoint.answers.map(({value, assisted}, index) => ({
    value, assisted, correct:value === questions[index].value
  }));
  session.index = session.answers.length;
  session.hint = checkpoint.hint;
  return {state:nextState, session, lessonId};
}
