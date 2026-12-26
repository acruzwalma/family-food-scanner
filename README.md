# Family Food Scanner

A private web app for scanning packaged foods. It gives each product a 0-100 health score, warns about
gluten, peanut and tree nuts, and ranks brands when you search for a food. It installs to a phone's home screen
and costs nothing to run.

## What it does

- The app opens on **Search**, with its categories. The camera is only used once the Scan tab is chosen.
- **Scan** a barcode with the phone camera, or type the number.
- **Health score** out of 100: nutrition (45), processing (40), additives (15). Nutrition counts what to limit (sugar,
  sodium, saturated fat) and what the food gives (fiber and protein for its calories). Processing starts from whether
  the food is whole and takes points off for each industrial ingredient. The number of ingredients is not scored.
- **Allergy warnings** for gluten, peanut and tree nuts, each set to off, relaxed or strict per person.
- **Optional penalties** each person can switch on: seed oils, artificial sweeteners, emulsifiers and gums, "natural flavors".
- **Gut comfort add-on**: a Low / Moderate / High rating for common digestive triggers, with a person's known triggers highlighted.
- **Protein rating** out of 100, shown automatically on protein drinks, powders, bars and snacks.
- **Search** a food and see brands ranked best first, or pick one of about 30 food and drink categories to see its
  most-scanned products ranked.
  With an allergy switched on, products carrying a warning for it are left out of the ranking and listed separately.
- **Stores**: a row along the top of a category narrows it to one store (Trader Joe's, Walmart, Target, Whole Foods,
  Costco, Kroger): the store's own brand, and other products the database records as sold there. The database does
  not know everything a store sells, so a short list is not the whole shelf.
- **Label photos**: when the database holds a photo of a product's ingredient list or Nutrition Facts, the product
  page shows it under the ingredients, to check against what the app read.
- **Label editor**: a pencil on every product page opens one page for adding or editing a label, the same either way.
  When a barcode is not in the database, or its entry is wrong, photograph the ingredient list and the
  Nutrition Facts panel and the phone reads both. Numbers that fail a cross-check are marked for you to look at.
  The photo opens fitted to the screen and is enlarged by pinching, so its print can be selected and copied.
- **Short screens**: instructions sit behind a "?" that opens a note when tapped; scanning and "See healthier options"
  are the first things on their screens, and seldom-used settings are folded under "More".
- **History**, light and dark themes, and accent colors.

The app never says a food is safe for an allergy. Always check the label.

## How it works

- Food data comes from [Open Food Facts](https://world.openfoodfacts.org), a free, volunteer-run database.
  Barcode lookups use its product API; text search uses its search service at `search.openfoodfacts.org`.
- Optional second source: [USDA FoodData Central](https://fdc.nal.usda.gov), whose branded-food labels come
  from manufacturers. It is used for barcode lookups only, and only when a key is set (see below). When both
  sources have a product the app cross-checks them and says where they disagree.
- Every product is run through data checks that flag entries that look wrong. See "How the scores work" in the app.
- Settings, history and label-photo products are stored on each phone. There is no server and no account.
- Label photos are read on the phone and are not uploaded. Misread words are mended against a list of ingredient words
  (built by `scripts/build-ingredient-words.mjs`), a line that could not be read is marked for the person to fill in, and
  the photos are kept with the product on the phone.
- Every scoring rule and ingredient list is in `src/lib/rules.js`. The app's "How the scores work" page
  (Settings) shows the same rules in plain words.

## Turning on the USDA source (optional)

1. Get a free key at <https://fdc.nal.usda.gov/api-key-signup>.
2. Give it to the build as `VITE_USDA_API_KEY`: as a build setting on the host (see "Put it online"), or in a file named `.env.local`
   on a computer (see `.env.example`). Do not commit the key.

The key travels with the app to each phone, so anyone who has the app's link could read it. It only allows
food lookups, up to 1,000 an hour per phone. Without a key the app works as before, on Open Food Facts alone.

## Run it on a computer

Requires Node.js 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Run the scoring tests:

```bash
npm test
```

## Put it online

The app is hosted free with GitHub Pages. On every change to `main`, `.github/workflows/deploy.yml` tests and
builds it, then publishes the `dist` folder. Phones pick up a new version by themselves.

One-time setup in this repository's **Settings**:

1. **General** → **Danger Zone** → **Change visibility** → **Public**. Free GitHub Pages needs a public repository.
2. **Pages** → **Build and deployment** → **Source**: **GitHub Actions**.

The app's address is `https://<your GitHub name>.github.io/family-food-scanner/`. Anyone who has it can open
the app. Settings and history stay on each phone and are never in this repository.

To add the USDA key: **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, named
`VITE_USDA_API_KEY`. Then run the Deploy workflow again from the **Actions** tab.

### Another host

The site is plain files, so any static host works: build command `npm run build`, output folder `dist`.
`wrangler.jsonc` is ready for Cloudflare Workers, which can build from a private repository: in the Cloudflare
dashboard choose **Workers & Pages** → **Create application** → **GitHub**, keep the project name
`family-food-scanner`, build command `npm run build`, deploy command `npx wrangler deploy`.
The camera only works over HTTPS, which these hosts provide.

## Layout

| Path | Contents |
|---|---|
| `src/lib/rules.js` | Score weights, thresholds, additive lists, allergen and trigger patterns |
| `src/lib/score.js` | Health score |
| `src/lib/allergens.js` | Gluten, peanut and tree nut checks |
| `src/lib/gut.js` | Gut comfort rating |
| `src/lib/protein.js` | Protein rating |
| `src/lib/quality.js` | Data checks |
| `src/lib/categories.js`, `src/lib/ranking.js` | Search categories and how lists are ranked |
| `src/lib/usda.js`, `src/lib/sources.js` | Second source and cross-check |
| `src/lib/ingredients.js` | Ingredient text parser |
| `src/lib/off.js` | Open Food Facts lookups and search |
| `src/lib/scanner.js`, `src/lib/ocr.js` | Camera barcode reader and label text reader |
| `src/screens/` | The app's screens |
| `tests/` | Scoring tests and sample products |

## Planned for version 2

Favorites and recipes, healthier swaps for uploaded recipes, trigger discovery from a food log, a shared
family database with sign-in, and a store finder by zip code.
