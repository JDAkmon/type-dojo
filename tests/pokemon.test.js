import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {POKEMON,byId,pokemonTypes,pokemonForTypes,representative,spriteUrl,trainingDefenders} from '../src/pokemon.js';
import {defenderPortraits} from '../src/defender-portraits.js';
import {typesFor,dualEffectiveness} from '../src/data.js';

test('Every type and every real dual typing has one exact portrait in either defender order', () => {
  // Pinned PokéAPI census across all battle forms, including regional and Mega forms.
  const unused = new Set([
    'Bug+Dragon', 'Bug+Normal', 'Fairy+Fire', 'Fairy+Ground', 'Ghost+Rock',
    'Ice+Normal', 'Ice+Poison', 'Normal+Rock', 'Normal+Steel'
  ]);
  for (const [era, count] of [['1',114], ['2',146], ['6',162]]) {
    const types = typesFor(era);
    const roster = trainingDefenders(era);
    const found = [];
    for (const [index, a] of types.entries()) {
      for (const ds of [[a], ...types.slice(index + 1).map(b => [a,b])]) {
        const key = [...ds].sort();
        const pokemon = pokemonForTypes(ds, era);
        if (unused.has(key.join('+'))) {
          assert.equal(pokemon, undefined, key.join('/'));
          continue;
        }
        assert.ok(pokemon, key.join('/'));
        assert.deepEqual(pokemonTypes(pokemon, era).sort(), key, pokemon.name);
        assert.equal(pokemonForTypes([...ds].reverse(), era), pokemon);
        found.push(pokemon);
      }
    }
    assert.equal(roster.length, count);
    assert.deepEqual(new Set(roster), new Set(found));
    for (const t of types) assert.deepEqual(pokemonTypes(representative(t, era), era), [t]);
  }
});

test('Example opponents depend on the defending types across all move-source games', () => {
  const games = ['red-blue', 'yellow', 'crystal', 'black-2-white-2', 'omega-ruby-alpha-sapphire',
    'lets-go-pikachu-lets-go-eevee', 'scarlet-violet'];
  for (const era of ['1', '2', '6']) {
    for (const game of games) {
      assert.equal(pokemonForTypes(['Rock','Electric'], era, game).name, 'Alolan Geodude');
      assert.equal(pokemonForTypes(['Grass','Water'], era, game).name, 'Lotad');
    }
    const alolan = pokemonForTypes(['Rock','Electric'], era);
    assert.equal(alolan.nationalDex, 74);
    assert.match(spriteUrl(alolan), /\/10109\.png$/);
    assert.equal(pokemonForTypes(['Rock','Ground'], era).name, 'Geodude');
  }
  assert.equal(pokemonForTypes(['Dragon','Fairy'], '6').name, 'Mega Altaria');
  assert.equal(pokemonForTypes(['Ghost'], '1').name, 'Misdreavus');
  assert.equal(pokemonForTypes(['Flying'], '1').name, 'Tornadus');
});

test('Historical type changes and chart-era type availability remain accurate', () => {
  for (const [id, old, modern] of [[35, ['Normal'], ['Fairy']], [122, ['Psychic'], ['Psychic','Fairy']]]) {
    assert.deepEqual(pokemonTypes(byId(id), '1'), old);
    assert.deepEqual(pokemonTypes(byId(id), '2'), old);
    assert.deepEqual(pokemonTypes(byId(id), '6'), modern);
  }
  assert.deepEqual(pokemonTypes(byId(81), '1'), ['Electric']);
  assert.deepEqual(pokemonTypes(byId(81), '2'), ['Electric','Steel']);
  for (const ds of [['Dark'], ['Steel','Electric'], ['Dragon','Fairy']]) assert.equal(pokemonForTypes(ds, '1'), undefined);
  assert.equal(pokemonForTypes(['Normal','Fairy'], '2'), undefined);
  for (const bad of [null, [], ['Rock','Rock'], ['Steel','Grass','Water'], ['Dragon+Fire'], ['Unknown']]) {
    assert.equal(pokemonForTypes(bad, '6'), undefined);
  }
  const charizard = pokemonForTypes(['Fire','Flying'], '6');
  assert.equal(charizard.name, 'Charizard');
  assert.notEqual(pokemonForTypes(['Fire'], '6'), charizard);
  assert.equal(dualEffectiveness('Rock', pokemonTypes(charizard, '6'), '6'), 4);
});

test('Every animated species has both local animation and still art for reduced motion', () => {
  for (const p of POKEMON) for (const ext of ['gif','png']) {
    assert.ok(existsSync(new URL(`../assets/pokemon/${p.id}.${ext}`,import.meta.url)), p.name);
  }
});

test('Every supplemental defender loads one local PNG in either motion setting and has a form-specific source', () => {
  const manifest = JSON.parse(readFileSync(new URL('../assets/pokemon/sources.json', import.meta.url),'utf8'));
  for (const p of defenderPortraits) {
    assert.equal(spriteUrl(p, true), spriteUrl(p, false));
    const data = readFileSync(new URL(spriteUrl(p)));
    assert.equal(data.subarray(1,4).toString(), 'PNG', p.name);
    assert.ok(data.readUInt32BE(16) > 1 && data.readUInt32BE(20) > 1, p.name);
    const source = manifest.find(file => file.file === p.id + '.png');
    assert.ok(source.source.endsWith('/pokemon/' + p.id + '.png'), p.name);
    assert.equal(data.length, source.bytes, p.name);
  }
});
