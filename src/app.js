import {dayKey,dailyShare,evolutionStage,evolvedBuddy,EVOLUTIONS} from './journey.js';
import {loadProgress,saveProgress,saveCheckpoint,recoveryFiles,ERA_TRAINER_KEY} from './storage.js';
import {SESSION_KEY,READING_KEY,makeSession,makeDailySession,makeMissedRetake,restoreSession,resumeStudySession,finalizeSession,stepLessonReview,canRetry,
  makeQuickSession,advanceQuickSession,finishQuickSession,quickTotals} from './session.js';
import {captureCheckpoint,prepareCheckpoint} from './course-checkpoint.js';
import {showCheckpointDialog} from './checkpoint-dialog.js';
import {captureTrainingSnapshot} from './training-snapshot.js';
import {typeMatrix, lessonTypeChart, factorExpression} from './type-chart.js';
import {createEraTrainer, restoreEraTrainer, updateEraTrainer, renderEraTrainer} from './era-trainer-view.js';
import { typeSymbolBadge, typeSymbolUrl, typeText } from './type-text.js';
import { recallClue } from './clues.js';
import { mountAdPlacement } from './ads.js';
import { buildMoveSession,recordMoveChoice,evaluateMoveChoice,mistakeExplanation,matchupHistory } from './battles.js';
import { matchupKey } from './matchup.js';
import { createSoundPlayer } from './sound.js';
import { moveExample } from './move-examples.js';
import { POKEMON,BUDDIES,pokemonTypes,pokemonForTypes,representative,byId,spriteUrl } from './pokemon.js';
import { TYPES,COLORS,ERAS,typesFor,effectiveness,dualEffectiveness,LABELS,multiplier,mnemonic,pairsFor,LESSONS,LESSON_RECALL_PAIRS } from './data.js';
import { STORAGE_KEY,freshState,mastered,due,recordAnswer,stats,lessonQuestions,buildSession,validateState,resetProgress,restoreProgress,validateResetBackup,courseStatus,passedLessonSets,studiedMatchups,studyPlan,buildStudySession,CHALLENGE_PASS } from './progress.js';
import {chapterSets, dualApplicationSets} from './curriculum.js';

const paths={volume:'m3 9 4 0 5-4v14l-5-4H3V9Zm12-1c3 2 3 6 0 8m3-11c5 4 5 10 0 14',mute:'m3 9 4 0 5-4v14l-5-4H3V9Zm13 0 5 6m0-6-5 6',restart:'M4 10a8 8 0 1 1 1 8M4 4v6h6',home:'M3 10 12 3l9 7v10H3V10Zm6 10v-7h6v7',book:'M12 5v15M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2V4Z',swords:'m4 3 15 15M3 4l3 6 4-4-6-3Zm14 14 4 4m-3-1 3-3M20 3 5 18m16-14-3 6-4-4 6-3ZM7 17l-4 4m1-3 3 3',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',chart:'M4 20V4m0 16h17M8 16v-4m5 4V8m5 8V5',arrow:'M4 12h16m-6-6 6 6-6 6',chevron:'m9 5 7 7-7 7',check:'m5 12 4 4L19 6',spark:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z',clock:'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',bolt:'m13 2-9 12h7l-1 8 10-13h-7l1-7Z',target:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-4 0a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-6-2v4m-2-2h4',trophy:'M8 3h8v8a4 4 0 0 1-8 0V3Zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 3v6m-4 0h8',download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',upload:'M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4',search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-1 5 6 6',heart:'M12 21 3 12C-2 6 6-1 12 6c6-7 14 0 9 6l-9 9Z',info:'M12 11v6m0-10v.1M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',close:'m6 6 12 12M6 18 18 6',leaf:'M20 3c-12-2-19 9-12 14s13-2 12-14ZM5 21 16 8',flame:'M12 2c2 6 8 8 8 14a8 8 0 0 1-16 0c0-3 2-5 4-7 0 4 2 5 3 4 2-2 2-6 1-11Z',drop:'M12 2C9 7 4 12 4 16a8 8 0 0 0 16 0c0-4-5-9-8-14Z',shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z',mountain:'m2 20 7-14 5 8 3-5 5 11H2Zm4-8 3 2 3-3',moon:'M20 16A9 9 0 0 1 8 4a9 9 0 1 0 12 12Z',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2',wing:'M3 19c0-12 12-16 18-16-1 8-6 17-18 16Zm1-1L17 7M8 10l1 4m4-7 1 3',bug:'M8 8h8v8a4 4 0 0 1-8 0V8ZM9 8V5h6v3m-7 3H4m12 0h4m-12 4H3m13 0h5m-12 5-3 2m10-2 3 2M9 5 7 2m8 3 2-3',ghost:'M4 21V10a8 8 0 0 1 16 0v11l-4-3-4 3-4-3-4 3ZM9 10v2m6-2v2',snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',diamond:'m12 2 10 10-10 10L2 12 12 2Z',flower:'M12 9c-7-12-14 2-3 3-12 7 2 14 3 3 7 12 14-2 3-3 12-7-2-14-3-3Z'};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.spark}"/></svg>`;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const typeIcon=(t,era=state.era)=>{const p=byId(moveExample(t,era)?.pokemonId)||representative(t,era);return `<span class="type-sprite-frame" aria-hidden="true"><img class="type-sprite" src="${spriteUrl(p,false)}" alt="" width="48" height="48" draggable="false"></span>`;};
const badge=(t,big=false,era=state.era)=>`<span class="type-badge ${big?'large':''}" style="--type:${COLORS[t]}">${typeIcon(t,era)}${t}</span>`;
function pokemonTypeBadges(types, large = false) {
  if (types.length === 1) return badge(types[0], large);
  return types.map(type => typeSymbolBadge(type, large)).join(' ');
}
const orb=t=>`<span class="type-orb" style="--type:${COLORS[t]}">${typeIcon(t)}</span>`;

const updateAdPlacement=mountAdPlacement(document,window);
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
let settings={buddy:25,motion:true,sound:true,volume:25,battleEffects:true};
try { const saved=JSON.parse(localStorage.getItem('type-dojo-settings-v1')); if(saved){settings.buddy=BUDDIES.includes(saved.buddy)?saved.buddy:25;settings.motion=saved.motion!==false;settings.sound=saved.sound!==false;settings.battleEffects=saved.battleEffects!==false;settings.volume=Number.isFinite(saved.volume)?Math.max(0,Math.min(100,saved.volume)):25;} } catch {}
const sounds=createSoundPlayer();
sounds.configure({enabled:settings.sound,volume:settings.volume,battleEffects:settings.battleEffects});
const soundOn=()=>settings.sound&&settings.volume>0;
const soundControl=()=>`<div class="sound-control-group"><button id="sound-toggle" class="sound-toggle" data-action="sound-toggle" aria-pressed="${soundOn()}" aria-label="${soundOn()?'Mute gentle sounds':'Enable gentle sounds'}">${icon(soundOn()?'volume':'mute')}<span>Sound ${soundOn()?'on':'off'}</span></button><button class="sound-settings-button" data-action="sound-settings" aria-label="Sound settings" title="Sound settings">${icon('chevron')}</button></div>`;
function refreshSoundControl(){
  const group = document.querySelector('.sound-control-group');
  if (!group) return;
  const action = group.contains(document.activeElement) ? document.activeElement.dataset.action : null;
  group.outerHTML = soundControl();
  if (action) document.querySelector(`[data-action="${action}"]`)?.focus({preventScroll:true});
}
const buddy=()=>evolvedBuddy(settings.buddy,bucket())||byId(settings.buddy);
const animationEnabled=()=>settings.motion&&!motionPreference.matches;
function saveSettings(){try{localStorage.setItem('type-dojo-settings-v1',JSON.stringify(settings));}catch{toast('Your preferences apply for this visit; this browser could not save them.');}}
function sprite(p,cls='',alt=null){
  p=typeof p==='number'?byId(p):p;
  if(!p)return '';
  const animate=animationEnabled() && !p.stillOnly;
  return `<img class="pokemon-sprite ${animate?'animated':'still'} ${cls}" src="${spriteUrl(p,animate)}" width="96" height="96" alt="${esc(alt===null?p.name:alt)}" draggable="false">`;
}
function buddyPicker(){return `<div class="buddy-picker"><span>CHOOSE YOUR STUDY BUDDY</span><div>${BUDDIES.map(id=>`<button class="buddy-choice ${settings.buddy===id?'chosen':''}" data-buddy="${id}" aria-label="Choose ${byId(id).name} as your study buddy" aria-pressed="${settings.buddy===id}">${sprite(id,'','')}<span>${byId(id).name}</span>${settings.buddy===id?icon('check'):''}</button>`).join('')}</div></div>`;}
function typeCast(types,cls=''){return `<div class="pokemon-cast ${cls}">${types.filter(t=>typesFor(state.era).includes(t)).map(t=>{const p=representative(t,state.era);return `<div class="cast-member" style="--type:${COLORS[t]}">${sprite(p,'','')}<span>${p.name}</span><div class="cast-types">${pokemonTypeBadges(pokemonTypes(p,state.era))}</div></div>`;}).join('')}</div>`;}
const dojoTargetArt = new URL('../assets/dojo-target.png', import.meta.url).href;
function dojoTarget(types) {
  const emblems = types.map(type => `<img class="dojo-target-emblem" data-type="${type}" src="${typeSymbolUrl(type)}" width="18" height="18" alt="">`).join('');
  return `<span class="dojo-target" aria-hidden="true">
    <img class="dojo-target-art" src="${dojoTargetArt}" width="112" height="112" alt="">
    <span class="dojo-target-plaque">${emblems}</span>
  </span>`;
}
function battleActor(types, pokemon, attacking = false) {
  const portrait = pokemon ? sprite(pokemon, '', '') : dojoTarget(types);
  return `<div class="battle-actor ${attacking ? 'attacker' : 'defender'}" style="--type:${COLORS[types[0]]}">
    <span class="battle-platform"></span>${portrait}<span class="actor-name">${pokemon?.name ?? 'Type-only target'}</span>
  </div>`;
}
function battleDefender(types, pokemon, label = 'DEFENDING TARGET') {
  const badges = types.map(type => typeSymbolBadge(type, true)).join(' ');
  return `<div><span class="small eyebrow">${label}</span>${battleActor(types, pokemon)}
    <span class="battle-move-name battle-target-label">${types.length === 1 ? 'Defending type' : 'Defending types'}</span>
    <div>${badges}</div></div>`;
}
function typeSpotlight(type){const p=representative(type,state.era);return `<div class="pokemon-spotlight" style="--type:${COLORS[type]}"><div class="spotlight-sprite">${sprite(p,'','')}</div><div><span class="eyebrow">MEET THE TYPE</span><h3>${p.name}</h3><p>A familiar face for ${typeText(type)}. ${pokemonTypes(p,state.era).length>1?'This Pokémon has two types—both matter in a real battle.':'A single-type example to make the matchup stick.'}</p><div>${pokemonTypeBadges(pokemonTypes(p,state.era))}</div></div><span class="dex-number">#${String(p.nationalDex ?? p.id).padStart(3,'0')}</span></div>`;}

let storageOK=true,state=freshState(),unreadableRaw=null;
try {state=loadProgress(localStorage);} catch {storageOK=false;try{unreadableRaw=localStorage.getItem(STORAGE_KEY);}catch{}}
function recoveryNotice(){
  let copies=[];try{copies=recoveryFiles(localStorage);}catch{}
  return copies.length||unreadableRaw?'<div class="notice recovery-notice" role="status">A saved progress file could not be read. Your original data has been kept for recovery. <button class="text-button" data-action="recover-save">Download original save</button></div>':'';
}
const pageTitles = {home:'Overview', learn:'Ground Zero', practice:'Practice arena', library:'Type library', chart:'Matchup chart', generations:'Generation differences', progress:'My progress'};
const isCourseReference = route => route === 'chart' || route === 'generations';
function routeForHash(hash) {
  const route = hash.slice(1) || 'home';
  return Object.hasOwn(pageTitles, route) ? route : null;
}
function gameRulesControl() {
  const option = era => `<option value="${era}" ${state.era === era ? 'selected' : ''}>${ERAS[era].name}</option>`;
  return `<div class="game-rules-picker">
    <select id="era" aria-label="Game generation">
      <optgroup label="Before Generation VI">${option('1')}${option('2')}</optgroup>
      <optgroup label="Generation VI and later">${option('6')}</optgroup>
    </select>
    <a href="#generations" data-nav="generations" ${view === 'generations' ? 'aria-current="page"' : ''}>Compare generations</a>
  </div>`;
}
let view = routeForHash(location.hash) ?? 'home';
let resetBackup=null;
try{const raw=localStorage.getItem('type-dojo-reset-backup-v1');if(raw)resetBackup=validateResetBackup(JSON.parse(raw));}catch{}
let session=null,lessonId=null,libraryType='Water',librarySearch='',libraryFilter='all';
try {
  const raw=sessionStorage.getItem(SESSION_KEY);
  if(raw&&raw.length<=2000000&&(view==='practice'||isCourseReference(view))){
    const restored = restoreSession(JSON.parse(raw));
    if (view === 'practice' || restored.lesson || restored.originalRound?.lesson) {
      state.era = restored.era;
      session = storageOK ? resumeStudySession(restored, state.eras[restored.era]) : restored;
      lessonId = restored.originalRound?.lesson ?? restored.lesson;
      if (!session) {
        const questions = buildStudySession(restored.era, state.eras[restored.era]);
        if (questions.length) session = makeSession('focus', restored.era, questions);
        else {
          lessonId = LESSONS[0].id;
          view = 'learn';
          history.replaceState(null, '', '#learn');
        }
      }
    }
  }
  if (!session && !lessonId && (view === 'learn' || isCourseReference(view))) {
    const reading = JSON.parse(sessionStorage.getItem(READING_KEY));
    if (reading && typeof reading.era === 'string' && Object.hasOwn(ERAS,reading.era)) {
      const course = courseStatus(state.eras[reading.era],reading.era);
      if (course.available.some(lesson => lesson.id === reading.lesson) || reading.lesson === 'graduation') {
        lessonId = reading.lesson === 'graduation' && !course.graduated ? course.next.id : reading.lesson;
        state.era = reading.era;
      }
    }
  }
}catch{session=null;}
const bucket=()=>state.eras[state.era];
function syncProgress(){
  if(!storageOK)return;
  try{const era=state.era;state=loadProgress(localStorage);state.era=era;}catch{storageOK=false;}
}
function persistSession(){
  try {
    if (session) sessionStorage.setItem(SESSION_KEY,JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
    if (!session && lessonId && (view === 'learn' || isCourseReference(view))) {
      sessionStorage.setItem(READING_KEY,JSON.stringify({era:state.era,lesson:lessonId}));
    } else sessionStorage.removeItem(READING_KEY);
  } catch {}
}
function save(){const previousStage=bucket().buddyStage||0;bucket().buddyStage=evolutionStage(bucket());if(bucket().buddyStage>previousStage&&EVOLUTIONS[settings.buddy]){sounds.play('badge');toast(`${buddy().name} unlocked! Your study buddy evolved.`);}try{saveProgress(localStorage,state);storageOK=true;}catch{storageOK=false;toast('Your browser could not save progress. Export a backup to keep it.');}persistSession();}
function toast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),4500);}
function metric(label,value,sub,symbol){return `<div class="metric"><div class="metric-icon">${icon(symbol)}</div><div><span class="metric-label">${label}</span><div class="metric-number">${value}</div><span class="muted small">${sub}</span></div></div>`;}
function artwork(){return `<div class="hero-world"><div class="route-scene" role="img" aria-label="A pixel-art Pokémon training meadow with Bulbasaur, Charmander, Squirtle, Snorlax, and your study buddy ${buddy().name}"><span class="route-sign">${icon('leaf')} ROUTE 01 <small>THE TRAINING MEADOW</small></span><span class="field-pokemon field-bulbasaur">${sprite(1,'','')}</span><span class="field-pokemon field-charmander">${sprite(4,'','')}</span><span class="field-pokemon field-squirtle">${sprite(7,'','')}</span><span class="field-pokemon field-snorlax">${sprite(143,'','')}</span><span class="field-pokemon field-buddy">${sprite(buddy(),'','')}<span class="buddy-nameplate">${buddy().name} is cheering you on!</span></span><span class="scene-spark spark-one">✦</span><span class="scene-spark spark-two">✦</span><span class="scene-caption">NEW TRAINER? THIS IS YOUR STARTING TOWN.</span></div></div>`;}

