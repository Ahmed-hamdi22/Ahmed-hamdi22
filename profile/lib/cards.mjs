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
    tile: '#F6F8FA', pill: '#EAEEF2',
    avatarShades: ['#FFFFFF', '#A5C9F5', '#0969DA', '#0550AE'],
    contrib: ['#EBEDF0', '#9BE9A8', '#40C463', '#30A14E', '#216E39'],
  },
  dark: {
    card: '#0D1117', border: '#30363D', text: '#E6EDF3', sub: '#8B949E',
    shades: ['#161B22', '#0C2D6B', '#1158C7', '#2F81F7', '#79C0FF'],
    tile: '#161B22', pill: '#21262D',
    avatarShades: ['#0D1117', '#0E3A66', '#1F6FEB', '#79C0FF'],
    contrib: ['#161B22', '#0E4429', '#006D32', '#26A641', '#39D353'],
  },
};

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

export async function header(ctx) {
  const { c, config, avatar } = ctx;
  const W = 1280, H = 420;
  const texts = [config.name, config.role, config.location];
  const cells = [];

  const cell = 7, gap = 1, n = 40;
  const gridW = n * cell + (n - 1) * gap;
  const ax = PAD, ay = Math.round((H - gridW) / 2);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const shade = avatar.cells[y * n + x];
      const px = ax + x * (cell + gap);
      const py = ay + y * (cell + gap);
      const d = ((x + y) / (2 * n)) * BUILD;
      cells.push(`<rect class="sq pop" ${delay(d)} x="${px}" y="${py}" width="${cell}" height="${cell}" rx="1.6" fill="${avatar.palette[shade]}"/>`);
    }
  }

  const short = String(config.shortName || config.name).toUpperCase().slice(0, 8);
  const step = GLYPH_W + 2;                 // two empty columns between letters
  const cols = short.length * step - 2;
  const nx = ax + gridW + 44;
  const availW = W - PAD - nx;
  const nameCell = Math.max(12, Math.min(26, Math.floor((availW - (cols - 1) * 2) / cols)));
  const nGap = 2;
  const ny = 92;
  const nameW = cols * nameCell + (cols - 1) * nGap;
  const nameH = GLYPH_H * nameCell + (GLYPH_H - 1) * nGap;
  const rnd = seeded(7);

  for (let row = 0; row < GLYPH_H; row++) {
    for (let col = 0; col < cols; col++) {
      const slot = col % step;
      const chIndex = Math.floor(col / step);
      const inGlyph = slot < GLYPH_W && chIndex < short.length;
      const glyphCol = slot;
      const on = inGlyph && glyphRows(short[chIndex])[row][glyphCol] === '1';
      const px = nx + col * (nameCell + nGap);
      const py = ny + row * (nameCell + nGap);
      const d = (col / cols) * BUILD;
      const gapCol = slot >= GLYPH_W + 1;
      // a faint contribution graph fills the gaps between letters, never the letters
      const fill = on ? c.shades[4] : c.shades[0];
      const faint = !on && gapCol && rnd() > 0.45;
      cells.push(`<rect class="sq ${on ? 'pop' : 'fade'}" ${delay(on ? d : d / 3)} x="${px}" y="${py}" width="${nameCell}" height="${nameCell}" rx="${Math.round(nameCell * 0.18)}" fill="${fill}"${faint ? ` opacity="0.45"` : ''}/>`);
    }
  }

  const roleSize = fitSize(config.role, 22, nameW);
  const body = `<defs>
<clipPath id="nameclip"><rect x="${nx}" y="${ny}" width="${nameW}" height="${nameH}"/></clipPath>
<linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
<stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.5"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
</linearGradient></defs>
${cells.join('\n')}
<g clip-path="url(#nameclip)"><rect class="sweeprect" x="${nx - 240}" y="${ny}" width="200" height="${nameH}" fill="url(#sweep)"/></g>
<text class="fg fade" ${delay(BUILD * 0.55)} x="${nx}" y="${ny + nameH + 64}" font-size="${roleSize}">${esc(config.role)}</text>
<text class="mut fade" ${delay(BUILD * 0.7)} x="${nx}" y="${ny + nameH + 98}" font-size="18">${esc(config.location)}</text>`;

  const css = `
  .sweeprect{animation:sweep ${LOOP}s linear infinite;animation-fill-mode:backwards}
  @keyframes sweep{0%{transform:translateX(0)}26%{transform:translateX(${nameW + 500}px)}26.01%,100%{transform:translateX(0)}}
  @media (prefers-reduced-motion: reduce){.sweeprect{animation:none;opacity:0}}`;

  return { name: 'header', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, css, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------------- 2. about

export async function about(ctx) {
  const { c, config } = ctx;
  const W = 1280, H = 340;
  const commits = config.about.slice(0, 4);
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

// ----------------------------------------------------------------- 3. stack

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
    const inner = logo
      ? icon(logo.path, x + tileW / 2 - 21, y + 22, 42, (logo.hex ? '#' + logo.hex : c.text))
      : `<g><rect x="${x + tileW / 2 - 21}" y="${y + 22}" width="42" height="42" rx="9" fill="none" stroke="${c.sub}" stroke-width="1.5"/>
<text x="${x + tileW / 2}" y="${y + 51}" text-anchor="middle" font-size="17" fill="${c.text}">${esc(item.label.slice(0, 2))}</text></g>`;
    parts.push(`<g class="flip" ${delay(d)}>
<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="14" fill="${c.tile}" stroke="${c.border}" stroke-width="1"/>
${inner}
<text class="fg" x="${x + tileW / 2}" y="${y + tileH - 22}" text-anchor="middle" font-size="${fitSize(item.label, 13, tileW - 16)}">${esc(item.label)}</text>
</g>`);
  });

  const body = `${label(PAD, 50, 'stack')}\n${parts.join('\n')}`;
  return { name: 'stack', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ----------------------------------------------------------------- 4. stats

export async function stats(ctx) {
  const { c, data, sample, config } = ctx;
  const W = 630, H = 320;
  const names = { commits: 'commits', prs: 'PRs', issues: 'issues', stars: 'stars', repos: 'repos' };
  const wanted = (config.statsCard && config.statsCard.metrics) || ['commits', 'prs', 'issues', 'stars', 'repos'];
  // a zero is not a stat: whatever the numbers say, it never gets a tower
  const rows = wanted
    .map((key) => ({ key, value: Number(data.stats[key]) || 0, text: names[key] || key }))
    .filter((row) => row.value > 0);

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

  const body = `${label(PAD, 46, 'stats')}\n${parts.join('\n')}\n${sample ? badge(c, 586, 44, 'Sample data') : ''}`;
  return { name: 'stats', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ------------------------------------------------------------- 5. languages

export async function languages(ctx) {
  const { c, data, sample } = ctx;
  const W = 630, H = 350;
  const all = data.languages.items;
  const head = all.slice(0, 4);
  const tailSize = all.slice(4).reduce((a, b) => a + b.size, 0);
  const entries = tailSize > 0 ? [...head, { name: 'Other', size: tailSize }] : head;
  const total = entries.reduce((a, b) => a + b.size, 0) || 1;
  const palette = [c.shades[4], c.shades[3], c.shades[2], c.shades[1], c.sub];

  // one square is one percent, and the squares always add up to 100
  const squares = entries.map((e) => Math.max(1, Math.round((e.size / total) * 100)));
  squares[0] += 100 - squares.reduce((a, b) => a + b, 0);

  const texts = entries.map((i) => i.name).concat(squares.map((n) => n + '%'), ['languages', '1 square = 1%']);
  const cell = 19, gap = 3;
  const gx = PAD, gy = 84;
  const parts = [];

  const order = [];
  entries.forEach((e, i) => { for (let n = 0; n < squares[i] && order.length < 100; n++) order.push(palette[i]); });
  while (order.length < 100) order.push(c.shades[0]);

  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      const idx = row * 10 + col;
      const x = gx + col * (cell + gap);
      const y = gy + row * (cell + gap);
      parts.push(`<rect class="sq pop" ${delay((idx / 100) * BUILD)} x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${order[idx]}"/>`);
    }
  }

  const lx = 300;
  entries.forEach((p, i) => {
    const y = 104 + i * 30;
    parts.push(`<rect x="${lx}" y="${y - 11}" width="12" height="12" rx="2" fill="${palette[i]}"/>
<text class="fg" x="${lx + 22}" y="${y}" font-size="14">${esc(p.name)}</text>
<text class="mut" x="586" y="${y}" font-size="14" text-anchor="end">${squares[i]}%</text>`);
  });

  const basis = data.languages.basis || 'by code size';
  const body = `${label(PAD, 46, 'languages')}\n${parts.join('\n')}
<text class="mut" x="${PAD}" y="332" font-size="12">1 square = 1% · ${esc(basis)}</text>
${sample ? badge(c, 586, 44, 'Sample data') : ''}`;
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
    if (longestSet.has(day.d)) {
      parts.push(`<rect class="sq pop" ${delay(0.4 + longestList.indexOf(day.d) * 0.05)} x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${(c.contrib||c.shades)[4]}" stroke="${c.text}" stroke-width="1" stroke-opacity="0.55"/>`);
    } else {
      const cr = c.contrib || c.shades; const shade = day.c === 0 ? cr[0] : cr[Math.min(3, 1 + Math.floor(day.c / 5))];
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
<text x="${px}" y="218" font-size="26" fill="${(c.contrib||c.shades)[4]}">${longest.len} days</text>
<text class="mut" x="${px}" y="238" font-size="12">${esc(longest.start || '')} to ${esc(longest.end || '')}</text>
${showCurrent ? `<text class="fg" x="${px}" y="272" font-size="15">current streak</text>
<text x="${px}" y="300" font-size="26" fill="${(c.contrib||c.shades)[3]}">${data.contributions.currentStreak.len} days</text>` : ''}`);

  const body = `${label(PAD, 50, 'contributions')}\n${parts.join('\n')}
<text class="mut" x="${PAD}" y="304" font-size="12">github.com/${esc(config.username)} · updated ${esc(String(data.fetchedAt || '').slice(0, 10))}</text>
${sample ? badge(c, 586, 44, 'Sample data') : ''}`;
  return { name: 'streak', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// -------------------------------------------------------- 7. projects heading

export async function projectsHeading(ctx) {
  const { c, config } = ctx;
  const W = 1280, H = 110;
  const texts = ['projects', `${config.projects.length} selected repos`];
  const squares = Array.from({ length: 8 }, (_, i) =>
    `<rect class="sq pop" ${delay(i * 0.06)} x="${W - PAD - (8 - i) * 22}" y="46" width="16" height="16" rx="3" fill="${i < 4 ? c.shades[4] : c.shades[1]}"/>`).join('');
  const body = `${label(PAD, 34, 'projects')}
<text class="fg fade" x="${PAD}" y="80" font-size="20">${esc(config.projects.length + ' selected repos')}</text>
${squares}`;
  return { name: 'projects-heading', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

// ------------------------------------------------------------ 8. project card

export async function project(ctx, index) {
  const { c, config, langColors } = ctx;
  const W = 630, H = 220;
  const p = config.projects[index];
  const texts = [p.name, p.description, p.language, ...p.tags, String(index + 1).padStart(2, '0')];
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

  parts.push(`<text class="mut" x="${W - PAD}" y="58" font-size="13" text-anchor="end">${String(index + 1).padStart(2, '0')}</text>`);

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

// ----------------------------------------------------------------- 10. footer

export async function footer(ctx) {
  const { c, config } = ctx;
  const W = 1280, H = 140;
  const texts = ['$ git push origin main', 'Everything up-to-date', config.username];
  const parts = [];
  const n = 40, cell = 20, gap = 4;
  for (let i = 0; i < n; i++) {
    const x = PAD + i * (cell + gap);
    const on = i < n - 3;
    parts.push(`<rect class="sq pop" ${delay((i / n) * BUILD)} x="${x}" y="76" width="${cell}" height="${cell}" rx="3" fill="${on ? (c.contrib||c.shades)[3] : (c.contrib||c.shades)[0]}"/>`);
  }
  const body = `<text class="fg" x="${PAD}" y="56" font-size="19">$ git push origin main</text>
<text class="mut" x="1236" y="56" font-size="14" text-anchor="end">${esc(config.username)}</text>
${parts.join('\n')}
<text class="mut fade" ${delay(BUILD * 0.9)} x="${PAD}" y="124" font-size="14">Everything up-to-date</text>`;
  return { name: 'footer', w: W, h: H, texts, svg: await shell({ w: W, h: H, c, body, texts, fontFormat: ctx.fontFormat, fontFamily: ctx.fontFamily }) };
}

export async function buildAll(ctx) {
  const out = [];
  out.push(await header(ctx));
  out.push(await about(ctx));
  out.push(await stack(ctx));
  out.push(await stats(ctx));
  out.push(await languages(ctx));
  out.push(await streak(ctx));
  out.push(await projectsHeading(ctx));
  for (let i = 0; i < ctx.config.projects.length; i++) out.push(await project(ctx, i));
  for (let i = 0; i < ctx.config.links.length; i++) out.push(await link(ctx, i));
  out.push(await footer(ctx));
  return out;
}
