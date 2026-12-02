import {ERAS, effectiveness, typesFor} from './data.js';
import {matchupKey} from './matchup.js';

export function compareEras(fromEra, toEra) {
  for (const era of [fromEra, toEra]) {
    if (typeof era !== 'string' || !Object.hasOwn(ERAS, era)) throw new Error('Unknown chart era');
  }
  const fromTypes = typesFor(fromEra);
  const toTypes = typesFor(toEra);
  const shared = fromTypes.filter(type => toTypes.includes(type));
  const changes = [];
  for (const attack of shared) {
    for (const defender of shared) {
      const before = effectiveness(attack, defender, fromEra);
      const value = effectiveness(attack, defender, toEra);
      if (before === value) continue;
      const ds = [defender];
      changes.push({a:attack, ds, key:matchupKey(attack, ds), before, value});
    }
  }
  return {
    changes,
    addedTypes:toTypes.filter(type => !fromTypes.includes(type)),
    removedTypes:fromTypes.filter(type => !toTypes.includes(type))
  };
}
