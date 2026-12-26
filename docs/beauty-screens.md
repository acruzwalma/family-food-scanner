# Beauty section: the screens (step 4 of the plan)

Status: **approved by the owner on 25 December 2026.** The mock-ups are on a private board:
https://claude.ai/artifact/Lbq5992dy3XPcUHhEDsQpJ. This file describes them in words, so the
build does not depend on the board.

## Approved choices

1. **The score is called the "Safety score".** The product page keeps the line: "A high score means
   nothing of concern was found on the label. It is not a promise that the product is safe for you:
   a label cannot show amounts or contaminants."
2. **Where beauty lives:** a switch at the top of the home screen, Food | Beauty | Supplements. It
   remembers where it was left. The food screen under "Food" stays exactly as it is today.
3. **What a scan does:** it looks the barcode up in the section the person is in first, then in the
   others. Nobody has to flip the switch before scanning.
4. **Ingredient colours on the product page:** red for a rule-book flag, yellow for something that
   can cause skin reactions, a dotted underline for a debated ingredient. A key sits under the list.

## The screens

**Home, Beauty selected.** The section switch; the "Scan a barcode" button; search; tiles: Body
lotions and creams, Face care, Shampoo, Conditioner, Body wash and soap, Sunscreen, Deodorant,
Make-up, Lip care, Baby care.

**Product page.** Top to bottom:

- personal banners, in the food page's style (red for a known allergy, amber for a warning, grey
  for "none listed");
- the product's photo, name and brand;
- the score ring with "Safety score", the band word and "See why";
- a "How it is used" row with the answer and a "Change" link;
- "See better options";
- "Why it scores N": one line for each thing that took points off, or a green line when no rule
  book objects;
- three parts that open: Rule books, Skin reactions, Debated ingredients, each with its points;
- which rule books were checked;
- the ingredient list with the three colours and their key;
- the not-a-promise line.

**The one question.** When the name does not say how the product is used, the page asks before it
shows a score: Left on the skin or hair, Rinsed off, Used on the lips, A spray or loose powder.

**The label editor for beauty.** Changed on 26 December 2026 at the owner's request to work like
the food editor. Top to bottom: the product's picture (tap to take one, or choose one from photos)
beside its name; a fold with "How it is used" as four choices and the brand; "Ingredients", where a
photo of the list is taken, read by the app and kept on show so its text can be copied on the
phone and pasted in ("Paste copied text", then "Paste the next part"), with the copied text, the
app's reading, "Mark the list and read again", the final list, and how it was built; "Active
ingredients" as rows of name and percentage, typed or read from a photo of the Drug Facts panel;
"Save and score". No nutrition section. The product page shows the person's picture in place of the
database's, and their label photos under "Your photos".

**A product with active ingredients missing.** An amber "Score not complete" banner, the score
marked with an asterisk, and a card asking for a photo of the Drug Facts panel.

**Settings, Beauty.** Four switches that show banners and do not change the score: Fragrance
sensitivity; Sensitive or eczema-prone skin; Baby warnings (off until turned on); Pregnancy. Then
"Known contact allergies" as ticks: fragrance mix or balsam of Peru, isothiazolinone preservatives,
formaldehyde and its releasers, lanolin, propylene glycol, cocamidopropyl betaine, glucoside
cleansers, parabens.

**Better options.** Best first within the same kind of product; only products with a full
ingredient list; products that hold one of the person's allergens are left out and counted, as
food does.

## Simplified on 26 December 2026, at the owner's request

The mock-up board shows the screens as first approved. Three things have since been made simpler:

- **Product page, the reasons.** Each line of "Why it scores N" shows its points at the right. The
  three rows that repeated them (Rule books, Skin reactions, Debated ingredients) are gone. The "?"
  beside the heading explains how the score is worked out.
- **Product page, the footnotes.** The colour key and the line about which rule books were checked
  are behind a "?" beside "Ingredients". The not-a-promise line stays in view.
- **First use.** The Beauty home screen shows one line, "Set your warnings", which opens Settings at
  the beauty part, with "Not now" beside it. It goes away once either is tapped.

## Added on 26 December 2026, at the owner's request

- **A "Beauty section" switch under Settings, More.** It turns the section on or off for that
  phone. An app opened from the Home Screen icon has no address bar, so the preview address cannot
  be used there.
- **Beauty products in History.** With the section on, the History list holds food and beauty
  products together, newest first. A beauty product shows its safety score and a "Beauty" tag and
  opens on its beauty page. "Clear history" clears both.

## Shared with the supplements plan

The home screen switch, the label editor and Settings are shared pieces. The owner decided that
the beauty conversation builds all three, with room left for Supplements: a section is added to
the switch by adding a line to `SECTIONS` in `src/beauty/state.js`.
