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
  else if (path === '/scan') screen = <Scan />;
  else if (path === '/history') screen = <History />;
  else if (path === '/settings') screen = <Settings />;
  else if (path === '/about') { screen = <About />; nav = false; }
  // The app opens on the search screen with its categories. The camera, and the phone's question
  // about using it, only come up when the Scan tab is chosen.
  else screen = <Search key={queryString} query={params.get('q') || ''} cat={params.get('cat') || ''} like={params.get('like') || ''} />;

  return (
    <>
      {screen}
      {nav && <Nav path={['/scan', '/history', '/settings'].includes(path) || path.startsWith('/product/') ? path : '/search'} />}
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
