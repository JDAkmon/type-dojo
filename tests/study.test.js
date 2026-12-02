import test from 'node:test';
import assert from 'node:assert/strict';
import {LESSONS,typesFor,dualEffectiveness,pairsFor} from '../src/data.js';
import {chapterSets} from '../src/curriculum.js';
import {freshState,recordAnswer,buildSession,buildStudySession,studyPriorities,courseStatus,recordChallenge,validateState,resetProgress,restoreProgress,lessonQuestions} from '../src/progress.js';
import {makeSession,restoreSession} from '../src/session.js';
import {matchupKey} from '../src/matchup.js';

function assertSpaced(questions) {
  for (let i = 1; i < questions.length; i++) {
    const left = questions[i - 1], right = questions[i];
    const reversed = left.ds.length === 1 && right.ds.length === 1 && left.a === right.ds[0] && right.a === left.ds[0];
    assert.ok(!reversed, `Adjacent reversed matchups: ${left.key} and ${right.key}`);
  }
}

test('Ground Zero spaces reciprocal matchups in every era and resumes older lessons in their saved order', () => {
  for (const era of ['1','2','6']) {
    for (const lesson of LESSONS) {
      const questions = lessonQuestions(lesson,era);
      const keys = lesson.pairs.filter(pair=>pair.every(type=>typesFor(era).includes(type))).map(([a,...ds])=>matchupKey(a,ds));
      assert.deepEqual(questions.map(q=>q.key).sort(), [...keys].sort());
      assertSpaced(questions);
      if (!questions.length) continue;
      const oldOrder = keys.map(key=>questions.find(q=>q.key === key));
      const oldSession = makeSession('lesson',era,oldOrder,lesson.id);
      oldSession.index = 1;
      oldSession.answers = [{value:oldOrder[0].value,correct:true,assisted:false}];
      assert.deepEqual(restoreSession(oldSession).questions,oldOrder);
    }
  }
});

test('Practice and personal review keep selected matchups while separating reversed questions, even at the end', () => {
  for (const era of ['1','2','6']) {
    const keys = ['Normal>Fire','Fire>Normal','Water>Normal'];
    for (const order of [keys, [...keys].reverse()]) {
      const bucket = freshState().eras[era];
      for (const key of order) recordAnswer(bucket,key,false,false,10);
      const review = buildSession('review',era,bucket,3,()=>.5,11);
      assert.deepEqual(review.map(q=>q.key).sort(),[...keys].sort());
      assertSpaced(review);
      assertSpaced(buildStudySession(era,bucket,12,()=>.5,11));
      for (const mode of ['attack','defense','immunity']) assertSpaced(buildSession(mode,era,bucket,30,()=>.5,11));
    }
    const bucket = freshState().eras[era];
    for (const key of keys.slice(0,2)) recordAnswer(bucket,key,false,false,10);
    assert.deepEqual(buildSession('review',era,bucket,2,()=>.5,11).map(q=>q.key),keys.slice(0,2));
  }
});

