import { useState } from 'preact/hooks';
import { useStore, go } from '../store.jsx';
import { AllergyEditor, PenaltyEditor, GutEditor, ThemeEditor } from '../prefs.jsx';
import { TopBar, Help } from '../ui.jsx';
import {
  WEIGHTS, NUTRITION, NUTRIENT_LINES, PORTION, VALUE, PROCESSING, VERDICTS, REASONS, SWEETENED_DRINK_SUGAR_SHARE, CARB_QUALITY, PANEL_CHECKS, ADDITIVES, ADDITIVE_PENALTY, OPTIONAL_PENALTIES, BANDS,
  PROTEIN_WEIGHTS, PROTEIN_SOURCES, PROTEIN_TIER_POINTS, COLLAGEN_CAP, DATA_CHECKS, SOURCE_COMPARE,
} from '../lib/rules.js';
import { CATEGORY_POOL, ALLERGY_FILL } from '../lib/categories.js';
import { SAME_PRODUCT } from '../lib/ranking.js';
import { exportCorrections, exportFileName, correctionsText, readCorrectionsFile, mergeCorrections } from '../lib/corrections.js';
import { BeautySettings, SupplementsSettings } from '../sections.jsx';
import { TryBeauty } from '../beauty/Switch.jsx';
import { ShowSupplements } from '../supplements/Switch.jsx';
import { useBeauty, saveBeauty } from '../beauty/state.js';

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
      <div class="helped">
        <span style={{ fontWeight: 600 }}>Your corrections</span>
        <Help label="About your corrections">Products you entered or fixed from a label. They are kept on this phone. A shared file holds the product details only, nothing about you.</Help>
      </div>
      {list.length === 0 ? (
        <p class="muted" style={{ margin: 0 }}>None yet. The pencil on a product page makes one.</p>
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
  // Beauty scans are in the History list too, while that section is on.
  const beauty = useBeauty();
  const beautyScans = beauty.on ? beauty.history.length : 0;
  const scans = history.length + beautyScans;
  return (
    <div class="screen">
      <div class="helped"><h1>Settings</h1><Help label="About settings">Saved on this phone only. Each person sets their own.</Help></div>

      <div class="helped section-head">
        <h2>Allergies</h2>
        <Help label="About the allergy settings"><p><b>Relaxed</b> warns when it is a listed ingredient.</p><p><b>Strict</b> also warns on "may contain traces" and whenever allergen data is missing.</p></Help>
      </div>
      <div class="card"><AllergyEditor settings={settings} setSettings={setSettings} compact /></div>

      <div class="helped section-head">
        <h2>Optional score penalties</h2>
        <Help label="About the optional penalties">Off unless you turn them on. Each takes a few points off products that contain it. The evidence on these is less settled than for the main score.</Help>
      </div>
      <div class="card"><PenaltyEditor settings={settings} setSettings={setSettings} compact /></div>

      <h2>Add-ons</h2>
      <div class="card"><GutEditor settings={settings} setSettings={setSettings} compact /></div>

      <BeautySettings />
      <SupplementsSettings />

      <details class="fold more-settings">
        <summary><span>More <small>· theme, corrections, history, how scores work, new sections</small></span></summary>
        <div class="fold-body stack">
      <button class="btn block" onClick={() => go('/about')}>How the scores work</button>
      <div class="card"><ThemeEditor settings={settings} setSettings={setSettings} compact /></div>
      <Corrections />
      <TryBeauty />
      <ShowSupplements />
      <div class="card">
        {confirming ? (
          <div class="stack">
            <p>Remove all {scans} scans from this phone?</p>
            <div class="row">
              <button class="btn grow" onClick={() => setConfirming(false)}>Cancel</button>
              <button class="btn grow" style={{ borderColor: 'var(--bad)', color: 'var(--bad)' }} onClick={() => { clearHistory(); if (beautyScans) saveBeauty({ history: [] }); setConfirming(false); }}>Clear history</button>
            </div>
          </div>
        ) : (
          <button class="btn block" disabled={scans === 0} onClick={() => setConfirming(true)}>
            {scans === 0 ? 'History is empty' : `Clear history (${scans})`}
          </button>
        )}
      </div>

        </div>
      </details>
      <p class="center small muted" style={{ marginTop: '14px' }}>Food data from Open Food Facts. Always check the label for allergies.</p>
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
          <tr><td>Nutrition</td><td>{WEIGHTS.nutrition}</td><td>Low sugar, sodium and saturated fat, and plenty of fiber and protein for the calories</td></tr>
          <tr><td>Processing</td><td>{WEIGHTS.processing}</td><td>A whole food with nothing industrial added</td></tr>
          <tr><td>Additives</td><td>{WEIGHTS.additives}</td><td>No additives from the lists below</td></tr>
        </table>
        <p class="small muted" style={{ margin: '10px 0 0' }}>
          {BANDS.map((b) => `${b.min}+ ${b.label}`).join(' · ')}
        </p>
        <ul class="small muted" style={{ margin: '10px 0 0', paddingLeft: '18px' }}>
          <li>How many ingredients a food has is not scored, only what they are. A soup or pizza made of twenty ordinary foods loses nothing for the length of its list.</li>
          <li>A score compares a food with other foods, and a drink with other drinks. Drinks are measured against water, so a drink's score and a food's score are not on the same footing.</li>
        </ul>
      </div>

      <h2>Reading a product's score</h2>
      <div class="card">
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>
          <li><b>Why it scores:</b> the biggest reasons, in plain words. A score of {REASONS.good} or more (Good and up) leads with up to {REASONS.lead} things that earned it the most points, then up to {REASONS.other} that cost it most. A lower score is the reverse. "High in" is only said of an amount at or past the high line.</li>
          <li><b>Each part</b> shows its points, a one-line verdict and a bar. Tap it for the detail.</li>
          <li><b>Processing</b> is a sum: where the food starts, what each industrial ingredient takes off, and what is left. Its verdict is Whole food with all {PROCESSING.whole} points, Lightly processed from {VERDICTS.processing.light}, Processed from {VERDICTS.processing.processed}, and Heavily processed below that.</li>
          <li><b>Nutrition</b> is Good when it earns at least {Math.round(VERDICTS.nutrition.good * 100)}% of its points, Mixed from {Math.round(VERDICTS.nutrition.mixed * 100)}%, and Poor below that.</li>
          <li><b>Each nutrition row</b> shows the amount, where it falls between its two lines, and the points it earned. A row is Good with at least {Math.round(VERDICTS.row.good * 100)}% of its points, Fair from {Math.round(VERDICTS.row.fair * 100)}%, and Poor below that.</li>
          <li>Row points are rounded so that they add up to the heading above them, so a row can be half a point away from its exact value.</li>
          <li>Amounts under "To limit" are per 100 g for a food, per 100 ml for a drink, and per 100 ml as mixed for a powder.</li>
        </ul>
      </div>

      <h2>Processing</h2>
      <div class="card">
        <table class="plain">
          <tr><th>Starting point</th><th>Points</th></tr>
          <tr><td>Whole food: nothing added, nothing refined</td><td>{PROCESSING.whole}</td></tr>
          <tr><td>Processed: salt, sugar or oil added, a cooking ingredient, or made mainly from a refined grain such as white flour or white rice</td><td>{PROCESSING.processed}</td></tr>
        </table>
        <table class="plain" style={{ marginTop: '10px' }}>
          <tr><th>Then, for each</th><th>Points</th></tr>
          <tr><td>Industrial ingredient: flavoring, color, sweetener, emulsifier, gum, modified starch, protein isolate, phosphate and the like</td><td>−{PROCESSING.perIndustrial}</td></tr>
          <tr><td>Ingredient taken out of an ordinary food: gluten, whey, added fiber, pectin, gelatin</td><td>−{PROCESSING.perMild}</td></tr>
        </table>
        <ul class="small muted" style={{ margin: '10px 0 0', paddingLeft: '18px' }}>
          <li>These are the kinds of ingredient the NOVA classification names as signs of ultra-processing. The database's own NOVA group is shown on each product for information, but it is not scored: it treats one flavoring the same as a dozen additives.</li>
          <li>Natural flavors and natural colors count, as they do in NOVA. Preservatives do not; the ones with known risks are under Additives.</li>
          <li>Added vitamins and minerals are not counted.</li>
          <li>The costs are this app's own choice, not a published standard.</li>
        </ul>
      </div>

      <h2>Nutrition: what to limit ({NUTRITION.limit} points)</h2>
      <div class="card">
        <table class="plain">
          <tr><th>Per 100 g</th><th>Points</th><th>In a drink</th><th>Full at</th><th>Zero at</th></tr>
          <tr><td>Sugar</td><td>{NUTRIENT_LINES.sugar.points}</td><td>{NUTRIENT_LINES.sugar.drinkPoints}</td><td>{NUTRIENT_LINES.sugar.low} g</td><td>{NUTRIENT_LINES.sugar.high} g</td></tr>
          <tr><td>Sodium</td><td>{NUTRIENT_LINES.sodium.points}</td><td>{NUTRIENT_LINES.sodium.drinkPoints}</td><td>{NUTRIENT_LINES.sodium.low} mg</td><td>{NUTRIENT_LINES.sodium.high} mg</td></tr>
          <tr><td>Saturated fat</td><td>{NUTRIENT_LINES.satFat.points}</td><td>{NUTRIENT_LINES.satFat.drinkPoints}</td><td>{NUTRIENT_LINES.satFat.low} g</td><td>{NUTRIENT_LINES.satFat.high} g</td></tr>
        </table>
        <ul class="small muted" style={{ margin: '10px 0 0', paddingLeft: '18px' }}>
          <li>Drinks use half of each line. Milk counts as a drink; condensed, evaporated and powdered milk and infant formula do not.</li>
          <li>A meal is eaten whole: when a serving is over {PORTION.over} g and holds more than {PORTION.sodiumMg} mg of sodium or {PORTION.satFat} g of saturated fat, that nutrient earns nothing.</li>
          <li>Sugar counts only when a sweetener or juice is in the ingredient list. When the label gives added sugar, that is the number used. If it says 0 while a sweetener is one of the first three ingredients and the food is sugary, all the sugar is counted and the entry is marked "Data in doubt".</li>
          <li>A drink sweetened without sugar earns at most {Math.round(SWEETENED_DRINK_SUGAR_SHARE * 100)}% of the sugar points. The evidence on such sweeteners is uncertain, so they are neither waved through nor treated like sugar.</li>
          <li>Drink labels often leave numbers out. Sugar cannot exceed total carbohydrate and saturated fat cannot exceed total fat, so a near-zero total settles either.</li>
          <li>Nuts, seeds, their butters and olive oil are exempt from the saturated fat penalty.</li>
          <li>Powders are scored as mixed, not as dry powder.</li>
          <li>The lines are those of the UK front-of-pack traffic-light scheme.</li>
        </ul>
      </div>

      <h2>Nutrition: what the food gives ({NUTRITION.value} points)</h2>
      <div class="card">
        <table class="plain">
          <tr><th>For the calories</th><th>Points</th><th>Grain food</th><th>Full at</th></tr>
          <tr><td>Fiber</td><td>{VALUE.fiber}</td><td>{VALUE.grain.fiber}</td><td>{VALUE.fiberFull} g per 100 kcal</td></tr>
          <tr><td>Protein</td><td>{VALUE.protein}</td><td>{VALUE.grain.protein}</td><td>{VALUE.proteinFull} g per 100 kcal</td></tr>
          <tr><td>Calories per 100 g</td><td>{VALUE.density}</td><td>{VALUE.grain.density}</td><td>{VALUE.densityLow} or fewer; none at {VALUE.densityHigh}</td></tr>
        </table>
        <ul class="small muted" style={{ margin: '10px 0 0', paddingLeft: '18px' }}>
          <li>Counting per calorie is fair to dry and moist foods alike, but it flatters watery ones. So full marks also need {VALUE.servingFiber} g of fiber or {VALUE.servingProtein} g of protein in a serving, a tenth of the US daily value.</li>
          <li>For grain foods (bread, cereal, crackers, pasta) fiber is judged against the carbohydrate: {CARB_QUALITY.full} g of fiber for every 10 g, the ratio in whole wheat, earns full points and {CARB_QUALITY.none} g or less earns none. A grain food here gets at least half its calories from carbohydrate and has a grain among its first {CARB_QUALITY.mainIngredients} ingredients.</li>
          <li>The amount of carbohydrate itself is shown but never scored: oats, beans and fruit are high in it.</li>
          <li>Calories per 100 g only count against foods with something added. Plain foods, nuts, seeds and olive oil are exempt: oats, rice and almonds are dense too.</li>
          <li>A drink is measured against water. With no calories and no sweetener it earns every value point; with no calories but sweetened it earns none; with calories, the protein it gives for them decides.</li>
          <li>Vitamins and minerals are not counted. The database does not list them reliably, and counting them would reward sugary foods with vitamins added.</li>
          <li>The fiber line is the usual 14 g per 1,000 kcal. The other lines and the points are this app's own choice, not a published standard.</li>
        </ul>
      </div>

      <h2>Additives</h2>
      <div class="card">
        <p><b>Documented risk, −{ADDITIVE_PENALTY.A} each</b></p>
        <ul class="small" style={{ marginTop: 0, paddingLeft: '18px' }}>{tier('A').map((a) => <li>{a.name}{a.cap ? ` (also limits the score to ${a.cap})` : ''}</li>)}</ul>
        <p><b>Moderate concern, −{ADDITIVE_PENALTY.B} each</b></p>
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>{tier('B').map((a) => <li>{a.name}</li>)}</ul>
      </div>

      <h2>Optional penalties</h2>
      <div class="card">
        <p class="small muted">Precautionary. Each applies only if you turn it on in Settings.</p>
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>{OPTIONAL_PENALTIES.map((p) => <li><b>{p.label}</b> −{p.points}: {p.blurb}</li>)}</ul>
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
        <ul class="small muted" style={{ margin: '10px 0 0', paddingLeft: '18px' }}>
          <li>Density earns nothing at 30% of calories or less. Added sugar earns nothing at 10 g or more per serving. Each extra in the formula (sweetener, flavor, gum or emulsifier, filler, added oil, color) lowers the clean-formula points.</li>
          <li>Quality: soy or a blend of plant proteins earns {PROTEIN_TIER_POINTS[2]}; a single plant protein earns {PROTEIN_TIER_POINTS[3]}; collagen earns {PROTEIN_TIER_POINTS[4]} and limits the rating to {COLLAGEN_CAP}.</li>
          <li>Leucine is estimated from the protein source: {PROTEIN_SOURCES.filter((s) => s.leucine).map((s) => `${s.label.toLowerCase()} ${s.leucine}%`).join(', ')}.</li>
          <li>Sources: ISSN position stand on protein (2017); Gorissen 2018; Mathai 2017; Reid-McCann 2025; Oikawa 2020.</li>
        </ul>
      </div>

      <h2>Data checks</h2>
      <div class="card">
        <p class="small muted">A product is marked "Data in doubt" when its database entry looks wrong. This never changes a score. It tells you to go by the package.</p>
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>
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
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>
          <li>A typed search ranks the 50 most-scanned US products that match. A category ranks its {CATEGORY_POOL} most-scanned US products.</li>
          <li>Only products with complete data that passes the data checks are ranked against each other. A score marked "Estimated" or "Data in doubt" rests on partial or doubtful data and often reads too high, so those products are listed separately, in a section below the ranked list that opens on a tap.</li>
          <li>The database holds one entry for each box size or pack of a product. Entries from one brand with the same name, and scores within {SAME_PRODUCT.within} points of each other, are shown as one line: the most-scanned entry, with a note of how many more there are. Names that differ only in word order or in filler words such as "cereal" or "original" count as the same when the ingredient lists match too. Flavors and varieties are never merged.</li>
          <li>With an allergy switched on, products that contain it are left out of the ranking and listed separately underneath. In strict mode, so are products that may contain it or have no ingredient data. What stays carries no warning in the data, which is not a promise that it is free of the allergen. The "Leave out my allergens" button puts them back.</li>
          <li>Where that would rank fewer than {ALLERGY_FILL.below} products, as with bread and gluten, the list is topped up with up to {ALLERGY_FILL.add} more from further down the category. The database is asked for products that do not declare the allergen, and each one is checked again here against its ingredient list. One with no ingredient list is not brought in, since it cannot be checked.</li>
          <li>If an entry is wrong, open the product and tap the pencil at the top. Your correction is kept on your phone and used in lists from then on.</li>
          <li>Categories come from the database, which files some products under the wrong one. The app leaves out those that are clearly something else, such as a pizza sauce under pizza or a protein powder under protein bars. A few still slip through.</li>
        </ul>
      </div>

      <h2>Two sources</h2>
      <div class="card">
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>
          <li>A barcode is looked up in Open Food Facts and, when the app has been given a USDA key, in USDA FoodData Central, whose labels come from manufacturers. Search uses Open Food Facts only.</li>
          <li>When both have the product, the scores come from the entry that has an ingredient list and nutrition facts and passes the data checks. When both do, the manufacturer's record from USDA is used, unless it is more than {DATA_CHECKS.staleYears} years old and the other entry is newer.</li>
          <li>They count as disagreeing when a number differs by more than {Math.round(SOURCE_COMPARE.share * 100)}% (and more than rounding), when the ingredient lists share less than half their ingredients, or when the two would score {SOURCE_COMPARE.scoreGap} or more points apart.</li>
          <li>For allergies, an allergen is flagged when either source lists it.</li>
        </ul>
      </div>

      <h2>Adding or editing a label</h2>
      <div class="card">
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>
          <li>The pencil in the top corner of every product page opens the label editor. Where a product is flagged, or is not in the database, the same pencil appears as a large button.</li>
          <li>The editor is the same page whether a product is being added or edited: the product, Ingredients, Nutrition facts, with Save always in reach at the bottom. It opens on what is saved now.</li>
          <li>A "?" in a circle, here and on other screens, opens a short explanation. Tap it again, or anywhere else, to close it.</li>
          <li>Whether a product is rated as a protein drink, powder, bar or snack is set in the editor, on the line under its name.</li>
          <li>What you leave alone is saved exactly as it was, so changing one thing does not disturb the score in any other way.</li>
          <li>A picture of the product can be added or changed at any time, from the editor or from the empty picture on the product page. It is saved the moment you choose it and needs no other change.</li>
          <li>"Undo my changes" in the editor goes back to the database entry. Your picture of the product stays.</li>
        </ul>
      </div>

      <h2>Ingredients from a label photo</h2>
      <div class="card">
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>
          <li>A photo is read by the app as soon as it is taken. The phone's own reader is better still: the photo opens fitted to the screen and is enlarged by pinching (or with the + and − on it), so that the print can be pressed, selected, copied and then pasted with "Paste copied text". Pasting is optional.</li>
          <li>When there is copied text as well as the app's reading, the two are lined up word for word to build the list. The copied text wins wherever they disagree. The app's reading adds what the selection missed, such as a "Contains" line, and that is pointed out. Where the copied word is no real word and the app's is, the real one is used. Every place they differ is listed for you to check.</li>
          <li>A photo is read up to three ways and the best reading is kept: with the print separated from the background area by area, then the ordinary way, then from a copy with the lighting evened out.</li>
          <li>When the app is unsure of part of a reading (a whole line, or the words where a wrapper curves away), that part is marked <b>[?]</b> for you to fill in, and you cannot go on until each one is replaced or deleted. A reading it is sure of throughout is left unmarked.</li>
          <li>Each word is compared with about 3,500 words that ingredient lists are made of. A misread word is changed to a real one only when one is close: one or two letters off, fewer for short words. Every change is listed and can be undone. Words it does not know are pointed out and left as read.</li>
          <li>The photos you read, and a photo of the front if you add one, are kept with the product on this phone. They are not uploaded and are not part of "Share my corrections".</li>
        </ul>
      </div>

      <h2>Numbers from a label photo</h2>
      <div class="card">
        <p class="small" style={{ margin: '0 0 8px' }}>A photo of the Nutrition Facts panel can fill in the numbers. Every number is shown for you to check, and one is marked when:</p>
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>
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
        <ul class="small" style={{ margin: 0, paddingLeft: '18px' }}>
          <li>Data comes from Open Food Facts, which volunteers fill in, and from USDA when set up. Either can be wrong, incomplete or out of date.</li>
          <li>The app never says a food is safe for an allergy. Always read the label.</li>
          <li>Tree nuts are the ones US labels must declare: almond, Brazil nut, cashew, hazelnut, macadamia, pecan, pine nut, pistachio and walnut. Coconut, shea, chestnut and kola nut came off that list in 2025 and are not counted. A product the database files under "nuts" is still flagged, whatever the nut.</li>
          <li>Gut comfort is a guide to likely triggers, not a diagnosis.</li>
          <li>A score marked "Estimated" was worked out with some data missing.</li>
        </ul>
      </div>
    </div>
  );
}
