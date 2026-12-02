import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {encodeTrainingCode, decodeTrainingCode, isTrainingCode} from '../src/training-code.js';

// Construct packets independently, including correctly checksummed but invalid inputs.
function packet(format, payload) {
  const data = Buffer.from(payload);
  let crc = 0xFFFFFFFF;
  for (const byte of Buffer.concat([Buffer.from(format), data])) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xEDB88320 : 0);
  }
  const sum = ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
  return `TD2.${format}.${data.toString('base64url')}.${sum}`;
}

test('Training codes have a stable raw fixture and a distinct prefix from course checkpoints', async () => {
  const short = 'TD2.J.eyJ2IjoyfQ.efe56acc';
  assert.equal(await encodeTrainingCode({v:2}), short);
  assert.deepEqual(await decodeTrainingCode(' '+short+'\n'), {v:2});
  assert.equal(isTrainingCode(short), true);
  assert.equal(isTrainingCode('0000-000H'), false);
  assert.equal(isTrainingCode('TD4.G.foo.00000000'), true);
  await assert.rejects(decodeTrainingCode('TD4.G.foo.00000000'), /version/i);
  await assert.rejects(decodeTrainingCode('0000-000H'), /enter/i);
  await assert.rejects(decodeTrainingCode(null), /enter/i);
  await assert.rejects(encodeTrainingCode(undefined), /encoded/i);
});

test('Compressed Unicode training snapshots round-trip across multiple encoding chunks', async () => {
  const samples = [];
  let seed = 3949536724;
  for (let i = 0; i < 22000; i++) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    samples.push([seed, 'Pokémon 水 🫧', ['Water','Grass']]);
  }
  const snapshot = {era:'6', records:samples};
  const encoded = await encodeTrainingCode(snapshot);
  assert.ok(encoded.startsWith('TD2.G.'));
  assert.ok(encoded.length > 32768);
  assert.ok(encoded.length < JSON.stringify(snapshot).length);
  assert.deepEqual(await decodeTrainingCode(encoded), snapshot);
});

test('Training code input rejects partial packets, symbol damage, noncanonical padding and malformed data', async () => {
  const code = 'TD2.J.eyJ2IjoyfQ.efe56acc';
  for (const damaged of [
    code.slice(0, -1), code+'.', code+'.trailing',
    code.replace('J.', 'G.'), code.replace('J.', 'B.'), code.replace('eyJ', 'dyJ'),
    code.replace('efe56acc', 'ffe56acc'), code.replace('fQ.', 'fR.'), code.replace('fQ.', 'fQ==.'),
    code.replace('fQ.', 'fQ\n.'), code.replace('fQ.', 'f+.'),
    'TD2.J.a.00000000', 'TD2.G..00000000'
  ]) await assert.rejects(decodeTrainingCode(damaged));
  await assert.rejects(decodeTrainingCode(packet('G',Buffer.from('not gzip'))), /damaged/i);
  await assert.rejects(decodeTrainingCode(packet('G',gzipSync('null').subarray(0,-2))), /damaged/i);
  await assert.rejects(decodeTrainingCode(packet('J',[0x22,0xff,0x22])), /invalid data/i);
  await assert.rejects(decodeTrainingCode(packet('J','{')), /invalid data/i);
  assert.deepEqual(await decodeTrainingCode(packet('G',gzipSync('{"ok":true}'))), {ok:true});
});

test('Bound training code input and decompressed UTF-8 output before parsing', async () => {
  const maxBytes = 8 * 1024 * 1024;
  await assert.rejects(encodeTrainingCode('x'.repeat(maxBytes)), /size limit/i);
  await assert.rejects(encodeTrainingCode('水'.repeat(Math.ceil(maxBytes / 3))), /size limit/i);
  await assert.rejects(decodeTrainingCode('TD2.J.'+'A'.repeat(Math.ceil(maxBytes * 4 / 3)+1)+'.00000000'), /size limit/i);
  const boundary = '"'+'a'.repeat(maxBytes-2)+'"';
  const decoded = await decodeTrainingCode(packet('G', gzipSync(boundary)));
  assert.equal(decoded.length, maxBytes-2);
  await assert.rejects(decodeTrainingCode(packet('G',gzipSync(boundary+' '))), /size limit/i);
});
