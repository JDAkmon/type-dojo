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
          assert.equal(await table.locator('[data-pair="Poison>Grass"]').innerText(), '2×');
          const recall = page.getByRole('region',{name:'Predict the damage'});
          await recall.getByText('Poison attacking pure Grass',{exact:true}).press('Enter');
          assert.match(await recall.locator('details[open]').innerText(), /2×[\s\S]*plant wilt/);
        } else if (lesson.id === 'later') {
          assert.equal(await table.locator('[data-pair="Ghost>Steel"]').innerText(), era === '2' ? '½×' : '1×');
          assert.equal(await table.locator('[data-pair="Dragon>Fairy"]').count(), era === '2' ? 0 : 1);
          const recall = page.getByRole('region',{name:'Predict the damage'});
          if (era === '6') {
            for (const [attacker, expected] of [['Poison','2×'],['Dark','½×']]) {
              const example = recall.locator('details').filter({hasText:`${attacker} attacking pure Fairy`});
              await example.locator('summary').click();
              assert.ok((await example.locator('p strong').innerText()).startsWith(expected));
            }
          } else assert.equal(await recall.count(),0);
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
