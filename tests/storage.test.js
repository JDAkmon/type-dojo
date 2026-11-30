import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState,STORAGE_KEY} from '../src/progress.js';
import {loadProgress,saveProgress,saveCheckpoint,recoveryFiles,RECOVERY_KEY} from '../src/storage.js';
import {READING_KEY,SESSION_KEY} from '../src/session.js';

function memoryStorage(raw){
  const values=new Map(raw==null?[]:[[STORAGE_KEY,raw]]);
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
}

test('Unreadable saves retain exact original bytes before a new save is written',()=>{
  const original=' { "valuable": "old progress", malformed';
  const storage=memoryStorage(original),state=loadProgress(storage);
  assert.equal(storage.getItem(STORAGE_KEY),original);
  assert.equal(recoveryFiles(storage)[0].raw,original);
  loadProgress(storage);assert.equal(recoveryFiles(storage).length,1);
  state.era='2';saveProgress(storage,state);
  assert.equal(loadProgress(storage).era,'2');assert.equal(recoveryFiles(storage)[0].raw,original);
  storage.setItem(STORAGE_KEY,'a second broken save');loadProgress(storage);
  assert.deepEqual(recoveryFiles(storage).map(b=>b.raw),[original,'a second broken save']);
});

test('A failed recovery write or invalid recovery archive never overwrites the original save',()=>{
  const original='unreadable';
  const storage=memoryStorage(original),set=storage.setItem;
  storage.setItem=(key,value)=>{if(key===RECOVERY_KEY)throw new Error('Quota exceeded');set(key,value);};
  assert.throws(()=>saveProgress(storage,freshState()));
  assert.equal(storage.getItem(STORAGE_KEY),original);
  storage.setItem=set;storage.setItem(RECOVERY_KEY,'invalid archive');
  assert.throws(()=>saveProgress(storage,freshState()));
  assert.equal(storage.getItem(STORAGE_KEY),original);
});

test('Valid progress round trips without creating a recovery archive',()=>{
  const s=freshState();s.eras['6'].xp=1000;
  const storage=memoryStorage(JSON.stringify(s));
  assert.deepEqual(loadProgress(storage),s);assert.deepEqual(recoveryFiles(storage),[]);
  s.era='1';saveProgress(storage,s);assert.deepEqual(loadProgress(storage),s);
});

test('Saving a checkpoint switches between a quiz and lesson notes, preserving unrelated tab data', () => {
  const state = freshState(), progress = memoryStorage(), tab = memoryStorage();
  state.era = '2';
  const lessonId = 'physical';
  const session = {mode:'lesson',era:'2',lesson:lessonId,index:3};
  tab.setItem('unrelated', 'keep');
  tab.setItem(READING_KEY, 'old notes');
  saveCheckpoint(progress, tab, {state,session,lessonId});
  assert.equal(tab.getItem(SESSION_KEY), JSON.stringify(session));
  assert.equal(tab.getItem(READING_KEY), null);
  assert.deepEqual(loadProgress(progress), state);
  saveCheckpoint(progress, tab, {state,session:null,lessonId});
  assert.equal(tab.getItem(SESSION_KEY), null);
  assert.deepEqual(JSON.parse(tab.getItem(READING_KEY)), {era:'2',lesson:lessonId});
  assert.equal(tab.getItem('unrelated'), 'keep');
});

test('A tab storage denial before or partway through a switch preserves quiz, notes and progress bytes', () => {
  const state = freshState(), localBytes = JSON.stringify(state, null, 2);
  for (const failure of ['read','remove','set']) {
    const tab = memoryStorage(), progress = memoryStorage(localBytes);
    const oldQuiz = '  old session bytes ', oldNotes = '';
    tab.setItem(SESSION_KEY, oldQuiz);
    tab.setItem(READING_KEY, oldNotes);
    const error = new Error('storage denied');
    const get = tab.getItem, set = tab.setItem;
    if (failure === 'read') tab.getItem = () => {throw error;};
    if (failure === 'remove') tab.removeItem = () => {throw error;};
    if (failure === 'set') tab.setItem = (key, value) => {
      if (key === READING_KEY) throw error;
      set(key, value);
    };
    assert.throws(() => saveCheckpoint(progress, tab, {state,session:null,lessonId:'dual'}), error);
    assert.equal(get(SESSION_KEY), oldQuiz);
    assert.equal(get(READING_KEY), oldNotes);
    assert.equal(progress.getItem(STORAGE_KEY), localBytes);
  }
});

