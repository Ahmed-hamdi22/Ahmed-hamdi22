#!/usr/bin/env node
// Draws every card twice (light and dark) into profile/cards/,
// then writes README.md and the local preview page.
// Run it with: node profile/render.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';

import { ramp, seeded, glyphRows, GLYPH_W, GLYPH_H } from './lib/svg.mjs';
import { buildAll, THEMES } from './lib/cards.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const CARDS = path.join(HERE, 'cards');
const DATA_FILE = path.join(HERE, 'data', 'github.json');

// `--local-font` is only for checking the cards outside a browser: it swaps the
// embedded font for a system copy of JetBrains Mono. Normal runs keep the embed.
const LOCAL_FONT = process.argv.includes('--local-font');

const readJSON = async (file, fallback) => {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
};

const config = JSON.parse(await fs.readFile(path.join(HERE, 'config.json'), 'utf8'));

// ---------------------------------------------------------------- data

const sample = {
  fetchedAt: new Date().toISOString(),
  username: config.username,
  stats: { commits: 489, prs: 25, issues: 0, stars: 0, repos: 38, followers: 8 },
  contributions: {
    total: 553,
    days: [],
    currentStreak: { len: 3, start: '2026-12-17', end: '2026-12-19' },
    longestStreak: { len: 12, start: '2026-06-02', end: '2026-06-13' },
  },
  languages: { basis: 'by code size', items: [{ name: 'TypeScript', size: 60 }, { name: 'JavaScript', size: 25 }, { name: 'CSS', size: 10 }, { name: 'PHP', size: 5 }] },
};

function sampleDays() {
  const days = [];
  const today = new Date();
  for (let i = 370; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const rnd = seeded(i + 11);
    const c = rnd() > 0.55 ? Math.floor(rnd() * 6) : 0;
    days.push({ d: d.toISOString().slice(0, 10), c });
  }
  return days;
}

let data = await readJSON(DATA_FILE, null);
const isSample = !data;
if (isSample) {
  data = sample;
  data.contributions.days = sampleDays();
  console.log('No profile/data/github.json yet, drawing with sample data.');
}

// ---------------------------------------------------------------- avatar

async function avatarCells() {
  const n = 40;
  const file = path.join(HERE, config.avatar || 'avatar.jpg');
  try {
    let image = sharp(file);
    const crop = config.avatarCrop;
    if (crop) {
      const meta = await image.metadata();
      image = image.extract({
        left: Math.round(meta.width * crop.left),
        top: Math.round(meta.height * crop.top),
        width: Math.round(meta.width * crop.width),
        height: Math.round(meta.height * crop.height),
      });
    }
    const { data: raw } = await image
      .resize(n, n, { fit: 'cover', position: sharp.strategy.attention })
      .greyscale()
      .normalise()
      .linear(1.2, -25.6)          // a little contrast so the features survive 40x40
      .raw()
      .toBuffer({ resolveWithObject: true });
    // bright pixels take the accent, dark ones fall back to the card, so the
    // face stays the subject whether the card is light or dark
    const cells = new Array(n * n);
    for (let i = 0; i < n * n; i++) cells[i] = Math.min(6, Math.round(Math.pow(raw[i] / 255, 0.9) * 6));
    console.log('Avatar: ' + path.basename(file));
    return { kind: 'photo', cells };
  } catch {
    console.log('No profile/' + (config.avatar || 'avatar.jpg') + ' yet, drawing initials instead.');
    const initials = config.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    const scale = 3;
    const w = initials.length * GLYPH_W * scale + (initials.length - 1) * scale;
    const h = GLYPH_H * scale;
    const ox = Math.floor((n - w) / 2);
    const oy = Math.floor((n - h) / 2);
    const cells = new Array(n * n).fill(0);
    initials.split('').forEach((ch, li) => {
      const rows = glyphRows(ch);
      for (let r = 0; r < GLYPH_H; r++) {
        for (let c = 0; c < GLYPH_W; c++) {
          if (rows[r][c] !== '1') continue;
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              const x = ox + li * (GLYPH_W + 1) * scale + c * scale + dx;
              const y = oy + r * scale + dy;
              if (x >= 0 && x < n && y >= 0 && y < n) cells[y * n + x] = 6;
            }
          }
        }
      }
    });
    return { kind: 'initials', cells };
  }
}

const avatar = await avatarCells();

// ---------------------------------------------------------------- icons

const iconKey = (slug) => 'si' + slug.charAt(0).toUpperCase() + slug.slice(1);
const icons = {};
for (const slug of [...new Set([...config.stack.map((s) => s.icon), ...config.links.map((l) => l.icon)])]) {
  const found = simpleIcons[iconKey(slug)];
  if (found) icons[slug] = { title: found.title, path: found.path, hex: found.hex };
}

// ---------------------------------------------------------------- cards

await fs.mkdir(CARDS, { recursive: true });
for (const f of await fs.readdir(CARDS)) {
  if (f.endsWith('.svg')) await fs.unlink(path.join(CARDS, f));
}

