import {BATTLE_SETS} from './battle-data.js';
import {availablePokemon,pokemonTypes} from './pokemon.js';
import {ERAS,typesFor,dualEffectiveness,effectiveness,multiplier,mnemonic} from './data.js';
import {matchupKey} from './matchup.js';

export function buildMoveSession(era,bucket,count=8,random=Math.random){
  const pool=[];
  for(const set of BATTLE_SETS[era])for(const target of availablePokemon(era)){
    const ds=pokemonTypes(target,era);
    const moves=set.moves.map(m=>({...m,value:dualEffectiveness(m.type,ds,era)}));
    const value=Math.max(...moves.map(m=>m.value));
    if(new Set(moves.map(m=>m.value)).size<2)continue;
    const best=moves.find(m=>m.value===value),key=matchupKey(best.type,ds);
    const score=Math.max(...moves.map(m=>{const r=bucket.records[matchupKey(m.type,ds)];return r&&(r.streak===0||r.moveMisses)?5:0;}))+random()*4;
    pool.push({a:best.type,ds,key,value,moves,pokemonId:set.pokemonId,targetId:target.id,game:set.game,score});
  }
  const ranked=pool.sort((a,b)=>b.score-a.score),chosen=[];
  // Start with a variety of partners, then fill without duplicate battles.
  for(const q of ranked){if(chosen.length>=count)break;if(!chosen.some(x=>x.pokemonId===q.pokemonId))chosen.push(q);}
  for(const q of ranked){if(chosen.length>=count)break;if(!chosen.includes(q))chosen.push(q);}
  return chosen.map(q=>({...q,moves:q.moves.map(m=>({m,r:random()})).sort((a,b)=>a.r-b.r).map(x=>x.m)})).map(q=>({q,r:random()})).sort((a,b)=>a.r-b.r).map(x=>x.q);
}

export function evaluateMoveChoice(q,index){
  const selected=q.moves[index];
  if(!selected)throw new Error('Choose an available move.');
  return {value:selected.value,correct:selected.value===q.value,assisted:false,moveIndex:index};
}

export function recordMoveChoice(bucket,q,index,now=Date.now()){
  const answer=evaluateMoveChoice(q,index),selected=q.moves[index],correct=answer.correct;
  bucket.battles??={attempts:0,correct:0};
  bucket.battles.attempts++;bucket.battles.correct+=Number(correct);
  if(correct){
    // A move choice does not demonstrate that the numerical multiplier is known.
    bucket.xp+=10;
    const day=new Date(now).toLocaleDateString('en-CA');if(!bucket.days.includes(day))bucket.days.push(day);
  }else{
    const key=matchupKey(selected.type,q.ds),old=bucket.records[key]||{attempts:0,correct:0,streak:0,due:0,last:0,assisted:0,retained:false,wrongAnswers:{}};
    bucket.records[key]={...old,moveMisses:(old.moveMisses||0)+1,due:now,last:now,lastMistake:{kind:'move',selected:null,betterType:q.a,at:now}};
    bucket.xp+=2;
    const day=new Date(now).toLocaleDateString('en-CA');if(!bucket.days.includes(day))bucket.days.push(day);
  }
  return answer;
}

// Only compare eras where every type in the question exists.
export function otherChartResults(q, era) {
  const results = [];
  for (const other of Object.keys(ERAS)) {
    if (other === era) continue;
    const types = typesFor(other);
    if (!types.includes(q.a) || !q.ds.every(type => types.includes(type))) continue;
    const value = dualEffectiveness(q.a, q.ds, other);
    if (value !== q.value) results.push({era:other, value});
  }
  return results;
}

export function eraCorrection(q, choice, era) {
  const matching = otherChartResults(q, era).filter(result => result.value === choice);
  if (!matching.length) return '';
  const eras = matching.map(result => ERAS[result.era].short).join(' and ');
  return `Your ${multiplier(choice)} answer fits ${eras}. In ${ERAS[era].short}, ${q.a} → ${q.ds.join('/')} is ${multiplier(q.value)}.`;
}

export function mistakeExplanation(q,selected,era){
  const start=eraCorrection(q,selected,era) || `You chose ${multiplier(selected)}. This matchup is ${multiplier(q.value)}.`;
  if(q.ds.length===2){
    const factors=q.ds.map(d=>effectiveness(q.a,d,era));
    const matchups=q.ds.map((d,index)=>`${q.a} → ${d} is ${multiplier(factors[index])}`).join(', ');
    const rule=q.value===0?'A zero factor makes the product zero.':'Multiply the two values.';
    return `${start} Check both defending types. ${matchups}. ${rule}`;
  }
  const [defender]=q.ds;
  const hook=mnemonic(q.a,defender,era);
  if(q.value===0)return `${start} ${defender} is immune to ${q.a} attacks. ${hook}`;
  if(selected!==q.value&&effectiveness(defender,q.a,era)===selected){
    return `${start} ${q.a} attacks ${defender} in this question, so read the matchup in that direction. ${hook}`;
  }
  return `${start} ${hook}`;
}
