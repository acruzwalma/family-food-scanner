// Turns docs/supplements-uses.md, the "what it is used for" write-ups the owner approved, into
// src/supplements/uses-data.js, which the app shows. The document is the one place the wording and
// its sources are kept: change it there, then run `node scripts/build-supplement-uses.mjs`.
// A unit test fails when the two are out of step.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DOC = new URL('../docs/supplements-uses.md', import.meta.url);
const OUT = new URL('../src/supplements/uses-data.js', import.meta.url);

const KINDS = { 'Proven to help': 'proven', 'May help': 'may', 'Tested, did not help': 'not', 'Not yet clear': 'unclear' };
const slug = (title) => title.toLowerCase().replace(/\(.*?\)/g, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const flat = (text) => text.replace(/\s*\n\s*/g, ' ').replace(/\*\*/g, '').trim();

/** One write-up, from its block of the document. */
function writeUp(title, block, group) {
  const out = { id: slug(title), title, group, what: '', body: '', idea: '', findings: [], worth: '', amounts: '', sources: '' };
  // Blank lines separate paragraphs and bullets; a bullet runs on until the next blank line or bullet.
  const pieces = block.split(/\n\s*\n|\n(?=- \*\*)/).map((p) => p.trim()).filter(Boolean);
  for (const piece of pieces) {
    let m;
    if ((m = /^\*\*What (?:it is|they are)\.\*\*\s*([\s\S]*)$/.exec(piece))) out.what = flat(m[1]);
    else if ((m = /^\*\*In your body\.\*\*\s*([\s\S]*)$/.exec(piece))) out.body = flat(m[1]);
    else if ((m = /^\*\*The idea, and what testing showed\.\*\*\s*([\s\S]*)$/.exec(piece))) out.idea = flat(m[1]);
    else if ((m = /^- \*\*([^:*]+):\*\*\s*([\s\S]*)$/.exec(piece))) {
      const text = flat(m[2]);
      if (m[1] in KINDS) out.findings.push({ kind: KINDS[m[1]], text });
      else if (m[1] === 'Worth knowing') out.worth = text;
      else if (m[1] === 'Amounts') out.amounts = text;
      else throw new Error(`${title}: unknown heading "${m[1]}"`);
    } else if ((m = /^Sources?:\s*([\s\S]*)$/.exec(piece))) out.sources = m[1].replace(/\s*\n\s*/g, ' ').trim();
    else throw new Error(`${title}: cannot place this paragraph: ${piece.slice(0, 80)}`);
  }
  if (!out.what) throw new Error(`${title}: no "What it is"`);
  if (!out.sources) throw new Error(`${title}: no sources`);
  return out;
}

/** The NIH table of sports and weight-loss ingredients: one short write-up for each row. */
function tableRows(block) {
  const lines = block.split('\n').filter((l) => l.startsWith('|'));
  const sources = (/\nSources?:\s*([\s\S]*)$/.exec(block) || [])[1] || '';
  return lines.slice(2).map((line) => {
    const [title, idea, tested, worth] = line.split('|').slice(1, -1).map((c) => c.trim());
    return { id: slug(title), title, group: 'Sports and weight-loss ingredients', what: '', body: '', idea: `${idea}.`, tested: `${tested}.`, findings: [], worth: `${worth}.`, amounts: '', sources: sources.replace(/\s*\n\s*/g, ' ').trim(), short: true };
  });
}

export function build(markdown) {
  const written = (/Written\s+(\d+ \w+ \d{4})/.exec(markdown.replace(/\n/g, ' ')) || [])[1];
  if (!written) throw new Error('The document no longer says when it was written');
  const checked = new Date(`${written} UTC`).toISOString().slice(0, 7);
  const uses = [];
  const sections = markdown.split(/\n## /).slice(1);
  for (const section of sections) {
    const group = section.slice(0, section.indexOf('\n')).trim();
    if (group === 'Sports and weight-loss ingredients') { uses.push(...tableRows(section)); continue; }
    const blocks = section.split(/\n### /).slice(1);
    for (const block of blocks) {
      const title = block.slice(0, block.indexOf('\n')).trim();
      uses.push(writeUp(title, block.slice(block.indexOf('\n') + 1), group));
    }
  }
  const ids = new Set();
  for (const use of uses) {
    if (ids.has(use.id)) throw new Error(`Two write-ups are both called ${use.id}`);
    ids.add(use.id);
    use.checked = checked;
  }
  const head = '// Made by scripts/build-supplement-uses.mjs from docs/supplements-uses.md. Do not edit by hand:\n// change the document and run the script again.\n';
  return `${head}export const USES = ${JSON.stringify(uses, null, 1)};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = build(readFileSync(DOC, 'utf8'));
  writeFileSync(OUT, text);
  console.log(`Wrote ${OUT.pathname}: ${(text.match(/"id":/g) || []).length} write-ups`);
}
