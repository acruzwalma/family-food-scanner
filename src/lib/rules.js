// Every list the scores depend on lives here, so it can be reviewed and changed in one place.

// ---------- Health score weights ----------
// The number of ingredients is not scored, and neither is the NOVA group: a long list of ordinary
// foods is not a fault, and one flavoring should not cost as much as a dozen additives.
export const WEIGHTS = { nutrition: 45, processing: 40, additives: 15 };

// Nutrition has two sides: what to limit, and what the food gives you.
export const NUTRITION = { limit: 30, value: 15 };

// The "limit" side. Per 100 g: full points at or below `low`, none at or above `high`. Drinks use
// half of each line, and in a drink sugar carries most of the points (`drinkPoints`).
// Source: UK front-of-pack nutrition label thresholds.
export const NUTRIENT_LINES = {
  sugar: { points: 14, drinkPoints: 20, low: 5, high: 22.5 },
  sodium: { points: 10, drinkPoints: 4, low: 120, high: 600 }, // mg
  satFat: { points: 6, drinkPoints: 6, low: 1.5, high: 5 },
};
// A meal is eaten whole. When a serving is larger than `over` grams and holds more than this, the
// nutrient earns nothing, whatever the amount per 100 g. Source: the per-portion "red" lines of the
// same UK scheme (1.8 g salt is 720 mg sodium).
export const PORTION = { over: 100, sodiumMg: 720, satFat: 6 };
// A drink sweetened without sugar earns at most this share of the sugar points. The evidence on
// such sweeteners is uncertain, so they are neither waved through nor treated like sugar.
export const SWEETENED_DRINK_SUGAR_SHARE = 0.5;
export const NON_SUGAR_SWEETENER = /sucralose|aspartame|acesulfame|saccharin|neotame|advantame|cyclamate|stevi(a|ol)|rebaudioside|\breb [a-m]\b|monk fruit|luo han guo|sorbitol|maltitol|xylitol|erythritol|mannitol|isomalt|lactitol/;

// The "value" side: fiber and protein for the calories, and how many calories come with each bite.
// These lines are this app's own, except the fiber line, which is the usual 14 g per 1,000 kcal.
export const VALUE = {
  fiber: 7, protein: 5, density: 3,
  // Grain foods are judged on fiber per carbohydrate (see CARB_QUALITY), and it counts for more.
  grain: { fiber: 10, protein: 3, density: 2 },
  fiberFull: 1.4, // g per 100 kcal
  proteinFull: 5, // g per 100 kcal, a fifth of the calories
  // Calories per 100 g. Plain foods, nuts, seeds and olive oil are exempt: oats, rice and almonds are dense too.
  densityLow: 150, densityHigh: 450,
  // Per calorie flatters watery foods, so full marks also need this much in a serving: a tenth of the US daily value.
  servingFiber: 2.8, servingProtein: 5,
  // A drink is measured against water. Below this many kcal per 100 ml it has "no calories".
  noCalories: 5,
};

// The one-line verdict on each part and each row. For a row or a part, the share of its points
// that it earned; for processing, the points it kept.
export const VERDICTS = {
  row: { good: 0.75, fair: 0.35 }, // Good / Fair / Poor
  nutrition: { good: 0.75, mixed: 0.45 }, // Good / Mixed / Poor
  processing: { light: 24, processed: 12 }, // Whole food at full points / Lightly processed / Processed / Heavily processed
};

// The short "why" list above a score's parts. A product that scores `good` or more (the Good band
// and up) leads with its biggest contributors, up to `lead` of them, followed by up to `other` of
// what counts most against it. A lower score is the reverse: what counts against it leads.
// A loss is listed only when it cost at least `minLoss` points, a gain only from a row worth at
// least `minWorth`.
export const REASONS = { lead: 3, other: 2, minLoss: 3, minWorth: 5, good: 50 };

// ---------- Processing ----------
// A whole food starts with every point. Adding salt, sugar or oil, or starting from a refined
// grain, makes it a processed food. Each industrial ingredient then takes points off; those that
// are simply taken out of ordinary foods (see MILD_INDUSTRIAL) take half.
export const PROCESSING = { whole: 40, processed: 32, perIndustrial: 8, perMild: 4 };

