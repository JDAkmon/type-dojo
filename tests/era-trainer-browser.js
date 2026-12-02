import assert from 'node:assert/strict';
import {ERAS, effectiveness, multiplier} from '../src/data.js';
import {STORAGE_KEY} from '../src/progress.js';
import {SESSION_KEY} from '../src/session.js';

const action = (page, name) => page.locator(`[data-era-action="${name}"]`);
const side = (page, name) => page.locator(`[data-era-side="${name}"]`);
const progress = page => page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
const lessonSession = page => page.evaluate(key => sessionStorage.getItem(key), SESSION_KEY);

async function valuesFor(page, key) {
  const row = page.locator(`.era-change-table tr[data-matchup="${key}"]`);
  return Promise.all(['from','to'].map(direction => row.locator(`[data-era-value="${direction}"]`).innerText()));
}

export async function runEraTrainerChecks(run, base) {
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
