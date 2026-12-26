import { useEffect } from 'preact/hooks';
import { StoreProvider, useStore, useRoute } from './store.jsx';
import { Nav } from './ui.jsx';
import { Setup } from './screens/Setup.jsx';
import { Scan } from './screens/Scan.jsx';
import { Result } from './screens/Result.jsx';
import { Search } from './screens/Search.jsx';
import { Label } from './screens/Label.jsx';
import { History } from './screens/History.jsx';
import { Settings, About } from './screens/Settings.jsx';
import { useBeauty, sectionNow } from './beauty/state.js';
import { SectionSwitch, Preview } from './beauty/Switch.jsx';
import { useSupplements } from './supplements/state.js';
// The beauty and supplements screens are fetched when first needed, not when the app starts.
import {
  BeautyHome, BeautyResult, BeautyLabel, BeautyList, Find,
  SupplementsHome, SupplementsPreview, SupplementResult, SupplementLabel, SupplementList, SupplementAbout, SupplementCurrent, UsePage, UseList,
  preloadSections,
} from './sections.jsx';

function Screens() {
  const { settings } = useStore();
  // The beauty section is off until the owner turns it on for a phone, with the address #/preview/beauty.
  const beauty = useBeauty();
  // The supplements section is off in the same way, until the address #/preview/supplements.
  const supplements = useSupplements();
  const sections = beauty.on || supplements.on;
  // A section that is on for this phone is fetched once the app is up, so its first screen opens at once.
  useEffect(() => { preloadSections(beauty.on, supplements.on); }, [beauty.on, supplements.on]);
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
  const find = sections && path.match(/^\/find\/(\d+)$/);
  const beautyList = beauty.on && path.match(/^\/beauty-list\/([\w-]+)$/);
  const beautySearch = beauty.on && path === '/beauty-search' && (params.get('q') || '').trim();
  const supplement = supplements.on && path.match(/^\/supplement\/([\w-]+)$/);
  const supplementLabel = supplements.on && path.match(/^\/supplement-label\/([\w-]+)$/);
  const supplementList = supplements.on && path.match(/^\/supplement-list\/([\w-]+)$/);
  const supplementSearch = supplements.on && path === '/supplement-search' && (params.get('q') || '').trim();
  const supplementUse = supplements.on && path.match(/^\/supplement-use\/([\w-]+)$/);
  const preview = path.match(/^\/preview\/(beauty|off)$/);
  const supplementsPreview = path.match(/^\/preview\/(supplements|supplements-off|off)$/);
  if (preview || supplementsPreview) {
    // "off" turns both hidden sections off; each also has an address of its own.
    screen = <>{preview && <Preview key={preview[1]} on={preview[1] === 'beauty'} />}{supplementsPreview && <SupplementsPreview key={supplementsPreview[1]} on={supplementsPreview[1] === 'supplements'} />}</>;
    nav = false;
  }
  else if (supplement) screen = <SupplementResult key={supplement[1]} code={supplement[1]} />;
  else if (supplementLabel) { screen = <SupplementLabel key={supplementLabel[1]} code={supplementLabel[1]} />; nav = false; }
  else if (supplementList) screen = <SupplementList key={supplementList[1]} kindId={supplementList[1]} from={params.get('from') || ''} />;
  else if (supplementSearch) screen = <SupplementList key={supplementSearch} query={supplementSearch} />;
  else if (supplements.on && path === '/supplement-about') { screen = <SupplementAbout />; nav = false; }
  else if (supplements.on && path === '/supplement-current') { screen = <SupplementCurrent />; nav = false; }
  else if (supplementUse) { screen = <UsePage key={supplementUse[1]} id={supplementUse[1]} />; nav = false; }
  else if (supplements.on && path === '/supplement-uses') { screen = <UseList />; nav = false; }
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
    // With the beauty or supplements section on, a switch sits above the home screen. The food screen under it is unchanged.
    const section = sectionNow();
    const bar = <SectionSwitch section={section} />;
    // A section's home is fetched the first time; the switch waits for it, so the two appear together.
    screen = !sections ? search : section === 'beauty' ? <BeautyHome before={bar} /> : section === 'supplements' ? <SupplementsHome before={bar} /> : <>{bar}{search}</>;
  }

  return (
    <>
      {screen}
      {nav && <Nav path={['/scan', '/history', '/settings'].includes(path) || path.startsWith('/product/') || path.startsWith('/beauty/') || path.startsWith('/supplement/') ? path : '/search'} />}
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
