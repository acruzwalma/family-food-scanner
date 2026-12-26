# Supplements section: the screens (step 4 of the plan)

Status: **approved by the owner on 25 December 2026**, with the answers recorded at the end.
Mock-ups of thirteen screens, lettered A to M, were shown to the owner. They reuse the food page's
parts: the score ring, the "why" list, the amount scales, the folded sections, the switch and the
settings rows.

## Already chosen by the owner

1. **The "What it is used for" card sits directly under the score.**
2. **Every write-up and flag shows the date it was last checked**, and the date turns amber after
   one year.
3. **Amounts are shown**: the recommended daily amount, the amount each study used, and the
   product's own amount on a scale between the daily need and the upper limit.
4. **"In your body" and "The idea, and what testing showed"** are part of the full write-up. The
   idea never appears in the short card on the product page.
5. **No "People take it for" row.**

## The screens

**Home, Supplements selected (J).** The section switch, Food | Beauty | Supplements; the "Scan a
barcode" button; one line saying what the section does; tiles by kind of product; "No barcode? Add
a label"; the line "Rates the product in the bottle. Not medical advice." All the kinds are live:
Multivitamins, Vitamin D, B vitamins, Minerals, Children's, Prenatal, Fish oil, Probiotics, Herbal,
Sports and weight loss, Sleep.

**Product page (A, B, C, G).** Top to bottom:

- a caution banner, when the product is a risky kind or has St John's wort, and any personal banner;
- the product's photo, name and daily serving;
- the score ring with "Supplement score", the band word, a testing-seal badge when there is one, and
  "See why";
- the line "Rates the product in the bottle, not whether you need it";
- the "What it is used for" card: one line on what the ingredient is, up to three findings, the date
  checked, and "Read more";
- "Why this score": one line for each thing that took points off, and a green line for what is in
  its favour;
- "How this amount compares": the product's daily amount on a scale between the daily need and the
  upper limit, for each vitamin and mineral. A product with many is folded to one line;
- notes shown to everyone, such as medicines the ingredient can interfere with;
- the ingredient list, with other ingredients folded.

**A product with many ingredients (B).** One card for the kind of product, with each vitamin and
mineral one tap away.

**A risky kind of product (C).** The amber caution above the score. A blend shows as one line:
"9 ingredients, amounts hidden. Nothing to check."

**The full write-up (D, H, I).** What it is; in your body; the idea and what testing showed; what
the research found, with the amount studied and the source under each line; worth knowing; how
much; the not-a-dose line; the sources.

**A write-up over a year old (E).** A grey notice at the top and the date in amber.

**How current is this? (F).** Reached from Settings. Each part of the section with the date it was
last checked, and a short log of what changed.

**A product that is not in the NIH database (K).** Its name and ingredient list from the open food
database when it has them; a "Not scored yet" notice; one button, "Photograph the Supplement Facts
panel"; the "What it is used for" card, which does not depend on the amounts.

**The label editor for a Supplement Facts panel (L).** Product name; who it is for (Adults,
Children, Pregnancy); one serving and times a day; the Supplement Facts as rows of ingredient, form,
amount and percent of daily value, read from the photo and editable; a blend as a row with its
contents indented and "amounts not given"; a "Please check" line under any row that fails a
cross-check; seals as ticks, filled in from the photo when the seal's words are found and
changeable by the person; "Photograph the other ingredients"; "Save and
score".

**Settings, Supplements (M).** "A child in the household", by age band; "Pregnant or could become
pregnant"; links to "How current is this?" and "How the supplement score works"; the line that
these stay on the phone and that no list of medicines is kept.

## What this section needs from the shared pieces

The beauty conversation builds the home screen switch, the label editor and Settings. This section
leaves them alone. This is what it needs from each.

