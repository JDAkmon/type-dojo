// TD2.<format>.<unpadded base64url>.<CRC-32 of format byte and payload>.
// G carries gzip-compressed JSON. J carries the same UTF-8 JSON directly.
const maxBytes = 8 * 1024 * 1024;
const maxCodeLength = 'TD2.G..00000000'.length + Math.ceil(maxBytes * 4 / 3);
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const crcTable = Uint32Array.from({length:256}, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ ((value & 1) ? 0xEDB88320 : 0);
  }
  return value;
});

function checksum(format, bytes) {
  let crc = 0xFFFFFFFF;
  crc = (crc >>> 8) ^ crcTable[(crc ^ format.charCodeAt(0)) & 255];
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
}

function tooLarge() {
  return new Error('This training code exceeds the size limit.');
}

function toBase64Url(bytes) {
  const chunks = [];
  // The chunk size is a multiple of three so only the final chunk can have padding.
  const chunkSize = 3 * 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + chunkSize))));
  }
  return chunks.join('').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const remainder = text.length % 4;
  const last = alphabet.indexOf(text.at(-1));
  // Unused bits in an unpadded final symbol must be zero for a canonical spelling.
  if (!text || remainder === 1 || /[^A-Za-z0-9_-]/.test(text) ||
      (remainder === 2 && (last & 15)) || (remainder === 3 && (last & 3))) {
    throw new Error('The training code contains invalid characters or is incomplete.');
  }
  if (Math.floor(text.length * 3 / 4) > maxBytes) throw tooLarge();
  const raw = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Open this compressed training code in a browser that supports gzip.');
  }
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const {done, value} = await reader.read().catch(() => {
        throw new Error('The compressed training code is damaged.');
      });
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel().catch(() => {});
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export function isTrainingCode(value) {
  return typeof value === 'string' && /^TD\d+\./i.test(value.trimStart());
}

export async function encodeTrainingCode(snapshot) {
  const json = JSON.stringify(snapshot);
  if (typeof json !== 'string') throw new Error('This training data cannot be encoded.');
  if (json.length > maxBytes) throw tooLarge();
  let bytes = new TextEncoder().encode(json);
  if (bytes.length > maxBytes) throw tooLarge();
  let format = 'J';
  if (typeof CompressionStream !== 'undefined') {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    if (compressed.length < bytes.length) {
      bytes = compressed;
      format = 'G';
    }
  }
  return `TD2.${format}.${toBase64Url(bytes)}.${checksum(format, bytes)}`;
}

export async function decodeTrainingCode(value) {
  if (typeof value !== 'string') throw new Error('Enter a Type Dojo training code.');
  if (value.length > maxCodeLength + 16) throw tooLarge();
  const code = value.trim();
  if (code.length > maxCodeLength) throw tooLarge();
  if (!isTrainingCode(code)) throw new Error('Enter a Type Dojo training code.');
  if (code.slice(0, 4).toUpperCase() !== 'TD2.') throw new Error('This training code version is unsupported.');
  const sections = code.split('.', 5);
  const [, format, payload, check] = sections;
  if (sections.length !== 4 || (format !== 'G' && format !== 'J') || !/^[0-9a-f]{8}$/.test(check)) {
    throw new Error('The training code is incomplete or has an invalid format.');
  }
  const bytes = fromBase64Url(payload);
  if (checksum(format, bytes) !== check) throw new Error('This training code is damaged. Check the copied characters.');
  const plain = format === 'G' ? await inflate(bytes) : bytes;
  try {
    return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(plain));
  } catch {
    throw new Error('The training code contains invalid data.');
  }
}
