import assert from 'node:assert/strict';
import {ERAS, dualEffectiveness, effectiveness, multiplier} from '../src/data.js';
import {BATTLE_SETS} from '../src/battle-data.js';
import {byId, pokemonTypes} from '../src/pokemon.js';
import {STORAGE_KEY} from '../src/progress.js';
import {makeSession, SESSION_KEY} from '../src/session.js';

const action = (page, name) => page.locator(`[data-era-action="${name}"]`);
const side = (page, name) => page.locator(`[data-era-side="${name}"]`);
const progress = page => page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
const lessonSession = page => page.evaluate(key => sessionStorage.getItem(key), SESSION_KEY);

async function valuesFor(page, key) {
  const row = page.locator(`.era-change-table tr[data-matchup="${key}"]`);
  return Promise.all(['from','to'].map(direction => row.locator(`[data-era-value="${direction}"]`).innerText()));
}

async function resumePractice(page, base, mode, questions, era = '6') {
  // Seed on a same-origin static page so the previous app render cannot clear this round.
  await page.goto(base+'privacy.html');
  const round = makeSession(mode,era,questions);
  await page.evaluate(({key,round}) => sessionStorage.setItem(key,JSON.stringify(round)), {key:SESSION_KEY,round});
  await page.goto(base+'#practice');
  await page.locator('.battle-scene').waitFor();
}

async function assertDefendingTypes(page, types) {
  const labels = page.locator('.battle-types > div').last().locator('.type-badge');
  assert.deepEqual(await labels.allTextContents(), types);
  for (const [index,type] of types.entries()) {
    const images = labels.nth(index).locator('img');
    assert.equal(await images.count(),1);
    const src = await images.getAttribute('src');
    assert.equal(new URL(src,page.url()).pathname,`/type-dojo/assets/type-emoji/${type.toLowerCase()}.svg`);
    assert.equal(await images.getAttribute('alt'),'');
  }
}

async function assertCharizardTypes(page) {
  const defender = page.locator('.battle-actor.defender');
  assert.equal(await defender.locator('.actor-name').innerText(),'Charizard');
  assert.match(await defender.locator('img.pokemon-sprite').getAttribute('src'),/\/6\.(png|gif)$/);
  await assertDefendingTypes(page, ['Fire','Flying']);
}

async function assertSpeciesPortrait(page, types, era, species) {
  const defender = page.locator('.battle-actor.defender');
  const sprite = defender.locator('img.pokemon-sprite');
  assert.equal(await sprite.count(),1);
  assert.equal(await defender.locator('.dojo-target').count(),0);
  if (species) assert.equal(await defender.locator('.actor-name').innerText(),species);
  await sprite.evaluate(image => image.decode());
  const file = new URL(await sprite.getAttribute('src'),page.url()).pathname;
  const id = file.match(/\/assets\/pokemon\/(\d+)\.(?:gif|png)$/)?.[1];
  const pokemon = byId(id);
  assert.ok(pokemon,`Unknown portrait ${file}`);
  assert.deepEqual(pokemonTypes(pokemon,era).sort(),[...types].sort());
}

async function assertTargetArt(page, types) {
  const defender = page.locator('.battle-actor.defender');
  assert.equal(await defender.locator('.actor-name').innerText(),'Type-only target');
  assert.equal(await defender.locator('.pokemon-sprite, .dummy-ball').count(),0);
  const target = defender.locator('.dojo-target');
  assert.equal(await target.count(),1);
  const art = target.locator('img.dojo-target-art');
  assert.equal(await art.count(),1);
  await art.evaluate(image => image.decode());
  const emblems = target.locator('.dojo-target-emblem');
  assert.deepEqual((await emblems.evaluateAll(elements => elements.map(el => el.dataset.type))).sort(), [...types].sort());
  assert.ok(await target.evaluate(el => {
    const art = el.querySelector('.dojo-target-art');
    const scene = el.closest('.battle-scene').getBoundingClientRect();
    return art.naturalWidth > 0 && [art, ...el.querySelectorAll('.dojo-target-emblem')].every(part => {
      const rect = part.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.left >= scene.left && rect.right <= scene.right &&
        rect.top >= scene.top && rect.bottom <= scene.bottom;
    });
  }), 'Art and each type emblem must fit inside the battle scene');
}

