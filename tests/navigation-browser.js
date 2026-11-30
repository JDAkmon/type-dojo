import assert from 'node:assert/strict';
import { SESSION_KEY } from '../src/session.js';

function readSession(page) {
  return page.evaluate(key => JSON.parse(sessionStorage.getItem(key)),SESSION_KEY);
}

async function assertFocusedAndVisible(locator) {
  const state = await locator.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    const sidebar = document.querySelector('.sidebar');
    const stickyHeader = getComputedStyle(sidebar).position === 'sticky';
    const obscuredTop = stickyHeader ? sidebar.getBoundingClientRect().bottom : 0;
    return {
      focused: document.activeElement === element,
      visible: bounds.top >= obscuredTop - 1 && bounds.bottom <= innerHeight + 1,
      bounds: [bounds.top,bounds.bottom],
    };
  });
  assert.ok(state.focused,'The intended quiz control or heading should hold focus.');
  assert.ok(state.visible,`The intended quiz control or heading should be in view, got ${state.bounds}.`);
}

async function clickWithoutScrolling(page,locator) {
  const box = await locator.boundingBox();
  assert.ok(box);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  assert.ok(await locator.evaluate((button,point) => button.contains(document.elementFromPoint(point.x,point.y)),{x,y}));
  await page.mouse.click(x,y);
}

export async function runNavigationBrowserChecks(run,base) {
  for (const viewport of [{width:320,height:450},{width:1365,height:900}]) {
    await run(`Hint feedback and lesson navigation keep Continue in view at ${viewport.width}px`,async page=>{
      await page.goto(base);
      await page.locator('[data-action="continue"]').click();
      await assertFocusedAndVisible(page.locator('main h1'));
      await page.locator('[data-action="lesson-start"]').click();
      await assertFocusedAndVisible(page.locator('.battle-panel h1'));

      await page.locator('[data-action="hint"]').click();
      await assertFocusedAndVisible(page.locator('.hint-box'));
      const {questions} = await readSession(page);
      const wrong = questions[0].value === 0 ? 1 : 0;
      await page.locator(`[data-answer="${wrong}"]`).click();
      const next = page.locator('[data-action="next"]');
      await assertFocusedAndVisible(next);
      assert.match(await page.locator('.feedback.bad').textContent(),/Hint used/);
      await clickWithoutScrolling(page,next);
      await assertFocusedAndVisible(page.locator('.battle-panel h1'));

      for (let index = 1; index < questions.length; index++) {
        await page.locator(`[data-answer="${questions[index].value}"]`).click();
        await assertFocusedAndVisible(next);
        if (index === 1) {
          await page.locator('[data-action="previous-question"]').click();
          await assertFocusedAndVisible(page.locator('.lesson-review h1'));
          await page.locator('[data-action="next-review-question"]').click();
          await assertFocusedAndVisible(next);
        }
        await page.keyboard.press('Enter');
      }
      await assertFocusedAndVisible(page.locator('.result-panel h2'));
      await page.locator('[data-action="next-lesson"]').click();
      await assertFocusedAndVisible(page.locator('main h1'));
    },{viewport});
  }

  await run('Dual hints explain both factors and keep Next visible after a miss',async page=>{
    await page.goto(base+'#practice');
    await page.locator('[data-mode="dual"]').click();
    await page.locator('[data-action="hint"]').click();
    assert.match(await page.locator('.hint-box').textContent(),/Multiply both matchup factors/);
    const {questions} = await readSession(page);
    const wrong = questions[0].value === 0 ? 1 : 0;
    await page.locator(`[data-answer="${wrong}"]`).click();
    const next = page.locator('[data-action="next"]');
    await assertFocusedAndVisible(next);
    await clickWithoutScrolling(page,next);
    await assertFocusedAndVisible(page.locator('.battle-panel h1'));
  },{viewport:{width:320,height:450}});

  await run('Move choice feedback keeps Next battle in view on a narrow screen',async page=>{
    await page.goto(base+'#practice');
    await page.locator('[data-mode="moves"]').click();
    await page.locator('[data-move="0"]').click();
    const next = page.locator('[data-action="next"]');
    await assertFocusedAndVisible(next);
    await clickWithoutScrolling(page,next);
    await assertFocusedAndVisible(page.locator('.battle-panel h1'));
    assert.equal((await readSession(page)).index,1);

    await page.locator('[data-action="exit"]').click();
    await page.getByRole('dialog').getByRole('button',{name:'Leave session',exact:true}).click();
    await assertFocusedAndVisible(page.getByRole('heading',{name:'The practice arena'}));
  },{viewport:{width:320,height:450}});
}
