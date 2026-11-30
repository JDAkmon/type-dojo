import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeCheckpoint, decodeCheckpoint} from '../src/checkpoint.js';
import {LESSONS} from '../src/data.js';
import {lessonQuestions} from '../src/progress.js';

const eras = ['1', '2', '6'];
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const base = {era: '1', completed: [], lesson: null, answers: null, hint: false};
const choicesFor = question => question.ds.length === 2 ? [0, 0.25, 0.5, 1, 2, 4] : [0, 0.5, 1, 2];
const available = era => LESSONS.filter(lesson => lessonQuestions(lesson, era).length);
const final = {
  era: '6', completed: ['basics','elements','physical','strange','later','dual'], lesson: 'dual',
  answers: Array.from({length: 7}, () => ({value: 4, assisted: true})), hint: true
};

test('V1 curriculum retains the question identities and positions carried by existing codes', () => {
  const keys = {
    basics: 'Water>Fire Fire>Grass Grass>Water Fire>Water Grass>Fire Water>Grass Fire>Fire Water>Water',
    elements: 'Electric>Water Electric>Ground Ice>Grass Ice>Ground Electric>Flying Ice>Dragon Electric>Fire Ice>Fire',
    physical: 'Ground>Electric Rock>Electric Flying>Bug Rock>Flying Fighting>Rock Ground>Flying Bug>Grass Rock>Ice',
    strange: 'Normal>Ghost Fighting>Ghost Psychic>Fighting Psychic>Poison Ghost>Psychic Bug>Poison Ghost>Normal Poison>Bug',
    later: 'Psychic>Dark Poison>Steel Fighting>Dark Fire>Steel Ghost>Steel Dark>Steel Dragon>Fairy Steel>Fairy',
    dual: 'Rock>Fire+Flying Grass>Fire+Flying Water>Ground+Water Electric>Ground+Water Ice>Flying+Ground Fire>Grass+Water Ground>Flying+Rock Water>Fire+Ground'
  };
  for (const era of eras) {
    for (const [id, fixture] of Object.entries(keys)) {
      const expected = fixture.split(' ');
      if (id === 'later' && era === '1') expected.length = 0;
      if (id === 'later' && era === '2') expected.length = 6;
      const lesson = LESSONS.find(item => item.id === id);
      assert.deepEqual(lessonQuestions(lesson, era).map(q => q.key), expected, era + ' ' + id);
    }
  }
});

test('Handwritten V1 codes stay compatible, including partial hinted dual-type rounds', () => {
  const cases = [
    ['0000-000H', base],
    ['0059-4JBN', {...base, lesson: 'elements'}],
    ['8D51-AVD7', {...base, era: '2', completed: ['later','dual'], lesson: 'later', answers: []}],
    ['EKB8-JH3A', {
      era: '6', completed: ['basics','strange','dual'], lesson: 'dual', hint: true,
      answers: [{value: 0.25, assisted: true}, {value: 0, assisted: false}, {value: 4, assisted: true}]
    }],
    ['H3FE-3E3C', final]
  ];
  for (const [code, checkpoint] of cases) {
    assert.deepEqual(decodeCheckpoint(code), checkpoint);
    assert.equal(encodeCheckpoint(checkpoint), code);
    assert.equal(encodeCheckpoint({...checkpoint, completed: [...checkpoint.completed].reverse()}), code);
  }
  for (const input of [' oo59-4jbn ', 'oo59 4jbn', '00594jbn']) {
    assert.equal(encodeCheckpoint(decodeCheckpoint(input)), '0059-4JBN');
  }
  assert.equal(encodeCheckpoint(decodeCheckpoint('8d5l-avd7')), '8D51-AVD7');
});

