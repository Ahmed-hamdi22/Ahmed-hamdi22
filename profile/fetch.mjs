#!/usr/bin/env node
// Reads the numbers behind the cards from the GitHub GraphQL API and saves
// aggregates to profile/data/github.json. Run it with: node profile/fetch.mjs
//
// Token scopes decide what can be counted:
// - The default Actions GITHUB_TOKEN is scoped to this one repository, so it
//   can only see PUBLIC repos. Totals then cover public work only.
// - A personal access token belonging to the account owner (stored as the
//   PROFILE_TOKEN Actions secret, classic PAT with the `repo` scope) can also
//   see PRIVATE owned repos, so repo/language totals include private work and
//   contribution totals include private contributions.
// Only aggregates are saved: private repo names/descriptions are never written
// to github.json, and the workflow never commits github.json.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'data', 'github.json');

const config = JSON.parse(await fs.readFile(path.join(HERE, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN set, so nothing was fetched. The cards keep the data they already have.');
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'profile-cards',
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub said ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const payload = await res.json();
  if (payload.errors) throw new Error('GitHub returned errors: ' + payload.errors.map((e) => e.message).join('; '));
  return payload.data;
}

const now = new Date();
const yearAgo = new Date(now.getTime() - 365 * 86400000);

// --- repositories: owned, collaborated, and org repos (incl. forks), paginated
const repoQuery = `
query($login: String!, $cursor: String) {
  user(login: $login) {
    login
    createdAt
    followers { totalCount }
    repositories(first: 100, after: $cursor, ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        name
        url
        description
        isPrivate
        stargazerCount
        primaryLanguage { name }
        languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name } }
        }
      }
    }
  }
}`;

let cursor = null;
let user = null;
const repos = [];
let repoTotal = 0;
do {
  const data = await gql(repoQuery, { login: config.username, cursor });
  user = data.user;
  repoTotal = user.repositories.totalCount;
  repos.push(...user.repositories.nodes);
  cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (cursor);

const privateRepos = repos.filter((r) => r.isPrivate).length;
const includesPrivate = privateRepos > 0;

// --- contributions: calendar for the last year, totals for ALL years.
// contributionsCollection accepts at most one year per query, so walk year by
// year from account creation and sum commits / PRs / issues.
const contribQuery = `
query($login: String!, $from: DateTime!, $to: DateTime!, $calendar: Boolean!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar @include(if: $calendar) {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

let commits = 0;
let prs = 0;
let issues = 0;
let restricted = 0;
let calendar = null;
const accountStart = new Date(user.createdAt);
for (let start = new Date(accountStart); start < now;) {
  const end = new Date(Math.min(now.getTime(), start.getTime() + 365 * 86400000));
  const isLast = end.getTime() >= now.getTime();
  // The calendar card shows the trailing year, which is its own window.
  const data = await gql(contribQuery, {
    login: config.username,
    from: (isLast ? yearAgo : start).toISOString(),
    to: end.toISOString(),
    calendar: isLast,
  });
  const c = data.user.contributionsCollection;
  if (isLast) {
    calendar = c.contributionCalendar;
    // For the trailing-year window, count only the part after `start` would
    // need a second query; the overlap is at most the final partial year and
    // windows are consecutive, so use this window as the final segment by
    // re-querying the exact segment without the calendar.
    const seg = await gql(contribQuery, {
      login: config.username,
      from: start.toISOString(),
      to: end.toISOString(),
      calendar: false,
    });
    const s = seg.user.contributionsCollection;
    commits += s.totalCommitContributions;
    prs += s.totalPullRequestContributions;
    issues += s.totalIssueContributions;
    restricted += s.restrictedContributionsCount;
  } else {
    commits += c.totalCommitContributions;
    prs += c.totalPullRequestContributions;
    issues += c.totalIssueContributions;
    restricted += c.restrictedContributionsCount;
  }
  start = end;
}

// every day of the trailing year, oldest first
const days = [];
for (const week of calendar.weeks) {
  for (const day of week.contributionDays) days.push({ d: day.date, c: day.contributionCount });
}
days.sort((a, b) => a.d.localeCompare(b.d));

function longestRun(list) {
  let best = { len: 0, start: null, end: null };
  let runStart = null;
  let runLen = 0;
  list.forEach((day) => {
    if (day.c > 0) {
      if (runLen === 0) runStart = day.d;
      runLen++;
      if (runLen > best.len) best = { len: runLen, start: runStart, end: day.d };
    } else {
      runLen = 0;
    }
  });
  return best;
}

const longestStreak = longestRun(days);
let currentLen = 0;
let currentStart = null;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].c > 0) { currentLen++; currentStart = days[i].d; }
  else if (i === days.length - 1) continue; // today can still be empty
  else break;
}

// Languages by code size across every repo the token can see (private
// included with a PAT), so languages that only live in private repos —
// e.g. C++ — are counted too. Ahmed wants that breadth shown, PHP and C++
// included, so config.languagesExclude is empty; anything he ever lists
// there is dropped here, before ranking, so it never reaches github.json
// or the card and cannot crowd other languages out of the top 12. That
// would filter only the language display: repo/commit/PR totals above
// still include all private work.
const langExclude = new Set((config.languagesExclude || []).map((n) => String(n).toLowerCase()));
const langTotals = new Map();
for (const repo of repos) {
  for (const edge of repo.languages.edges) {
    if (langExclude.has(edge.node.name.toLowerCase())) continue;
    langTotals.set(edge.node.name, (langTotals.get(edge.node.name) || 0) + edge.size);
  }
}
const langItems = [...langTotals.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 12)
  .map(([name, size]) => ({ name, size }));

const data = {
  fetchedAt: now.toISOString(),
  username: user.login,
  scope: {
    includesPrivate,
    privateRepos,
    publicRepos: repos.length - privateRepos,
    commitsScope: 'all time',
  },
  stats: {
    commits,
    prs,
    issues,
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    repos: repoTotal,
    followers: user.followers.totalCount,
    privateContributions: restricted,
  },
  contributions: {
    total: calendar.totalContributions,
    days,
    currentStreak: { len: currentLen, start: currentStart, end: days[days.length - 1].d },
    longestStreak,
  },
  languages: {
    basis: includesPrivate ? 'by code size · incl. private repos' : 'by code size · public repos',
    items: langItems,
  },
  // Public repos only: private names/descriptions must never be written out.
  repos: repos
    .filter((r) => !r.isPrivate)
    .map((r) => ({ name: r.name, url: r.url, description: r.description, stars: r.stargazerCount, language: r.primaryLanguage && r.primaryLanguage.name })),
};

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(data, null, 2) + '\n');
console.log(
  `Saved ${days.length} days, ${data.contributions.total} contributions last year, ` +
  `${commits} commits / ${prs} PRs all time, ${repoTotal} repos ` +
  `(${privateRepos} private ${includesPrivate ? 'included' : 'visible'}).`
);
