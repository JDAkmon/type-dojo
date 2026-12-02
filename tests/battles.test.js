import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BATTLE_SETS} from '../src/battle-data.js';
import {buildMoveSession,recordMoveChoice,mistakeExplanation,matchupHistory} from '../src/battles.js';
import {byId,availablePokemon,pokemonTypes} from '../src/pokemon.js';
import {makeSession, restoreSession} from '../src/session.js';
import {dualEffectiveness,typesFor} from '../src/data.js';
import {freshState,validateState,mastered,buildStudySession,stats} from '../src/progress.js';
const evidence=JSON.parse(readFileSync(new URL('../assets/data/move-evidence.json',import.meta.url),'utf8'));

test('Every battle move fits the exact evolution and named game, with historical move types',()=>{
  for(const [era,sets] of Object.entries(BATTLE_SETS))for(const set of sets){
    assert.ok(availablePokemon(era,set.moves[0].versionGroup).some(p=>p.id===set.pokemonId));
    assert.equal(byId(set.pokemonId).name,set.pokemonName);
    assert.ok(set.moves.length>=3&&set.moves.length<=4);
    assert.equal(new Set(set.moves.map(m=>m.type)).size,set.moves.length);
    for(const m of set.moves){
      const learned=evidence.pokemon[set.pokemonId].moves.find(x=>x.slug===m.slug);
      assert.ok(learned.details.some(d=>d.versionGroup===m.versionGroup&&d.method===m.method&&d.level===m.level));
      const info=evidence.moves[m.slug],gen=evidence.versionGroups[m.versionGroup].generation;
      assert.ok(era==='1'?gen===1:era==='2'?gen>=2&&gen<=5:gen>=6);
      assert.notEqual(info.damageClass,'status');assert.ok(info.power>0);
      assert.ok(!['dragon-rage','night-shade','seismic-toss','sonic-boom','super-fang','endeavor'].includes(m.slug));
      const historic=[...info.pastTypes].sort((a,b)=>a.generation-b.generation).find(p=>gen<p.generation);
      assert.equal(m.type.toLowerCase(),historic?.type||info.type);assert.ok(typesFor(era).includes(m.type));
      assert.equal(m.pokemonId,set.pokemonId);assert.equal(m.game,set.game);
    }
  }
  assert.ok(BATTLE_SETS['1'].find(s=>s.pokemonId===7).moves.every(m=>m.type!=='Dark'));
  assert.equal(evidence.moves.bite.pastTypes.find(t=>t.generation===2).type,'normal');
});

test('Eight diverse battles per era have exact defender typing and meaningful choices without duplicates',()=>{
  for(const era of ['1','2','6'])for(const seed of [.1,.5,.9]){
    const qs=buildMoveSession(era,freshState().eras[era],8,()=>seed);
    assert.equal(qs.length,8);assert.equal(new Set(qs.map(q=>q.pokemonId+'>'+q.targetId)).size,8);
    assert.ok(new Set(qs.map(q=>q.pokemonId)).size>=5);
    for(const q of qs){assert.deepEqual(q.ds,pokemonTypes(byId(q.targetId),era));assert.equal(q.value,Math.max(...q.moves.map(m=>m.value)));assert.ok(q.moves.some(m=>m.value<q.value));for(const m of q.moves)assert.equal(m.value,dualEffectiveness(m.type,q.ds,era));}
  }
});

test('Tied best moves count equally and move choice never grants multiplier mastery or alters its accuracy',()=>{
  const s=freshState(),b=s.eras['6'];
  const qs=buildMoveSession('6',b,10000,()=>.5),q=qs.find(q=>q.moves.filter(m=>m.value===q.value).length>1);
  assert.ok(q);
  for(let i=0;i<q.moves.length;i++)if(q.moves[i].value===q.value)assert.equal(recordMoveChoice(b,q,i,1000+i).correct,true);
  assert.equal(Object.keys(b.records).length,0);assert.equal(b.battles.correct,b.battles.attempts);
  const wrong=q.moves.findIndex(m=>m.value<q.value);assert.equal(recordMoveChoice(b,q,wrong,2000).correct,false);
  assert.equal(stats(b,'6').attempted,0);assert.equal(b.battles.attempts,b.battles.correct+1);
  const [key,r]=Object.entries(b.records)[0];assert.equal(r.lastMistake.kind,'move');assert.equal(mastered(r),false);
  assert.ok(buildStudySession('6',b,6,()=>.5,2001).some(q=>q.key===key));
  assert.deepEqual(validateState(s),s);
  assert.equal(s.eras['1'].battles.attempts,0);
});