// Breads, cereals, crackers and other grain foods: fiber is judged against the carbohydrate, which
// tells a whole-grain food from a refined one better than fiber alone. 1 g of fiber per 10 g of
// carbohydrate is the ratio in whole wheat and earns full points; half that or less earns none.
// It takes the place of fiber per calorie on the value side (see VALUE.grain).
// Total carbohydrate itself is never scored: oats, beans and fruit are high in it.
export const CARB_QUALITY = {
  full: 1, none: 0.5, // g of fiber per 10 g of carbohydrate
  // A food counts as "carb-rich" when at least half its calories come from carbohydrate...
  energyShare: 0.5,
  // ...and a grain is one of its first two ingredients. Starch used as a thickener does not count.
  mainIngredients: 2,
  grain: /\b(wheat|flour|semolina|durum|farina|rice|corn|popcorn|maize|masa|cornmeal|grits|oats?|oatmeal|barley|rye|millet|sorghum|spelt|kamut|farro|bulgur|couscous|quinoa|buckwheat|amaranth|teff|pasta|noodles?|breadcrumbs?|potato flakes|dehydrated potato(es)?)\b/,
  notGrain: /syrup|\boil\b|sugar|sweetener|starch|\bfiber\b|gluten(?![- ]free)|protein|\bgerm\b|vinegar|extract|\bmilk\b/,
  // Used only when a product has no ingredient list.
  grainCategory: /bread|cereal|pasta|noodle|cracker|biscuit|cookie|cake|pastr|tortilla|pretzel|\brice\b|grain|granola|flour|bakery|waffle|pancake|bagel|muffin|popcorn/,
};
// Added sugar at or below this (g) counts as "listed as none" when checking it against the ingredients.
export const ADDED_SUGAR_ZERO = 0.5;
// How far each nutrient's scale is drawn past its last line, so the top zone has room.
export const SCALE_HEADROOM = 1.25;

export const BANDS = [
  { min: 80, id: 'excellent', label: 'Excellent' },
  { min: 50, id: 'good', label: 'Good' },
  { min: 25, id: 'poor', label: 'Poor' },
  { min: 0, id: 'bad', label: 'Bad' },
];

// A powder is scored as mixed: one serving stirred into this much liquid.
export const POWDER_PREPARED_ML = 250;
export const POWDER_DEFAULT_SERVING_G = 30;

