import assert from 'node:assert/strict';
import { LESSONS, multiplier } from '../src/data.js';
import { freshState, STORAGE_KEY } from '../src/progress.js';
import { SESSION_KEY } from '../src/session.js';

const readSession = page => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), SESSION_KEY);

export async function runResultReviewChecks(run, base) {
  await run('A missed last lesson shows both answers and offers to reread or retake the same quiz', async (page, context) => {
    const state = freshState();
    state.eras['6'].lessons = LESSONS.filter(lesson => lesson.id !== 'dual').map(lesson => lesson.id);
    await context.addInitScript(({key, state}) => localStorage.setItem(key, JSON.stringify(state)), {key:STORAGE_KEY, state});
    await page.goto(base+'#learn');
    await page.locator('[data-lesson="dual"]').click();
    const title = await page.locator('main h1').innerText();
    await page.locator('[data-action="lesson-start"]').click();
    const {questions} = await readSession(page);
    for (const q of questions) {
      await page.locator(`[data-answer="${q.value === 0 ? 1 : 0}"]`).click();
      await page.locator('[data-action="next"]').click();
    }
    const results = page.locator('.result-panel');
    await results.waitFor();
    assert.match(await results.locator('.notice').innerText(), /6 of 8 correct without hints/);
    const first = await results.locator('.review-row .review-values').first().innerText();
    assert.ok(first.includes('First answer · 0×') && first.includes('Correct answer · '+multiplier(questions[0].value)));
    assert.equal(await results.locator('[data-action="next-lesson"]').count(), 0);
    assert.ok(await results.getByRole('button',{name:'Retake lesson quiz'}).isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await results.getByRole('button',{name:'Reread this lesson'}).click();
    assert.equal(await page.locator('main h1').innerText(), title);
    assert.ok(await page.locator('[data-action="lesson-start"]').isVisible());
  }, {viewport:{width:320,height:600}});

  await run('Missed move results keep the chosen move and the best move readable on mobile', async page => {
    await page.goto(base+'#practice');
    await page.locator('[data-mode="moves"]').click();
    const {questions} = await readSession(page);
    const missedIndex = questions.findIndex(q => q.moves.some(move => move.value !== q.value));
    assert.ok(missedIndex >= 0);
    for (const [i,q] of questions.entries()) {
      const choice = q.moves.findIndex(move => i === missedIndex ? move.value !== q.value : move.value === q.value);
      await page.locator(`[data-move="${choice}"]`).click();
      await page.locator('[data-action="next"]').click();
    }
    const missed = questions[missedIndex];
    const inferior = missed.moves.find(move => move.value !== missed.value);
    const best = missed.moves.find(move => move.value === missed.value);
    const row = page.locator('.result-panel .review-row').nth(missedIndex);
    const text = await row.innerText();
    for (const label of [inferior.move, 'First answer · '+multiplier(inferior.value), 'Best choice', best.move, multiplier(best.value)]) assert.ok(text.includes(label),label);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }, {viewport:{width:320,height:600}});
}
