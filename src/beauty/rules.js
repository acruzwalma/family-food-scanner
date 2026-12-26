// Every number and list behind the beauty "safety score". The reasons, sources and the owner's
// decisions are in docs/beauty-evidence.md and docs/beauty-rubric.md. Nothing here is used by the
// food side.
//
// `checked` says how far a rule was verified when it was written (25 December 2026):
//   'read'       the regulator's own page or document was read
//   'dictionary' the EU's ingredient database as carried by Open Beauty Facts, current to about 2018
//   'paper'      stated in a peer-reviewed paper
//   'summary'    a search summary of the official page only; to be checked at the source

export const BANDS = [
  { min: 80, id: 'excellent', label: 'Excellent' },
  { min: 50, id: 'good', label: 'Good' },
  { min: 25, id: 'poor', label: 'Poor' },
  { min: 0, id: 'bad', label: 'Bad' },
];

// How a product is used. Lip products and sprays stay on the body, so they score as left on.
export const USES = {
  leaveOn: { label: 'Left on the skin', leftOn: true },
  rinseOff: { label: 'Rinsed off', leftOn: false },
  lips: { label: 'Used on the lips', leftOn: true },
  sprayPowder: { label: 'A spray or loose powder', leftOn: true },
};

// Points taken off, left on and rinsed off. A rinsed-off product counts at one third.
export const POINTS = {
  strong: { leftOn: 20, rinsedOff: 7 },
  fragrance: { leftOn: 8, rinsedOff: 3 },
  regular: { leftOn: 5, rinsedOff: 2 },
  slsLeftOn: { leftOn: 5, rinsedOff: 0 },
  debated: { leftOn: 3, rinsedOff: 0 },
  // A ban, or "not allowed in this kind of product": by how many rule books say so.
  ban: { one: 25, more: 40 },
  // Above a country's limit, when the label prints the amount.
  overLimit: { one: 10, more: 15 },
};
// A product with any rule-book flag is Good at best; banned by two or more, Poor at best.
export const CEILINGS = { flagged: 79, bannedByMore: 49 };

// A score is "estimated" when the list looks cut off or too little of it is recognized.
export const ESTIMATE = { fewestIngredients: 6, unrecognizedShare: 0.25 };

const FRAGRANCE_WORD = /\b(fragrance|parfum|perfume|aroma|flavou?r)\b/;
// Fragrance substances that the EU has long required labels to name. Benzyl alcohol is left out:
// it is mostly used as a preservative, and counting it would flag fragrance-free products.
const FRAGRANCE_SUBSTANCE = /\b(linalool|limonene|citronellol|geraniol|eugenol|isoeugenol|cinnamal|cinnamyl alcohol|citral|coumarin|farnesol|benzyl salicylate|benzyl benzoate|benzyl cinnamate|hexyl cinnamal|amyl ?cinnamal|amylcinnamyl alcohol|alpha-isomethyl ionone|hydroxycitronellal|anise alcohol|methyl 2-octynoate|evernia (prunastri|furfuracea)|butylphenyl methylpropional|hydroxyisohexyl 3-cyclohexene carboxaldehyde)\b/;
// Essential oils: the oil of a fragrant plant's flower, peel, leaf or wood. Seed, kernel, nut and
// fruit oils (grapefruit seed oil, jojoba seed oil) are plain oils and are not counted.
const FRAGRANT_PLANT = /\b(lavandula|lavender|melaleuca|tea tree|citrus|orange|lemon|lime|bergamot|grapefruit|mandarin|cananga|ylang|mentha|peppermint|spearmint|eucalyptus|rosmarinus|rosemary|santalum|sandalwood|eugenia|clove|pelargonium|geranium|jasminum|jasmine|rosa damascena|rose|cedrus|cedarwood|pogostemon|patchouli|cymbopogon|lemongrass|citronella|laurus|laurel)\b/;
const PLAIN_OIL = /\b(seed|kernel|nut|fruit|germ|bran)\b[^,]*\boil\b/;

/** Is this ingredient a fragrance of some kind? */
export function isFragrance(name) {
  if (FRAGRANCE_WORD.test(name) || FRAGRANCE_SUBSTANCE.test(name) || /myroxylon|balsam (of )?peru/.test(name)) return true;
  return /\boil\b/.test(name) && FRAGRANT_PLANT.test(name) && !PLAIN_OIL.test(name);
}

