import {buildStudySession, courseStatus, validateState} from './progress.js';
import {makeSession, restoreSession, resumeStudySession} from './session.js';
import {restoreEraTrainer} from './era-trainer-view.js';

const views = ['home','learn','practice','library','chart','generations','progress'];
const reference = view => view === 'chart' || view === 'generations';
const reading = view => view === 'learn' || reference(view);

function invalid() {
  throw new Error('Invalid full training checkpoint.');
}

function expectFields(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== fields.length || !fields.every(key => Object.hasOwn(value, key))) invalid();
}

function validateDrill(raw) {
  if (raw === null) return null;
  expectFields(raw, ['from','to','round']);
  if (raw.round !== null) expectFields(raw.round, ['order','answers','index']);
  const restored = restoreEraTrainer(raw);
  // An invalid tab-local drill normally falls back to the comparison page.
  // An incoming checkpoint must fail validation before replacing progress.
  if (restored.from !== raw.from || restored.to !== raw.to || (raw.round !== null && !restored.round)) invalid();
  return restored;
}

export function restoreTrainingSnapshot(raw) {
  expectFields(raw, ['version','state','session','lessonId','view','eraTrainer']);
  if (raw.version !== 2 || !views.includes(raw.view)) invalid();
  const state = validateState(raw.state);
  let session = raw.session === null ? null : restoreSession(raw.session);
  let {view, lessonId} = raw;
  if (session) {
    const courseLesson = session.originalRound?.lesson ?? session.lesson;
    if (session.era !== state.era || lessonId !== courseLesson ||
        (view !== 'practice' && !(reference(view) && courseLesson))) invalid();
  } else if (lessonId !== null) {
    const bucket = state.eras[state.era];
    const course = courseStatus(bucket, state.era);
    if (!reading(view)) invalid();
    if (lessonId === 'graduation' && !course.graduated && course.available.every(l => bucket.lessons.includes(l.id))) {
      lessonId = course.next.id; // A previous course graduate can continue with the newly added sets.
    } else if (!(lessonId === 'graduation' ? course.graduated : course.available.some(l => l.id === lessonId))) invalid();
  }
  const eraTrainer = validateDrill(raw.eraTrainer);
  if (view === 'generations' && !eraTrainer) invalid();
  // A device that reset or imported in another tab can have an outdated focus round.
  if (session?.mode === 'focus') {
    const bucket = state.eras[state.era];
    session = resumeStudySession(session, bucket);
    if (!session) {
      const eligible = buildStudySession(state.era, bucket);
      if (eligible.length) session = makeSession('focus', state.era, eligible);
      else {
        view = 'learn';
        lessonId = courseStatus(bucket, state.era).next?.id ?? 'graduation';
      }
    }
  }
  return {version:2, state, session, lessonId, view, eraTrainer};
}

export function captureTrainingSnapshot({state, session = null, lessonId = null, view, eraTrainer = null}) {
  // A missed-question retake belongs to the course only if its original round did.
  // An exited quiz can also leave an inert lesson ID on the practice menu.
  const bookmark = session ? session.originalRound?.lesson ?? session.lesson ?? null : reading(view) ? lessonId : null;
  return restoreTrainingSnapshot({version:2, state, session, lessonId:bookmark, view, eraTrainer});
}
