# Supplements section: the screens (step 4 of the plan)

Status: **proposed, waiting for the owner's approval.** Nothing in the app has been built. Mock-ups
of thirteen screens, lettered A to M, were shown to the owner on 25 December 2026. They reuse the
food page's parts: the score ring, the "why" list, the amount scales, the folded sections, the
switch and the settings rows.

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
a label"; the line "Rates the product in the bottle. Not medical advice." The kinds built first are
live: Multivitamins, Vitamin D, B vitamins, Minerals, Children's, Prenatal. The rest are shown
greyed as "coming later": Fish oil, Probiotics, Herbal, Sports.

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
cross-check; seals as ticks, chosen by the person; "Photograph the other ingredients"; "Save and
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

## Questions for the owner

1. **Kinds not built yet.** Show them greyed as "coming later", as drawn, or leave them off the home
   screen until they are built? *Suggested: greyed, so it is clear they are planned.*
2. **One pregnancy switch or two.** Beauty has one in its settings. *Suggested: one switch that both
   sections read, so it is set once.*
3. **A vitamin scanned while in Food.** *Suggested: it opens in Supplements straight away.*
4. **Seals.** The person ticks the seal they see on the pack; the app does not try to read logos
   from a photo. *Suggested: approve it.*
5. **The order of lookup**, put to the owner in step 3: a saved label, then the NIH database, then
   the open food database with a prompt to photograph the panel. *Suggested: approve it.*
