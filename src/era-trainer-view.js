import {ERAS, LABELS, mnemonic, multiplier} from './data.js';
import {compareEras} from './era-comparison.js';

const eraIds = Object.keys(ERAS);
const choices = [0, 0.5, 1, 2];

export function createEraTrainer(initialFrom = '2') {
  return {from:initialFrom === '1' ? '1' : '2', to:'6', round:null};
}

function questionId(change, era) {
  return era + '/' + change.key;
}

export function restoreEraTrainer(saved, initialFrom = '2') {
  if (!saved || !eraIds.includes(saved.from) || !eraIds.includes(saved.to) || saved.from === saved.to) {
    return createEraTrainer(initialFrom);
  }
  const state = {from:saved.from, to:saved.to, round:null};
  const round = saved.round;
  if (!round) return state;
  const {changes} = compareEras(state.from, state.to);
  const valid = new Set(changes.flatMap(q => [questionId(q, state.from), questionId(q, state.to)]));
  const {order, answers, index} = round;
  if (!Array.isArray(order) || order.length !== valid.size || new Set(order).size !== valid.size ||
      !order.every(id => valid.has(id)) || !Number.isInteger(index) || index < 0 || index > order.length ||
      !Array.isArray(answers) || answers.length < index || answers.length > Math.min(index + 1, order.length) ||
      !answers.every(value => choices.includes(value))) return state;
  return {...state, round:{order:[...order], index, answers:[...answers]}};
}

function newRound(state) {
  const {changes} = compareEras(state.from, state.to);
  const rows = [...changes];
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  // Return to each matchup after the others, asking about its opposite era.
  const first = [], second = [];
  for (const row of rows) {
    const startFrom = Math.random() < .5;
    first.push(questionId(row, startFrom ? state.from : state.to));
    second.push(questionId(row, startFrom ? state.to : state.from));
  }
  return {order:first.concat(second), index:0, answers:[]};
}

export function updateEraTrainer(state, action, value) {
  const {from, to, round} = state;
  if (action === 'compare') return round ? {...state, round:null} : state;
  if (action === 'start') {
    if (round && round.index < round.order.length) return state;
    return {...state, round:newRound(state)};
  }
  if (!round) {
    if (action === 'swap') return {from:to, to:from, round:null};
    if (!['from','to'].includes(action) || !eraIds.includes(value) || state[action] === value) return state;
    const other = action === 'from' ? 'to' : 'from';
    return {...state, [action]:value, [other]:value === state[other] ? state[action] : state[other]};
  }
  if (round.index >= round.order.length) return state;
  if (action === 'answer' && round.answers.length === round.index) {
    const choice = choices.find(n => value === n || value === String(n));
    if (choice !== undefined) return {...state, round:{...round, answers:[...round.answers, choice]}};
  }
  if (action === 'next' && round.answers.length === round.index + 1) {
    return {...state, round:{...round, index:round.index + 1}};
  }
  return state;
}

function eraSelect(side, name, id) {
  const options = eraIds.map(era => `<option value="${era}" ${id === era ? 'selected' : ''}>${ERAS[era].short}</option>`);
  return `<label class="era-select">${name}<select data-era-side="${side}">${options.join('')}</select></label>`;
}

function eraButton(action, label, style = 'secondary') {
  return `<button type="button" class="${style}" data-era-action="${action}">${label}</button>`;
}

function damage(value) {
  return `<span class="era-damage" data-multiplier="${value}">${multiplier(value)}</span>`;
}

