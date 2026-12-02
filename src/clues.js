import { effectiveness, typesFor } from './data.js';

// Questions invite recall before an answer. Mnemonics explain the rule after a reveal.
const prompts = {
  'Water>Fire': 'Picture a bucket of water landing on a campfire. What happens to the flames?',
  'Fire>Grass': 'Imagine a flame catching on dry leaves. Which side has the advantage?',
  'Grass>Water': 'Think of roots reaching into a pool. Which side makes use of the other?',
  'Fire>Water': 'The flame is the incoming attack. What happens when it meets a wave?',
  'Grass>Fire': 'Picture a vine brushing a flame. How well would the vine hold up as an attack?',
  'Water>Grass': 'The plant is receiving the splash. What can its roots do with water?',
  'Fire>Fire': 'A little flame lands in a bonfire. Is the bonfire especially vulnerable to more heat?',
  'Water>Water': 'A splash lands in a pool. Think about how the pool handles more water.',
  'Electric>Water': 'Picture lightning striking a pool. Which type is receiving the bolt?',
  'Electric>Flying': 'Picture a bird in a thunderstorm. This time the lightning is the attack.',
  'Electric>Ground': 'Picture a lightning rod carrying a bolt into the earth. Where does the charge go?',
  'Electric>Rock': 'Look closely at the defender. It is pure Rock. Would the rule for an Electric move hitting Ground apply?',
  'Ground>Electric': 'An earthquake hits a live wire. This time the earth is attacking. What happens to the wire?',
  'Rock>Electric': 'The move is a thrown stone. Does it have the same effect on an Electric target as an earthquake?',
  'Ground>Flying': 'Picture an earthquake beneath a bird in flight. Can the shaking ground reach it?',
  'Flying>Ground': 'Picture a bird diving at a target on the ground. Can the bird reach the target?',
  'Normal>Ghost': 'Picture Snorlax dropping onto a see-through ghost with Body Slam. What will Snorlax land on?',
  'Fighting>Ghost': 'A boxer lines up a jab with a ghost’s chin. What will the glove feel?',
  'Ghost>Normal': 'A ghost reaches out to tap a sleeping Snorlax. Will Snorlax feel the tap and wake up?',
  'Ghost>Fighting': 'Now the boxer is defending. Picture a shadow flying at the boxer’s chin. Whose move was it that passed through the ghost?',
  'Fighting>Normal': 'A trained boxer sees a first-timer leave their guard wide open. Who has the advantage?',
  'Normal>Fighting': 'This time Snorlax is attacking. Would boxing gloves protect the boxer from Snorlax’s Body Slam?',
  'Flying>Bug': 'Picture a bird swooping toward an insect. Which one is the natural prey?',
  'Rock>Flying': 'Think of a stone striking a wing. Which side is taking the hit?',
  'Fighting>Rock': 'Picture a martial artist chopping a stone slab. What happens to the slab?',
  'Bug>Grass': 'Imagine a caterpillar chewing through a leaf. Which side takes the damage?',
  'Rock>Ice': 'Picture a stone striking a sheet of ice. Which material cracks?',
  'Ice>Grass': 'Picture a frost settling on tender leaves. How well do the leaves cope?',
  'Ice>Flying': 'Picture ice forming on a bird’s wings. What happens to the bird’s flight?',
  'Ice>Ground': 'Picture a hard freeze spreading through the soil. The ice is the incoming attack.',
  'Ice>Dragon': 'Use the picture of a dragon shivering in the cold. How does it handle an Ice attack?',
  'Psychic>Fighting': 'Brains over brawn. The boxer raises both gloves. Can they block a move powered by thought?',
  'Fighting>Psychic': 'This time the boxer throws the jab. If the psychic can read the boxer’s mind, how cleanly will the glove land?',
  'Psychic>Poison': 'Mind over venom. A psychic sends a peacock of light swooping toward Arbok. Which one has the fangs, and which one has the advantage?',
  'Poison>Psychic': 'Now Arbok spits venom at the psychic. Did the peacock in the story stand guard, or did it do the attacking?',
  'Psychic>Dark': 'Picture a mind reader facing a mind shrouded in darkness. Can the reader reach it?',
  'Poison>Steel': 'Picture a drop of venom on a metal shield. Can the metal itself be poisoned?',
  'Fighting>Dark': 'Picture a disciplined fighter facing a trickster. Who has the edge?',
  'Fire>Steel': 'Picture a steel bar inside a furnace. What does the heat do to the metal?',
  'Dragon>Fairy': 'Picture a dragon’s breath meeting a fairy’s protective spell. Can the attack get through?',
  'Steel>Fairy': 'Think of iron breaking a fairy’s enchantment. Which side is attacking?',
};

