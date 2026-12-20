// One function per card. Every function returns { name, w, h, svg }.
import {
  esc, textW, fitSize, wrap, shell, label, seeded, hash7,
  glyphRows, GLYPH_W, GLYPH_H, BUILD, LOOP,
} from './svg.mjs';

const PAD = 44;

// Default colours. profile/config.json -> "theme" overrides any of these keys.
export const THEMES = {
  light: {
    card: '#FFFFFF', border: '#D0D7DE', text: '#1F2328', sub: '#59636E',
    shades: ['#EFF2F5', '#B6D5F5', '#2F81F7', '#0969DA', '#0550AE'],
    tile: '#F6F8FA', pill: '#EAEEF2', accent: '#D97B3F',
    avatarShades: ['#FFFFFF', '#A5C9F5', '#0969DA', '#0550AE'],
    contrib: ['#EBEDF0', '#9BE9A8', '#40C463', '#30A14E', '#216E39'],
  },
  dark: {
    card: '#0D1117', border: '#30363D', text: '#E6EDF3', sub: '#8B949E',
    shades: ['#161B22', '#0C2D6B', '#1158C7', '#2F81F7', '#79C0FF'],
    tile: '#161B22', pill: '#21262D', accent: '#E8935C',
    avatarShades: ['#12395C', '#0E3A66', '#1F6FEB', '#79C0FF'],
    contrib: ['#161B22', '#0E4429', '#006D32', '#26A641', '#39D353'],
  },
};

// ---- colour ramp: every card takes the next step along one shared gradient ----
function hexToHsl(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const to = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + to(f(h + 1 / 3)) + to(f(h)) + to(f(h - 1 / 3));
}

// Rotate only the colours that actually carry hue; near-greys stay put.
export function rampTheme(c, deg) {
  if (!deg) return c;
  const turn = (hex) => {
    const [h, s, l] = hexToHsl(hex);
    return s < 0.06 ? hex : hslToHex(h + deg, s, l);
  };
  const map = (arr) => (arr || []).map(turn);
  return { ...c, shades: map(c.shades), avatarShades: map(c.avatarShades), contrib: map(c.contrib) };
}

export function turnHue(hex, deg) {
  const [h, s, l] = hexToHsl(hex);
  return s < 0.06 ? hex : hslToHex(h + deg, s, l);
}

