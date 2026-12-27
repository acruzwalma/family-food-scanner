// Two pages reached from Settings: how the supplement score works, and how current the section's
// facts are. The first is written from the numbers in rules.js, so it cannot drift from the score.
import { useEffect, useState } from 'preact/hooks';
import { TopBar } from '../ui.jsx';
import { go } from '../store.jsx';
import { BANDS, POINTS, CEILINGS, SEALS, CHECKED, CAFFEINE_A_DAY, EGCG_LIMIT, NIACIN_DRUG_DOSE } from './rules.js';
import { FAR_OUT } from './suspect.js';
import { loadUses, checkedWords, isStale, watchIsLate, dayWords, shortTitle } from './uses.js';
import { WATCH } from './watch-data.js';
import './supplements.css';

const Line = ({ points, children }) => <li><span>{children}</span><b>{points}</b></li>;

export function SupplementAbout() {
  const band = (id) => BANDS.find((b) => b.id === id);
  return (
    <div class="screen no-nav">
      <TopBar title="The supplement score" />
      <div class="card s-about">
        <h2 class="s-cap">What it is</h2>
        <p>Every supplement starts at 100. Points come off for what its label shows. The number is the same on everyone's phone.</p>
        <p>{BANDS.map((b, i) => `${b.label} is ${b.min}${i === 0 ? ' and over' : ` to ${BANDS[i - 1].min - 1}`}`).join('; ')}.</p>
        <p><b>It rates the product in the bottle.</b> It does not say whether anyone should take it. A score of 100 means nothing of concern was found on the label. It is not a promise that the product is safe, that it works, or that the bottle holds what the label says.</p>

        <h2 class="s-cap">Ingredients regulators have acted against</h2>
        <ul class="s-points">
          <Line points={`fixed at ${POINTS.fixedAt}`}>An ingredient FDA has ruled is not lawful in supplements, such as DMAA or ephedra</Line>
          <Line points={`−${POINTS.warned}`}>An ingredient with an FDA safety warning. {band('good').label} at best</Line>
          <Line points={`−${POINTS.redYeastRice}`}>Red yeast rice, whose active amount labels do not give. {band('poor').label} at best</Line>
          <Line points={`−${POINTS.egcgOver}`}>Green tea extract at {EGCG_LIMIT} mg of EGCG a day or more, the EU's limit. {band('poor').label} at best</Line>
          <Line points={`−${POINTS.egcgUnstated}`}>Green tea extract as a main ingredient, with its EGCG not stated</Line>
        </ul>

        <h2 class="s-cap">The amount, against the upper limits</h2>
        <p>The daily amount is what the label directs at its most. It is set against the upper limits of the US and of the EU, for the age the label is for.</p>
        <ul class="s-points">
          <Line points={`−${POINTS.usFirst}`}>At or above a US upper limit. {band('good').label} at best. Each further nutrient: −{POINTS.usNext}</Line>
          <Line points={`−${POINTS.usDouble}`}>Twice a US limit or more. {band('poor').label} at best</Line>
          <Line points={`−${POINTS.usFourfold}`}>Four times a US limit or more. {band('bad').label}</Line>
          <Line points={`−${POINTS.euOnly}`}>Above the EU limit only, for {POINTS.euOnlyCounted} nutrients at most</Line>
          <Line points={`−${POINTS.comfort}`}>Above a limit set to avoid stomach upset or flushing: magnesium, vitamin C, iron, niacin. Twice it: −{POINTS.comfortDouble}</Line>
          <Line points={`−${POINTS.niacinDrugDose}`}>Niacin at {NIACIN_DRUG_DOSE} mg a day or more. Slow-release: −{POINTS.niacinSlowRelease}</Line>
          <Line points={`−${POINTS.trialHarm}`}>Vitamin E at 400 IU a day, or beta-carotene sold by itself: doses the US task force recommends against. {band('good').label} at best</Line>
        </ul>
        <p class="small muted">An eye formula at the doses tested in two large US trials is above the limits on purpose. Its points count at half.</p>

        <h2 class="s-cap">Openness</h2>
        <ul class="s-points">
          <Line points={`−${POINTS.blendMain}`}>The main ingredients are in a blend that hides their amounts. {band('good').label} at best</Line>
          <Line points={`−${POINTS.blendHidingFlagged}`}>A blend hides a stimulant or a flagged ingredient. {band('poor').label} at best</Line>
          <Line points={`−${POINTS.blendMinor}`}>A small side blend with hidden amounts</Line>
          <Line points={`−${POINTS.missingAmount}`}>Caffeine, or a fish oil's EPA and DHA, with no amount given</Line>
        </ul>

        <h2 class="s-cap">The kind of product</h2>
        <ul class="s-points">
          <Line points={`−${POINTS.riskyKind}`}>Sold for weight loss, muscle building, sexual enhancement or as a pre-workout, with no testing seal: the kinds with the worst record for hidden drugs and wrong labels. {band('good').label} at best</Line>
          <Line points={`−${POINTS.labelRecord}`}>Melatonin and "brain" products with no testing seal: kinds often far from their labels when tested</Line>
          <Line points={`−${POINTS.stimulant}`}>Yohimbe or bitter orange. {band('poor').label} at best</Line>
          <Line points={`−${POINTS.caffeine}`}>Caffeine at {CAFFEINE_A_DAY} mg a day or more</Line>
        </ul>

        <h2 class="s-cap">Smaller things</h2>
        <ul class="s-points">
          <Line points="−5">Magnesium oxide in a magnesium product, or iodine from kelp. Zinc oxide in a zinc product: −3</Line>
          <Line points={`−${POINTS.colour}`}>Titanium dioxide, or the colour Red No. 3</Line>
        </ul>

        <h2 class="s-cap">Testing seals</h2>
        <p>These are counted: {SEALS.map((s) => s.label).join(', ')}. A seal removes the points for the kind of product. "GMP", "third-party tested", "lab tested" and "made in USA" are not seals.</p>

        <h2 class="s-cap">Where the label comes from</h2>
        <p>From the NIH Dietary Supplement Label Database, a public record typed in from US labels, or from the label you photographed or typed yourself. Yours wins.</p>
        <p>The NIH record can be out of date, and now and then holds a slip, such as mg typed for mcg. A record with an amount {FAR_OUT.lasting} times an upper limit or more is not scored: the page says which figure is in doubt and lets you correct it from the bottle.</p>

        <h2 class="s-cap">What it is used for</h2>
        <p>The cards under the score say what research found about an ingredient, in a named group of people. They are about the ingredient, not the product, and they never change the score. Each shows the month it was last checked.</p>

        <h2 class="s-cap">Your settings</h2>
        <p>A child in the household and pregnancy add banners to a product's page. They do not change the number, and a banner never says a product is right for anyone.</p>

        <h2 class="s-cap">Lists</h2>
        <p>A list is in order of score. Many supplements score the same; a higher score means less of concern on the label, not that the product works better.</p>
        <button class="btn block" style={{ marginTop: '12px' }} onClick={() => go('/supplement-current')}>How current is this?</button>
        <p class="small muted s-promise">Not medical advice. The app is no substitute for a doctor or pharmacist.</p>
      </div>
    </div>
  );
}

