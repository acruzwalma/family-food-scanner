# Family Food Scanner

A private web app for scanning packaged foods. It gives each product a 0-100 health score, warns about
gluten and peanut, and ranks brands when you search for a food. It installs to a phone's home screen
and costs nothing to run.

## What it does

- **Scan** a barcode with the phone camera, or type the number.
- **Health score** out of 100: processing (40), nutrition (30), ingredient simplicity (15), additives (15).
- **Allergy warnings** for gluten and peanut, each set to off, relaxed or strict per person.
- **Optional penalties** each person can switch on: seed oils, artificial sweeteners, emulsifiers and gums, "natural flavors".
- **Gut comfort add-on**: a Low / Moderate / High rating for common digestive triggers, with a person's known triggers highlighted.
- **Protein rating** out of 100, shown automatically on protein drinks, powders, bars and snacks.
- **Search** a food and see brands ranked best first.
- **Label photo**: when a barcode is not in the database, photograph the ingredient list and the phone reads it.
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
- Label photos are read on the phone and are not uploaded.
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

The app is hosted free on Cloudflare Workers, straight from this private repository. Every push to `main`
rebuilds the site, and phones pick up the new version by themselves.

One-time setup, in the Cloudflare dashboard:

1. **Workers & Pages** → **Create application** → **GitHub**, and choose this repository.
2. Keep the project name `family-food-scanner`. Build command: `npm run build`. Deploy command: `npx wrangler deploy`.
3. **Save and Deploy**. The app's address is shown when the build finishes, ending in `workers.dev`.

`wrangler.jsonc` tells Cloudflare to serve the `dist` folder, `.nvmrc` sets the Node.js version, and
`public/_headers` asks search engines not to list the site. The address is public to anyone who has it.
To limit it to named people, turn on Cloudflare Access for the Worker (Settings → Domains & Routes).

To add the USDA key, open the Worker's **Settings** → **Build** → **Build variables and secrets**, add
`VITE_USDA_API_KEY`, then retry the latest build.

The site is plain files in `dist`, so any other static host works too: build command `npm run build`,
output folder `dist`. The camera only works over HTTPS, which these hosts provide.

## Layout

| Path | Contents |
|---|---|
| `src/lib/rules.js` | Score weights, thresholds, additive lists, allergen and trigger patterns |
| `src/lib/score.js` | Health score |
| `src/lib/allergens.js` | Gluten and peanut checks |
| `src/lib/gut.js` | Gut comfort rating |
| `src/lib/protein.js` | Protein rating |
| `src/lib/quality.js` | Data checks |
| `src/lib/usda.js`, `src/lib/sources.js` | Second source and cross-check |
| `src/lib/ingredients.js` | Ingredient text parser |
| `src/lib/off.js` | Open Food Facts lookups and search |
| `src/lib/scanner.js`, `src/lib/ocr.js` | Camera barcode reader and label text reader |
| `src/screens/` | The app's screens |
| `tests/` | Scoring tests and sample products |

## Planned for version 2

Favorites and recipes, healthier swaps for uploaded recipes, trigger discovery from a food log, a shared
family database with sign-in, and a store finder by zip code.
