import {runLearningBackBrowserTests} from './learning-back-browser.js';
import {runCheckpointBrowserChecks} from './checkpoint-browser.js';
import {runFullCheckpointChecks} from './full-checkpoint-browser.js';
import {runLessonChartChecks} from './lesson-charts-browser.js';
import {runCourseCoverageChecks} from './ground-zero-coverage-browser.js';
import {runEraTrainerChecks} from './era-trainer-browser.js';
import {runResultReviewChecks} from './result-review-browser.js';
import {runQuickPracticeChecks} from './quick-practice-browser.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import {runNavigationBrowserChecks} from './navigation-browser.js';
import path from 'node:path';
import {readFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {dualEffectiveness,LESSONS,pairsFor} from '../src/data.js';
import {chapterSets,dualApplicationSets} from '../src/curriculum.js';
import {freshState,passLessonSet,recordAnswer,STORAGE_KEY} from '../src/progress.js';
import {SESSION_KEY} from '../src/session.js';
import {RECOVERY_KEY} from '../src/storage.js';

// Test the built artifact at a Pages-style project path, with isolated saves.
const root=fileURLToPath(new URL('../_site/',import.meta.url));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.gif':'image/gif'};
const server=http.createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(!pathname.startsWith('/type-dojo/'))throw new Error('Wrong project');
    const file=path.resolve(root,pathname.slice('/type-dojo/'.length)||'index.html');
    if(path.relative(root,file).startsWith('..'))throw new Error('Outside artifact');
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
    res.end(await readFile(file));
  }catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}/type-dojo/`;
let browser,passed=0;
const launchOptions={headless:true};
if(process.env.PLAYWRIGHT_EXECUTABLE_PATH)launchOptions.executablePath=process.env.PLAYWRIGHT_EXECUTABLE_PATH;
async function run(name,fn,options={}){
  const context=await browser.newContext({viewport:{width:1365,height:900},reducedMotion:'reduce',...options});
  const errors=[];
  context.on('page',page=>{
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
  });
  try{await fn(await context.newPage(),context);assert.deepEqual(errors,[]);passed++;console.log(`PASS ${name}`);}
  finally{await context.close();}
}
const saved=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),STORAGE_KEY);
const session=page=>page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)),SESSION_KEY);
async function startLesson(page){
  await page.goto(base+'#learn');await page.locator('[data-lesson="basics"]').click();await page.locator('[data-action="lesson-start"]').click();
}
async function correctAnswer(page,era='6'){
  const a=(await page.locator('.battle-types>div').first().locator('.type-badge').textContent()).trim();
  const ds=(await page.locator('.battle-types>div').last().locator('.type-badge').allTextContents()).map(t=>t.trim());
  await page.locator(`[data-answer="${dualEffectiveness(a,ds,era)}"]`).click();
}
try{
  browser=await chromium.launch(launchOptions);
  await run('Tricky types from the first lesson results only revisits familiar matchups',async page=>{
    await startLesson(page);
    const lesson = await session(page);
    const learned = new Set(lesson.questions.map(q=>q.key));
    const mistake = lesson.questions[0];
    for(const [index,q] of lesson.questions.entries()){
      await page.locator(`[data-answer="${index===0?1:q.value}"]`).click();
      await page.locator('[data-action="next"]').click();
    }
    assert.deepEqual((await saved(page)).eras['6'].lessons,['basics']);
    await page.locator('.result-panel [data-mode="focus"]').click();
    for(let round=0;round<2;round++){
      const plan = await session(page);
      assert.equal(plan.mode,'focus');
      const keys = plan.questions.map(q=>q.key);
      assert.ok(keys.length>0 && keys.length<=6);
      assert.equal(new Set(keys).size,keys.length);
      assert.deepEqual(keys.filter(key=>!learned.has(key)),[],'Focus introduced an unstudied matchup');
      if(round===0){
        assert.ok(keys.includes(mistake.key),'The plan should revisit the actual miss');
        for(const q of plan.questions){
          await page.locator(`[data-answer="${q.value}"]`).click();
          await page.locator('[data-action="next"]').click();
        }
        await page.locator('[data-action="again"]').click();
      }
    }
  });
  await run('A new study plan opens lesson notes, then practises the one matchup the trainer attempted',async page=>{
    await page.goto(base+'#home');
    const planCard = page.locator('.study-plan');
    await planCard.getByRole('button',{name:'Start the first lesson'}).click();
    assert.equal(await page.locator('main h1').innerText(),'The first three');
    assert.equal(await session(page),null);
    await page.locator('[data-action="lesson-start"]').click();
    const first = (await session(page)).questions[0];
    await page.locator('[data-answer="1"]').click();
    await page.locator('.nav-item[data-nav="home"]').click();
    await page.getByRole('dialog').getByRole('button',{name:'Leave session'}).click();
    assert.match(await planCard.innerText(),/\b1 question\b/);
    await planCard.locator('[data-mode="focus"]').click();
    const plan = await session(page);
    assert.equal(plan.mode,'focus');
    assert.deepEqual(plan.questions.map(q=>q.key),[first.key]);
    await page.locator(`[data-answer="${first.value}"]`).click();
    await page.locator('[data-action="next"]').click();
    assert.equal(await page.locator('.review-row').count(),1);
    await page.locator('.nav-item[data-nav="home"]').click();
    await page.locator('#era').selectOption('1');
    assert.ok(await planCard.getByRole('button',{name:'Start the first lesson'}).isVisible());
  });
  await runCheckpointBrowserChecks(run,base);
  await runFullCheckpointChecks(run,base);
  await runLessonChartChecks(run,base);
  await runCourseCoverageChecks(run,base);
  await runEraTrainerChecks(run,base);
  await runLearningBackBrowserTests(run,base);
  await runResultReviewChecks(run,base);
  await runQuickPracticeChecks(run,base);
  await runNavigationBrowserChecks(run,base);
  await run('A returning beginner can reveal the rule without guessing or being primed with their earlier error',async(page,context)=>{
    const state = freshState();
    recordAnswer(state.eras['6'],'Water>Fire',false,false,1000,{selected:0});
    await context.addInitScript(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key:STORAGE_KEY,state});
    await startLesson(page);
    const reminder = page.locator('.mistake-reminder');
    assert.match(await reminder.innerText(),/Follow the Water move into Fire/);
    assert.doesNotMatch(await reminder.innerText(),/0×/);
    await page.getByRole('button',{name:'Give me a clue'}).click();
    const clue = page.locator('.quiz-clue');
    assert.match(await clue.innerText(),/campfire/);
    assert.doesNotMatch(await clue.innerText(),/2×/);
    await clue.getByText('Show me the answer',{exact:true}).click();
    assert.match(await clue.innerText(),/2× · Super effective/);
    const before = (await saved(page)).eras['6'];
    assert.equal(before.xp,2);
    await page.getByRole('button',{name:'Back to choices'}).click();
    assert.ok(await page.locator('.answer-options button').first().evaluate(button=>button===document.activeElement && button.getBoundingClientRect().top>=0));
    assert.equal(await page.locator('.clue-answer[open]').count(),0);
    await page.locator('[data-answer="2"]').click();
    const after = (await saved(page)).eras['6'];
    assert.equal(after.records['Water>Fire'].assisted,1);
    assert.equal(after.records['Water>Fire'].streak,0);
    await page.locator('[data-action="next"]').click();
    await page.getByRole('button',{name:'Give me a clue'}).click();
    assert.equal(await page.locator('.clue-answer[open]').count(),0);
  },{viewport:{width:320,height:450}});
  await run('The matchup chart is centered in the desktop reading area for each era',async page=>{
    await page.setViewportSize({width:1920,height:1000});
    await page.goto(base+'#chart');
    const frame=page.getByRole('region',{name:'Scrollable type matchup chart'});
    const widths=[];
    for (const era of ['1','2','6']) {
      await page.locator('#era').selectOption(era);
      const layout=await frame.evaluate(el=>{
        const available=el.closest('.workspace').getBoundingClientRect();
        const matrix=el.querySelector('table').getBoundingClientRect();
        return {
          width:matrix.width,
          left:matrix.left-available.left,
          right:available.right-matrix.right,
          scrollbarAndBorders:el.offsetWidth-el.clientWidth,
          fits:el.scrollWidth<=el.clientWidth+1
        };
      });
      widths.push(layout.width);
      assert.ok(layout.fits,'The full matrix should fit on a wide desktop');
      assert.ok(layout.left>8 && layout.right>8,'The matrix should have space on both sides');
      assert.ok(Math.abs(layout.left-layout.right)<=layout.scrollbarAndBorders+2,'The two sides should have equal space in era '+era);
    }
    assert.ok(widths[0]<widths[2],'The original 15-type chart should be narrower than the modern chart');
  });
  await run('Chart labels stay in view while scrolling, and closing a hint returns focus to its cell',async page=>{
    await page.setViewportSize({width:320,height:560});
    await page.goto(base+'#chart');
    const frame = page.getByRole('region',{name:'Scrollable type matchup chart'});
    const startsAtFirstColumn=await frame.evaluate(el=>{
      const row=el.querySelector('tbody tr:first-child');
      const label=row.querySelector('th').getBoundingClientRect();
      const cell=row.querySelector('button').getBoundingClientRect();
      const bounds=el.getBoundingClientRect();
      return el.scrollLeft===0 && el.scrollWidth>el.clientWidth && label.left>=bounds.left
        && cell.left>=label.right-1 && cell.right<=bounds.right;
    });
    assert.ok(startsAtFirstColumn,'The attacking label and first multiplier should be visible before scrolling');
    const cell = frame.getByRole('button',{name:/^Fairy attacks Fairy:/});
    await cell.click();
    await page.getByRole('dialog').getByRole('button',{name:'Close dialog'}).click();
    assert.equal(await cell.evaluate(el=>el === document.activeElement),true);
    const size = await cell.boundingBox();
    assert.ok(size.width >= 50 && size.height >= 44);
    const labels = await frame.evaluate(el=>{
      const box = el.getBoundingClientRect();
      const row = el.querySelector('tbody tr:last-child th').getBoundingClientRect();
      const col = el.querySelector('thead th:last-child').getBoundingClientRect();
      return {scrolled:el.scrollLeft>0 && el.scrollTop>0, rowVisible:row.left>=box.left && row.right<=box.right,
        colVisible:col.top>=box.top && col.bottom<=box.bottom, fits:document.documentElement.scrollWidth<=innerWidth};
    });
    assert.deepEqual(labels,{scrolled:true,rowVisible:true,colVisible:true,fits:true});
  });
  await run('All 18 type emoji images load in the type library',async page=>{
    await page.goto(base+'#library');
    const types = await page.locator('[data-type]').evaluateAll(buttons=>buttons.map(b=>b.dataset.type));
    const seen = new Set();
    for (const type of types) {
      await page.locator(`[data-type="${type}"]`).click();
      const files = await page.locator('#type-detail .type-text-emoji').evaluateAll(images=>Promise.all(images.map(async image=>{
        await image.decode();
        if (!image.naturalWidth || image.alt !== '') throw new Error('Missing decorative type emoji');
        return new URL(image.src).pathname.split('/').pop();
      })));
      files.forEach(file=>seen.add(file));
    }
    assert.equal(types.length,18);
    assert.deepEqual([...seen].sort(),types.map(type=>type.toLowerCase()+'.svg').sort());
  });
  const learningMethods=['guides/how-to-learn.html','guides/mnemonics.html'];
  await run('Learning guides and app introduction are readable without JavaScript',async(page,context)=>{
    const articles=['guides/type-effectiveness.html','guides/type-immunities.html','guides/dual-types.html','guides/generation-differences.html',...learningMethods];
    const sitemap=await (await context.request.get(base+'sitemap.xml')).text();
    for (const route of ['','guides/index.html',...articles]) {
      await page.goto(base+route);
      assert.equal(await page.locator('h1').count(),1);
      assert.ok((await page.locator('main').innerText()).length>500);
      for (const width of [320,390,1365]) {
        await page.setViewportSize({width,height:844});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+' overflow');
      }

      const links=await page.locator('a[href]').evaluateAll(anchors=>anchors.map(a=>a.href));
      if (articles.includes(route)) {
        const canonical='https://jdakmon.github.io/type-dojo/'+route;
        assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),canonical);
        assert.ok(sitemap.includes('<loc>'+canonical+'</loc>'),route+' is missing from the sitemap');
        if (learningMethods.includes(route)) {
          assert.ok(links.some(href=>href.startsWith('https://') && new URL(href).hostname!=='jdakmon.github.io'),route+' should link to its research');
        }
        const checks=page.locator('main details');
        if (!learningMethods.includes(route)) assert.ok(await checks.count()>0);
        for (const check of await checks.all()) {
          const open=await check.evaluate(detail=>detail.open);
          await check.locator('summary').click();
          assert.equal(await check.evaluate(detail=>detail.open),!open);
        }
      } else {
        for (const guide of learningMethods) assert.ok(links.includes(base+guide),route+' should link to '+guide);
      }
      for (const href of new Set(links.filter(href=>new URL(href).origin===new URL(base).origin))) {
        assert.ok(href.startsWith(base),'Link leaves the Pages project: '+href);
        assert.ok((await context.request.get(href.split('#')[0])).ok(),href);
      }
    }
    if(process.env.AUDIT_SCREENSHOTS){await page.goto(base+'guides/dual-types.html');await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(process.env.AUDIT_SCREENSHOTS,'learning-guide-mobile.png'),fullPage:true});}
  },{javaScriptEnabled:false});

  await run('Learning methods are reachable from Ground Zero and Overview',async page=>{
    for (const route of ['#learn','#home']) {
      await page.goto(base+route);
      await page.locator('nav a[aria-current="page"][href="'+route+'"]').waitFor();
      for (const guide of learningMethods) {
        const link=page.locator('main a[href$="'+guide+'"]').first();
        assert.ok(await link.isVisible(),guide+' should be available at '+route);
        assert.equal(await link.evaluate(anchor=>anchor.href),base+guide);
        assert.ok((await link.innerText()).trim(),guide+' should have a readable label');
      }
    }
  });

  await run('Daily gym resumes, preserves and shares the first score until reset',async (page,context)=>{
    await page.goto(base);await page.locator('[data-mode="daily"]').click();
    assert.equal(await page.locator('[data-action="hint"]').count(),0);
    for(let i=0;i<5;i++){await correctAnswer(page);if(i===2){await page.reload();assert.equal((await session(page)).answers.length,3);}await page.locator('[data-action="next"]').click();}
    const day=(await session(page)).dailyDay;assert.equal((await saved(page)).eras['6'].daily[day],5);
    assert.equal(await page.locator('[data-action="retake-missed"]').count(),0);
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.sharedScore=text;}}}));
    await page.locator('[data-action="share-daily"]').click();assert.match(await page.evaluate(()=>window.sharedScore),/5\/5/);
    await page.locator('[data-action="again"]').click();
    for(let i=0;i<5;i++){const q=(await session(page)).questions[i];await page.locator(`[data-answer="${q.value===0?1:0}"]`).click();await page.locator('[data-action="next"]').click();}
    assert.equal((await saved(page)).eras['6'].daily[day],5);
    const beforeCorrection=await saved(page);
    await page.locator('[data-action="retake-missed"]').click();
    for (const q of (await session(page)).questions) {
      await page.locator(`[data-answer="${q.value}"]`).click();
      await page.locator('[data-action="next"]').click();
    }
    assert.deepEqual(await saved(page),beforeCorrection);
    await page.locator('[data-action="original-results"]').click();
    assert.equal((await session(page)).dailyDay,day);
    const otherTab = await context.newPage();
    await otherTab.goto(base);
    await otherTab.locator('[data-action="restart-journey"]').click();
    await otherTab.locator('input[name="reset-scope"][value="era"]').check();
    await otherTab.getByRole('button',{name:'Restart selected progress'}).click();
    const clearedScore = page.getByText('No saved daily score for this date.',{exact:false});
    await clearedScore.waitFor();
    assert.equal(await page.locator('[data-action="share-daily"]').count(),0);
    await page.reload();
    await clearedScore.waitFor();
  });
  await run('Starter evolution renders all stages with local still sprites',async page=>{
    await page.goto(base);
    for(const stage of [0,1,2]){
      await page.evaluate(({key,stage})=>{const s=JSON.parse(localStorage.getItem(key))||{version:1,era:'6',eras:Object.fromEntries(['1','2','6'].map(e=>[e,{records:{},lessons:[],xp:0,days:[],challenge:null,battles:{attempts:0,correct:0}}]))};s.eras['6'].buddyStage=stage;localStorage.setItem(key,JSON.stringify(s));},{key:STORAGE_KEY,stage});
      await page.reload();await page.locator('[data-buddy="7"]').click();
      assert.match(await page.locator('.evolution-card>b').textContent(),new RegExp(['Squirtle','Wartortle','Blastoise'][stage]));
      await page.waitForFunction(()=>[...document.images].every(i=>i.complete));assert.equal(await page.evaluate(()=>[...document.images].filter(i=>!i.naturalWidth).length),0);
    }
    await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.AUDIT_SCREENSHOTS){await mkdir(process.env.AUDIT_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.AUDIT_SCREENSHOTS,'daily-evolution-mobile.png'),fullPage:true});}
  });

  await run('Mobile library and navigation fit 320px and 390px; desktop also fits',async page=>{
    for(const width of [320,390,1365]){
      await page.setViewportSize({width,height:844});
      for(const route of ['home','learn','practice','library','chart','progress']){
        await page.goto(base+'#'+route);await page.locator('main h1').waitFor();
        await page.waitForFunction(()=>[...document.images].every(i=>i.complete));
        const dimensions=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,broken:[...document.images].filter(i=>!i.naturalWidth).length}));
        assert.ok(dimensions.scroll<=width,`${route} at ${width}px expands to ${dimensions.scroll}px`);
        assert.equal(dimensions.broken,0);
      }
    }
    await page.setViewportSize({width:390,height:844});await page.goto(base+'#library');
    await page.locator('[data-type="Steel"]').click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.AUDIT_SCREENSHOTS){await mkdir(process.env.AUDIT_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.AUDIT_SCREENSHOTS,'mobile-library-fixed.png'),fullPage:true});}
  });
  await run('A completed three-era course can import its own JSON export', async page => {
    const state = freshState();
    const now = Date.UTC(2026, 11, 1);
    for (const [era, bucket] of Object.entries(state.eras)) {
      for (const lesson of LESSONS) {
        for (const [index, set] of chapterSets(lesson.id, era).entries()) {
          for (const q of set) recordAnswer(bucket, q.key, true, false, now);
          passLessonSet(bucket, lesson.id, era, index);
        }
      }
      const sets = dualApplicationSets(era);
      for (const set of sets) for (const q of set) recordAnswer(bucket, q.key, true, false, now);
      bucket.dualSets = sets.length;
    }
    await page.goto(base + 'privacy.html');
    await page.evaluate(({key, state}) => localStorage.setItem(key, JSON.stringify(state)), {key:STORAGE_KEY, state});
    await page.goto(base + '#learn');
    await page.getByRole('button', {name:'Save', exact:true}).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', {name:'Export backup'}).click();
    const file = await (await pending).path();
    const bytes = await readFile(file);
    assert.ok(bytes.length > 2_000_000, 'Complete Ground Zero exports exceed the old import limit');
    const expected = JSON.parse(bytes);
    await page.evaluate(key => localStorage.removeItem(key), STORAGE_KEY);
    await page.reload();
    await page.getByRole('button', {name:'Save', exact:true}).click();
    const choosing = page.waitForEvent('filechooser');
    await page.getByRole('button', {name:'Import backup'}).click();
    await (await choosing).setFiles(file);
    await page.getByRole('button', {name:'Restore backup', exact:true}).click();
    assert.deepEqual(await saved(page), expected);
  });

  await run('Top bar Save exports and safely restores progress during a quiz',async page=>{
    await page.setViewportSize({width:320,height:844});
    await page.goto(base);
    await page.locator('[data-mode="attack"]').click();
    await correctAnswer(page);
    const originalProgress = await saved(page);
    const originalSession = await session(page);
    const resetKey = 'type-dojo-reset-backup-v1';
    const undo = {era:'6',scope:'era',bucket:freshState().eras['6']};
    await page.evaluate(({key,undo})=>localStorage.setItem(key,JSON.stringify(undo)),{key:resetKey,undo});
    const savedUndo = () => page.evaluate(key=>JSON.parse(localStorage.getItem(key)),resetKey);
    const saveButton = page.getByRole('button',{name:'Save',exact:true});
    const bounds = await saveButton.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320);

    await saveButton.focus();
    await page.keyboard.press('Enter');
    const saveMenu = page.getByRole('dialog',{name:'Save progress'});
    assert.deepEqual(await saveMenu.locator('.modal-actions button').allTextContents(),['Import backup','Export backup']);
    const downloadPromise = page.waitForEvent('download');
    await saveMenu.getByRole('button',{name:'Export backup'}).click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(),'type-dojo-progress.json');
    assert.deepEqual(JSON.parse(await readFile(await download.path(),'utf8')),originalProgress);
    assert.deepEqual(await session(page),originalSession);

    const backup = freshState();
    backup.era = '1';
    backup.eras['1'].xp = 125;
    backup.eras['2'].xp = 210;
    const restoreDialog = page.getByRole('dialog',{name:'Restore this progress backup?'});
    async function selectBackup() {
      await saveButton.click();
      const chooserPromise = page.waitForEvent('filechooser');
      await saveMenu.getByRole('button',{name:'Import backup'}).click();
      const chooser = await chooserPromise;
      await chooser.setFiles({name:'type-dojo-progress.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
      await restoreDialog.waitFor();
    }
    await selectBackup();
    assert.match(await restoreDialog.textContent(),/ends the current practice session/);
    await restoreDialog.getByRole('button',{name:'Cancel'}).click();
    assert.deepEqual(await session(page),originalSession);
    assert.deepEqual(await saved(page),originalProgress);

    await selectBackup();
    await page.evaluate(key=>{
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k,value) {
        if(k===key) throw new DOMException('Test quota limit','QuotaExceededError');
        return setItem.call(this,k,value);
      };
      window.allowSave = ()=>{Storage.prototype.setItem = setItem;};
    },STORAGE_KEY);
    await restoreDialog.getByRole('button',{name:'Restore backup'}).click();
    await page.getByText('This browser could not save the imported backup.',{exact:false}).waitFor();
    assert.deepEqual(await session(page),originalSession);
    assert.deepEqual(await saved(page),originalProgress);
    assert.deepEqual(await savedUndo(),undo);
    await page.evaluate(()=>window.allowSave());

    await selectBackup();
    await restoreDialog.getByRole('button',{name:'Restore backup'}).click();
    await page.getByRole('heading',{name:'The practice arena'}).waitFor();
    assert.equal(await page.locator('#era').inputValue(),'1');
    assert.deepEqual(await saved(page),backup);
    assert.equal(await savedUndo(),null);
    assert.equal(await session(page),null);
  });
  await run('Unreadable progress is archived and can be downloaded before replacement',async page=>{
    const state=freshState();state.eras['6'].xp=1000;state.eras['6'].days=['invalid-day'];
    const raw=JSON.stringify(state);
    await page.goto(base);await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:STORAGE_KEY,raw});await page.reload();
    await page.locator('[data-action="recover-save"]').waitFor();
    await page.locator('#era').selectOption('2');
    const archive=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),RECOVERY_KEY);
    assert.equal(archive[0].raw,raw);assert.equal((await saved(page)).era,'2');
    const download=page.waitForEvent('download');await page.locator('[data-action="recover-save"]').click();
    assert.equal(await readFile(await (await download).path(),'utf8'),raw);
    await page.reload();await page.locator('[data-action="recover-save"]').waitFor();
  });
  await run('Mastery reaches 100% only when the last single-type cell is mastered',async page=>{
    const state = freshState(), bucket = state.eras['6'];
    const pairs = pairsFor('6');
    for (const q of pairs) {
      recordAnswer(bucket,q.key,true,false,1000);
      recordAnswer(bucket,q.key,true,false,2000);
      recordAnswer(bucket,q.key,true,false,86400000);
    }
    const last = pairs.at(-1).key;
    const finalRecord = bucket.records[last];
    delete bucket.records[last];
    await page.goto(base+'privacy.html');
    const save = () => page.evaluate(({key,state})=>localStorage.setItem(key,JSON.stringify(state)),{key:STORAGE_KEY,state});
    await save();
    await page.goto(base);
    assert.equal(await page.locator('.journey-card .purple-text').textContent(), '99% mastered');
    bucket.records[last] = finalRecord;
    await save();
    await page.reload();
    assert.equal(await page.locator('.journey-card .purple-text').textContent(), '100% mastered');
  });
  await run('A full recovery archive prevents overwriting the original save',async(page,context)=>{
    await context.addInitScript(({key,recovery})=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===recovery)throw new DOMException('Full','QuotaExceededError');return original.call(this,k,v);};
      localStorage.setItem(key,'unreadable original');
    },{key:STORAGE_KEY,recovery:RECOVERY_KEY});
    await page.goto(base);await page.locator('#era').selectOption('1');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY),'unreadable original');
    assert.doesNotMatch(await page.locator('#app').textContent(), /saved on this device/i);
    await page.locator('[data-action="recover-save"]').waitFor();
  });
  await run('History Back and Forward restore the route for the bare app URL',async page=>{
    await page.goto(base);
    await page.getByRole('link',{name:'Type library',exact:true}).click();
    await page.goBack();
    await page.locator('.pokemon-hero').waitFor();
    assert.equal(page.url(),base);
    await page.goForward();
    await page.locator('.library-layout').waitFor();
    assert.equal(page.url(),base+'#library');
  });
  await run('Skip and navigation links work by keyboard without advancing or losing the quiz',async page=>{
    await page.goto(base);
    await page.locator('[data-mode="attack"]').click();
    const skip = page.getByRole('link',{name:'Skip to content'});
    await skip.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'main');
    assert.equal(page.url(),base+'#practice');
    await page.reload();
    await page.locator('.battle-panel').waitFor();
    await correctAnswer(page);
    await skip.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'main');
    assert.equal((await session(page)).index,0);
    assert.equal((await session(page)).answers.length,1);
    await page.getByRole('link',{name:'Type library',exact:true}).focus();
    await page.keyboard.press('Enter');
    const leavePrompt = page.getByRole('dialog');
    await leavePrompt.getByRole('button',{name:'Keep practicing'}).click();
    assert.equal((await session(page)).index,0);
    await page.goBack();
    await leavePrompt.getByRole('button',{name:'Leave session'}).click();
    await page.locator('.pokemon-hero').waitFor();
    assert.equal(await page.evaluate(()=>location.hash),'');
  });
  await run('Keyboard flow and interrupted lessons resume without replaying answers',async page=>{
    await startLesson(page);
    await page.locator('[data-answer="2"]').focus();await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),'next');
    await page.keyboard.press('Enter');assert.equal((await session(page)).index,1);
    assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H1');
    await page.locator('[data-action="hint"]').click();await page.reload();
    assert.equal((await session(page)).index,1);assert.equal((await session(page)).hint,true);
    assert.equal((await saved(page)).eras['6'].xp,10);await page.locator('.hint-box').waitFor();
  });
  await run('Lesson completion is saved on the final answer and survives a refresh',async page=>{
    await startLesson(page);
    for(let i=0;i<8;i++){await correctAnswer(page);if(i<7)await page.locator('[data-action="next"]').click();}
    assert.deepEqual((await saved(page)).eras['6'].lessons,['basics']);
    await page.reload();assert.equal((await session(page)).index,7);assert.equal((await session(page)).answered,true);
    await page.locator('[data-action="next"]').click();await page.reload();
    assert.equal((await saved(page)).eras['6'].xp,80);await page.locator('.result-panel').waitFor();
    await page.locator('[data-nav="practice"]').first().click();await page.locator('[data-mode="challenge"]').waitFor();
  });
  await run('Challenge badges are awarded before viewing results and only once after reload',async page=>{
    await page.goto(base+'#practice');await page.locator('[data-mode="challenge"]').click();
    for(let i=0;i<20;i++){await correctAnswer(page);if(i<19)await page.locator('[data-action="next"]').click();}
    assert.equal((await saved(page)).eras['6'].challenge.bestCorrect,20);
    await page.reload();await page.locator('[data-action="next"]').click();await page.reload();
    const result=(await saved(page)).eras['6'].challenge;
    assert.equal(result.attempts,1);assert.ok(result.passedAt);await page.locator('.result-panel').waitFor();
  });
  await run('Practice again preserves Water focus and the arena link exits results',async page=>{
    await page.goto(base+'#library');await page.locator('[data-type="Water"]').click();await page.locator('[data-action="type-practice"]').click();
    for(let i=0;i<18;i++){await correctAnswer(page);await page.locator('[data-action="next"]').click();}
    await page.reload();await page.locator('[data-action="again"]').click();
    const next=await session(page);assert.equal(next.questions.length,18);assert.ok(next.questions.every(q=>q.a==='Water'));assert.equal(next.focusType,'Water');
    for(let i=0;i<18;i++){await correctAnswer(page);await page.locator('[data-action="next"]').click();}
    await page.locator('[data-nav="practice"]').first().click();await page.locator('[data-mode="moves"]').waitFor();
    assert.equal(await session(page),null);
  });
  await run('Other tabs share progress without changing the active quiz or its era',async(page,context)=>{
    await startLesson(page);await correctAnswer(page);await page.locator('[data-action="next"]').click();
    const other=await context.newPage();await other.goto(base+'#practice');await other.locator('#era').selectOption('1');
    await other.locator('[data-mode="attack"]').click();await correctAnswer(other,'1');
    assert.equal(await page.locator('#era').inputValue(),'6');
    assert.equal((await session(page)).index,1);await correctAnswer(page);
    const state=await saved(page);assert.equal(state.eras['6'].xp,20);assert.equal(state.eras['1'].xp,10);
    assert.equal(await other.locator('#era').inputValue(),'1');
    await other.reload();assert.equal(await other.locator('#era').inputValue(),'1');await other.locator('.feedback').waitFor();
  });
  await run('Move-choice sessions retain verified choices and scores across reloads in every era',async page=>{
    for(const era of ['1','2','6']){
      await page.goto(base+'#practice');await page.locator('#era').selectOption(era);await page.locator('[data-mode="moves"]').click();
      await page.locator('[data-move="0"]').click();const before=await session(page);await page.reload();
      const after=await session(page);assert.deepEqual(after.answers,before.answers);
      assert.deepEqual(after.questions[0].moves,before.questions[0].moves);
      assert.equal((await saved(page)).eras[era].battles.attempts,1);
      await page.locator('[data-action="exit"]').click();await page.getByRole('dialog').getByRole('button',{name:'Leave session',exact:true}).click();
    }
  });
  console.log(`${passed} browser regressions passed.`);
}finally{
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
