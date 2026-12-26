// The screens of the two newer sections, beauty and supplements. Each section is one file that is
// fetched the first time it is needed (see lazy.jsx), so the food app's start-up carries neither.
// A new screen of either section is added to that section's screens.js and given a line here.
import { lazyScreen } from './lazy.jsx';
import { useBeauty } from './beauty/state.js';
import { useSupplements } from './supplements/state.js';

const beauty = () => import('./beauty/screens.js');
const supplements = () => import('./supplements/screens.js');

export const BeautyHome = lazyScreen(beauty, (m) => m.BeautyHome);
export const BeautyResult = lazyScreen(beauty, (m) => m.BeautyResult);
export const BeautyLabel = lazyScreen(beauty, (m) => m.BeautyLabel);
export const BeautyList = lazyScreen(beauty, (m) => m.BeautyList);
// Looks a scanned barcode up in each section that is on.
export const Find = lazyScreen(beauty, (m) => m.Find);

export const SupplementsHome = lazyScreen(supplements, (m) => m.SupplementsHome);
export const SupplementsPreview = lazyScreen(supplements, (m) => m.SupplementsPreview, { quiet: true });
export const SupplementResult = lazyScreen(supplements, (m) => m.SupplementResult);
export const SupplementLabel = lazyScreen(supplements, (m) => m.SupplementLabel);
export const SupplementList = lazyScreen(supplements, (m) => m.SupplementList);
export const SupplementAbout = lazyScreen(supplements, (m) => m.SupplementAbout);
export const SupplementCurrent = lazyScreen(supplements, (m) => m.SupplementCurrent);
export const UsePage = lazyScreen(supplements, (m) => m.UsePage);
export const UseList = lazyScreen(supplements, (m) => m.UseList);

// Each section's part of the Settings screen. With the section off, nothing is fetched at all.
const BeautySettingsPart = lazyScreen(beauty, (m) => m.BeautySettings, { quiet: true });
const SupplementsSettingsPart = lazyScreen(supplements, (m) => m.SupplementsSettings, { quiet: true });
export function BeautySettings() { return useBeauty().on ? <BeautySettingsPart /> : null; }
export function SupplementsSettings() { return useSupplements().on ? <SupplementsSettingsPart /> : null; }

/** Fetches the sections that are on for this phone ahead of time, so the first tap does not wait. */
export function preloadSections(beautyOn, supplementsOn) {
  if (beautyOn) BeautyHome.preload();
  if (supplementsOn) SupplementsHome.preload();
}
