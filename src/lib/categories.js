// Categories offered on the search screen before anything is typed.
// `tag` is the Open Food Facts category the products are listed under.
// The database files some products under categories they do not belong to: a jar of pizza sauce
// under "pizzas", a tub of whey powder under "protein bars". Each category therefore names other
// kinds of product that cannot belong in it. `not` lists kinds (see KINDS) and `notName` is a
// pattern for product names: a product carrying one of those is left out of that category's list.
// `keepName` is a pattern that keeps a product in whatever its other categories say.
// `also` lists other database categories whose products are of this kind. It is only used to find
// the list a product should be compared with ("See healthier options"), not to fill the list.
//
// The lists are deliberately short. Real products often carry a stray category too (a pizza filed
// under "cheeses", potato chips under "cheeses"), so a kind is only listed for a category when a
// product of that kind is clearly something else. Every rule here was checked against the 100
// most-scanned products of its category.
const KINDS = {
  sauce: /^(sauces|condiments|dips|salsas|salad-dressings|ketchup|mustards|mayonnaises)$|-sauces$/,
  drink: /^(beverages|waters|sodas|juices-and-nectars|teas|coffees|kombuchas)$|-(drinks|beverages|waters|sodas|juices|teas)$/,
  water: /^(waters|carbonated-waters|sparkling-waters|flavored-waters|flavoured-waters|coconut-waters)$|-waters$/,
  soda: /^(sodas|colas)$|-sodas$/,
  energyDrink: /^energy-drinks$/,
  kombucha: /^kombuchas$/,
  tea: /^(teas|iced-teas)$|-teas$/,
  dryTeaOrCoffee: /tea-bags|loose-teas|ground-coffees|coffee-beans|instant-coffees|coffee-capsules|coffee-pods|whole-bean|roasted-coffees/,
  creamer: /creamer|coffee-milks|coffee-whiteners/,
  plantMilk: /^(plant-based-milk-alternatives|milk-substitutes|plant-milks)$|^(almond|oat|soy|coconut|rice|cashew|pea|hemp)-(based-)?(milks|drinks)$/,
  dairyMilk: /^(milks|whole-milks|semi-skimmed-milks|skimmed-milks|cow-milks|goat-milks|uht-milks|fresh-milks|pasteurised-milks|homogenized-milks)$/,
  concentratedMilk: /condensed-milks|evaporated-milks|powdered-milks|milk-powders|infant-formulas|baby-milks/,
  proteinPowder: /^protein-powders$/,
  proteinShake: /^protein-shakes$/,
  proteinBar: /^protein-bars$/,
  // Granola, protein and energy bars. The plain "bars" group is left out: fig bars and the like carry it too.
  snackBar: /^(cereal-bars|protein-bars|energy-bars|nut-bars)$/,
  cereal: /^(breakfast-cereals|mueslis|oat-flakes|rolled-oats|porridges|oatmeals|granolas)$/,
  bread: /^breads$/,
  cracker: /^crackers$/,
  cookie: /^(biscuits|cookies)$/,
  pizza: /^pizzas$/,
  pasta: /^pastas$/,
  soup: /^soups$/,
  cheese: /^cheeses$/,
  yogurt: /^yogurts$/,
  iceCream: /^(ice-creams|ice-creams-and-sorbets|frozen-desserts|ice-cream-bars)$/,
  chips: /^(chips-and-fries|crisps|potato-crisps|corn-chips|tortilla-chips)$/,
  candy: /^(candies|confectioneries|gummies|chewing-gum|lollipops)$/,
  chocolate: /^(chocolates|chocolate-bars|dark-chocolates|milk-chocolates)$/,
  spread: /^(spreads|sweet-spreads|nut-butters|peanut-butters|hazelnut-spreads|jams|honeys)$/,
  nuts: /^nuts$/,
  meat: /^(meats|prepared-meats|sausages|hams|poultries|chickens|beef)$/,
  fruitSauce: /compotes|applesauces|apple-sauces|fruit-purees|fruits-in-syrup/,
  supplement: /^(dietary-supplements|bodybuilding-supplements|vitamins|food-supplements)$/,
};

