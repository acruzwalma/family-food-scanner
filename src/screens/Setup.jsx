import { useState } from 'preact/hooks';
import { useStore, go } from '../store.jsx';
import { AllergyEditor, PenaltyEditor, GutEditor } from '../prefs.jsx';

const STEPS = ['Welcome', 'Allergies', 'Optional score penalties', 'Gut comfort', 'All set'];

export function Setup() {
  const { settings, setSettings } = useStore();
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;

  const finish = () => {
    setSettings((s) => ({ ...s, setupDone: true }));
    go('/scan');
  };

  return (
    <div class="screen no-nav">
      <div class="steps" aria-hidden="true">{STEPS.map((_, i) => <i class={i <= step ? 'on' : ''} />)}</div>
      <p class="muted small">Step {step + 1} of {STEPS.length}</p>
      <h1>{STEPS[step]}</h1>

      {step === 0 && (
        <div class="stack" style={{ marginTop: 12 }}>
          <p>Scan a food's barcode to see how healthy it is on a scale of 0 to 100, based on how processed it is, how simple its ingredients are, and its nutrition.</p>
          <div class="banner warn">
            Always check the label for allergies
            <small>This app reads a volunteer-run database that can be incomplete or out of date. It will never tell you a food is safe.</small>
          </div>
          <p class="muted">The next few steps set up the app for you. Everything can be changed later in Settings, and your choices stay on this phone.</p>
        </div>
      )}
      {step === 1 && (
        <div style={{ marginTop: 12 }}>
          <p class="muted">Choose what the app should warn you about.</p>
          <div class="card"><AllergyEditor settings={settings} setSettings={setSettings} /></div>
        </div>
      )}
      {step === 2 && (
        <div style={{ marginTop: 12 }}>
          <p class="muted">The score uses only well-established evidence. These extra penalties cover topics where the science is still debated. Each is off unless you turn it on, and is marked "precautionary" when it applies.</p>
          <div class="card"><PenaltyEditor settings={settings} setSettings={setSettings} /></div>
        </div>
      )}
      {step === 3 && (
        <div style={{ marginTop: 12 }}>
          <p class="muted">An optional add-on that flags ingredients known to upset digestion. It is a guide to likely triggers, not a diagnosis.</p>
          <div class="card"><GutEditor settings={settings} setSettings={setSettings} /></div>
        </div>
      )}
      {step === 4 && (
        <div class="stack" style={{ marginTop: 12 }}>
          <p>You are ready to scan. Your phone will ask for permission to use the camera the first time.</p>
          <p class="muted">Tip: add this page to your home screen so it opens like an app.</p>
        </div>
      )}

      <div class="row" style={{ marginTop: 20 }}>
        {step > 0 && <button class="btn" onClick={() => setStep(step - 1)}>Back</button>}
        <button class="btn primary grow" onClick={() => (last ? finish() : setStep(step + 1))}>
          {last ? 'Start scanning' : 'Next'}
        </button>
      </div>
    </div>
  );
}
