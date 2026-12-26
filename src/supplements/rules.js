// Every number and word list the supplement score uses. The reasons are in
// docs/supplements-rubric.md and the sources in docs/supplements-evidence.md.
// Nothing here is read by the food or beauty sections.

export const CHECKED = '2026-12';

export const BANDS = [
  { id: 'excellent', label: 'Excellent', min: 80 },
  { id: 'good', label: 'Good', min: 50 },
  { id: 'poor', label: 'Poor', min: 25 },
  { id: 'bad', label: 'Bad', min: 0 },
];

export const POINTS = {
  fixedAt: 10, // an ingredient FDA has ruled against
  warned: 20,
  redYeastRice: 40,
  egcgOver: 40,
  egcgUnstated: 10,
  euOnly: 5,
  euOnlyCounted: 2, // nutrients at most
  usFirst: 20,
  usNext: 10,
  usDouble: 35,
  usFourfold: 60,
  comfort: 5,
  comfortDouble: 10,
  niacinDrugDose: 20,
  niacinSlowRelease: 35,
  trialHarm: 20,
  blendMain: 15,
  blendHidingFlagged: 25,
  blendMinor: 5,
  missingAmount: 10,
  riskyKind: 25,
  labelRecord: 10,
  stimulant: 15,
  caffeine: 15,
  colour: 3,
};

export const CEILINGS = { good: 79, poor: 49, bad: 24 };

export const CAFFEINE_A_DAY = 400; // mg, FDA
export const EGCG_LIMIT = 800; // mg a day, EU
export const GREEN_TEA_MAIN = 250; // mg a day of extract before a missing EGCG amount counts
export const NIACIN_DRUG_DOSE = 500; // mg a day of nicotinic acid

/**
 * Upper limits a day. Each nutrient: its unit, whether the limit counts food as well ("total"),
 * and the limit by group as [EU, US]. null means none is set. "safe" marks an EU "safe level",
 * which is softer than a limit.
 * EU: EFSA summary of upper limits, version 11, August 2025. US: NIH fact sheets.
 * The EU age bands 4-6 and 7-10 both fall inside the US band 4-8; the 4-6 figure is used for it.
 */
const u = (eu, us) => [eu, us];
export const LASTING = {
  vitaminA: { label: 'preformed vitamin A', unit: 'mcg', total: true, adult: u(3000, 3000), child4: u(1100, 900), child1: u(800, 600), infant: u(600, 600) },
  vitaminD: { label: 'vitamin D', unit: 'mcg', total: true, adult: u(100, 100), child4: u(50, 75), child1: u(50, 63), infant: u(25, 25) },
  vitaminE: { label: 'vitamin E', unit: 'mg', total: false, adult: u(300, 1000), child4: u(120, 300), child1: u(100, 200), infant: u(null, null) },
  vitaminB6: { label: 'vitamin B6', unit: 'mg', total: true, adult: u(12, 100), child4: u(4.5, 40), child1: u(3.2, 30), infant: u(2.2, null) },
  folicAcid: { label: 'folic acid', unit: 'mcg', total: false, adult: u(1000, 1000), child4: u(300, 400), child1: u(200, 300), infant: u(200, null) },
  selenium: { label: 'selenium', unit: 'mcg', total: true, adult: u(255, 400), child4: u(95, 150), child1: u(70, 90), infant: u(45, 45) },
  zinc: { label: 'zinc', unit: 'mg', total: true, adult: u(25, 40), child4: u(10, 12), child1: u(7, 7), infant: u(null, 4) },
  copper: { label: 'copper', unit: 'mg', total: true, adult: u(5, 10), child4: u(2, 3), child1: u(1, 1), infant: u(null, null) },
  iodine: { label: 'iodine', unit: 'mcg', total: true, adult: u(600, 1100), child4: u(250, 300), child1: u(200, 200), infant: u(null, null) },
  manganese: { label: 'manganese', unit: 'mg', total: true, adult: u(8, 11), child4: u(5, 3), child1: u(4, 2), infant: u(2, null), safe: true },
  calcium: { label: 'calcium', unit: 'mg', total: true, adult: u(2500, 2500), child4: u(null, 2500), child1: u(null, 2500), infant: u(null, 1000) },
};

