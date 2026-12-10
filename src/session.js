import {dayKey,dailyQuestions} from './journey.js';
import {ERAS, LESSONS, typesFor, dualEffectiveness} from './data.js';
import {matchupKey} from './matchup.js';
import {studiedMatchups, recordChallenge, passLessonSet, CHALLENGE_SIZE} from './progress.js';
import {chapterSets, dualApplicationSets} from './curriculum.js';
import {BATTLE_SETS} from './battle-data.js';
import {byId, pokemonTypes} from './pokemon.js';
import {nextQuickQuestion, QUICK_HISTORY_SIZE} from './quick-practice.js';

export const SESSION_KEY = 'type-dojo-session-v1';
export const READING_KEY = 'type-dojo-reading-v1';
const modes = ['lesson','attack','defense','immunity','dual','review','challenge','focus','moves','daily','quick'];

export function makeSession(mode, era, questions, lesson = null, focusType = null, dailyDay = null) {
  return {dailyDay, mode, era, questions, lesson, focusType, index:0, reviewIndex:null, retry:null, answers:[], hint:false, answered:false, finalized:false};
}

export function makeQuickSession(era, bucket) {
  const session = makeSession('quick', era, [nextQuickQuestion(era, bucket)]);
  session.quickPast = {answered:0, correct:0};
  return session;
}

export function quickTotals(session) {
  return {
    answered:session.quickPast.answered + session.answers.length,
    correct:session.quickPast.correct + session.answers.filter(answer => answer.correct).length
  };
}

export function advanceQuickSession(session, bucket) {
  if (session.mode !== 'quick' || session.finalized || !session.answered) return;
  const question = nextQuickQuestion(session.era, bucket, session.questions, session.answers);
  // Only recent turns are needed to space repeats. Keep a lifetime count for this run.
  if (session.answers.length > QUICK_HISTORY_SIZE) {
    session.questions.shift();
    session.quickPast.answered++;
    session.quickPast.correct += Number(session.answers.shift().correct);
  }
  session.questions.push(question);
  session.index = session.answers.length;
  session.answered = false;
  session.hint = false;
  delete session.revealed;
}

export function finishQuickSession(session) {
  if (session.mode !== 'quick' || session.finalized || !session.answers.length) return false;
  session.questions.length = session.answers.length;
  session.index = session.answers.length;
  session.answered = false;
  session.hint = false;
  delete session.revealed;
  session.finalized = true;
  return true;
}

export function questionsForLessonSet(lessonId, era, {lessonSet, dualSet} = {}) {
  if (dualSet !== undefined) {
    if (lessonId !== 'dual' || lessonSet !== undefined || !Number.isInteger(dualSet) || dualSet < 0) return undefined;
    return dualApplicationSets(era)[dualSet];
  }
  if (lessonSet !== undefined && (!Number.isInteger(lessonSet) || lessonSet < 1)) return undefined;
  return chapterSets(lessonId, era)[lessonSet ?? 0];
}

// Older study plans could queue the entire chart. Keep each scored answer
// attached to its question and check only the unanswered part of the round.
export function resumeStudySession(session, bucket) {
  if (session?.mode !== 'focus' || session.finalized) return session;
  const studied = new Set(studiedMatchups(session.era, bucket).map(q => q.key));
  const scored = session.answers.length;
  const questions = session.questions.filter((q, index) => index < scored || studied.has(q.key));
  if (!questions.length) return null;
  if (questions.length === session.questions.length) return session;

  const resumed = {...session, questions, finalized:questions.length === scored};
  if (questions[session.index] !== session.questions[session.index]) {
    resumed.hint = false;
    delete resumed.revealed;
  }
  return resumed;
}

export function makeMissedRetake(round) {
  if (!round?.finalized || round.mode === 'quick' || round.index !== round.questions.length || round.reviewIndex != null) return null;
  const questions = round.questions.filter((_, index) => !round.answers[index].correct);
  if (!questions.length) return null;
  const mode = ['defense','moves'].includes(round.mode) ? round.mode : 'attack';
  const retake = makeSession(mode, round.era, questions);
  // A second retake narrows the questions again, but keeps one original report.
  retake.originalRound = round.originalRound ?? round;
  return retake;
}

export function canRetry(session) {
  return !!session?.answered && session.answers[session.index]?.correct === false &&
    !['daily','challenge','quick'].includes(session.mode);
}