function trainerPanel(s) { return `<div class="sidebar-bottom"><div class="trainer-card"><span class="avatar buddy-avatar">${sprite(buddy(),'','')}</span><div><b>${s.xp>=1500?'Type ace':s.xp>=500?'Rising trainer':'Fresh trainer'}</b><small>${s.xp} XP · ${ERAS[state.era].short}</small></div>${icon('spark')}</div><div class="buddy-dialogue"><b>${buddy().name} used Encouragement!</b><p>One matchup at a time.<br>You’ve got this, trainer.</p></div>${storageOK ? '<span class="local-dot">Progress saved on this device</span>' : ''}</div>`; }
function shell(content){const s=stats(bucket(),state.era);return `<aside class="sidebar"><a class="brand" href="#home" data-nav="home"><span class="brand-mark"><span></span></span><span>type<span class="brand-light">dojo</span><small>POKÉMON TRAINER HQ</small></span></a><div class="nav-label">YOUR TRAINING SPACE</div><nav aria-label="Main navigation">${[['home','home','Overview'],['learn','book','Ground Zero'],['practice','swords','Practice arena'],['library','grid','Type library'],['chart','target','Matchup chart'],['progress','chart','My progress']].map(([id,i,label])=>`<a href="#${id}" data-nav="${id}" class="nav-item ${view===id?'active':''}" ${view===id?'aria-current="page"':''}>${icon(i)}<span>${label}</span>${id==='practice'&&s.due?`<span class="nav-count">${s.due}</span>`:''}</a>`).join('')}</nav>${trainerPanel(s)}</aside><div class="workspace"><header class="topbar"><span class="breadcrumb">Your dojo <span>/</span> ${pageTitles[view]}</span><div class="topbar-right"><label class="era-label" for="era">GAME RULES</label>${gameRulesControl()}${soundControl()}<button class="motion-control" data-action="motion" aria-label="${animationEnabled()?'Pause sprite animation':'Play sprite animation'}" title="${motionPreference.matches?'Animations follow your reduced-motion setting':animationEnabled()?'Pause sprite animation':'Play sprite animation'}" ${motionPreference.matches?'disabled':''}>${icon(animationEnabled()?'sun':'moon')}</button><button id="checkpoint" class="save-menu-button" type="button" data-action="checkpoint" aria-haspopup="dialog">Checkpoint</button><button id="save-menu" class="save-menu-button" type="button" data-action="save-menu" aria-haspopup="dialog">Save</button><span class="mini-avatar buddy-avatar">${sprite(buddy(),'','')}</span></div></header><main id="main" tabindex="-1">${recoveryNotice()}${!storageOK?'<div class="notice">Progress storage is unavailable or an old save could not be read. You can use Export backup in My progress to keep this session.</div>':''}${content}<footer><span>An unofficial Pokémon learning adventure. Sprites via PokéAPI. <a href="./guides/index.html">Learning guides</a> · <a href="./about.html" target="_blank" rel="noopener">About &amp; contact</a> · <a href="./privacy.html" target="_blank" rel="noopener">Privacy</a></span><span>${ERAS[state.era].short} · Main-series type rules <button class="text-button" data-action="sources">Sources & scope ${icon('info')}</button></span></footer></main></div>`;}
function heading(kicker,title,description,extra=''){return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${typeText(description)}</p></div>${extra}</div>`;}
function modeCard(id,symbol,title,description,tag=''){const partner=({attack:25,defense:143,immunity:94,dual:149,review:63,challenge:448})[id];return `<button class="mode-card" data-mode="${id}"><span class="mode-pokemon ${id}">${sprite(partner,'','')}</span><span class="mode-copy"><b>${title}</b><span>${description}</span></span>${tag?`<span class="pill">${tag}</span>`:icon('arrow')}</button>`;}
function quickPracticeButton() {
  return `<button class="primary quick-practice-button" data-action="quick-practice">${icon('bolt')} Quick Practice ${icon('arrow')}</button>`;
}
function home(){const s=stats(bucket(),state.era),course=courseStatus(bucket(),state.era),available=course.available,next=course.next,percent=Math.floor(s.mastered*100/s.total);
  return `<section class="hero pokemon-hero quick-home" aria-labelledby="home-title">
    <div class="hero-copy">
      <h1 id="home-title">Pokémon type <em>practice</em></h1>
      <p>Pick the damage multiplier. Get it right and the next matchup appears. Miss one and you’ll see why, then try it again later.</p>
      <div class="quick-home-actions">${quickPracticeButton()}
        <button class="secondary" data-action="continue">${icon('book')} ${course.graduated?'Meet your Type Hero challenge':bucket().lessons.length?'Continue Ground Zero':'Start from Ground Zero'}</button>
      </div>
      ${buddyPicker()}${evolutionCard()}<div class="journey-controls"><button class="text-button" data-action="restart-journey">${icon('restart')} Restart journey</button>${resetBackup?'<button class="text-button" data-action="undo-reset">Undo last reset</button>':''}<span>${ERAS[state.era].short} · ${storageOK ? 'Saved on this device' : 'In memory only'}</span></div></div>${artwork()}</section><section class="reading-callout"><h2>Learning guides</h2><p>Build a practice routine, make a memory hook, or look up a game rule.</p>${learningGuideLinks(true)}</section>${dailyCard()}<section class="metrics" aria-label="Training statistics">${metric('Matchups mastered',`${s.mastered}<span> / ${s.total}</span>`,'3 in a row, including delayed recall','target')}${metric('Practice accuracy',s.attempted?`${s.accuracy}<span>%</span>`:'—',s.attempted?`${s.attempted} questions answered`:'Your first answer starts this','bolt')}${metric('Ready for review',s.due,'Missed or due for a refresh','clock')}${metric('Training days',bucket().days.length,'Every little session counts','leaf')}</section>${course.graduated?graduationCard():''}${studyGuide()}<div class="section-heading"><div><h2>Find your next aha moment</h2><p>A starting point for every kind of trainer.</p></div><button class="text-button" data-nav="practice">Explore the arena ${icon('arrow')}</button></div><div class="training-cards"><button class="training-card starter" data-nav="learn"><div class="card-top"><span class="mode-icon">${icon('leaf')}</span><span class="pill">BEGINNER FRIENDLY</span></div><div class="card-pokemon-scene starter-scene">${sprite(1,'','')}${sprite(4,'','')}${sprite(7,'','')}</div><h3>Ground Zero</h3><p>Never learned the types? Start with three familiar faces and build from there.</p><div class="card-bottom"><span>${course.completed.length} / ${available.length} lessons complete</span>${icon('arrow')}</div></button><button class="training-card" data-mode="attack"><div class="card-top"><span class="mode-icon pink">${icon('swords')}</span><span class="pill">BUILD YOUR INSTINCTS</span></div><div class="card-pokemon-scene battle-card-scene">${sprite(25,'','')}<span>VS</span>${sprite(130,'','')}</div><h3>Matchup practice</h3><p>Call the damage. Get a memory hook. Make the tricky matchups feel familiar.</p><div class="card-bottom"><span>10 questions · No time pressure</span>${icon('arrow')}</div></button><button class="training-card" data-mode="review"><div class="card-top"><span class="mode-icon gold">${icon('clock')}</span><span class="pill">MADE FOR YOU</span></div><div class="card-pokemon-scene review-scene">${sprite(63,'','')}<span class="memory-stars">✦ &nbsp; ✧</span></div><h3>Refresh & remember</h3><p>Turn “I always forget that one” into “I’ve got this.” Revisit what needs a little love.</p><div class="card-bottom"><span>${s.due?s.due+' matchups ready':'Your review queue starts as you practice'}</span>${icon('arrow')}</div></button></div><div class="home-bottom"><section class="memory-card"><span class="eyebrow">${icon('spark')} MAKE IT STICK</span><div class="memory-sprite-duel">${sprite(7,'','')}<span class="water-splash">${icon('drop')}${icon('arrow')}</span>${sprite(4,'','')}</div><div class="memory-inner"><div>${badge('Water')}${icon('arrow')}${badge('Fire')}</div><blockquote>${typeText('“Water puts out fire.”')}</blockquote><p>${typeText('That’s why a Water-type move is super effective against a Fire-type Pokémon. A simple picture beats a wall of numbers.')}</p></div><button class="text-button" data-nav="library">Explore memory hooks ${icon('arrow')}</button></section><section class="journey-card"><div class="section-heading"><h3>Your path to type hero</h3><span class="purple-text">${percent}% mastered</span></div><div class="progress-track"><span style="width:${percent}%"></span></div><div class="journey-step"><span class="step-number">1</span><div><b>Build your foundation</b><small>${course.graduated?'All Ground Zero chapters complete':'Next up: '+next.title}</small></div>${icon('chevron')}</div><div class="journey-step"><span class="step-number muted-step">2</span><div><b>Make it second nature</b><small>Practice every advantage, resistance & immunity</small></div></div><div class="journey-step"><span class="step-number muted-step">3</span><div><b>Think like a type hero</b><small>Master dual types & take the final challenge</small></div></div></section></div>`;}

function learningGuideLinks(includeIndex = false) {
  return `<nav class="study-guide-links" aria-label="Learning guides">
    <a href="./guides/how-to-learn.html">${icon('book')} How to learn matchups</a>
    <a href="./guides/mnemonics.html">${icon('spark')} How to use mnemonics</a>
    ${includeIndex ? '<a href="./guides/index.html">Explore all learning guides →</a>' : ''}
  </nav>`;
}
function studyGuide() {
  const {priorities, mistakes, size} = studyPlan(state.era, bucket());
  const tricky = priorities.some(p => p.misses || p.hints);
  const title = !size ? 'Your personal study plan' : tricky ? 'Your trickiest types' : 'Keep your matchups fresh';
  const description = size
    ? 'Practice matchups you’ve answered or covered in a completed lesson in this era.'
    : 'Start with Fire, Water, and Grass. Your answers will show which matchups to practice here.';
  const cards = priorities.map((p, i) => {
    const reason = p.reason === 'misses' ? p.misses+' '+(p.misses===1?'miss':'misses')+' on matchups still being learned'
      : p.reason === 'hints' ? p.hints+' '+(p.hints===1?'hint':'hints')+' used while learning'
      : p.reason === 'review' ? p.review+' '+(p.review===1?'matchup':'matchups')+' ready for review'
      : p.learning+' '+(p.learning===1?'matchup':'matchups')+' building confidence';
    return `<article class="priority-card" style="--type:${COLORS[p.type]}"><span class="priority-rank">${i+1}</span>${sprite(representative(p.type,state.era),'priority-pokemon','')}<div>${badge(p.type,true)}<p>${reason}</p></div></article>`;
  });
  return `<section class="study-plan" aria-labelledby="study-plan-title">
      <div class="study-plan-heading"><div><span class="eyebrow">A LITTLE FOCUS GOES A LONG WAY · ${ERAS[state.era].short}</span><h2 id="study-plan-title">${title}</h2>${cards.length ? `<p>${description}</p>` : ''}</div>
      ${size ? `<span class="study-time">${icon('clock')} ${size} ${size === 1 ? 'question' : 'questions'}</span>` : ''}
    </div>
    ${cards.length ? `<div class="priority-grid">${cards.join('')}</div>` : `<div class="study-empty">${sprite(buddy(),'','')}<p>${description}</p></div>`}
    ${mistakes.length ? `<div class="specific-mistakes"><b>Matchups to untangle</b>${mistakes.map(q=>`<p>${esc(q.a)} → ${esc(q.ds.join(' / '))}<small>${q.record.lastMistake.kind==='move'?'A move with a better advantage was available':q.record.lastMistake.selected == null ? 'Review this matchup' : 'You previously chose '+multiplier(q.record.lastMistake.selected)}</small></p>`).join('')}</div>` : ''}
    <div class="study-plan-actions">${studyButton(size, 'primary', 'Practice my study plan')}</div>
  </section>`;
}

function studyButton(questionCount, style, label) {
  return questionCount > 0
    ? `<button class="${style}" data-mode="focus">${label}</button>`
    : `<button class="${style}" data-lesson="${LESSONS[0].id}">Start the first lesson</button>`;
}
function graduationCard(){
  const course=courseStatus(bucket(),state.era),challenge=bucket().challenge,earned=challenge?.passedAt!=null;
  return `<section class="graduation-card ${earned?'badge-earned':''}" aria-label="Ground Zero graduation"><div class="graduation-pokemon">${sprite(149,'','')}${icon('trophy')}</div><div><span class="eyebrow">${earned?'TYPE HERO BADGE EARNED':'GROUND ZERO GRADUATE'}</span><h2>${earned?'You’ve earned your trainer stripes.':'Your foundation is complete!'}</h2><p>${course.completed.length} / ${course.available.length} chapters complete in ${ERAS[state.era].short}. ${earned?'Keep growing with focused practice and fresh challenges.':'Take on 20 mixed matchups. Get 16 correct without hints to earn your Type Hero badge.'}</p>${challenge?`<span class="challenge-history">Best: ${challenge.bestCorrect} / 20 · ${challenge.attempts} ${challenge.attempts===1?'attempt':'attempts'}</span>`:''}</div><button class="primary" data-mode="challenge">${earned?'Retake the challenge':'Take the Type Hero challenge'} ${icon('arrow')}</button></section>`;
}
function graduationView(){
  const course=courseStatus(bucket(),state.era);
  if(!course.graduated){lessonId=course.next.id;return learn();}
  return `${heading('YOU BUILT THE FOUNDATION','Ready for your next evolution?','Ground Zero is complete. Put your instincts together and take the next step.',`<button class="secondary" data-action="lessons">${icon('book')} Revisit lessons</button>`)}${graduationCard()}<section class="challenge-prep"><h3>Your Type Hero challenge</h3><div class="challenge-prep-grid"><div>${icon('swords')}<b>20 mixed matchups</b><p>14 single-type questions, then 6 dual-type calculations.</p></div><div>${icon('trophy')}<b>16 correct earns your badge</b><p>80% correct, without hints. Your best score stays with this era.</p></div><div>${icon('heart')}<b>Your pace, your progress</b><p>No timer. Get feedback after every answer and try again whenever you like.</p></div></div><p class="small muted">Your badge celebrates the challenge. To master each single-type matchup, answer correctly three times in a row without hints. After two correct answers, recall it again at least 12 hours after your previous answer.</p></section>${studyGuide()}`;
}
function challengeResult(passed){
  const c=bucket().challenge;
  return `<div class="challenge-result ${passed?'earned':''}">${icon(passed?'trophy':'heart')}<div><b>${passed?'Type Hero · '+ERAS[state.era].short:'16 / 20 earns your Type Hero badge'}</b><p>${passed?'A milestone worth celebrating. Keep practicing to master the whole chart.':'Your study plan can help with the matchups you missed.'}</p>${c?`<small>Best: ${c.bestCorrect} / 20 · ${c.attempts} ${c.attempts===1?'attempt':'attempts'}${!passed&&c.passedAt!==null?' · Previously earned badge kept':''}</small>`:''}</div></div>`;
}

function previousLesson() {
  const {available} = courseStatus(bucket(), state.era);
  const index = available.findIndex(lesson => lesson.id === lessonId);
  return index > 0 ? available[index - 1] : null;
}

function lessonRecall(questions, era, title = 'Predict the damage') {
  if (!questions.length) return '';
  const examples = questions.map(({a, ds, value}) => {
    const move = moveExample(a, era);
    const target = pokemonForTypes(ds, era);
    const scene = move && target ? `${esc(move.pokemonName)} uses ${esc(move.move)} on ${esc(target.name)}. ` : '';
    return `<details><summary>${typeText(a)} attacking pure ${typeText(ds[0])}</summary>
      <p><strong>${multiplier(value)} · ${LABELS[value]}</strong></p>
      <p>${scene}${typeText(mnemonic(a, ds[0], era))}</p></details>`;
  });
  return `<section class="lesson-recall" aria-label="${title}"><h3>${title}</h3>
    <p>Say the multiplier, then open the matchup to check.</p>${examples.join('')}</section>`;
}

function optionalDualPractice(era) {
  const sets=dualApplicationSets(era), passed=bucket().dualSets ?? 0;
  const total=sets.reduce((n,set)=>n+set.length,0);
  return `<section class="course-extension"><h3>Practice every dual typing</h3>
    <p>Apply the two-type rule to all ${total.toLocaleString('en-US')} attacks against real dual typings.
    These optional sets have their own saved place.</p>
    <p>${passed} / ${sets.length} sets passed</p>
    <button class="secondary" data-action="dual-applications">${passed===sets.length?'Replay the first dual set':passed?'Continue dual practice':'Start dual practice'} ${icon('arrow')}</button></section>`;
}

function courseChapterCards() {
  const era=state.era, total=typesFor(era).length ** 2;
  const covered=new Set();
  const cards=LESSONS.map((lesson,i)=>{
    const sets=chapterSets(lesson.id,era), passed=passedLessonSets(bucket(),lesson.id,era);
    for (const set of sets.slice(0,passed)) {
      for (const q of set) if (q.ds.length===1) covered.add(q.key);
    }
    const complete=sets.length>0 && passed===sets.length;
    return `<button class="lesson-card ${complete?'completed':''}" data-lesson="${lesson.id}" ${sets.length?'':'disabled'}>
      <div class="card-top"><span class="lesson-number">${complete?icon('check'):String(i+1).padStart(2,'0')}</span>
      <span class="pill">${complete?'COMPLETE':!sets.length?'NOT IN THIS ERA':lesson.tag}</span></div>
      ${typeCast(lesson.types.slice(0,3),'lesson-card-cast')}<h3>${lesson.title}</h3><p>${typeText(lesson.description)}</p>
      <div class="card-bottom"><span>${sets.length?`${passed} / ${sets.length} sets passed`:'Switch to Gen II–V or Gen VI+'}</span>${icon('arrow')}</div></button>`;
  });
  return `<div class="course-coverage"><b>${covered.size} / ${total} single-type matchups</b><span> covered in passed sets</span></div><div class="lesson-grid">${cards.join('')}</div>`;
}

function learn() {
  if (lessonId === 'graduation') return graduationView();
  if (lessonId) {
    const lesson = LESSONS.find(item => item.id === lessonId);
    const actions = `<button class="secondary" data-action="lessons">${icon('book')} All lessons</button>`;
    const previous = previousLesson() ? '<button class="secondary" data-action="previous-lesson">Previous lesson</button>' : '';
    const text = typeText(lesson.textByEra?.[state.era] ?? lesson.text);
    const sets = chapterSets(lessonId,state.era);
    const passed = passedLessonSets(bucket(),lessonId,state.era);
    const index = passed < sets.length ? passed : 0;
    const questions = sets[index];
    const recall = lessonQuestions({pairs:LESSON_RECALL_PAIRS[lesson.id] ?? []}, state.era);

    return `${heading('GROUND ZERO · GUIDED LESSON', lesson.title, lesson.description, actions)}
      <section class="lesson-panel">
        ${typeCast(lesson.types, 'lesson-cast')}
        <h2>Set ${index+1} of ${sets.length}</h2>
        <p class="lesson-text">${text}</p>
        ${lesson.id === 'strange' ? `<p class="lesson-text"><strong>${ERAS[state.era].short}:</strong> A Poison move hits pure Bug for ${multiplier(effectiveness('Poison','Bug',state.era))}. A Bug move hits pure Poison for ${multiplier(effectiveness('Bug','Poison',state.era))}. Read the two arrows separately.</p>` : ''}
        <div class="damage-guide">${[2, 1, .5, 0].map(value => `<div class="damage-cell effect-${value === .5 ? 'half' : value}"><b>${multiplier(value)}</b><span>${LABELS[value]}</span></div>`).join('')}</div>
        ${index===0?lessonRecall(recall,state.era):lessonRecall(questions,state.era,'Study this set')}
        ${lessonTypeChart([...questions, ...recall], state.era, {badge, typeIcon})}
        <div class="notice">${typeText(ERAS[state.era].description)}</div>
        <div class="result-actions">
          ${previous}
          <button class="primary" data-action="lesson-start">${passed===sets.length?'Replay':passed?'Continue with':'Start'} set ${index+1} ${icon('arrow')}</button>
        </div>
        <p class="small muted">${questions.length} questions · ${Math.ceil(questions.length*.75)} correct without hints to pass · ${passed} / ${sets.length} sets passed</p>
        ${passed>0 && sets.length>1?`<details class="revisit-course-sets"><summary>Revisit a passed set</summary><div>${sets.slice(0,passed).map((_,i)=>`<button class="secondary" data-action="repeat-course-set" data-repeat-set="${i}">Set ${i+1}</button>`).join('')}</div></details>`:''}
        ${lessonId==='dual'?optionalDualPractice(state.era):''}
        ${learningGuideLinks()}
      </section>`;
  }
return `${heading('YOUR FIRST STEP TO CONFIDENT BATTLES','Ground Zero','Learn every attacking type against every single defending type, a few questions at a time. Finish by putting two defending types together.')}${learningGuideLinks()}<div class="notice">${icon('info')} Using ${ERAS[state.era].name}: ${typeText(ERAS[state.era].description)}</div>${courseChapterCards()}`;}
function practice(){if(session?.reviewIndex!=null)return lessonReviewView();if(session)return sessionView(); const s=stats(bucket(),state.era);return `<div class="page-heading"><h1>The practice arena</h1></div>
    <section class="practice-banner quick-arena" aria-labelledby="quick-arena-title">
      ${sprite(6,'banner-pokemon','')}<div><h2 id="quick-arena-title">Endless matchups</h2>
        <p>Guess the damage. Stop whenever you like.</p></div>
      ${quickPracticeButton()}
    </section>${dailyCard()}<div class="mode-grid">${modeCard('moves','bolt','Pick the move','Choose a verified move with the best type advantage.','8 BATTLES')}${modeCard('attack','swords','Attack matchups','You use a move. Predict the damage.','10 QUESTIONS')}${modeCard('defense','shield','Defend your Pokémon','Recognize incoming weaknesses and resistances.','10 QUESTIONS')}${modeCard('immunity','ghost','Immunity detective','Spot the attacks that fail—and the lookalikes that land.','MIXED MATCHUPS')}${modeCard('dual','grid','Double-type thinking','Multiply two types: 4×, ¼×, and everything between.','LEVEL UP')}${modeCard('review','clock','Your personal review','Revisit missed answers and matchups due for review.',`${s.due} READY`)}${modeCard('challenge','trophy','Type hero challenge','20 mixed questions. No hints. Earn your badge with 16 correct.','FINAL BOSS')}</div><div class="notice">${icon('info')} Practice covers all ${s.total} single-type matchups, including neutral results. New and missed matchups receive extra attention. Mastery takes three correct answers in a row without hints, including a recall at least 12 hours after the previous answer once you have two correct.</div>`;}

function questionHint(question, era) {
  const {a, ds} = question;
  const matchups = ds.map(type => `${a} → ${type}: ${multiplier(effectiveness(a, type, era))}`);
  const calculation = ds.length === 2 ? `<p>${matchups.map(typeText).join(' · ')}.</p>` : '';
  const memories = ds.map(type => typeText(mnemonic(a, type, era))).join(' ');
  return `<div class="hint-box quiz-clue">${icon('spark')}<div>
    <p>${typeText(recallClue(a, ds, era))}</p>
    <details class="clue-answer"${session.revealed ? ' open' : ''}>
      <summary>Show me the answer</summary>
      <strong>${multiplier(question.value)} · ${LABELS[question.value]}</strong>
      ${calculation}<p>${memories}</p>
    </details>
    <small>This question counts as assisted practice.</small>
    <button class="text-button" data-action="answer-choices">Back to choices</button>
  </div></div>`;
}

// Native disclosure toggles do not bubble. Only the current question owns this bookmark.
document.addEventListener('toggle', event => {
  const details = event.target;
  if (!details.isConnected) return;
  if (details.matches?.('.retry-explanation') && session?.retry?.choice === null) {
    if (details.open === Boolean(session.retry.explanationOpen)) return;
    if (details.open) session.retry.explanationOpen = true;
    else delete session.retry.explanationOpen;
    persistSession();
    return;
  }
  if (!details.matches?.('.clue-answer') || !session?.hint || session.answered) return;
  if (details.open === Boolean(session.revealed)) return;
  if (details.open) session.revealed = true;
  else delete session.revealed;
  persistSession();
}, true);

function previousQuestionButton() {
  return '<button class="secondary" data-action="previous-question">Previous question</button>';
}

function lessonReviewView() {
  const index = session.reviewIndex;
  const question = session.questions[index];
  const answer = session.answers[index];
  const isLastReviewed = index + 1 === session.index;
  let nextLabel = 'Next reviewed question';
  if (isLastReviewed) nextLabel = session.index === session.questions.length ? 'Back to results' : 'Back to current question';
  const explanation = answer.correct
    ? `You chose ${multiplier(answer.value)}. ${question.ds.map(type => typeText(mnemonic(question.a, type, session.era))).join(' ')}`
    : typeText(mistakeExplanation(question, answer.value, session.era));

  return `<div class="session-header"><button class="text-button" data-action="exit">${icon('close')} Leave session</button><span class="pill">GROUND ZERO · ${ERAS[session.era].short}</span><b>${index + 1} / ${session.questions.length}</b></div>
    <section class="battle-panel lesson-review">
      <h1>Review question ${index + 1}</h1>
      <p>A ${typeText(question.a)}-type attack hits a ${typeText(question.ds.join(' / '))}-type target.</p>
      <div class="feedback ${answer.correct?'good':'bad'}">
        <b>${answer.correct?'Correct on the first answer':'Missed on the first answer'}${answer.assisted?' · Hint used':''}</b>
        <p>${explanation}</p>
        ${eraNote(matchupHistory(question, session.era, answer.value))}
      </div>
      <div class="result-actions">
        ${index > 0 ? previousQuestionButton() : ''}
        <button class="primary" data-action="next-review-question">${nextLabel} ${icon('arrow')}</button>
      </div>
    </section>`;
}
function startSession(mode,lesson=null,custom=null,focusType=null,courseSet={}) {
  syncProgress();
  const era = state.era;
  let nextSession;
  if (mode === 'quick') {
    nextSession = makeQuickSession(era, bucket());
  } else if (mode === 'daily') {
    nextSession = makeDailySession(era);
  } else {
    let questions = custom;
    let index;
    const applications = courseSet.dualSet != null;
    if (lesson) {
      const sets = applications ? dualApplicationSets(era) : chapterSets(lesson.id,era);
      const passed = applications ? bucket().dualSets ?? 0 : passedLessonSets(bucket(),lesson.id,era);
      index = courseSet.dualSet ?? courseSet.lessonSet ?? (passed < sets.length ? passed : 0);
      if (!Number.isInteger(index) || !sets[index] || index>passed) {
        toast('Open the current set in Ground Zero to continue.'); return;
      }
      questions = sets[index];
    }
    else if (mode === 'moves') questions = buildMoveSession(era,bucket());
    else if (mode === 'focus') questions = buildStudySession(era,bucket());
    else if (mode === 'challenge') questions = [...buildSession('attack',era,bucket(),14),...buildSession('dual',era,bucket(),6)];
    nextSession = makeSession(mode,era,questions ?? buildSession(mode,era,bucket()),lesson?.id ?? null,focusType);
    if (applications) nextSession.dualSet=index;
    else if (index>0) nextSession.lessonSet=index;
  }
  if (!nextSession.questions.length) {
    if (mode === 'focus') { openLesson(LESSONS[0].id); return; }
    toast(mode==='review'?'Nothing is due yet. Try matchup practice to build your review queue.':'This lesson is not available in this era.');
    return;
  }
  sounds.play('start');
  session = nextSession;
  lessonId = nextSession.lesson;
  view = 'practice';
  location.hash = view;
  renderQuizStep();
}

function quizTopInset() {
  const sidebar = document.querySelector('.sidebar');
  const stickyHeader = sidebar && getComputedStyle(sidebar).position === 'sticky';
  return (stickyHeader ? sidebar.offsetHeight : 0) + 12;
}

function revealQuizContent(area, fallback = area) {
  if (!area) return;
  const topInset = quizTopInset();
  const bottomInset = window.innerHeight - 12;
  let bounds = area.getBoundingClientRect();
  if (bounds.height > bottomInset - topInset) bounds = fallback.getBoundingClientRect();
  if (bounds.top < topInset) window.scrollBy({top:bounds.top - topInset,behavior:'instant'});
  else if (bounds.bottom > bottomInset) window.scrollBy({top:bounds.bottom - bottomInset,behavior:'instant'});
}

function renderQuizStep() {
  if (session.mode === 'quick' && !session.finalized && !session.answered) {
    render('.quick-bout h1');
    const area = document.querySelector('.quick-play-area');
    if (window.innerWidth <= 680) {
      window.scrollBy({top:area.getBoundingClientRect().top - quizTopInset(), behavior:'instant'});
    } else revealQuizContent(area, area.querySelector('.answer-options'));
    return;
  }
  if (session.retry?.choice === null) {
    const selector = '.retry-choices button';
    render(selector);
    revealQuizContent(document.querySelector('.retry-choices'),document.querySelector(selector));
    return;
  }
  if (session.answered) {
    renderQuizResponse('[data-action="next"]');
    return;
  }
  const heading = session.index === session.questions.length ? '.result-panel h2' : '.battle-panel h1';
  render(heading);
  revealQuizContent(document.querySelector(heading));
}

function renderQuizResponse(selector) {
  render(selector);
  const target = document.querySelector(selector);
  revealQuizContent(target?.closest('.quiz-response') ?? target,target);
}

// Keep the live battle and the learner's scroll context when only the answer changes.
function updateQuestionTurn(selector, scored = false) {
  if (scored && !storageOK) { renderQuizResponse(selector); return; }
  const q = session.questions[session.index];
  persistSession();
  document.querySelector('.question-turn').innerHTML = questionTurn(q);
  const caption = document.querySelector('.move-caption');
  if (caption) caption.innerHTML = moveCaption(q);
  if (scored) {
    if (session.answers[session.index].correct) {
      const scene = document.querySelector('.battle-scene');
      scene.classList.add('battle-success');
      if (session.mode !== 'moves') scene.insertAdjacentHTML('beforeend',correctStamp);
    }
    const s = stats(bucket(),state.era);
    document.querySelector('.sidebar-bottom').outerHTML = trainerPanel(s);
    document.querySelector('.mini-avatar').innerHTML = sprite(buddy(),'','');
    const practiceLink = document.querySelector('.nav-item[data-nav="practice"]');
    practiceLink.querySelector('.nav-count')?.remove();
    if (s.due) practiceLink.insertAdjacentHTML('beforeend',`<span class="nav-count">${s.due}</span>`);
  }
  const target = document.querySelector(selector);
  if (!target.matches('button')) target.tabIndex = -1;
  target.focus({preventScroll:true});
  revealQuizContent(target.closest('.quiz-response, .retry-choices') ?? target,target);
}

function quizActions(previous, nextLabel, tryAgain = false) {
  const retry = tryAgain ? '<button class="secondary" data-action="retry">Retry this question</button>' : '';
  const description = session.answered && session.retry?.choice !== null ? ' aria-describedby="answer-verdict"' : '';
  return `<div class="quiz-actions">${previous}${retry}${nextLabel ? `<button class="primary" data-action="next"${description}>${nextLabel} ${icon('arrow')}</button>` : ''}</div>`;
}

function resultReviewRow(question, answer, moves, history) {
  const selected = moves ? question.moves[answer.moveIndex] : null;
  const attack = selected ? `${esc(selected.move)} ${badge(selected.type)}` : badge(question.a);
  let correction = '';
  if (!answer.correct) {
    const best = moves ? question.moves.filter(move => move.value === question.value).map(move => esc(move.move)).join(' or ') : '';
    correction = `<span>${moves ? 'Best choice' : 'Correct answer'} · <b>${best ? best+' · ' : ''}${multiplier(question.value)}</b></span>`;
  }
  return `<div class="review-row"><span class="answer-dot ${answer.correct?'good':'bad'}">${icon(answer.correct?'check':'close')}</span>
    <span class="review-matchup">${attack} ${icon('arrow')} ${pokemonTypeBadges(question.ds)}</span>
    <div class="review-values"><span>${answer.correct?'Correct':'First answer'} · <b>${multiplier(answer.value)}</b>${answer.assisted?' · Hint used':''}</span>${correction}${eraNote(history)}</div>
  </div>`;
}

function nextCourseLesson(lessonId, course) {
  return course.available[course.available.findIndex(item => item.id === lessonId) + 1];
}

function lessonResultActions(lesson, round, passed) {
  const course = courseStatus(bucket(), state.era);
  const completed = passedLessonSets(bucket(),lesson.id,state.era);
  const sets = chapterSets(lesson.id,state.era);
  const applications = round.dualSet!=null;
  const saved = applications ? bucket().dualSets ?? 0 : completed;
  if (saved < (round.dualSet ?? round.lessonSet ?? 0)) {
    return `<button class="primary" data-action="${applications?'next-dual-set':'next-lesson-set'}">Continue with set ${saved+1} ${icon('arrow')}</button>`;
  }
  if (round.dualSet!=null) {
    const next = bucket().dualSets ?? 0;
    const more = next<dualApplicationSets(state.era).length;
    const advance=passed && more ? `<button class="primary" data-action="next-dual-set">Continue dual set ${next+1} ${icon('arrow')}</button>` : '';
    return advance+`<button class="${passed?'secondary':'primary'}" data-action="retry-lesson-set">Retry this set</button>
      <button class="secondary" data-lesson="dual">Back to the dual-type dojo</button>`;
  }
  if (completed<sets.length && (passed || (round.lessonSet ?? 0)>0 || sets.length>1)) {
    const advance = passed ? `<button class="primary" data-action="next-lesson-set">Start set ${completed+1} ${icon('arrow')}</button>` : '';
    return advance+`<button class="${passed?'secondary':'primary'}" data-action="retry-lesson-set">Retry this set</button>
      <button class="secondary" data-lesson="${lesson.id}">${passed?'Study the next set':'Reread this lesson'}</button>`;
  }
  const next = nextCourseLesson(lesson.id, course);
  const nextClass = passed ? 'primary' : 'secondary';
  let onward = '';
  if (course.graduated) onward = `<button class="${nextClass}" data-action="graduation">View graduation</button>`;
  else if (next) onward = `<button class="${nextClass}" data-action="next-lesson">Next lesson · ${esc(next.title)}</button>`;
  else if (course.next.id !== lesson.id) onward = `<button class="${nextClass}" data-lesson="${course.next.id}">Return to ${esc(course.next.title)}</button>`;
  const read = `<button class="${passed?'secondary':'primary'}" data-lesson="${lesson.id}">Reread this lesson</button>`;
  const retake = '<button class="secondary" data-action="again">Retake lesson quiz</button>';
  return passed ? onward+retake : read+retake+onward;
}

function resultView(round) {
  const total = round.questions.length;
  const correct = round.answers.filter(answer => answer.correct).length;
  const unaided = round.answers.filter(answer => answer.correct && !answer.assisted).length;
  const lesson = round.lesson && LESSONS.find(item => item.id === round.lesson);
  const challenge = round.mode === 'challenge';
  const moves = round.mode === 'moves';
  const history = round.questions.map((q, i) => matchupHistory(q, round.era,
    moves ? round.answers[i].moveIndex : round.answers[i].value));
  const comparison = history.find(Boolean);
  const required = challenge ? CHALLENGE_PASS : Math.ceil(total * .75);
  const passed = unaided >= required;
  const applied = round.dualSet!=null;
  const setNumber = (round.dualSet ?? round.lessonSet ?? 0)+1;
  const complete = lesson && courseStatus(bucket(),state.era).completed.some(l=>l.id===lesson.id);
  let title = lesson ? (applied?'Dual practice':esc(lesson.title))+
    (passed?(complete&&!applied?' · Lesson complete':` · Set ${setNumber} passed`):' · Quiz results') : 'Round complete';
  if (challenge) title = passed ? 'Type Hero badge earned!' : 'Type Hero challenge results';
  let notice = '';
  if (lesson) {
    const count = applied ? dualApplicationSets(state.era).length : chapterSets(lesson.id,state.era).length;
    const earned = applied ? bucket().dualSets ?? 0 : passedLessonSets(bucket(),lesson.id,state.era);
    const resetDuringSet = earned < setNumber-1;
    if (resetDuringSet) title = `Set ${setNumber} · Quiz results`;
    const message = resetDuringSet ? `Your saved course progress changed during this quiz. Continue with set ${earned+1}. ` :
      passed ? '' : earned>=setNumber ? 'Your completion from an earlier round is saved. ' :
      `You need ${required} of ${total} correct without hints in one round to complete this ${count===1?'lesson':'set'}. `;
    notice = `<div class="notice">${message}${earned} / ${count} ${applied?'optional dual sets':'chapter sets'} passed.</div>`;
  }
  let actions = lesson ? lessonResultActions(lesson, round, passed) : `<button class="primary" data-action="again">Practice again ${icon('arrow')}</button>`;
  if (round.originalRound) {
    title = correct === total ? 'You corrected every miss!' : 'Retake complete';
    actions = '<button class="secondary" data-action="original-results">Back to original results</button>';
  }
  const missed = total - correct;
  if (missed) actions = `<button class="secondary" data-action="retake-missed">Retake missed questions (${missed})</button>` + actions;
  let description = 'Your score uses your first answer to each question.';
  if (missed) description += ' Retake the misses for unscored practice.';
  if (round.originalRound) description = 'These corrections are unscored. Your original quiz keeps its first-answer score.';
  return `${heading(ERAS[round.era].short,round.originalRound?'Missed-question retake':lesson?'Ground Zero quiz results':'Practice results',description)}
    <section class="result-panel"><div class="result-pokemon">${sprite(passed?149:buddy(),'','')}<span>${icon(passed?'trophy':'heart')}</span></div>
      <h2>${title}</h2>
      <p><b>${correct} / ${total}</b> ${moves?'best move choices':'correct · '+unaided+' without hints'}</p>
      ${notice}${challenge?challengeResult(passed):round.mode==='daily'?dailyResult(round.dailyDay):''}
      <div class="result-actions">${actions}${lesson?previousQuestionButton():''}${comparison ? generationPracticeLink(comparison.compareEra) : ''}<button class="secondary" data-nav="progress">See my progress</button>${studyButton(studiedMatchups(round.era, bucket()).length, 'secondary', 'Practice my tricky types')}</div>
      <div class="answer-review">${round.questions.map((q,i) => resultReviewRow(q, round.answers[i], moves, history[i])).join('')}</div>
    </section>`;
}

function sessionView(){const x=session;
if (x.mode === 'quick') return x.finalized ? quickResultView() : quickPracticeView();
if (x.index >= x.questions.length) return resultView(x);
if (x.mode === 'moves') return moveBattleView();
const q = x.questions[x.index], move = moveExample(q.a, state.era);
const attacker = byId(move?.pokemonId) ?? representative(q.a, state.era);
const defender = pokemonForTypes(q.ds, state.era);
const defending = x.mode === 'defense';
const label = x.lesson ? (x.dualSet!=null?'DUAL PRACTICE · SET '+(x.dualSet+1):'GROUND ZERO · SET '+((x.lessonSet??0)+1)) : x.mode === 'daily' ? 'DAILY GYM · '+x.dailyDay+' UTC' : x.mode === 'challenge' ? 'TYPE HERO CHALLENGE' : x.mode === 'focus' ? 'YOUR STUDY PLAN' : x.mode === 'immunity' ? 'IMMUNITY DETECTIVE' : x.mode.toUpperCase()+' PRACTICE';
return `${questionHeader(label)}<section class="battle-panel">
  <div class="eyebrow">${defending?'SPOT THE INCOMING DAMAGE':x.mode==='immunity'?'IMMUNE OR JUST A LOOKALIKE?':'CALL THE MATCHUP'}</div>
  <h1>${defending?'How much damage does your Pokémon take?':'How effective is this attack?'}</h1>
  <p>${move?`<strong>${esc(move.pokemonName)} used ${esc(move.move)}!</strong> `:''}A ${typeText(q.a)}-type ${move?'attack':'chart example'} hits a ${typeText(q.ds.join(' / '))}-type ${defending?'Pokémon on your team':'target'}.</p>
  <div class="battle-scene${x.answers[x.index]?.correct?' battle-success':''}"><span class="battle-scene-label">TYPE DOJO · TRAINING BATTLE</span>
    <div class="battle-types"><div><span class="small eyebrow">ATTACKING POKÉMON</span>${battleActor([q.a], attacker, true)}<b class="battle-move-name">${move?esc(move.move):'Dragon chart practice'}</b>${badge(q.a,true)}</div>
      <span class="battle-arrow">${icon('arrow')}<small>ATTACK</small></span>
      ${battleDefender(q.ds, defender, defending ? 'YOUR TARGET' : 'DEFENDING TARGET')}
    </div>${x.answers[x.index]?.correct?correctStamp:''}
  </div>${moveInfo(move)}<div class="question-turn">${questionTurn(q)}</div></section>`;
}

const correctStamp = '<span class="battle-result-stamp">Nice call!</span>';

function quickResultView() {
  const {answered, correct} = quickTotals(session);
  return `<section class="result-panel quick-results"><div class="result-pokemon">${sprite(buddy(),'','')}</div>
    <h2>Quick Practice complete</h2><p><b>${correct} of ${answered} correct</b> · ${ERAS[session.era].short}</p>
    <div class="result-actions"><button class="primary" data-action="quick-practice">Keep practicing ${icon('arrow')}</button>
      <button class="secondary" data-nav="progress">See my progress</button></div></section>`;
}

function quickPracticeView() {
  const q = session.questions[session.index];
  const move = moveExample(q.a, session.era);
  const attacker = byId(move?.pokemonId) ?? representative(q.a, session.era);
  const defender = pokemonForTypes(q.ds, session.era);
  const replay = session.questions.slice(0,session.index).some((prev,i) =>
    prev.key === q.key && (!session.answers[i].correct || session.answers[i].assisted));
  const last = session.answers[session.index-1];
  return `<section class="battle-panel quick-bout">
    <div class="quick-play-area"><header class="quick-session-bar"><b>${icon('bolt')} Quick Practice</b>
      <span data-quick-count>${quickTotals(session).answered} answered</span>
      <button type="button" class="text-button" data-action="quick-finish">Finish</button></header>
    <div class="quick-field"><p class="quick-rules">${ERAS[session.era].short}</p>
      <h1${last?.correct && !session.answered ? ' aria-describedby="quick-last-answer"' : ''}>How effective is ${typeText(q.a)} against ${typeText(q.ds[0])}?</h1>
      <div class="quick-duel"><div>${battleActor([q.a],attacker,true)}<strong>${esc(move?.move ?? q.a+' chart example')}</strong></div>
        <span class="quick-arrow">${icon('arrow')}</span>
        <div>${battleActor(q.ds,defender)}<strong>Defender</strong></div></div></div>
    <div class="question-turn">${questionTurn(q)}</div></div>
    ${!session.answered && replay ? '<p class="quick-recall">You saw this one earlier. Try it from memory.</p>' : ''}
    </section>`;
}

function quickQuestionTurn(q) {
  if (session.answered) {
    const choice = session.answers[session.index].value;
    return `<div class="quiz-response answer-correction">${questionFeedback(q,choice,false)}
      ${quizActions('', 'Next matchup')}</div>`;
  }
  const last = session.answers[session.index-1];
  const prev = session.questions[session.index-1];
  const previous = last?.correct ? `<div class="quick-last-correct"><b id="quick-last-answer">${icon('check')} Last answer correct · ${prev.a} → ${prev.ds[0]} · ${multiplier(prev.value)}${last.assisted?' · Hint used':''}</b>
      ${memoryFeedback(prev,prev.a,true)}${eraNote(matchupHistory(prev,session.era,last.value))}</div>` : '';
  return `${multiplierOptions(q)}${previous}<div class="quiz-response">${session.hint ? questionHint(q,session.era) :
    `<button class="text-button hint-button" data-action="hint">${icon('spark')} Give me a clue</button>`}</div>`;
}

function questionHeader(label) {
  const action = session.originalRound ? 'original-results' : 'exit';
  const leave = session.originalRound ? 'Back to original results' : 'Leave session';
  if (session.originalRound) label = 'UNSCORED RETAKE';
  return `<div class="session-header"><button class="text-button" data-action="${action}">${icon('close')} ${leave}</button><span class="pill">${label} · ${ERAS[session.era].short}</span><b>${session.index+1} <span class="muted">/ ${session.questions.length}</span></b></div>
    <div class="progress-track session-track"><span style="width:${session.index/session.questions.length*100}%"></span></div>`;
}

function multiplierOptions(q, scoredAnswer = null) {
  const options = q.ds.length === 2 ? [0,.25,.5,1,2,4] : [0,.5,1,2];
  return `<div class="answer-options ${options.length === 6 ? 'six' : ''}">${options.map((n,i)=>
    `<button data-answer="${n}" data-effect="${n}" class="answer-option${scoredAnswer && n===q.value?' correct':''}"${scoredAnswer?' disabled':''}${session.retry?.choice === null ? ' aria-describedby="retry-instructions"' : ''}><span class="key">${i+1}</span><b>${multiplier(n)}</b><span>${LABELS[n]}</span></button>`
  ).join('')}</div>`;
}

function moveOptions(q, scoredAnswer = null) {
  return `<div class="move-options">${q.moves.map((m,i)=>
    `<button class="move-option${scoredAnswer && m.value===q.value?' correct':''}" style="--move-type:${COLORS[m.type]}" data-move="${i}"${scoredAnswer?' disabled':''}${session.retry?.choice === null ? ' aria-describedby="retry-instructions"' : ''}><span class="key">${i+1}</span><b>${esc(m.move)}</b>${badge(m.type)}<span class="move-outcome">${scoredAnswer?multiplier(m.value)+' · '+LABELS[m.value]:'Choose this move'}</span></button>`
  ).join('')}</div>`;
}

function memoryFeedback(q, attack, correct = false) {
  const memories = q.ds.map(d => typeText(mnemonic(attack,d,state.era))).join(' ');
  return `<p>${correct ? '' : '<strong>Memory hook</strong> · '}${memories}</p>${dualCalculation(attack, q.ds)}`;
}

function dualCalculation(attack, defenders) {
  if (defenders.length !== 2) return '';
  const factors = factorExpression(attack, defenders, state.era);
  const total = dualEffectiveness(attack, defenders, state.era);
  return `<div class="calculation">${typeText(attack)} → ${typeText(defenders.join(' / '))} · ${factors} = <b>${multiplier(total)}</b></div>`;
}

function eraNote(history) {
  return history ? `<span class="era-note"><strong>Generation note</strong> · ${esc(history.text)}</span>` : '';
}

function questionFeedback(q, choice, retry) {
  const moves = session.mode === 'moves';
  const selected = moves ? q.moves[choice] : null;
  const value = moves ? selected.value : choice;
  const correct = value === q.value;
  const winners = moves ? q.moves.filter(m=>m.value===q.value) : [];
  const best = correct ? selected : winners[0];
  const expected = best ? `${esc(best.move)} · ${multiplier(q.value)}` : multiplier(q.value);
  const chosen = selected ? `${esc(selected.move)} · ${multiplier(value)}` : multiplier(value);
  const attack = best?.type ?? q.a;
  const verdict = correct
    ? `<b id="answer-verdict">${retry?'Correct on retry':'Correct'} · ${expected}</b>`
    : `<div class="answer-comparison" id="answer-verdict">
        <div><span>${retry?'Your retry':'Your answer'}</span><b>${chosen}</b></div>
        <div><span>${moves?'Best move':'Correct answer'}</span><b>${expected}</b><span>${LABELS[q.value]}</span></div>
      </div>`;
  const notes = [];
  if (retry) notes.push(session.originalRound
    ? 'The retake summary uses your first choice on this question.'
    : 'This retry is unscored. Your first answer counts toward your score.');
  if (!retry && session.hint) notes.push('Hint used · Assisted practice.');
  if (winners.length>1) notes.push(`Also correct: ${winners.filter(m=>m!==best).map(m=>esc(m.move)).join(', ')}.`);
  return `<div class="feedback ${correct?'good':'bad'}" role="status">${verdict}
    ${memoryFeedback(q,attack,correct)}${eraNote(matchupHistory(q, session.era, choice))}${notes.length?`<small>${notes.join(' ')}</small>`:''}</div>`;
}

function questionRules() {
  return `<p class="question-rules"><strong>${ERAS[session.era].name} rules</strong></p>`;
}

function questionTurn(q) {
  if (session.mode === 'quick') return quickQuestionTurn(q);
  const x = session, moves = x.mode === 'moves';
  const previous = x.mode === 'lesson' && x.index > 0 ? previousQuestionButton() : '';
  const next = x.index+1 === x.questions.length ? 'See your results' : moves ? 'Next battle' : 'Next matchup';
  const first = x.answers[x.index];
  const options = (scoredAnswer) => moves ? moveOptions(q,scoredAnswer) : multiplierOptions(q,scoredAnswer);

  if (x.retry?.choice === null) {
    const best = moves ? q.moves.find(m=>m.value===q.value) : null;
    const prompt = moves ? `Which move should ${esc(byId(q.pokemonId).name)} use against ${typeText(q.ds.join(' / '))}?`
      : `A ${typeText(q.a)} move hits ${typeText(q.ds.join(' / '))}. How effective is it?`;
    return `<div class="retry-choices">${questionRules()}<p id="retry-instructions"><b>Unscored retry</b> · ${prompt}</p>
      ${options()}</div>
      <details class="retry-explanation"${x.retry.explanationOpen?' open':''}><summary>Read the explanation</summary>
        <b>${best?esc(best.move)+' · ':''}${multiplier(q.value)} · ${LABELS[q.value]}</b>
        ${memoryFeedback(q,best?.type ?? q.a)}${eraNote(matchupHistory(q, x.era, moves ? first.moveIndex : first.value))}</details>
      ${quizActions(previous,next)}`;
  }

  if (x.answered) {
    const choice = x.retry ? x.retry.choice : moves ? first.moveIndex : first.value;
    const correct = (moves ? q.moves[choice].value : choice) === q.value;
    return `${moves || first.correct ? options(first) : ''}<div class="quiz-response answer-correction">${questionFeedback(q,choice,Boolean(x.retry))}
        ${quizActions(previous,next,!correct && canRetry(x))}</div>${moves?q.moves.map(moveInfo).join(''):''}`;
  }

  if (moves) return `${questionRules()}${options()}<p class="small muted key-help">Use the number keys to choose a move.</p>`;
  const hint = !['daily','challenge'].includes(x.mode) ? `<button class="text-button hint-button" data-action="hint">${icon('spark')} Give me a clue</button>` : '';
  return `${mistakeReminder(q)}${questionRules()}${options()}<div class="quiz-response">${x.hint?questionHint(q,x.era):hint}${previous?quizActions(previous):''}
    ${x.hint?'':'<p class="small muted key-help">Use the number keys to answer.</p>'}</div>`;
}

function mistakeReminder(q){
  const r=bucket().records[q.key],m=r?.lastMistake;
  if(!m||session?.answered||['challenge','daily'].includes(session?.mode)||(r.streak!==0&&!r.moveMisses))return '';
  return `<div class="mistake-reminder">${icon('spark')}<span>Follow the ${typeText(q.a)} move into ${typeText(q.ds.join(' / '))}.</span></div>`;
}
function submitMove(index){
  if(!session||session.mode!=='moves')return;
  const q=session.questions[session.index];if(!q?.moves[index])return;
  if(session.answered){submitRetry(index);return;}
  syncProgress();
  const answer=session.originalRound ? evaluateMoveChoice(q,index) : recordMoveChoice(bucket(),q,index);
  sounds.playBattle(q.moves[index].type,answer.correct);
  finishAnswer(answer);
}
function moveCaption(q) {
  const index = session.retry ? session.retry.choice : session.answers[session.index]?.moveIndex;
  const selected = index == null ? null : q.moves[index];
  const types = selected ? [selected.type] : pokemonTypes(byId(q.pokemonId),state.era);
  return `<b class="battle-move-name">${selected?esc(selected.move):'Choose your move'}</b><div>${pokemonTypeBadges(types,true)}</div>`;
}

function moveBattleView(){
  const q = session.questions[session.index], partner = byId(q.pokemonId);
  return `${questionHeader('PICK THE MOVE')}
    <section class="battle-panel move-choice-panel"><div class="eyebrow">THINK LIKE A TRAINER</div><h1>Which move has the best type advantage?</h1><p>Choose a move for <strong>${esc(partner.name)}</strong> using its type multiplier.</p>
    <div class="battle-scene${session.answers[session.index]?.correct?' battle-success':''}"><span class="battle-scene-label">MOVESET · ${esc(q.game)}</span><div class="battle-types"><div><span class="small eyebrow">YOUR ATTACKER</span>${battleActor(pokemonTypes(partner,state.era), partner, true)}<div class="move-caption">${moveCaption(q)}</div></div><span class="battle-arrow">${icon('arrow')}<small>ATTACK</small></span>${battleDefender(q.ds, byId(q.targetId))}</div></div>
    <div class="question-turn">${questionTurn(q)}</div></section>`;
}
function moveInfo(move){
  if(!move)return `<div class="move-exception">Generation I’s only Dragon move is Dragon Rage, which deals a fixed 40 HP. This question practices the Dragon chart rule rather than using Dragon Rage.</div>`;
  const how=move.method==='machine'?'by TM':move.method==='tutor'?'from a move tutor':`at Lv. ${move.level}`;
  return `<details class="move-info"><summary><span>${esc(move.pokemonName)} learns ${esc(move.move)} ${how}</span><span class="move-game">${esc(move.game)}</span>${icon('info')}</summary><div><p>${esc(move.game)} is the source for this Pokémon’s move. Use the selected generation’s type chart to work out the damage against the displayed types.</p><p>Predict only the type multiplier. Level, power, stats, STAB, abilities, and secondary move effects are set aside for this exercise.</p><a href="${esc(move.pokemonSource)}" target="_blank" rel="noreferrer">Check this Pokémon’s learnset</a><span> · </span><a href="${esc(move.moveSource)}" target="_blank" rel="noreferrer">Check the move’s type</a></div></details>`;
}

function library(){const ts=typesFor(state.era);if(!ts.includes(libraryType))libraryType=ts[0];return `${heading('MAKE THE NUMBERS MEAN SOMETHING','The type library','Explore one type at a time. Learn what it beats, what beats it, and a memory hook for every special matchup.')}<div class="library-layout"><aside class="type-selector"><label class="search-field">${icon('search')}<input id="type-search" placeholder="Find a type…" value="${esc(librarySearch)}" aria-label="Search types"></label><div id="type-list">${typeList()}</div></aside><section id="type-detail">${typeDetail()}</section></div>`;}
function typeList(){return typesFor(state.era).filter(t=>t.toLowerCase().includes(librarySearch.toLowerCase())).map(t=>`<button class="type-select ${libraryType===t?'selected':''}" data-type="${t}" aria-pressed="${libraryType===t}">${orb(t)}<b>${t}</b>${icon('chevron')}</button>`).join('')||'<p class="empty small">No type matches that search.</p>';}
function typeDetail(){const t=libraryType,ts=typesFor(state.era);const categories=[['Strong against','attacking',2,'strong'],['Weak to','defending',2,'weak'],['Resisted by','attacking',.5,'resisted'],['Resists','defending',.5,'resists'],['No effect on','attacking',0,'immune'],['Immune to','defending',0,'immune']];return `${typeSpotlight(t)}<div class="type-title">${orb(t)}<div><span class="eyebrow">${ERAS[state.era].short} TYPE GUIDE</span><h2>${t}</h2></div><button class="secondary" data-action="type-practice">Practice ${t} ${icon('arrow')}</button></div><div class="type-groups">${categories.map(([title,dir,val,cls])=>{const targets=ts.filter(d=>effectiveness(dir==='attacking'?t:d,dir==='attacking'?d:t,state.era)===val);return `<div class="type-group"><div><h3>${title}</h3><span class="small muted">${dir==='attacking'?t+' attacks → opponent':'Incoming attacks → '+t} · ${multiplier(val)}</span></div><div>${targets.length?targets.map(d=>`<button class="badge-button" data-pair="${dir==='attacking'?t:d}>${dir==='attacking'?d:t}">${badge(d)}</button>`).join(''):'<span class="muted small">None</span>'}</div></div>`;}).join('')}</div><div class="section-heading"><h3>${icon('spark')} Memory hooks</h3><span class="small muted">Pictures to help game rules stick</span></div><div class="memory-hooks">${ts.filter(d=>effectiveness(t,d,state.era)!==1).map(d=>`<article class="hook"><div>${badge(t)}${icon('arrow')}${badge(d)}<b class="effect-tag">${multiplier(effectiveness(t,d,state.era))}</b></div><p>${typeText(mnemonic(t,d,state.era))}</p></article>`).join('')}</div><p class="small muted">Memory hooks are imaginative cues, not scientific explanations. Always check the direction of the attack.</p>`;}
function chartLessonReturn() {
  if (!lessonId) return '';
  const lesson = LESSONS.find(item => item.id === lessonId);
  let position = 'Lesson notes';
  if (session) {
    const index = session.reviewIndex ?? session.index;
    position = index === session.questions.length ? 'Results' : `${session.reviewIndex == null ? 'Question' : 'Review question'} ${index + 1} of ${session.questions.length}`;
    const round = session.originalRound ?? session;
    if (round.dualSet!=null) position=`Dual set ${round.dualSet+1} · ${position}`;
    else if (round.lessonSet!=null) position=`Set ${round.lessonSet+1} · ${position}`;
  } else if (lessonId === 'graduation') position = 'Course complete';
  return `<div class="chart-lesson-return"><div><small>Ground Zero · ${position}</small><strong>${lesson?.title ?? 'Graduation'}</strong></div><button class="secondary" data-nav="${session ? 'practice' : 'learn'}">Return to Ground Zero ${icon('arrow')}</button></div>`;
}

let eraTrainer = null;
function currentEraTrainer() {
  if (!eraTrainer) {
    const from = state.era === '1' ? '1' : '2';
    try { eraTrainer = restoreEraTrainer(JSON.parse(sessionStorage.getItem(ERA_TRAINER_KEY)), from); }
    catch { eraTrainer = createEraTrainer(from); }
  }
  return eraTrainer;
}

function generations() {
  return chartLessonReturn() + renderEraTrainer(currentEraTrainer(), {badge, heading});
}

function generationPracticeLink(compareEra) {
  const {round} = currentEraTrainer();
  const resume = round && round.index < round.order.length;
  return `<a class="secondary" href="#generations" data-nav="generations" ${resume ? '' : `data-compare-era="${compareEra}"`}>${resume ? 'Resume generation drill' : 'Practice generation differences'}</a>`;
}

function saveEraTrainer(next) {
  eraTrainer = next;
  try { sessionStorage.setItem(ERA_TRAINER_KEY, JSON.stringify(next)); } catch {}
}

function changeEraTrainer(action, value) {
  const next = updateEraTrainer(eraTrainer, action, value);
  if (next === eraTrainer) return;
  saveEraTrainer(next);
  const focus = {
    from:'[data-era-side="from"]', to:'[data-era-side="to"]',
    swap:'[data-era-action="swap"]', compare:'[data-era-action="start"]',
    start:'#era-question', answer:'[data-era-action="next"]', next:'#era-question, #era-results'
  }[action];
  render(focus);
  const target = document.querySelector(focus);
  revealQuizContent(target?.closest('.era-response') ?? target, target);
}

document.addEventListener('click', event => {
  const comparison = event.target.closest('[data-compare-era]');
  if (comparison && session?.finalized) {
    const [from, to] = [session.era, comparison.dataset.compareEra].sort((a,b) => Number(a) - Number(b));
    saveEraTrainer({from, to, round:null});
  }
  const button = event.target.closest('[data-era-action]');
  if (view === 'generations' && button) changeEraTrainer(button.dataset.eraAction, button.dataset.value);
});
document.addEventListener('change', event => {
  const side = event.target.dataset.eraSide;
  if (view === 'generations' && side) changeEraTrainer(side, event.target.value);
});
function chart(){const ts=typesFor(state.era);return `<div class="chart-page">${heading('THE WHOLE PICTURE, ONE CELL AT A TIME','Matchup chart','Find the attacking move on the left and the defending type across the top. Scroll the chart to see more types. Select a multiplier for its memory hook.')}${chartLessonReturn()}<div class="chart-legend">${[2,1,.5,0].map(n=>`<span><i class="effect-${n===.5?'half':n}">${multiplier(n)}</i>${LABELS[n]}</span>`).join('')}</div>${typeMatrix(ts, ts, state.era, {badge, typeIcon})}<section class="calculator"><div><span class="eyebrow">TWO TYPES, ONE ANSWER</span><h3>Try a dual-type matchup</h3><p>Choose a Pokémon’s defending types and multiply the two matchups.</p></div><div class="calculator-controls"><label>Attacking move<select id="calc-attack">${typeOptions(ts,'Rock')}</select></label><span>${icon('arrow')}</span><label>Defender type 1<select id="calc-one">${typeOptions(ts,'Fire')}</select></label><span>+</span><label>Defender type 2<select id="calc-two">${secondTypeOptions('Fire','Flying')}</select></label></div><div id="calc-result" aria-live="polite"></div></section><div class="notice">${typeText(ERAS[state.era].description)}</div></div>`;}
const typeOptions=(ts,selected)=>ts.map(t=>`<option ${t===selected?'selected':''}>${t}</option>`).join('');
function secondTypeOptions(first, selected) {
  const pairs = typesFor(state.era).filter(type => type !== first && pokemonForTypes([first, type], state.era));
  return '<option value="">None</option>' + typeOptions(pairs, selected);
}
function calc(firstChanged = false) {
  const attack = document.querySelector('#calc-attack')?.value;
  if (!attack) return;
  const first = document.querySelector('#calc-one').value;
  const second = document.querySelector('#calc-two');
  if (firstChanged) second.innerHTML = secondTypeOptions(first, second.value);
  const types = second.value ? [first, second.value] : [first];
  const defender = pokemonForTypes(types, state.era);
  const value = dualEffectiveness(attack, types, state.era);
  const calculation = types.length === 2 ? ` · ${factorExpression(attack, types, state.era)} = ${multiplier(value)}` : '';
  document.querySelector('#calc-result').innerHTML = `<b>${multiplier(value)} ${LABELS[value]}</b><span>${esc(defender.name)}${calculation}</span>`;
}
function progress(){
  const s=stats(bucket(),state.era);
  const entries=Object.entries(bucket().records).map(([key,record])=>{
    const [a,def]=key.split('>'),ds=def.split('+');
    const archived=!pokemonForTypes(ds,state.era);
    const ready=!archived && due(record);
    const status=archived?'archived':mastered(record)?'mastered':ready?'due':'learning';
    return {a,ds,key,status,ready,value:dualEffectiveness(a,ds,state.era)};
  });
  const filtered=entries.filter(p=>libraryFilter==='all' || p.status===libraryFilter ||
    libraryFilter==='review' && p.ready || libraryFilter==='learning' && p.status==='due');
  const statusLabels={archived:'Past practice',mastered:'Mastered',due:'Review ready',learning:'Learning'};
  return `${heading('YOUR EFFORT, MADE VISIBLE','Look how far you’ve come.','Progress belongs to this game era. Switch generations to see that chart’s own learning history.',`<button class="primary" data-mode="review">Review my matchups ${icon('arrow')}</button>`)}<section class="metrics">${metric('Matchups mastered',`${s.mastered}<span> / ${s.total}</span>`,`${s.seen} explored · ${s.total-s.seen} still to discover`,'target')}${metric('Practice accuracy',s.attempted?`${s.accuracy}<span>%</span>`:'—',`${s.attempted} total answers`,'bolt')}${metric('Review queue',s.due,'Mistakes and spaced refreshers','clock')}${metric('Training XP',s.xp,'Correct 10 · Correct with hint 4 · Miss 2','trophy')}</section><div class="battle-score"><b>Move-choice battles</b><span>${bucket().battles.correct} / ${bucket().battles.attempts} best choices</span><small>Battle decisions earn XP. Multiplier mastery is earned in matchup practice.</small></div><div class="progress-info"><h3>Understanding your progress</h3><p>A matchup is mastered after three consecutive correct answers without a hint, including a successful recall at least 12 hours after the previous answer once two are correct. Misses or hints reset the streak and recall requirement. Mastery earned before this update is kept. Reviews return after 1 minute, 10 minutes, 1 day, 3 days, then 7 days. Dual-type practice earns XP and has its own answer history; the mastery total counts the ${s.total} single-type cells.</p></div><div class="section-heading"><h2>Your matchup notebook</h2><label class="filter-label">Show<select id="progress-filter"><option value="all" ${libraryFilter==='all'?'selected':''}>All explored</option><option value="review" ${libraryFilter==='review'?'selected':''}>Ready for review</option><option value="learning" ${libraryFilter==='learning'?'selected':''}>Still learning</option><option value="mastered" ${libraryFilter==='mastered'?'selected':''}>Mastered</option></select></label></div>${filtered.length?`<div class="notebook"><table><thead><tr><th>Attacking move → Defender</th><th>Damage</th><th>Correct / Tried</th><th>Unaided streak</th><th>Status</th></tr></thead><tbody>${filtered.sort((a,b)=>Number(b.ready)-Number(a.ready)).map(p=>{const r=bucket().records[p.key];return `<tr><td><button class="pair-link" data-pair="${p.key}">${badge(p.a)}${icon('arrow')}${pokemonTypeBadges(p.ds)}</button></td><td>${multiplier(p.value)}</td><td>${r.attempts?r.correct+' / '+r.attempts:'Battle retry'}</td><td>${r.streak}${r.streak>=3&&!r.retained?'<small class="recall-note">Later recall needed</small>':''}</td><td><span class="status ${p.status}">${statusLabels[p.status]}</span></td></tr>`;}).join('')}</tbody></table></div>`:`<div class="empty-state">${sprite(133,'empty-pokemon','')}<h3>${s.seen?'No matchups in this view yet.':'A fresh notebook, a fresh start.'}</h3><p>${s.seen?'Try another filter or keep practicing.':'Your first practice session will fill this space with what you’ve learned.'}</p><button class="primary" data-mode="attack">Start practicing ${icon('arrow')}</button></div>`}<section class="backup-panel"><div><h3>Keep your adventure safe</h3><p>Export a backup to move devices or keep a copy of your progress.</p></div><button class="secondary" data-action="import">${icon('upload')} Import backup</button><button class="secondary" data-action="export">${icon('download')} Export backup</button><button class="text-button danger" data-action="reset">Reset this era</button>${resetBackup?'<button class="text-button" data-action="undo-reset">Undo last reset</button>':''}</section>`;}
function render(focusSelector=null){const activeId=document.activeElement?.id;persistSession();document.body.classList.toggle('sprites-paused',!animationEnabled());document.querySelector('#app').innerHTML=shell(({home,learn,practice,library,chart,generations,progress})[view]());document.querySelectorAll('.nav-item').forEach(a=>a.setAttribute('aria-label',a.querySelector('span').textContent));if(view==='chart')calc();updateAdPlacement(view);document.title=`${pageTitles[view]} · Type Dojo`;const focus=focusSelector?document.querySelector(focusSelector):activeId?document.getElementById(activeId):null;if(focus){if(!focus.matches('button,input,select,a,textarea'))focus.tabIndex=-1;focus.focus({preventScroll:true});}}
function dialog(title,body,actions=[{label:'Got it',value:true}],onDone=()=>{}){document.querySelector('dialog')?.remove();const d=document.createElement('dialog');d.className='modal';d.setAttribute('aria-labelledby','dialog-title');d.innerHTML=`<button class="modal-close text-button" aria-label="Close dialog">${icon('close')}</button><h2 id="dialog-title">${esc(title)}</h2><div class="modal-body">${body}</div><div class="modal-actions">${actions.map((a,i)=>`<button class="${i===actions.length-1?'primary':'secondary'}" data-dialog-index="${i}">${esc(a.label)}</button>`).join('')}</div>`;document.body.append(d);d.showModal();d.addEventListener('click',e=>{const b=e.target.closest('[data-dialog-index]');if(b){const value=actions[Number(b.dataset.dialogIndex)].value;d.close();onDone(value,d);}else if(e.target.closest('.modal-close'))d.close();});d.addEventListener('close',()=>d.remove());return d;}

function exportProgress() {
  const blob = new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'type-dojo-progress.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast('Your progress backup has been exported.');
}

function chooseBackup() {
  document.getElementById('backup-input').click();
}

function openCheckpoint() {
  syncProgress();
  const current = captureCheckpoint(state, lessonId, session);
  showCheckpointDialog({
    dialog,
    current,
    hasActiveQuiz: !!session && !session.finalized,
    revision: () => localStorage.getItem(STORAGE_KEY),
    preview: checkpoint => prepareCheckpoint(state, checkpoint),
    fullSnapshot() {
      syncProgress();
      const drill = (eraTrainer || view === 'generations' || sessionStorage.getItem(ERA_TRAINER_KEY))
        ? currentEraTrainer() : null;
      return captureTrainingSnapshot({state, session, lessonId, view, eraTrainer:drill});
    },
    restore(checkpoint, closeDialog) {
      // A second tab may have earned another chapter while the preview was open.
      syncProgress();
      const full = checkpoint.version === 2;
      const restored = full ? checkpoint : prepareCheckpoint(state, checkpoint);
      saveCheckpoint(localStorage, sessionStorage, restored);
      closeDialog();
      storageOK = true;
      state = restored.state;
      session = restored.session;
      if (full) {
        eraTrainer = restored.eraTrainer;
        resetBackup = null;
        lessonId = restored.lessonId;
        view = restored.view;
        location.hash = view;
        if (view === 'practice' && session && session.reviewIndex == null) {
          if (session.hint && !session.answered && session.index < session.questions.length) renderQuizResponse('.hint-box');
          else renderQuizStep();
        }
        else {
          render('main h1');
          window.scrollTo(0,0);
        }
      } else if (session) {
        lessonId = restored.lessonId;
        view = 'practice';
        location.hash = view;
        renderQuizStep();
      } else openLesson(restored.lessonId);
      toast('Checkpoint resumed.');
    }
  });
}

function openSaveMenu() {
  dialog('Save progress', '<p>Download a backup of your progress across all game eras, or restore progress from a Type Dojo backup file.</p>', [
    {label:'Import backup',value:'import'},
    {label:'Export backup',value:'export'}
  ], choice=>{
    if (choice === 'export') exportProgress();
    if (choice === 'import') chooseBackup();
  });
}

async function importProgress(input) {
  const file = input.files[0];
  if (!file) return;
  input.value = '';
  let imported;
  try {
    if (file.size > 8 * 1024 * 1024) throw new Error('Backup is too large.');
    imported = validateState(JSON.parse(await file.text()));
  } catch (error) {
    toast('Could not import: '+error.message);
    return;
  }
  const quizNotice = session ? ' Restoring also ends the current practice session.' : '';
  dialog('Restore this progress backup?', `<p>This replaces your progress in all three eras with the backup’s history.${resetBackup ? ' Restoring also clears the option to undo the last reset.' : ''}${quizNotice} Export your current progress first if you want to keep it.</p>`, [
    {label:'Cancel',value:false},
    {label:'Restore backup',value:true}
  ], confirmed=>{
    if (!confirmed) return;
    try {
      saveProgress(localStorage,imported);
    } catch {
      toast('This browser could not save the imported backup. Your current progress is still open.');
      return;
    }
    storageOK = true;
    state = imported;
    rememberReset(null);
    session = null;
    lessonId = null;
    render('#main');
    toast('Your progress has been restored.');
  });
}

function soundSettings(){
  dialog('A little sound, a little magic',`<p>Soft, original chimes plus tiny splashes, crackles, and sparks when an attack resolves. No background music or hover sounds.</p><label class="sound-switch"><input id="sound-enabled" type="checkbox" ${settings.sound?'checked':''}> Enable gentle sounds</label><label class="sound-switch"><input id="battle-effects" type="checkbox" ${settings.battleEffects?'checked':''}> Elemental battle effects</label><label class="volume-label" for="sound-volume">Volume <output id="volume-value">${settings.volume}%</output></label><input id="sound-volume" type="range" min="0" max="100" step="5" value="${settings.volume}" aria-label="Sound volume"><div class="volume-hints"><span>Silent</span><span>Soft chimes</span></div><button class="secondary sound-preview" data-action="sound-preview" ${soundOn()?'':'disabled'}>${icon('volume')} Preview chime</button><button class="secondary sound-preview" data-action="effect-preview" ${soundOn()&&settings.battleEffects?'':'disabled'}>Preview Water splash</button><p id="sound-preview-status" class="small muted" role="status"></p><p class="small muted sound-note">Your mute and volume choices are saved on this device.</p>`);
}
function rememberReset(backup){
  resetBackup=backup;
  try{if(backup)localStorage.setItem('type-dojo-reset-backup-v1',JSON.stringify(backup));else localStorage.removeItem('type-dojo-reset-backup-v1');}catch{}
}
function performReset(scope){
  syncProgress();
  rememberReset(resetProgress(state,state.era,scope));
  session=null;lessonId=null;save();view='home';location.hash='home';render();window.scrollTo(0,0);
  toast(scope==='lessons'?'Ground Zero restarted. Your practice history and XP are kept.':'This era is ready for a fresh start. Undo last reset can restore it.');
}
function restartJourney(full=false){
  const eraName=ERAS[state.era].name;
  dialog('Restart your journey?',`<p>Choose what to restart for <b>${eraName}</b>. Your other game eras and study buddy stay as they are.</p><fieldset class="reset-options"><legend>What would you like to restart?</legend><label><input type="radio" name="reset-scope" value="lessons" ${full?'':'checked'}><span><b>Ground Zero lessons only</b><small>Clear completed chapters and return to the first lesson. Keep XP, mastery, practice answers, and reviews.</small></span></label><label><input type="radio" name="reset-scope" value="era" ${full?'checked':''}><span><b>All progress in this era</b><small>Clear lessons, XP, practice history, mastery, and training days for ${ERAS[state.era].short}.</small></span></label></fieldset><p class="small muted">An undo copy of your latest reset is saved on this device. You can also export a backup from My progress.</p>`,[{label:'Keep my journey',value:false},{label:'Restart selected progress',value:true}],(ok,d)=>{if(ok)performReset(d.querySelector('input[name="reset-scope"]:checked')?.value||'lessons');});
}
function undoReset(){
  if(!resetBackup)return;
  const backup=resetBackup;
  dialog('Restore your journey?',`<p>This restores ${backup.scope==='lessons'?'your completed Ground Zero chapters':'the progress from before your latest reset'} for <b>${ERAS[backup.era].name}</b>.</p><p>${backup.scope==='lessons'?'Practice answers and XP earned since the reset are kept.':'Any new progress in this era since the reset will be replaced by the saved copy.'}</p>`,[{label:'Keep current progress',value:false},{label:'Restore progress',value:true}],ok=>{if(ok){syncProgress();restoreProgress(state,backup);state.era=backup.era;rememberReset(null);session=null;lessonId=null;save();view='home';location.hash='home';render();toast('Your journey has been restored.');}});
}

function navigate(next, targetHash = `#${next}`) {
  const visitingReference = lessonId && isCourseReference(next) && (view === 'learn' || isCourseReference(view) || session);
  const resumeLesson = lessonId && isCourseReference(view) && (next === 'learn' || (next === 'practice' && session));
  if (resumeLesson && session) {
    next = 'practice';
    targetHash = '#practice';
  }
  const go = () => {
    if (!visitingReference && !resumeLesson && (next !== view || (next === 'practice' && session?.finalized))) {
      session = null;
      lessonId = null;
    }
    view = next;
    if (location.hash !== targetHash) location.hash = targetHash;
    if (resumeLesson && session) {
      if (session.reviewIndex != null) {
        render('.lesson-review h1');
        revealQuizContent(document.querySelector('.lesson-review h1'));
      } else if (session.hint && !session.answered) {
        renderQuizResponse('.hint-box');
      } else renderQuizStep();
      return;
    }
    render(visitingReference || resumeLesson || next === 'generations' ? 'main h1' : '#main');
    window.scrollTo(0,0);
  };
  if (session && !session.finalized && next !== view && !visitingReference && !resumeLesson) {
    if (location.hash !== `#${view}`) location.hash = view;
    const notice = session.originalRound
      ? '<p>Leaving ends this retake. Your original answers still count toward your training history.</p>'
      : '<p>Leaving ends this round. Your first answers still count toward your progress.</p>';
    dialog('Leave this practice session?',notice,[{label:'Keep practicing',value:false},{label:'Leave session',value:true}],ok=>{if(ok)go();});
  } else go();
}
function openLesson(nextLesson) {
  session = null;
  lessonId = nextLesson;
  view = 'learn';
  location.hash = view;
  render('main h1');
  window.scrollTo(0,0);
}
function showPair(key){const [a,def]=key.split('>'),ds=def.split('+'),value=dualEffectiveness(a,ds,state.era);dialog(`${a} → ${ds.join(' / ')}`,`<div class="modal-matchup">${badge(a,true)}${icon('arrow')}${pokemonTypeBadges(ds,true)}</div><div class="modal-damage">${multiplier(value)} <span>${LABELS[value]}</span></div><p>${ds.map(d=>typeText(mnemonic(a,d,state.era))).join(' ')}</p>${dualCalculation(a,ds)}<p class="small muted">${ERAS[state.era].name} rules</p>`);}
document.addEventListener('click',e=>{const chosen=e.target.closest('[data-buddy]');if(chosen){settings.buddy=Number(chosen.dataset.buddy);saveSettings();sounds.play('buddy');render(`[data-buddy="${settings.buddy}"]`);toast(`${buddy().name} joined your study team!`);return;}const nav=e.target.closest('[data-nav]');if(nav){e.preventDefault();navigate(nav.dataset.nav);return;}const mode=e.target.closest('[data-mode]');if(mode){startSession(mode.dataset.mode);return;}const lesson=e.target.closest('[data-lesson]');if(lesson){openLesson(lesson.dataset.lesson);return;}const type=e.target.closest('button[data-type]');if(type){libraryType=type.dataset.type;document.querySelector('#type-list').innerHTML=typeList();document.querySelector('#type-detail').innerHTML=typeDetail();document.querySelector(`[data-type="${libraryType}"]`).focus({preventScroll:true});return;}const pair=e.target.closest('[data-pair]');if(pair){pair.focus({preventScroll:true});showPair(pair.dataset.pair);return;}const moveChoice=e.target.closest('[data-move]');if(moveChoice){submitMove(Number(moveChoice.dataset.move));return;}const answer=e.target.closest('[data-answer]');if(answer){submit(Number(answer.dataset.answer));return;}const action=e.target.closest('[data-action]')?.dataset.action;if(!action)return;
if(action==='sound-toggle'){settings.sound=!soundOn();if(settings.sound&&settings.volume===0)settings.volume=25;sounds.configure({enabled:settings.sound,volume:settings.volume,battleEffects:settings.battleEffects});saveSettings();refreshSoundControl();if(settings.sound)sounds.play('tap');}
if(action==='sound-settings')soundSettings();
if(action==='effect-preview')sounds.playBattle('Water',true).then(played=>{const output=document.querySelector('#sound-preview-status');if(output)output.textContent=played?'Water effect played at your selected volume.':'Sound could not play. Try again with this tab open.';});
if(action==='sound-preview')sounds.play('correct').then(played=>{const output=document.querySelector('#sound-preview-status');if(output)output.textContent=played?'Preview played at your selected volume.':'Sound could not play. Try again with this tab open.';});
if(action==='restart-journey')restartJourney();
if(action==='undo-reset')undoReset();
if(action==='motion'){settings.motion=!settings.motion;saveSettings();render('[data-action="motion"]');toast(animationEnabled()?'Your Pokémon are ready to move!':'Sprites paused. Take your time, trainer.');}
if(action==='continue'||action==='graduation'){sounds.play('start');openLesson(courseStatus(bucket(),state.era).next?.id||'graduation');}
if(action==='lessons')openLesson(null);
if(action==='quick-practice')startSession('quick');
if(action==='quick-finish' && session?.mode==='quick' && !session.finalized){
  if (finishQuickSession(session)) renderQuizStep();
  else {
    session = null;
    render('[data-action="quick-practice"]');
    revealQuizContent(document.querySelector('[data-action="quick-practice"]'));
  }
}
if(action==='lesson-start'||action==='next-lesson-set')startSession('lesson',LESSONS.find(l=>l.id===lessonId));
if(action==='repeat-course-set')startSession('lesson',LESSONS.find(l=>l.id===lessonId),null,null,{lessonSet:Number(e.target.closest('[data-repeat-set]').dataset.repeatSet)});
if(action==='dual-applications'||action==='next-dual-set'){
  const completed=bucket().dualSets??0;
  startSession('lesson',LESSONS.find(l=>l.id==='dual'),null,null,{dualSet:completed<dualApplicationSets(state.era).length?completed:0});
}
if (action === 'previous-lesson') {
  const lesson = previousLesson();
  if (lesson) openLesson(lesson.id);
}
if (action === 'previous-question' || action === 'next-review-question') {
  const direction = action === 'previous-question' ? -1 : 1;
  if (stepLessonReview(session, direction)) {
    if (session.reviewIndex === null) renderQuizStep();
    else {
      render('.lesson-review h1');
      revealQuizContent(document.querySelector('.lesson-review h1'));
    }
  }
}
if(action==='hint'&&session&&!['challenge','daily'].includes(session.mode)&&!session.answered){session.hint=true;updateQuestionTurn('.hint-box');}
if (action === 'answer-choices') {
  const choices = document.querySelector('.battle-panel .answer-options');
  const first = choices?.querySelector('button:enabled');
  if (first) {
    document.querySelector('.clue-answer').open = false;
    first.focus({preventScroll:true});
    revealQuizContent(choices, first);
  }
}
if(action==='retry' && session?.reviewIndex == null && canRetry(session)){
  session.retry = {choice:null};
  updateQuestionTurn('.retry-choices button');
}
if(action==='next'&&session?.answered){
  if (session.mode==='quick') {
    advanceQuickSession(session,bucket());
    sounds.play('tap');
  } else {
    session.index++;
    sounds.play(session.index===session.questions.length?(session.mode==='challenge'&&session.answers.filter(a=>a.correct&&!a.assisted).length>=CHALLENGE_PASS?'badge':'complete'):'tap');
    session.answered=false;session.hint=false;delete session.revealed;session.retry=null;
  }
  renderQuizStep();
}
if (action === 'exit') dialog('Leave this practice session?','<p>Your first answers still count toward your progress. You can start a new session anytime.</p>',[{label:'Keep practicing',value:false},{label:'Leave session',value:true}],ok=>{
  if (!ok) return;
  session = null;
  render('#main h1');
  revealQuizContent(document.querySelector('#main h1'));
});
if(action==='share-daily')shareDaily(session?.dailyDay||dayKey());
if (action === 'retake-missed') {
  const retake = makeMissedRetake(session);
  if (retake) {
    session = retake;
    sounds.play('start');
    renderQuizStep();
  }
}
if (action === 'original-results' && session?.originalRound) {
  session = session.originalRound;
  renderQuizStep();
}
if(action==='again'||action==='retry-lesson-set'){
  const {mode,lesson,focusType,lessonSet=0,dualSet}=session;
  startSession(mode,lesson?LESSONS.find(l=>l.id===lesson):null,focusType?pairsFor(state.era).filter(q=>q.a===focusType):null,focusType,{lessonSet,dualSet});
}
if (action === 'next-lesson') {
  const course = courseStatus(bucket(), state.era);
  const next = nextCourseLesson(session.lesson, course);
  if (next) openLesson(next.id);
}
if(action==='type-practice'){const ts=typesFor(state.era),a=libraryType,qs=ts.map(d=>({a,ds:[d],key:matchupKey(a,[d]),value:effectiveness(a,d,state.era)}));startSession('attack',null,qs,a);}
if(action==='checkpoint')openCheckpoint();
if(action==='save-menu')openSaveMenu();
if(action==='export')exportProgress();
if(action==='recover-save'){
  let raw=unreadableRaw;try{raw=raw||recoveryFiles(localStorage).at(-1)?.raw;}catch{}
  if(raw){const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='type-dojo-original-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
if(action==='import')chooseBackup();
if(action==='reset')restartJourney(true);
if(action==='sources')dialog('Game rules & sources',`<p>This dojo teaches standard main-series attacking-type effectiveness: advantages, resistances, immunities, and dual-type multiplication.</p><p>Three chart eras cover the meaningful changes to the standard 18-type chart. Remakes follow their release era. Generation IX’s Stellar Tera type has special Terastallization rules and is not a normal nineteenth chart type.</p><p>Move examples are checked for the displayed species and the named game, using PokéAPI learnsets. Defenders can come from later games. The selected chart determines how the move affects the displayed types. Open the move details to see the learning method and source. Fixed-damage moves are not used as multiplier examples.</p><p>Abilities (such as Levitate), weather, STAB, stats, and battle transformations can modify actual damage. These lessons isolate the base type chart. Pokémon GO and the card game use different rules.</p><ul><li><a href="https://sg.portal-pokemon.com/game/type-chart/" target="_blank" rel="noreferrer">Official Pokémon type chart</a></li><li><a href="https://github.com/pret/pokered/blob/master/data/types/type_matchups.asm" target="_blank" rel="noreferrer">Original Red/Blue matchup data</a></li><li><a href="https://github.com/pret/pokecrystal/blob/master/data/types/type_matchups.asm" target="_blank" rel="noreferrer">Crystal matchup data</a></li><li><a href="https://bulbapedia.bulbagarden.net/wiki/Type/Type_chart" target="_blank" rel="noreferrer">Generation change reference</a></li></ul><p class="small muted">Sprites are bundled from <a href="https://github.com/PokeAPI/sprites" target="_blank" rel="noreferrer">PokéAPI’s sprite collection</a>. The pixel-art scenery is original to Type Dojo. Sprites share a consistent art style across eras; game rules and species typing follow your selected era. Pokémon images, names, and trademarks belong to their respective owners. See assets/ATTRIBUTION.md for credits.</p>`);
});
function submitRetry(choice) {
  if (!canRetry(session) || session.reviewIndex != null || session.retry?.choice !== null) return;
  const q = session.questions[session.index];
  const move = session.mode === 'moves' ? q.moves[choice] : null;
  session.retry.choice = choice;
  delete session.retry.explanationOpen;
  sounds.playBattle(move?.type ?? q.a,(move?.value ?? choice) === q.value);
  updateQuestionTurn('[data-action="next"]');
}

function submit(value) {
  if (!session || session.mode === 'moves' || session.reviewIndex != null || session.index >= session.questions.length) return;
  if (session.answered) { submitRetry(value); return; }
  syncProgress();
  const q = session.questions[session.index], correct = value === q.value;
  sounds.playBattle(q.a,correct);
  if (!session.originalRound) recordAnswer(bucket(),q.key,correct,session.hint,Date.now(),{kind:'multiplier',selected:value});
  finishAnswer({value,correct,assisted:session.hint});
}

function finishAnswer(answer) {
  session.answers.push(answer);
  session.answered = true;
  if (session.mode === 'quick') {
    if (answer.correct) advanceQuickSession(session,bucket());
    save();
    renderQuizStep();
    return;
  }
  finalizeSession(session,bucket());
  if (!session.originalRound) save();
  updateQuestionTurn('[data-action="next"]',true);
}
document.addEventListener('input',e=>{if(e.target.id==='sound-volume'){settings.volume=Number(e.target.value);sounds.configure({enabled:settings.sound,volume:settings.volume,battleEffects:settings.battleEffects});saveSettings();document.querySelector('#volume-value').textContent=settings.volume+'%';document.querySelectorAll('.sound-preview').forEach(b=>b.disabled=!soundOn()||(b.dataset.action==='effect-preview'&&!settings.battleEffects));refreshSoundControl();}if(e.target.id==='type-search'){librarySearch=e.target.value;document.querySelector('#type-list').innerHTML=typeList();}});
document.addEventListener('change',e=>{if(e.target.id==='battle-effects'){settings.battleEffects=e.target.checked;sounds.configure({enabled:settings.sound,volume:settings.volume,battleEffects:settings.battleEffects});saveSettings();document.querySelector('[data-action="effect-preview"]').disabled=!soundOn()||!settings.battleEffects;}if(e.target.id==='sound-enabled'){settings.sound=e.target.checked;sounds.configure({enabled:settings.sound,volume:settings.volume,battleEffects:settings.battleEffects});saveSettings();document.querySelectorAll('.sound-preview').forEach(b=>b.disabled=!soundOn()||(b.dataset.action==='effect-preview'&&!settings.battleEffects));refreshSoundControl();}if(e.target.id==='era'){const era=e.target.value,change=()=>{syncProgress();state.era=era;session=null;lessonId=null;save();render();toast(`Now using ${ERAS[era].name}. Progress is tracked separately.`);};if(session&&session.index<session.questions.length){e.target.value=state.era;dialog('Switch game rules?',`<p>${session.originalRound?'Switching eras ends this unscored retake.':'Switching eras ends this session. Your first answers still count in this era.'} You’ll see your progress for the selected era.</p>`,[{label:'Keep practicing',value:false},{label:'Switch era',value:true}],ok=>{if(ok)change();});}else change();}
if(e.target.id.startsWith('calc-'))calc(e.target.id === 'calc-one');
if(e.target.id==='progress-filter'){libraryFilter=e.target.value;render();}
if(e.target.id==='backup-input')importProgress(e.target);
});
document.querySelector('.skip').addEventListener('click',event=>{
  event.preventDefault();
  const main = document.getElementById('main');
  main.focus({preventScroll:true});
  main.scrollIntoView();
});
document.addEventListener('keydown',event=>{
  if (!session || view !== 'practice' || session.reviewIndex != null || session.index >= session.questions.length) return;
  if (document.querySelector('dialog') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const target = document.activeElement;
  if (target?.closest('input,select,textarea,[contenteditable="true"]')) return;
  const picking = !session.answered || session.retry?.choice === null;
  if (session.mode === 'quick' && event.repeat) return;
  if (event.key === 'Enter' && !picking) {
    if (target?.closest('a,button,summary,[role="button"],[role="link"]')) return;
    document.querySelector('[data-action="next"]').click();
    event.preventDefault();
  } else if (picking && /^[1-6]$/.test(event.key)) {
    const index = Number(event.key)-1;
    if (session.mode === 'moves') submitMove(index);
    else {
      const options = session.questions[session.index].ds.length===2 ? [0,.25,.5,1,2,4] : [0,.5,1,2];
      if (options[index] !== undefined) submit(options[index]);
    }
  }
});
window.addEventListener('hashchange',()=>{
  const next = routeForHash(location.hash);
  if (next && next !== view) navigate(next, location.hash);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)sounds.stop();else updateAdPlacement(view);});
window.addEventListener('pagehide',()=>sounds.stop());
window.addEventListener('storage',e=>{
  if(e.key===STORAGE_KEY&&e.newValue){
    try{
      const incoming=validateState(JSON.parse(e.newValue)),era=state.era;
      const dailyDay = session?.mode === 'daily' && session.index === session.questions.length ? session.dailyDay : null;
      const previousScore = dailyDay ? bucket().daily?.[dailyDay] : undefined;
      state=incoming;state.era=era;
      // A tab owns its quiz and selected era; only learning history is shared.
      if(!session){render();toast('Progress updated in another tab.');}
      else if (dailyDay && previousScore !== bucket().daily?.[dailyDay]) {
        render('.result-panel h2');
      }
    }catch{toast('Another tab saved unreadable progress. Your current session is still available.');}
  }
  if(e.key==='type-dojo-reset-backup-v1'){
    try{resetBackup=e.newValue?validateResetBackup(JSON.parse(e.newValue)):null;if(!session)render();}catch{}
  }
});
motionPreference.addEventListener('change',()=>render());
render();

function evolutionCard(){
 const line=EVOLUTIONS[settings.buddy];if(!line)return '<p class="small muted">Choose a starter buddy to unlock learning evolutions.</p>';
 const stage=evolutionStage(bucket()),recall=Object.values(bucket().records).filter(r=>r.retained&&r.streak>=3).length;
 return `<div class="evolution-card"><b>${buddy().name} · ${stage===2?'Fully evolved!':'Growing with you'}</b><div class="evolution-line">${line.map(([id,name],i)=>`<span class="${i>stage?'evolution-locked':''}">${sprite({id,name},'',name)}<small>${name}${i>stage?' · Locked':''}</small></span>`).join('')}</div><p>${stage===0?`${Math.min(2,bucket().lessons.length)} / 2 chapter opening quizzes passed to evolve.`:stage===1?`${Math.min(5,bucket().lessons.length)} / 5 chapter opening quizzes and ${Math.min(10,recall)} / 10 mastered matchups to evolve again.`:'Your learning has unlocked the whole evolution line.'}</p><small>Mastery includes recall after 12 hours. Rewards belong to this era and stay earned until an era reset. These are study milestones, not in-game evolution rules.</small></div>`;
}
function dailyCard(){const day=dayKey(),score=bucket().daily?.[day];return `<section class="daily-gym"><div class="daily-emblem">${sprite(149,'','')}${icon('trophy')}</div><div><span class="eyebrow">DAILY GYM · ${day} UTC</span><h2>Five matchups. One daily challenge.</h2><p>Face Dragonite’s mixed-type test: advantages, resistances, immunity, neutral damage, and a dual type. Same questions for everyone using ${ERAS[state.era].short}.</p><small>${score===undefined?'No hints. Your first completed score counts.':`First completed score: ${score} / 5. Replays are practice.`} New challenge at midnight UTC. No streak to lose.</small></div><button class="primary" data-mode="daily">${score===undefined?'Enter the daily gym':'Replay today’s gym'} ${icon('arrow')}</button></section>`;}
function dailyResult(day){
  const score = bucket().daily?.[day];
  if (score === undefined) return `<div class="notice">Daily Gym · ${day} UTC · No saved daily score for this date.</div>`;
  return `<div class="notice"><p>Daily Gym · ${day} UTC · First completed score: <b>${score} / 5</b>. Replays keep that score. ${storageOK ? 'Saved on this device.' : 'In memory only.'}</p><button class="secondary" data-action="share-daily">Copy daily score</button></div>`;
}
async function shareDaily(day){const score=bucket().daily?.[day];if(score===undefined)return;const text=dailyShare(day,state.era,score);try{await navigator.clipboard.writeText(text);toast('Daily score copied!');}catch{dialog('Share your daily score',`<p>Copy this score to share with friends.</p><textarea readonly rows="5" aria-label="Daily score">${esc(text)}</textarea>`);}}
