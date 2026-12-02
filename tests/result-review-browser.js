import assert from 'node:assert/strict';
import { LESSONS, multiplier } from '../src/data.js';
import { freshState, STORAGE_KEY } from '../src/progress.js';
import { SESSION_KEY } from '../src/session.js';

const readSession = page => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), SESSION_KEY);
const readProgress = page => page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
const nextQuestion = page => page.locator('[data-action="next"]').click();
const retake = page => page.locator('[data-action="retake-missed"]');
const originalResults = page => page.locator('[data-action="original-results"]');

export async function runResultReviewChecks(run, base) {
  await run('A lesson retake keeps first-answer misses, survives refresh, and returns to the original score', async page => {
    await page.goto(base+'#learn');
    await page.locator('[data-lesson="dual"]').click();
    await page.locator('[data-action="lesson-start"]').click();
    const {questions} = await readSession(page);
    const missed = [0, 3, 6];
    for (const [index, q] of questions.entries()) {
      if (index === 1) await page.locator('[data-action="hint"]').click();
      const value = missed.includes(index) ? (q.value === 0 ? 1 : 0) : q.value;
      await page.locator(`[data-answer="${value}"]`).click();
      if (index === missed[0]) {
        await page.locator('[data-action="retry"]').click();
        await page.locator(`[data-answer="${q.value}"]`).click();
      }
      await nextQuestion(page);
    }
    const summary = page.locator('.result-panel');
    const original = await readSession(page);
    const saved = await readProgress(page);
    assert.equal(original.answers.filter(answer => answer.correct).length, 5);
    assert.equal(original.answers.filter(answer => answer.correct && !answer.assisted).length, 4);
    assert.equal(await retake(page).textContent(), 'Retake missed questions (3)');
    await retake(page).click();
    const pickedKeys = missed.map(index => questions[index].key);
    assert.deepEqual((await readSession(page)).questions.map(q => q.key), pickedKeys);
    assert.equal(await page.locator('[data-answer]').count(), 6);
    await page.locator(`[data-answer="${questions[0].value}"]`).click();
    await nextQuestion(page);
    await page.reload();
    await page.locator('.battle-panel').waitFor();
    const resumed = await readSession(page);
    assert.equal(resumed.index, 1);
    assert.deepEqual(resumed.questions.map(q => q.key), pickedKeys);
    assert.equal(resumed.answers[0].correct, true);
    for (const [index, q] of resumed.questions.entries()) {
      if (index === 0) continue;
      const value = index === 1 ? (q.value === 0 ? 1 : 0) : q.value;
      await page.locator(`[data-answer="${value}"]`).click();
      await nextQuestion(page);
    }
    assert.equal(await retake(page).textContent(), 'Retake missed questions (1)');
    await retake(page).click();
    assert.deepEqual((await readSession(page)).questions.map(q => q.key), [pickedKeys[1]]);
    await page.locator(`[data-answer="${questions[3].value}"]`).click();
    await nextQuestion(page);
    await summary.waitFor();
    assert.equal(await retake(page).count(), 0, 'A perfect correction round has nothing left to retake');
    assert.equal(await readProgress(page), saved, 'Correction rounds must preserve all recorded progress');
    await originalResults(page).click();
    assert.deepEqual((await readSession(page)).answers, original.answers);
    assert.equal(await summary.locator('.review-row').count(), questions.length);
    assert.equal(await retake(page).textContent(), 'Retake missed questions (3)');
    assert.ok(await summary.getByRole('button',{name:'Retake lesson quiz'}).isVisible());
  });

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
    const history = await readProgress(page);
    await retake(page).click();
    await page.reload();
    await page.locator('.move-choice-panel').waitFor();
    const repeat = await readSession(page);
    assert.equal(repeat.questions.length, 1);
    const [battle] = repeat.questions;
    assert.deepEqual([battle.pokemonId,battle.targetId,battle.game],[missed.pokemonId,missed.targetId,missed.game]);
    assert.deepEqual(battle.moves.map(m => m.moveId), missed.moves.map(m => m.moveId));
    await page.locator(`[data-move="${battle.moves.findIndex(m => m.value === battle.value)}"]`).click();
    await nextQuestion(page);
    assert.equal(await retake(page).count(), 0);
    await originalResults(page).click();
    assert.equal(await page.locator('.result-panel .review-row').nth(missedIndex).innerText(), text);
    assert.equal(await readProgress(page), history);
  }, {viewport:{width:320,height:600}});
}
