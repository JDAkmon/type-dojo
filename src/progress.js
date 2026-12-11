import {validDay,evolutionStage} from './journey.js';
import { ERAS, typesFor, pairsFor, dualEffectiveness, LESSONS } from './data.js';
import { matchupKey, normalizeKey, spaceReversedMatchups } from './matchup.js';
import { pokemonForTypes, pokemonTypes, trainingDefenders } from './pokemon.js';
import {chapterSets, dualApplicationSets, lessonQuestions} from './curriculum.js';
export {lessonQuestions};
export const STORAGE_KEY='type-dojo-v1';
const freshBucket=()=>({daily:{},buddyStage:0,records:{},lessons:[],xp:0,days:[],challenge:null,battles:{attempts:0,correct:0}});
export const freshState=()=>({version:1,era:'6',eras:{'1':freshBucket(),'2':freshBucket(),'6':freshBucket()}});
export const CHALLENGE_SIZE=20;
export const CHALLENGE_PASS=16;
// Earlier saves and handwritten codes use lessons for passed opening quizzes.
export function passedLessonSets(bucket,id,era) {
  if (!bucket.lessons.includes(id) || !chapterSets(id,era).length) return 0;
  return bucket.lessonSets?.[id] ?? 1;
}
export function passLessonSet(bucket,id,era,index) {
  const passed=passedLessonSets(bucket,id,era);
  if (index!==passed || index>=chapterSets(id,era).length) return;
  if (index===0) bucket.lessons.push(id);
  else (bucket.lessonSets ??= {})[id]=index+1;
}
export function courseStatus(bucket,era){
  const available=LESSONS.filter(l=>chapterSets(l.id,era).length);
  const completed=available.filter(l=>passedLessonSets(bucket,l.id,era)===chapterSets(l.id,era).length);
  const next=available.find(l=>!completed.includes(l))||null;
  return {available,completed,next,graduated:next===null};
}
export function recordChallenge(bucket,correct,now=Date.now()){
  if(!Number.isInteger(correct)||correct<0||correct>CHALLENGE_SIZE)throw new Error('Invalid challenge score.');
  const previous=bucket.challenge;
  now = Math.max(now, previous?.lastAt ?? 0);
  bucket.challenge={attempts:(previous?.attempts||0)+1,bestCorrect:Math.max(previous?.bestCorrect||0,correct),lastCorrect:correct,lastAt:now,passedAt:previous?.passedAt??(correct>=CHALLENGE_PASS?now:null)};
  return bucket.challenge;
}
export function resetProgress(state,era,scope='lessons'){
  if(!ERAS[era]||!['lessons','era'].includes(scope))throw new Error('Choose a valid reset scope.');
  const backup={era,scope,bucket:structuredClone(state.eras[era])};
  if(scope==='lessons'){
    state.eras[era].lessons=[];
    delete state.eras[era].lessonSets;
    delete state.eras[era].dualSets;
  }
  else state.eras[era]=freshState().eras[era];
  return backup;
}
export function validateResetBackup(backup){
  if(!backup||!ERAS[backup.era]||!['lessons','era'].includes(backup.scope))throw new Error('Invalid reset backup.');
  const check=freshState();check.eras[backup.era]=backup.bucket;
  const clean=validateState(check);
  return {era:backup.era,scope:backup.scope,bucket:clean.eras[backup.era]};
}
export function restoreProgress(state,snapshot){
  const backup=validateResetBackup(snapshot);
  if(backup.scope==='lessons'){
    const bucket=state.eras[backup.era];
    bucket.lessons=[...backup.bucket.lessons];
    for (const key of ['lessonSets','dualSets']) {
      if (Object.hasOwn(backup.bucket,key)) bucket[key]=structuredClone(backup.bucket[key]);
      else delete bucket[key];
    }
  }
  else state.eras[backup.era]=backup.bucket;
}
export const RETENTION_GAP=12*60*60*1000;
export const mastered=r=>!!r&&r.streak>=3&&r.retained===true;
export const due=(r,now=Date.now())=>!!r&&(r.streak===0||r.due<=now);
// Keep old chart-only practice in the trainer's history, but draw fresh questions from real typings.
function trainableRecords(bucket, era) {
  const types = typesFor(era);
  return Object.entries(bucket.records).filter(([key]) => {
    const [attack, defenders] = key.split('>');
    return types.includes(attack) && pokemonForTypes(defenders.split('+'), era);
  });
}
export function recordAnswer(bucket,key,correct,assisted=false,now=Date.now(),evidence=null) {
  key=normalizeKey(key);
  const old=bucket.records[key]||{attempts:0,correct:0,streak:0,due:0};
  // A checkpoint may come from a device whose clock runs ahead of this one.
  const last = Math.max(now, old.last ?? 0);
  const streak=correct&&!assisted?old.streak+1:0;
  const retained=correct&&!assisted&&(old.retained===true||(old.streak>=2&&now-old.last>=RETENTION_GAP));
  const delay=[0,60000,600000,86400000,259200000,604800000][Math.min(streak,5)];
  const wrongAnswers={...old.wrongAnswers};
  const selected=evidence?.selected;
  if(!correct&&[0,.25,.5,1,2,4].includes(selected))wrongAnswers[selected]=(wrongAnswers[selected]||0)+1;
  const lastMistake=!correct&&evidence?{kind:evidence.kind==='move'?'move':'multiplier',selected:[0,.25,.5,1,2,4].includes(selected)?selected:null,betterType:typesFor('6').includes(evidence.betterType)?evidence.betterType:null,at:now}:old.lastMistake||null;
  bucket.records[key]={attempts:old.attempts+1,correct:old.correct+Number(correct),streak,due:now+delay,last,assisted:(old.assisted||0)+Number(assisted),retained,wrongAnswers,lastMistake,moveMisses:correct&&!assisted?0:(old.moveMisses||0)};
  bucket.xp+=correct?(assisted?4:10):2;
  const day=new Date(now).toLocaleDateString('en-CA');
  if(!bucket.days.includes(day)) bucket.days.push(day);
  return bucket.records[key];
}
export function stats(bucket,era,now=Date.now()) {
  const pairs=pairsFor(era),records=pairs.map(p=>bucket.records[p.key]).filter(Boolean);
  const attempted=Object.values(bucket.records).reduce((sum,r)=>sum+r.attempts,0);
  const correct=Object.values(bucket.records).reduce((sum,r)=>sum+r.correct,0);
  return {total:pairs.length,seen:records.length,mastered:records.filter(mastered).length,due:trainableRecords(bucket,era).filter(([,r])=>due(r,now)).length,attempted,accuracy:attempted?Math.round(correct/attempted*100):0,xp:bucket.xp};
}
export function buildSession(mode,era,bucket,count=10,random=Math.random,now=Date.now()) {
  let pool=pairsFor(era);
  if(mode==='immunity'){
    if(count<=0)return [];
    const immune=pool.filter(p=>p.value===0);
    const zeroCount=Math.min(immune.length,count===1?(random()<.5?1:0):Math.ceil(count/2));
    const zeros=selectQuestions(immune,bucket,zeroCount,random,now);
    const contrasts=pool.filter(p=>p.value!==0&&immune.some(z=>z.a===p.a||z.ds[0]===p.ds[0]));
    const others=selectQuestions(contrasts,bucket,count-zeros.length,random,now);
    return shuffle([...zeros,...others],random);
  }
  if(mode==='review'){
    pool=trainableRecords(bucket,era).filter(([,r])=>due(r,now)).map(([key])=>{const [a,def]=key.split('>'),ds=def.split('+');return {a,ds,key,value:dualEffectiveness(a,ds,era)};});
    const mistakes=recentMistakes(bucket,era,3),seeds=mistakes.map(m=>q=>q.key===m.key);
    for(const m of mistakes){
      if(m.record.lastMistake.kind!=='multiplier')continue;
      const contrast=pairsFor(era).find(q=>q.a===m.a&&q.value===m.record.lastMistake.selected&&q.key!==m.key);
      if(contrast&&!pool.some(q=>q.key===contrast.key)){pool.push(contrast);seeds.push(q=>q.key===contrast.key);}
    }
    return selectQuestions(pool,bucket,count,random,now,seeds);
  }
  if(mode==='dual') {
    const ts=typesFor(era);
    const defenders=trainingDefenders(era).map(p=>pokemonTypes(p,era)).filter(ds=>ds.length===2);
    pool=ts.flatMap(a=>defenders.map(ds=>({a,ds:[...ds],key:matchupKey(a,ds),value:dualEffectiveness(a,ds,era)})));
  }
  return selectQuestions(pool,bucket,count,random,now);
}
function shuffle(questions,random) {
  const shuffled=questions.map(p=>({p,order:random()})).sort((a,b)=>a.order-b.order).map(x=>x.p);
  return spaceReversedMatchups(shuffled);
}

