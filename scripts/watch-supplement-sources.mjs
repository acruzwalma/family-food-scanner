// The monthly watch of the sources behind the Supplements section.
//
//   node scripts/watch-supplement-sources.mjs              looks at every source page and reports what has changed
//   node scripts/watch-supplement-sources.mjs --baseline   records the pages as they are now, as "checked"
//   node scripts/watch-supplement-sources.mjs --baseline <address>...   the same, for those pages only
//
// The section's facts come from pages at NIH, FDA and the EU's food safety agency, named in the
// write-ups under docs/. Each of those pages prints the date it was last updated. This script reads
// that date and compares it with the one on record from when a person last checked the page
// (scripts/supplement-sources.json). It does not read or judge what a page says, and it changes
// no write-up: it only says "this page has changed since it was checked", so that someone looks.
//
// It writes src/supplements/watch-data.js, which the app's "How current is this?" page shows, and
// docs/supplements-watch.md, the same in words. .github/workflows/supplement-watch.yml runs it
// once a month. --baseline is for after a changed page has been read and its write-up brought up
// to date: it is never run by the monthly job.
//
// What it cannot see: a new study that none of these pages has taken up yet, and published
// papers, which do not change once printed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const BASELINE = new URL('scripts/supplement-sources.json', ROOT);
const DATA = new URL('src/supplements/watch-data.js', ROOT);
const REPORT = new URL('docs/supplements-watch.md', ROOT);
// The write-ups, and the documents the scoring rules and limits rest on.
const USES = 'docs/supplements-uses.md';
const RULES = ['docs/supplements-evidence.md', 'docs/supplements-rubric.md', 'docs/supplements-data.md'];
// Only pages that are kept up to date by their publisher are watched. A regulation in the EU's
// official journal, and a published paper, stay as they were printed.
const WATCHED = /^https:\/\/(ods\.od\.nih\.gov|www\.fda\.gov|www\.efsa\.europa\.eu)\//;
// A page that changes all the time, where no single change bears on the section: FDA's running
// list of tainted products. Watching it would raise a flag every month and teach people to ignore flags.
const LEFT_OUT = /health-fraud-product-database/;
// Said plainly to each site, so that it can tell what is asking and why.
const WHO = 'source-watch/1.0 (monthly check of page update dates)';
const PAUSE_MS = 1200;
const slug = (title) => title.toLowerCase().replace(/\(.*?\)/g, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Every watched page named in the documents, with what it backs: write-up ids, or the rules. */
export function gatherSources(usesText, rulesTexts) {
  const sources = new Map();
  const add = (title, url, back) => {
    const address = url.replace(/#.*$/, '');
    if (!WATCHED.test(address) || LEFT_OUT.test(address)) return;
    const source = sources.get(address) || { url: address, title, backs: [], rules: false };
    if (back === 'rules') source.rules = true;
    else if (!source.backs.includes(back)) source.backs.push(back);
    sources.set(address, source);
  };
  const links = (text) => [...text.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => [m[1], m[2]]);
  // In the write-ups, a link belongs to the write-up whose heading it sits under.
  for (const block of usesText.split(/\n### /).slice(1)) {
    const title = block.slice(0, block.indexOf('\n')).trim();
    const body = block.split(/\n## /)[0];
    for (const [text, url] of links(body)) add(text, url, slug(title));
    // The table of sports and weight-loss ingredients follows the last write-up, under its own heading.
    const table = block.split(/\n## Sports and weight-loss ingredients\n/)[1];
    if (table) {
      const ids = table.split('\n').filter((l) => l.startsWith('|')).slice(2).map((l) => slug(l.split('|')[1].trim()));
      for (const [text, url] of links(table)) for (const id of ids) add(text, url, id);
    }
  }
  for (const text of rulesTexts) for (const [title, url] of links(text)) add(title, url, 'rules');
  return [...sources.values()];
}

/**
 * What a page says about its own date: NIH's "Updated:", FDA's "Content current as of:", or for a
 * file the date its server gives. A file with no date is known by a fingerprint of its contents.
 * Returns null for a page that gives nothing to go by.
 */
export function stampOf(url, body, headers = {}) {
  const text = typeof body === 'string' ? body : '';
  const nih = /lblUpdatedDate"[^>]*>\s*([^<]+?)\s*</.exec(text);
  if (nih) return { stamp: nih[1], how: 'date' };
  const fda = /Content current as of:[\s\S]{0,400}?(\d{2}\/\d{2}\/\d{4})/.exec(text);
  if (fda) return { stamp: fda[1], how: 'date' };
  const modified = headers['last-modified'];
  if (modified && typeof body !== 'string') return { stamp: new Date(modified).toISOString().slice(0, 10), how: 'date' };
  if (typeof body !== 'string' && body && body.length) return { stamp: createHash('sha256').update(body).digest('hex').slice(0, 16), how: 'fingerprint' };
  return null;
}

/** A page a site refused to a program, as against one that is really there. */
const refused = (status, text) => status === 403 || status === 429 || /Attention Required|Access Denied|captcha/i.test(text.slice(0, 3000));

async function look(source) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(source.url, { headers: { 'user-agent': WHO, accept: 'text/html,application/pdf;q=0.9,*/*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(40000) });
      const type = res.headers.get('content-type') || '';
      const isText = /html|text/.test(type);
      const body = isText ? await res.text() : Buffer.from(await res.arrayBuffer());
      if (!res.ok || (isText && refused(res.status, body))) throw new Error(`answered ${res.status}`);
      const found = stampOf(source.url, body, { 'last-modified': res.headers.get('last-modified') });
      if (found) return found;
      return { unread: 'the page shows no date' };
    } catch (e) {
      if (attempt === 1) return { unread: String(e.message || e).slice(0, 80) };
      await new Promise((done) => setTimeout(done, 4000));
    }
  }
  return { unread: 'no answer' };
}

/**
 * Sets what was seen against what is on record.
 * @returns {{changed: object[], unread: object[], fresh: object[], same: number}}
 *   fresh: pages the documents name that have never been recorded as checked
 */
export function compare(sources, seen, baseline) {
  const out = { changed: [], unread: [], fresh: [], same: 0 };
  for (const source of sources) {
    const now = seen[source.url] || { unread: 'not looked at' };
    const was = (baseline.sources || {})[source.url];
    const entry = { title: source.title, url: source.url, backs: source.backs, rules: source.rules };
    if (now.unread) out.unread.push({ ...entry, why: now.unread });
    else if (!was) out.fresh.push({ ...entry, now: now.stamp });
    else if (was.stamp !== now.stamp) out.changed.push({ ...entry, was: was.stamp, now: now.stamp, how: now.how });
    else out.same += 1;
  }
  return out;
}

/** The report as the app reads it. */
export function dataFile(result, ran, looked) {
  const slim = (list, keys) => list.map((item) => Object.fromEntries(keys.map((k) => [k, item[k]])));
  const watch = {
    ran, looked, same: result.same,
    changed: slim(result.changed, ['title', 'url', 'was', 'now', 'backs', 'rules']),
    unread: slim(result.unread, ['title', 'url']),
  };
  return `// Made by scripts/watch-supplement-sources.mjs, which a monthly job runs. Do not edit by hand.\n// What the last look at the section's source pages found.\nexport const WATCH = ${JSON.stringify(watch, null, 1)};\n`;
}

/** The same report in words, for whoever brings the write-ups up to date. */
export function reportFile(result, ran, looked) {
  const backs = (item) => [item.rules ? 'the scoring rules and limits' : '', ...item.backs.map((id) => `the "${id}" write-up`)].filter(Boolean).join(', ');
  const lines = [
    '# Supplements section: the monthly watch of its sources',
    '',
    `Last run: ${ran}. Made by \`scripts/watch-supplement-sources.mjs\`; do not edit by hand.`,
    '',
    `${looked} source pages are named in the write-ups. ${result.same} read the same as when they were checked, ${result.changed.length} have changed, ${result.unread.length} could not be read${result.fresh.length ? `, ${result.fresh.length} are new and not yet on record` : ''}.`,
    '',
    '## Changed since they were checked',
    '',
    ...(result.changed.length ? result.changed.map((c) => `- [${c.title}](${c.url}): was "${c.was}", now "${c.now}". Backs ${backs(c)}.`) : ['None.']),
    '',
    '## Could not be read this time',
    '',
    ...(result.unread.length ? result.unread.map((u) => `- [${u.title}](${u.url}): ${u.why}.`) : ['None.']),
    '',
    ...(result.fresh.length ? ['## Named in the write-ups, not yet on record', '', ...result.fresh.map((f) => `- [${f.title}](${f.url}): reads "${f.now}".`), ''] : []),
    '## What to do about a changed page',
    '',
    'Read the page, bring the write-up or the rule it backs up to date with its source and date, run',
    '`node scripts/build-supplement-uses.mjs` if a write-up changed, and then record the page as checked:',
    '`node scripts/watch-supplement-sources.mjs --baseline <address>`.',
    '',
  ];
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const settingBaseline = args.includes('--baseline');
  const only = args.filter((a) => a.startsWith('http'));
  const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
  const sources = gatherSources(read(USES), RULES.map(read));
  const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : { sources: {} };
  const todo = settingBaseline && only.length ? sources.filter((s) => only.includes(s.url)) : sources;

  const seen = {};
  for (const source of todo) {
    seen[source.url] = await look(source);
    const got = seen[source.url];
    console.log(`${got.unread ? 'UNREAD ' : '       '}${(got.stamp || got.unread).padEnd(22)} ${source.title.slice(0, 50)}`);
    await new Promise((done) => setTimeout(done, PAUSE_MS));
  }
  const today = new Date().toISOString().slice(0, 10);

  if (settingBaseline) {
    const next = { ...baseline, sources: { ...baseline.sources } };
    let recorded = 0;
    for (const source of todo) {
      const got = seen[source.url];
      if (got.unread) continue;
      next.sources[source.url] = { title: source.title, stamp: got.stamp, how: got.how, checked: today.slice(0, 7) };
      recorded += 1;
    }
    // A page the write-ups no longer name is dropped from the record.
    for (const url of Object.keys(next.sources)) if (!sources.some((s) => s.url === url)) delete next.sources[url];
    writeFileSync(BASELINE, `${JSON.stringify(next, null, 1)}\n`);
    console.log(`Recorded ${recorded} of ${todo.length} pages as checked.`);
    return;
  }
  const result = compare(sources, seen, baseline);
  writeFileSync(DATA, dataFile(result, today, sources.length));
  writeFileSync(REPORT, reportFile(result, today, sources.length));
  console.log(`${sources.length} pages: ${result.same} the same, ${result.changed.length} changed, ${result.unread.length} unread, ${result.fresh.length} not yet on record.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
