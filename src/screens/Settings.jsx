import { useState } from 'preact/hooks';
import { useStore, go } from '../store.jsx';
import { AllergyEditor, PenaltyEditor, GutEditor, ThemeEditor } from '../prefs.jsx';
import { TopBar } from '../ui.jsx';
import {
  WEIGHTS, NUTRIENT_LINES, FIBER, CARB_QUALITY, PANEL_CHECKS, ADDITIVES, ADDITIVE_PENALTY, OPTIONAL_PENALTIES, BANDS,
  PROTEIN_WEIGHTS, PROTEIN_SOURCES, PROTEIN_TIER_POINTS, COLLAGEN_CAP, DATA_CHECKS, SOURCE_COMPARE,
} from '../lib/rules.js';
import { CATEGORY_POOL } from '../lib/categories.js';
import { exportCorrections, exportFileName, correctionsText, readCorrectionsFile, mergeCorrections } from '../lib/corrections.js';

/** Products entered or fixed from a label on this phone: see them, send them to someone, or bring some in. */
function Corrections() {
  const { custom, replaceCustom } = useStore();
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const list = Object.values(custom).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const say = (text, bad = false) => { setNote(text); setFailed(bad); };

  const file = () => {
    const data = exportCorrections(custom);
    return new File([JSON.stringify(data, null, 2)], exportFileName(), { type: 'application/json' });
  };
  const share = async () => {
    const f = file();
    // The phone's share sheet, where there is one: Messages, AirDrop, Mail, Save to Files.
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try {
        await navigator.share({ files: [f], title: 'Food scanner corrections' });
        return say('');
      } catch (e) {
        if (e && e.name === 'AbortError') return say('');
      }
    }
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return say(`Saved as ${f.name}.`);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(correctionsText(custom));
      say('Copied. Paste it into a message or an email.');
    } catch {
      say('Copying is not allowed here. Use "Share the file" instead.', true);
    }
  };
  const bringIn = async (e) => {
    const chosen = e.currentTarget.files && e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!chosen) return;
    const read = readCorrectionsFile(await chosen.text());
    if (!read.ok) return say(read.error, true);
    const merged = mergeCorrections(custom, read.corrections);
    replaceCustom(merged.custom);
    const parts = [
      merged.added ? `${merged.added} added` : '', merged.updated ? `${merged.updated} updated` : '',
      merged.kept ? `${merged.kept} already here and kept` : '', read.skipped ? `${read.skipped} could not be read` : '',
    ].filter(Boolean);
    return say(parts.length ? `Done: ${parts.join(', ')}.` : 'That file has no corrections in it.');
  };

  return (
    <div class="card stack">
      <p class="muted small" style={{ margin: 0 }}>
        Products you entered or fixed from a label. They are kept on this phone. A shared file holds the product details only, nothing about you.
      </p>
      {list.length === 0 ? (
        <p style={{ margin: 0 }}>None yet. Open a product and choose "Correct it from the label" to make one.</p>
      ) : (
        <>
          <ul class="plain-list">
            {list.map((p) => (
              <li><button class="linkish" onClick={() => go(`/product/${p.code}`)}>{[p.brand, p.name].filter(Boolean).join(' ') || p.code}</button> <span class="muted small">{p.corrects ? 'corrected' : 'added'}</span></li>
            ))}
          </ul>
          <button class="btn primary block" onClick={share}>Share the file ({list.length})</button>
          <button class="btn block" onClick={copy}>Copy as text</button>
        </>
      )}
      <label class="btn block">
        Bring in a corrections file
        <input type="file" accept="application/json,.json" onChange={bringIn} style={{ display: 'none' }} />
      </label>
      {note && <p class={failed ? 'error small' : 'small'} style={{ margin: 0 }} role="status">{note}</p>}
    </div>
  );
}

