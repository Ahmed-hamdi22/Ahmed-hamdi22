// Shared helpers for the card builders: colour maths, the 5x7 pixel font,
// the JetBrains Mono subset and the animation CSS every card carries.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FONT_FILE = path.join(HERE, '..', 'fonts', 'JetBrainsMono-Regular.ttf');

// The loop: every card builds, holds, clears and builds again on this period.
export const LOOP = 12;      // seconds
export const BUILD = 2.6;    // how long the ripple takes to cross a card

export const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

// JetBrains Mono is monospaced: every glyph advances 0.6em.
export const textW = (s, size) => String(s ?? '').length * size * 0.6;

export function fitSize(s, size, maxW) {
  const w = textW(s, size);
  return w <= maxW ? size : Math.floor((size * maxW) / w * 10) / 10;
}

export function wrap(s, size, maxW) {
  const words = String(s ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (textW(next, size) <= maxW || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

let fontBuffer = null;
const fontCache = new Map();

export async function fontFace(strings, format = 'woff2') {
  if (!fontBuffer) fontBuffer = await fs.readFile(FONT_FILE);
  const chars = [...new Set(strings.join(''))].sort().join('') || ' ';
  const key = format + '|' + chars;
  if (fontCache.has(key)) return fontCache.get(key);
  const sub = await subsetFont(fontBuffer, chars, { targetFormat: format });
  const fmt = format === 'woff2' ? 'woff2' : 'truetype';
  const mime = format === 'woff2' ? 'font/woff2' : 'font/ttf';
  const css = "@font-face{font-family:'JBM';font-style:normal;font-weight:400;"
    + `src:url(data:${mime};base64,${sub.toString('base64')}) format('${fmt}')}`;
  fontCache.set(key, css);
  return css;
}

// ---- colours -------------------------------------------------------------

export function hexToRgb(hex) {
  const h = hex.replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

export function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return '#' + [0, 1, 2].map((i) => toHex(A[i] + (B[i] - A[i]) * t)).join('');
}

// Stretch a short list of anchor colours into `n` even stops.
export function ramp(anchors, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * (anchors.length - 1);
    const i0 = Math.floor(t);
    const i1 = Math.min(anchors.length - 1, i0 + 1);
    out.push(mix(anchors[i0], anchors[i1], t - i0));
  }
  return out;
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// ---- the 5x7 pixel font used for the name in the header ------------------

const G = {
  A: '01110/10001/10001/11111/10001/10001/10001',
  B: '11110/10001/10001/11110/10001/10001/11110',
  C: '01110/10001/10000/10000/10000/10001/01110',
  D: '11110/10001/10001/10001/10001/10001/11110',
  E: '11111/10000/10000/11110/10000/10000/11111',
  F: '11111/10000/10000/11110/10000/10000/10000',
  G: '01110/10001/10000/10111/10001/10001/01111',
  H: '10001/10001/10001/11111/10001/10001/10001',
  I: '01110/00100/00100/00100/00100/00100/01110',
  J: '00111/00010/00010/00010/00010/10010/01100',
  K: '10001/10010/10100/11000/10100/10010/10001',
  L: '10000/10000/10000/10000/10000/10000/11111',
  M: '10001/11011/10101/10101/10001/10001/10001',
  N: '10001/11001/10101/10011/10001/10001/10001',
  O: '01110/10001/10001/10001/10001/10001/01110',
  P: '11110/10001/10001/11110/10000/10000/10000',
  Q: '01110/10001/10001/10001/10101/10010/01101',
  R: '11110/10001/10001/11110/10100/10010/10001',
  S: '01111/10000/10000/01110/00001/00001/11110',
  T: '11111/00100/00100/00100/00100/00100/00100',
  U: '10001/10001/10001/10001/10001/10001/01110',
  V: '10001/10001/10001/10001/10001/01010/00100',
  W: '10001/10001/10001/10101/10101/11011/10001',
  X: '10001/10001/01010/00100/01010/10001/10001',
  Y: '10001/10001/01010/00100/00100/00100/00100',
  Z: '11111/00001/00010/00100/01000/10000/11111',
  0: '01110/10011/10101/10101/10101/11001/01110',
  1: '00100/01100/00100/00100/00100/00100/01110',
  2: '01110/10001/00001/00010/00100/01000/11111',
  3: '11111/00010/00100/00010/00001/10001/01110',
  4: '00010/00110/01010/10010/11111/00010/00010',
  5: '11111/10000/11110/00001/00001/10001/01110',
  6: '00110/01000/10000/11110/10001/10001/01110',
  7: '11111/00001/00010/00100/01000/01000/01000',
  8: '01110/10001/10001/01110/10001/10001/01110',
  9: '01110/10001/10001/01111/00001/00010/01100',
  ' ': '00000/00000/00000/00000/00000/00000/00000',
  '.': '00000/00000/00000/00000/00000/01100/01100',
  '-': '00000/00000/00000/11111/00000/00000/00000',
  '&': '01100/10010/10100/01000/10101/10010/01101',
  '·': '00000/00000/01100/01100/00000/00000/00000',
};

export const GLYPH_W = 5;
export const GLYPH_H = 7;

export function glyphRows(ch) {
  const g = G[String(ch).toUpperCase()] || G[' '];
  return g.split('/');
}

// ---- deterministic randomness (the "unlit" contribution squares) ---------

export function seeded(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash7(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0').slice(0, 7);
}

// ---- card shell ----------------------------------------------------------

export function baseCss(c) {
  return `
  text{font-family:'JBM',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
  .card{fill:${c.card};stroke:${c.border};stroke-width:1.5}
  .fg{fill:${c.text}}
  .mut{fill:${c.sub}}
  .sq{transform-box:fill-box;transform-origin:center}
  .pop{animation:pop ${LOOP}s linear infinite;animation-fill-mode:backwards}
  .drop{animation:drop ${LOOP}s linear infinite;animation-fill-mode:backwards}
  .fade{animation:fade ${LOOP}s linear infinite;animation-fill-mode:backwards}
  .flip{animation:flip ${LOOP}s linear infinite;animation-fill-mode:backwards}
  .draw{animation:draw ${LOOP}s linear infinite;animation-fill-mode:backwards}
  .lbl{fill:${c.sub};font-size:14px;letter-spacing:1.6px}
  @keyframes pop{0%{opacity:0}2%{opacity:1}88%{opacity:1}93%,100%{opacity:0}}
  @keyframes drop{0%{opacity:0;transform:translateY(-16px)}4%{opacity:1;transform:translateY(0)}88%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(-16px)}}
  @keyframes fade{0%{opacity:0}5%{opacity:1}88%{opacity:1}94%,100%{opacity:0}}
  @keyframes flip{0%{opacity:0;transform:rotateX(85deg)}4%{opacity:1;transform:rotateX(0)}88%{opacity:1;transform:rotateX(0)}93%,100%{opacity:0;transform:rotateX(85deg)}}
  @keyframes draw{0%{stroke-dashoffset:var(--len)}7%{stroke-dashoffset:0}88%{stroke-dashoffset:0}94%,100%{stroke-dashoffset:var(--len)}}
  @media (prefers-reduced-motion: reduce){.pop,.drop,.fade,.flip,.draw{animation:none}.draw{stroke-dashoffset:0}}`;
}

export async function shell({ w, h, c, body, css = '', texts = [], fontFormat = 'woff2', fontFamily }) {
  const font = fontFamily
    ? `text{font-family:'${fontFamily}',monospace}`
    : await fontFace(texts, fontFormat);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
<style>${font}${baseCss(c)}${css}</style>
<rect class="card" x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="20"/>
${body}
</svg>
`;
}

// A small corner label, the same on every card.
export const label = (x, y, text) => `<text class="lbl" x="${x}" y="${y}">${esc(text)}</text>`;