function selectQuestions(pool,bucket,count,random,now,seeds=[]){
  if(count<=0)return [];
  // Prioritize unseen, missed, and overdue cells, while sampling available outcomes.
  const ranked=pool.map(p=>{const r=bucket.records[p.key]; return {p,score:(!r?6:r.streak===0?12:due(r,now)?9:mastered(r)?0:3)+random()*3};}).sort((x,y)=>y.score-x.score);
  const choices=[],outcomes=[...new Set(pool.map(p=>p.value))];
  for(const predicate of seeds){if(choices.length>=count)break;if(choices.some(predicate))continue;const item=ranked.find(r=>predicate(r.p));if(item)choices.push(item.p);}
  for(const value of outcomes) { if(choices.some(p=>p.value===value))continue;const item=ranked.find(r=>r.p.value===value); if(item&&choices.length<count) choices.push(item.p); }
  for(const {p} of ranked) { if(choices.length>=count) break; if(!choices.includes(p)) choices.push(p); }
  return shuffle(choices,random);
}
export function studyPriorities(bucket,era,limit=3,now=Date.now()){
  const types=typesFor(era),totals=new Map(types.map(type=>[type,{type,attempts:0,misses:0,hints:0,learning:0,review:0,struggling:0}]));
  for(const [key,r] of trainableRecords(bucket,era)){
    const [a,def]=key.split('>'),involved=[...new Set([a,...def.split('+')])];
    if(!r.attempts&&!r.moveMisses)continue;
    for(const type of involved){
      const item=totals.get(type);item.attempts+=r.attempts;
      if(!mastered(r)||r.moveMisses){item.misses+=r.attempts-r.correct+(r.moveMisses||0);item.hints+=r.assisted||0;item.learning++;if(r.streak===0||r.moveMisses)item.struggling++;}
      if(due(r,now))item.review++;
    }
  }
  return [...totals.values()].filter(t=>t.learning||t.review).map(t=>({
    ...t,reason:t.misses?'misses':t.hints?'hints':t.review?'review':'learning',
    tier:t.misses||t.hints?2:t.review?1:0,
    score:(t.misses+.35*t.hints)/(t.attempts+3)+.12*t.struggling+.04*t.review+.015*t.learning
  })).sort((a,b)=>b.tier-a.tier||b.score-a.score||types.indexOf(a.type)-types.indexOf(b.type)).slice(0,limit);
}
export function studiedMatchups(era, bucket) {
  const known = new Map();
  // A quick checkpoint carries passed sets even on a device with no answer history.
  for (const lesson of LESSONS) {
    const passed=passedLessonSets(bucket,lesson.id,era);
    for (const set of chapterSets(lesson.id,era).slice(0,passed)) {
      for (const question of set) known.set(question.key, question);
    }
  }
  if (bucket.dualSets) {
    for (const set of dualApplicationSets(era).slice(0,bucket.dualSets)) {
      for (const question of set) known.set(question.key,question);
    }
  }
  for (const [key, record] of trainableRecords(bucket,era)) {
    if (known.has(key) || !(record.attempts > 0 || record.moveMisses > 0)) continue;
    const [a, defenders] = key.split('>');
    const ds = defenders.split('+');
    known.set(key, {a, ds, key, value:dualEffectiveness(a, ds, era)});
  }
  return [...known.values()];
}