// ---------- Additives ----------
// tier A: documented risk, minus 8 each. tier B: moderate concern, minus 3 each.
export const ADDITIVES = [
  { id: 'nitrite', name: 'Nitrites / nitrates', tier: 'A', e: ['e249', 'e250', 'e251', 'e252'], pattern: /\b(sodium|potassium) nitr(ite|ate)\b/ },
  { id: 'pho', name: 'Partially hydrogenated oil', tier: 'A', e: [], pattern: /partially[- ]hydrogenated/, cap: 30 },
  { id: 'bromate', name: 'Potassium bromate', tier: 'A', e: ['e924', 'e924a'], pattern: /\bbromated?\b/ },
  { id: 'red3', name: 'Red 3 (erythrosine)', tier: 'A', e: ['e127'], pattern: /\bred\s*(no\.?\s*|#\s*)?3\b|erythrosine/ },
  { id: 'tio2', name: 'Titanium dioxide', tier: 'A', e: ['e171'], pattern: /titanium dioxide/ },
  { id: 'bvo', name: 'Brominated vegetable oil', tier: 'A', e: ['e443'], pattern: /brominated vegetable oil/ },
  { id: 'bha', name: 'BHA', tier: 'B', e: ['e320'], pattern: /\bbha\b|butylated hydroxyanisole/ },
  { id: 'bht', name: 'BHT', tier: 'B', e: ['e321'], pattern: /\bbht\b|butylated hydroxytoluene/ },
  { id: 'yellow5', name: 'Yellow 5 (tartrazine)', tier: 'B', e: ['e102'], pattern: /\byellow\s*(no\.?\s*|#\s*)?5\b|tartrazine/ },
  { id: 'quinoline', name: 'Quinoline yellow', tier: 'B', e: ['e104'], pattern: /quinoline yellow/ },
  { id: 'yellow6', name: 'Yellow 6 (sunset yellow)', tier: 'B', e: ['e110'], pattern: /\byellow\s*(no\.?\s*|#\s*)?6\b|sunset yellow/ },
  { id: 'carmoisine', name: 'Carmoisine', tier: 'B', e: ['e122'], pattern: /carmoisine|azorubine/ },
  { id: 'ponceau', name: 'Ponceau 4R', tier: 'B', e: ['e124'], pattern: /ponceau/ },
  { id: 'red40', name: 'Red 40 (allura red)', tier: 'B', e: ['e129'], pattern: /\bred\s*(no\.?\s*|#\s*)?40\b|allura red/ },
];
export const ADDITIVE_PENALTY = { A: 8, B: 3 };

// ---------- Optional, per-person penalties (precautionary) ----------
export const OPTIONAL_PENALTIES = [
  {
    id: 'seedOils', label: 'Seed oils', points: 5,
    blurb: 'Soybean, canola, corn, sunflower and similar oils. The evidence is debated.',
    pattern: /\b(soy(bean)?|canola|rapeseed|corn|cottonseed|sunflower|safflower|grapeseed|rice bran|vegetable)\s+oil\b/,
  },
  {
    id: 'sweeteners', label: 'Artificial sweeteners', points: 5,
    blurb: 'Sucralose, aspartame, acesulfame K and saccharin. Stevia and monk fruit are not counted.',
    pattern: /sucralose|aspartame|acesulfame|saccharin|neotame|advantame/,
  },
  {
    id: 'emulsifiers', label: 'Emulsifiers and gums', points: 3,
    blurb: 'Lecithin, mono- and diglycerides, polysorbates, carrageenan, xanthan and guar gum.',
    pattern: /lecithin|mono-?\s*(and|&)?\s*-?\s*diglycerides|monoglycerides|diglycerides|polysorbate|stearoyl lactylate|\bdatem\b|polyglycerol|sorbitan|carboxymethyl|cellulose (gum|gel)|carrageenan|\b(xanthan|guar|gellan|locust bean|acacia|arabic|tara)\b/,
  },
  {
    id: 'naturalFlavors', label: '"Natural flavors"', points: 2,
    blurb: 'A catch-all term that can cover many undisclosed ingredients.',
    pattern: /natural(ly)?\s+(\w+\s+)?flavou?r/,
  },
];

// ---------- Ingredient patterns ----------
// Industrial ingredients: substances not used in home cooking. These are the kinds the NOVA
// classification names as signs of ultra-processing. Preservatives are not among them; the ones
// with known risks are handled under Additives.
export const UPF_MARKERS = [
  /flavou?r(s|ing|ings)?\b/,
  /sucralose|aspartame|acesulfame|saccharin|neotame|advantame|cyclamate|stevi(a|ol)|rebaudioside|\breb [a-m]\b|monk fruit|luo han guo/,
  /sorbitol|maltitol|xylitol|erythritol|mannitol|isomalt|lactitol/,
  /high[- ]fructose|corn syrup|glucose[- ]fructose|glucose syrup|maltodextrin|\bdextrose\b|invert(ed)? sugar|\bfructose\b|polydextrose/,
  /protein (isolate|concentrate)|hydroly[sz]ed|collagen|peptides|caseinate|\b(whey|soy|pea|milk|rice|wheat) protein\b|textured (vegetable|soy)/,
  /modified .*starch/,
  /hydrogenated|interesterified/,
  /lecithin|mono-?\s*(and|&)?\s*-?\s*diglycerides|monoglycerides|diglycerides|polysorbate|stearoyl lactylate|\bdatem\b|polyglycerol|sorbitan/,
  /carboxymethyl|cellulose (gum|gel)|carrageenan|\b(xanthan|guar|gellan|locust bean|tara) gum\b|gum (arabic|acacia)/,
  /\bcolou?r(s|ed|ing|ings)?\b|\b(red|yellow|blue|green)\s*(no\.?\s*|#\s*)?\d+\b|titanium dioxide|\blake\b/,
  /monosodium glutamate|\bmsg\b|disodium (inosinate|guanylate)/,
  // Parts taken out of ordinary foods and added back.
  /\b(vital )?wheat gluten\b|\bgluten\b(?![- ]free)/,
  /\bwhey\b|\bcasein\b|\blactose\b|milk (protein|solids)/,
  /\b(oat|pea|citrus|bamboo|apple|potato|corn|sugarcane|soluble|chicory( root)?) fib(er|re)\b|\binulin\b|\bcellulose\b/,
  /\bpectin\b|carob bean gum|\bagar\b|gelatin/,
  // Emulsifying salts, glazes, and meat recovered by machine.
  /\b(sodium|potassium|dipotassium|disodium|trisodium|tetrasodium|tetrapotassium)\b.*(phosphate|pyrophosphate|polyphosphate|hexametaphosphate)/,
  /confectioner'?s glaze|shellac|carnauba|dimethylpolysiloxane|mechanically separated/,
];
// Industrial ingredients that are simply taken out of an ordinary food (gluten from wheat, whey from
// milk, fiber from oats, pectin from fruit). They cost half as much as flavors, colors and emulsifiers.
export const MILD_INDUSTRIAL = /\bgluten\b|\bwhey\b(?! protein)|\bcasein\b|\blactose\b|milk solids|fib(er|re)\b|\binulin\b|\bcellulose\b(?! gum| gel)|\bpectin\b|carob bean gum|\bagar\b|gelatin/;
// A refined grain: what is left when the bran and germ are milled away. A food whose main
// ingredient is one counts as processed, not as a whole food.
export const REFINED_GRAIN = /\b(enriched|bleached|unbleached|white|all[- ]purpose|wheat|durum|rice|corn|maize)\b.*\bflour\b|^flour$|\bsemolina\b|\bdurum\b|\bfarina\b|\bwhite rice\b|^(enriched )?rice$|\b(long|medium|short)[- ]grain\b.*\brice\b|\b(jasmine|basmati|arborio|parboiled|sushi|calrose)\b.*\brice\b|\bcorn ?meal\b|\bdegerm|\bgrits\b/;
export const NOT_REFINED = /whole|brown|wild|sprouted|wholemeal|wholegrain|\bbran\b|\bgerm\b/;
// How many of the first ingredients count as "main" for that rule.
export const REFINED_MAIN = 2;

// Carbonation is an ultra-processing marker in soft drinks, but plain sparkling water is not
// ultra-processed, so it only counts alongside at least one other marker.
export const CARBONATION = /carbonated|carbon dioxide|soda water|seltzer/;

export const ADDED_SUGAR = /\bsugars?\b|syrup|\bhoney\b|molasses|\bdextrose\b|\bfructose\b|\bglucose\b|maltose|sucrose|\bagave\b|nectar|cane juice|caramel\b(?! colou?r)|treacle|jaggery|panela/;
export const JUICE = /\bjuice\b|\bpuree concentrate\b/;
export const ADDED_SALT = /\bsalt\b/;
export const ADDED_FAT = /\boil\b|\bbutter\b|shortening|\blard\b|margarine/;
export const CULINARY = /^(organic |extra virgin |virgin |refined |unrefined |pure |raw |sea |kosher |iodized |granulated |cane |brown |powdered )*(olive oil|[a-z ]*\boil|butter|ghee|sugar|salt|honey|maple syrup|vinegar|[a-z ]*starch|lard)$/;

// Added vitamins and minerals are not counted as ingredients.
export const FORTIFICANT = /vitamin|niacin|riboflavin|thiamin|folic acid|folate|\biron\b|ferrous|ferric|\bzinc\b|pyridoxine|cobalamin|ascorb|tocopher|biotin|pantothen|calciferol|retinyl|palmitate|potassium iodide|magnesium (oxide|phosphate|sulfate|citrate)|manganese|\bcopper\b|cupric|selenite|selenium|chromium|molybd|phytonadione|menaquinone|beta[- ]carotene|calcium (carbonate|phosphate|citrate|pantothenate)|tricalcium phosphate|dicalcium phosphate|\biodine\b|choline|inositol|minerals?\b/;

// Foods whose fat is supported by evidence: exempt from the saturated fat penalty.
export const HEALTHY_FAT_FIRST = /\b(almonds?|peanuts?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|macadamias?|brazil nuts?|pine nuts?|nuts|sunflower (seeds?|kernels?)|pumpkin seeds?|pepitas|sesame( seeds?)?|tahini|chia( seeds?)?|flax(seeds?)?|hemp (seeds?|hearts)|olive oil)\b/;
export const UNHEALTHY_FAT = /hydrogenated|\bpalm\b|shortening|coconut oil|\blard\b|tallow|cocoa butter|chocolate|\bcream\b|cheese|\bbutter\b(?! *(milk))/;
export const NUT_BUTTER_NAME = /(peanut|almond|cashew|sunflower|hazelnut|walnut|pecan|seed|nut) butter/;

// ---------- Allergens ----------
export const ALLERGENS = {
  gluten: {
    label: 'Gluten',
    // How the food database tags it, for asking it to leave such products out of a list.
    searchTags: ['en:gluten'],
    tag: /gluten|wheat|barley|rye|spelt|kamut|oats/,
    contains: /\bwheat\b(?![- ]free)|\bbarley\b|\brye\b|\bmalt(ed)?\b|\bspelt\b|semolina|\bdurum\b|\bfarro\b|kamut|khorasan|triticale|einkorn|\bemmer\b|bulgur|couscous|seitan|\bgraham\b|\bfarina\b|brewer'?s yeast|\bgluten\b(?![- ]free)/,
    // In US labeling, plain "flour" means wheat flour.
    exact: /^(organic |enriched |unbleached |bleached |all[- ]purpose |white |whole[- ]grain |unbromated )*flour$/,
    crossContact: /\boats?\b|oatmeal|\boat (flour|bran|fiber|fibre)\b/,
    crossContactNote: 'Oats are often contaminated with gluten unless certified gluten-free',
    freeLabel: /gluten[- ]free|no[- ]gluten/,
  },
  peanut: {
    label: 'Peanut',
    searchTags: ['en:peanuts'],
    tag: /peanut/,
    contains: /\bpeanuts?\b(?![- ]free)|groundnut|arachis|monkey nuts?/,
    exact: null,
    crossContact: null,
    freeLabel: /peanut[- ]free/,
  },
  // The tree nuts that US labels must declare (FDA allergen guidance, 5th edition, 2025): almond,
  // Brazil nut, cashew, hazelnut, macadamia, pecan, pine nut, pistachio and the walnuts. Coconut, shea
  // nut, chestnut, kola nut and others were taken off that list in 2025 and are not counted here.
  treeNut: {
    label: 'Tree nuts',
    single: 'Tree nut',
    covers: 'Almond, Brazil nut, cashew, hazelnut, macadamia, pecan, pine nut, pistachio and walnut. Coconut is not counted.',
    // The database files every tree nut under "nuts".
    searchTags: ['en:nuts'],
    tag: /^nuts$|tree[- ]?nuts?|almond|hazelnut|filbert|walnut|cashew|pecan|pistachio|macadamia|brazil[- ]?nut|pine[- ]?nut/,
    contains: /\balmonds?\b(?![- ]free)|\bhazelnuts?\b|\bfilberts?\b|\bwalnuts?\b|\bheartnuts?\b|\bcashews?\b|\bpecans?\b|\bpistachios?\b|\bmacadamias?\b|\bbrazil nuts?\b|\bpine ?nuts?\b|\bpi[nñ]on nuts?\b|\bpignol(i|ias?)\b|\bmarzipan\b|\bgianduja\b|\btree ?nuts?\b(?![- ]free)|\bmixed nuts\b|\bnut (butter|paste|meal|flour|pieces|milk)s?\b/,
    // An ingredient given simply as "nuts".
    exact: /^((organic|mixed|assorted|roasted|dry roasted|raw|salted|chopped|whole) )*nuts$/,
    // In an allergen statement, plain "nuts" means tree nuts: "may contain nuts".
    statement: /\bnuts\b/,
    // An older label that declares tree nuts and then names only coconut. Soy nuts, corn nuts and
    // tiger nuts are a bean, a grain and a tuber.
    except: /tree ?nuts? \(coconuts?\)|\b(soy|corn|tiger) ?nuts?\b/g,
    // The database's "nuts" tag on a product whose ingredients name coconut and no tree nut.
    notCounted: /\bcoconuts?\b/,
    notCountedNote: 'Declared in the database entry. Its ingredient list names coconut, which is not counted here, and no tree nut',
    crossContact: null,
    freeLabel: /tree[- ]nut[- ]free|\bnut[- ]free/,
  },
};

// ---------- Gut comfort ----------
// `fodmap: true` groups drive the Low / Moderate / High rating.
export const GUT_TRIGGERS = [
  { id: 'polyols', label: 'Sugar alcohols', examples: 'sorbitol, maltitol, xylitol', fodmap: true, strong: true,
    pattern: /sorbitol|maltitol|xylitol|mannitol|isomalt|lactitol|erythritol|sugar alcohol/ },
  { id: 'fibers', label: 'Added fibers', examples: 'inulin, chicory root', fodmap: true,
    pattern: /inulin|chicory|oligofructose|fructo-?oligosaccharide|galacto-?oligosaccharide|\bfos\b|\bgos\b/ },
  { id: 'lactose', label: 'Lactose', examples: 'milk, whey, cream', fodmap: true,
    pattern: /\b(milk|whey|cream|lactose|buttermilk|yogurt|yoghurt|dairy)\b/,
    except: /(coconut|almond|oat|soy|rice|cashew|hemp|pea|macadamia|nut)\s*(milk|cream)|cream of tartar|whey protein isolate|milk protein isolate|lactose[- ]free|non-?\s?dairy|cocoa butter|milk thistle/ },
  { id: 'fructose', label: 'Excess fructose', examples: 'high-fructose corn syrup, agave, honey', fodmap: true,
    pattern: /high[- ]fructose|\bagave\b|\bhoney\b|\bfructose\b|(apple|pear|mango) (juice|puree|concentrate)|fruit juice concentrate/ },
  { id: 'fructans', label: 'Wheat, onion and garlic', examples: 'wheat flour, onion powder, garlic', fodmap: true,
    pattern: /\bwheat\b|\brye\b|\bbarley\b|\bonions?\b|\bgarlic\b|shallot|\bleeks?\b/,
    exact: /^(organic |enriched |unbleached |bleached |all[- ]purpose |white |whole[- ]grain )*flour$/ },
  { id: 'legumes', label: 'Beans and legumes', examples: 'chickpeas, lentils, soy flour', fodmap: true,
    pattern: /\bbeans?\b|chickpeas?|garbanzo|lentils?|soy flour|soybeans?\b|split peas?|hummus|cashews?|pistachios?/,
    except: /\boils?\b|lecithin|green beans?|vanilla beans?|cocoa beans?|coffee beans?|locust bean|bean gum/ },
  { id: 'fat', label: 'High-fat foods', examples: 'from the nutrition panel', fodmap: false, nutrient: true },
  { id: 'caffeine', label: 'Caffeine', examples: 'coffee, tea, guarana', fodmap: false,
    pattern: /caffeine|\bcoffee\b|espresso|guarana|yerba mate|\b(black|green|white|oolong) tea\b|matcha|\btea\b|kola nut/ },
  { id: 'carbonation', label: 'Carbonation', examples: 'carbonated water', fodmap: false,
    pattern: /carbonated|sparkling|soda water|seltzer|carbon dioxide/ },
  { id: 'spicy', label: 'Spicy ingredients', examples: 'chili, cayenne, jalapeño', fodmap: false,
    pattern: /chil(i|e|li)(es|s)?\b|cayenne|jalape|habanero|capsaicin|hot sauce|red pepper|sriracha|serrano|chipotle|wasabi|horseradish/ },
  { id: 'reflux', label: 'Reflux triggers', examples: 'tomato, citrus, mint, chocolate', fodmap: false,
    pattern: /tomato|\b(orange|lemon|lime|grapefruit)\b|peppermint|spearmint|\bmint\b|chocolate|\bcocoa\b|cacao/,
    except: /cocoa butter/ },
];
export const HIGH_FAT_PER_100G = 17.5;

// ---------- Protein rating ----------
export const PROTEIN_WEIGHTS = { quality: 35, dose: 20, density: 15, clean: 15, sugar: 10, additives: 5 };
export const PROTEIN_TIER_POINTS = { 1: 35, 2: 28, 3: 18, 4: 0 };
export const COLLAGEN_CAP = 40;

// leucine: percent of protein, from Gorissen et al. 2018 (doi:10.1007/s00726-018-2640-5).
export const PROTEIN_SOURCES = [
  { id: 'collagen', label: 'Collagen', tier: 4, plant: false, leucine: null, pattern: /collagen|gelatin/ },
  { id: 'whey', label: 'Whey', tier: 1, plant: false, leucine: 11.0, pattern: /\bwhey\b/ },
  { id: 'casein', label: 'Casein', tier: 1, plant: false, leucine: 8.0, pattern: /casein/ },
  { id: 'milk', label: 'Milk protein', tier: 1, plant: false, leucine: 9.0, pattern: /milk protein|\b(skim |nonfat |ultra-?filtered )?milk\b/, except: /(coconut|almond|oat|soy|rice|cashew|pea)\s*milk/ },
  { id: 'egg', label: 'Egg', tier: 1, plant: false, leucine: 7.0, pattern: /\begg(s| whites?| albumen| protein)?\b|albumen/ },
  { id: 'soy', label: 'Soy', tier: 2, plant: true, leucine: 6.8, pattern: /soy protein|soy(a)? (isolate|concentrate)|isolated soy/ },
  { id: 'pea', label: 'Pea', tier: 3, plant: true, leucine: 7.1, pattern: /pea protein|\bpea (isolate|concentrate)/ },
  { id: 'rice', label: 'Rice', tier: 3, plant: true, leucine: 7.3, pattern: /rice protein/ },
  { id: 'hemp', label: 'Hemp', tier: 3, plant: true, leucine: 5.1, pattern: /hemp (protein|seed protein)/ },
  { id: 'oat', label: 'Oat', tier: 3, plant: true, leucine: 5.7, pattern: /oat protein/ },
  { id: 'potato', label: 'Potato', tier: 3, plant: true, leucine: 8.3, pattern: /potato protein/ },
  { id: 'otherPlant', label: 'Other plant protein', tier: 3, plant: true, leucine: null,
    pattern: /(pumpkin|sunflower|chia|fava|faba|mung|quinoa|sacha inchi|watermelon|flax|almond|peanut|chickpea|lentil|plant|vegetable|wheat) (seed )?protein/ },
];
export const AMINO_PADDING = /^(l-)?(glycine|taurine|glutamine|creatine( monohydrate)?|arginine)\b/;
export const PROTEIN_EXTRAS = [
  /sucralose|aspartame|acesulfame|saccharin|stevi(a|ol)|rebaudioside|monk fruit|luo han guo|erythritol|sorbitol|maltitol|xylitol/,
  /flavou?r/,
  /lecithin|mono-?\s*(and|&)?\s*-?\s*diglycerides|polysorbate|carboxymethyl|cellulose|carrageenan|\b(xanthan|guar|gellan|acacia|arabic|locust bean)\b/,
  /maltodextrin|\bdextrin\b|silicon dioxide|corn syrup solids|creamer|modified .*starch/,
  /\boil\b|triglycerides/,
  /\bcolou?r|\b(red|yellow|blue)\s*(no\.?\s*|#\s*)?\d+\b|titanium dioxide/,
];
export function cleanFormulaPoints(extras) {
  return [15, 12, 10, 8, 6, 4, 2][extras] ?? 0;
}
export const PROTEIN_CATEGORY = /protein[- ](powder|shake|drink|supplement|beverage|bar|snack|chip|cookie|bite)|bodybuilding|dietary-supplements-for-bodybuilding|whey/;
// Product names that mark a protein product on their own.
export const PROTEIN_NAME = /protein\s+(powder|shake|drink|isolate|concentrate)|\bwhey\b/i;
// Bars and snacks count when the name also says "protein".
export const PROTEIN_SNACK_NAME = /\b(bars?|bites?|balls?|cookies?|brownies?|wafers?|chips|crisps|puffs|snacks?|jerky|pretzels)\b/i;
export const PROTEIN_FIRST_INGREDIENT = /protein (isolate|concentrate|blend)|\bwhey\b|casein|collagen|\b(pea|soy|rice|hemp|milk|egg) protein/;

// ---------------------------------------------------------------------------------------------
// Reading a Nutrition Facts panel from a photo. The Daily Values are the ones US labels use to
// print "% Daily Value"; they are used only to check a number against the percentage beside it.
export const DAILY_VALUES = { fat: 78, satFat: 20, sodiumMg: 2300, carbs: 275, fiber: 28, addedSugars: 50 };
// Packages printed before the 2020 label change used these instead; either set may match.
export const OLD_DAILY_VALUES = { fat: 65, satFat: 20, sodiumMg: 2400, carbs: 300, fiber: 25 };
export const PANEL_CHECKS = {
  minNumbers: 3, // fewer numbers than this and the text is not treated as a panel
  fullPanel: 9, // calories and the eight amounts: with all of them read and confirmed, one reading is enough
  fewNumbers: 5, // fewer than this read from a photo and every one of them is marked for checking
  partSlack: 0.5, // g a part may exceed its whole by, from rounding
  // Calories may differ from 9/4/4 per gram by this much, or by this share, whichever is larger.
  // Labels round every number, so a small gap is normal.
  kcalSlack: 15,
  kcalShare: 0.08,
  kcalMaxPerServing: 1500,
};

// Data checks: when to tell the person to trust the package over the database entry.
// These never change a score.
export const DATA_CHECKS = {
  gramTolerance: 0.5, // g per 100 g of rounding allowed before two numbers count as contradicting
  macroSumMax: 105, // fat + carbohydrate + protein per 100 g
  sodiumMaxMg: 40000, // pure salt holds about 38,800 mg sodium per 100 g
  kcalMax: 930, // pure fat holds about 900 kcal per 100 g
  // Calories are compared with 4/4/9 kcal per gram. Only a large gap is reported.
  kcalHighFactor: 1.25,
  kcalLowFactor: 0.5,
  kcalSlack: 30,
  kcalMinToCheck: 80,
  servingFit: 0.2, // how closely per-serving amounts must explain the calories to be named as the cause
  alcohol: /alcoholic|\b(beers?|wines?|spirits|liqueurs?|ciders?|hard seltzers?)\b/i, // alcohol supplies calories of its own
  lowCalorie: /erythritol|allulose|xylitol|sorbitol|maltitol|isomalt|glycer(in|ol)|polydextrose|stevi|monk fruit|sucralose/,
  // Words from a nutrition panel that have no place in an ingredient list.
  panelText: /daily value|% ?dv\b|amount\s*\/\s*serving|serving size|total (fat|carb|sugars)|trans fat|cholest|incl\.? \d+ ?g added/i,
  // Everyday ingredient words in French, Spanish, German, Italian and Dutch.
  foreignWords: /\b(sucre|sel|eau|huile|farine|lait|ar[oô]mes?|az[uú]car|agua|aceite|harina|leche|ingredientes|zucker|wasser|salz|milch|zutaten|zucchero|acqua|farina|suiker|olie|zout)\b/g,
  foreignWordsMin: 2,
  foreignScriptShare: 0.2, // share of letters outside the Latin alphabet
  repeatMin: 3, // this many top-level ingredients listed twice...
  repeatShare: 0.3, // ...making up this share of the list
  repeatIgnore: /^(salt|sea salt|sugar|water)$/,
  staleYears: 3,
  // A cut-off ingredient list. Two signs, both read against the rest of the entry:
  // 1. The product has real sodium, yet nothing in the list could supply it.
  sodiumNeedsSourceMg: 300, // per 100 g; drinks use half
  sodiumSource: /salt|sodium|soy sauce|tamari|miso|brine|bouillon|broth|stock|baking (soda|powder)|bicarbonate|chees|cheddar|mozzarella|parmesan|bacon|\bham\b|pepperoni|salami|sausage|jerky|anchov|olive|pickle|caper|seasoning|spice|glutamate|\bmsg\b|flavou?r|sauce|seaweed|nori|kelp|shrimp|clam|oyster|crab|fish|tuna|salmon|sardine|electrolyte|mineral|whey|casein|milk protein/,
  // 2. The name promises a meat that the list never mentions. Only meats: words such as
  //    "chocolate" or "peanut butter" in a name are often just a flavor.
  namedIngredients: [
    { word: /\bpepperoni\b/i, label: 'pepperoni', evidence: /pepperoni|pork|beef|turkey|salami/ },
    { word: /\bsausages?\b/i, label: 'sausage', evidence: /sausage|pork|beef|chicken|turkey|soy|gluten|plant|pea protein/ },
    { word: /\bbacon\b/i, label: 'bacon', evidence: /bacon|pork|turkey/ },
    { word: /\bchicken\b/i, label: 'chicken', evidence: /chicken|poultry/ },
  ],
  // Names where the word is a flavor or a stand-in, not an ingredient.
  namedIngredientSkip: /flavou?r|vegan|plant[- ]based|meatless|meat[- ]free|veggie|vegetarian|imitation|style|substitute|alternative|seasoning|rub\b|\bfree\b|-free|broth|stock|bouillon|gravy|ramen|noodle/i,
  // The database's own "impossible value" tags, for the nutrients the scores use.
  impossibleTag: /value-(total-over-105$|over-105-(sodium|salt|carbohydrates|sugars|added-sugars|fat|saturated-fat|proteins|fiber)$)/,
};

// ---------------------------------------------------------------------------------------------
// Two sources for one barcode: when do they count as disagreeing?
export const SOURCE_NAMES = { off: 'Open Food Facts', usda: 'USDA FoodData Central', label: 'your label photo' };
export const SOURCE_COMPARE = {
  share: 0.25, // a gap must be more than this share of the larger value...
  // ...and more than this much per 100 g, so rounding on small amounts is not reported.
  numbers: [
    { key: 'sugars', label: 'Sugar', unit: 'g', slack: 2 },
    { key: 'sodiumMg', label: 'Sodium', unit: 'mg', slack: 60 },
    { key: 'satFat', label: 'Saturated fat', unit: 'g', slack: 1 },
    { key: 'fiber', label: 'Fiber', unit: 'g', slack: 2 },
    { key: 'protein', label: 'Protein', unit: 'g', slack: 2 },
    { key: 'kcal', label: 'Calories', unit: 'kcal', slack: 40 },
  ],
  minOverlap: 0.5, // share of the shorter ingredient list that must also be in the longer one
  countSlack: 2, // ingredient counts may differ by this many
  scoreGap: 5, // health score points apart, when each entry is scored on its own
  ignoreWords: /\b(organic|roasted|dry|enriched|natural|fully|pure|whole|fresh)\b/g,
};
