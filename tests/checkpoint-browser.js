import assert from 'node:assert/strict';
import {LESSONS} from '../src/data.js';
import {chapterSets} from '../src/curriculum.js';
import {freshState, recordAnswer, STORAGE_KEY} from '../src/progress.js';
import {SESSION_KEY} from '../src/session.js';

const readProgress = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
const readSession = page => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), SESSION_KEY);
const button = (page, name) => page.getByRole('button', {name, exact:true});

async function openCheckpoint(page) {
  await button(page, 'Checkpoint').click();
  const dialog = page.getByRole('dialog', {name:'Training checkpoint', exact:true});
  await dialog.waitFor();
  return dialog;
}

async function captureCode(page) {
  const dialog = await openCheckpoint(page);
  const code = await dialog.locator('#current-checkpoint').inputValue();
  assert.match(code, /^(?:[A-Z0-9]{4}-[A-Z0-9]{4}|G2-[A-Z0-9-]+)$/);
  await button(dialog, 'Close dialog').click();
  return code;
}

async function preview(page, code) {
  const dialog = await openCheckpoint(page);
  await dialog.getByLabel('Checkpoint code', {exact:true}).fill(code);
  await button(dialog, 'Preview checkpoint').click();
  await button(page.getByRole('dialog'), 'Resume training').waitFor();
}

async function applyCode(page, code) {
  await preview(page, code);
  await button(page.getByRole('dialog'), 'Resume training').click();
}

async function loadSave(page, base, state, route) {
  await page.goto(base);
  await page.evaluate(({key,state}) => localStorage.setItem(key,JSON.stringify(state)), {key:STORAGE_KEY,state});
  await page.goto(base+'#'+route);
  await page.reload();
}

