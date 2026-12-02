import assert from 'node:assert/strict';
import {recordMoveChoice} from '../src/battles.js';
import {buildStudySession, freshState, recordAnswer, studyPlan, STORAGE_KEY} from '../src/progress.js';
import {READING_KEY, restoreSession, SESSION_KEY} from '../src/session.js';

const drillKey = 'type-dojo-era-trainer-v1';
const button = (scope, name) => scope.getByRole('button', {name, exact:true});
const read = (page, key, persistent=false) => page.evaluate(({key,persistent}) =>
  JSON.parse((persistent ? localStorage : sessionStorage).getItem(key)), {key,persistent});

async function openDialog(page) {
  await button(page, 'Checkpoint').click();
  return page.getByRole('dialog');
}

async function copyFullCode(page) {
  const dialog = await openDialog(page);
  const output = dialog.locator('#current-checkpoint');
  const short = await output.inputValue();
  assert.match(short, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  await button(dialog, 'Full training code').click();
  await page.waitForFunction(() => document.querySelector('#current-checkpoint')?.value.length > 10);
  const full = await output.inputValue();
  await button(dialog, 'Quick lesson code').click();
  assert.equal(await output.inputValue(), short);
  await button(dialog, 'Close dialog').click();
  return full;
}

async function enter(page, code) {
  const dialog = await openDialog(page);
  await dialog.locator('#incoming-checkpoint').fill(code);
  await button(dialog, 'Preview checkpoint').click();
  return dialog;
}

async function resume(page, code) {
  const dialog = await enter(page, code);
  await button(dialog, 'Resume training').click();
  await dialog.waitFor({state:'hidden'});
}

async function snapshot(page) {
  return {
    data:await read(page, STORAGE_KEY, true),
    round:await read(page, SESSION_KEY),
    reading:await read(page, READING_KEY),
    drill:await read(page, drillKey),
    route:new URL(page.url()).hash
  };
}

function seedHistory() {
  const state = freshState();
  state.era = '2';
  const then = Date.UTC(2025, 10, 3);
  for (const [index,era] of ['1','2','6'].entries()) {
    const bucket = state.eras[era];
    for (let i=0; i<=index; i++) recordAnswer(bucket, 'Ice>Fire+Flying', false, i===1, then+i, {selected:4});
    recordAnswer(bucket, 'Water>Fire', true, true, then+10);
    for (const day of [1,2,3]) recordAnswer(bucket, 'Fire>Grass', true, false, then+day*86400000);
    recordMoveChoice(bucket,{a:'Rock',ds:['Water','Flying'],value:2,moves:[{type:'Ground',value:0}]},0,then+40);
    bucket.lessons = ['basics'];
  }
  return state;
}

async function loadHistory(page, base, state) {
  await page.goto(base+'privacy.html');
  await page.evaluate(({key,state}) => localStorage.setItem(key, JSON.stringify(state)), {key:STORAGE_KEY,state});
  await page.goto(base+'#home');
  await page.locator('.study-plan').waitFor();
}

function compareTrickyPlans(source, target, practice) {
  const now = Date.UTC(2030, 0, 1);
  for (const era of ['1','2','6']) {
    const original = source.eras[era], restored = target.eras[era];
    const moveMiss = 'Ground>Flying+Water';
    // The earlier move choice starts with zero numerical attempts. The randomized
    // practice round may then pick this same matchup for its first scored answer.
    const practiced = era === practice.era && practice.questions[0].key === moveMiss;
    assert.equal(restored.records[moveMiss].attempts, Number(practiced));
    assert.equal(restored.records[moveMiss].moveMisses, 1);
    assert.deepEqual(studyPlan(era, restored, 6, now), studyPlan(era, original, 6, now));
    assert.deepEqual(buildStudySession(era, restored, 6, () => .25, now),
      buildStudySession(era, original, 6, () => .25, now));
  }
}

export async function runFullCheckpointChecks(run, base) {
  await run('A full code transfers three tricky queues and a live retry without double scoring', async (source, context) => {
    await loadHistory(source, base, seedHistory());
    await source.locator('.study-plan [data-mode="focus"]').click();
    const original = await read(source, SESSION_KEY);
    const correct = original.questions[0].value;
    await source.locator(`[data-answer="${correct === 0 ? 1 : 0}"]`).click();
    await source.locator('[data-action="retry"]').click();
    await source.locator('.retry-explanation summary').click();
    await source.waitForFunction(key => JSON.parse(sessionStorage.getItem(key)).retry.explanationOpen, SESSION_KEY);
    const code = await copyFullCode(source);
    const expected = await snapshot(source);
    const dest = await context.browser().newContext({viewport:{width:320,height:600},reducedMotion:'reduce'});
    try {
      const target = await dest.newPage();
      await target.goto(base+'#learn');
      await target.locator('[data-lesson="basics"]').click();
      await target.locator('[data-action="lesson-start"]').click();
      await target.locator('[data-answer="0"]').click();
      const local = await snapshot(target);

      const invalid = await enter(target, code.slice(0,-5));
      await invalid.locator('#incoming-checkpoint[aria-invalid="true"]').waitFor();
      await button(invalid, 'Close dialog').click();
      assert.deepEqual(await snapshot(target), local);
      const preview = await enter(target, code);
      await button(preview, 'Resume training').waitFor();
      assert.match(await preview.locator('.checkpoint-preview').innerText(), /replac/i);
      await button(preview, 'Cancel').click();
      assert.deepEqual(await snapshot(target), local);

      const blocked = await enter(target, code);
      await button(blocked, 'Resume training').waitFor();
      await target.evaluate(key => {
        const originalWrite = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k,v) {
          if (this===localStorage && k===key) throw new DOMException('Storage is full', 'QuotaExceededError');
          return originalWrite.call(this,k,v);
        };
        window.allowCheckpointWrites = () => { Storage.prototype.setItem = originalWrite; };
      }, STORAGE_KEY);
      await button(blocked, 'Resume training').click();
      await blocked.locator('[role="alert"]').filter({hasText:/save/i}).waitFor();
      assert.deepEqual(await snapshot(target), local);
      await target.evaluate(() => window.allowCheckpointWrites());
      await button(blocked, 'Resume training').click();
      await blocked.waitFor({state:'hidden'});
      await target.locator('.retry-explanation[open]').waitFor();
      const received = await snapshot(target);
      assert.deepEqual(received.data, expected.data);
      assert.deepEqual(restoreSession(received.round), restoreSession(expected.round));
      compareTrickyPlans(expected.data, received.data, original);
      assert.ok(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await target.reload();
      await target.locator('.retry-explanation[open]').waitFor();
      await resume(target, code);
      assert.deepEqual(await snapshot(target), received);
      await target.locator(`[data-answer="${correct}"]`).click();
      assert.deepEqual(await read(target, STORAGE_KEY, true), expected.data, 'The retry must not add a scored attempt');
      await target.locator('[data-action="next"]').click();
      const next = (await read(target, SESSION_KEY)).questions[1];
      const attempts = received.data.eras['2'].records[next.key]?.attempts ?? 0;
      await target.locator(`[data-answer="${next.value}"]`).click();
      assert.equal((await read(target, STORAGE_KEY, true)).eras['2'].records[next.key].attempts, attempts+1);
      assert.deepEqual(await snapshot(source), expected);
    } finally {
      await dest.close();
    }
  }, {viewport:{width:390,height:700}});

  await run('A full restore preview detects progress earned in another tab before replacing training', async (page, context) => {
    await page.goto(base+'#learn');
    await page.locator('[data-lesson="basics"]').click();
    const code = await copyFullCode(page);
    const preview = await enter(page, code);
    await button(preview, 'Resume training').waitFor();

    const practice = await context.newPage();
    try {
      await practice.goto(base+'#learn');
      await practice.locator('[data-lesson="basics"]').click();
      await practice.locator('[data-action="lesson-start"]').click();
      await practice.locator('[data-answer="0"]').click();
      const other = await snapshot(practice);
      assert.equal(other.data.eras['6'].records['Water>Fire'].attempts, 1);
      await button(preview, 'Resume training').click();
      await preview.locator('.checkpoint-save-error').filter({hasText:/changed/}).waitFor();
      assert.deepEqual(await read(page, STORAGE_KEY, true), other.data);
      assert.deepEqual(await snapshot(practice), other);
      await button(preview, 'Cancel').click();
      assert.equal(await read(page, SESSION_KEY), null);
      assert.equal((await read(page, READING_KEY)).lesson, 'basics');
    } finally {
      await practice.close();
    }
  }, {viewport:{width:320,height:568}});

  await run('A full code restores an answered generation drill and its bookmarked Ground Zero lesson', async (source, context) => {
    await source.goto(base+'#learn');
    await source.locator('[data-lesson="basics"]').click();
    await source.locator('[data-action="lesson-start"]').click();
    await source.locator('[data-answer="2"]').click();
    await source.locator('[data-action="next"]').click();
    await source.locator('[data-action="hint"]').click();
    const lesson = await read(source, SESSION_KEY);
    await source.locator('.topbar [data-nav="generations"]').click();
    await source.locator('[data-era-side="from"]').selectOption('1');
    await source.locator('[data-era-action="start"]').click();
    await source.locator('[data-era-action="answer"][data-value="0"]').click();
    const feedback = await source.locator('.era-feedback').innerText();
    const code = await copyFullCode(source);
    const expected = await snapshot(source);
    const dest = await context.browser().newContext({viewport:{width:320,height:568},reducedMotion:'reduce'});
    try {
      const target = await dest.newPage();
      await target.goto(base+'#home');
      await resume(target, code);
      await target.locator('.era-feedback').waitFor();
      assert.deepEqual(await snapshot(target), expected);
      assert.equal(await target.locator('.era-feedback').innerText(), feedback);
      await target.reload();
      await target.locator('.era-feedback').waitFor();
      await target.locator('.chart-lesson-return [data-nav="practice"]').click();
      await target.locator('.hint-box').waitFor();
      assert.deepEqual(await read(target, SESSION_KEY), lesson);
      assert.deepEqual(await read(target, STORAGE_KEY, true), expected.data);
    } finally {
      await dest.close();
    }
  });
}
