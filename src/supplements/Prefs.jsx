// The person's own supplement settings: the ages of the children in the household, and pregnancy.
// They show banners on a product page. They never change the score.
// Used in Settings, and once on the Supplements home screen the first time it is opened.
import { Switch, Help } from '../ui.jsx';
import { go } from '../store.jsx';
import { useBeauty, saveBeauty } from '../beauty/state.js';
import { AGES } from './rules.js';
import { useSupplements, saveSupplements } from './state.js';
import './supplements.css';

/** The settings as the banners read them. Pregnancy is the one switch shared with the beauty section. */
export function useSupplementSettings() {
  const { settings } = useSupplements();
  const beauty = useBeauty();
  return { ages: settings.ages, pregnancy: Boolean(beauty.settings.pregnancy) };
}

export function SupplementPrefs() {
  const { settings } = useSupplements();
  const beauty = useBeauty();
  const tick = (id, on) => saveSupplements({ settings: { ...settings, ages: on ? [...new Set([...settings.ages, id])] : settings.ages.filter((a) => a !== id) } });
  return (
    <div class="card">
      <div class="helped">
        <span style={{ fontWeight: 600 }}>A child in the household</span>
        <Help label="About a child in the household"><p>Tick the age of each child. On a children's product, the page then says when an amount is above the upper limit for that age.</p><p>It also brings the notes on melatonin and iron to the top of the page: both are common causes of accidental poisoning in children.</p><p>Nothing is added to a product made for adults, apart from those two notes.</p></Help>
      </div>
      <div class="s-ages">
        {AGES.map((age) => (
          <label class="check-row"><input type="checkbox" checked={settings.ages.includes(age.id)} onChange={(e) => tick(age.id, e.currentTarget.checked)} /><span>{age.label}</span></label>
        ))}
      </div>
      <div class="switch-row">
        <div class="grow">
          <div class="helped"><span style={{ fontWeight: 600, flex: '1 1 0', minWidth: 0 }}>Pregnant or could become pregnant</span>
            <Help label="About the pregnancy setting"><p>The page then says when a product holds preformed vitamin A at or above the limit for pregnancy, vinpocetine, red yeast rice, green tea extract or herbal ingredients, and what a prenatal holds.</p><p>It is the same switch as the one for beauty products: turning it on here turns it on there.</p></Help>
          </div>
          <div class="muted small">Flags vitamin A at the pregnancy limit, a few ingredients, and herbs.{beauty.on ? ' Shared with Beauty.' : ''}</div>
        </div>
        <Switch label="Pregnant or could become pregnant" checked={Boolean(beauty.settings.pregnancy)} onChange={(on) => saveBeauty({ settings: { ...beauty.settings, pregnancy: on } })} />
      </div>
    </div>
  );
}

/** The Supplements part of the Settings screen. Nothing at all while the section is off for this phone. */
export function SupplementsSettings() {
  const { on } = useSupplements();
  if (!on) return null;
  return (
    <>
      <div class="helped section-head">
        <h2>Supplements</h2>
        <Help label="About the supplement settings">These show a banner on a supplement's page. They do not change the supplement score, so the same product shows the same score on everyone's phone. A banner never says a product is right for anyone.</Help>
      </div>
      <SupplementPrefs />
      <div class="stack tight" style={{ marginBottom: '12px' }}>
        <button class="btn block" onClick={() => go('/supplement-about')}>How the supplement score works</button>
        <button class="btn block" onClick={() => go('/supplement-current')}>How current is this?</button>
      </div>
      <p class="small muted" style={{ margin: '0 0 14px' }}>These stay on this phone. The app keeps no list of anyone's medicines or conditions.</p>
    </>
  );
}

/** Shown once, the first time the Supplements home screen is opened. */
export function SupplementsFirstTime() {
  const { setupDone } = useSupplements();
  if (setupDone) return null;
  return (
    <div class="s-first">
      <h2 style={{ margin: '0 0 2px' }}>Your household</h2>
      <p class="muted small" style={{ margin: '0 0 10px' }}>Turn on what applies. It adds a banner to a product's page and does not change its score. You can change it later in Settings.</p>
      <SupplementPrefs />
      <button class="btn primary block" onClick={() => saveSupplements({ setupDone: true })}>Done</button>
    </div>
  );
}