// US upper limits for older children, read on the NIH fact sheets. No product is scored against
// these: a label is for adults and children of 4 and over, or for younger children. They are for
// the banner shown when a child of that age is set in Settings.
export const US_LIMITS_OLDER = {
  child9: { vitaminA: 1700, vitaminD: 100, vitaminE: 600, vitaminB6: 60, folicAcid: 600, selenium: 280, zinc: 23, copper: 5, iodine: 600, manganese: 6, calcium: 3000, magnesium: 350, vitaminC: 1200, iron: 40, nicotinicAcid: 20 },
  child14: { vitaminA: 2800, vitaminD: 100, vitaminE: 800, vitaminB6: 80, folicAcid: 800, selenium: 400, zinc: 34, copper: 8, iodine: 900, manganese: 9, calcium: 3000, magnesium: 350, vitaminC: 1800, iron: 45, nicotinicAcid: 30 },
};
// The age bands a child in the household can be set to, youngest first.
export const AGES = [
  { id: 'infant', label: 'Under 1', words: 'an infant under 1' },
  { id: 'child1', label: '1 to 3', words: 'a child of 1 to 3' },
  { id: 'child4', label: '4 to 8', words: 'a child of 4 to 8' },
  { id: 'child9', label: '9 to 13', words: 'a child of 9 to 13' },
  { id: 'child14', label: '14 to 18', words: 'a teenager of 14 to 18' },
];
// From the NIH vitamin A fact sheet: the most preformed vitamin A a day from supplements for
// women "who are or might be pregnant".
export const PREGNANCY_VITAMIN_A = 3000; // mcg

// Limits set to prevent stomach upset or flushing. Only the US figure takes points.
export const COMFORT = {
  magnesium: { label: 'magnesium', unit: 'mg', why: 'set to avoid loose stools', adult: u(250, 350), child4: u(250, 110), child1: u(null, 65), infant: u(null, null) },
  vitaminC: { label: 'vitamin C', unit: 'mg', why: 'set to avoid stomach upset', adult: u(null, 2000), child4: u(null, 650), child1: u(null, 400), infant: u(null, null) },
  iron: { label: 'iron', unit: 'mg', why: 'set to avoid stomach upset', adult: u(40, 45), child4: u(15, 40), child1: u(10, 40), infant: u(5, 40) },
  nicotinicAcid: { label: 'niacin', unit: 'mg', why: 'set to avoid flushing', adult: u(10, 35), child4: u(3, 15), child1: u(2, 10), infant: u(null, null) },
};
export const NICOTINAMIDE_EU = { adult: 900, child4: 220, child1: 150 };

// Unit conversions, read on the NIH fact sheets.
export const IU = {
  vitaminA: 0.3, // mcg of retinol in one IU
  vitaminD: 1 / 40, // mcg in one IU
  vitaminENatural: 0.67, // mg in one IU of the natural (d-) form
  vitaminESynthetic: 0.45, // mg in one IU of the synthetic (dl-) form
};
export const FOLIC_ACID_PER_DFE = 0.6;
export const BETA_CAROTENE_PER_RAE = 2; // mcg of supplemental beta-carotene in one mcg of vitamin A activity
export const VITAMIN_E_TRIAL_IU = 400;

// The eye formula tested in two large US trials. Its doses are above the general limits on
// purpose, so its limit points are halved and its ceiling is Good (the owner's decision).
export const EYE_FORMULA = { zinc: [25, 80], vitaminC: 500, vitaminEIu: 400, lutein: 10, zeaxanthin: 2 };

const names = (list) => new RegExp(`(?:^|[^a-z0-9])(?:${list.join('|')})(?![a-z])`, 'i');

/**
 * Ingredients FDA's directory marks as not a lawful supplement ingredient, as failing the safety
 * standard, or as a new ingredient sold without the required notice. The score is fixed.
 * Trade names and chemical names count as the ingredient they stand for.
 */