| Shared piece | What supplements needs |
|---|---|
| The home screen switch | A third entry, Supplements, which is one line in `SECTIONS`. The home screen then has to show the supplements home when that entry is chosen |
| Where a scan goes | A third place to look: the NIH database, by barcode. One rule of its own: a barcode the food database files under dietary supplements, and that is not a protein powder, shake or bar, belongs to Supplements even when the person is in Food. Otherwise a vitamin opens as a food with no score |
| The preview switch | `#/preview/supplements`, working like the beauty one, so the section stays hidden until approved |
| The label editor | The photo reader has to hand back lines with their position on the page, so that columns (amount, percent) and indented lines (inside a blend) can be told apart. It also has to accept a supplement word list. The Supplement Facts rows, the cross-checks and the seal ticks are built on the supplement side |
| Settings | A Supplements group with the two settings above and the two links. One question for the owner: beauty already has a pregnancy switch |
| History and lists | A way for a supplement page to be remembered, as food and beauty pages are |

## The owner's answers

1. **Product kinds.** The owner asked for more product lines to be built, not shown greyed as
   "coming later". Fish oil, probiotics, herbal and sports products are built along with vitamins
   and minerals. The scoring rules already cover them: the paper test included all of them. This
   replaces decision 10 in the plan.
2. **One pregnancy switch**, read by both beauty and supplements.
3. **A vitamin scanned while in Food opens in Supplements** straight away.
4. **The label editor reads a photo.** The owner wants a photo label editor for supplements, as for
   food and beauty, and that is what screen L is: the Supplement Facts panel is photographed, read
   into rows, and can be corrected. For testing seals, the reader looks for the seal's words in the
   photo ("USP Verified", "NSF Certified for Sport") and ticks the seal when it finds them; the
   person can change the tick. It does not try to recognise a logo that has no words.
5. **The order of lookup** is approved: a saved label, then the NIH database, then the open food
   database with a prompt to photograph the panel.

## What is built, and where it differs from the mock-ups

Built on 25 December 2026, behind the preview address: the product page (A, B, C, G), the write-up
page (D, H, I) with its over-a-year notice (E), the page for a product NIH does not hold (K), and a
first home screen (J). Where the built screens differ from the mock-ups:

- **The short mark on the amount scale is the Daily Value**, the figure behind the "% Daily Value"
  on a US label, read from FDA's table for the age group the label is for. The mock-up called it
  "Daily need" and used NIH's recommended amount. The two are close but not always the same
  (vitamin D: 20 mcg against 15 mcg). The Daily Value was chosen because FDA publishes one for every
  nutrient and every age group in one table. The recommended amounts are in the write-up.
- **The three-row table under the scale is one line**: the percent of the Daily Value, and where
  the amount sits against the US and EU limits.
- **The findings on the card are the first sentence of each finding in the approved write-up**, not
  a shorter rewording. A health statement is not reworded without the owner seeing it.
- **No product photo.** The NIH database has none, so a pill symbol stands in.
- **The home screen has no tiles yet.** Tiles lead to lists by kind, which come with the lists.
  It has the scan button, "Recently opened" and a way to browse all the write-ups.
- **The page for a product NIH does not hold has no photograph button yet.** It says the photo
  reader is the next piece.
- **When a label does not say which form of niacin it holds**, the page says so and shows the
  stricter limits. Most multivitamins use niacinamide, which the stricter limits do not apply to.

How the shared pieces were extended, with the owner's go-ahead: `SECTIONS` in `src/beauty/state.js`
has a third line, and each line can say whether its section is on for this phone; `Find.jsx` has a
third place to look; `app.jsx` has the supplement addresses. With supplements off, all three behave
as before. One fix reaches the beauty side: a preview address opened in a fresh tab now shows the
switch at once. Before, it appeared only after the app was reopened.

## The label editor, as built (screen L)

Built on 26 December 2026. Reached from the pencil on a product page, from "Photograph the
Supplement Facts panel" on a product NIH does not hold, and from "No barcode? Add a label" on the
home screen. What is saved wins over the NIH record and can be removed again.

It holds: product name and brand; who it is for (Adults, Children with three age bands,
Pregnancy); one serving and times a day; the Supplement Facts as rows; the testing seals as ticks;
the other ingredients. The photo is shown first so the Supplement Facts box can be marked with a
dragged box, as in the food editor.

