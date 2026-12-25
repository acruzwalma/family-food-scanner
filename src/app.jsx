import { StoreProvider, useStore, useRoute } from './store.jsx';
import { Nav } from './ui.jsx';
import { Setup } from './screens/Setup.jsx';
import { Scan } from './screens/Scan.jsx';
import { Result } from './screens/Result.jsx';
import { Search } from './screens/Search.jsx';
import { Label } from './screens/Label.jsx';
import { History } from './screens/History.jsx';
import { Settings, About } from './screens/Settings.jsx';
import { useBeauty } from './beauty/state.js';
import { SectionSwitch, BeautyHome, Preview } from './beauty/Home.jsx';
import { BeautyResult } from './beauty/Result.jsx';
import { Find } from './beauty/Find.jsx';
import { BeautyLabel } from './beauty/Label.jsx';
import { BeautyList } from './beauty/List.jsx';

function Screens() {
  const { settings } = useStore();
  // The beauty section is off until the owner turns it on for a phone, with the address #/preview/beauty.
  const beauty = useBeauty();
  const route = useRoute();
  const [path, queryString = ''] = route.split('?');
  const params = new URLSearchParams(queryString);

  if (!settings.setupDone) return <Setup />;

  let screen;
  let nav = true;
  const product = path.match(/^\/product\/([\w-]+)$/);
  const label = path.match(/^\/label\/([\w-]+)$/);
  const beautyProduct = beauty.on && path.match(/^\/beauty\/([\w-]+)$/);
  const beautyLabel = beauty.on && path.match(/^\/beauty-label\/([\w-]+)$/);
  const find = beauty.on && path.match(/^\/find\/(\d+)$/);
  const beautyList = beauty.on && path.match(/^\/beauty-list\/([\w-]+)$/);
  const beautySearch = beauty.on && path === '/beauty-search' && (params.get('q') || '').trim();
  const preview = path.match(/^\/preview\/(beauty|off)$/);
  if (preview) { screen = <Preview key={preview[1]} on={preview[1] === 'beauty'} />; nav = false; }
  else if (beautyProduct) screen = <BeautyResult key={beautyProduct[1]} code={beautyProduct[1]} />;
  else if (beautyLabel) { screen = <BeautyLabel key={beautyLabel[1]} code={beautyLabel[1]} focus={params.get('focus') || ''} />; nav = false; }
  else if (find) { screen = <Find key={find[1]} code={find[1]} />; nav = false; }
  else if (beautyList) screen = <BeautyList key={beautyList[1]} kindId={beautyList[1]} from={params.get('from') || ''} />;
  else if (beautySearch) screen = <BeautyList key={beautySearch} query={beautySearch} />;
  else if (product) screen = <Result key={product[1]} code={product[1]} lead={params.get('lead') === 'protein' ? 'protein' : 'health'} />;
  else if (label) { screen = <Label key={label[1]} code={label[1]} />; nav = false; }
  else if (path === '/scan') screen = <Scan />;
  else if (path === '/history') screen = <History />;
  else if (path === '/settings') screen = <Settings />;
  else if (path === '/about') { screen = <About />; nav = false; }
  // The app opens on the search screen with its categories. The camera, and the phone's question
  // about using it, only come up when the Scan tab is chosen.
  else {
    const search = <Search key={queryString} query={params.get('q') || ''} cat={params.get('cat') || ''} like={params.get('like') || ''} />;
    // With the beauty section on, a switch sits above the home screen. The food screen under it is unchanged.
    screen = !beauty.on ? search : <><SectionSwitch section={beauty.section} />{beauty.section === 'beauty' ? <BeautyHome /> : search}</>;
  }

  return (
    <>
      {screen}
      {nav && <Nav path={['/scan', '/history', '/settings'].includes(path) || path.startsWith('/product/') || path.startsWith('/beauty/') ? path : '/search'} />}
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