export function studyPlan(era, bucket, count = 6, now = Date.now()) {
  const priorities = studyPriorities(bucket, era, 3, now);
  const mistakes = recentMistakes(bucket, era, Math.min(3, Math.ceil(count / 2)));
  const missedKeys = new Set(mistakes.map(q => q.key));
  const focus = new Set(priorities.map(p => p.type));
  const pool = studiedMatchups(era, bucket).filter(q =>
    !focus.size || focus.has(q.a) || q.ds.some(d => focus.has(d)) ||
    missedKeys.has(q.key) || mistakes.some(m => contrastsWithMistake(q, m))
  );
  return {priorities, mistakes, pool, size:Math.min(count, pool.length)};
}

function contrastsWithMistake(question, mistake) {
  const {kind, selected} = mistake.record.lastMistake;
  return kind === 'multiplier' && question.a === mistake.a && question.key !== mistake.key && question.value === selected;
}

export function buildStudySession(era, bucket, count = 6, random = Math.random, now = Date.now()) {
  const {priorities, mistakes, pool, size} = studyPlan(era, bucket, count, now);
  const seeds = mistakes.map(m => q => q.key === m.key);
  for (const m of mistakes) seeds.push(q => contrastsWithMistake(q, m));
  for (const p of priorities) seeds.push(q => q.a === p.type || q.ds.includes(p.type));
  return selectQuestions(pool, bucket, size, random, now, seeds);
}
export function recentMistakes(bucket,era,limit=3){
  return trainableRecords(bucket,era).filter(([,r])=>(r.attempts>0||r.moveMisses>0)&&(r.streak===0||r.moveMisses)&&r.lastMistake).sort((a,b)=>b[1].lastMistake.at-a[1].lastMistake.at).map(([key,record])=>{const [a,def]=key.split('>'),ds=def.split('+');return {key,a,ds,value:dualEffectiveness(a,ds,era),record};}).slice(0,limit);
}
function addRecordCounts(left, right) {
  const total = left + right;
  if (!Number.isSafeInteger(total)) throw new Error('Matchup history exceeds the safe integer limit.');
  return total;
}

