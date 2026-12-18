// Open Food Facts serves each product photo in several sizes: ...front_en.12.200.jpg (small),
// .400.jpg (medium) and .full.jpg (as uploaded). The app stores the small one.

/** @returns {{medium: string, full: string}} larger versions of a product photo, or the same address when it has no size in it */
export function photoSizes(url) {
  const sized = /\.(100|200|400|full)\.jpg$/;
  if (!url || !sized.test(url)) return { medium: url || '', full: url || '' };
  return { medium: url.replace(sized, '.400.jpg'), full: url.replace(sized, '.full.jpg') };
}
