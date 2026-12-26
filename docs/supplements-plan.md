# Supplements section: the plan

A section of the app for vitamins, minerals, herbal products, fish oil, probiotics and similar
supplements. It is worked through in the steps below, in order. Each step ends with the owner's
approval before the next begins.

Status: **steps 1 to 5 are done. The section is on for everyone**, turned on by the owner on
26 December 2026. Step 6, real use, is under way: the family scans what is in the cupboard, and
wrong scores, missing products and misread labels come back to be fixed.

A phone can hide the section in Settings, under More. The addresses `#/preview/supplements-off`
and `#/preview/supplements` do the same from a browser. Built so far, in `src/supplements/`:

- slice 1, the scoring module, its rules and reference tables, and the reader for an NIH label
  record, with tests taken from the 73 products scored by hand;
- slice 2, the lookup by barcode in the NIH database, the product page, the "what it is used for"
  cards and write-up pages, the amount scales, a first Supplements home screen, and the third entry
  in the home screen switch and in where a scan goes.

- slice 3, the label editor: a Supplement Facts panel photographed and read on the phone into
  rows, or typed by hand, with cross-checks that send the person back to the bottle. A product NIH
  does not hold can now be scored, a record can be corrected, and a product with no barcode added.

- slice 4, the lists: twelve kinds of product on the home screen, each with a list in order of
  score; "better options" from a product page; a search of the NIH database by name; and a guard
  that leaves a database record unscored when one of its figures cannot be right.

- slice 5, the settings: a child in the household by age, and the pregnancy switch shared with
  beauty; the banners they add to a product's page; a first-time card on the Supplements home; and
  the two pages "How the supplement score works" and "How current is this?".

- slice 6, the monthly watch: a job GitHub runs once a month looks at the 70 source pages the
  section rests on, notes which have been updated since they were checked, and gathers the
  catalogue behind the lists again. The app shows what it found on "How current is this?".

- the last of step 5: the section shows on every phone, with a switch under Settings, More, for a
  phone that would rather hide it. The evidence is in
`docs/supplements-evidence.md`, the scoring rules in `docs/supplements-rubric.md`, the data findings
in `docs/supplements-data.md`, the "what it is used for" write-ups in `docs/supplements-uses.md` and
the approved screens in `docs/supplements-screens.md`.

This plan is separate from `docs/beauty-plan.md`. The two can be researched at the same time, in
separate conversations. See "Two plans at once" at the end.

## Ground rule: the food side does not change

The food scanner works and is in daily use. While the supplements section is built:

- Food scoring, food screens and food data lookups are not edited. Supplements get their own files
  (`src/supplements/…`), their own rules file and their own scoring module.
- Shared pieces (the barcode camera, the label editor, the "?" help, the photo viewer, storage) are
  reused. Where one has to change to serve both, the change is made so that food behaves exactly as
  before, and the food checks are run to show it.
- Before every push: all unit tests pass (`npm test`), and the browser checks in `checks/` pass.
  A failing food check stops the push.
- Supplements stay behind a switch until approved, so the family's phones do not show a half-built
  section.

## What this section is, and is not

It rates **the product in the bottle**: what is in it, how much, in what form, and how far the label
can be trusted. It does not tell anyone whether they should take a supplement, and it does not
replace a doctor or pharmacist. Every screen that could be read as advice says so.

Protein powders, bars and shakes are already rated on the food side by the protein rating. Step 2
decides where the line between the two sections runs. The food side's handling of them stays as it is.

## Step 1. Research (nothing is built)

The question: what, on the evidence, makes one supplement product better or worse than another of
the same kind?

For each topic: retrieve the primary sources, record what they say and how strong the evidence is.
Claims go into the rubric only with a source retrieved at the time. Anything remembered and not
retrieved is marked as unverified.

Topics:

1. **Dose against reference values.** Daily values, recommended intakes and tolerable upper limits,
   by nutrient and by age, sex and pregnancy. How much above 100% is ordinary, and where does harm
   begin?
2. **Form of the ingredient.** Where the form changes how much is absorbed or tolerated, and where
   the claimed differences are marketing.
3. **Does the bottle hold what the label says?** Independent testing programs and what their seals
   mean. Published findings on products that were under-dosed, over-dosed or contaminated.
4. **Proprietary blends**, where amounts of each ingredient are not given.
5. **Ingredients with known safety problems**: those regulators have warned about, liver injury from
   herbal and bodybuilding products, stimulants, and categories with a record of hidden drugs.
6. **Interactions and people at higher risk**: with common medicines, in pregnancy, in children,
   before surgery. What can a label-based app responsibly flag, and how should it word it?
7. **Other ingredients**: fillers, colors, sweeteners, allergens in the capsule or tablet.
8. **Evidence that the ingredient does anything**, for the common ones. Decide in step 2 whether the
   score includes this at all, or whether it is shown apart from the score.
9. **How existing rating systems score supplements**, and the published criticism of them. Useful
   for ideas and for mistakes to avoid. The app stays original.
10. **How supplements are regulated**, and what that means for trusting a label.