function reference(state, comparison, badge) {
  const {from, to} = state;
  const {changes, addedTypes, removedTypes} = comparison;
  const rows = changes.map(({a, ds, key, before, value}) => `<tr data-matchup="${key}">
    <th scope="row">${badge(a, false, from)}</th><td>${badge(ds[0], false, from)}</td>
    <td data-era-value="from">${damage(before)}</td><td data-era-value="to">${damage(value)}</td>
  </tr>`).join('');
  const types = addedTypes.length ? addedTypes : removedTypes;
  const available = addedTypes.length ? to : from;
  const debuts = [['Gen II', ['Dark', 'Steel']], ['Gen VI', ['Fairy']]];
  const typeGroups = debuts.map(([generation, group]) => {
    const badges = group.filter(type => types.includes(type)).map(type => badge(type, false, available));
    return badges.length ? `<li>${badges.join(' ')} <span>Introduced in ${generation}</span></li>` : '';
  });
  const note = types.length ? `<section class="era-types-note">
    <h3>Type availability</h3>
    <p>Among these two charts, ${types.length === 1 ? 'this type exists' : 'these types exist'} only in ${ERAS[available].short}.</p>
    <ul class="era-type-list">${typeGroups.join('')}</ul>
  </section>` : '';
  return `<div class="era-card">
    <div class="era-selectors">${eraSelect('from', 'First era', from)}
      ${eraButton('swap', 'Swap eras')}${eraSelect('to', 'Second era', to)}</div>
    <h2>Changed matchups</h2>
    <table class="era-change-table"><caption class="sr-only">${ERAS[from].short} and ${ERAS[to].short} damage multipliers</caption>
      <thead><tr><th scope="col">Attack</th><th scope="col">Defender</th><th scope="col">${ERAS[from].short}</th><th scope="col">${ERAS[to].short}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${note}
    <div class="era-actions">${eraButton('start', 'Practice these changes', 'primary')}
      <span>${changes.length * 2} questions · no XP</span></div>
  </div>`;
}

function questionFor(id, changes, from) {
  const [era, key] = id.split('/');
  const change = changes.find(row => row.key === key);
  return {era, change, expected:era === from ? change.before : change.value};
}

function drill(state, changes, badge) {
  const {from, to, round} = state;
  if (round.index === round.order.length) {
    const correct = round.answers.filter((answer, i) => answer === questionFor(round.order[i], changes, from).expected).length;
    return `<section class="era-card era-drill">
      <h2 id="era-results" tabindex="-1">Drill results</h2>
      <p class="era-score"><strong id="era-score">${correct} / ${round.order.length}</strong> correct</p>
      <p>${ERAS[from].short} and ${ERAS[to].short}</p>
      <div class="era-actions">${eraButton('start', 'Practice again', 'primary')}${eraButton('compare', 'Back to comparison')}</div>
    </section>`;
  }
  const {era, change, expected} = questionFor(round.order[round.index], changes, from);
  const {a, ds:[defender]} = change;
  const answered = round.answers.length > round.index;
  const picked = round.answers[round.index];
  const prompt = `In ${ERAS[era].short}, what is the type-chart multiplier for ${a} attacking pure ${defender}?`;
  let answerArea;
  if (answered) {
    const correct = picked === expected;
    const verdict = correct ? `Correct · ${multiplier(expected)}`
      : `You chose ${multiplier(picked)}. ${ERAS[era].short} uses ${multiplier(expected)}.`;
    answerArea = `<div class="era-response"><div class="era-feedback" data-correct="${correct}" role="status">
        <strong>${verdict}</strong>
        <div class="era-rule-pair"><span>${ERAS[from].short} ${damage(change.before)}</span><span>${ERAS[to].short} ${damage(change.value)}</span></div>
        <p>${mnemonic(a, defender, era)}</p>
      </div>
      ${eraButton('next', round.index + 1 === round.order.length ? 'See results' : 'Next question', 'primary')}</div>`;
  } else {
    answerArea = `<div class="era-answers" role="group" aria-labelledby="era-question">${choices.map(value =>
      `<button type="button" class="era-answer" data-era-action="answer" data-value="${value}"><b>${multiplier(value)}</b><span>${LABELS[value]}</span></button>`
    ).join('')}</div>`;
  }
  return `<section class="era-card era-drill">
    <div class="era-drill-top"><span>Question ${round.index + 1} of ${round.order.length}</span>${eraButton('compare', 'End drill &amp; compare', 'text-button')}</div>
    <h2 id="era-question" data-matchup="${change.key}" data-question-era="${era}" tabindex="-1">${prompt}</h2>
    <div class="era-duel" aria-hidden="true">${badge(a, true, era)} <span>→</span> ${badge(defender, true, era)}</div>
    ${answerArea}
  </section>`;
}

export function renderEraTrainer(state, {heading, badge}) {
  const comparison = compareEras(state.from, state.to);
  const description = state.round ? 'Practice the rules for each named era.'
    : 'Compare two game eras, then practice the matchups that changed. These controls apply to this trainer.';
  return `<div class="era-trainer">${heading('GAME RULES', 'Generation differences', description)}
    ${state.round ? drill(state, comparison.changes, badge) : reference(state, comparison, badge)}
  </div>`;
}