function hexLerp(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const mix = (x, y) => Math.round(x + (y - x) * t);
  const r = mix((pa >> 16) & 255, (pb >> 16) & 255);
  const g = mix((pa >> 8) & 255, (pb >> 8) & 255);
  const bl = mix(pa & 255, pb & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

// Sample a multi-stop gradient at t in 0..1.
export function gradAt(stops, t) {
  if (!stops || !stops.length) return '#000000';
  if (stops.length === 1) return stops[0];
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return hexLerp(stops[i], stops[i + 1], x - i);
}

const HUE_STEP = 1.2; // one small step per card, so the page stays in the blue-cyan family

const delay = (d) => `style="animation-delay:${Math.max(0, d).toFixed(3)}s"`;

function badge(c, x, y, text) {
  const w = textW(text, 12) + 20;
  return `<g><rect x="${x - w}" y="${y - 15}" width="${w}" height="22" rx="11" fill="${c.shades[1]}" opacity="0.9"/>
<text x="${x - w / 2}" y="${y}" text-anchor="middle" font-size="12" fill="${c.text}">${esc(text)}</text></g>`;
}

function icon(path, x, y, size, fill) {
  const s = size / 24;
  return `<path d="${path}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(4)})" fill="${fill}"/>`;
}

// ---------------------------------------------------------------- 1. header
// Approved 2026-12-20: small name on the left over a calm pixel-sunset
// background (small soft-orange sun right, faint code, mountains/city
// silhouette, subtle orange grid horizon, twinkling stars). Colours are
// muted to sit on GitHub light/dark without hurting the eyes.

export async function header(ctx) {
  const { c, config } = ctx;
  const W = 1280, H = 370;
  const dark = hexToHsl(c.card)[2] < 0.5;
  const accent = c.accent || (dark ? '#E8935C' : '#D97B3F');
  const tags = (config.headerTags || []).slice(0, 2);
  const codeLines = ['const app = () => {', 'npm run build', 'git commit -m "ship"',
    'useState()', 'await deploy()', 'export default App', '// ship it', 'localhost:3000'];
  const texts = [config.name, config.role, config.location, ...tags.map((t) => t.value), ...codeLines];

  const P = dark ? {
    sky: ['#100E2A', '#1E1438', '#2C1A3E'], star: '#FFFFFF', code: '#9C8FD6', codeOp: 0.20,
    sun: ['#F2C094', '#E8935C', '#D97B4F'], mtn1: '#17122E', mtn2: '#120E24',
    grid: '#D97B4F', gridOp: 0.34, text: '#E6EDF3', pillBg: '#14102A', pillOp: 0.78,
    pillBorder: '#3A2F5E', name: ['#79C0FF', '#58A6FF', '#4A90C4'],
  } : {
    sky: ['#EAF3FC', '#F3EFE8', '#FDF0E2'], star: '#7FA8C9', code: '#7FA8C9', codeOp: 0.30,
    sun: ['#F6C79B', '#EFA26B', '#E08A4E'], mtn1: '#D9E4F0', mtn2: '#CBDCEC',
    grid: '#D97B3F', gridOp: 0.30, text: '#1F2328', pillBg: '#FFFFFF', pillOp: 0.85,
    pillBorder: '#D0D7DE', name: ['#2F6690', '#1F4E79', '#1A4066'],
  };

  const bX = 8, bY = 8, bW = W - 16, bH = H - 16;
  const hz = bY + 272;                       // horizon line
  const vpx = bX + Math.round(bW * 0.62);    // grid vanishing point

  const rnd = seeded(31);
  const stars = [];
  for (let i = 0; i < 130; i++) {
    const x = bX + rnd() * bW, y = bY + rnd() * (hz - bY - 16);
    const r = 0.6 + rnd() * 1.4, tw = rnd() > 0.7;
    stars.push(`<circle class="${tw ? 'star' : ''}" style="animation-duration:${(2.4 + rnd() * 3).toFixed(1)}s;animation-delay:${(rnd() * 5).toFixed(1)}s" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${P.star}" opacity="${(dark ? 0.22 + rnd() * 0.55 : 0.18 + rnd() * 0.35).toFixed(2)}"/>`);
  }

  // small soft-orange pixel sun, low on the right
  const sunCx = bX + Math.round(bW * 0.845), sunR = 74, su = 6, sunRows = [];
  for (let yy = -sunR; yy <= 0; yy += su) {
    const half = Math.sqrt(Math.max(0, sunR * sunR - yy * yy));
    if (half < 3) continue;
    const t = (yy + sunR) / (2 * sunR);
    const idx = Math.round((yy + sunR) / su);
    if (t > 0.5 && idx % 4 === 3) continue;   // scanline gaps near the horizon
    sunRows.push(`<rect x="${(sunCx - half).toFixed(1)}" y="${(hz + yy - su / 2).toFixed(1)}" width="${(half * 2).toFixed(1)}" height="${su - 1.5}" fill="${gradAt(P.sun, t)}"/>`);
  }

  const ridge = (pts) => 'M' + pts.map(([x, y]) => `${x.toFixed(0)} ${y.toFixed(0)}`).join(' L')
    + ` L${(bX + bW).toFixed(0)} ${hz} L${bX} ${hz} Z`;
  const mtn = `<path d="${ridge([[bX, hz], [bX + bW * 0.08, hz - 34], [bX + bW * 0.15, hz - 14], [bX + bW * 0.24, hz - 48], [bX + bW * 0.33, hz - 12], [bX + bW * 0.44, hz]])}" fill="${P.mtn1}"/>`
    + `<path d="${ridge([[bX + bW * 0.52, hz], [bX + bW * 0.60, hz - 28], [bX + bW * 0.68, hz - 10], [bX + bW * 0.74, hz - 22], [bX + bW * 0.88, hz - 8], [bX + bW * 0.96, hz - 24], [bX + bW, hz]])}" fill="${P.mtn2}"/>`;

  const floor = [];
  for (let i = -14; i <= 14; i++) floor.push(`<line x1="${vpx}" y1="${hz}" x2="${(vpx + i * bW * 0.09).toFixed(0)}" y2="${bY + bH}" stroke="${P.grid}" stroke-width="1" opacity="${P.gridOp}"/>`);
  for (let k = 1; k <= 10; k++) {
    const y = hz + Math.pow(k / 10, 2.2) * (bY + bH - hz);
    floor.push(`<line x1="${bX}" y1="${y.toFixed(1)}" x2="${bX + bW}" y2="${y.toFixed(1)}" stroke="${P.grid}" stroke-width="1" opacity="${Math.max(0.05, P.gridOp - k * 0.028).toFixed(3)}"/>`);
  }

  // faint source code in the sky, kept clear of the name block on the left
  const codePos = [[620, 56], [900, 84], [660, 112], [980, 140], [600, 168], [880, 196], [700, 224], [1010, 52]];
  const code = codeLines.map((t, i) =>
    `<text x="${codePos[i][0]}" y="${codePos[i][1]}" font-size="13" fill="${P.code}" opacity="${P.codeOp}">${esc(t)}</text>`).join('');

  const plate = `<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky[0]}"/><stop offset="0.6" stop-color="${P.sky[1]}"/><stop offset="1" stop-color="${P.sky[2]}"/></linearGradient>
<clipPath id="bannerclip"><rect x="${bX}" y="${bY}" width="${bW}" height="${bH}" rx="18"/></clipPath></defs>
<rect x="${bX}" y="${bY}" width="${bW}" height="${bH}" rx="18" fill="url(#sky)" stroke="${c.border}" stroke-width="1" stroke-opacity="0.5"/>
<g clip-path="url(#bannerclip)">${stars.join('')}${code}<g class="sunpulse">${sunRows.join('')}</g>${mtn}${floor.join('')}</g>`;

  // small pixel name, left
  const short = String(config.shortName || config.name).toUpperCase().slice(0, 14);
  const step = GLYPH_W + 1, cols = short.length * step - 1;
  const nameCell = 4, nGap = 1; // v2: smaller name on the left
  const nx = 54, ny = 64;
  const nameW = cols * nameCell + (cols - 1) * nGap;
  const nameH = GLYPH_H * nameCell + (GLYPH_H - 1) * nGap;
  const cells = [];
  for (let row = 0; row < GLYPH_H; row++) {
    for (let col = 0; col < cols; col++) {
      const slot = col % step, chIndex = Math.floor(col / step);
      const on = slot < GLYPH_W && chIndex < short.length && glyphRows(short[chIndex])[row][slot] === '1';
      if (!on) continue;
      const px = nx + col * (nameCell + nGap), py = ny + row * (nameCell + nGap);
      cells.push(`<rect class="sq pop" ${delay((col / cols) * BUILD * 0.7)} x="${px}" y="${py}" width="${nameCell}" height="${nameCell}" rx="1" fill="${gradAt(P.name, cols > 1 ? col / (cols - 1) : 0)}"/>`);
    }
  }

  const roleY = ny + nameH + 48;
  const pillY = roleY + 30, pillH = 38;
  let px2 = nx;
  const pills = tags.map((t, i) => {
    const w = textW(t.value, 14) + 52;
    const dot = i === 0 ? accent : '#3FB950';
    const pill = `<g class="fade" ${delay(BUILD * 0.55 + i * 0.1)}>
<rect x="${px2}" y="${pillY}" width="${w}" height="${pillH}" rx="19" fill="${P.pillBg}" fill-opacity="${P.pillOp}" stroke="${P.pillBorder}" stroke-width="1"/>
<circle cx="${px2 + 22}" cy="${pillY + pillH / 2}" r="4.5" fill="${dot}"/>
<text x="${px2 + 36}" y="${pillY + 24}" font-size="14" fill="${P.text}">${esc(t.value)}</text></g>`;
    px2 += w + 14;
    return pill;
  }).join('\n');

  const body = `${plate}
${cells.join('\n')}
<text class="fade" ${delay(BUILD * 0.5)} x="${nx}" y="${roleY}" font-size="${fitSize(config.role, 20, 640)}" fill="${P.text}">${esc(config.role)}</text>
${pills}`;

  const css = `
  .star{animation-name:star;animation-timing-function:ease-in-out;animation-iteration-count:infinite}
  @keyframes star{0%,100%{opacity:0.18}50%{opacity:0.85}}
  .sunpulse{animation:sunpulse 7s ease-in-out infinite}
  @keyframes sunpulse{0%,100%{opacity:0.92}50%{opacity:1}}
  @media (prefers-reduced-motion: reduce){.star,.sunpulse{animation:none}}`;

  return { name: 'header', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, css, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------------- 2. about

export async function about(ctx) {
  const { c, config } = ctx;
  const commits = config.about.slice(0, 4);
  const W = 1280, H = 112 + Math.max(0, commits.length - 1) * 58 + 36;
  const texts = ['git log --graph', ...commits.map((x) => x.message), '(HEAD -> main)', ...commits.map((x) => x.date)];
  const top = 112, step = 58, gutter = 62;
  const parts = [];

  const lineLen = (commits.length - 1) * step;
  parts.push(`<path class="draw" style="--len:${lineLen}" d="M ${gutter} ${top} L ${gutter} ${top + lineLen}" stroke="${c.shades[1]}" stroke-width="2" fill="none" stroke-dasharray="${lineLen}" stroke-dashoffset="0"/>`);

  commits.forEach((commit, i) => {
    const y = top + i * step;
    const d = 0.15 + (i / commits.length) * (BUILD * 0.7);
    const isHead = i === 0;
    const msg = commit.message;
    const dateStr = String(commit.date || '').slice(0, 10);
    const msgSize = 19;
    const maxMsg = 1236 - 210 - textW(dateStr, 15) - 40 - (isHead ? 190 : 0);
    const shown = textW(msg, msgSize) > maxMsg ? msg.slice(0, Math.max(4, Math.floor(maxMsg / (msgSize * 0.6)) - 1)) + '…' : msg;
    const afterMsg = 210 + textW(shown, msgSize) + 14;
    parts.push(`<g class="fade" ${delay(d)}>
<circle cx="${gutter}" cy="${y - 6}" r="5" fill="${c.shades[3]}"/>
<text class="mut" x="92" y="${y}" font-size="17">${esc(hash7(msg))}</text>
<text class="fg" x="210" y="${y}" font-size="${msgSize}">${esc(shown)}</text>
${isHead ? `<text x="${afterMsg}" y="${y}" font-size="15" fill="${c.shades[3]}">(HEAD -&gt; main)</text>` : ''}
<text class="mut" x="1236" y="${y}" font-size="15" text-anchor="end">${esc(dateStr)}</text>
</g>`);
  });

  const body = `${label(PAD, 50, 'git log --graph')}\n${parts.join('\n')}`;
  return { name: 'about', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------------- 3. now

export async function now(ctx) {
  const { c, config } = ctx;
  const W = 1280, H = 210;
  const items = (config.now || []).slice(0, 3);
  const gap = 16;
  const tileW = Math.floor((W - PAD * 2 - gap * (items.length - 1)) / items.length);
  const tileH = 112;
  const texts = [];
  const parts = [];

  items.forEach((item, i) => {
    const x = PAD + i * (tileW + gap);
    const y = 78;
    const d = 0.1 + (i / items.length) * (BUILD * 0.6);
    const lines = wrap(item.text, 17, tileW - 48).slice(0, 2);
    texts.push(item.label, ...lines);
    parts.push(`<g class="fade" ${delay(d)}>
<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="14" fill="${c.tile}" stroke="${c.border}" stroke-width="1"/>
<text x="${x + 24}" y="${y + 32}" font-size="12" letter-spacing="1.6" fill="${c.shades[3]}">${esc(String(item.label).toUpperCase())}</text>
${lines.map((l, li) => `<text class="fg" x="${x + 24}" y="${y + 64 + li * 25}" font-size="17">${esc(l)}</text>`).join('\n')}
</g>`);
  });

  const body = `${label(PAD, 50, 'now')}\n${parts.join('\n')}`;
  return { name: 'now', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------- 3. character

export async function character(ctx) {
  const { c, config, avatar } = ctx;
  const rows = (config.character || []).filter((r) => !/projects shipped/i.test(r.value || '')).slice(0, 6);
  const W = 1280, H = 284;

  // a small copy of the same 40x40 pixel portrait
  const n = 40, cell = 4, gap = 0.6;
  const gridW = n * cell + (n - 1) * gap;
  const ax = PAD, ay = 84;
  const texts = [];
  const cells = [];
  const showAvatar = config.characterAvatar !== false;
  if (showAvatar) for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const shade = avatar.cells[y * n + x];
      const tint = shade === 0 ? avatar.palette[0] : turnHue(avatar.palette[shade], (x / n) * 22);
      cells.push(`<rect class="sq pop" ${delay(((x + y) / (2 * n)) * BUILD * 0.6)} x="${(ax + x * (cell + gap)).toFixed(2)}" y="${(ay + y * (cell + gap)).toFixed(2)}" width="${cell}" height="${cell}" rx="1" fill="${tint}"/>`);
    }
  }

  const cols = 2;
  const perCol = Math.ceil(rows.length / cols);
  const startX = showAvatar ? ax + gridW + 56 : PAD;
  const span = showAvatar ? 470 : (W - PAD * 2) / 2;
  const colX = Array.from({ length: cols }, (_, i) => startX + i * span);
  const parts = [];
  rows.forEach((row, i) => {
    const col = Math.floor(i / perCol), line = i % perCol;
    const x = colX[col], y = 104 + line * 56;
    texts.push(row.label, row.value);
    parts.push(`<g class="fade" ${delay(0.15 + i * 0.07)}>
<text x="${x}" y="${y - 24}" font-size="12" letter-spacing="1.6" fill="${c.shades[3]}">${esc(String(row.label).toUpperCase())}</text>
<text class="fg" x="${x}" y="${y}" font-size="18">${esc(row.value)}</text>
</g>`);
  });

  const body = `${label(PAD, 50, '// character')}\n${cells.join('\n')}\n${parts.join('\n')}`;
  return { name: 'character', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// --------------------------------------------------------------- 4. current
// Project Tracker is the current project (Ahmed's decision, via Instinct
// 2026-12-20): prominent third section, exact copy from the shared log.
// No live link and no screenshots — it is a university system behind a
// login. Sooq Kasem leads the // projects row below instead.

export async function current(ctx) {
  const { c, config } = ctx;
  const cur = config.current || {};
  const accent = c.accent || '#E8935C';
  const W = 1280;
  const flow = cur.flow || [];
  const tech = (cur.tags || []).slice(0, 4);
  const para = wrap(cur.paragraph || '', 17, 1080);
  const paraY = 200, paraStep = 27;
  const flowY = paraY + para.length * paraStep + 34;
  const techY = flowY + 56;
  const H = techY + 44;
  const texts = ['current project', cur.title, cur.meta, ...para, ...flow, ...tech];
  const parts = [];

  // soft orange accent line across the top, like the approved mockup
  parts.push(`<rect x="44" y="2" width="${W - 88}" height="2.5" rx="1.25" fill="${accent}" opacity="0.75"/>`);
  parts.push(label(PAD, 54, '// current project'));
  parts.push(`<text class="fg fade" ${delay(0.12)} x="${PAD}" y="122" font-size="54">${esc(cur.title || '')}</text>`);
  if (cur.meta) parts.push(`<text class="mut fade" ${delay(0.18)} x="${PAD}" y="162" font-size="16">${esc(cur.meta)}</text>`);
  para.forEach((l, i) => {
    parts.push(`<text class="mut fade" ${delay(0.22 + i * 0.05)} x="${PAD}" y="${paraY + i * paraStep}" font-size="17">${esc(l)}</text>`);
  });

  // the flow: chips joined by arrows
  let x = PAD;
  const cy = flowY;
  flow.forEach((step, i) => {
    const w = textW(step, 14) + 36;
    parts.push(`<g class="fade" ${delay(0.3 + i * 0.08)}>
<rect x="${x}" y="${cy - 22}" width="${w}" height="38" rx="19" fill="${c.tile}" stroke="${c.border}" stroke-width="1"/>
<text class="fg" x="${x + w / 2}" y="${cy + 1}" text-anchor="middle" font-size="14">${esc(step)}</text>
</g>`);
    x += w;
    if (i < flow.length - 1) {
      parts.push(`<text x="${x + 15}" y="${cy + 1}" text-anchor="middle" font-size="15" fill="${accent}">→</text>`);
      x += 36;
    }
  });

  // tech pills (no live link on this card)
  let tx = PAD;
  const ty = techY;
  tech.forEach((tag, i) => {
    const w = textW(tag, 13) + 40;
    parts.push(`<g class="fade" ${delay(0.55 + i * 0.06)}>
<rect x="${tx}" y="${ty - 20}" width="${w}" height="32" rx="9" fill="${c.pill}" stroke="${c.border}" stroke-width="1"/>
<circle cx="${tx + 17}" cy="${ty - 4}" r="4" fill="${i === 0 ? c.shades[3] : accent}"/>
<text x="${tx + 29}" y="${ty}" font-size="13" fill="${c.text}">${esc(tag)}</text></g>`);
    tx += w + 10;
  });

  const body = parts.join('\n');
  return { name: 'current', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ---------------------------------------------------------------- 4. build

export async function build(ctx) {
  const { c, config } = ctx;
  const items = (config.build || []).slice(0, 6);
  const perRow = 3, gap = 16;
  const W = 1280;
  const tileW = Math.floor((W - PAD * 2 - gap * (perRow - 1)) / perRow);
  const tileH = 118;
  const rows = Math.ceil(items.length / perRow);
  const H = 78 + rows * tileH + (rows - 1) * gap + 24;
  const texts = [];
  const parts = [];

  items.forEach((item, i) => {
    const row = Math.floor(i / perRow), col = i % perRow;
    const x = PAD + col * (tileW + gap);
    const y = 78 + row * (tileH + gap);
    const d = 0.1 + (i / items.length) * (BUILD * 0.6);
    const lines = wrap(item.text, 14, tileW - 48).slice(0, 2);
    texts.push(item.title, ...lines);
    parts.push(`<g class="fade" ${delay(d)}>
<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="14" fill="${c.tile}" stroke="${c.border}" stroke-width="1"/>
<circle cx="${x + 30}" cy="${y + 36}" r="5" fill="${c.shades[3]}"/>
<text class="fg" x="${x + 48}" y="${y + 42}" font-size="19">${esc(item.title)}</text>
${lines.map((l, li) => `<text class="mut" x="${x + 24}" y="${y + 74 + li * 21}" font-size="14">${esc(l)}</text>`).join('\n')}
</g>`);
  });

  const body = `${label(PAD, 50, '// what i build')}\n${parts.join('\n')}`;
  return { name: 'build', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------------- 5. stack

export async function stack(ctx) {
  const { c, config, icons } = ctx;
  const W = 1280, H = 360;
  const items = config.stack.slice(0, 16);
  const perRow = 8, gap = 16;
  const tileW = Math.floor((W - PAD * 2 - gap * (perRow - 1)) / perRow);
  const tileH = 116;
  const texts = items.map((s) => s.label);
  const parts = [];

  items.forEach((item, i) => {
    const row = Math.floor(i / perRow), col = i % perRow;
    const x = PAD + col * (tileW + gap);
    const y = 78 + row * (tileH + 18);
    const d = (i / items.length) * BUILD;
    const logo = icons[item.icon];
    const darkCard = hexToHsl(c.card)[2] < 0.5;
    // Next.js / Express / shadcn/ui brand marks are pure black: invisible on
    // GitHub dark, so they take the card text colour there.
    const lightOnDark = ['nextdotjs', 'express', 'shadcnui'].includes(item.icon);
    const fill = darkCard && lightOnDark ? c.text : (logo && logo.hex ? '#' + logo.hex : c.text);
    const inner = logo
      ? icon(logo.path, x + tileW / 2 - 21, y + 22, 42, fill)
      : `<g><rect x="${x + tileW / 2 - 21}" y="${y + 22}" width="42" height="42" rx="9" fill="none" stroke="${c.sub}" stroke-width="1.5"/>
<text x="${x + tileW / 2}" y="${y + 51}" text-anchor="middle" font-size="17" fill="${c.text}">${esc(item.label.slice(0, 2))}</text></g>`;
    parts.push(`<g class="flip" ${delay(d)}>
<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="14" fill="${c.tile}" stroke="${c.border}" stroke-width="1"/>
${inner}
<text class="fg" x="${x + tileW / 2}" y="${y + tileH - 22}" text-anchor="middle" font-size="${fitSize(item.label, 13, tileW - 16)}">${esc(item.label)}</text>
</g>`);
  });

  const body = `${label(PAD, 50, '// stack')}\n${parts.join('\n')}`;
  return { name: 'stack', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------------- 4. stats

export async function stats(ctx) {
  const { c, data, sample, config } = ctx;
  const names = { commits: 'commits', prs: 'PRs', issues: 'issues', stars: 'stars', repos: 'repos' };
  const wanted = (config.statsCard && config.statsCard.metrics) || ['repos'];
  // a zero is not a stat: whatever the numbers say, it never gets shown
  const rows = wanted
    .map((key) => ({ key, value: Number(data.stats[key]) || 0, text: names[key] || key }))
    .filter((row) => row.value > 0);

  const scope = data.scope || {};
  const note = scope.commitsScope === 'all time'
    ? (scope.includesPrivate ? 'all time · incl. private repos' : 'all time · public repos')
    : 'last 12 months · public repos';

  // When only a single metric is shown (e.g. repos), render a clean full-width banner card.
  if (rows.length <= 1) {
    const W = 1280, H = 136;
    const item = rows[0] || { key: 'repos', value: 0, text: 'repos' };
    const texts = ['stats', String(item.value), item.text, note];
    const blocks = 8;
    const blockW = 28, blockH = 20, blockGap = 6;
    const rightX = W - PAD - blocks * (blockW + blockGap) + blockGap;
    const parts = [];
    for (let b = 0; b < blocks; b++) {
      const d = (b / (blocks + 2)) * BUILD + 0.1;
      parts.push(`<rect class="sq pop" ${delay(d)} x="${rightX + b * (blockW + blockGap)}" y="58" width="${blockW}" height="${blockH}" rx="4" fill="${b === blocks - 1 ? c.shades[4] : c.shades[3]}"/>`);
    }
    const body = `${label(PAD, 42, 'stats')}
<text class="fg fade" ${delay(0.2)} x="${PAD}" y="94" font-size="44">${item.value}</text>
<text class="mut fade" ${delay(0.28)} x="${PAD + textW(String(item.value), 44) + 18}" y="90" font-size="20">${esc(item.text)}</text>
${parts.join('\n')}
<text class="mut" x="${PAD}" y="120" font-size="12">${esc(note)}</text>
${sample ? badge(c, W - PAD, 42, 'Sample data') : ''}`;
    return { name: 'stats', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
  }

  const W = 630, H = 320;
  const texts = rows.map((r) => r.text).concat(rows.map((r) => String(r.value)));
  const max = Math.max(1, ...rows.map((r) => r.value));
  const blockH = 15, blockGap = 4;
  const baseY = 262, maxBlocks = 8;
  const pitch = (W - PAD * 2) / Math.max(1, rows.length);
  const towerW = Math.min(74, Math.round(pitch * 0.46));
  const parts = [];

  rows.forEach((row, i) => {
    const cx = PAD + pitch * i + pitch / 2;
    const blocks = Math.max(1, Math.round((Math.log10(row.value + 1) / Math.log10(max + 1)) * maxBlocks));
    for (let b = 0; b < blocks; b++) {
      const y = baseY - (b + 1) * (blockH + blockGap);
      const d = ((blocks - b) / (maxBlocks + 2)) * BUILD + i * 0.04;
      parts.push(`<rect class="drop" ${delay(d)} x="${(cx - towerW / 2).toFixed(1)}" y="${y}" width="${towerW}" height="${blockH}" rx="3" fill="${b === blocks - 1 ? c.shades[4] : c.shades[3]}"/>`);
    }
    parts.push(`<text class="fg fade" ${delay(0.3 + i * 0.05)} x="${cx}" y="${baseY - blocks * (blockH + blockGap) - 14}" text-anchor="middle" font-size="26">${row.value}</text>
<text class="mut" x="${cx}" y="${baseY + 26}" text-anchor="middle" font-size="${fitSize(row.text, 14, pitch - 6)}">${esc(row.text)}</text>`);
  });

  const body = `${label(PAD, 46, 'stats')}\n${parts.join('\n')}\n<text class="mut" x="${PAD}" y="310" font-size="11">${esc(note)}</text>\n${sample ? badge(c, 586, 44, 'Sample data') : ''}`;
  return { name: 'stats', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ------------------------------------------------------------- 5. languages

export async function languages(ctx) {
  const { c, data, sample, config } = ctx;
  const W = 1280;
  // Filter any excluded languages and renormalize.
  const exclude = new Set(((config && config.languagesExclude) || []).map((n) => String(n).toLowerCase()));
  const all = data.languages.items.filter((i) => !exclude.has(i.name.toLowerCase()));
  const totalAll = all.reduce((a, b) => a + b.size, 0) || 1;

  // Top 6 named languages, then highlighted extra languages (C++, Go) if
  // present, with Other ALWAYS placed last underneath them.
  const mainHead = all.slice(0, 6);
  const rest = all.slice(6);
  const featuredExtraNames = ['c++', 'go'];
  const featuredColors = { 'c++': '#F04F7D', go: '#00ADD8' };
  const featuredExtras = [];
  for (const fname of featuredExtraNames) {
    const found = rest.find((r) => r.name.toLowerCase() === fname);
    if (found) featuredExtras.push(found);
  }
  const featuredSet = new Set(featuredExtras.map((f) => f.name.toLowerCase()));
  const otherSize = rest
    .filter((r) => !featuredSet.has(r.name.toLowerCase()))
    .reduce((a, b) => a + b.size, 0);

  const mainPalette = [c.shades[4], c.shades[3], c.shades[2], c.shades[1], c.accent || '#E8935C', '#8B7BD8'];
  const waffleEntries = otherSize > 0
    ? [...mainHead, { name: 'Other', size: otherSize }]
    : [...mainHead];

  // Legend order: top 6 -> C++ -> Go -> Other (below C++ and Go)
  const legendEntries = [
    ...mainHead.map((e, i) => ({ ...e, color: mainPalette[i] || c.sub, isWaffle: true })),
    ...featuredExtras.map((e) => ({
      ...e,
      color: featuredColors[e.name.toLowerCase()] || c.sub,
      isWaffle: false,
      labelOverride: (e.size / totalAll) * 100 < 0.5 ? '<1%' : `${Math.round((e.size / totalAll) * 100)}%`,
    })),
    ...(otherSize > 0 ? [{ name: 'Other', size: otherSize, color: c.sub, isWaffle: true }] : []),
  ];

  // One square = 1% across the 20×5 grid (always adds up to 100).
  const waffleTotal = waffleEntries.reduce((a, b) => a + b.size, 0) || 1;
  const squares = waffleEntries.map((e) => Math.max(1, Math.round((e.size / waffleTotal) * 100)));
  squares[0] += 100 - squares.reduce((a, b) => a + b, 0);
  const squareByName = Object.fromEntries(waffleEntries.map((e, i) => [e.name.toLowerCase(), squares[i]]));

  const legendStartY = 98;
  const rowStep = 24;
  const H = Math.max(326, legendStartY + legendEntries.length * rowStep + 26);

  const texts = legendEntries.map((i) => i.name)
    .concat(legendEntries.map((e) => e.labelOverride || `${squareByName[e.name.toLowerCase()] || 0}%`), ['languages', '1 square = 1%']);

  const cell = 32, gap = 6;
  const gx = PAD, gy = 86;
  const parts = [];

  const order = [];
  waffleEntries.forEach((e, i) => {
    const col = e.name === 'Other' ? c.sub : (mainPalette[i] || c.sub);
    for (let n = 0; n < squares[i] && order.length < 100; n++) order.push(col);
  });
  while (order.length < 100) order.push(c.shades[0]);

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 20; col++) {
      const idx = row * 20 + col;
      const x = gx + col * (cell + gap);
      const y = gy + row * (cell + gap);
      parts.push(`<rect class="sq pop" ${delay((idx / 100) * BUILD)} x="${x}" y="${y}" width="${cell}" height="${cell}" rx="5" fill="${order[idx]}"/>`);
    }
  }

  const lx = 860;
  legendEntries.forEach((p, i) => {
    const y = legendStartY + i * rowStep;
    const pctText = p.labelOverride || `${squareByName[p.name.toLowerCase()] || 0}%`;
    parts.push(`<rect x="${lx}" y="${y - 12}" width="13" height="13" rx="3" fill="${p.color}"/>
<text class="fg" x="${lx + 24}" y="${y}" font-size="15">${esc(p.name)}</text>
<text class="mut" x="${W - PAD}" y="${y}" font-size="15" text-anchor="end">${esc(pctText)}</text>`);
  });

  const basis = data.languages.basis || 'by code size';
  const body = `${label(PAD, 48, 'languages')}\n${parts.join('\n')}
<text class="mut" x="${PAD}" y="${H - 22}" font-size="12">1 square = 1% · ${esc(basis)}</text>
${sample ? badge(c, W - PAD, 46, 'Sample data') : ''}`;
  return { name: 'languages', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------------- 6. streak

export async function streak(ctx) {
  const { c, data, sample, config } = ctx;
  const W = 1280, H = 320;
  const days = data.contributions.days;
  const cell = 14, gap = 3;
  const texts = ['contributions', String(data.contributions.total), 'in the last year',
    'longest streak', 'current streak', String(data.contributions.longestStreak.len),
    String(data.contributions.currentStreak.len),
    data.contributions.longestStreak.start || '', data.contributions.longestStreak.end || '',
    'days', 'updated ' + String(data.fetchedAt || '').slice(0, 10), config.username];
  const gx = PAD, gy = 92;
  const parts = [];

  const first = days.length ? new Date(days[0].d + 'T00:00:00Z').getUTCDay() : 0;
  const longest = data.contributions.longestStreak;
  const longestList = [];
  if (longest.start) {
    const start = new Date(longest.start + 'T00:00:00Z').getTime();
    for (let i = 0; i < longest.len; i++) longestList.push(new Date(start + i * 86400000).toISOString().slice(0, 10));
  }
  const longestSet = new Set(longestList);

  const monthMarks = [];
  let lastMonth = '';
  days.forEach((day, i) => {
    const pos = i + first;
    const col = Math.floor(pos / 7), row = pos % 7;
    const month = day.d.slice(0, 7);
    if (month !== lastMonth && col < 52) {
      lastMonth = month;
      monthMarks.push(`<text class="mut" x="${gx + col * (cell + gap)}" y="226" font-size="11">${new Date(day.d + 'T00:00:00Z').toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`);
    }
    const x = gx + col * (cell + gap);
    const y = gy + row * (cell + gap);
    const cr = c.contrib || c.shades;
    const orange = ['#F2C094', '#E8935C', '#D97B3F'];
    // deterministic sunset mix: roughly a quarter of active squares are soft orange
    const pick = seeded(parseInt(hash7(day.d), 16))();
    const level = Math.min(3, 1 + Math.floor(day.c / 5));
    const shade = day.c === 0 ? cr[0] : (pick < 0.26 ? orange[Math.min(2, level - 1)] : cr[level]);
    if (longestSet.has(day.d)) {
      parts.push(`<rect class="sq pop" ${delay(0.4 + longestList.indexOf(day.d) * 0.05)} x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${c.accent || '#E8935C'}" stroke="${c.text}" stroke-width="1" stroke-opacity="0.55"/>`);
    } else {
      parts.push(`<rect class="sq fade" ${delay((i / days.length) * 0.5)} x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${shade}"/>`);
    }
  });

  const px = 980;
  parts.push(monthMarks.join('\n'));
  const showCurrent = !(config.streakCard && config.streakCard.showCurrentStreak === false)
    && data.contributions.currentStreak.len > 0;
  parts.push(`<text class="fg" x="${px}" y="120" font-size="46">${data.contributions.total}</text>
<text class="mut" x="${px}" y="144" font-size="14">contributions in the last year</text>
<text class="fg" x="${px}" y="190" font-size="15">longest streak</text>
<text x="${px}" y="218" font-size="26" fill="${c.accent || '#E8935C'}">${longest.len} days</text>
<text class="mut" x="${px}" y="238" font-size="12">${esc(longest.start || '')} to ${esc(longest.end || '')}</text>
${showCurrent ? `<text class="fg" x="${px}" y="272" font-size="15">current streak</text>
<text x="${px}" y="300" font-size="26" fill="${(c.contrib||c.shades)[3]}">${data.contributions.currentStreak.len} days</text>` : ''}`);

  const body = `${label(PAD, 50, '// contributions')}\n${parts.join('\n')}
<text class="mut" x="${PAD}" y="304" font-size="12">github.com/${esc(config.username)} · updated ${esc(String(data.fetchedAt || '').slice(0, 10))}</text>
${sample ? badge(c, 586, 44, 'Sample data') : ''}`;
  return { name: 'streak', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// -------------------------------------------------------- 7. projects heading

export async function projectsHeading(ctx) {
  const { c, config } = ctx;
  const W = 1280, H = 110;
  const more = Math.max(0, config.projects.length - 1); // featured project sits in its own section above
  const texts = ['projects', `${more} more projects`];
  const body = `${label(PAD, 34, '// projects')}
<text class="fg fade" x="${PAD}" y="80" font-size="20">${esc(more + ' more projects')}</text>`;
  return { name: 'projects-heading', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ------------------------------------------------------------ 8. project card

export async function project(ctx, index) {
  const { c, config, langColors } = ctx;
  const W = 630, H = 220;
  const p = config.projects[index];
  const texts = [p.name, p.description, p.language, ...p.tags];
  const parts = [];
  const desc = wrap(p.description, 15, W - PAD * 2 - 40).slice(0, 2);

  parts.push(`<text class="fg fade" ${delay(0.05)} x="${PAD}" y="58" font-size="${fitSize(p.name, 22, W - PAD * 2 - 70)}">${esc(p.name)}</text>`);
  desc.forEach((line, i) => {
    parts.push(`<text class="mut fade" ${delay(0.12 + i * 0.05)} x="${PAD}" y="${92 + i * 22}" font-size="15">${esc(line)}</text>`);
  });
  parts.push(`<circle class="fade" ${delay(0.25)} cx="${PAD + 5}" cy="155" r="5" fill="${(langColors && langColors[p.language]) || c.shades[4]}"/>
<text class="fg fade" ${delay(0.25)} x="${PAD + 18}" y="160" font-size="14">${esc(p.language)}</text>`);

  let tx = PAD;
  p.tags.slice(0, 3).forEach((tag, i) => {
    const w = textW(tag, 12) + 22;
    parts.push(`<g class="fade" ${delay(0.3 + i * 0.05)}><rect x="${tx}" y="178" width="${w}" height="24" rx="8" fill="${c.pill}" stroke="${c.border}" stroke-width="1"/>
<text x="${tx + w / 2}" y="194" text-anchor="middle" font-size="12" fill="${c.text}">${esc(tag)}</text></g>`);
    tx += w + 8;
  });

  parts.push(`<text class="mut fade" ${delay(0.35)} x="${W - PAD}" y="58" font-size="20" text-anchor="end">&#8599;</text>`);

  return { name: `project-${index + 1}`, w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body: parts.join('\n'), texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// -------------------------------------------------------------- 9. link card

export async function link(ctx, index) {
  const { c, config, icons } = ctx;
  const W = 300, H = 96;
  const l = config.links[index];
  const texts = [l.label];
  const logo = icons[l.icon];
  const inner = logo
    ? icon(logo.path, 26, 34, 26, c.text)
    : `<g><rect x="26" y="34" width="26" height="26" rx="6" fill="none" stroke="${c.sub}" stroke-width="1.4"/>
<text x="39" y="52" text-anchor="middle" font-size="12" fill="${c.text}">${esc(l.short || l.label.slice(0, 2))}</text></g>`;
  const body = `<g class="flip" ${delay(index * 0.08)}>${inner}
<text class="fg" x="66" y="52" font-size="${fitSize(l.label, 15, W - 96)}">${esc(l.label)}</text></g>`;
  return { name: `link-${index + 1}`, w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ------------------------------------------------------------------- 10. cta
// The short structure ends with an action, not a decoration: one line and a
// clear Email button. The whole card is wrapped in the mailto link in README.

export async function cta(ctx) {
  const { c, config, icons } = ctx;
  const W = 1280, H = 112;
  const dark = hexToHsl(c.card)[2] < 0.5;
  const conf = config.cta || {};
  const line = conf.text || "Open to frontend & full-stack roles — let's build something";
  const button = conf.button || 'Email';
  const texts = [line, button];
  const btnW = 176, btnH = 54, btnX = W - PAD - btnW, btnY = (H - btnH) / 2;
  const logo = icons && icons.gmail;
  const glyph = logo
    ? icon(logo.path, btnX + 26, btnY + 15, 24, '#FFFFFF')
    : `<text x="${btnX + 38}" y="${btnY + 36}" text-anchor="middle" font-size="20" fill="#FFFFFF">M</text>`;
  const body = `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="18" fill="${c.tile}" stroke="${c.shades[3]}" stroke-width="1" stroke-opacity="0.55"/>
<circle class="fade" ${delay(0.1)} cx="${PAD + 8}" cy="${H / 2}" r="6" fill="#3FB950"/>
<text class="fg fade" ${delay(0.15)} x="${PAD + 32}" y="${H / 2 + 8}" font-size="${fitSize(line, 23, btnX - PAD - 70)}">${esc(line)}</text>
<g class="fade" ${delay(0.3)}>
<rect x="${btnX}" y="${btnY}" width="${btnW}" height="${btnH}" rx="12" fill="${dark ? '#1F6FEB' : '#0969DA'}"/>
${glyph}
<text x="${btnX + 66}" y="${btnY + 36}" font-size="19" fill="#FFFFFF">${esc(button)}</text>
</g>`;
  return { name: 'cta', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------------- 11. footer
// Ahmed confirmed he likes the blue-to-orange pixel square bar, so it sits
// below the push line, name, and contact note as a quiet sunset strip.

export async function footer(ctx) {
  const { c, config } = ctx;
  const W = 1280, H = 150;
  const dark = hexToHsl(c.card)[2] < 0.5;
  const push = '$ git push origin main';
  const texts = [push, config.name, config.footerNote || 'Everything up-to-date'];
  const cursorX = PAD + textW(push, 19) + 14;

  const squares = 50, gap = 4, barX = PAD, barY = 108, barH = 16;
  const barW = W - PAD * 2;
  const squareW = (barW - gap * (squares - 1)) / squares;
  const stops = dark
    ? ['#1F6FEB', '#2F81F7', '#6E6BD8', '#C97A7A', c.accent || '#E8935C']
    : ['#0969DA', '#2F81F7', '#7C6BD9', '#D98A68', c.accent || '#D97B3F'];
  const bar = Array.from({ length: squares }, (_, i) => {
    const x = barX + i * (squareW + gap);
    return `<rect class="pixel" style="animation-delay:${(i * 0.06).toFixed(2)}s" x="${x.toFixed(1)}" y="${barY}" width="${squareW.toFixed(1)}" height="${barH}" rx="2" fill="${gradAt(stops, i / (squares - 1))}"/>`;
  }).join('');

  const body = `<text class="fg" x="${PAD}" y="48" font-size="19">${esc(push)}</text>
<rect class="cursor" x="${cursorX.toFixed(1)}" y="30" width="11" height="22" fill="${c.accent || '#E8935C'}"/>
<text class="mut" x="1236" y="48" font-size="14" text-anchor="end">${esc(config.name)}</text>
<text class="mut fade" ${delay(0.25)} x="${PAD}" y="82" font-size="14">${esc(config.footerNote || 'Everything up-to-date')}</text>
<g aria-hidden="true">${bar}</g>`;
  const css = `
  .cursor{animation:blink 1.1s steps(1) infinite}
  .pixel{animation:pixelShimmer 6s ease-in-out infinite}
  @keyframes blink{0%,55%{opacity:1}56%,100%{opacity:0}}
  @keyframes pixelShimmer{0%,100%{opacity:.88}50%{opacity:1}}
  @media (prefers-reduced-motion: reduce){.cursor,.pixel{animation:none}}`;
  return { name: 'footer', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, css, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

export async function buildAll(ctx) {
  const out = [];
  let step = 0;
  const at = () => ({ ...ctx, c: rampTheme(ctx.c, step++ * HUE_STEP) });
  out.push(await header(at()));
  out.push(await character(at()));
  out.push(await about(at()));
  out.push(await current(at()));
  out.push(await build(at()));
  out.push(await stack(at()));
  out.push(await stats(at()));
  out.push(await languages(at()));
  out.push(await streak(at()));
  out.push(await projectsHeading(at()));
  // The featured project (Project Tracker) has the current-project section
  // above, so it is not repeated here; Sooq Kasem leads the bottom row.
  const featIdx = Math.min(Math.max(0, ctx.config.featuredProject | 0), ctx.config.projects.length - 1);
  for (let i = 0; i < ctx.config.projects.length; i++) {
    if (i === featIdx) continue;
    out.push(await project(at(), i));
  }
  for (let i = 0; i < ctx.config.links.length; i++) out.push(await link(at(), i));
  out.push(await footer(at()));
  return out;
}