**How a photo becomes rows.** The reader is the one the food and beauty editors use; nothing was
changed in it. The supplement side takes its text apart line by line: the ingredient, the form in
brackets, the amount, the unit and the percent. It knows the units the food side never sees (mcg,
IU, "mcg DFE", billions of CFU), a dagger in place of a percent, the folic acid inside a folate
figure, and a label with two columns. Lines with no amount under a blend become the blend's
contents. Calories, sugars and the like are left out. Misread names are mended against 1,308 words
taken from 1,791 NIH label records. The other ingredients, the serving, "twice daily" and the words
of a testing seal are picked up when the photo shows them.

**Nothing read from a photo is trusted as it stands.** A line is marked "Please check" when the
reader was unsure of it, when its name holds no word the app knows, when its amount was lost, when
its percent does not go with its amount (a unit a thousand times out, a dropped digit), or when
the amount is four or more times the upper limit. The app never changes a figure by itself.

**The percent check is wide on purpose.** It allows a factor of four either way, because labels
printed before the Daily Values changed in 2016 give different percents. Only today's Daily Values
are used: the older ones could not be read in one table at FDA, so they are not in the app.

**How well it reads real photos.** Tried on 13 photos of supplement labels from the open food
database, read with the app's own reader:

- the two close, sharp photos at a phone's full size came back right, name, amount, unit and percent;
- a third at full size, of a round tub, kept the name and lost the amount at the curved edge. The
  line is kept with "No amount was read", for the amount to be typed;
- the rest were small copies or whole bottles photographed from a distance, and came back mostly
  unclear. The editor says so and asks for a closer photo.

So a photo is a head start when it is close, straight and sharp, and typing is the fallback. A
panel on a dark or strongly curved bottle is the weakest case. This is the same reader and the same
limits as the food side.

