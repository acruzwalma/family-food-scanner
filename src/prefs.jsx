// Preference editors shared by the first-time setup and the Settings screen.
import { Segmented, Switch, Help } from './ui.jsx';
import { ALLERGENS, OPTIONAL_PENALTIES, GUT_TRIGGERS } from './lib/rules.js';

const MODES = [
  { value: 'off', label: 'Off' },
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'strict', label: 'Strict' },
];

export function AllergyEditor({ settings, setSettings, compact = false }) {
  const set = (id, mode) => setSettings((s) => ({ ...s, allergies: { ...s.allergies, [id]: mode } }));
  return (
    <div class="stack">
      {Object.entries(ALLERGENS).map(([id, a]) => (
        <div>
          {compact ? (
            <div class="helped" style={{ marginBottom: '6px' }}><span style={{ fontWeight: 600 }}>{a.label}</span>{a.covers && <Help label={`What counts as ${a.label.toLowerCase()}`}>{a.covers}</Help>}</div>
          ) : (
            <>
              <div style={{ fontWeight: 600, marginBottom: a.covers ? '2px' : '6px' }}>{a.label}</div>
              {a.covers && <div class="muted small" style={{ marginBottom: '6px' }}>{a.covers}</div>}
            </>
          )}
          <Segmented label={a.label} value={settings.allergies[id]} options={MODES} onChange={(m) => set(id, m)} />
        </div>
      ))}
      {!compact && <p class="muted small" style={{ marginBottom: 0 }}>
        <b>Relaxed</b> warns when it is a listed ingredient. <b>Strict</b> also warns on "may contain traces" and whenever allergen data is missing.
      </p>}
    </div>
  );
}

export function PenaltyEditor({ settings, setSettings, compact = false }) {
  const set = (id, on) => setSettings((s) => ({ ...s, penalties: { ...s.penalties, [id]: on } }));
  return (
    <div>
      {OPTIONAL_PENALTIES.map((p) => (
        <div class="switch-row">
          <div class="grow">
            {compact ? (
              <div class="helped"><span style={{ fontWeight: 600 }}>{p.label} <span class="muted">−{p.points}</span></span><Help label={`About ${p.label}`}>{p.blurb}</Help></div>
            ) : (
              <>
                <div style={{ fontWeight: 600 }}>{p.label} <span class="muted">−{p.points}</span></div>
                <div class="muted small">{p.blurb}</div>
              </>
            )}
          </div>
          <Switch label={p.label} checked={settings.penalties[p.id]} onChange={(on) => set(p.id, on)} />
        </div>
      ))}
    </div>
  );
}

export function GutEditor({ settings, setSettings, compact = false }) {
  const gut = settings.gut;
  const setGut = (patch) => setSettings((s) => ({ ...s, gut: { ...s.gut, ...patch } }));
  const toggle = (id, on) => setGut({ triggers: on ? [...new Set([...gut.triggers, id])] : gut.triggers.filter((t) => t !== id) });
  return (
    <div>
      <div class="switch-row">
        <div class="grow">
          {compact ? (
            <div class="helped"><span style={{ fontWeight: 600 }}>Gut comfort rating</span><Help label="About the gut comfort rating">Rates each food Low, Moderate or High for common digestive triggers (FODMAPs).</Help></div>
          ) : (
            <>
              <div style={{ fontWeight: 600 }}>Gut comfort</div>
              <div class="muted small">Rates each food Low, Moderate or High for common digestive triggers (FODMAPs).</div>
            </>
          )}
        </div>
        <Switch label="Gut comfort" checked={gut.enabled} onChange={(on) => setGut({ enabled: on })} />
      </div>
      {gut.enabled && (
        <div style={{ paddingTop: '10px' }}>
          {compact ? (
            <div class="helped"><span style={{ fontWeight: 600 }}>Triggers you already know</span><Help label="About your triggers">Ticked items are always highlighted. Not sure? Leave them all unticked and you will still get the general rating.</Help></div>
          ) : (
            <>
              <div style={{ fontWeight: 600 }}>Triggers you already know</div>
              <p class="muted small">Ticked items are always highlighted. Not sure? Leave them all unticked and you will still get the general rating.</p>
            </>
          )}
          {GUT_TRIGGERS.map((t) => (compact ? (
            <div class="helped trigger-row">
              <label class="check-row">
                <input type="checkbox" checked={gut.triggers.includes(t.id)} onChange={(e) => toggle(t.id, e.currentTarget.checked)} />
                <span style={{ fontWeight: 600 }}>{t.label}</span>
              </label>
              <Help label={`Examples of ${t.label.toLowerCase()}`}>For example: {t.examples}.</Help>
            </div>
          ) : (
            <label class="check-row">
              <input type="checkbox" checked={gut.triggers.includes(t.id)} onChange={(e) => toggle(t.id, e.currentTarget.checked)} />
              <span><b style={{ fontWeight: 600 }}>{t.label}</b> <span class="muted small">{t.examples}</span></span>
            </label>
          )))}
        </div>
      )}
    </div>
  );
}

const ACCENTS = [
  { id: 'blue', color: '#0f6fde' },
  { id: 'purple', color: '#7445d6' },
  { id: 'teal', color: '#0a7f84' },
  { id: 'pink', color: '#c92a74' },
  { id: 'slate', color: '#475569' },
];

export function ThemeEditor({ settings, setSettings, compact = false }) {
  const setTheme = (patch) => setSettings((s) => ({ ...s, theme: { ...s.theme, ...patch } }));
  return (
    <div class="stack">
      <Segmented label="Appearance" value={settings.theme.mode} onChange={(mode) => setTheme({ mode })}
        options={[{ value: 'auto', label: 'Match phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
      <div>
        <div style={{ fontWeight: 600, marginBottom: '8px' }}>Accent color</div>
        <div class="swatches">
          {ACCENTS.map((a) => (
            <button type="button" class="swatch" style={{ background: a.color }} aria-label={a.id}
              aria-pressed={String(settings.theme.accent === a.id)} onClick={() => setTheme({ accent: a.id })} />
          ))}
        </div>
      </div>
      {!compact && <p class="muted small" style={{ marginBottom: 0 }}>Score colors and allergy warnings stay the same in every theme.</p>}
    </div>
  );
}
