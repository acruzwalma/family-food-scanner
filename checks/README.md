# Browser checks

Each script drives the built app in a simulated iPhone and prints PASS or FAIL lines. They use the
real food database (`beauty.cjs` and `supplements.cjs` play their databases with canned answers), so run them one at a time with a pause between: run together, the database
starts refusing requests and checks fail for no fault of the app.

```bash
npm run build
```

```bash
npx vite preview --port 4173 --strictPort
```

```bash
node checks/ui.cjs
```

Set `BASE` to check the live site instead of the local build (every script but `run.cjs`).

| Script | What it covers | Needs |
| --- | --- | --- |
| `run.cjs` | First-time setup, scanning with a fake camera, a result, a list, a label photo, history, settings | |
| `h.cjs` | The score breakdown and the "why" lists | |
| `ui.cjs` | Help behind "?", the scan button, the product page order, pinch-zoom, the compact editor and settings | `photos/mac.jpg` |
| `editor.cjs` | The pencil and the one label editor, adding and editing | `photos/mac.jpg`, `photos/bar-upright.jpg` |
| `ind.cjs` | The "?" that explains an industrial ingredient | |
| `home.cjs`, `hometab.cjs` | The home screen and the Search tab | |
| `stall.cjs` | A food database that does not answer | |
| `camera.cjs` | Asking for the camera again after a refusal | |
| `repeats.cjs` | Repeats of one product folded together in a list | |
| `similar.cjs` | "See healthier options" | product codes, below |
| `treenut.cjs` | The tree-nut allergen | product codes, below |
| `stores.cjs` | The row of stores along the top of a category, and the database's label photos on a product page | |
| `look.cjs` | The look: the floating frosted bottom bar, and the food product page with its large score, the light in the score's color, the small square photo and solid allergy warnings | |
| `beauty.cjs` | The beauty section: on for everyone and hidden on a phone that turns it off, the home screen switch, which section a barcode goes to, the product page, the label editor, the lists and better options, the personal warnings in Settings | `beauty-label.png`, a drawn label kept beside it |
| `supplements.cjs` | The supplements section: on for everyone, hidden by a switch in Settings, the third entry in the home screen switch, which section a barcode goes to, the product page, the amounts, the write-ups, the label editor reading a Supplement Facts panel on the device, a record with a figure that cannot be right, the lists by kind, better options and search, and the settings with their banners | `supplement-label.png`, a drawn label |

```bash
EXTRUDED=0016000275263 RICE=0017400106959 HUMMUS=0040822020114 BAR=0722252660046 OATS=0003000001020 SPORTS=0052000135176 node checks/similar.cjs
```

```bash
ALMOND=0016000147652 PEANUT=0099482482220 COCONUT=0744473000319 MAY=0078742365466 node checks/treenut.cjs
```

## The two photos

`ui.cjs` and `editor.cjs` read two real photos of snack-bar wrappers, taken on a phone. They are the
owner's photos and are not kept in this public repository. Put them in `checks/photos/` (ignored by
git), or point `PHOTOS` at the folder that holds them. Without them, ask the owner for a photo of an
ingredient label and adjust the expectations that depend on what the photo says.

A check that fails after a change to the screens is often the check being out of date. Read what it
expected before changing the app.
