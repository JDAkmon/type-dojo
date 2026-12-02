import {BATTLE_SETS} from './battle-data.js';
import {availablePokemon,pokemonTypes} from './pokemon.js';
import {ERAS,typesFor,dualEffectiveness,effectiveness,multiplier,mnemonic} from './data.js';
import {matchupKey} from './matchup.js';

export function buildMoveSession(era,bucket,count=8,random=Math.random){
  const pool=[];
  for(const set of BATTLE_SETS[era])for(const target of availablePokemon(era, set.moves[0].versionGroup)){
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

const chartEras = Object.keys(ERAS);
const chartTypes = Object.fromEntries(chartEras.map(era => [era, typesFor(era)]));

function comparableEras(attack, defenders) {
  return chartEras.filter(era => [attack, ...defenders].every(type => chartTypes[era].includes(type)));
}

export function otherChartResults(q, era) {
  return comparableEras(q.a, q.ds).filter(other => other !== era)
    .map(other => ({era:other, value:dualEffectiveness(q.a, q.ds, other)}))
    .filter(result => result.value !== q.value);
}

function changedRule(attack, defenders, eras, currentEra, choice) {
  const groups = new Map();
  for (const era of eras) {
    const value = dualEffectiveness(attack, defenders, era);
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(era);
  }
  if (groups.size < 2) return null;
  const current = dualEffectiveness(attack, defenders, currentEra);
  const matchesOther = choice !== current && groups.has(choice);
  const names = ids => ids.map(id => ERAS[id].short).join(' and ');
  const values = [...groups].filter(([value]) => !matchesOther || value !== choice)
    .map(([value, ids]) => `${multiplier(value)} in ${names(ids)}`);
  const answer = matchesOther ? `Your ${multiplier(choice)} answer fits ${names(groups.get(choice))}. ` : '';
  const compareEra = matchesOther ? groups.get(choice)[0] : eras.find(id => !groups.get(current).includes(id));
  return {text:`${answer}${attack} → ${defenders.join('/')} deals ${values.join(' and ')}.`, compareEra};
}

// Compare the type labels in the question. A species or a move can have different typing in another game.
export function matchupHistory(q, era, choice) {
  const selected = q.moves?.[choice];
  const attacks = new Set(selected ? [selected.type] : [q.a]);
  if (selected && selected.value !== q.value) attacks.add(q.moves.find(move => move.value === q.value).type);
  const notes = [];
  let compareEra;
  for (const attack of attacks) {
    const eras = comparableEras(attack, q.ds);
    const change = changedRule(attack, q.ds, eras, era, q.moves ? undefined : choice);
    if (change) {
      notes.push(change.text);
      compareEra ??= change.compareEra;
    }
    if (q.ds.length !== 2) continue;
    for (const defender of q.ds) {
      const factors = eras.map(id => effectiveness(attack, defender, id))
        .filter((value, i, values) => i === 0 || value !== values[i - 1]);
      if (factors.length < 2) continue;
      if (change) {
        notes.push(`${attack} → ${defender} changed from ${factors.map(multiplier).join(' to ')}.`);
      } else {
        // An immunity can hide a changed factor while the combined multiplier stays zero.
        const factor = changedRule(attack, [defender], eras, era);
        const total = dualEffectiveness(attack, q.ds, era);
        notes.push(`${factor.text} Against ${q.ds.join('/')}, the total stays ${multiplier(total)}.`);
        compareEra ??= factor.compareEra;
      }
    }
  }
  const involved = new Set([...attacks, ...q.ds]);
  for (let i = 1; i < chartEras.length; i++) {
    const id = chartEras[i], previous = chartEras[i - 1];
    const debuts = [...involved].filter(type => chartTypes[id].includes(type) && !chartTypes[previous].includes(type));
    if (!debuts.length) continue;
    const introduced = id === '2' ? 'Gen II' : 'Gen VI';
    notes.push(`${debuts.join(' and ')} joined the chart in ${introduced}.`);
    compareEra ??= previous;
  }
  return notes.length ? {text:notes.join(' '), compareEra} : null;
}

export function mistakeExplanation(q,selected,era){
  const start=`You chose ${multiplier(selected)}. This matchup is ${multiplier(q.value)}.`;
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
