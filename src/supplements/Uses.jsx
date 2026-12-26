// The "what it is used for" write-ups: the short card on a product page, the full page for one
// ingredient, and the list of them all. The wording comes from docs/supplements-uses.md.
import { useEffect, useState } from 'preact/hooks';
import { TopBar, Spinner } from '../ui.jsx';
import { go } from '../store.jsx';
import { loadUses, firstSentence, checkedWords, isStale, shortTitle, inSentence, changedSourcesFor } from './uses.js';
import { WATCH } from './watch-data.js';
import './supplements.css';

const FINDINGS = {
  proven: { label: 'Proven to help', mark: '✓' },
  may: { label: 'May help', mark: '~' },
  not: { label: 'Tested, did not help', mark: '–' },
  unclear: { label: 'Not yet clear', mark: '?' },
};
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** The write-ups, once they have loaded: a Map by id, or null while loading. */
export function useUses() {
  const [uses, setUses] = useState(null);
  useEffect(() => {
    let live = true;
    loadUses().then((map) => { if (live) setUses(map); }).catch(() => { if (live) setUses(new Map()); });
    return () => { live = false; };
  }, []);
  return uses;
}

/** The month a write-up was checked. Amber once it is over a year old, or once one of its source pages has changed since. */
function Checked({ checked, id }) {
  const behind = id ? changedSourcesFor(id, WATCH).length > 0 : false;
  const stale = isStale(checked) || behind;
  return <span class={`s-checked${stale ? ' s-stale' : ''}`}>Checked {checkedWords(checked)}{behind ? ' · source updated since' : ''}</span>;
}

function Finding({ kind, text, full }) {
  const f = FINDINGS[kind];
  return (
    <li class={`s-find s-${kind}`}>
      <span class="s-mark" aria-hidden="true">{f.mark}</span>
      <span><b>{f.label}:</b> {full ? text : firstSentence(text)}</span>
    </li>
  );
}

/** The short card under the score. It never shows "the idea": a reason is not a result. */
export function UseCard({ use }) {
  const open = () => go(`/supplement-use/${use.id}`);
  return (
    <div class="card s-use">
      <div class="s-use-head"><span class="s-cap">What it is used for</span><Checked checked={use.checked} id={use.id} /></div>
      <p class="s-what"><b>{shortTitle(use.title)}.</b> {use.what || use.tested}</p>
      {use.findings.length > 0 && <ul class="s-finds">{use.findings.slice(0, 3).map((f) => <Finding {...f} />)}</ul>}
      {use.short && !use.what && <p class="small muted" style={{ margin: '0 0 6px' }}>What testing showed, as NIH sums it up.</p>}
      <button class="s-more" onClick={open}>Read more about {inSentence(use.title)} ›</button>
    </div>
  );
}

/** Text with its links: "[NIH fact sheet](https://…)" becomes a link that opens outside the app. */
function Linked({ text }) {
  const parts = String(text).split(/(\[[^\]]+\]\([^)]+\))/g);
  return (
    <>{parts.map((part) => {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      return link ? <a href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a> : part;
    })}</>
  );
}

export function UsePage({ id }) {
  const uses = useUses();
  if (!uses) return <div class="screen"><TopBar title="About" /><Spinner label="Opening…" /></div>;
  const use = uses.get(id);
  if (!use) return <div class="screen"><TopBar title="About" /><div class="card"><p style={{ margin: 0 }}>There is no write-up for this yet.</p></div></div>;
  const stale = isStale(use.checked);
  return (
    <div class="screen">
      <TopBar title={`About ${inSentence(use.title)}`} />
      {stale && <div class="banner quiet">This write-up has not been checked for over a year. Newer research may have changed the picture.</div>}
      {changedSourcesFor(use.id, WATCH).map((source) => (
        <div class="banner quiet">A source of this write-up has been updated since it was checked: {source.title} (was {source.was}, now {source.now}). What is written here may be behind it.</div>
      ))}
      <div class="card s-page">
        <div class="s-use-head"><span class="s-cap">{use.what ? 'What it is' : 'The idea'}</span><Checked checked={use.checked} id={use.id} /></div>
        {use.what && <p>{use.what}</p>}
        {use.body && <><h2 class="s-cap">In your body</h2><p>{use.body}</p></>}
        {use.idea && (
          <>
            {use.what && <h2 class="s-cap">The idea, and what testing showed</h2>}
            <p>{use.idea}</p>
            {use.tested && <><h2 class="s-cap">What testing showed</h2><p>{use.tested}</p></>}
            {!use.tested && <p class="small muted">A good reason to expect a benefit is not the same as a proven one. The findings below are what testing showed.</p>}
          </>
        )}
        {use.findings.length > 0 && (
          <>
            <h2 class="s-cap">What the research found</h2>
            <ul class="s-finds s-full">{use.findings.map((f) => <Finding {...f} full />)}</ul>
          </>
        )}
        {use.worth && <><h2 class="s-cap">Worth knowing</h2><p>{capital(use.worth)}</p></>}
        {use.amounts && <><h2 class="s-cap">How much</h2><p>{capital(use.amounts)}</p></>}
        <p class="small muted s-rule">Amounts are what the studies used and what official bodies publish. They are not a dose for you. This is about the ingredient, not any product, and it is not medical advice.</p>
        <h2 class="s-cap">Sources</h2>
        <p class="small s-sources"><Linked text={use.sources} /></p>
      </div>
    </div>
  );
}

/** Every write-up, by group. */
export function UseList() {
  const uses = useUses();
  if (!uses) return <div class="screen"><TopBar title="Ingredients" /><Spinner label="Opening…" /></div>;
  const groups = [];
  for (const use of uses.values()) {
    let group = groups.find((g) => g.name === use.group);
    if (!group) groups.push(group = { name: use.group, uses: [] });
    group.uses.push(use);
  }
  return (
    <div class="screen">
      <TopBar title="Ingredients" />
      <p class="muted" style={{ marginTop: 0 }}>What each ingredient is, and what research found when it was tested. About the ingredient, not any product. Not medical advice.</p>
      {groups.map((group) => (
        <>
          <h2 class="s-cap" style={{ margin: '16px 0 8px' }}>{group.name}</h2>
          <div class="card flush">
            {group.uses.map((use) => <button class="list-item s-row" onClick={() => go(`/supplement-use/${use.id}`)}><span class="grow">{shortTitle(use.title)}</span><span class="muted" aria-hidden="true">›</span></button>)}
          </div>
        </>
      ))}
    </div>
  );
}