export const RULED_AGAINST = [
  { label: 'ephedra', pattern: names(['ephedra', 'ephedrine', 'ma huang']) },
  { label: 'DMAA', pattern: names(['dmaa', '1,3-dimethylamylamine', 'dimethylamylamine', 'methylhexanamine', 'methylhexaneamine', 'geranamine', 'geranaburn', 'geranium (?:oil|stem|extract)']) },
  { label: 'DMHA', pattern: names(['dmha', 'octodrine', '2-aminoisoheptane', '1,5-dimethylhexylamine', '2-amino-6-methylheptane']) },
  { label: 'BMPEA', pattern: names(['bmpea', 'beta-methylphenethylamine', 'β-methylphenethylamine']) },
  { label: 'higenamine', pattern: names(['higenamine', 'norcoclaurine']) },
  { label: 'hordenine', pattern: names(['hordenine']) },
  { label: 'octopamine', pattern: names(['octopamine']) },
  { label: 'methylsynephrine', pattern: names(['methylsynephrine', 'oxilofrine']) },
  { label: 'phenibut', pattern: names(['phenibut', 'fenibut']) },
  { label: 'picamilon', pattern: names(['picamilon', 'pikamilon']) },
  { label: 'tianeptine', pattern: names(['tianeptine']) },
  { label: 'kratom', pattern: names(['kratom', 'mitragyna', 'mitragynine', '7-hydroxymitragynine']) },
  { label: 'cesium chloride', pattern: names(['cesium chloride', 'cesium']) },
  { label: 'a SARM', pattern: names(['sarm', 'sarms', 'ostarine', 'enobosarm', 'ligandrol', 'andarine', 'testolone', 'rad-?140', 'lgd-?4033', 'yk-?11']) },
  { label: 'a prescription drug', pattern: names(['sildenafil', 'tadalafil', 'vardenafil', 'sibutramine', 'phenolphthalein', 'diclofenac', 'dexamethasone']) },
];

// An FDA safety warning short of a ruling.
export const WARNED = [
  { label: 'vinpocetine', pattern: names(['vinpocetine', 'vinca minor', 'periwinkle']), pregnancy: true },
  { label: 'kava', pattern: names(['kava', 'piper methysticum']) },
  { label: 'comfrey', pattern: names(['comfrey', 'symphytum']) },
];

export const RED_YEAST_RICE = names(['red yeast rice', 'monascus', 'monacolin']);
export const GREEN_TEA_EXTRACT = /green tea.*extract|extract.*green tea|camellia sinensis.*extract|egcg/i;
export const EGCG = names(['egcg', 'epigallocatechin gallate', 'epigallocatechin-3-gallate']);

// Stimulants. Caffeine is counted by its milligrams; the others have their own record of harm.
export const CAFFEINE = names(['caffeine', '1,3,7-trimethylpurine-2,6-dione', '1,3,7-trimethylxanthine', 'methylxanthine anhydrous', 'guarana', 'kola nut', 'yerba mate', 'yerba maté']);
export const HARMFUL_STIMULANTS = [
  { label: 'yohimbe', pattern: names(['yohimbe', 'yohimbine', 'pausinystalia']) },
  { label: 'bitter orange', pattern: names(['bitter orange', 'synephrine', 'citrus aurantium']) },
];

/**
 * Kinds of product, told from the name and the claims on the pack. A risky kind has a record of
 * hidden drugs and wrong labels. The second list is of kinds whose contents were often far from
 * the label.
 */
export const RISKY_KINDS = [
  { label: 'weight-loss', pattern: /weight[- ]?loss|lose weight|weight management|fat[- ]?burn|thermogenic|garcinia|appetite (?:control|suppress)/i },
  { label: 'sexual-enhancement', pattern: /male enhancement|sexual (?:enhancement|performance|health)|sex drive|libido|erecti/i },
  { label: 'muscle-building', pattern: /testosterone|anabolic|muscle (?:build|growth|gain)|mass gainer|prohormone/i },
  // "Stack it with your favorite pre-workout" is about another product, not this one.
  { label: 'pre-workout', pattern: /(?<!\b(?:your|favou?rite|another|other|any|with a)\s(?:favou?rite\s)?)pre[- ]?workout/i },
];
export const LABEL_RECORD_KINDS = [
  { label: 'melatonin', inIngredients: names(['melatonin']) },
  { label: '"brain"', inName: /brain|memory|nootropic|cognit|neuro|focus/i, inClaims: /improves? memory|memory loss|sharper mind|nootropic|for the brain/i },
];