**Where it differs from the mock-up.** The form sits in the same box as the ingredient ("Vitamin D3
(as cholecalciferol)") and not in a box of its own, which keeps a row to two lines on a phone. Not
built: a kind-of-product question. A risky kind is recognised from the product's name, as before;
claims printed elsewhere on the pack are not asked for.

## Lists, "better options" and search, as built

Built on 26 December 2026.

**The kinds.** Twelve tiles on the Supplements home: Multivitamins, Vitamin D, B vitamins,
Vitamins A, C, E and K, Minerals, Children's, Prenatal, Fish oil and omega-3, Probiotics, Herbal and
other, Sports and weight loss, Sleep. That is the approved eleven plus "Vitamins A, C, E and K",
added so that a vitamin C or vitamin E product has a list to be compared in. "Herbal" became
"Herbal and other" because it also holds glucosamine, collagen and coenzyme Q10, which are not herbs.

**Which kind a product is** is told from what it holds and who it is for, not only from its name.
Who it is for comes first: a children's probiotic is compared with children's products, a prenatal
with prenatals. Every risky kind goes to Sports and weight loss.

**Where a kind's list comes from.** The NIH database cannot say which products are widely sold,
and its search returns names without amounts, so ranking a list live would take dozens of requests
each time. A list is therefore a catalogue kept in the app: for each kind, the most-scanned US
products in the open food database that NIH also holds, with their labels as NIH recorded them.
175 products, 14 to 16 for most kinds and 6 for probiotics, which the food database mostly knows
as yogurts. The catalogue stores labels, not scores: the phone works each score out with the rules
of the day. `node scripts/build-supplement-catalogue.mjs` gathers it again; it was last run in
December 2026. Products the person has scanned or added join the list of their kind.

**The order.** Highest score first. Many supplements score the same, so the list does not number
them. Among equals, one with a recognised testing seal comes first, then the order is by brand.
The list says that a higher score means less of concern was found on the label, not that the
product works better.

**Better options.** A button under the score opens the list of the product's kind with the product
marked in it and a line saying how it stands: "The one you were looking at scores 49. 16 of the 16
others here score higher." At 100 the button reads "See others of this kind".

**Search.** Typed words are looked up in the whole NIH database, for products still on sale: one
request for the names, then one for each label, 24 at most. A product with no barcode on file
opens by its NIH label number.

**A figure that cannot be right.** Three of the first catalogue's well-known products came back
with scores of 0 and 24. Their NIH records had milligrams typed where the label says micrograms:
vitamin A at 1,050 mg, vitamin D at 25 mg, folic acid at 100 mg, each some 250 times the upper
limit. A database record is now left unscored when an amount is 50 or more times an upper limit
(100 for the limits set for stomach upset or flushing), or when an amount is far too small for the
percent printed beside it and that percent points over a limit. The page names the figure, says the
app does not guess, and opens the label editor on the record with the line queried. Such a product
is left out of lists and counted. The highest real doses met in the research stay well under these
lines, and what the person enters from the bottle is scored as they gave it.

## Settings and banners, as built (screen M, and F)

Built on 26 December 2026.

**In Settings**, a Supplements part, shown only on a phone with the section on: "A child in the
household" as five ages that can each be ticked (under 1, 1 to 3, 4 to 8, 9 to 13, 14 to 18);
"Pregnant or could become pregnant"; buttons to "How the supplement score works" and "How current
is this?"; and the line that these stay on the phone and that no list of medicines or conditions
is kept. The same two settings are offered once, in a card at the top of the Supplements home, the
first time it is opened.

**One pregnancy switch.** It is the beauty section's own switch, read and written from both
places, as the owner chose. Turning it on in one turns it on in the other.

**The banners** sit above the score, the most serious first, and never change the number. None
says a product is right for anyone.

| Setting | Banner | When |
|---|---|---|
| A child | Red: "Above the upper limit for a child of 1 to 3", with each amount and its limit | A children's product whose amount, at the label's largest serving, is at or over the US limit for an age that is ticked. The youngest such age is named |
| A child | Amber: melatonin, with the count of poison-centre reports | Any product with melatonin |
| A child | Amber: iron, a leading cause of fatal poisoning under 6 | Any product with iron, when an age under 9 is ticked |
| Pregnancy | Red: preformed vitamin A at or above the pregnancy limit | 3,000 mcg a day or more (NIH) |
| Pregnancy | Red: vinpocetine | FDA's advice to women who are or could become pregnant |
| Pregnancy | Amber: red yeast rice; green tea extract | The warnings EU rules require on their labels |
| Pregnancy | Note: the herbal ingredients, by name | "Most herbs have not been tested in pregnancy"; only ginger had trial evidence of no harm |
| Pregnancy | Grey: what a prenatal holds: folic acid, iodine and iron, and how much | A prenatal; with the task force's 400 to 800 mcg of folic acid beside it |

Two readings of the approved rules worth knowing:

- **Melatonin and iron banners show on adult products too**, not only on children's ones. The
  danger the evidence describes is a child getting into a bottle at home, whoever it was bought for.
- **Ages 9 to 13 and 14 to 18 were added.** The scoring only holds limits up to age 8, because no
  label is written for older children alone. Their US upper limits were read from the NIH fact
  sheets for this banner. European limits are not used for the banner.

**Taken out by the owner on 26 December 2026:** the grey "Not made for children" banner on adult
products. It showed on nearly every page once an age was ticked. A product made for adults now
gets no banner of its own; the melatonin and iron banners still show on it when an age is ticked.

A children's label with a smaller serving for younger children is checked at its largest serving,
and the banner says so: the database gives the app only one serving.

**"How the supplement score works"** lists every rule with its points, read from the same numbers
the score uses, with what a score is not. **"How current is this?"** shows each part of the section
with the month it was last checked, amber after a year. Since the monthly watch was built it also
shows when the source pages were last looked at and which have changed; see "Keeping it current" in
`docs/supplements-data.md`.

One line was added to the shared Settings screen to show the Supplements part. It shows nothing
while the section is off.

## On for everyone

The owner turned the section on for everyone on 26 December 2026.

- Every phone now has the Food | Supplements switch above the home screen. The app still opens on
  Food, and the food home under the switch is unchanged.
- A scan from Food looks in the food database first, as before. A product it files as a supplement
  opens in Supplements. Only a barcode the food database does not know is then looked for in the
  supplement database, which is given five seconds, so that an unknown barcode is not kept waiting.
- **Settings, under More, has a "Supplements section" switch** for a phone that would rather hide
  it. Hiding keeps everything the phone has saved.
- What phones saved while the section was being built is not read any more, so a phone that had it
  off then shows it now.

