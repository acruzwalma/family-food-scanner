// The kinds of beauty product on the home screen, and which kind a product is.
// The beauty database rarely files a product under a category, so a kind is told from the
// product's name, and its list is gathered by searching the database for a word or two.

export const KINDS = [
  { id: 'lotions', label: 'Body lotions and creams', terms: ['lotion', 'body cream'], name: /lotion|body (cream|butter|milk|oil)|hand (cream|lotion)|moisturi[sz]/, not: /\b(face|facial|sunscreen|sunblock|spf|baby|shampoo|conditioner|wash)\b/ },
  { id: 'face', label: 'Face care', terms: ['face', 'facial'], name: /\b(face|facial)\b|serum|toner|essence|eye cream|micellar|cleanser/, not: /\b(sunscreen|sunblock|spf|baby|body wash|foundation|powder|primer)\b/ },
  { id: 'shampoo', label: 'Shampoo', terms: ['shampoo'], name: /shampoo/, not: /\b(baby|dry shampoo)\b/ },
  { id: 'conditioner', label: 'Conditioner', terms: ['conditioner'], name: /conditioner/, not: /\b(baby|shampoo)\b/ },
  { id: 'wash', label: 'Body wash and soap', terms: ['body wash', 'soap'], name: /body ?wash|shower|\bsoap\b|bubble bath|hand ?wash/, not: /\b(baby|shampoo|dish|laundry|face|facial)\b/ },
  { id: 'sunscreen', label: 'Sunscreen', terms: ['sunscreen', 'spf'], name: /sunscreen|sunblock|\bspf\b/, not: /\b(baby|kids|foundation|lip)\b/ },
  { id: 'deodorant', label: 'Deodorant', terms: ['deodorant', 'antiperspirant'], name: /deodorant|anti-?perspirant/, not: /^$/ },
  { id: 'makeup', label: 'Make-up', terms: ['foundation', 'mascara'], name: /foundation|mascara|lipstick|lip ?gloss|concealer|eye ?liner|eye ?shadow|\bblush\b|bronzer|primer|highlighter/, not: /^$/ },
  { id: 'lips', label: 'Lip care', terms: ['lip balm'], name: /lip (balm|care|repair|treatment|butter|mask)|chapstick/, not: /lipstick|lip ?gloss/ },
  { id: 'baby', label: 'Baby care', terms: ['baby'], name: /\b(baby|babies|kids?|children|toddler|diaper|nappy)\b/, not: /\bbaby ?oil gel\b/ },
];

export const kindById = (id) => KINDS.find((k) => k.id === id) || null;

/** Does a product, going by its name, belong in this kind's list? */
export function belongsTo(kind, name) {
  const text = String(name || '').toLowerCase();
  return kind.name.test(text) && !kind.not.test(text);
}

/** The kind a product is, going by its name, or null. Baby care is checked first: "baby lotion" is baby care. */
export function kindOf(name) {
  const baby = kindById('baby');
  if (belongsTo(baby, name)) return baby;
  return KINDS.find((k) => belongsTo(k, name)) || null;
}
