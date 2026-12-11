import {COLORS, ERAS, LABELS, effectiveness, multiplier, typesFor} from './data.js';
import {matchupKey} from './matchup.js';
import {typeSymbolBadge} from './type-text.js';

function damageButton(attack, defenders, value) {
  const color = value === 0 ? 0 : value < 1 ? 'half' : value > 1 ? 2 : 1;
  const damage = multiplier(value);
  return `<button class="chart-cell effect-${color}" data-pair="${matchupKey(attack, defenders)}" aria-label="${attack} attacks ${defenders.join(' / ')}: ${damage}, ${LABELS[value]}">${damage}</button>`;
}

export function typeMatrix(attackers, defenders, era, {badge, typeIcon}) {
  const headers = defenders.map(type => `<th scope="col"><span class="column-type" style="color:${COLORS[type]}">${typeIcon(type)}<span>${type}</span></span></th>`);
  const rows = attackers.map(attack => {
    const cells = defenders.map(defend => `<td>${damageButton(attack, [defend], effectiveness(attack, defend, era))}</td>`);
    return `<tr><th scope="row">${badge(attack)}</th>${cells.join('')}</tr>`;
  });
  return `<div class="chart-wrap" role="region" tabindex="0" aria-label="Scrollable type matchup chart">
    <table class="type-chart">
      <caption>${ERAS[era].name} · Rows attack, columns defend</caption>
      <thead><tr><th scope="col" class="corner">Defends →<br>Attacks ↓</th>${headers.join('')}</tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
  </div>`;
}

export function factorExpression(attack, defenders, era) {
  return defenders.map(type => multiplier(effectiveness(attack, type, era)).slice(0, -1)).join(' × ');
}

function dualChart(questions, era, {badge}) {
  const rows = questions.map(({a, ds, value}) => {
    return `<tr>
      <th scope="row">${badge(a)}</th>
      <td><div class="lesson-defenders">${ds.map(type => typeSymbolBadge(type)).join('<span aria-hidden="true">/</span>')}</div></td>
      <td><div class="lesson-calculation"><span>${factorExpression(a, ds, era)} =</span> ${damageButton(a, ds, value)}</div></td>
    </tr>`;
  });
  return `<div class="chart-wrap" role="region" tabindex="0" aria-label="Dual-type lesson chart">
    <table class="lesson-dual-chart">
      <caption>${ERAS[era].name} · Multiply both defending types</caption>
      <thead><tr><th scope="col">Attacking move</th><th scope="col">Defending types</th><th scope="col">Damage</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
  </div>`;
}

export function lessonTypeChart(questions, era, labels) {
  if (!questions.length) return '';
  let chart;
  if (questions.some(q => q.ds.length > 1)) {
    chart = dualChart(questions, era, labels);
  } else {
    const types = typesFor(era);
    const attackers = types.filter(type => questions.some(q => q.a === type));
    const defenders = types.filter(type => questions.some(q => q.ds.includes(type)));
    chart = typeMatrix(attackers, defenders, era, labels);
  }
  return `<details class="lesson-type-chart">
    <summary>Lesson type chart</summary>
    <p>Select a damage multiplier for its memory hook.</p>
    ${chart}
  </details>`;
}