test('Immunity detective mixes zero and nonzero outcomes without repeats in every era',()=>{
  for(const era of ['1','2','6'])for(const count of [2,4,6,10,20])for(const seed of [.01,.3,.9]){
    const questions=buildSession('immunity',era,freshState().eras[era],count,()=>seed);
    assert.equal(questions.length,count);assert.equal(new Set(questions.map(q=>q.key)).size,count);
    assert.ok(questions.some(q=>q.value===0));assert.ok(questions.some(q=>q.value!==0));
    for(const q of questions)assert.equal(q.value,dualEffectiveness(q.a,q.ds,era));
    if(count===10){assert.equal(questions.filter(q=>q.value===0).length,5);assert.deepEqual([...new Set(questions.filter(q=>q.value!==0).map(q=>q.value))].sort(),[.5,1,2].sort());}
  }
  assert.deepEqual(buildSession('immunity','6',freshState().eras['6'],0),[]);
});
test('Graduation counts only available chapters and never sends a graduate to lesson one',()=>{
  const s=freshState();
  for(const era of ['1','2','6']){
    const b=s.eras[era];assert.equal(courseStatus(b,era).next.id,LESSONS[0].id);
    b.lessons=LESSONS.filter(l=>l.id!=='dual').map(l=>l.id);
    assert.equal(courseStatus(b,era).next.id,'elements','Older opening-quiz passes leave new sets to study');
    b.lessonSets=Object.fromEntries(LESSONS.map(l=>[l.id,chapterSets(l.id,era).length]).filter(([,n])=>n>1));
    assert.equal(courseStatus(b,era).graduated,false);assert.equal(courseStatus(b,era).next.id,'dual');
    b.lessons.push('dual');const status=courseStatus(b,era);
    assert.equal(status.graduated,true);assert.equal(status.next,null);
    assert.equal(status.completed.length,era==='1'?5:6);
  }
});
test('Study priorities use actual mistakes and hints, include both attack and defense, and stay within an era',()=>{
  const s=freshState(),b=s.eras['6'];
  recordAnswer(b,'Electric>Ground',false,false,1000);
  recordAnswer(b,'Psychic>Dark',true,true,1000);
  recordAnswer(s.eras['1'],'Bug>Poison',false,false,1000);
  const focus=studyPriorities(b,'6',3,1001);
  assert.equal(focus.length,3);assert.equal(new Set(focus.map(x=>x.type)).size,3);
  assert.ok(focus.some(x=>x.type==='Electric'));assert.ok(focus.some(x=>x.type==='Ground'));
  assert.ok(focus.some(x=>x.reason==='hints'));assert.ok(!focus.some(x=>x.type==='Bug'||x.type==='Poison'));
  const related=studyPriorities(s.eras['1'],'1',3,1001);assert.deepEqual(related.map(x=>x.type).sort(),['Bug','Poison']);
});
test('Focus starts empty and uses only encountered, directed matchups in each era',()=>{
  for(const era of ['1','2','6']){
    const b=freshState().eras[era];assert.deepEqual(studyPriorities(b,era),[]);
    assert.deepEqual(buildStudySession(era,b),[]);
    b.records['Ground>Electric'] = {attempts:0,correct:0,streak:0,last:0,due:0};
    recordAnswer(b,'Electric>Ground',false,false,1000);
    assert.deepEqual(buildStudySession(era,b).map(q => q.key), ['Electric>Ground']);
    recordAnswer(b,'Rock>Fire+Flying',false,false,1000);
    const focus=studyPriorities(b,era,3,1001),session=buildStudySession(era,b,6,()=>.5,1001);
    assert.deepEqual(session.map(q=>q.key).sort(), ['Electric>Ground','Rock>Fire+Flying']);
    for(const p of focus)assert.ok(session.some(q=>q.a===p.type||q.ds.includes(p.type)),p.type);
  }
});
test('Checkpoint completions unlock only the exact rows of those lessons, including out-of-order chapters', () => {
  for (const era of ['1','2','6']) {
    for (const lesson of LESSONS) {
      const bucket = freshState().eras[era];
      bucket.lessons = [lesson.id];
      const expected = lessonQuestions(lesson, era);
      const questions = buildStudySession(era, bucket, 30, () => .5, 1000);
      assert.deepEqual(questions.map(q => q.key).sort(), expected.map(q => q.key).sort(), era+' '+lesson.id);
      for (const q of questions) assert.equal(q.value, dualEffectiveness(q.a,q.ds,era));
      if (!expected.length) continue;
      const seed = expected[0];
      recordAnswer(bucket, seed.key, false, false, 1001);
      const review = buildStudySession(era, bucket, 6, () => .5, 1002);
      assert.ok(review.some(q => q.key === seed.key));
      assert.ok(review.every(q => expected.some(row => row.key === q.key)));
      assert.equal(new Set(review.map(q => q.key)).size, review.length);
    }
  }
});
test('Mastered, up-to-date types leave the study priorities, and overdue refreshers return',()=>{
  const b=freshState().eras['6'];recordAnswer(b,'Water>Fire',false,false,1000);
  for(let i=0;i<3;i++)recordAnswer(b,'Water>Fire',true,false,2000+i);
  recordAnswer(b,'Water>Fire',true,false,2002+86400000);
  assert.deepEqual(studyPriorities(b,'6',3,2003+86400000),[]);
  assert.deepEqual(buildStudySession('6',b,6,()=>.5,2003+86400000).map(q=>q.key),['Water>Fire']);
  const refresh=studyPriorities(b,'6',3,2002+4*86400000);assert.equal(refresh.length,2);
  assert.ok(refresh.every(p=>p.reason==='review'&&p.misses===0));
  for(const q of pairsFor('6')){for(let i=0;i<3;i++)recordAnswer(b,q.key,true,false,4000+i);recordAnswer(b,q.key,true,false,4002+86400000);}
  assert.equal(buildStudySession('6',b,6,()=>.5,5000+86400000).length,6);
});
test('Challenge badges require 16/20, persist by era, and keep the best score after a later miss',()=>{
  const s=freshState(),b=s.eras['6'];recordChallenge(b,15,1000);assert.equal(b.challenge.passedAt,null);
  recordChallenge(b,16,2000);assert.equal(b.challenge.passedAt,2000);
  recordChallenge(b,10,3000);assert.equal(b.challenge.bestCorrect,16);assert.equal(b.challenge.lastCorrect,10);assert.equal(b.challenge.attempts,3);assert.equal(b.challenge.passedAt,2000);
  assert.equal(s.eras['1'].challenge,null);assert.deepEqual(validateState(JSON.parse(JSON.stringify(s))),s);
  const backup=resetProgress(s,'6','lessons');assert.equal(b.challenge.bestCorrect,16);restoreProgress(s,backup);
  const all=resetProgress(s,'6','era');assert.equal(s.eras['6'].challenge,null);restoreProgress(s,all);assert.equal(s.eras['6'].challenge.bestCorrect,16);
});
test('Old backups migrate without losing progress or inventing badges, and corrupt challenge scores are rejected',()=>{
  const old=freshState();recordAnswer(old.eras['6'],'Water>Fire',true,false,1000);
  for(const b of Object.values(old.eras))delete b.challenge;
  const migrated=validateState(old);assert.equal(migrated.eras['6'].xp,10);assert.equal(migrated.eras['6'].challenge,null);
  const bad=freshState();bad.eras['6'].challenge={attempts:1,bestCorrect:21,lastCorrect:21,lastAt:1000,passedAt:1000};assert.throws(()=>validateState(bad));
  assert.throws(()=>recordChallenge(migrated.eras['6'],21));
});
