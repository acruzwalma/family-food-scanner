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
| Daily values, current: adults and children 4 and over, children 1 to 3, infants, pregnancy | Read at FDA |
| Daily values, older set | Inferred from labels; to be read in the 2016 federal rule that replaced them |
| US upper limits: adults, children by age band, infants, pregnancy | Read at NIH |
| EU upper limits: adults and children | Read in the EU opinions and in the agency's own summary (version 11, August 2025) |
| Unit conversions (IU to micrograms, folate equivalents, vitamin A activity, vitamin E forms) | Read at NIH |
| Flagged ingredients with all their names | FDA's directory read; the full table is to be built |
| Evidence grades and "what it is used for" write-ups | A first draft of 45 write-ups is in `docs/supplements-uses.md` |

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

A first draft of 45 write-ups, plus a table of 12 sports and weight-loss ingredients, is in
`docs/supplements-uses.md` for the owner to read. Each says what the substance is, what the body uses
it for (nutrients only), the reasoning behind it paired with what testing showed, the findings, the
amounts, and what is worth knowing. The vitamin and mineral ones rest on NIH's fact sheets for the
public; the herbal ones rest on NIH's topic fact sheets and on the studies in the evidence file.

## Still to do in this step

- Coverage measured on the family's own products, once the owner supplies the list.
- The owner's read of the write-ups.
- The older daily values, read at source.

## Keeping it current: the monthly watch

The owner approved, at step 3, dates on every write-up that turn amber after a year, a "How
current is this?" page, and a monthly watch of the sources. The watch was built on 26 December 2026.

**What it does.** Once a month a job on GitHub runs `scripts/watch-supplement-sources.mjs`. It
looks at every page at NIH, FDA and the EU's food safety agency that the write-ups name: 70 pages.
Each prints the date it was last updated. The job compares that date with the one on record from
when the page was checked (`scripts/supplement-sources.json`), and writes down which pages have
changed and which it could not read. It then gathers the catalogue behind the lists again.

**What it does not do.** It does not read what a page says, and it changes no write-up and no
rule. A person, or a conversation like the ones that built this, reads the changed page, brings
the write-up up to date, and records the page as checked again. It cannot notice a new study that
none of these pages has taken up, and it does not watch published papers or regulations as
printed, which do not change.

**Where its findings go.** Into the app: "How current is this?" lists the changed pages and what
rests on each, and an affected write-up shows "source updated since" in amber with a notice at its
top. And into `docs/supplements-watch.md`, for whoever does the updating.

**Left out on purpose:** FDA's running list of tainted products, which changes constantly. No one
change to it bears on the section, and a flag every month would teach people to ignore flags.

**It costs nothing.** Confirmed at GitHub's documentation on 26 December 2026:

- scheduled jobs on standard runners are free for a public repository;
- GitHub switches a scheduled job off after 60 days with no activity in a public repository. The
  job saves its findings each month, which should count as activity, but that is not confirmed.
  If the job stops, "How current is this?" says so once six weeks have passed without a run, and
  "Run workflow" on the repository's Actions page starts it again;
- a change saved by a job does not publish the site by itself, so the job asks for the publish.

**The sites accept it.** NIH's site turns away a request that does not say what it is. The job says
plainly that it is a monthly check of page update dates, and all 70 pages answered. A site that
refuses on some later day is listed as "could not be read", never as changed, and nothing is done
to get round a refusal.

**The catalogue.** A monthly run that comes back with under four fifths of the products in hand,
or with fewer than three for any kind, changes nothing: that is a bad day at one of the databases,
not news. The new catalogue is also dropped if the app's tests do not pass with it.

**First run.** The 70 pages were recorded as checked on 26 December 2026. For 68 of them the
write-ups also record the page's date, read when the write-up was written; all 68 matched.

