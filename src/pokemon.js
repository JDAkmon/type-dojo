import {typesFor} from './data.js';
import {defenderPortraits, earlierTypes} from './defender-portraits.js';

// Species typings are separate from move types. Sprite art is shared across chart eras.
export const POKEMON = [
  [1,'Bulbasaur',['Grass','Poison'],1], [4,'Charmander',['Fire'],1],
  [6,'Charizard',['Fire','Flying'],1], [7,'Squirtle',['Water'],1],
  [10,'Caterpie',['Bug'],1], [12,'Butterfree',['Bug','Flying'],1],
  [15,'Beedrill',['Bug','Poison'],1],
  [16,'Pidgey',['Normal','Flying'],1], [23,'Ekans',['Poison'],1],
  [25,'Pikachu',['Electric'],1], [35,'Clefairy',['Fairy'],1],
  [50,'Diglett',['Ground'],1], [63,'Abra',['Psychic'],1],
  [66,'Machop',['Fighting'],1], [74,'Geodude',['Rock','Ground'],1],
  [81,'Magnemite',['Electric','Steel'],1], [87,'Dewgong',['Water','Ice'],1],
  [92,'Gastly',['Ghost','Poison'],1], [94,'Gengar',['Ghost','Poison'],1],
  [95,'Onix',['Rock','Ground'],1], [114,'Tangela',['Grass'],1],
  [123,'Scyther',['Bug','Flying'],1], [124,'Jynx',['Ice','Psychic'],1],
  [130,'Gyarados',['Water','Flying'],1], [131,'Lapras',['Water','Ice'],1],
  [133,'Eevee',['Normal'],1], [143,'Snorlax',['Normal'],1],
  [144,'Articuno',['Ice','Flying'],1], [145,'Zapdos',['Electric','Flying'],1],
  [147,'Dratini',['Dragon'],1], [149,'Dragonite',['Dragon','Flying'],1],
  [197,'Umbreon',['Dark'],2], [200,'Misdreavus',['Ghost'],2],
  [185,'Sudowoodo',['Rock'],2], [227,'Skarmory',['Steel','Flying'],2],
  [260,'Swampert',['Water','Ground'],3], [270,'Lotad',['Water','Grass'],3],
  [302,'Sableye',['Dark','Ghost'],3],
  [376,'Metagross',['Steel','Psychic'],3], [379,'Registeel',['Steel'],3],
  [448,'Lucario',['Fighting','Steel'],4], [460,'Abomasnow',['Grass','Ice'],4],
  [471,'Glaceon',['Ice'],4], [598,'Ferrothorn',['Grass','Steel'],5],
  [641,'Tornadus',['Flying'],5]
].map(([id,name,types,generation])=>({id,name,types,generation}));

export const BUDDIES = [25,1,4,7,133];
const chartGeneration = {'1':1, '2':5, '6':9};
export function pokemonTypes(pokemon, era) {
  return [...(earlierTypes[pokemon.id]?.[chartGeneration[era]] ?? pokemon.types)];
}
const versionGenerations = {
  'red-blue':1, yellow:1, crystal:2, 'black-2-white-2':5,
  'omega-ruby-alpha-sapphire':6, 'lets-go-pikachu-lets-go-eevee':7, 'scarlet-violet':9
};
// The named game's roster applies to an attacker's learnset.
const absentFromScarletViolet = new Set([10,12,15,16,63,66,95,114,124,598]);

export function availablePokemon(era, versionGroup) {
  const chartMax = era === '1' ? 1 : era === '2' ? 5 : 9;
  const max = Math.min(chartMax, versionGenerations[versionGroup] ?? chartMax);
  return POKEMON.filter(p => {
    if (p.generation > max) return false;
    if (versionGroup === 'lets-go-pikachu-lets-go-eevee') return p.id <= 151 || p.id === 808 || p.id === 809;
    if (versionGroup === 'scarlet-violet') return !absentFromScarletViolet.has(p.id);
    return true;
  });
}
const defenderRoster = [...POKEMON, ...defenderPortraits];
const catalogByEra = new Map();

function catalogFor(era) {
  if (!catalogByEra.has(era)) {
    const allowed = new Set(typesFor(era));
    const byTyping = new Map();
    for (const pokemon of defenderRoster) {
      const types = pokemonTypes(pokemon, era);
      if (!types.every(type => allowed.has(type))) continue;
      const key = types.sort().join('+');
      if (!byTyping.has(key)) byTyping.set(key, pokemon);
    }
    catalogByEra.set(era, {allowed, byTyping, roster:Object.freeze([...byTyping.values()])});
  }
  return catalogByEra.get(era);
}

export function trainingDefenders(era) {
  return catalogFor(era).roster;
}

export function pokemonForTypes(types, era) {
  if (!Array.isArray(types) || types.length < 1 || types.length > 2) return undefined;
  const catalog = catalogFor(era);
  if (!types.every(type => catalog.allowed.has(type))) return undefined;
  return catalog.byTyping.get([...types].sort().join('+'));
}
export function representative(type,era) {
  return pokemonForTypes([type],era);
}
export function byId(id) {
  const number = Number(id);
  return POKEMON.find(p => p.id === number) ?? defenderPortraits.find(p => p.id === number);
}
export function spriteUrl(pokemon,animate=true) {
  return new URL(`../assets/pokemon/${pokemon.id}.${animate && !pokemon.stillOnly ? 'gif' : 'png'}`,import.meta.url).href;
}