const written = [];
const themes = {};
for (const [name, defaults] of Object.entries(THEMES)) {
  themes[name] = { ...defaults, ...((config.theme && config.theme[name]) || {}) };
}
for (const [themeName, colors] of Object.entries(themes)) {
  const c = { ...colors, palette: ramp(colors.shades, 7) };
  const ctx = {
    c,
    config,
    data,
    sample: isSample,
    icons,
    langColors: { TypeScript: '#3178C6', JavaScript: '#F1E05A', HTML: '#E34C26', CSS: '#563D7C', PHP: '#4F5D95', SCSS: '#C6538C', Python: '#3572A5', Shell: '#89E051' },
    avatar: { cells: avatar.cells, palette: ramp(colors.avatarShades || colors.shades, 7) },
    fontFormat: LOCAL_FONT ? 'truetype' : 'woff2',
    fontFamily: LOCAL_FONT ? 'JetBrains Mono' : null,
  };
  const cards = await buildAll(ctx);
  for (const card of cards) {
    const file = path.join(CARDS, `${card.name}-${themeName}.svg`);
    await fs.writeFile(file, card.svg);
    written.push({ ...card, theme: themeName, file });
  }
}

// ---------------------------------------------------------------- README

// Absolute raw URLs: the profile page does not resolve a relative srcset,
// so both files have to be addressed in full.
const raw = `https://raw.githubusercontent.com/${config.username}/${config.repo || config.username}/${config.branch || 'main'}`;
const picture = (name, alt) => `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="${raw}/profile/cards/${name}-dark.svg">
  <img src="${raw}/profile/cards/${name}-light.svg" alt="${alt.replace(/"/g, '&quot;')}" width="100%">
</picture>`;

const cell = (inner, width) => `<td width="${width}" align="center" valign="top">${inner}</td>`;
const row = (cells) => `<tr>\n${cells.join('\n')}\n</tr>`;
const table = (rows) => `<table>\n${rows.join('\n')}\n</table>`;

const a = config.alt;
const blocks = [];
blocks.push(picture('header', a.header));
blocks.push(picture('character', a.character));
blocks.push(picture('about', a.about));
blocks.push(picture('current', a.current));
blocks.push(picture('build', a.build));
blocks.push(picture('stack', a.stack));
blocks.push(table([row([
  cell(picture('stats', a.stats), '49%'),
  cell(picture('languages', a.languages), '49%'),
])]));
blocks.push(picture('streak', a.streak));
blocks.push(picture('projects-heading', a.projects));

const featIdx = Math.min(Math.max(0, config.featuredProject | 0), config.projects.length - 1);
const projectCells = config.projects.map((p, i) => ({ p, i })).filter((x) => x.i !== featIdx).map(({ p, i }) =>
  cell(`<a href="${p.link}">${picture('project-' + (i + 1), `${p.name} - ${p.description}`)}</a>`, '32%'));
blocks.push(table([row(projectCells)]));
blocks.push(`<a href="${(config.cta && config.cta.href) || 'mailto:ahmed255hamdi@gmail.com'}">${picture('cta', a.cta || 'Open to frontend and full-stack roles')}</a>`);

const linkCells = config.links.map((l, i) =>
  cell(`<a href="${l.href}">${picture('link-' + (i + 1), l.label)}</a>`, '23%'));
blocks.push(table([row(linkCells)]));
blocks.push(picture('footer', a.footer));

const readme = blocks.join('\n\n') + '\n';
await fs.writeFile(path.join(ROOT, 'README.md'), readme);

// ---------------------------------------------------------------- preview

const size = Object.fromEntries(written.map((c) => [`${c.name}-${c.theme}`, `${c.w}×${c.h}`]));

const fig = (theme, name) => `<figure><img src="../profile/cards/${name}-${theme}.svg" alt="${name}"><figcaption>${name} · ${size[name + '-' + theme]}</figcaption></figure>`;
const rowOf = (theme, names, cls) => `<div class="${cls}">${names.map((n) => fig(theme, n)).join('\n')}</div>`;

const body = (theme) => [
  fig(theme, 'header'),
  fig(theme, 'character'),
  fig(theme, 'about'),
  fig(theme, 'current'),
  fig(theme, 'build'),
  fig(theme, 'stack'),
  rowOf(theme, ['stats', 'languages'], 'pairs'),
  fig(theme, 'streak'),
  fig(theme, 'projects-heading'),
  rowOf(theme, ['project-1', 'project-2', 'project-3', 'project-4'].filter((n) => n !== 'project-' + (config.featuredProject + 1)), 'links'),
  fig(theme, 'cta'),
  rowOf(theme, ['link-1', 'link-2', 'link-3', 'link-4'], 'links'),
  fig(theme, 'footer'),
].join('\n');

const preview = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profile cards preview</title>
<style>
  body{margin:0;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace}
  section{padding:30px 0 44px}
  h2{font-size:12px;letter-spacing:2.5px;text-transform:uppercase;margin:0 0 20px;opacity:.55}
  .wrap{width:880px;margin:0 auto}
  figure{margin:0 0 8px}
  img{width:100%;display:block}
  figcaption{font-size:11px;opacity:.4;margin-top:5px}
  .pairs{display:flex;gap:18px}
  .links{display:flex;gap:18px}
  .pairs figure,.links figure{flex:1;margin-bottom:8px}
  .light{background:#FFFFFF;color:#1F2328}
  .dark{background:#0D1117;color:#E6EDF3}
  @media (max-width:920px){.wrap{width:auto;padding:0 16px}}
</style>
</head>
<body>
<section class="light"><div class="wrap">
<h2>Light · GitHub README width</h2>
${body('light')}
</div></section>
<section class="dark"><div class="wrap">
<h2>Dark · GitHub README width</h2>
${body('dark')}
</div></section>
</body>
</html>
`;
await fs.mkdir(path.join(ROOT, 'preview'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'preview', 'index.html'), preview);

console.log(`Wrote ${written.length} cards to profile/cards/, README.md and preview/index.html`);
if (isSample) console.log('Cards carry a "Sample data" label until fetch.mjs runs with a token.');
