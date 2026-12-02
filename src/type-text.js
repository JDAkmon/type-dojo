import { COLORS, TYPES } from './data.js';

// Ground Zero is the course name. The other matches are formal type names.
const words = TYPES.map(type => type === 'Ground' ? 'Ground(?!\\s+Zero\\b)' : type);
const typeWords = new RegExp(`\\b(${words.join('|')})\\b`, 'g');
const emojiDirectory = new URL('../assets/type-emoji/', import.meta.url);
const entities = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};

export function typeSymbolUrl(type) {
  return new URL(`${type.toLowerCase()}.svg`, emojiDirectory).href;
}

export function typeText(text) {
  const escaped = String(text).replace(/[&<>"']/g, ch => entities[ch]);
  return escaped.replace(typeWords, type => {
    const src = typeSymbolUrl(type);
    return `<span class="type-word"><img class="type-text-emoji" src="${src}" width="16" height="16" alt="">${type}</span>`;
  });
}

export function typeSymbolBadge(type, large = false) {
  return `<span class="type-badge type-symbol-badge${large ? ' large' : ''}" style="--type:${COLORS[type]}">${typeText(type)}</span>`;
}
