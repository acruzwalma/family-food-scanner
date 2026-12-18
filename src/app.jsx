import { StoreProvider, useStore, useRoute } from './store.jsx';
import { Nav } from './ui.jsx';
import { Setup } from './screens/Setup.jsx';
import { Scan } from './screens/Scan.jsx';
import { Result } from './screens/Result.jsx';
import { Search } from './screens/Search.jsx';
import { Label } from './screens/Label.jsx';
import { History } from './screens/History.jsx';
import { Settings, About } from './screens/Settings.jsx';

function Screens() {
  const { settings } = useStore();
  const route = useRoute();
  const [path, queryString = ''] = route.split('?');
  const params = new URLSearchParams(queryString);

  if (!settings.setupDone) return <Setup />;

  let screen;
  let nav = true;
  const product = path.match(/^\/product\/([\w-]+)$/);
  const label = path.match(/^\/label\/([\w-]+)$/);
  if (product) screen = <Result key={product[1]} code={product[1]} lead={params.get('lead') === 'protein' ? 'protein' : 'health'} />;
  else if (label) { screen = <Label key={label[1]} code={label[1]} />; nav = false; }
  else if (path === '/search') screen = <Search key={params.get('q') || ''} query={params.get('q') || ''} />;
  else if (path === '/history') screen = <History />;
  else if (path === '/settings') screen = <Settings />;
  else if (path === '/about') { screen = <About />; nav = false; }
  else screen = <Scan />;

  return (
    <>
      {screen}
      {nav && <Nav path={path === '/' ? '/scan' : path} />}
    </>
  );
}

export function App() {
  return (
    <StoreProvider>
      <Screens />
    </StoreProvider>
  );
}