export function Settings() {
  const { settings, setSettings, history, clearHistory } = useStore();
  const [confirming, setConfirming] = useState(false);
  return (
    <div class="screen">
      <h1>Settings</h1>
      <p class="muted">Saved on this phone only.</p>

      <h2 style={{ marginTop: 16 }}>Allergies</h2>
      <div class="card"><AllergyEditor settings={settings} setSettings={setSettings} /></div>

      <h2>Optional score penalties</h2>
      <div class="card"><PenaltyEditor settings={settings} setSettings={setSettings} /></div>

      <h2>Add-ons</h2>
      <div class="card"><GutEditor settings={settings} setSettings={setSettings} /></div>

      <h2>Appearance</h2>
      <div class="card"><ThemeEditor settings={settings} setSettings={setSettings} /></div>

      <h2>History</h2>
      <div class="card">
        {confirming ? (
          <div class="stack">
            <p>Remove all {history.length} scans from this phone?</p>
            <div class="row">
              <button class="btn grow" onClick={() => setConfirming(false)}>Cancel</button>
              <button class="btn grow" style={{ borderColor: 'var(--bad)', color: 'var(--bad)' }} onClick={() => { clearHistory(); setConfirming(false); }}>Clear history</button>
            </div>
          </div>
        ) : (
          <button class="btn block" disabled={history.length === 0} onClick={() => setConfirming(true)}>
            {history.length === 0 ? 'History is empty' : `Clear history (${history.length})`}
          </button>
        )}
      </div>

      <h2>Your corrections</h2>
      <Corrections />

      <button class="btn block" onClick={() => go('/about')}>How the scores work</button>
      <p class="center small muted" style={{ marginTop: 14 }}>Food data from Open Food Facts. Always check the label for allergies.</p>
    </div>
  );
}