function Row({ what, where, checked }) {
  const stale = isStale(checked);
  return (
    <div class="s-current-row">
      <div class="grow"><b>{what}</b><span class="muted small s-block">{where}</span></div>
      <span class={`s-checked${stale ? ' s-stale' : ''}`}>{checkedWords(checked)}</span>
    </div>
  );
}

/** What the monthly look at the source pages found. */
function Sources({ titles }) {
  const late = watchIsLate(WATCH.ran);
  const what = (source) => [source.rules ? 'the scoring rules and limits' : '', ...(source.backs || []).map((id) => `the write-up on ${(titles && titles[id]) || id}`)].filter(Boolean).join(', ');
  return (
    <div class="card s-watch">
      <div class="s-use-head"><span class="s-cap">The source pages</span><span class={`s-checked${late ? ' s-stale' : ''}`}>Looked at {dayWords(WATCH.ran)}</span></div>
      <p>Once a month the app's home on GitHub looks at the {WATCH.looked} pages at NIH, FDA and the EU's food safety agency that the section rests on, and notes which have been updated since they were checked.</p>
      {late && <p class="s-late"><b>The monthly look has not run for over six weeks.</b> The dates on this page may be older than they seem.</p>}
      {WATCH.changed.length === 0 && <p><b>None of them has changed</b> since it was checked.</p>}
      {WATCH.changed.length > 0 && (
        <>
          <p><b>{WATCH.changed.length} {WATCH.changed.length === 1 ? 'has' : 'have'} changed</b> since {WATCH.changed.length === 1 ? 'it was' : 'they were'} checked. What rests on {WATCH.changed.length === 1 ? 'it' : 'them'} may be behind:</p>
          <ul class="s-log">{WATCH.changed.map((source) => <li><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>: was {source.was}, now {source.now}. Behind {what(source)}.</li>)}</ul>
        </>
      )}
      {WATCH.unread.length > 0 && <p class="small muted">{WATCH.unread.length} {WATCH.unread.length === 1 ? 'page' : 'pages'} could not be read this time: {WATCH.unread.map((u) => u.title).slice(0, 6).join(', ')}{WATCH.unread.length > 6 ? ' and others' : ''}.</p>}
      <p class="small muted" style={{ marginBottom: 0 }}>It cannot notice a new study that none of these pages has taken up yet.</p>
    </div>
  );
}

