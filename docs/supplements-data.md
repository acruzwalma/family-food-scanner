# Supplements section: the data (step 3 of the plan)

Status: **in progress.** Nothing in the app has been built. Tests were run on 25 December 2026.

This step answers: where does a supplement's label data come from, how much of it can be trusted,
and what does the app have to read for itself?

## The short version

1. **The NIH Dietary Supplement Label Database can be used straight from a phone**, free and with no
   account. It can be searched by barcode.
2. **It holds about half of what people actually scan**: 104 of 191 scanned US supplements, or 54%.
   Store brands and newer brands are the usual gaps.
3. **The open food database the app already uses knows most of the missing ones by name and
   ingredient list, but not their amounts.** So for roughly half of all scans, the Supplement Facts
   panel has to be photographed. The label editor carries real weight here, as the plan expected.
4. **The NIH data is typed in by hand and has mistakes.** A cross-check against the percent of daily
   value caught the one clear error among 224 amounts, once it allowed for older labels.
5. **Older labels print older daily values.** 7 of the 74 labels tested did. The app has to know both
   sets or it will raise false alarms.

## Where product data comes from

### The NIH Dietary Supplement Label Database

| Question | Finding | How it was tested |
|---|---|---|
| Does it cost anything or need an account? | No. | Requests made with no key |
| Can a web app on a phone call it directly? | Yes. It answers requests from any website. | The reply carries the header that allows this (`access-control-allow-origin: *`) |
| Can a product be found by its barcode? | Yes: a search for the 12 digits returns the product. One barcode often returns several versions of the label from different years. | Searched a known barcode; got 3 versions of one product |
| How big is it? | About 215,000 labels, counting old versions and products no longer sold. | Worked out from the share the search reports |
| How fresh is it? | Of the 104 products found, the newest version was from 2024 or 2025 for 32, from 2020 to 2023 for 57, and older for 15. 12 were marked as no longer sold. | The coverage test below |

**What each label record holds, and what the scoring rules need from it:**

| The rules need | In the record? |
|---|---|
| Each ingredient with its amount and unit | Yes |
| The chemical form ("as magnesium citrate") | Yes, as a list of forms on each ingredient |
| Blends and what is inside them, with or without amounts | Yes: ingredients nested under the blend |
| Serving size and how many servings a day | Yes, including separate doses for children and adults. Wrong for one product taken three times a week |
| Who the product is for (children, pregnancy, adults) | Yes |
| Other ingredients | Yes |
| Seals on the pack | As free text copied from the pack. Real testing seals and empty claims ("GMP", "made in USA") sit in the same field, so the app needs a list of the wording that counts |
| The kind of product (weight loss, pre-workout) | No. Only a broad type such as "Botanical" or "Other combinations". The app has to work it out from the name and the ingredients |
| A standard name for each ingredient | Yes: each ingredient carries a group name, so "Vitamin D3" and "Cholecalciferol" both come back as "Vitamin D" |

### Coverage: how many real products are in it

The family's own products are the real test, and that list is still needed from the owner. As a
stand-in, barcodes of supplements that people in the US have scanned were taken from the open food
database, using the same open search the app uses, and each was looked up at NIH.

| | Products |
|---|---|
| Scanned US products filed under "dietary supplements" that were looked at | 1,043 |
| Of those, clearly supplements by name (the rest were mostly protein bars and drinks) | 191 |
| **Found at NIH by barcode** | **104 (54%)** |
| Not found at NIH | 87 |
| Of the 87, with an ingredient list in the open food database | 77 |

A match was counted only when the barcode on the NIH record was the same number.

- **Found more often:** national vitamin brands.
- **Missing more often:** store brands, and newer brands sold online.
- **The sample has limits.** It is 191 products, chosen by name from one category, and the category
  is untidy. The true figure for this family could be higher or lower.

### The open food database as a second source