// ---------- Skin reactions ----------
export const STRONG_ALLERGENS = [
  { id: 'isothiazolinones', label: 'an isothiazolinone preservative', pattern: /methylisothiazolinone|methylchloroisothiazolinone/ },
  { id: 'formaldehyde', label: 'a formaldehyde-releasing preservative', pattern: /quaternium-15|dmdm hydantoin|imidazolidinyl urea|\bimidurea\b|diazolidinyl urea|2-bromo-2-nitropropane|bronopol|hydroxymethylglycinate|5-bromo-5-nitro/ },
];
export const REGULAR_ALLERGENS = [
  { id: 'lanolin', label: 'lanolin', pattern: /\blanolin|\bwool (wax|fat)/ },
  { id: 'propyleneGlycol', label: 'propylene glycol', pattern: /\bpropylene glycol\b(?! (dicapr|dibenz|laurate|stearate|isostearate))/ },
  { id: 'capb', label: 'cocamidopropyl betaine', pattern: /cocamidopropyl betaine/ },
  { id: 'glucosides', label: 'a glucoside cleanser', pattern: /\b(decyl|lauryl|coco|caprylyl\/capryl)[- ]glucoside/ },
  { id: 'propolis', label: 'propolis', pattern: /propolis/ },
];
export const SLS = /sodium lauryl sul(f|ph)ate/;

// ---------- Debated ingredients: a slightly lower score, with a note ----------
export const DEBATED_NOTE = 'debated: no harm has been shown in people';
export const DEBATED = [
  { id: 'parabens', label: 'parabens', pattern: /\b(sodium )?(methyl|ethyl|propyl|butyl)paraben\b/ },
  { id: 'chemicalFilters', label: 'chemical sunscreen filters', pattern: /oxybenzone|benzophenone-3|avobenzone|butyl methoxydibenzoylmethane|homosalate|homomenthyl salicylate|octocr[yi]lene|octinoxate|ethylhexyl methoxycinnamate|octisalate|ethylhexyl salicylate/ },
  { id: 'aluminium', label: 'aluminium salts', pattern: /alumini?um (chlorohydr|sesquichlorohydr|zirconium|chloride\b|dichlorohydr)/ },
];

// ---------- The rule books ----------
export const BOOKS = { US: 'the US', EU: 'the EU', Korea: 'Korea', Japan: 'Japan' };

// Banned outright, in every kind of product.
export const BANS = [
  { label: 'formaldehyde', pattern: /\bformaldehyde\b|\bformalin\b|methylene glycol/, books: ['EU', 'Japan'], checked: { EU: 'summary', Japan: 'read' } },
  { label: 'lilial (butylphenyl methylpropional)', pattern: /butylphenyl methylpropional|\blilial\b/, books: ['EU'], checked: { EU: 'summary' } },
  { label: 'zinc pyrithione', pattern: /zinc pyrithione|pyrithione zinc/, books: ['EU'], checked: { EU: 'summary' } },
  { label: 'a paraben the EU bans', pattern: /\b(isopropyl|isobutyl|phenyl|benzyl|pentyl)paraben\b/, books: ['EU'], checked: { EU: 'dictionary' } },
  { label: 'hydroquinone', pattern: /\bhydroquinone\b/, books: ['EU'], checked: { EU: 'dictionary' } },
  { label: 'HICC, a fragrance substance', pattern: /hydroxyisohexyl 3-cyclohexene carboxaldehyde/, books: ['EU'], checked: { EU: 'dictionary' } },
];
// Allowed when rinsed off, not allowed in a product that stays on.
export const LEAVE_ON_BANS = [
  // Methylisothiazolinone on its own. With methylchloroisothiazolinone the next rule applies.
  { label: 'methylisothiazolinone', pattern: /\bmethylisothiazolinone\b/, unless: /methylchloroisothiazolinone/, books: ['EU'], checked: { EU: 'dictionary' } },
  { label: 'methylchloroisothiazolinone', pattern: /methylchloroisothiazolinone/, books: ['EU', 'Korea', 'Japan'], checked: { EU: 'dictionary', Korea: 'paper', Japan: 'read' } },
  { label: 'DMDM hydantoin', pattern: /dmdm hydantoin/, books: ['Japan'], checked: { Japan: 'read' } },
  { label: 'imidazolidinyl urea', pattern: /imidazolidinyl urea|\bimidurea\b/, books: ['Japan'], checked: { Japan: 'read' } },
];
// Limits on amounts. They can only be checked when the label prints a percentage, as the "Drug
// Facts" panel of a US sunscreen does. Where a country has no single limit for every product, the
// loosest one is used, so a flag is never raised on a guess about where the product is applied.
export const LIMITS = [
  { label: 'homosalate', pattern: /homosalate|homomenthyl salicylate/, limits: [{ book: 'EU', max: 7.34, checked: 'summary' }, { book: 'Japan', max: 10, checked: 'read' }] },
  { label: 'oxybenzone', pattern: /oxybenzone|benzophenone-3/, limits: [{ book: 'EU', max: 6, checked: 'read' }, { book: 'Japan', max: 5, checked: 'read' }] },
  { label: 'octocrylene', pattern: /octocr[yi]lene/, limits: [{ book: 'EU', max: 10, checked: 'read' }, { book: 'Japan', max: 10, checked: 'read' }] },
  { label: 'avobenzone', pattern: /avobenzone|butyl methoxydibenzoylmethane/, limits: [{ book: 'Japan', max: 10, checked: 'read' }] },
  { label: 'octinoxate', pattern: /octinoxate|ethylhexyl methoxycinnamate/, limits: [{ book: 'Japan', max: 20, checked: 'read' }] },
];

