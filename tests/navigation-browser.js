import assert from 'node:assert/strict';
import { SESSION_KEY } from '../src/session.js';
import { STORAGE_KEY } from '../src/progress.js';
import { ERAS, LABELS, mnemonic, multiplier } from '../src/data.js';

function readSession(page) {
  return page.evaluate(key => JSON.parse(sessionStorage.getItem(key)),SESSION_KEY);
}

async function matchupContext(page) {
  const actors = await page.locator('.battle-scene .actor-name').allTextContents();
  assert.equal(actors.length,2,'Both the attacker and defender should remain in the question.');
  return {actors,position:await page.locator('.session-header b').innerText()};
}

async function assertFocusedAndVisible(locator) {
  const state = await locator.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    const sidebar = document.querySelector('.sidebar');
    const stickyHeader = getComputedStyle(sidebar).position === 'sticky';
    const obscuredTop = stickyHeader ? sidebar.getBoundingClientRect().bottom : 0;
    return {
      focused: document.activeElement === element,
      visible: bounds.top >= obscuredTop - 1 && bounds.bottom <= innerHeight + 1,
      bounds: [bounds.top,bounds.bottom],
    };
  });
  assert.ok(state.focused,'The intended quiz control or heading should hold focus.');
  assert.ok(state.visible,`The intended quiz control or heading should be in view, got ${state.bounds}.`);
}

async function clickWithoutScrolling(page,locator) {
  const box = await locator.boundingBox();
  assert.ok(box);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  assert.ok(await locator.evaluate((button,point) => button.contains(document.elementFromPoint(point.x,point.y)),{x,y}));
  await page.mouse.click(x,y);
}

