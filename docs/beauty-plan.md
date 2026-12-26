# Beauty section: the plan

A second section of the app for lotions, make-up, shampoos and similar products. It is worked through
in the steps below, in order. Each step ends with the owner's approval before the next begins.

Status: **steps 1 to 4 are done; step 5 (build) is one slice from finished.** Built so far, in
`src/beauty/`: slice 1, the scoring module with its tests; slice 2, the lookup in the beauty
database, the home screen switch and the product page; slice 3, the label editor for beauty with
its own word list for the photo reader; slice 4, the ten kinds of product, search, ranked lists
and "better options"; slice 5, the personal warnings in Settings and a first-time card on the
Beauty home screen. The section is hidden: `#/preview/beauty` or the switch under Settings, More
turns it on for one phone; `#/preview/off` or the same switch turns it off. Slice 6 is turning the switch on for everyone, when the owner says
so. The evidence is in `docs/beauty-evidence.md`, the scoring rules in `docs/beauty-rubric.md`, the
data findings in `docs/beauty-data.md` and the approved screens in `docs/beauty-screens.md`.

Speed, checked on 26 December 2026 on a simulated iPhone slowed four times: with both new sections
built in, the script every phone loads at start had grown from 211 KB to 383 KB. The sections now
load only when used, which brings it back to 220 KB. A scan asks the food and beauty databases at
the same moment, and a list already fetched in a visit is not fetched again.

## Ground rule: the food side does not change

The food scanner works and is in daily use. While the beauty section is built:

- Food scoring, food screens and food data lookups are not edited. Beauty gets its own files
  (`src/beauty/…`), its own rules file and its own scoring module.
- Shared pieces (the barcode camera, the label editor, the "?" help, the photo viewer, storage) are
  reused. Where one of them has to change to serve both, the change is made so that food behaves
  exactly as before, and the food checks below are run to show it.
- Before every push: all unit tests pass (`npm test`), and the browser checks in `checks/` pass.
  A failing food check stops the push.
- Beauty stays behind a switch until it is approved, so the family's phones do not show a
  half-built section.

## Step 1. Research (nothing is built)

The question: what, on the evidence, makes a cosmetic better or worse for the person using it?

For each topic below: retrieve the primary sources, record what they say and how strong the evidence
is, and note where regulators disagree. Claims go into the rubric only with a source retrieved at the
time. Anything remembered and not retrieved is marked as unverified.

Topics:

1. **Ingredients that regulators restrict or ban**, and at what concentration and in which product types.
2. **Contact allergens and sensitizers**: fragrance allergens, preservatives, hair-dye ingredients.
   How common is a reaction, and does it differ for leave-on and rinse-off products?
3. **Irritants**, for people with sensitive skin or eczema.
4. **Ingredients with a debated systemic concern** (for example hormone-related questions). What do
   the regulatory safety reviews conclude, and how does that differ from what consumer apps claim?
5. **Exposure**: leave-on or rinse-off, where on the body, how much, how often, and who (a baby, a
   pregnancy). The same ingredient can matter in a lotion and not in a shampoo.
6. **What a label cannot tell us**: concentrations are not printed, "fragrance" can hide many
   substances, and order on the list is only a rough guide.
7. **How existing rating systems score**, and what the published criticism of them is. Useful for
   ideas and for mistakes to avoid. The app stays original: no other app's name, branding or look.

Sources to look at first (to be retrieved and checked in this step; listed here from memory, unverified):
the EU cosmetics regulation and its annexes, the EU scientific committee's opinions, the US FDA's
cosmetics pages and the 2022 US cosmetics law, the US industry-funded ingredient review panel's
reports, patch-test surveillance studies from dermatology groups, and review articles found through
PubMed.

Output of this step: an evidence table (topic, finding, source, strength of evidence, how sure we
are), and a short list of decisions for the owner.

## Step 2. The rubric, on paper

Built the way the food score was: proposals, then tested on real products before any code.

- Decide what the number means. One overall score? Or a score plus separate personal flags, as
  food has allergens and gut comfort apart from the health score?
- Decide the parts and their weights, each tied to the evidence table.
- Decide what is **personal** and set in Settings (for example fragrance sensitivity, a known contact
  allergy, sensitive skin, pregnancy) and what applies to everyone.
- Decide how product type changes the score (leave-on against rinse-off).
- Decide how to treat what is unknown: an ingredient the app does not recognize, or "fragrance".
- Score 40 to 50 real products by hand across lotion, shampoo, sunscreen, make-up, deodorant and
  baby products. Look for results that make no sense and fix the rubric, not the products.
- The owner approves the rubric.

Sunscreens are a special case: in the US they are regulated as drugs and carry an "active
ingredients" panel (from memory, to be confirmed in step 1). Decide here whether they are in the
first version.

## Step 3. Data

- **The database.** Open Beauty Facts is the sister of the food database. Measured earlier in this
  project: about 83,750 products worldwide and about 6,480 from the US, far fewer than food, and its
  product search works without signing in. Measure, per category, how many of the family's actual
  products are found and how complete the ingredient lists are.
- **The label editor carries more weight here.** Expect many products to be added by photo.
- **Ingredient names.** Cosmetics use a standard naming system (INCI), with Latin plant names and
  chemical names. The photo reader's word list today is food words, so it needs a cosmetics word
  list, built the same way, to correct misread words. One ingredient often has several names; the
  app needs a table of them.
- **Cross-check rules**, as food has: an ingredient list that looks cut off, or is not in English.

Output: coverage numbers, the ingredient table, and a list of what the label editor needs.

## Step 4. Screens, as mock-ups first

- Where beauty lives: a Food / Beauty switch at the top of the home screen is the likely answer.
- What a scan does: look the barcode up as food first, then as beauty, or follow the switch?
- The product page: score, why, the ingredient list with flagged ingredients marked, personal flags.
- The label editor for a beauty product: the same page, with no nutrition section.
- Categories and "better options" for beauty.
- Settings: the personal flags chosen in step 2.

Mock-ups are shown next to each other for approval, as for the last food redesign.

## Step 5. Build, in slices

Each slice is built, tested, shown, and approved before the next.

1. The scoring module and its rules, with unit tests taken from the hand-scored products of step 2.
2. Lookup in the beauty database, and the product page.
3. The label editor for beauty, with the cosmetics word list.
4. Categories, lists and "better options".
5. Settings and first-time setup for the personal flags.
6. The switch is turned on for everyone.

## Step 6. Real use

The family scans what is in the bathroom. Wrong scores, missing products and misread labels come
back as feedback, and the rubric or the reader is adjusted.

## Later, not part of this plan

A shared family database with sign-in, and the other Version 2 items in the README.

Supplements have their own plan, `docs/supplements-plan.md`, which may run in another conversation at
the same time. Read "Two plans at once" there before building.