test('A denied progress commit restores exact prior tab entries, including missing keys and empty strings', () => {
  const state = freshState(), localBytes = JSON.stringify(state, null, 2);
  for (const target of [null, {mode:'lesson',index:1}]) {
    for (const quizBytes of [null, '', ' previous quiz ']) {
      for (const notesBytes of [null, '', ' previous notes ']) {
        const tab = memoryStorage(), progress = memoryStorage(localBytes);
        if (quizBytes !== null) tab.setItem(SESSION_KEY, quizBytes);
        if (notesBytes !== null) tab.setItem(READING_KEY, notesBytes);
        progress.setItem = () => {throw new Error('local quota');};
        assert.throws(() => saveCheckpoint(progress, tab, {state,session:target,lessonId:'basics'}), /local quota/);
        assert.equal(tab.getItem(SESSION_KEY), quizBytes);
        assert.equal(tab.getItem(READING_KEY), notesBytes);
        assert.equal(progress.getItem(STORAGE_KEY), localBytes);
      }
    }
  }
});

test('Permanent tab write denial keeps the previous bookmark even if removals would succeed', () => {
  const state = freshState(), localBytes = JSON.stringify(state, null, 2);
  for (const session of [null, {index:2}]) {
    const active = session ? SESSION_KEY : READING_KEY;
    const other = session ? READING_KEY : SESSION_KEY;
    const identical = JSON.stringify(session ?? {era:state.era,lesson:'basics'});
    for (const activeBytes of [null, identical]) {
      const tab = memoryStorage(), progress = memoryStorage(localBytes);
      if (activeBytes !== null) tab.setItem(active, activeBytes);
      tab.setItem(other, 'previous bookmark');
      tab.setItem = () => {throw new Error('all tab writes denied');};
      assert.throws(() => saveCheckpoint(progress, tab, {state,session,lessonId:'basics'}), /writes denied/);
      assert.equal(tab.getItem(other), 'previous bookmark');
      assert.equal(tab.getItem(active), activeBytes);
      assert.equal(progress.getItem(STORAGE_KEY), localBytes);
    }
  }
});

test('A near-quota transfer fails safely when the new bookmark cannot fit alongside the previous one', () => {
  const state = freshState(), tab = memoryStorage(), progress = memoryStorage();
  const session = {description:'x'.repeat(50)};
  const size = JSON.stringify(session).length;
  const prior = 'r'.repeat(size);
  const set = tab.setItem;
  tab.setItem = (key, value) => {
    const other = tab.getItem(key === SESSION_KEY ? READING_KEY : SESSION_KEY) ?? '';
    if (value.length + other.length > size) throw new Error('tab quota');
    set(key, value);
  };
  tab.setItem(READING_KEY, prior);
  progress.setItem = () => {throw new Error('local quota');};
  const write = () => saveCheckpoint(progress, tab, {state,session,lessonId:'basics'});
  assert.throws(write, /tab quota/);
  assert.equal(tab.getItem(READING_KEY), prior);
  assert.equal(tab.getItem(SESSION_KEY), null);
  session.description = '';
  const withRoom = 'short';
  tab.setItem(READING_KEY, withRoom);
  assert.throws(write, /local quota/);
  assert.equal(tab.getItem(READING_KEY), withRoom);
  assert.equal(tab.getItem(SESSION_KEY), null);
});