Sources to look at first (to be retrieved and checked in this step; listed here from memory, unverified):
the US National Institutes of Health's Office of Dietary Supplements fact sheets, the reports that
set the reference intakes and upper limits, the US FDA's supplement pages and warning lists, the
European food safety agency's opinions on upper limits, the US government's liver-injury reference
for supplements and herbs, the standards of the independent testing programs, and reviews and
trials found through PubMed.

Output of this step: an evidence table (topic, finding, source, strength of evidence, how sure we
are), and a short list of decisions for the owner.

**Done.** The evidence table is `docs/supplements-evidence.md`. The owner's decisions, made on
25 December 2026:

1. **What the number means:** how well made and sensibly dosed the product is. Evidence that an
   ingredient does anything is shown beside the score, not inside it.
2. **Upper limits:** both Europe's and the US's are shown where they differ. Passing the stricter
   European limit earns a note; passing the US one earns a stronger flag.
3. **Personal settings:** age group, and "pregnant or could become pregnant", kept on the phone.
   Medicine interactions are shown to everyone as a short note; nobody's medicines are stored.
4. **Risky categories:** weight-loss, sexual-enhancement, bodybuilding and pre-workout products carry
   a standing caution whatever the label says.
5. **Testing seals:** a plus for having one, no penalty for lacking one.
6. **Proprietary blends:** treated as "amounts unknown", which keeps the product out of the top band.
7. **Ingredients regulators have acted on:** a firm flag that overrides the score.
8. **Herbs with rare liver injury:** an information note, not a lower score, except where a regulator
   has set a limit (concentrated green tea extract, red yeast rice).
9. **Form of the ingredient:** a small part of the score, only for the few forms where the evidence
   shows a difference.
10. **Order of building:** ordinary vitamins and minerals first, then fish oil and probiotics, then
    herbal and sports products.
    *Changed by the owner on 25 December 2026: all the kinds are built together.*

## Step 2. The rubric, on paper

Built the way the food score was: proposals, then tested on real products before any code.

- Decide what the number means. A product-quality score? With evidence of benefit shown beside it
  and not inside it?
- Decide the parts and their weights, each tied to the evidence table.
- Decide what is **personal** and set in Settings (for example age group, pregnancy, an allergy) and
  what applies to everyone.
- Decide how to treat a dose above the upper limit, a proprietary blend, a missing testing seal, and
  an ingredient the app does not recognize.
- Decide the wording of every flag about interactions or risk, so that it informs without giving
  medical advice.
- Decide the line between this section and the food side's protein rating.
- Score 40 to 50 real products by hand: a multivitamin, vitamin D, magnesium, fish oil, a probiotic,
  a herbal product, a pre-workout, a children's vitamin, a prenatal. Look for results that make no
  sense and fix the rubric, not the products.
- The owner approves the rubric.

## Step 3. Data

- **Where product data comes from.** A supplement label has a "Supplement Facts" panel: each
  ingredient with an amount and a percent of daily value, then "other ingredients". That is unlike a
  food label and unlike a cosmetic's list. Find out which free sources hold this for US products and
  measure how many of the family's actual products are in them. The US National Institutes of Health
  publishes a label database for supplements. It answered a test request at no cost and without an
  account on 25 December 2026; whether the app can reach it from a phone is still to be confirmed.
- **The label editor carries more weight here.** The photo reader has to learn the Supplement Facts
  panel: ingredient, amount, unit (mg, mcg, IU, CFU), percent of daily value. This is the largest
  piece of new reading work.
- **Ingredient names.** One nutrient has many names and forms. The app needs a table of them, and a
  word list for the photo reader.
- **Reference values** as a table in the app, with their source and date.
- **Cross-check rules**: an amount that cannot be right, a unit that does not fit, a percent of
  daily value that does not match the amount.

Output: coverage numbers, the ingredient and reference tables, and a list of what the label editor
needs.

## Step 4. Screens, as mock-ups first

- Where supplements live: beside Food on the home screen (and beside Beauty if that section exists
  by then).
- What a scan does when the barcode could be a food or a supplement.
- The product page: score, why, each ingredient with its amount against the reference values, flags.
- The label editor for a supplement: the Supplement Facts panel in place of Nutrition Facts.
- Settings: the personal items chosen in step 2.
- The standing note that this is not medical advice: where it appears and how it reads.

Mock-ups are shown next to each other for approval.

## Step 5. Build, in slices

Each slice is built, tested, shown, and approved before the next.

1. The scoring module, reference tables and rules, with unit tests taken from the hand-scored
   products of step 2.
2. Lookup in the chosen data source, and the product page.
3. The label editor for supplements, with the Supplement Facts reader.
4. Lists and "better options".
5. Settings and first-time setup.
6. The switch is turned on for everyone.

## Step 6. Real use

The family scans what is in the cupboard. Wrong scores, missing products and misread labels come
back as feedback, and the rubric or the reader is adjusted.

## Two plans at once

Beauty and supplements can be researched in two conversations at the same time: steps 1 and 2
change nothing in the app.

Building is different. Two conversations that both change the app can overwrite each other. From
step 3 on:

- Work on one section at a time where possible.
- Each conversation fetches the latest `main` before it starts a piece of work and again before it
  pushes, and stops to say so if the other has changed the same file.
- Shared pieces (the home screen switch, the label editor, Settings) are changed by one conversation
  only, agreed with the owner first.