export function validateState(value) {
  if(!value||value.version!==1||!['1','2','6'].includes(value.era)||!value.eras) throw new Error('This is not a Type Dojo backup.');
  for(const era of Object.keys(ERAS)) {
    const bucket=value.eras[era],ts=typesFor(era);
    if(!bucket||!bucket.records||typeof bucket.records!=='object'||Array.isArray(bucket.records)||!Array.isArray(bucket.lessons)||!Array.isArray(bucket.days)||!Number.isSafeInteger(bucket.xp)||bucket.xp<0) throw new Error('Invalid progress data.');
    if(bucket.lessons.some(id=>!LESSONS.some(l=>l.id===id))||bucket.days.some(d=>typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))) throw new Error('Invalid lesson or activity data.');
    if (bucket.lessonSets!==undefined && (!bucket.lessonSets || typeof bucket.lessonSets!=='object' ||
        Array.isArray(bucket.lessonSets) || Object.entries(bucket.lessonSets).some(([id,count])=>
          !bucket.lessons.includes(id) || !Number.isInteger(count) || count<2 || count>chapterSets(id,era).length))) {
      throw new Error('Invalid Ground Zero set progress.');
    }
    if (bucket.dualSets!==undefined && (!Number.isInteger(bucket.dualSets) || bucket.dualSets<0 ||
        bucket.dualSets>dualApplicationSets(era).length)) throw new Error('Invalid dual-type set progress.');
    if(bucket.buddyStage!==undefined&&![0,1,2].includes(bucket.buddyStage))throw new Error('Invalid buddy stage.');
    if(bucket.daily!==undefined&&(!bucket.daily||typeof bucket.daily!=='object'||Array.isArray(bucket.daily)||Object.entries(bucket.daily).some(([day,score])=>!validDay(day)||!Number.isInteger(score)||score<0||score>5)))throw new Error('Invalid daily scores.');
    const c=bucket.challenge;
    const battles=bucket.battles;
    if(battles!=null&&(!Number.isSafeInteger(battles.attempts)||battles.attempts<0||!Number.isSafeInteger(battles.correct)||battles.correct<0||battles.correct>battles.attempts))throw new Error('Invalid move battle history.');
    if(c!=null&&(!Number.isSafeInteger(c.attempts)||c.attempts<1||!Number.isInteger(c.bestCorrect)||c.bestCorrect<0||c.bestCorrect>CHALLENGE_SIZE||!Number.isInteger(c.lastCorrect)||c.lastCorrect<0||c.lastCorrect>c.bestCorrect||!Number.isFinite(c.lastAt)||c.lastAt<0||(c.passedAt!==null&&(!Number.isFinite(c.passedAt)||c.passedAt<0||c.bestCorrect<CHALLENGE_PASS))))throw new Error('Invalid challenge history.');
    for(const [key,r] of Object.entries(bucket.records)) {
      const [a,def,...extra]=key.split('>'),ds=(def||'').split('+');
      if(extra.length||!ts.includes(a)||ds.length>2||new Set(ds).size!==ds.length||ds.some(d=>!ts.includes(d))||!r||['attempts','correct','streak'].some(k=>!Number.isSafeInteger(r[k])||r[k]<0)||r.correct>r.attempts||r.streak>r.correct||['due','last'].some(k=>!Number.isFinite(r[k])||r[k]<0)) throw new Error('Invalid matchup record.');
      if(r.retained!==undefined&&typeof r.retained!=='boolean')throw new Error('Invalid recall history.');
      if(r.moveMisses!==undefined&&(!Number.isSafeInteger(r.moveMisses)||r.moveMisses<0))throw new Error('Invalid move mistake count.');
      if(r.wrongAnswers!==undefined&&(!r.wrongAnswers||typeof r.wrongAnswers!=='object'||Array.isArray(r.wrongAnswers)||Object.entries(r.wrongAnswers).some(([v,n])=>![0,.25,.5,1,2,4].includes(Number(v))||!Number.isSafeInteger(n)||n<0)||Object.values(r.wrongAnswers).reduce(addRecordCounts,0)>r.attempts-r.correct))throw new Error('Invalid mistake history.');
      const m=r.lastMistake;
      if(m!=null&&(!['multiplier','move'].includes(m.kind)||(m.selected!==null&&![0,.25,.5,1,2,4].includes(m.selected))||(m.betterType!==null&&!ts.includes(m.betterType))||!Number.isFinite(m.at)||m.at<0))throw new Error('Invalid last mistake.');
    }
  }
  // Copy only known fields to avoid using unexpected backup properties.
  const clean=freshState(); clean.era=value.era;
  for(const era of Object.keys(ERAS)) {
    const b=value.eras[era];
    const records={};
    for(const [key,r] of Object.entries(b.records)){
      const k=normalizeKey(key),m=r.lastMistake;
      // Preserve mastery earned before delayed recall was introduced. New records opt in explicitly.
      // Older saves can have a later mistake or badge timestamp after a clock change.
      const last = Math.max(r.last, m?.at ?? 0);
      const next={attempts:r.attempts,correct:r.correct,streak:r.streak,due:r.due,last,assisted:Number.isSafeInteger(r.assisted)&&r.assisted>=0?r.assisted:0,retained:r.retained??r.streak>=3,wrongAnswers:{...r.wrongAnswers},lastMistake:m?{kind:m.kind,selected:m.selected,betterType:m.betterType,at:m.at}:null,moveMisses:r.moveMisses||0};
      const previous=records[k];
      if(!previous){records[k]=next;continue;}
      const latest=next.last>=previous.last?next:previous,wrongAnswers={...previous.wrongAnswers};
      for (const [value, count] of Object.entries(next.wrongAnswers)) {
        wrongAnswers[value] = addRecordCounts(wrongAnswers[value] ?? 0, count);
      }
      const lastMistake=[previous.lastMistake,next.lastMistake].filter(Boolean).sort((x,y)=>y.at-x.at)[0]||null;
      records[k] = {
        ...latest, wrongAnswers, lastMistake, due:Math.min(previous.due,next.due),
        attempts:addRecordCounts(previous.attempts,next.attempts),
        correct:addRecordCounts(previous.correct,next.correct),
        assisted:addRecordCounts(previous.assisted,next.assisted),
        moveMisses:addRecordCounts(previous.moveMisses,next.moveMisses)
      };
    }
    clean.eras[era]={daily:{...b.daily},buddyStage:b.buddyStage||0,xp:b.xp,lessons:[...new Set(b.lessons)],days:[...new Set(b.days)],challenge:b.challenge?{attempts:b.challenge.attempts,bestCorrect:b.challenge.bestCorrect,lastCorrect:b.challenge.lastCorrect,lastAt:Math.max(b.challenge.lastAt,b.challenge.passedAt ?? 0),passedAt:b.challenge.passedAt}:null,battles:b.battles?{attempts:b.battles.attempts,correct:b.battles.correct}:{attempts:0,correct:0},records};
    if (b.lessonSets && Object.keys(b.lessonSets).length) clean.eras[era].lessonSets={...b.lessonSets};
    if (b.dualSets) clean.eras[era].dualSets=b.dualSets;
  }
  for(const b of Object.values(clean.eras))b.buddyStage=evolutionStage(b);
  return clean;
}
