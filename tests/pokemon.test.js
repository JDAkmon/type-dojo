import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {POKEMON,availablePokemon,pokemonTypes,pokemonForTypes,representative,spriteUrl} from '../src/pokemon.js';
import {defenderPortraits} from '../src/defender-portraits.js';
import {typesFor,dualEffectiveness} from '../src/data.js';

test('Defending sprites match the complete typing used by the question',()=>{
  for(const era of ['1','2','6']) {
    const ts=typesFor(era);
    for(const a of ts)for(const d of ts){
      const types=a===d?[a]:[a,d],p=pokemonForTypes(types,era);
      if(p)assert.deepEqual(pokemonTypes(p,era).sort(),[...types].sort());
    }
  }
  // A Fire/Flying Charizard cannot represent a single Fire defender.
  assert.notEqual(pokemonForTypes(['Fire'],'6').name,'Charizard');
  assert.equal(pokemonForTypes(['Fire','Flying'],'6').name,'Charizard');
  assert.equal(dualEffectiveness('Rock',pokemonTypes(pokemonForTypes(['Fire','Flying'],'6'),'6'),'6'),4);
  // No pure Ghost or Flying Pokémon exists in the Generation I selection.
  assert.equal(pokemonForTypes(['Ghost'],'1'),undefined);
  assert.equal(pokemonForTypes(['Flying'],'1'),undefined);
});
test('Species art respects era availability and historical type changes',()=>{
  const clefairy=POKEMON.find(p=>p.name==='Clefairy'),magnemite=POKEMON.find(p=>p.name==='Magnemite');
  assert.deepEqual(pokemonTypes(clefairy,'1'),['Normal']);
  assert.deepEqual(pokemonTypes(clefairy,'6'),['Fairy']);
  assert.deepEqual(pokemonTypes(magnemite,'1'),['Electric']);
  assert.deepEqual(pokemonTypes(magnemite,'2'),['Electric','Steel']);
  for(const era of ['1','2','6'])for(const type of typesFor(era)) {
    const p=representative(type,era);
    assert.ok(pokemonTypes(p,era).includes(type));
    assert.ok(p.generation<=(era==='1'?1:era==='2'?5:9));
  }
});
test('Every species has both local animation and still art for reduced motion',()=>{
  for(const p of POKEMON)for(const ext of ['gif','png'])assert.ok(existsSync(new URL(`../assets/pokemon/${p.id}.${ext}`,import.meta.url)),`${p.name}.${ext}`);
});

test('A Grass/Water target resolves to one Lotad only in games that support it', () => {
  const examples = [
    ['1','red-blue',undefined], ['1','yellow',undefined],
    ['2','crystal',undefined], ['2','black-2-white-2','Lotad'],
    ['6','lets-go-pikachu-lets-go-eevee',undefined], ['6','omega-ruby-alpha-sapphire','Lotad'],
    ['6','scarlet-violet','Lotad']
  ];
  for (const [era, game, expected] of examples) {
    for (const types of [['Grass','Water'], ['Water','Grass']]) {
      assert.equal(pokemonForTypes(types, era, game)?.name, expected, game);
    }
  }
  assert.equal(pokemonForTypes(['Grass','Water'], '1'), undefined);
  assert.equal(pokemonForTypes(['Grass','Water'], '2')?.name, 'Lotad');
});

test('Restricted game rosters can choose another exact species or form', () => {
  // Tangela is the first pure Grass example in the bundled roster.
  assert.equal(pokemonForTypes(['Grass'], '6', 'lets-go-pikachu-lets-go-eevee')?.name, 'Tangela');
  assert.equal(pokemonForTypes(['Grass'], '6', 'scarlet-violet')?.name, 'Chikorita');
  assert.equal(pokemonForTypes(['Bug','Flying'], '6', 'scarlet-violet')?.name, 'Scyther');
  assert.equal(pokemonForTypes(['Ice'], '6', 'lets-go-pikachu-lets-go-eevee')?.name, 'Alolan Vulpix');
  assert.equal(pokemonForTypes(['Ice'], '6', 'scarlet-violet')?.name, 'Glaceon');
  assert.ok(availablePokemon('2','crystal').every(p => p.generation <= 2));
});

test('Every supported game supplies every exact single or dual typing in its PokéAPI form and learnset census', () => {
  const census = [
    ['1','red-blue',33], ['1','yellow',33], ['2','crystal',55], ['2','black-2-white-2',110],
    ['6','omega-ruby-alpha-sapphire',133], ['6','lets-go-pikachu-lets-go-eevee',52],
    ['6','scarlet-violet',151], ['6',undefined,162]
  ];
  for (const [era, game, expected] of census) {
    const types = typesFor(era);
    let count = 0;
    for (const [i, a] of types.entries()) {
      for (const ds of [[a], ...types.slice(i + 1).map(b => [a,b])]) {
        const p = pokemonForTypes(ds, era, game);
        if (!p) continue;
        assert.deepEqual(pokemonTypes(p, era).sort(), [...ds].sort(), p.name);
        assert.equal(pokemonForTypes([...ds].reverse(), era, game), p);
        count++;
      }
    }
    assert.equal(count, expected, game ?? 'era-wide');
  }
});

test('Regional and transformed forms are available only when the named game supports that exact typing', () => {
  for (const game of ['lets-go-pikachu-lets-go-eevee','scarlet-violet']) {
    const alola = pokemonForTypes(['Electric','Rock'], '6', game);
    assert.equal(alola.name, 'Alolan Geodude');
    assert.match(spriteUrl(alola), /\/10109\.png$/);
  }
  assert.equal(pokemonForTypes(['Rock','Electric'],'6','omega-ruby-alpha-sapphire'), undefined);
  assert.equal(pokemonForTypes(['Rock','Electric'],'2'), undefined);
  assert.equal(pokemonForTypes(['Rock','Electric'],'1','scarlet-violet'), undefined);
  assert.equal(pokemonForTypes(['Rock','Ground'],'1','red-blue').name, 'Geodude');
  assert.equal(pokemonForTypes(['Dragon','Fairy'],'6','omega-ruby-alpha-sapphire').name, 'Mega Altaria');
  assert.equal(pokemonForTypes(['Dragon','Fairy'],'6','scarlet-violet'), undefined);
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