export function About() {
  const tier = (t) => ADDITIVES.filter((a) => a.tier === t);
  return (
    <div class="screen no-nav">
      <TopBar title="How the scores work" />

      <h2>Health score (0 to 100)</h2>
      <div class="card">
        <table class="plain">
          <tr><th>Part</th><th>Points</th><th>Full points for</th></tr>
          <tr><td>Processing</td><td>{WEIGHTS.processing}</td><td>Whole or minimally processed food (NOVA group 1). Ultra-processed foods earn 0 to 10.</td></tr>
          <tr><td>Nutrition</td><td>{WEIGHTS.nutrition}</td><td>Low sugar, sodium and saturated fat; high fiber</td></tr>
          <tr><td>Simplicity</td><td>{WEIGHTS.simplicity}</td><td>Three ingredients or fewer. Added vitamins and minerals are not counted.</td></tr>
          <tr><td>Additives</td><td>{WEIGHTS.additives}</td><td>No additives from the lists below</td></tr>
        </table>
        <p class="small muted" style={{ margin: '10px 0 0' }}>
          {BANDS.map((b) => `${b.min}+ ${b.label}`).join(' · ')}
        </p>
      </div>

      <h2>Nutrition lines (per 100 g)</h2>
      <div class="card">
        <table class="plain">
          <tr><th>Nutrient</th><th>Points</th><th>Full at</th><th>Zero at</th></tr>
          <tr><td>Sugar</td><td>{NUTRIENT_LINES.sugar.points}</td><td>{NUTRIENT_LINES.sugar.low} g</td><td>{NUTRIENT_LINES.sugar.high} g</td></tr>
          <tr><td>Sodium</td><td>{NUTRIENT_LINES.sodium.points}</td><td>{NUTRIENT_LINES.sodium.low} mg</td><td>{NUTRIENT_LINES.sodium.high} mg</td></tr>
          <tr><td>Saturated fat</td><td>{NUTRIENT_LINES.satFat.points}</td><td>{NUTRIENT_LINES.satFat.low} g</td><td>{NUTRIENT_LINES.satFat.high} g</td></tr>
          <tr><td>Fiber</td><td>{FIBER.points}</td><td>{FIBER.full} g or more</td><td>0 g</td></tr>
        </table>
        <ul class="small muted" style={{ margin: '10px 0 0', paddingLeft: 18 }}>
          <li>Drinks use half of each sugar, sodium and saturated fat line. Milk counts as a drink; condensed, evaporated and powdered milk and infant formula do not.</li>
          <li>Drink labels often leave numbers out. A drink that lists no fiber is counted as having none. A drink that lists no saturated fat gets full points for it when its total fat is {NUTRIENT_LINES.satFat.low / 2} g per 100 ml or less, since saturated fat cannot exceed total fat.</li>
          <li>Sugar counts only when a sweetener or juice is in the ingredient list. When the label gives added sugar, that is the number used. If it says 0 while a sweetener is one of the first three ingredients and the food is sugary, all the sugar is counted and the entry is marked "Data in doubt".</li>
          <li>The amount of carbohydrate is shown but never scored: oats, beans and fruit are high in it. What counts is its quality, which is added sugar and fiber.</li>
          <li>For grain foods (bread, cereal, crackers, pasta) the fiber is judged against the carbohydrate instead of per 100 g. {CARB_QUALITY.full} g of fiber for every 10 g of carbohydrate, the ratio in whole wheat, earns the full {FIBER.points} points; {CARB_QUALITY.none} g or less earns none. A grain food here means one that gets at least half its calories from carbohydrate and has a grain among its first {CARB_QUALITY.mainIngredients} ingredients. The rule comes from studies that compared products, not from studies of health outcomes, and it moves a score by {FIBER.points} points at most.</li>
          <li>Nuts, seeds, their butters and olive oil are exempt from the saturated fat penalty.</li>
          <li>Powders are scored as mixed, not as dry powder.</li>
        </ul>
      </div>

      <h2>Additives</h2>
      <div class="card">
        <p><b>Documented risk, −{ADDITIVE_PENALTY.A} each</b></p>
        <ul class="small" style={{ marginTop: 0, paddingLeft: 18 }}>{tier('A').map((a) => <li>{a.name}{a.cap ? ` (also limits the score to ${a.cap})` : ''}</li>)}</ul>
        <p><b>Moderate concern, −{ADDITIVE_PENALTY.B} each</b></p>
        <ul class="small" style={{ margin: 0, paddingLeft: 18 }}>{tier('B').map((a) => <li>{a.name}</li>)}</ul>
      </div>

      <h2>Optional penalties</h2>
      <div class="card">
        <p class="small muted">Precautionary. Each applies only if you turn it on in Settings.</p>
        <ul class="small" style={{ margin: 0, paddingLeft: 18 }}>{OPTIONAL_PENALTIES.map((p) => <li><b>{p.label}</b> −{p.points}: {p.blurb}</li>)}</ul>
      </div>

      <h2>Protein rating (0 to 100)</h2>
      <div class="card">
        <p class="small muted">Shown only on protein drinks, powders, bars and snacks, next to the health score. Bars and snacks are held to the same lines as drinks and powders, so most score lower on dose and density.</p>
        <table class="plain">
          <tr><th>Part</th><th>Points</th><th>Full points for</th></tr>
          <tr><td>Protein quality</td><td>{PROTEIN_WEIGHTS.quality}</td><td>Whey, milk protein, casein or egg</td></tr>
          <tr><td>Effective dose</td><td>{PROTEIN_WEIGHTS.dose}</td><td>20 g or more protein per serving</td></tr>
          <tr><td>Protein density</td><td>{PROTEIN_WEIGHTS.density}</td><td>70% or more of calories from protein</td></tr>
          <tr><td>Clean formula</td><td>{PROTEIN_WEIGHTS.clean}</td><td>No sweeteners, gums, flavors, fillers or added oils</td></tr>
          <tr><td>Added sugar</td><td>{PROTEIN_WEIGHTS.sugar}</td><td>1 g or less per serving</td></tr>
          <tr><td>Risky additives</td><td>{PROTEIN_WEIGHTS.additives}</td><td>None from the additive lists</td></tr>
        </table>
        <ul class="small muted" style={{ margin: '10px 0 0', paddingLeft: 18 }}>
          <li>Quality: soy or a blend of plant proteins earns {PROTEIN_TIER_POINTS[2]}; a single plant protein earns {PROTEIN_TIER_POINTS[3]}; collagen earns {PROTEIN_TIER_POINTS[4]} and limits the rating to {COLLAGEN_CAP}.</li>
          <li>Leucine is estimated from the protein source: {PROTEIN_SOURCES.filter((s) => s.leucine).map((s) => `${s.label.toLowerCase()} ${s.leucine}%`).join(', ')}.</li>
          <li>Sources: ISSN position stand on protein (2017); Gorissen 2018; Mathai 2017; Reid-McCann 2025; Oikawa 2020.</li>
        </ul>
      </div>

      <h2>Data checks</h2>
      <div class="card">
        <p class="small muted">A product is marked "Data in doubt" when its database entry looks wrong. This never changes a score. It tells you to go by the package.</p>
        <ul class="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Sugar higher than total carbohydrate, saturated fat higher than total fat, or added sugar higher than total sugar.</li>
          <li>Impossible amounts: more than 100 g of a nutrient per 100 g, more sodium than pure salt, more calories than pure fat, or fat, carbohydrate and protein adding up to more than {DATA_CHECKS.macroSumMax} g.</li>
          <li>Calories far from what the fat, carbohydrate and protein can supply (more than {Math.round((DATA_CHECKS.kcalHighFactor - 1) * 100)}% above, or less than half). The usual cause is per-serving amounts entered as per-100 g amounts. Alcohol, fiber and low-calorie sweeteners are allowed for.</li>
          <li>An ingredient list that repeats itself, which usually means several flavors in one entry.</li>
          <li>An ingredient list that contains nutrition-panel text or another language.</li>
          <li>An ingredient list that looks cut off: the product has {DATA_CHECKS.sodiumNeedsSourceMg} mg or more sodium per 100 g but nothing in the list that contains salt, or the name says a meat that the list never mentions.</li>
          <li>Ingredients or nutrition facts the database itself marks as incomplete or impossible.</li>
          <li>The date the entry was last edited is shown on every result. Entries older than {DATA_CHECKS.staleYears} years are pointed out.</li>
        </ul>
      </div>

      <h2>Search lists</h2>
      <div class="card">
        <ul class="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>A typed search ranks the 50 most-scanned US products that match. A category ranks its {CATEGORY_POOL} most-scanned US products.</li>
          <li>Only products with complete data that passes the data checks are ranked against each other. A score marked "Estimated" or "Data in doubt" rests on partial or doubtful data and often reads too high, so those products are listed separately, below the ranked list.</li>
          <li>If an entry is wrong, open the product and choose "Correct it from the label". Your correction is kept on your phone and used in lists from then on.</li>
          <li>Categories come from the database, which files some products under the wrong one. The app leaves out those that are clearly something else, such as a pizza sauce under pizza or a protein powder under protein bars. A few still slip through.</li>
        </ul>
      </div>

      <h2>Two sources</h2>
      <div class="card">
        <ul class="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>A barcode is looked up in Open Food Facts and, when the app has been given a USDA key, in USDA FoodData Central, whose labels come from manufacturers. Search uses Open Food Facts only.</li>
          <li>When both have the product, the scores come from the entry that has an ingredient list and nutrition facts and passes the data checks. When both do, the manufacturer's record from USDA is used, unless it is more than {DATA_CHECKS.staleYears} years old and the other entry is newer.</li>
          <li>They count as disagreeing when a number differs by more than {Math.round(SOURCE_COMPARE.share * 100)}% (and more than rounding), when the ingredient lists share less than half their ingredients, or when the two would score {SOURCE_COMPARE.scoreGap} or more points apart.</li>
          <li>For allergies, an allergen is flagged when either source lists it.</li>
        </ul>
      </div>

      <h2>Numbers from a label photo</h2>
      <div class="card">
        <p class="small" style={{ margin: '0 0 8px' }}>A photo of the Nutrition Facts panel can fill in the numbers. Every number is shown for you to check, and one is marked when:</p>
        <ul class="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>it does not match the % Daily Value printed beside it;</li>
          <li>a part is bigger than its whole, such as more sugar than carbohydrate;</li>
          <li>the calories do not match the fat, carbohydrate and protein;</li>
          <li>the photo was read twice, the second time sharpened, and the two readings differ;</li>
          <li>fewer than {PANEL_CHECKS.fewNumbers} numbers could be read, which means the photo was hard to read.</li>
        </ul>
        <p class="small muted" style={{ margin: '8px 0 0' }}>A number that passes these checks can still be wrong. Panels with two columns of numbers are read by their first column only.</p>
      </div>

      <h2>Limits</h2>
      <div class="card">
        <ul class="small" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Data comes from Open Food Facts, which volunteers fill in, and from USDA when set up. Either can be wrong, incomplete or out of date.</li>
          <li>The app never says a food is safe for an allergy. Always read the label.</li>
          <li>Gut comfort is a guide to likely triggers, not a diagnosis.</li>
          <li>A score marked "Estimated" was worked out with some data missing.</li>
        </ul>
      </div>
    </div>
  );
}
