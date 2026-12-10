import assert from 'node:assert/strict';
import {dualEffectiveness, multiplier} from '../src/data.js';
import {STORAGE_KEY} from '../src/progress.js';
import {SESSION_KEY} from '../src/session.js';

const action = (page, name) => page.locator(`[data-action="${name}"]`);
const readRun = page => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), SESSION_KEY);
const readSave = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);

async function currentQuestion(page) {
  const run = await readRun(page);
  assert.equal(run.mode, 'quick');
  const q = run.questions[run.index];
  assert.equal(q.value, dualEffectiveness(q.a, q.ds, run.era));
  const prompt = await page.locator('.battle-panel h1').innerText();
  assert.ok(prompt.includes(q.a) && prompt.includes(q.ds[0]), 'The question onscreen should match the one being scored');
  return q;
}

export async function runQuickPracticeChecks(run, base) {
  await run('Quick Practice from Home spaces a missed matchup, survives refresh, and keeps going past 20 answers', async page => {
    await page.goto(base+'#home');
    const start = action(page, 'quick-practice');
    assert.ok(await start.evaluate(button => {
      const bounds = button.getBoundingClientRect();
      return bounds.top >= 0 && bounds.bottom <= innerHeight;
    }), 'A phone user should see the Quick Practice button before scrolling');
    await start.click();
    const first = await currentQuestion(page);
    const wrong = first.value === 0 ? 1 : 0;
    await page.locator(`[data-answer="${wrong}"]`).click();
    assert.ok((await page.locator('.feedback.bad').innerText()).includes(multiplier(first.value)));
    const afterMiss = await readSave(page);
    assert.equal(afterMiss.eras['6'].records[first.key].attempts, 1);
    assert.equal(afterMiss.eras['6'].records[first.key].correct, 0);
    await page.reload();
    await page.locator('.feedback.bad').waitFor();
    assert.equal((await currentQuestion(page)).key, first.key);
    assert.deepEqual(await readSave(page), afterMiss, 'Refreshing feedback should never score the answer again');
    await action(page,'next').focus();
    await page.keyboard.press('Enter');

    let firstRevisit = null;
    const count = 24;
    for (let number = 2; number <= count; number++) {
      const q = await currentQuestion(page);
      if (q.key === first.key && firstRevisit === null) firstRevisit = number;
      if (number === 18) {
        await page.reload();
        await page.locator('[data-answer]').first().waitFor();
        assert.equal((await currentQuestion(page)).key, q.key, 'Reloading a long run should keep the unanswered question');
        assert.match(await page.locator('[data-quick-count]').innerText(), /\b17\b/);
      }
      const choice = page.locator(`[data-answer="${q.value}"]`);
      if (number === 2) {
        const shortcut = await choice.locator('.key').innerText();
        await page.keyboard.down(shortcut);
        await page.keyboard.down(shortcut);
        await page.keyboard.up(shortcut);
        assert.match(await page.locator('[data-quick-count]').innerText(), /\b2\b/, 'Holding a number should score only once');
      } else {
        await choice.click();
      }
      assert.ok((await page.locator('.quick-last-correct').innerText()).includes(multiplier(q.value)));
      assert.notEqual((await currentQuestion(page)).key,q.key,'A correct answer should bring up a fresh matchup immediately');
      assert.equal(await action(page,'next').count(),0);
      assert.ok(await page.locator('[data-answer]').evaluateAll(buttons => buttons.every(button => {
        const bounds = button.getBoundingClientRect();
        return bounds.top >= 0 && bounds.bottom <= innerHeight;
      })), 'Players should be able to answer the next question without scrolling');
    }
    assert.ok(firstRevisit >= 5 && firstRevisit <= 6, 'The first miss should return after a few intervening questions');
    const saved = await readSave(page);
    const records = Object.values(saved.eras['6'].records);
    assert.equal(records.reduce((sum,record) => sum+record.attempts,0), count);
    assert.equal(records.reduce((sum,record) => sum+record.correct,0), count-1);
    assert.equal(saved.eras['6'].records[first.key].wrongAnswers[wrong],1);
    assert.deepEqual(saved.eras['6'].lessons, []);
    await action(page,'quick-finish').click();
    const results = page.locator('.result-panel');
    await results.getByRole('heading',{name:'Quick Practice complete'}).waitFor();
    assert.match(await results.innerText(), /\b24\b/);
    assert.match(await results.innerText(), /\b23\b/);
    await page.reload();
    await results.waitFor();
    assert.deepEqual(await readSave(page),saved);
    await results.getByRole('button',{name:'Keep practicing'}).click();
    const fresh = await currentQuestion(page);
    assert.match(await page.locator('[data-quick-count]').innerText(), /\b0\b/);
    await page.locator(`[data-answer="${fresh.value === 0 ? 1 : 0}"]`).click();
    await action(page,'quick-finish').click();
    await results.waitFor();
    assert.match(await results.innerText(), /0 of 1 correct/i);
  }, {viewport:{width:390,height:844}});

  await run('The arena opens Quick Practice in the selected generation and can end an empty or partly answered run', async page => {
    await page.goto(base+'#practice');
    await page.locator('#era').selectOption('1');
    const before = await readSave(page);
    await action(page,'quick-practice').click();
    assert.equal((await readRun(page)).era,'1');
    await action(page,'quick-finish').click();
    await action(page,'quick-practice').waitFor();
    assert.equal(await readRun(page),null);
    assert.deepEqual(await readSave(page),before);

    await action(page,'quick-practice').click();
    const first = await currentQuestion(page);
    await page.locator(`[data-answer="${first.value}"]`).click();
    await action(page,'quick-finish').click();
    await page.locator('.result-panel').getByRole('heading',{name:'Quick Practice complete'}).waitFor();
    const after = await readSave(page);
    assert.equal(after.eras['1'].records[first.key].attempts,1);
    assert.equal(Object.values(after.eras['1'].records).length,1, 'Finishing must leave the unanswered matchup unscored');
    assert.deepEqual(after.eras['6'],before.eras['6']);
  });
}