export async function runEraTrainerChecks(run, base) {
  await run('Grass/Water and pure Ghost use real portraits across chart eras and move examples', async page => {
    for (const era of ['1','2','6']) {
      const questions = [{a:'Fire',ds:['Grass','Water']}, {a:'Ice',ds:['Water','Grass']}];
      // The named Dragon example is from Crystal; the modern Water example is from Let's Go.
      if (era === '2') questions.push({a:'Dragon',ds:['Grass','Water']});
      if (era === '6') questions.push({a:'Water',ds:['Water','Grass']});
      await resumePractice(page,base,'dual',questions,era);
      for (const {a, ds} of questions) {
        await assertSpeciesPortrait(page, ds, era, 'Lotad');
        await assertDefendingTypes(page, ds);
        await page.locator(`[data-answer="${a === 'Water' ? 0.25 : 1}"]`).click();
        await page.locator('.feedback.good').waitFor();
        await page.locator('[data-action="next"]').click();
      }
    }
    await resumePractice(page,base,'defense',[{a:'Normal',ds:['Ghost']}],'1');
    await assertSpeciesPortrait(page, ['Ghost'], '1');
    await assertDefendingTypes(page,['Ghost']);
    await page.locator('[data-answer="0"]').click();
    await page.locator('.feedback.good').waitFor();
  }, {viewport:{width:320,height:568}});

  await run('Electric/Rock always shows Alolan Geodude regardless of the game cited for the move', async page => {
    const questions = [
      {a:'Water',ds:['Electric','Rock']}, {a:'Dark',ds:['Rock','Electric']},
      {a:'Fire',ds:['Electric','Rock']}, {a:'Ice',ds:['Rock','Electric']}
    ];
    for (const width of [1365,320]) {
      await page.setViewportSize({width,height:width === 320 ? 568 : 900});
      await page.emulateMedia({reducedMotion:width === 320 ? 'reduce' : 'no-preference'});
      await resumePractice(page,base,'dual',questions);
      for (const {a, ds} of questions) {
        await assertSpeciesPortrait(page, ds, '6', 'Alolan Geodude');
        await assertDefendingTypes(page, ds);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const value = dualEffectiveness(a, ds, '6');
        await page.locator(`[data-answer="${value}"]`).click();
        await page.locator('.feedback.good').waitFor();
        await page.locator('[data-action="next"]').click();
      }
    }
  });

  await run('Fresh dual-type practice shows one real Pokémon on every turn; an older theoretical round still scores', async page => {
    await page.goto(base+'#practice');
    await page.locator('[data-mode="dual"]').click();
    const round = JSON.parse(await lessonSession(page));
    assert.equal(round.mode,'dual');
    assert.equal(round.questions.length,10);
    for (const {ds,value} of round.questions) {
      assert.equal(ds.length,2);
      await assertSpeciesPortrait(page, ds, round.era);
      await assertDefendingTypes(page,ds);
      await page.locator(`[data-answer="${value}"]`).click();
      await page.locator('.feedback.good').waitFor();
      await page.locator('[data-action="next"]').click();
    }
    await page.locator('.result-panel').waitFor();

    // A session saved before real-type filtering can contain a pair no species has.
    const ds = ['Normal','Bug'];
    await resumePractice(page,base,'dual',[{a:'Fire',ds}]);
    await assertTargetArt(page,ds);
    await assertDefendingTypes(page,ds);
    await page.locator('.dojo-target-emblem').first().click();
    assert.equal(new URL(page.url()).hash,'#practice');
    assert.equal(await page.getByRole('dialog').count(),0);
    await page.locator('[data-answer="1"]').click();
    assert.match(await page.locator('.feedback.bad').innerText(),/2×/);
    await page.locator('[data-action="next"]').click();
    await page.locator('.result-panel').waitFor();
    await page.locator('.nav-item[data-nav="progress"]').click();
    const previous = page.locator('.notebook tr').filter({has:page.locator('[data-pair="Fire>Bug+Normal"]')});
    assert.match(await previous.innerText(),/Past practice/);
    assert.match(await previous.innerText(),/0\s*\/\s*1/);
    await page.locator('#progress-filter').selectOption('review');
    assert.equal(await previous.count(),0);
  }, {viewport:{width:320,height:568}});

  await run('The chart calculator offers real defending types and names the matching Pokémon in every chart era', async page => {
    await page.goto(base+'#chart');
    const first = page.getByRole('combobox',{name:'Defender type 1',exact:true});
    const second = page.getByRole('combobox',{name:'Defender type 2',exact:true});
    const result = page.locator('#calc-result');
    for (const era of ['1','2','6']) {
      await page.locator('#era').selectOption(era);
      assert.equal(await first.inputValue(),'Fire');
      assert.equal(await second.inputValue(),'Flying');
      assert.equal(await result.locator('span').textContent(),'Charizard · 2 × 2 = 4×');
      await page.locator('#calc-attack').selectOption('Grass');
      assert.equal(await result.locator('span').textContent(),'Charizard · ½ × ½ = ¼×');
      await page.getByRole('combobox',{name:'Attacking move',exact:true}).selectOption('Ground');
      await first.selectOption('Electric');
      await second.selectOption('Rock');
      assert.match(await result.locator('b').innerText(),/^4×/);
      assert.match(await result.innerText(),/Alolan Geodude/);
      await first.selectOption('Normal');
      assert.ok(!(await second.locator('option').allTextContents()).includes('Bug'));
      assert.ok(await result.innerText());
    }
  }, {viewport:{width:320,height:568}});

  await run('Regular practice teaches generation changes after correct and incorrect answers and opens the exception trainer', async page => {
    await resumePractice(page,base,'attack',[
      {a:'Ghost',ds:['Steel']}, {a:'Bug',ds:['Poison']}, {a:'Water',ds:['Fire']}
    ]);
    const note = page.locator('.feedback .era-note');
    const next = page.locator('[data-action="next"]');
    assert.equal(await note.count(),0);
    await page.locator('[data-answer="1"]').click();
    const ghost = await note.innerText();
    for (const text of ['Ghost','Steel','½× in Gen II–V','1× in Gen VI+']) assert.ok(ghost.includes(text),ghost);
    await next.click();
    // This incorrect guess fits neither era. The learner should still see the historical rule.
    await page.locator('[data-answer="1"]').click();
    const bug = await note.innerText();
    for (const text of ['Bug','Poison','2× in Gen I','½× in Gen II–V and Gen VI+']) assert.ok(bug.includes(text),bug);
    assert.ok(await next.evaluate(button => {
      const bounds = button.getBoundingClientRect();
      return document.activeElement === button && bounds.top >= 0 && bounds.bottom <= innerHeight;
    }));
    await next.click();
    await page.locator('[data-answer="2"]').click();
    await page.locator('.feedback.good').waitFor();
    assert.equal(await note.count(),0,'Water against Fire has the same result in every chart');
    await next.click();
    assert.deepEqual(await page.locator('.result-panel .era-note').allInnerTexts(),[ghost,bug]);
    await page.locator('.result-panel').getByRole('link',{name:'Practice generation differences'}).click();
    await page.getByRole('heading',{name:'Generation differences',exact:true}).waitFor();
    assert.equal(new URL(page.url()).hash,'#generations');
    assert.equal(await side(page,'from').inputValue(),'2');
    assert.equal(await side(page,'to').inputValue(),'6');

    await action(page,'swap').click();
    await action(page,'start').click();
    const prompt = await page.locator('#era-question').innerText();
    await page.locator('[data-era-action="answer"][data-value="0.5"]').click();
    const savedFeedback = await page.locator('.era-feedback').innerText();
    await resumePractice(page,base,'attack',[{a:'Ice',ds:['Fire']}]);
    await page.locator('[data-answer="0.5"]').click();
    await next.click();
    await page.locator('.result-panel').getByRole('link',{name:'Resume generation drill'}).click();
    assert.equal(await page.locator('#era-question').innerText(),prompt);
    assert.equal(await page.locator('.era-feedback').innerText(),savedFeedback);
    await action(page,'compare').click();
    assert.equal(await side(page,'from').inputValue(),'6');
    assert.equal(await side(page,'to').inputValue(),'2');
  }, {viewport:{width:320,height:568}});

  await run('Charizard keeps its portrait and type symbols, and a missed move explains the chosen attack across eras', async page => {
    await resumePractice(page,base,'dual',[{a:'Ice',ds:['Fire','Flying']}]);
    await assertCharizardTypes(page);
    await page.locator('[data-answer="1"]').click();
    assert.match(await page.locator('.feedback.good .calculation').textContent(), /½ × 2 = 1×/);
    const dualNote = await page.locator('.feedback.good .era-note').innerText();
    for (const text of ['Ice','Fire','Flying','2× in Gen I','1× in Gen II–V and Gen VI+']) assert.ok(dualNote.includes(text),dualNote);
    await page.locator('[data-action="next"]').click();

    const squirtle = BATTLE_SETS['6'].find(set => set.pokemonId === 7);
    await resumePractice(page,base,'moves',[{
      a:'Water', ds:['Fire','Flying'], ...squirtle, targetId:6
    }]);
    await assertCharizardTypes(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator(`[data-move="${squirtle.moves.findIndex(move => move.type === 'Ice')}"]`).click();
    const history = await page.locator('.feedback.bad .era-note').innerText();
    assert.equal(history,dualNote);
    await page.locator('[data-action="next"]').click();
    const row = page.locator('.result-panel .review-row').first();
    assert.deepEqual(await row.locator('.review-matchup .type-symbol-badge').allTextContents(),['Fire','Flying']);
    assert.equal(await row.locator('.era-note').innerText(),history);
    assert.match(await row.innerText(),/Best choice/);
  }, {viewport:{width:320,height:568}});

  await run('Era comparison distinguishes rule changes from added types and drills both eras on a phone', async page => {
    await page.goto(base+'#chart');
    await page.locator('#era').selectOption('1');
    const before = await progress(page);
    await page.locator('.topbar [data-nav="generations"]').click();
    await page.getByRole('heading',{name:'Generation differences',exact:true}).waitFor();
    assert.equal(await side(page,'from').inputValue(), '1');
    assert.equal(await side(page,'to').inputValue(), '6');
    await side(page,'from').selectOption('2');
    const changes = page.locator('.era-change-table tr[data-matchup]');
    assert.equal(await changes.count(), 2);
    for (const attack of ['Ghost','Dark']) {
      assert.deepEqual(await valuesFor(page, attack+'>Steel'), ['½×','1×']);
    }
    assert.match(await page.locator('.era-types-note').innerText(), /Fairy/);
    await side(page,'from').selectOption('1');
    await side(page,'to').selectOption('2');
    assert.equal(await changes.count(), 4);
    assert.deepEqual(await valuesFor(page,'Ghost>Psychic'), ['0×','2×']);
    assert.deepEqual(await valuesFor(page,'Poison>Bug'), ['2×','1×']);
    const note = await page.locator('.era-types-note').innerText();
    assert.match(note,/Dark/);
    assert.match(note,/Steel/);
    await action(page,'swap').click();
    assert.equal(await side(page,'from').inputValue(), '2');
    assert.equal(await side(page,'to').inputValue(), '1');
    assert.deepEqual(await valuesFor(page,'Ghost>Psychic'), ['2×','0×']);
    assert.equal(await page.locator('#era').inputValue(), '1');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({width:690,height:720});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({width:320,height:568});

    await side(page,'to').selectOption('6');
    await action(page,'start').click();
    const questions = new Set();
    for (let index = 0; index < 4; index++) {
      const prompt = page.locator('#era-question');
      await prompt.waitFor();
      assert.equal(await page.locator('.era-change-table:visible').count(), 0);
      assert.equal(await page.locator('.era-feedback:visible').count(), 0);
      const key = await prompt.getAttribute('data-matchup');
      const era = await prompt.getAttribute('data-question-era');
      assert.ok(['Ghost>Steel','Dark>Steel'].includes(key));
      assert.ok(['2','6'].includes(era));
      questions.add(era+' '+key);
      const [attack,defend] = key.split('>');
      const other = era === '2' ? '6' : '2';
      const value = effectiveness(attack,defend,index === 0 ? other : era);
      await page.locator(`[data-era-action="answer"][data-value="${value}"]`).click();
      const verdict = page.locator('.era-feedback');
      assert.equal(await verdict.getAttribute('data-correct'),String(index !== 0));
      const feedback = await verdict.innerText();
      for (const id of [era,other]) {
        assert.ok(feedback.includes(ERAS[id].short),feedback);
        assert.ok(feedback.includes(multiplier(effectiveness(attack,defend,id))),feedback);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(await action(page,'next').evaluate(button => {
        const bounds = button.getBoundingClientRect();
        return document.activeElement === button && bounds.top >= 0 && bounds.bottom <= innerHeight;
      }));
      await action(page,'next').click();
    }
    assert.equal(questions.size,4);
    await page.locator('#era-results').waitFor();
    assert.match(await page.locator('#era-score').innerText(),/3\s*\/\s*4/);
    assert.equal(await progress(page),before);
    assert.equal(await lessonSession(page),null);
    await action(page,'start').click();
    assert.ok(await page.locator('#era-question').isVisible());
    assert.equal(await page.locator('.era-feedback:visible').count(),0);
  }, {viewport:{width:320,height:640}});

  await run('Visiting and refreshing the exception drill preserves a hinted Ground Zero question and its score', async page => {
    await page.goto(base+'#learn');
    await page.locator('[data-lesson="basics"]').click();
    await page.locator('[data-action="lesson-start"]').click();
    await page.locator('[data-answer="2"]').click();
    await page.locator('[data-action="next"]').click();
    await page.locator('[data-action="hint"]').click();
    const history = await progress(page);
    const original = await lessonSession(page);
    await page.locator('.topbar [data-nav="generations"]').click();
    await action(page,'start').click();
    const prompt = page.locator('#era-question');
    const key = await prompt.getAttribute('data-matchup');
    const era = await prompt.getAttribute('data-question-era');
    await page.locator('[data-era-action="answer"][data-value="0"]').click();
    await page.reload();
    await page.locator('.era-feedback').waitFor();
    assert.equal(await prompt.getAttribute('data-matchup'),key);
    assert.equal(await prompt.getAttribute('data-question-era'),era);
    assert.equal(await progress(page),history);
    assert.equal(await lessonSession(page),original);
    await page.locator('.chart-lesson-return [data-nav="practice"]').click();
    await page.locator('.hint-box').waitFor();
    assert.equal(await lessonSession(page),original);
    assert.equal(await progress(page),history);
  });
}
