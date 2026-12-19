#!/usr/bin/env node
// Reads the public numbers behind the cards from the GitHub GraphQL API and
// saves them to profile/data/github.json. Run it with: node profile/fetch.mjs
// Needs a GITHUB_TOKEN (the workflow supplies one). With no token it prints a
// note and exits cleanly, so a local run without a token is not an error.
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

const now = new Date();
const from = new Date(now.getTime() - 365 * 86400000);

const query = `
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    login
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      nodes {
        name
        url
        description
        stargazerCount
        primaryLanguage { name }
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name } }
        }
      }
    }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'profile-cards',
  },
  body: JSON.stringify({ query, variables: { login: config.username, from: from.toISOString(), to: now.toISOString() } }),
});

if (!res.ok) {
  console.error(`GitHub said ${res.status}: ${(await res.text()).slice(0, 300)}`);
  process.exit(1);
}

const payload = await res.json();
if (payload.errors) {
  console.error('GitHub returned errors: ' + payload.errors.map((e) => e.message).join('; '));
  process.exit(1);
}

const user = payload.data.user;
const repos = user.repositories.nodes;

// every day of the year, oldest first
const days = [];
for (const week of user.contributionsCollection.contributionCalendar.weeks) {
  for (const day of week.contributionDays) days.push({ d: day.date, c: day.contributionCount });
}
days.sort((a, b) => a.d.localeCompare(b.d));

function longestRun(list) {
  let best = { len: 0, start: null, end: null };
  let runStart = null;
  let runLen = 0;
  list.forEach((day, i) => {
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

const langTotals = new Map();
for (const repo of repos) {
  for (const edge of repo.languages.edges) {
    langTotals.set(edge.node.name, (langTotals.get(edge.node.name) || 0) + edge.size);
  }
}
const langItems = [...langTotals.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 8)
  .map(([name, size]) => ({ name, size }));

const data = {
  fetchedAt: now.toISOString(),
  username: user.login,
  stats: {
    commits: user.contributionsCollection.totalCommitContributions,
    prs: user.contributionsCollection.totalPullRequestContributions,
    issues: user.contributionsCollection.totalIssueContributions,
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount,
    privateContributions: user.contributionsCollection.restrictedContributionsCount,
  },
  contributions: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    days,
    currentStreak: { len: currentLen, start: currentStart, end: days[days.length - 1].d },
    longestStreak,
  },
  languages: { basis: 'by code size', items: langItems },
  repos: repos.map((r) => ({ name: r.name, url: r.url, description: r.description, stars: r.stargazerCount, language: r.primaryLanguage && r.primaryLanguage.name })),
};

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(data, null, 2) + '\n');
console.log(`Saved ${days.length} days, ${data.contributions.total} contributions, ${data.stats.commits} commits.`);
