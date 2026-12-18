import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app.jsx';
import { load } from './lib/storage.js';
import './styles.css';

// Apply the saved theme before the first paint so the app never flashes the wrong colors.
const { theme } = load().settings;
document.documentElement.dataset.theme = theme.mode;
document.documentElement.dataset.accent = theme.accent;

render(<App />, document.getElementById('app'));
// Lets the app open without a connection and update itself quietly.
registerSW({ immediate: true });
