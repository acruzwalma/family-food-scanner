// The active ingredients of a "Drug Facts" panel, as the label editor keeps them.

/** The active ingredients as one line of text, the way the scoring reads them. */
export const activesToText = (actives) => (actives || [])
  .filter((a) => String(a.name || '').trim())
  .map((a) => `${String(a.name).trim()}${a.percent === '' || a.percent === null || a.percent === undefined || Number.isNaN(Number(a.percent)) ? '' : ` ${Number(a.percent)}%`}`)
  .join(', ');
