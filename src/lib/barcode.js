// One barcode is written more than one way. A US code has 12 digits; the same code as the rest of
// the world writes it has 13, with a zero in front, and some scanners and databases give 14. So a
// product corrected under "0034000123456" has to be found again when the scanner reads "034000123456".

/** The digits of a barcode without the zeros in front: the same for every way of writing it. */
export const codeKey = (code) => String(code || '').replace(/\D/g, '').replace(/^0+/, '');

/** Whether two barcodes are the same product's, however each is written. */
export const sameCode = (a, b) => Boolean(codeKey(a)) && codeKey(a) === codeKey(b);

/** The barcode an entry is kept under, whichever way it was written then; otherwise the code as given. */
export function keyFor(map, code) {
  if (map && map[code] !== undefined) return code;
  const key = codeKey(code);
  return (key && Object.keys(map || {}).find((k) => codeKey(k) === key)) || code;
}

/** The entry kept under a barcode, whichever way it was written when it was kept. */
export function findByCode(map, code) {
  if (!map) return undefined;
  if (map[code]) return map[code];
  const key = codeKey(code);
  if (!key) return undefined;
  const hit = Object.keys(map).find((k) => codeKey(k) === key);
  return hit ? map[hit] : undefined;
}