export function makeDailySession(era, now = Date.now()) {
  const day = dayKey(now);
  return makeSession('daily', era, dailyQuestions(era, day), null, null, day);
}

// A lesson review never moves the cursor used to score answers.
export function stepLessonReview(session, direction) {
  if (session?.mode !== 'lesson' || ![-1, 1].includes(direction)) return false;
  if (session.reviewIndex === null && direction === 1) return false;

  const index = (session.reviewIndex ?? session.index) + direction;
  if (index < 0) return false;
  session.reviewIndex = index < session.index ? index : null;
  return true;
}

// Completion belongs to the final answer, not to the results-screen button.
export function finalizeSession(session, bucket, now = Date.now()) {
  if (session.mode === 'quick' || session.finalized || session.answers.length !== session.questions.length) return false;
  const correct = session.answers.filter(a => a.correct && !a.assisted).length;
  if (session.mode === 'daily') {bucket.daily ||= {}; if(!Object.hasOwn(bucket.daily,session.dailyDay))bucket.daily[session.dailyDay]=correct;}
  if (session.mode === 'challenge') recordChallenge(bucket, correct, now);
  if (session.lesson && correct / session.questions.length >= .75) {
    if (session.dualSet === undefined) passLessonSet(bucket, session.lesson, session.era, session.lessonSet ?? 0);
    else if (session.dualSet === (bucket.dualSets ?? 0)) bucket.dualSets = session.dualSet + 1;
  }
  session.finalized = true;
  return true;
}

