import assert from 'node:assert/strict';
import {LESSONS} from '../src/data.js';

export async function runLessonChartChecks(run, base) {
  await run('Lesson charts stay inside the lesson and use the selected generation on a phone', async page => {
    await page.goto(base+'#learn');
    for (const era of ['1', '2', '6']) {
      await page.locator('#era').selectOption(era);
      for (const lesson of LESSONS) {
        const card = page.locator(`[data-lesson="${lesson.id}"]`);
        if (era === '1' && lesson.id === 'later') {
          assert.ok(await card.isDisabled());
          continue;
        }
        await card.click();
        const details = page.locator('details.lesson-type-chart');
        const toggle = details.locator('summary');
        await toggle.focus();
        await toggle.press('Enter');
        const table = details.getByRole('table');
        assert.ok(await table.isVisible(), `Era ${era}, ${lesson.id}`);
        assert.ok(await table.locator('caption').innerText());
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

        if (lesson.id === 'basics') {
          assert.equal(await table.locator('tbody tr').count(), 3);
          assert.equal(await table.locator('button[data-pair]').count(), 9);
          assert.equal(await table.locator('[data-pair="Water>Fire"]').innerText(), '2×');
          assert.equal(await table.locator('[data-pair="Fire>Water"]').innerText(), '½×');
        } else if (lesson.id === 'strange') {
          assert.equal(await table.locator('[data-pair="Ghost>Psychic"]').innerText(), era === '1' ? '0×' : '2×');
        } else if (lesson.id === 'later') {
          assert.equal(await table.locator('[data-pair="Ghost>Steel"]').innerText(), era === '2' ? '½×' : '1×');
          assert.equal(await table.locator('[data-pair="Dragon>Fairy"]').count(), era === '2' ? 0 : 1);
        } else if (lesson.id === 'dual') {
          assert.equal(await table.locator('tbody tr').count(), 8);
          const four = table.locator('[data-pair="Rock>Fire+Flying"]');
          await four.click();
          const dialog = page.getByRole('dialog');
          assert.match(await dialog.innerText(), /4×/);
          await dialog.getByRole('button', {name:'Close dialog'}).click();
          assert.ok(await four.evaluate(button => button === document.activeElement));
          assert.equal(await page.locator('main h1').innerText(), lesson.title);
        }
        await page.locator('[data-action="lessons"]').click();
      }
    }
  }, {viewport:{width:320,height:640}});
}
