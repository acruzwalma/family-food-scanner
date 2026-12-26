// The monthly watch of the Supplements section's sources: which pages it looks at, how it reads a
// page's own date, how it tells what has changed, and how the app shows what it found.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { gatherSources, stampOf, compare, dataFile, reportFile } from '../scripts/watch-supplement-sources.mjs';
import { changedSourcesFor, watchIsLate, dayWords } from '../src/supplements/uses.js';
import { WATCH } from '../src/supplements/watch-data.js';
import { USES } from '../src/supplements/uses-data.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sources = gatherSources(read('docs/supplements-uses.md'), ['docs/supplements-evidence.md', 'docs/supplements-rubric.md', 'docs/supplements-data.md'].map(read));
const baseline = JSON.parse(read('scripts/supplement-sources.json'));

describe('the pages that are watched', () => {
  it('are the NIH, FDA and EU food-safety pages the write-ups name, each once', () => {
    expect(sources.length).toBeGreaterThan(60);
    expect(new Set(sources.map((s) => s.url)).size).toBe(sources.length);
    for (const s of sources) expect(s.url).toMatch(/^https:\/\/(ods\.od\.nih\.gov|www\.fda\.gov|www\.efsa\.europa\.eu)\//);
  });
  it('leave out published papers, regulations as printed, and FDA\'s ever-changing list of tainted products', () => {
    expect(sources.some((s) => /doi\.org|eur-lex/.test(s.url))).toBe(false);
    expect(sources.some((s) => /health-fraud-product-database/.test(s.url))).toBe(false);
  });
  it('know which write-ups each page backs', () => {
    const d = sources.find((s) => s.url === 'https://ods.od.nih.gov/factsheets/VitaminD-Consumer/');
    expect(d.backs).toEqual(['vitamin-d']);
    const a = sources.find((s) => s.url === 'https://ods.od.nih.gov/factsheets/VitaminA-Consumer/');
    expect(a.backs).toEqual(expect.arrayContaining(['vitamin-a', 'beta-carotene']));
    const sports = sources.find((s) => /ExerciseAndAthleticPerformance/.test(s.url));
    expect(sports.backs).toEqual(expect.arrayContaining(['creatine', 'beta-alanine', 'yohimbe']));
    const ids = USES.map((use) => use.id);
    for (const s of sources) for (const id of s.backs) expect(ids).toContain(id);
  });
  it('know which pages the scoring rules rest on', () => {
    expect(sources.find((s) => /vinpocetine/.test(s.url)).rules).toBe(true);
    expect(sources.find((s) => /ul-summary-report/.test(s.url)).rules).toBe(true);
  });
  it('are all on record as checked', () => {
    for (const s of sources) expect([s.url, Boolean(baseline.sources[s.url])]).toEqual([s.url, true]);
    expect(Object.keys(baseline.sources).length).toBe(sources.length);
  });
});

describe("reading a page's own date", () => {
  it("reads NIH's and FDA's", () => {
    expect(stampOf('', '<p><strong>Updated:</strong> <span id="ctl00_cphMain_ctlfs_lblUpdatedDate">November 8, 2022</span></p>')).toEqual({ stamp: 'November 8, 2022', how: 'date' });
    expect(stampOf('', '<h2>Content current as of:</h2>\n<p><time datetime="2023-02-22T15:10:00Z">02/22/2023</time></p>')).toEqual({ stamp: '02/22/2023', how: 'date' });
  });
  it("uses the server's date for a file, or a fingerprint of the file when there is none", () => {
    expect(stampOf('', Buffer.from('%PDF'), { 'last-modified': 'Fri, 01 Aug 2025 14:50:31 GMT' })).toEqual({ stamp: '2025-08-01', how: 'date' });
    const print = stampOf('', Buffer.from('%PDF one'), {});
    expect(print.how).toBe('fingerprint');
    expect(stampOf('', Buffer.from('%PDF two'), {}).stamp).not.toBe(print.stamp);
  });
  it('gives nothing for a page with no date', () => {
    expect(stampOf('', '<html><body>No date here</body></html>')).toBe(null);
  });
});

describe('telling what has changed', () => {
  const list = [
    { url: 'https://ods.od.nih.gov/a', title: 'A', backs: ['vitamin-a'], rules: false },
    { url: 'https://ods.od.nih.gov/b', title: 'B', backs: [], rules: true },
    { url: 'https://ods.od.nih.gov/c', title: 'C', backs: ['zinc'], rules: false },
    { url: 'https://ods.od.nih.gov/d', title: 'D', backs: ['iron'], rules: false },
  ];
  const record = { sources: { 'https://ods.od.nih.gov/a': { stamp: 'March 10, 2025' }, 'https://ods.od.nih.gov/b': { stamp: '02/22/2023' }, 'https://ods.od.nih.gov/c': { stamp: 'October 4, 2022' } } };
  const seen = { 'https://ods.od.nih.gov/a': { stamp: 'March 10, 2025', how: 'date' }, 'https://ods.od.nih.gov/b': { stamp: '01/05/2027', how: 'date' }, 'https://ods.od.nih.gov/c': { unread: 'answered 403' }, 'https://ods.od.nih.gov/d': { stamp: 'August 17, 2023', how: 'date' } };
  const result = compare(list, seen, record);
  it('sorts each page into the same, changed, unread or not yet on record', () => {
    expect(result.same).toBe(1);
    expect(result.changed).toEqual([{ title: 'B', url: 'https://ods.od.nih.gov/b', backs: [], rules: true, was: '02/22/2023', now: '01/05/2027', how: 'date' }]);
    expect(result.unread.map((u) => [u.title, u.why])).toEqual([['C', 'answered 403']]);
    expect(result.fresh.map((f) => f.title)).toEqual(['D']);
  });
  it('never counts a page it could not read as changed', () => {
    expect(result.changed.some((c) => c.title === 'C')).toBe(false);
  });
  it('writes the report for the app and in words', async () => {
    const file = dataFile(result, '2027-01-03', 4);
    expect(file).toContain('"ran": "2027-01-03"');
    expect(file).toContain('"was": "02/22/2023"');
    const words = reportFile(result, '2027-01-03', 4);
    expect(words).toContain('1 read the same as when they were checked, 1 have changed, 1 could not be read, 1 are new');
    expect(words).toContain('[B](https://ods.od.nih.gov/b): was "02/22/2023", now "01/05/2027". Backs the scoring rules and limits.');
    expect(words).toContain('--baseline');
  });
});

describe('what the app shows', () => {
  it('has the last look on record, in the shape the page reads', () => {
    expect(WATCH.ran).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(WATCH.looked).toBe(WATCH.same + WATCH.changed.length + WATCH.unread.length);
    expect(Array.isArray(WATCH.changed) && Array.isArray(WATCH.unread)).toBe(true);
  });
  it('marks a write-up whose source has changed, and no other', () => {
    const watch = { changed: [{ title: 'NIH vitamin D fact sheet', url: 'u', was: 'November 8, 2022', now: 'January 5, 2027', backs: ['vitamin-d'] }] };
    expect(changedSourcesFor('vitamin-d', watch).map((s) => s.now)).toEqual(['January 5, 2027']);
    expect(changedSourcesFor('zinc', watch)).toEqual([]);
    expect(changedSourcesFor('zinc', undefined)).toEqual([]);
  });
  it('says when the monthly look has stopped running', () => {
    expect(watchIsLate('2026-12-26', new Date('2027-01-20T00:00:00Z'))).toBe(false);
    expect(watchIsLate('2026-12-26', new Date('2027-03-01T00:00:00Z'))).toBe(true);
    expect(watchIsLate('nonsense')).toBe(true);
    expect(dayWords('2026-12-26')).toBe('26 Dec 2026');
  });
});