// Reconstruct all questions and move metadata from trusted game data on reload.
function readRound(value) {
  if (!value || typeof value.era !== 'string' || !Object.hasOwn(ERAS, value.era) || !modes.includes(value.mode)) throw new Error('Invalid session.');
  const {era, mode} = value, types = typesFor(era);
  if (!Array.isArray(value.questions) || !value.questions.length || value.questions.length > 100) throw new Error('Invalid questions.');
  const lesson = value.lesson == null ? null : LESSONS.find(l => l.id === value.lesson);
  if ((mode === 'lesson') !== !!lesson || (value.focusType != null && (mode !== 'attack' || !types.includes(value.focusType)))) throw new Error('Invalid practice focus.');
  const questions = value.questions.map(q => {
    if (!q || !types.includes(q.a) || !Array.isArray(q.ds) || q.ds.length < 1 || q.ds.length > 2 ||
        new Set(q.ds).size !== q.ds.length || q.ds.some(t => !types.includes(t))) throw new Error('Invalid matchup.');
    const clean = {a:q.a, ds:[...q.ds], key:matchupKey(q.a,q.ds), value:dualEffectiveness(q.a,q.ds,era)};
    if (mode !== 'moves') return clean;
    const set = BATTLE_SETS[era].find(s => s.pokemonId === q.pokemonId && s.game === q.game);
    const target = Number.isInteger(q.targetId) && byId(q.targetId);
    if (!set || !target || matchupKey(q.a,pokemonTypes(target,era)) !== clean.key || !Array.isArray(q.moves) || q.moves.length !== set.moves.length) throw new Error('Invalid move battle.');
    const moves = q.moves.map(m => {
      const known = set.moves.find(k => k.moveId === m.moveId);
      if (!known) throw new Error('Unknown move.');
      return {...known, value:dualEffectiveness(known.type,clean.ds,era)};
    });
    const best = Math.max(...moves.map(m => m.value));
    if (new Set(moves.map(m => m.moveId)).size !== moves.length || !moves.some(m => m.type === q.a && m.value === best)) throw new Error('Invalid battle options.');
    return {...clean, value:best, moves, pokemonId:set.pokemonId, targetId:target.id, game:set.game};
  });
  if (mode !== 'quick' && new Set(questions.map(q => mode === 'moves' ? `${q.pokemonId}:${q.targetId}` : q.key)).size !== questions.length) throw new Error('Repeated question.');
  if (lesson) {
    const expected = questionsForLessonSet(lesson.id, era, value);
    if (!expected || expected.length !== questions.length || questions.some(q => !expected.some(e => e.key === q.key))) throw new Error('Invalid lesson.');
  } else if (value.lessonSet !== undefined || value.dualSet !== undefined) {
    throw new Error('Invalid lesson set.');
  }
  if (mode === 'daily') {
    const saved = JSON.stringify(questions);
    if (saved !== JSON.stringify(dailyQuestions(era, value.dailyDay)) &&
        saved !== JSON.stringify(dailyQuestions(era, value.dailyDay, {legacyPairs:true}))) throw new Error('Invalid daily questions.');
  }
  if (mode === 'challenge' && questions.length !== CHALLENGE_SIZE) throw new Error('Invalid challenge.');
  if (value.focusType && questions.some(q => q.a !== value.focusType)) throw new Error('Invalid focused session.');
  const {index, answered, hint, finalized} = value;
  if (!Number.isInteger(index) || index < 0 || index > questions.length || typeof answered !== 'boolean' || typeof hint !== 'boolean' || typeof finalized !== 'boolean' || !Array.isArray(value.answers) || value.answers.length !== index + Number(answered) || (index === questions.length && answered)) throw new Error('Invalid session position.');
  const reviewIndex = value.reviewIndex ?? null;
  if (reviewIndex !== null && (mode !== 'lesson' || !Number.isInteger(reviewIndex) || reviewIndex < 0 || reviewIndex >= index)) throw new Error('Invalid lesson review position.');
  const answers = value.answers.map((a,i) => {
    const q = questions[i];
    if (!a || typeof a.assisted !== 'boolean' || (['challenge','daily'].includes(mode) && a.assisted)) throw new Error('Invalid answer.');
    if (mode === 'moves') {
      const move = q.moves[a.moveIndex];
      if (!move || !Number.isInteger(a.moveIndex)) throw new Error('Invalid move answer.');
      return {value:move.value, correct:move.value === q.value, assisted:false, moveIndex:a.moveIndex};
    }
    if (!(q.ds.length === 2 ? [0,.25,.5,1,2,4] : [0,.5,1,2]).includes(a.value)) throw new Error('Invalid multiplier.');
    return {value:a.value, correct:a.value === q.value, assisted:a.assisted};
  });
  const session = {...makeSession(mode,era,questions,lesson?.id || null,value.focusType || null,mode==='daily'?value.dailyDay:null), index, reviewIndex, answered, hint, finalized, answers};
  if (mode === 'quick') {
    const past = value.quickPast;
    if (questions.length > QUICK_HISTORY_SIZE + 1 || questions.some(q => q.ds.length !== 1) ||
        index !== (finalized ? questions.length : questions.length - 1) ||
        (finalized && (hint || answered)) || !Number.isSafeInteger(past?.answered) ||
        past.answered < 0 || !Number.isSafeInteger(past.answered + answers.length) ||
        !Number.isSafeInteger(past.correct) || past.correct < 0 || past.correct > past.answered) {
      throw new Error('Invalid Quick Practice session.');
    }
    session.quickPast = {answered:past.answered, correct:past.correct};
  } else if (finalized !== (answers.length === questions.length)) throw new Error('Invalid completion state.');
  if (value.lessonSet !== undefined) session.lessonSet = value.lessonSet;
  if (value.dualSet !== undefined) session.dualSet = value.dualSet;
  if (hint && value.revealed === true) session.revealed = true;
  if (value.retry != null) {
    if (!canRetry(session)) throw new Error('Invalid retry position.');
    const {choice} = value.retry;
    const question = questions[index];
    const allowed = mode === 'moves' ? question.moves.map((_,i)=>i) : question.ds.length === 2 ? [0,.25,.5,1,2,4] : [0,.5,1,2];
    if (choice !== null && !allowed.includes(choice)) throw new Error('Invalid retry choice.');
    session.retry = {choice};
    if (choice === null && value.retry.explanationOpen === true) session.retry.explanationOpen = true;
  }
  return session;
}

export function restoreSession(value) {
  const session = readRound(value);
  if (value.originalRound == null) return session;
  const original = readRound(value.originalRound);
  const allowed = makeMissedRetake(original);
  if (value.originalRound.originalRound != null || !allowed || session.era !== original.era ||
      session.mode !== allowed.mode || session.focusType !== null) throw new Error('Invalid missed-question retake.');
  // Both sides have been rebuilt from game data. Preserve move options and
  // their order as well as the matchup, including on a second, shorter retake.
  const missed = allowed.questions.map(q => JSON.stringify(q));
  let next = 0;
  for (const q of session.questions) {
    const index = missed.indexOf(JSON.stringify(q), next);
    if (index < 0) throw new Error('Invalid retake question.');
    next = index + 1;
  }
  session.originalRound = original;
  return session;
}