test('Every era, chapter completion subset, reading page, quiz cursor and current hint round-trips', () => {
  const codes = new Set();
  function verify(checkpoint) {
    const code = encodeCheckpoint(checkpoint);
    assert.match(code, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    assert.ok(!codes.has(code));
    codes.add(code);
    assert.deepEqual(decodeCheckpoint(code), checkpoint);
  }
  for (const era of eras) {
    const lessons = available(era);
    for (let mask = 0; mask < 2 ** lessons.length; mask++) {
      const completed = lessons.filter((_, index) => mask & (1 << index)).map(lesson => lesson.id);
      const landing = {...base, era, completed};
      verify(landing);
      for (const lesson of lessons) {
        const notes = {...landing, lesson: lesson.id};
        verify(notes);
        const answers = [];
        for (const question of lessonQuestions(lesson, era)) {
          for (const hint of [false, true]) verify({...notes, answers, hint});
          const values = choicesFor(question);
          answers.push({value: values[(mask + answers.length) % values.length], assisted: (mask + answers.length) % 3 === 0});
        }
      }
    }
  }
  assert.equal(codes.size, 15680);
});

test('Every possible neighboring first-answer choice and assistance flag survives at every prefix position', () => {
  for (const era of eras) {
    for (const lesson of available(era)) {
      const questions = lessonQuestions(lesson, era);
      const answers = [];
      for (const question of questions.slice(0, -1)) {
        const options = choicesFor(question).flatMap(value => [false, true].map(assisted => ({value, assisted})));
        for (const a of options) for (const b of options) {
          const prefix = [...answers, a];
          if (prefix.length < questions.length - 1) prefix.push(b);
          const checkpoint = {...base, era, lesson: lesson.id, answers: prefix, hint: a.assisted};
          assert.deepEqual(decodeCheckpoint(encodeCheckpoint(checkpoint)), checkpoint);
        }
        answers.push(options.at(-1));
      }
    }
  }
});

function fromWord(word) {
  let code = '';
  for (let i = 0; i < 8; i++) {
    code = alphabet[word % alphabet.length] + code;
    word = Math.floor(word / alphabet.length);
  }
  return code.slice(0, 4) + '-' + code.slice(4);
}

test('25,000 deterministic samples spanning the packed V1 range decode and encode identically', () => {
  let seed = 12481880;
  for (let i = 0; i < 25000; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const payload = Math.floor(seed / 2 ** 32 * 15887969920);
    const code = fromWord(payload * 37 + 17);
    assert.equal(encodeCheckpoint(decodeCheckpoint(code)), code);
  }
  for (const payload of [0, 15887969919]) {
    const code = fromWord(payload * 37 + 17);
    assert.equal(encodeCheckpoint(decodeCheckpoint(code)), code);
  }
  assert.throws(() => decodeCheckpoint(fromWord(15887969920 * 37 + 17)), /invalid/i);
  assert.throws(() => decodeCheckpoint(fromWord(2 ** 34 * 37 + 17)), /version/i);
});

test('All single-symbol substitutions and adjacent transpositions of the sample codes fail', () => {
  for (const formatted of ['0000-000H', '0059-4JBN', '8D51-AVD7', 'EKB8-JH3A', 'H3FE-3E3C']) {
    const code = formatted.replace('-', '');
    for (let i = 0; i < code.length; i++) {
      for (const other of alphabet) {
        if (other !== code[i]) assert.throws(() => decodeCheckpoint(code.slice(0, i) + other + code.slice(i + 1)));
      }
      if (i > 0 && code[i - 1] !== code[i]) {
        assert.throws(() => decodeCheckpoint(code.slice(0, i - 1) + code[i] + code[i - 1] + code.slice(i + 1)));
      }
    }
  }
});

test('Malformed codes, impossible eras, unavailable chapters and invalid answer data fail', () => {
  for (const text of [null, [], '', '0000', '00000-000H', '00-00-000H', '0000_000H', '0000-000U', '0000-00ßH']) {
    assert.throws(() => decodeCheckpoint(text));
  }
  for (const overrides of [
    {era: '8'}, {era: 1}, {completed: 'basics'}, {completed: ['later']}, {completed: ['basics','basics']},
    {lesson: 'later'}, {lesson: 'graduation'}, {lesson: 0}, {answers: []}, {hint: true},
    {lesson: 'basics', hint: true}, {lesson: 'basics', answers: [null]},
    {lesson: 'basics', answers: [{value: 4, assisted: true}]},
    {lesson: 'basics', answers: [{value: 0.5, assisted: 0}]},
    {lesson: 'basics', answers: [], hint: 1},
    {era: '2', lesson: 'later', answers: Array(6).fill({value: 1, assisted: false})},
    {lesson: 'dual', answers: Array(8).fill({value: 1, assisted: true})}
  ]) {
    assert.throws(() => encodeCheckpoint({...base, ...overrides}));
  }
});