export async function runNavigationBrowserChecks(run,base) {
  for (const viewport of [{width:320,height:450},{width:1365,height:900}]) {
    await run(`Hint feedback and lesson navigation keep Continue in view at ${viewport.width}px`,async page=>{
      await page.goto(base);
      await page.locator('[data-action="continue"]').click();
      await assertFocusedAndVisible(page.locator('main h1'));
      await page.locator('[data-action="lesson-start"]').click();
      await assertFocusedAndVisible(page.locator('.battle-panel h1'));

      await page.locator('[data-action="hint"]').click();
      await assertFocusedAndVisible(page.locator('.hint-box'));
      const {questions} = await readSession(page);
      const wrong = questions[0].value === 0 ? 1 : 0;
      await page.locator(`[data-answer="${wrong}"]`).click();
      const next = page.locator('[data-action="next"]');
      await assertFocusedAndVisible(next);
      assert.match(await page.locator('.feedback.bad').textContent(),/Hint used/);
      await clickWithoutScrolling(page,next);
      await assertFocusedAndVisible(page.locator('.battle-panel h1'));

      for (let index = 1; index < questions.length; index++) {
        const last = index === questions.length - 1;
        const correct = questions[index].value;
        const choice = last ? (correct === 0 ? 1 : 0) : correct;
        await page.locator(`[data-answer="${choice}"]`).click();
        await assertFocusedAndVisible(next);
        if (last) {
          await page.locator('.feedback.bad').waitFor();
          assert.match(await next.innerText(),/result|finish/i);
        }
        if (index === 1) {
          await page.locator('[data-action="previous-question"]').click();
          await assertFocusedAndVisible(page.locator('.lesson-review h1'));
          await page.locator('[data-action="next-review-question"]').click();
          await assertFocusedAndVisible(next);
        }
        await page.keyboard.press('Enter');
      }
      await assertFocusedAndVisible(page.locator('.result-panel h2'));
      await page.locator('[data-action="next-lesson"]').click();
      await assertFocusedAndVisible(page.locator('main h1'));
    },{viewport});
  }

  await run('Dual hints explain both factors and keep Next visible after a miss',async page=>{
    await page.goto(base+'#practice');
    await page.locator('[data-mode="dual"]').click();
    await page.locator('[data-action="hint"]').click();
    assert.match(await page.locator('.hint-box').textContent(),/Multiply both matchup factors/);
    const {questions} = await readSession(page);
    const wrong = questions[0].value === 0 ? 1 : 0;
    await page.locator(`[data-answer="${wrong}"]`).click();
    const next = page.locator('[data-action="next"]');
    await assertFocusedAndVisible(next);
    await clickWithoutScrolling(page,next);
    await assertFocusedAndVisible(page.locator('.battle-panel h1'));
  },{viewport:{width:320,height:450}});

  await run('Move choice feedback keeps Next battle in view on a narrow screen',async page=>{
    await page.goto(base+'#practice');
    await page.locator('[data-mode="moves"]').click();
    await page.locator('[data-move="0"]').click();
    const next = page.locator('[data-action="next"]');
    await assertFocusedAndVisible(next);
    await clickWithoutScrolling(page,next);
    await assertFocusedAndVisible(page.locator('.battle-panel h1'));
    assert.equal((await readSession(page)).index,1);

    await page.locator('[data-action="exit"]').click();
    await page.getByRole('dialog').getByRole('button',{name:'Leave session',exact:true}).click();
    await assertFocusedAndVisible(page.getByRole('heading',{name:'The practice arena'}));
  },{viewport:{width:320,height:450}});

  await run('A missed Ground Zero question keeps its matchup through correction, retry, and refresh',async page=>{
    await page.goto(base+'#learn');
    await page.locator('[data-lesson="basics"]').click();
    await page.locator('[data-action="lesson-start"]').click();
    const {questions,era} = await readSession(page);
    const q = questions[0];
    const wrong = q.value === 0 ? 1 : 0;
    const context = await matchupContext(page);
    await page.locator(`[data-answer="${wrong}"]`).click();
    const feedback = page.locator('.feedback.bad');
    const correction = await feedback.innerText();
    const comparison = feedback.locator('.answer-comparison > div');
    assert.equal(await comparison.filter({hasText:'Your answer'}).locator('b').innerText(),multiplier(wrong));
    assert.equal(await comparison.filter({hasText:'Correct answer'}).locator('b').innerText(),multiplier(q.value));
    assert.ok(correction.includes(mnemonic(q.a,q.ds[0],era)));
    assert.doesNotMatch(await page.locator('.battle-panel').innerText(),/New matchup unlocked/i);
    const progress = () => page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY);
    const original = await progress();
    const retry = page.locator('[data-action="retry"]');
    const scene = await page.locator('.battle-scene').elementHandle();
    await retry.click();
    assert.ok(await scene.evaluate(el=>el===document.querySelector('.battle-scene')),'Retrying should preserve the battle scene.');
    assert.deepEqual(await matchupContext(page),context);
    await assertFocusedAndVisible(page.locator('[data-answer]:enabled').first());
    assert.equal(await page.locator('.feedback:visible, .answer-option.correct, .answer-option.incorrect').count(),0);
    await page.reload();
    await page.locator('[data-answer]:enabled').first().waitFor();
    assert.deepEqual(await matchupContext(page),context);
    const retryScene = await page.locator('.battle-scene').elementHandle();
    const explanation = page.locator('.retry-explanation');
    await explanation.locator('summary').click();
    assert.ok((await explanation.innerText()).includes(mnemonic(q.a,q.ds[0],era)));
    assert.equal((await readSession(page)).retry.choice,null);
    assert.equal(await page.locator('[data-answer]:enabled').count(),4);
    assert.deepEqual(await matchupContext(page),context);
    await explanation.locator('summary').click();
    assert.equal(await explanation.evaluate(detail=>detail.open),false);
    const outcomes = [0,.5,1,2];
    const secondMiss = outcomes.find(value=>value!==wrong && value!==q.value);
    await page.keyboard.press(String(outcomes.indexOf(secondMiss)+1));
    await feedback.waitFor();
    assert.equal(await comparison.filter({hasText:'Your retry'}).locator('b').innerText(),multiplier(secondMiss));
    assert.equal(await progress(),original);
    await retry.click();
    await page.keyboard.press(String(outcomes.indexOf(q.value)+1));
    const retryResult = page.locator('.feedback.good');
    assert.match(await retryResult.innerText(),/Correct on retry/i);
    assert.ok(await retryScene.evaluate(el=>el===document.querySelector('.battle-scene')));
    assert.deepEqual(await matchupContext(page),context);
    await assertFocusedAndVisible(page.locator('[data-action="next"]'));
    await page.reload();
    await page.locator('.feedback.good').waitFor();
    assert.equal(await progress(),original);
    await page.locator('[data-action="next"]').click();
    const current = await readSession(page);
    assert.equal(current.index,1);
    assert.equal(current.retry,null);
    assert.deepEqual(current.answers,[{value:wrong,correct:false,assisted:false}]);
    await page.locator('[data-action="previous-question"]').click();
    assert.equal(await page.locator('.lesson-review .feedback.bad').count(),1);
    assert.equal(await progress(),original);
  },{viewport:{width:320,height:450}});

  await run('Dual and move-choice corrections teach the right types and retries preserve the first score',async page=>{
    for (const mode of ['dual','moves']) {
      await page.goto(base+'#practice');
      await page.locator(`[data-mode="${mode}"]`).click();
      const {questions,era} = await readSession(page);
      const q = questions[0];
      const moves = mode === 'moves';
      const wrong = moves ? q.moves.findIndex(m=>m.value!==q.value) : q.value===0 ? 1 : 0;
      const right = moves ? q.moves.findIndex(m=>m.value===q.value) : q.value;
      const attribute = moves ? 'data-move' : 'data-answer';
      assert.equal(await page.locator('.question-rules').textContent(), ERAS[era].name + ' rules');
      const context = await matchupContext(page);
      await page.locator(`[${attribute}="${wrong}"]`).click();
      const before = await page.evaluate(k=>localStorage.getItem(k),STORAGE_KEY);
      const text = await page.locator('.feedback.bad').textContent();
      if (moves) {
        assert.match(text,/best move/i);
        assert.deepEqual(await page.locator('[data-move]:disabled .move-outcome').allTextContents(),
          q.moves.map(m => multiplier(m.value) + ' · ' + LABELS[m.value]));
        assert.ok(text.includes(q.moves[wrong].move));
        assert.ok(text.includes(q.moves[right].move));
      }
      for (const defender of q.ds) assert.ok(text.includes(mnemonic(moves?q.moves[right].type:q.a,defender,era)));
      await page.locator('[data-action="retry"]').click();
      await assertFocusedAndVisible(page.locator(`[${attribute}]:enabled`).first());
      assert.equal(await page.locator('.question-rules').textContent(), ERAS[era].name + ' rules');
      assert.equal(await page.locator('.move-option.correct, .move-option:disabled').count(), 0);
      assert.deepEqual(await matchupContext(page),context);
      await page.locator(`[${attribute}="${right}"]`).click();
      await page.locator('.feedback.good').waitFor();
      assert.equal(await page.evaluate(k=>localStorage.getItem(k),STORAGE_KEY),before);
      assert.equal((await readSession(page)).answers[0].correct,false);
      await page.locator('[data-action="next"]').click();
      await page.locator('[data-action="exit"]').click();
      await page.getByRole('dialog').getByRole('button',{name:'Leave session',exact:true}).click();
    }
  });

  await run('Daily gym and challenge keep the first attempt and offer no retries',async page=>{
    for (const mode of ['daily','challenge']) {
      await page.goto(base+'#practice');
      await page.locator(`[data-mode="${mode}"]`).click();
      const q = (await readSession(page)).questions[0];
      await page.locator(`[data-answer="${q.value===0?1:0}"]`).click();
      await page.locator('.feedback.bad').waitFor();
      assert.equal(await page.locator('[data-action="retry"]').count(),0);
      await page.locator('[data-action="next"]').click();
      assert.equal((await readSession(page)).index,1);
      await page.locator('[data-action="exit"]').click();
      await page.getByRole('dialog').getByRole('button',{name:'Leave session',exact:true}).click();
    }
  });
}
