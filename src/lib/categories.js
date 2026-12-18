// Categories offered on the search screen before anything is typed.
// `tag` is the Open Food Facts category the products are listed under.
export const CATEGORIES = [
  { id: 'cereal', group: 'food', label: 'Breakfast cereals', tag: 'breakfast-cereals' },
  { id: 'bread', group: 'food', label: 'Bread', tag: 'breads' },
  { id: 'yogurt', group: 'food', label: 'Yogurt', tag: 'yogurts' },
  { id: 'cheese', group: 'food', label: 'Cheese', tag: 'cheeses' },
  { id: 'peanut-butter', group: 'food', label: 'Peanut butter', tag: 'peanut-butters' },
  { id: 'nuts', group: 'food', label: 'Nuts', tag: 'nuts' },
  { id: 'snack-bars', group: 'food', label: 'Granola and snack bars', tag: 'cereal-bars' },
  { id: 'protein-bars', group: 'food', label: 'Protein bars', tag: 'protein-bars' },
  { id: 'protein-powders', group: 'food', label: 'Protein powders', tag: 'protein-powders' },
  { id: 'chips', group: 'food', label: 'Chips', tag: 'chips-and-fries' },
  { id: 'crackers', group: 'food', label: 'Crackers', tag: 'crackers' },
  { id: 'cookies', group: 'food', label: 'Cookies and biscuits', tag: 'biscuits' },
  { id: 'pasta', group: 'food', label: 'Pasta and noodles', tag: 'pastas' },
  { id: 'pasta-sauce', group: 'food', label: 'Pasta sauce', tag: 'pasta-sauces' },
  { id: 'soup', group: 'food', label: 'Soup', tag: 'soups' },
  { id: 'frozen', group: 'food', label: 'Frozen foods', tag: 'frozen-foods' },
  { id: 'pizza', group: 'food', label: 'Pizza', tag: 'pizzas' },
  { id: 'deli', group: 'food', label: 'Deli and cured meats', tag: 'prepared-meats' },
  { id: 'ice-cream', group: 'food', label: 'Ice cream', tag: 'ice-creams' },
  { id: 'chocolate', group: 'food', label: 'Chocolate', tag: 'chocolates' },
  { id: 'candy', group: 'food', label: 'Candy', tag: 'candies' },
  { id: 'soda', group: 'drink', label: 'Soda', tag: 'sodas' },
  { id: 'sparkling-water', group: 'drink', label: 'Sparkling water', tag: 'carbonated-waters' },
  { id: 'juice', group: 'drink', label: 'Juice', tag: 'juices-and-nectars' },
  { id: 'milk', group: 'drink', label: 'Milk', tag: 'milks' },
  { id: 'plant-milk', group: 'drink', label: 'Plant milks', tag: 'plant-based-milk-alternatives' },
  { id: 'protein-shakes', group: 'drink', label: 'Protein shakes', tag: 'protein-shakes' },
  { id: 'energy-drinks', group: 'drink', label: 'Energy drinks', tag: 'energy-drinks' },
  { id: 'sports-drinks', group: 'drink', label: 'Sports drinks', tag: 'sports-drinks' },
  { id: 'iced-tea', group: 'drink', label: 'Iced tea', tag: 'iced-teas' },
  { id: 'coffee-drinks', group: 'drink', label: 'Coffee drinks', tag: 'coffee-drinks' },
  { id: 'kombucha', group: 'drink', label: 'Kombucha', tag: 'kombuchas' },
];
export const CATEGORY_GROUPS = [{ id: 'food', label: 'Foods' }, { id: 'drink', label: 'Drinks' }];
// How many of a category's most-scanned products are fetched and ranked.
export const CATEGORY_POOL = 100;