export async function runCheckpointBrowserChecks(run, base) {
  await run('A checkpoint carries first answers across isolated browsers and scores only new questions on the destination', async (source, context) => {
    await source.goto(base+'#learn');
    await source.locator('#era').selectOption('2');
    await source.locator('[data-lesson="basics"]').click();
    await source.locator('[data-action="lesson-start"]').click();
    const questions = (await readSession(source)).questions;

    // Retry and reviewing an old question must never turn the first mistake into credit.
    await source.locator('[data-answer="0"]').click();
    await source.locator('[data-action="retry"]').click();
    await source.locator('[data-answer="'+questions[0].value+'"]').click();
    const retryCode = await captureCode(source);
    await source.locator('[data-action="next"]').click();
    assert.equal(await captureCode(source), retryCode);
    await source.locator('[data-action="hint"]').click();
    await source.locator('[data-answer="'+questions[1].value+'"]').click();
    await source.locator('[data-action="next"]').click();
    await source.locator('[data-answer="'+questions[2].value+'"]').click();
    const code = await captureCode(source);
    await source.locator('[data-action="next"]').click();
    await button(source, 'Previous question').click();
    await source.getByRole('link',{name:'Matchup chart',exact:true}).click();
    assert.equal(await captureCode(source), code, 'Viewing an earlier answer or the chart must keep the live cursor');
    const origin = await readSession(source);
    const sourceProgress = await readProgress(source);

    const destination = await context.browser().newContext({viewport:{width:320,height:600}, reducedMotion:'reduce'});
    try {
      const target = await destination.newPage();
      await target.goto(base);
      await applyCode(target, code.toLowerCase().replace('-', ''));
      await target.locator('.battle-panel').waitFor();
      assert.equal(await target.locator('#era').inputValue(), '2');
      assert.equal(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const resumed = await readSession(target);
      assert.equal(resumed.index, 3);
      assert.equal(resumed.lesson, 'basics');
      assert.deepEqual(resumed.questions, questions);
      assert.deepEqual(resumed.answers, origin.answers);
      assert.equal(resumed.reviewIndex, null);
      assert.equal(resumed.retry, null);
      const imported = (await readProgress(target)).eras['2'];
      assert.equal(imported.xp, 0);
      assert.deepEqual(imported.records, {});

      await target.reload();
      await target.locator('.battle-panel').waitFor();
      assert.deepEqual(await readSession(target), resumed);
      await button(target, 'Previous question').click();
      await target.getByRole('heading', {name:'Review question 3'}).waitFor();
      await button(target, 'Back to current question').click();
      for (const question of questions.slice(3)) {
        await target.locator('[data-answer="'+question.value+'"]').click();
        await target.locator('[data-action="next"]').click();
      }
      await target.locator('.result-panel').waitFor();
      const completed = (await readProgress(target)).eras['2'];
      assert.ok(completed.lessons.includes('basics'), 'Six unaided correct out of eight earns the chapter');
      assert.equal(completed.xp, 50);
      assert.equal(Object.values(completed.records).reduce((sum, record) => sum + record.attempts, 0), 5);
      assert.deepEqual(await readProgress(source), sourceProgress);
    } finally {
      await destination.close();
    }
  });

  await run('Invalid and cancelled checkpoints keep a running round; confirming merges chapters without replacing local records', async (page, context) => {
    const source = await context.browser().newPage();
    let code;
    try {
      const traveling = freshState();
      traveling.era = '1';
      traveling.eras['1'].lessons = ['strange'];
      recordAnswer(traveling.eras['1'], 'Ghost>Psychic', true);
      await loadSave(source, base, traveling, 'learn');
      await source.locator('[data-lesson="physical"]').click();
      code = await captureCode(source);
    } finally {
      await source.close();
    }
    const local = freshState();
    local.eras['1'].lessons = ['elements'];
    recordAnswer(local.eras['1'], 'Water>Fire', false, false, 1000, {selected:0});
    recordAnswer(local.eras['2'], 'Electric>Water', true);
    await loadSave(page, base, local, 'practice');
    await page.locator('[data-mode="daily"]').click();
    await page.locator('[data-answer]').first().click();
    const progress = await readProgress(page);
    const round = await readSession(page);

    const dialog = await openCheckpoint(page);
    const displayed = dialog.getByLabel('Your current code');
    const size = await displayed.evaluate(el => ({visible:el.clientWidth, text:el.scrollWidth}));
    assert.ok(size.text <= size.visible + 1, 'Show the entire code on mobile so it can be copied by hand: '+JSON.stringify(size));
    const field = dialog.getByLabel('Checkpoint code', {exact:true});
    const typo = code.slice(0,-1)+(code.endsWith('A') ? 'B' : 'A');
    await field.pressSequentially(typo);
    await field.press('Enter');
    assert.equal(await page.getByRole('button',{name:'Resume training'}).count(), 0);
    assert.equal(await field.getAttribute('aria-invalid'), 'true');
    assert.ok((await dialog.locator('#checkpoint-error').innerText()).trim());
    assert.ok(await field.isVisible());
    assert.deepEqual(await readProgress(page), progress);
    assert.deepEqual(await readSession(page), round);
    await field.fill(code);
    await button(dialog, 'Preview checkpoint').click();
    assert.match(await dialog.innerText(), /replace the quiz open in this tab/);
    await button(page.getByRole('dialog'), 'Cancel').click();
    assert.ok(await button(page, 'Checkpoint').evaluate(el => el === document.activeElement));
    assert.deepEqual(await readProgress(page), progress);
    assert.deepEqual(await readSession(page), round);
    assert.equal(await page.locator('#era').inputValue(), '6');

    await preview(page, code);
    for (const storage of ['localStorage','sessionStorage']) {
      await page.evaluate(({storage,key}) => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k,v) {
          if (this === window[storage] && (storage === 'sessionStorage' || k === key)) {
            throw new DOMException('Storage is full', 'QuotaExceededError');
          }
          return write.call(this,k,v);
        };
        window.restoreWrites = () => { Storage.prototype.setItem = write; };
      }, {storage,key:STORAGE_KEY});
      await button(page.getByRole('dialog'), 'Resume training').click();
      await page.getByRole('alert').filter({hasText:'could not save the checkpoint'}).waitFor();
      assert.deepEqual(await readProgress(page), progress);
      assert.deepEqual(await readSession(page), round);
      assert.equal(await page.locator('#era').inputValue(), '6');
      await page.evaluate(() => window.restoreWrites());
    }

    // The other tab shares progress and finishes a chapter while the preview is open.
    const other = await context.newPage();
    await other.goto(base+'#learn');
    await other.locator('#era').selectOption('1');
    await other.locator('[data-lesson="basics"]').click();
    await other.locator('[data-action="lesson-start"]').click();
    for (const q of (await readSession(other)).questions) {
      await other.locator('[data-answer="'+q.value+'"]').click();
      await other.locator('[data-action="next"]').click();
    }
    const otherProgress = await readProgress(other);
    await other.close();
    await button(page.getByRole('dialog'), 'Resume training').click();
    await page.getByRole('heading',{name:LESSONS.find(l => l.id==='physical').title, exact:true}).waitFor();
    const merged = await readProgress(page);
    assert.equal(merged.era, '1');
    assert.equal(await readSession(page), null);
    assert.deepEqual(merged.eras['2'], progress.eras['2']);
    assert.deepEqual(merged.eras['6'], progress.eras['6']);
    const target = merged.eras['1'];
    assert.deepEqual(target.lessons.slice().sort(), ['basics','elements','strange']);
    for (const key of ['records','xp','days','daily','battles','challenge']) {
      assert.deepEqual(target[key], otherProgress.eras['1'][key], 'Checkpoint must preserve local '+key);
    }
    await applyCode(page, code);
    assert.deepEqual(await readProgress(page), merged, 'Entering the same code twice must be harmless');
    await page.reload();
    await page.getByRole('heading',{name:LESSONS.find(l => l.id==='physical').title, exact:true}).waitFor();
  }, {viewport:{width:320,height:600}});

  await run('New trainers, a failed final quiz, and a graduated Gen I trainer each resume on the right lesson screen', async page => {
    await page.goto(base);
    const dialog = await openCheckpoint(page);
    const output = dialog.getByLabel('Your current code');
    const beginner = await output.inputValue();
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{writeText(value) {
        if (window.clipboardDenied) return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
        window.copiedText = value;
        return Promise.resolve();
      }}});
    });
    await button(dialog, 'Copy code').click();
    assert.equal(await page.evaluate(() => window.copiedText), beginner);
    await page.evaluate(() => { window.clipboardDenied = true; });
    await button(dialog, 'Copy code').click();
    assert.ok(await output.evaluate(el => el===document.activeElement && el.selectionStart===0 && el.selectionEnd===el.value.length));
    await button(dialog, 'Close dialog').click();
    await applyCode(page, beginner);
    await page.getByRole('heading',{name:'The first three', exact:true}).waitFor();
    assert.equal((await readProgress(page)).eras['6'].xp, 0);

    const state = freshState();
    state.era = '1';
    state.eras['1'].lessons = ['basics','elements','physical','strange'];
    state.eras['1'].lessonSets = {};
    for (const id of state.eras['1'].lessons) {
      const count = chapterSets(id, '1').length;
      if (count > 1) state.eras['1'].lessonSets[id] = count;
    }
    await loadSave(page, base, state, 'learn');
    await page.locator('[data-lesson="dual"]').click();
    await page.locator('[data-action="lesson-start"]').click();
    const {questions} = await readSession(page);
    for (const [i, q] of questions.entries()) {
      const value = i < 3 ? (q.value === 0 ? 1 : 0) : q.value;
      await page.locator('[data-answer="'+value+'"]').click();
      if (i < questions.length-1) await page.locator('[data-action="next"]').click();
    }
    const repeat = await captureCode(page);
    await page.locator('[data-action="next"]').click();
    assert.equal(await captureCode(page), repeat, 'The final answer and its results should lead to the same bookmark');
    const failedProgress = await readProgress(page);
    await applyCode(page, repeat);
    await page.getByRole('heading',{name:'Two types. One calculation.', exact:true}).waitFor();
    assert.deepEqual(await readProgress(page), failedProgress);
    assert.equal(await readSession(page), null);
    await page.locator('[data-action="lesson-start"]').click();
    for (const q of questions) {
      await page.locator('[data-answer="'+q.value+'"]').click();
      await page.locator('[data-action="next"]').click();
    }
    const completedProgress = await readProgress(page);
    const graduation = await captureCode(page);
    assert.notEqual(graduation,repeat);
    await applyCode(page, graduation);
    await page.getByRole('heading',{name:'Your foundation is complete!'}).waitFor();
    assert.deepEqual(await readProgress(page), completedProgress);
    assert.equal(completedProgress.eras['1'].lessons.length, 5);
    assert.equal(completedProgress.eras['1'].challenge, null);
  });
}