Fourteen of the missing products were opened there. Eleven had an ingredient list. Six had some
vitamin or mineral amounts, entered in the database's food format, which has no place for a
supplement's daily dose, forms or blends. So it can supply a name, a picture and the "other
ingredients", and tell the app the product is a supplement. It cannot supply the Supplement Facts.

### Proposed order of lookup

1. A label the person has photographed and saved for this barcode.
2. The NIH database, by barcode, taking the newest version.
3. The open food database, for the name and ingredient list, with a prompt: "Photograph the
   Supplement Facts panel to score this product."
4. Nothing found: the label editor from the start.

Where the NIH version is more than three years old, the page says so and offers the label editor.
What a scan does when a barcode could be a food or a supplement is a screen question for step 4.

## Checks on the data

The NIH records are typed in by hand. Three mistakes turned up among the 74 labels used so far.

| Mistake found | The check that catches it |
|---|---|
| A multivitamin's vitamin C entered as 60 micrograms; the pack says 60 milligrams | The amount and the percent of daily value do not agree |
| A product's folic acid entered in milligrams, 1,000 times too much | An amount far beyond anything sold; a part larger than the whole it sits under |
| A capsule taken "three times weekly" entered as three a day | The directions text mentions weeks while the daily count is above one |

**The percent-of-daily-value check, tested.** For every vitamin and mineral with a stated percent,
the app works out what the percent should be from the amount.

| | Amounts |
|---|---|
| Checked | 224 |
| Agree with today's daily values | 191 |
| Agree only with the older daily values (7 older labels) | 32 |
| Agree with neither | 1: the vitamin C mistake above |

So the check works, with no false alarms in this test, provided it knows both sets of daily values.
The older set was inferred here from the labels themselves; it has to be read at the source before
it goes into the app.

**Other checks proposed** (the same ones apply to a label read from a photo):

- A unit that does not fit the nutrient (vitamin D in grams).
- The parts of a blend adding up to more than the blend.
- No serving size, or no ingredient with an amount.
- A daily amount more than 100 times the upper limit: treated as a misreading until confirmed.
- Two versions of the label for one barcode that disagree by a factor of ten or more.

A product that fails a check shows its score as "estimated" and asks the person to look at the label,
as the food side does.

## Names

- **Ingredients.** The 74 labels held 457 ingredient lines under 119 different names, which the
  database's own group names reduce to 103. The app can lean on those group names for database
  products. A label read from a photo needs the app's own table of names and forms.
- **Other names for flagged ingredients.** FDA's directory lists 84 ingredients with their other
  known names. The paper test showed why this matters: DMAA appeared as a trade name, and caffeine
  as a chemical name. The table of flagged ingredients must carry every listed name.
- **Seals.** A list of the exact wording that counts as a recognised testing seal.
- **Kinds of product.** Word lists for the risky kinds ("fat burner", "pre-workout", "testosterone",
  "male enhancement") and for melatonin and "brain" products.

## Reference tables the app needs

All of these exist in `docs/supplements-evidence.md` and `docs/supplements-rubric.md` and become
data files in step 5, each with its source and date.

| Table | State |
|---|---|
| Daily values, current | Read at FDA |
| Daily values, older set | Inferred from labels; to be read at source |
| US upper limits: adults, children by age band, infants, pregnancy | Read at NIH |
| EU upper limits: adults and children | Mostly read in the EU opinions; zinc, iodine, magnesium and niacin only as quoted by reviews; children's zinc, copper and niacin missing |
| Unit conversions (IU to micrograms, folate equivalents, vitamin A activity, vitamin E forms) | Read at NIH |
| Flagged ingredients with all their names | FDA's directory read; the full table is to be built |
| Evidence grades and "what it is used for" write-ups | A first draft of 42 write-ups is in `docs/supplements-uses.md` |

## What the label editor has to learn

The food editor reads an ingredient list and a Nutrition Facts panel. A supplement needs:

1. **The Supplement Facts panel**: each line as ingredient, amount, unit and percent of daily value.
2. **Units the food side never sees**: mcg, IU, CFU, "mcg DFE", "mcg RAE", "mg NE", billions.
3. **Forms in brackets**: "(as magnesium citrate)", "(as d-alpha tocopherol)".
4. **Indented lines**: the contents of a blend, with or without amounts, and the blend's total.
5. **A dagger instead of a percent**: "Daily Value not established".
6. **Serving size and directions**: "2 gummies", "take 1 to 3 times daily", doses by age.
7. **"Other ingredients"**, read the way the ingredient list is read today.
8. **Who it is for**, when the panel has columns for children and adults.
9. **Seals and warning boxes**, typed or ticked by the person; reading logos from a photo is not
   attempted.

This is the largest piece of new reading work. It is built on the supplement side's own files and
leaves the food editor as it is.

## The "what it is used for" write-ups

A first draft of 42 write-ups, covering about 46 ingredients, is in `docs/supplements-uses.md` for the
owner to read. The vitamin and mineral ones rest on NIH's fact sheets for the public; the herbal ones
rest on the studies in the evidence file.

## Keeping it current (approved by the owner on 25 December 2026)

The app has no server and never rewrites its own health information. Three kinds of information
age at three different speeds:

| What | Where it lives | How it stays current |
|---|---|---|
| A product's label | Fetched from the NIH database at each scan | By itself: the app always shows NIH's newest version, with its year. A label the person photographed stays as saved, with its date |
| The rules: upper limits, the list of ingredients FDA has acted on, the scoring rules | Files inside the app, each with its source and the date it was checked | Edited by hand and published. Phones pick up a new version by themselves, as they do today |
| The "what it is used for" write-ups | Files inside the app, each with its sources and the date it was checked | The same |

**How a change is noticed.** The owner chose a free monthly watch. A small script, run automatically
by GitHub once a month, looks at the sources the app relies on and reports which have changed: the
"updated" date on each NIH fact sheet, the date and the list of entries in FDA's ingredient
directory, and PubMed for a retraction or correction of any study the app cites and for new
top-level reviews of each ingredient. It changes nothing in the app. It only produces a list, and a
person then reads the changed sources and rewrites what needs rewriting. Both NIH and FDA pages
carry a date the script can read (confirmed on 25 December 2026).

The watch is built in step 5, together with the data files it watches. Before it is built, two
things are confirmed: that GitHub runs a monthly script free for this repository (believed, from
memory), and where the list goes so that the owner sees it.

Also approved:

- **Every write-up and every flag shows the date it was last checked.** After a year the date turns
  amber and the page says "Last checked over a year ago. Research may have moved on."
- **A page in Settings, "How current is this?"**, lists each part with its date and a short log of
  what changed.
- **Health wording is never changed by a script.** A source that changes produces a task for a
  person, not an edit.
- **A study the app cites that is retracted** is removed at the next check. One such study was
  already caught in step 1.

## Screens: first mock-ups (shown to the owner on 25 December 2026)

Step 4 covers screens in full. These were drawn early because the owner asked how the new
information would be displayed. They reuse the food page's parts: the score ring, the "why" list,
the amount scales and the folded sections.

- **Order of the page:** a caution banner if there is one, the score, the "What it is used for" card
  directly under it (the owner's choice), why this score, how the amount compares, then notes.
- **The card on the product page** is short: one line on what the ingredient is, up to three
  findings, the date checked, and "Read more".
- **The full write-up** opens on its own page with a source under each line and the list of sources
  at the foot.
- **Amounts.** The owner asked for more on what amount is used for what. The write-ups now give the
  recommended daily amount and the amount each study used, and the product page shows the
  product's own amount on a scale between the daily need and the upper limit.
- **A product with many ingredients** shows one card for the kind of product (a multivitamin), with
  each vitamin and mineral one tap away. A product with several main ingredients shows the card for
  its first, and says how many of the others have a write-up.

## Still to do in this step

- Coverage measured on the family's own products, once the owner supplies the list.
- The owner's read of the write-ups.
- The older daily values and the remaining EU limits, read at source.