// Recognised testing seals. "GMP", "third-party tested", "made in USA" and awards are not seals.
export const SEALS = [
  { id: 'usp', label: 'USP Verified', pattern: /usp[^|]{0,30}verified|verified[^|]{0,20}usp/i },
  { id: 'nsf-sport', label: 'NSF Certified for Sport', pattern: /nsf[^|]{0,20}certified[^|]{0,10}sport/i },
  { id: 'nsf', label: 'NSF', pattern: /nsf[^|]{0,12}(?:contents )?certified|certified[^|]{0,10}nsf/i },
  { id: 'informed', label: 'Informed Choice', pattern: /informed[- ]?(?:choice|sport)/i },
  { id: 'bscg', label: 'BSCG', pattern: /bscg/i },
];

export const COLOURS = [
  { label: 'Titanium dioxide', why: 'a white colour the EU withdrew from food in 2022', pattern: /titanium dioxide/i },
  { label: 'Red No. 3', why: 'a colour FDA is withdrawing from food', pattern: /red\s*(?:no\.?\s*)?3\b|erythrosine/i },
];

export const PROBIOTIC = /lactobacill|lacticaseibacill|lactiplantibacill|limosilactobacill|bifidobacter|streptococcus|saccharomyces|bacillus|lactococcus|enterococcus/i;
export const BLEND_WORD = /proprietary|blend|matrix|complex|formula(?:tion)?\b/i;
export const SLOW_RELEASE = /slo[- ]|slow[- ]?release|sustained[- ]?release|extended[- ]?release|timed?[- ]?release|controlled[- ]?release/i;

// Notes shown to everyone. Each is a statement of fact; none tells anyone what to do.
export const NOTES = {
  stJohnsWort: { pattern: names(["st\\.? john'?s wort", 'hypericum']), caution: true, text: "St John's wort changes how many medicines work, including birth-control pills, blood thinners, antidepressants and transplant medicines." },
  vitaminK: { text: 'Vitamin K works against warfarin-type blood thinners.' },
  minerals: { text: 'Taken at the same time, this mineral can block the absorption of thyroid medicine and some antibiotics.' },
  bloodThinners: { pattern: names(['ginkgo']), text: 'Often listed as adding to the effect of blood thinners. The trial evidence for this is weak.' },
  surgery: { pattern: names(['echinacea', 'garlic', 'ginkgo', 'ginseng', 'kava', "st\\.? john'?s wort", 'hypericum', 'valerian']), text: 'Hospitals commonly ask people to stop this herb before an operation.' },
  liver: { pattern: names(['turmeric', 'curcumin', 'curcuminoids', 'ashwagandha', 'withania', 'garcinia', 'black cohosh', 'green tea']), text: 'Rare cases of serious liver injury have been reported with this herb. Most people who take it have no problem.' },
  iron: { text: 'Iron pills are a leading cause of fatal poisoning in children under 6. Keep them out of reach.' },
  melatonin: { text: 'Children swallowing melatonin by accident is now one of the most common calls to poison centres.' },
  betaCarotene: { text: 'Beta-carotene supplements raised lung cancer in smokers in two large trials.' },
  fishOil: { text: 'An irregular heartbeat was more common above 1 g of EPA and DHA a day in trials.' },
  biotinHigh: { text: 'This much biotin can make some blood tests read wrongly, including one used to detect a heart attack.' },
  biotin: { text: 'Very high biotin intakes can make some blood tests read wrongly.' },
  riskyKind: { text: 'Products sold for this have the worst record for hidden drugs and wrong labels. This one may be fine; a label cannot show it.' },
  blend: { text: 'The label hides how much of each ingredient is in the blend, so the amounts cannot be checked.' },
  vitaminAForm: { text: 'The label does not say what form the vitamin A is, so it is counted as preformed.' },
  euLimit: { text: 'Above the limit Europe sets, within the US one.' },
  notAdvice: { text: 'This rates the product, not whether you need it. It is not medical advice.' },
};
export const BIOTIN_NOTE = { soft: 1000, firm: 10000 }; // mcg a day
export const FISH_OIL_NOTE = 1000; // mg of EPA and DHA a day