// ---------- What kind of product it is, from its name ----------
// The database rarely says, so the name is read. Checked in this order; the first match wins.
export const USE_WORDS = [
  { use: 'lips', pattern: /\blip(s|stick)?\b|chapstick|lip ?(balm|gloss|stain|liner)/ },
  { use: 'leaveOn', pattern: /leave[- ]in/ },
  { use: 'sprayPowder', pattern: /\b(spray|mist|aerosol)\b|\bloose powder\b|\bbaby powder\b|\bbody powder\b|\bdry shampoo\b/ },
  { use: 'rinseOff', pattern: /shampoo|conditioner|body ?wash|face ?wash|hand ?wash|\bwash\b|cleanser|cleansing|\bsoap\b|shower|bubble bath|\bscrub\b|shav(e|ing) (cream|gel|foam)|rinse/ },
  { use: 'leaveOn', pattern: /lotion|cream|moisturi[sz]er|sunscreen|sunblock|\bspf\b|serum|deodorant|antiperspirant|ointment|\bbalm\b|\bbutter\b|foundation|mascara|primer|concealer|eye ?liner|eye ?shadow|\bblush\b|bronzer|highlighter|toner|essence|wipes?\b|diaper|nappy|\bpaste\b|\bgel\b|\boil\b/ },
];
// Products that carry a "Drug Facts" panel, and the active ingredient that panel must name.
export const NEEDS_ACTIVE = [
  { what: 'sunscreen', name: /sunscreen|sunblock|\bspf\b/, active: /zinc oxide|titanium dioxide|avobenzone|butyl methoxydibenzoylmethane|homosalate|octocr[yi]lene|octisalate|ethylhexyl salicylate|octinoxate|ethylhexyl methoxycinnamate|oxybenzone|benzophenone-3|ensulizole|bemotrizinol/ },
  { what: 'antiperspirant', name: /anti-?perspirant/, active: /alumini?um/ },
  { what: 'dandruff shampoo', name: /dandruff/, active: /pyrithione|selenium sul|ketoconazole|salicylic acid|coal tar|piroctone/ },
];

// ---------- Personal settings: banners only, the number never changes ----------
// `label` is how a banner names it ("Contains lanolin"); `setting` and `names` are for Settings.
export const KNOWN_ALLERGIES = [
  { id: 'fragrance', label: 'fragrance', setting: 'Fragrance mix or balsam of Peru', names: 'fragrance, parfum, essential oils, and named fragrance substances such as linalool, limonene and geraniol', test: isFragrance },
  { id: 'isothiazolinones', label: 'isothiazolinone preservatives', setting: 'Isothiazolinone preservatives', names: 'methylisothiazolinone, methylchloroisothiazolinone', pattern: STRONG_ALLERGENS[0].pattern },
  { id: 'formaldehyde', label: 'formaldehyde or a releaser', setting: 'Formaldehyde and its releasers', names: 'formaldehyde, DMDM hydantoin, quaternium-15, imidazolidinyl urea, diazolidinyl urea, bronopol', pattern: new RegExp(`${STRONG_ALLERGENS[1].pattern.source}|\\bformaldehyde\\b|\\bformalin\\b`) },
  { id: 'lanolin', label: 'lanolin', setting: 'Lanolin', names: 'lanolin, lanolin alcohol, wool wax', pattern: REGULAR_ALLERGENS[0].pattern },
  { id: 'propyleneGlycol', label: 'propylene glycol', setting: 'Propylene glycol', names: 'propylene glycol', pattern: REGULAR_ALLERGENS[1].pattern },
  { id: 'capb', label: 'cocamidopropyl betaine', setting: 'Cocamidopropyl betaine', names: 'cocamidopropyl betaine, a foaming cleanser', pattern: REGULAR_ALLERGENS[2].pattern },
  { id: 'glucosides', label: 'glucoside cleansers', setting: 'Glucoside cleansers', names: 'decyl glucoside, lauryl glucoside, coco-glucoside', pattern: REGULAR_ALLERGENS[3].pattern },
  { id: 'parabens', label: 'parabens', setting: 'Parabens', names: 'any ingredient ending in "paraben"', pattern: /paraben/ },
];
export const PREGNANCY = /\bretin(ol|al|aldehyde)\b|\bretinyl (palmitate|acetate|propionate|linoleate)|tretinoin|adapalene|\bhydroquinone\b/;
export const BABY = { salicylic: /salicylic acid/, parabens: /\b(propyl|butyl)paraben\b/ };
