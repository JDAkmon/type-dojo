import assert from 'node:assert/strict';
import {STORAGE_KEY} from '../src/progress.js';
import {SESSION_KEY} from '../src/session.js';

export async function runLearningBackBrowserTests(run, base) {
  await run('Ground Zero Previous skips unavailable lessons and reviews answers without rescoring', async page => {
    const readSession = () => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), SESSION_KEY);
    const readProgress = () => page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
    await page.goto(`${base}#learn`);
    await page.locator('#era').selectOption('1');
    await page.locator('[data-lesson="dual"]').click();
    await page.getByRole('button', {name:'Previous lesson'}).click();
    await page.getByRole('heading', {name:'Expect the unexpected'}).waitFor();
    await page.getByRole('button', {name:'All lessons'}).click();
    await page.locator('[data-lesson="basics"]').click();
    await page.getByRole('button', {name:'Try what you learned'}).click();
    assert.equal(await page.getByRole('button', {name:'Previous question'}).count(), 0);

    const correct = (await readSession()).questions[0].value;
    await page.locator(`[data-answer="${correct}"]`).click();
    await page.locator('[data-action="next"]').click();
    await page.locator('[data-action="hint"]').click();
    const before = await readProgress();
    const liveQuestion = await readSession();
    await page.getByRole('button', {name:'Previous question'}).click();
    await page.getByRole('heading', {name:'Review question 1'}).waitFor();
    await page.keyboard.press('1');
    await page.reload();
    await page.getByRole('heading', {name:'Review question 1'}).waitFor();
    assert.equal(await page.locator('[data-answer]').count(), 0);
    assert.equal(await readProgress(), before);
    await page.getByRole('button', {name:'Back to current question'}).click();
    assert.equal(await page.locator('.hint-box').count(), 1);
    assert.deepEqual(await readSession(), liveQuestion);
    assert.equal(await readProgress(), before);
  });
}