export function SupplementCurrent() {
  const [dates, setDates] = useState(null); // the write-ups' dates and the catalogue's, once loaded
  useEffect(() => {
    let live = true;
    Promise.all([loadUses(), import('./catalogue-data.js')]).then(([uses, catalogue]) => {
      if (!live) return;
      const checked = [...uses.values()].map((use) => use.checked).sort();
      const titles = Object.fromEntries([...uses.values()].map((use) => [use.id, shortTitle(use.title)]));
      setDates({ oldest: checked[0], newest: checked[checked.length - 1], count: checked.length, catalogue: catalogue.CATALOGUE_MADE, products: catalogue.CATALOGUE.length, titles });
    }).catch(() => { if (live) setDates({}); });
    return () => { live = false; };
  }, []);
  return (
    <div class="screen no-nav">
      <TopBar title="How current is this?" />
      <p class="muted" style={{ marginTop: 0 }}>The month each part of the Supplements section was last checked against its sources. A date turns amber once it is more than a year old.</p>
      <div class="card flush s-current">
        <Row what="Upper limits" where="US: NIH fact sheets. EU: the food safety agency's summary of August 2025" checked={CHECKED} />
        <Row what="Daily Values" where="FDA's table for each age group" checked={CHECKED} />
        <Row what="Ingredients FDA has acted against" where="FDA's pages on supplement ingredients and its warnings" checked={CHECKED} />
        <Row what="EU rules on green tea extract and red yeast rice" where="EU regulations 2022/2340 and 2022/860" checked={CHECKED} />
        {dates && dates.oldest && <Row what={`The ${dates.count} write-ups on what ingredients are used for`} where={dates.oldest === dates.newest ? 'Each shows its own date' : `The oldest was checked in ${checkedWords(dates.oldest)}`} checked={dates.oldest} />}
        {dates && dates.catalogue && <Row what={`The ${dates.products} products behind the lists`} where="Their labels, as NIH held them when the lists were gathered" checked={dates.catalogue} />}
      </div>
      <Sources titles={dates && dates.titles} />
      <div class="card">
        <span class="s-cap">A product's own label</span>
        <p style={{ margin: '8px 0 0' }}>A scanned product is looked up at NIH each time, and its page says when NIH entered that label. A label over three years old, or one NIH marks as no longer sold, is pointed out so you can compare it with your bottle.</p>
      </div>
      <div class="card">
        <span class="s-cap">What has changed</span>
        <ul class="s-log">
          <li><b>December 2026.</b> First version: the limits, the Daily Values, FDA's and the EU's rules, the write-ups and the lists were all checked or gathered this month.</li>
        </ul>
        <p class="small muted" style={{ margin: '8px 0 0' }}>The monthly look only notices that a source page has changed. A write-up or a rule is brought up to date by hand, and its date changes then.</p>
      </div>
    </div>
  );
}