test('Move choices and saves use Alolan Geodude across chart eras and keep the attacker’s verified moves',()=>{
  for(const era of ['1','2','6']){
    const pool=buildMoveSession(era,freshState().eras[era],10000,()=>.5);
    const q=pool.find(q=>q.targetId===10109);
    assert.ok(q,era);
    assert.deepEqual(new Set(q.ds),new Set(['Rock','Electric']));
    const round=makeSession('moves',era,[q]);
    const resumed=restoreSession(round).questions[0];
    assert.equal(byId(resumed.targetId).name,'Alolan Geodude');
    assert.deepEqual(resumed.moves,q.moves);
    assert.equal(resumed.value,q.value);
    const wrongForm={...q,targetId:74};
    assert.throws(()=>restoreSession(makeSession('moves',era,[wrongForm])),/Invalid move battle/);
  }
});

test('Immunity feedback distinguishes a single defender type from two factors',()=>{
  const single=mistakeExplanation({a:'Electric',ds:['Ground'],value:0},2,'6');
  assert.match(single,/Ground is immune to Electric attacks/);
  assert.doesNotMatch(single,/other type|both defending types/);
  const dual=mistakeExplanation({a:'Electric',ds:['Water','Ground'],value:0},2,'6');
  assert.match(dual,/Electric → Water is 2×, Electric → Ground is 0×/);
  assert.match(dual,/A zero factor makes the product zero/);
});

test('Regular feedback teaches chart changes on correct, wrong, and other-era answers',()=>{
  const q={a:'Ghost',ds:['Psychic'],value:2};
  for(const choice of [2,1]){
    const {text,compareEra}=matchupHistory(q,'6',choice);
    assert.match(text,/Ghost → Psychic deals 0× in Gen I and 2× in Gen II–V and Gen VI\+/);
    assert.equal(compareEra,'1');
  }
  assert.match(matchupHistory(q,'6',0).text,/Your 0× answer fits Gen I/);
  assert.equal(matchupHistory({a:'Water',ds:['Fire'],value:2},'6',1),null);
  const steel=matchupHistory({a:'Ghost',ds:['Steel'],value:.5},'2',1);
  assert.match(steel.text,/Your 1× answer fits Gen VI\+/);
  assert.match(steel.text,/Ghost → Steel deals ½× in Gen II–V/);
  assert.equal(steel.compareEra,'6');
});

test('Type debuts explain unavailable charts without assigning an earlier multiplier',()=>{
  const {text,compareEra}=matchupHistory({a:'Fairy',ds:['Dragon'],value:2},'6',2);
  assert.equal(text,'Fairy joined the chart in Gen VI.');
  assert.equal(compareEra,'2');
  const dual=matchupHistory({a:'Dark',ds:['Steel','Dark'],value:.5},'6',.5);
  assert.match(dual.text,/¼× in Gen II–V and ½× in Gen VI\+/);
  assert.match(dual.text,/Dark and Steel joined the chart in Gen II/);
  assert.equal(dual.compareEra,'2');
});

test('Dual histories distinguish the total multiplier from a factor masked by immunity',()=>{
  const total=matchupHistory({a:'Ice',ds:['Fire','Flying'],value:1},'6',1);
  assert.match(total.text,/Ice → Fire\/Flying deals 2× in Gen I and 1× in Gen II–V and Gen VI\+/);
  assert.match(total.text,/Ice → Fire changed from 1× to ½×/);
  assert.doesNotMatch(total.text,/Ice → Flying changed/);
  const immune=matchupHistory({a:'Ghost',ds:['Normal','Psychic'],value:0},'6',0);
  assert.match(immune.text,/Ghost → Psychic deals 0× in Gen I and 2× in Gen II–V and Gen VI\+/);
  assert.match(immune.text,/Against Normal\/Psychic, the total stays 0×/);
  assert.equal(immune.compareEra,'1');
  const modern=matchupHistory({a:'Ghost',ds:['Fairy','Psychic'],value:2},'6',2);
  assert.equal(modern.text,'Fairy joined the chart in Gen VI.');
});

test('Move feedback compares the chosen type and the displayed best type, including shuffled ties',()=>{
  const q={a:'Water',ds:['Fire','Flying'],value:2,moves:[
    {type:'Water',value:2},{type:'Ice',value:1},{type:'Ground',value:0}
  ]};
  assert.match(matchupHistory(q,'6',1).text,/Ice → Fire\/Flying deals 2× in Gen I/);
  assert.equal(matchupHistory(q,'6',0),null);
  const tied={a:'Bug',ds:['Psychic'],value:2,moves:[
    {type:'Ghost',value:2},{type:'Bug',value:2},{type:'Water',value:1}
  ]};
  assert.match(matchupHistory(tied,'6',2).text,/Ghost → Psychic/);
  assert.equal(matchupHistory(tied,'6',1),null);
});