const UMBRELLA = /foods-and-(beverages|drinks)$|^milks-liquid-and-powder$|^beverages-and-beverages-preparations$/;

export const CATEGORIES = [
  { id: 'cereal', group: 'food', label: 'Breakfast cereals', tag: 'breakfast-cereals', not: ['sauce', 'drink', 'pizza', 'soup', 'meat'] },
  { id: 'bread', group: 'food', label: 'Bread', tag: 'breads', not: ['drink', 'pizza', 'sauce', 'candy', 'iceCream', 'soup'], notName: /\btaco shells?\b/i },
  { id: 'yogurt', group: 'food', label: 'Yogurt', tag: 'yogurts', not: ['sauce', 'bread', 'pizza', 'chips', 'meat', 'soup', 'candy'] },
  { id: 'cheese', group: 'food', label: 'Cheese', tag: 'cheeses', not: ['chips', 'bread', 'pizza', 'candy', 'cereal', 'cracker', 'meat', 'soup', 'pasta', 'yogurt'], notName: /\b(chips|crackers?|pizza|mac(aroni)?)\b/i },
  { id: 'peanut-butter', group: 'food', label: 'Peanut butter', tag: 'peanut-butters', not: ['drink', 'snackBar', 'cereal', 'iceCream', 'candy', 'cookie', 'cracker', 'chips'] },
  { id: 'nuts', group: 'food', label: 'Nuts', tag: 'nuts', not: ['drink', 'snackBar', 'cereal', 'iceCream', 'spread', 'cookie', 'bread', 'chocolate'] },
  { id: 'snack-bars', group: 'food', label: 'Granola and snack bars', tag: 'cereal-bars', also: ['bars', 'energy-bars', 'nut-bars'], not: ['drink', 'proteinPowder', 'spread', 'iceCream'], notName: /\bgranola\b(?!.*\b(bars?|bites?|squares?|thins?)\b)/i },
  { id: 'protein-bars', group: 'food', label: 'Protein bars', tag: 'protein-bars', not: ['proteinPowder', 'proteinShake', 'drink', 'spread', 'cereal'], notName: /\b(powder|shake)\b|\bwhey protein$/i },
  { id: 'protein-powders', group: 'food', label: 'Protein powders', tag: 'protein-powders', not: ['proteinBar'], notName: /\bbars?\b/i },
  { id: 'chips', group: 'food', label: 'Chips', tag: 'chips-and-fries', not: ['drink', 'iceCream', 'cereal', 'candy', 'bread', 'sauce', 'pizza'] },
  { id: 'crackers', group: 'food', label: 'Crackers', tag: 'crackers', also: ['crackers-appetizers'], not: ['drink', 'candy', 'iceCream', 'cereal', 'sauce', 'pizza', 'soup'] },
  { id: 'cookies', group: 'food', label: 'Cookies and biscuits', tag: 'biscuits', not: ['cracker', 'snackBar', 'cereal', 'drink', 'iceCream', 'bread', 'chips', 'spread'], notName: /\b(crackers?|triscuit|thin crisps|pretzels?|pita|larabar)\b/i, keepName: /\bgraham\b/i },
  { id: 'pasta', group: 'food', label: 'Pasta and noodles', tag: 'pastas', not: ['sauce', 'pizza', 'bread', 'drink', 'cereal'] },
  { id: 'pasta-sauce', group: 'food', label: 'Pasta sauce', tag: 'pasta-sauces', not: ['cereal', 'drink', 'bread'], notName: /\b(oats?|oatmeal)\b/i },
  { id: 'soup', group: 'food', label: 'Soup', tag: 'soups', not: ['cereal', 'candy', 'bread', 'pizza', 'iceCream'] },
  { id: 'frozen', group: 'food', label: 'Frozen foods', tag: 'frozen-foods', not: ['drink', 'cereal', 'spread', 'candy'], notName: /\bfreeze[- ]dried\b|\bthat's it\b/i },
  { id: 'pizza', group: 'food', label: 'Pizza', tag: 'pizzas', not: ['sauce', 'drink', 'chips', 'candy', 'cereal'], notName: /\b(sauce|crust mix|dough)\b/i },
  { id: 'deli', group: 'food', label: 'Deli and cured meats', tag: 'prepared-meats', not: ['pizza', 'drink', 'candy', 'sauce', 'soup'] },
  { id: 'ice-cream', group: 'food', label: 'Ice cream', tag: 'ice-creams', also: ['frozen-desserts', 'ice-creams-and-sorbets'], not: ['drink', 'cereal', 'bread', 'sauce'] },
  { id: 'chocolate', group: 'food', label: 'Chocolate', tag: 'chocolates', not: ['drink', 'cereal', 'iceCream', 'spread', 'proteinPowder', 'proteinBar', 'cookie', 'bread'] },
  { id: 'candy', group: 'food', label: 'Candy', tag: 'candies', not: ['drink', 'cereal', 'proteinBar', 'iceCream', 'bread'], notName: /\bpopcorn\b/i },
  { id: 'soda', group: 'drink', label: 'Soda', tag: 'sodas', not: ['water', 'energyDrink', 'kombucha', 'tea', 'proteinShake'], notName: /\b(sparkling water|seltzer)\b/i, keepName: /\b(soda|cola|root beer|ginger ale)\b/i },
  { id: 'sparkling-water', group: 'drink', label: 'Sparkling water', tag: 'carbonated-waters', not: ['energyDrink', 'kombucha'] },
  { id: 'juice', group: 'drink', label: 'Juice', tag: 'juices-and-nectars', not: ['fruitSauce', 'energyDrink', 'kombucha', 'spread'], notName: /\b(apple ?sauce|sauce|puree)\b/i },
  { id: 'milk', group: 'drink', label: 'Milk', tag: 'milks', not: ['plantMilk', 'concentratedMilk', 'proteinShake', 'supplement', 'creamer', 'yogurt'], notName: /\b(almond|oat|soy|coconut|cashew|creamer|condensed|evaporated)/i },
  { id: 'plant-milk', group: 'drink', label: 'Plant milks', tag: 'plant-based-milk-alternatives', also: ['milk-substitutes'], not: ['water', 'creamer', 'yogurt', 'iceCream', 'cheese'], notName: /\b(creamer|coconut water)\b/i },
  { id: 'protein-shakes', group: 'drink', label: 'Protein shakes', tag: 'protein-shakes', not: ['proteinPowder', 'proteinBar'], notName: /\b(powder|soymilk|almondmilk|oatmilk)\b/i },
  { id: 'energy-drinks', group: 'drink', label: 'Energy drinks', tag: 'energy-drinks', not: ['water', 'kombucha'], notName: /\belectrolyte\b/i },
  { id: 'sports-drinks', group: 'drink', label: 'Sports drinks', tag: 'sports-drinks', not: ['kombucha', 'proteinShake'] },
  { id: 'iced-tea', group: 'drink', label: 'Iced tea', tag: 'iced-teas', not: ['energyDrink', 'kombucha', 'dryTeaOrCoffee'], notName: /\btea bags\b/i },
  { id: 'coffee-drinks', group: 'drink', label: 'Coffee drinks', tag: 'coffee-drinks', not: ['dryTeaOrCoffee', 'creamer'], notName: /\b(ground|whole bean|k-?cups?|pods?|instant|creamer)\b/i },
  { id: 'kombucha', group: 'drink', label: 'Kombucha', tag: 'kombuchas' },
];

/** Whether a product belongs in a category's list, going by its other categories and its name. */
export function belongsIn(category, product) {
  const name = product.name || '';
  const brand = product.brand || '';
  if (category.keepName && category.keepName.test(name)) return true;
  // The brand is checked as well as the name: "Hint of Salt" only says cracker once you see "Triscuit".
  if (category.notName && (category.notName.test(name) || category.notName.test(brand))) return false;
  // Umbrella groups such as "plant-based foods and beverages" say nothing about one product.
  const tags = (product.categoriesTags || []).filter((t) => !UMBRELLA.test(t));
  const kinds = (category.not || []).map((k) => KINDS[k]);
  return !tags.some((t) => kinds.some((re) => re.test(t)));
}

// Groupings too wide to compare one product against: "snacks" holds candy and crackers alike.
const BROAD = /-and-|^(snacks|sweet-snacks|salty-snacks|dairies|meals|beverages|desserts|breakfasts|appetizers|condiments|groceries|bars|meats|seeds|spreads|sweeteners|plant-based-foods|plant-based-beverages|fermented-foods|fermented-milk-products|frozen-foods|canned-foods|dried-products|fresh-foods|refrigerated-foods|carbonated-drinks|non-alcoholic-beverages|sweetened-beverages|artificially-sweetened-beverages|unsweetened-beverages|soft-drinks|dietary-supplements|bodybuilding-supplements|undefined|variety-packs|dairy-substitutes|dairy-desserts|cooking-helpers|baby-foods)$/;
// "See healthier options" on a product without one of the categories above goes by the database's
// own category names: up to `tries` of them, the narrowest first, until one holds `enough` products.
export const SIMILAR = { tries: 3, enough: 8 };

/**
 * Where to look for products like this one. One of the categories above when the product is filed
 * under it and belongs there; otherwise the product's own narrowest database categories.
 * @returns {{kind: 'category', value: string} | {kind: 'tags', value: string} | null}
 */
export function similarTo(product) {
  // The database lists a product's categories from widest to narrowest.
  const tags = (product.categoriesTags || []).filter((t) => /^[a-z0-9-]+$/.test(t)).reverse();
  const holds = (c, tag) => c.tag === tag || (c.also || []).includes(tag);
  for (const tag of tags) {
    const category = CATEGORIES.find((c) => holds(c, tag) && belongsIn(c, product));
    if (category) return { kind: 'category', value: category.id };
  }
  // What is left of the app's own categories here are the ones it was just found not to belong in.
  const narrow = tags.filter((t) => !BROAD.test(t) && !UMBRELLA.test(t) && !CATEGORIES.some((c) => holds(c, t))).slice(0, SIMILAR.tries);
  return narrow.length ? { kind: 'tags', value: narrow.join(',') } : null;
}

// Stores a category list can be narrowed to. `brands` are the store's own brands and `names` the
// store itself, each as the food database spells them.
export const STORES = [
  { id: 'trader-joes', label: "Trader Joe's", brands: ['trader-joe-s'], names: ['trader-joe-s'] },
  { id: 'walmart', label: 'Walmart', brands: ['great-value'], names: ['walmart'] },
  { id: 'target', label: 'Target', brands: ['good-gather', 'market-pantry'], names: ['target'] },
  { id: 'whole-foods', label: 'Whole Foods', brands: ['365-whole-foods-market', '365-everyday-value', '365'], names: ['whole-foods', 'whole-foods-market'] },
  { id: 'costco', label: 'Costco', brands: ['kirkland-signature'], names: ['costco'] },
  { id: 'kroger', label: 'Kroger', brands: ['kroger', 'simple-truth'], names: ['kroger'] },
];
export const CATEGORY_GROUPS = [{ id: 'food', label: 'Foods' }, { id: 'drink', label: 'Drinks' }];
// How many of a category's most-scanned products are ranked, and how many are fetched to have
// that many left once the misfiled ones are taken out.
export const CATEGORY_POOL = 100;
export const CATEGORY_FETCH = 150;
// With an allergy switched on, a list that would rank fewer than `below` products is topped up:
// the database is asked for this many more that do not declare the allergen, each is checked
// here as well, and up to `add` of them join the list.
export const ALLERGY_FILL = { below: 25, fetch: 150, add: 60 };