function chartHistoryClue(attack, defender, era) {
  const pair = `${attack}>${defender}`;
  if (pair === 'Bug>Psychic') return 'Imagine a buzzing bug breaking a psychic’s concentration. Who loses focus? This matchup has stayed the same since Generation I.';
  if (pair === 'Psychic>Bug') return 'A Psychic move is coming at pure Bug. Think of Caterpie, then Beedrill: which one also has the Poison typing that Psychic exploits? This distinction holds in every era.';
  if (pair === 'Ghost>Psychic') return era === '1'
    ? 'You are using Generation I. If you remember Ghost moves haunting Psychic targets, that rule starts in Generation II. Could the earlier hit connect?'
    : 'Picture a haunting breaking someone’s concentration. You are using the chart from Generation II or later.';
  if (pair === 'Ice>Fire') return era === '1'
    ? 'This is Generation I, before Fire gained its resistance to Ice. Would the flame soften this hit yet?'
    : 'From Generation II onward, picture Fire melting part of an incoming ice shard. How much of the hit gets through?';
  if (pair === 'Bug>Poison' || pair === 'Poison>Bug') {
    if (era === '1') return attack === 'Bug'
      ? 'Generation I gives each side a weakness to the other. This time the swarm cracks the poison vial. Which side is defending?'
      : 'Generation I gives each side a weakness to the other. This time the bug spray hits the swarm. Which side is defending?';
    return attack === 'Bug' ? 'From Generation II onward, the Poison defender’s fumes thin out an incoming swarm. How much of the swarm reaches it?'
      : 'From Generation II onward, Poison lost its old advantage over Bug. Picture a drop of poison landing on Caterpie like an ordinary hit. Which type is defending this time?';
  }
  if (defender === 'Steel' && (attack === 'Ghost' || attack === 'Dark')) return era === '2'
    ? `In Generations II–V, picture steel armor dulling an incoming ${attack} attack. How much gets through?`
    : `Steel’s defenses changed in Generation VI. Does it still resist incoming ${attack} moves?`;
}

function singleClue(attack, defender, era) {
  const specific = chartHistoryClue(attack, defender, era) ?? prompts[`${attack}>${defender}`];
  if (specific) return specific;

  // Give one complete, era-correct chart group as a foothold for an unfamiliar pair.
  const types = typesFor(era);
  const weak = types.filter(type => effectiveness(attack, type, era) === 2);
  if (weak.length) {
    const targets = weak.length === 1 ? weak[0] : weak.slice(0, -1).join(', ') + ' and ' + weak.at(-1);
    return `In this era, only ${targets} ${weak.length === 1 ? 'is' : 'are'} weak to ${attack} moves. Is ${defender} in that group? If it isn’t, think about how well it can take the hit.`;
  }
  return `Normal moves never hit a type for extra damage. Does ${defender} resist ordinary hits, avoid them entirely, or take them normally?`;
}

export function recallClue(attack, defenders, era) {
  if (defenders.length === 1) return singleClue(attack, defenders[0], era);
  const steps = `Keep ${attack} as the move. First picture it hitting pure ${defenders[0]}, then pure ${defenders[1]}. Multiply both matchup factors to get the final multiplier.`;
  const history = defenders.map(defender => chartHistoryClue(attack, defender, era)).filter(Boolean);
  return [steps, ...history].join(' ');
}
