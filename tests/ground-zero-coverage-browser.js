import assert from 'node:assert/strict';
import {LESSONS, typesFor} from '../src/data.js';
import {SESSION_KEY} from '../src/session.js';
import {freshState, STORAGE_KEY} from '../src/progress.js';

const action = (page, name) => page.locator(`[data-action="${name}"]`);
const readRound = page => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), SESSION_KEY);

// Drive the actual quiz controls synchronously. This keeps a full run of the
// modern chart practical in CI, including every first answer and results screen.
async function finishRound(page, questions, correct = true) {
  await page.evaluate(({questions, correct}) => {
    for (const question of questions) {
      const value = correct ? question.value : question.value === 0 ? 1 : 0;
      const answer = document.querySelector(`button[data-answer="${value}"]:enabled`);
      if (!answer) throw new Error('Missing answer for ' + question.key);
      answer.click();
      const next = document.querySelector('button[data-action="next"]:enabled');
      if (!next) throw new Error('Missing Continue after ' + question.key);
      next.click();
    }
  }, {questions, correct});
  assert.ok(await page.locator('.result-panel').isVisible());
}

export async function runCourseCoverageChecks(run, base) {
  await run('The six modern Ground Zero chapters score all 324 directed single-type matchups before graduation', async page => {
    await page.goto(base+'#learn');
    await page.locator('[data-lesson="basics"]').click();
    const seen = new Set();
    for (const [chapter, lesson] of LESSONS.entries()) {
      assert.equal(await page.locator('main h1').innerText(), lesson.title);
      await action(page, 'lesson-start').click();
      let set = 0;
      for (;;) {
        const round = await readRound(page);
        assert.equal(round.lesson, lesson.id);
        assert.equal(round.lessonSet ?? 0, set);
        assert.ok(round.questions.length > 0 && round.questions.length <= 8);
        for (const q of round.questions) if (q.ds.length === 1) seen.add(q.key);
        if (set === 1 && lesson.id === 'strange') {
          assert.equal(round.questions.find(q => q.key === 'Poison>Grass')?.value, 2);
        }
        if (set === 1 && lesson.id === 'later') {
          assert.equal(round.questions.find(q => q.key === 'Poison>Fairy')?.value, 2);
          assert.equal(round.questions.find(q => q.key === 'Dark>Fairy')?.value, .5);
        }
        await finishRound(page, round.questions);
        const next = action(page, 'next-lesson-set');
        if (!await next.isVisible()) break;
        assert.equal(await action(page, 'graduation').count(), 0);
        assert.ok(++set < 60, 'A finite course must reach the next chapter');
        await next.click();
      }
      if (chapter < LESSONS.length-1) {
        assert.equal(await action(page, 'graduation').count(), 0);
        assert.ok(await action(page, 'next-lesson').isVisible(), lesson.title);
        await action(page, 'next-lesson').click();
      }
    }
    const types = typesFor('6');
    const expected = new Set(types.flatMap(attack => types.map(defender => attack+'>'+defender)));
    assert.deepEqual(seen, expected);
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).eras['6'], STORAGE_KEY);
    for (const key of expected) assert.ok(saved.records[key]?.attempts > 0, key);
    assert.ok(await action(page, 'graduation').isVisible());
    await action(page, 'graduation').click();
    await page.getByRole('heading', {name:'Your foundation is complete!'}).waitFor();
    await page.reload();
    assert.ok(await page.getByRole('heading', {name:'Your foundation is complete!'}).isVisible());
  });

  await run('Older chapter credit opens the next required set, and a checkpoint carries its exact question and hint to another device', async (page, context) => {
    const oldSave = freshState();
    oldSave.eras['6'].lessons = ['strange'];
    delete oldSave.eras['6'].lessonSets;
    await page.goto(base+'privacy.html');
    await page.evaluate(({key, state}) => localStorage.setItem(key, JSON.stringify(state)), {key:STORAGE_KEY, state:oldSave});
    await page.goto(base+'#learn');
    const chapter = page.locator('[data-lesson="strange"]');
    assert.ok(!await chapter.evaluate(button => button.classList.contains('completed')));
    await chapter.click();
    const notes = page.getByRole('region', {name:'Study this set'});
    const poison = notes.locator('details').filter({hasText:'Poison attacking pure Grass'});
    await poison.locator('summary').press('Enter');
    assert.match(await poison.innerText(), /2×/);
    await action(page, 'lesson-start').click();
    const set = await readRound(page);
    assert.equal(set.lessonSet, 1);
    assert.ok(set.questions.some(q => q.key === 'Poison>Grass'));
    await finishRound(page, set.questions, false);
    const retry = action(page, 'retry-lesson-set');
    assert.ok(await retry.isVisible());
    await retry.click();
    assert.deepEqual((await readRound(page)).questions, set.questions);
    await page.locator(`[data-answer="${set.questions[0].value}"]`).click();
    await action(page, 'next').click();
    await action(page, 'hint').click();
    await page.getByRole('link', {name:'Matchup chart',exact:true}).click();
    await page.reload();
    const expected = await readRound(page);
    assert.equal(expected.lessonSet, 1);
    assert.equal(expected.index, 1);
    assert.equal(expected.hint, true);
    const codeButton = page.getByRole('button', {name:'Checkpoint', exact:true});
    await codeButton.click();
    const dialog = page.getByRole('dialog');
    const quick = await dialog.locator('#current-checkpoint').inputValue();
    assert.match(quick, /^G2-/);
    await dialog.getByRole('button', {name:'Full training code'}).click();
    await page.waitForFunction(previous => {
      const value = document.querySelector('#current-checkpoint').value;
      return value.length > 10 && value !== previous;
    }, quick);
    const full = await dialog.locator('#current-checkpoint').inputValue();
    const destination = await context.browser().newContext({viewport:{width:320,height:640}, reducedMotion:'reduce'});
    try {
      const target = await destination.newPage();
      const enterCode = async code => {
        await target.getByRole('button', {name:'Checkpoint',exact:true}).click();
        const options = target.getByRole('dialog');
        await options.locator('#incoming-checkpoint').fill(code);
        await options.getByRole('button', {name:'Preview checkpoint'}).click();
        await options.getByRole('button', {name:'Resume training'}).click();
        await options.waitFor({state:'hidden'});
      };
      await target.goto(base+'#learn');
      await enterCode(quick);
      const shortResume = await readRound(target);
      assert.equal(shortResume.lessonSet, 1);
      assert.equal(shortResume.index, 1);
      assert.equal(shortResume.hint, true);
      assert.deepEqual(shortResume.questions, expected.questions);
      assert.deepEqual(shortResume.answers, expected.answers);
      await enterCode(full);
      await target.locator('.chart-lesson-return [data-nav="practice"]').click();
      await target.locator('.hint-box').waitFor();
      assert.deepEqual(await readRound(target), expected);
      await finishRound(target, expected.questions.slice(expected.index));
      const next = action(target, 'next-lesson-set');
      assert.ok(await next.isVisible());
      await next.click();
      assert.equal((await readRound(target)).lessonSet, 2);
      assert.equal((await readRound(page)).lessonSet, 1);
    } finally {
      await destination.close();
    }
  }, {viewport:{width:320,height:640}});

  await run('The sixth dojo lets a learner continue through real dual-type applications separately from the required quiz', async page => {
    await page.goto(base+'#learn');
    await page.locator('[data-lesson="dual"]').click();
    await action(page,'dual-applications').click();
    const first = await readRound(page);
    assert.equal(first.dualSet, 0);
    assert.ok(first.questions.length && first.questions.every(q => q.ds.length === 2));
    await finishRound(page, first.questions);
    const progress = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).eras['6'], STORAGE_KEY);
    assert.equal(progress.dualSets, 1);
    assert.ok(!progress.lessons.includes('dual'), 'Optional sets must not pass the required lesson for the learner');
    await action(page,'next-dual-set').click();
    await page.reload();
    const second = await readRound(page);
    assert.equal(second.dualSet, 1);
    const seen = new Set(first.questions.map(q => q.key));
    assert.ok(second.questions.every(q => !seen.has(q.key)));
  }, {viewport:{width:390,height:700}});
}
