# Beauty section: the data (step 3 of the plan)

Status: **approved by the owner on 25 December 2026.** Nothing in the app has been built yet.
Measured on 25 December 2026.

## 1. Will a scan find the product?

The owner asked for real examples gathered online. The list: 82 products that US households
commonly buy, taken from a third-party tracker of Amazon sales, retailers' "best seller" tags and
magazine round-ups of drugstore products. It mixes big brands, store brands, "clean" brands and
Korean skin care sold in the US. For 71 of them a barcode could be found on a retailer's listing.
Each barcode was looked up in Open Beauty Facts, the way a scan would.

| Kind of product | Barcodes tried | Found | Found with a full ingredient list |
|---|---|---|---|
| Body lotions and creams | 7 | 6 | 3 |
| Face moisturizers and cleansers | 10 | 3 | 3 |
| Shampoos and conditioners | 10 | 7 | 7 |
| Body washes and bar soaps | 7 | 3 | 3 |
| Sunscreens | 7 | 3 | 2 |
| Deodorants and antiperspirants | 9 | 6 | 4 |
| Make-up and lip products | 10 | 6 | 3 |
| Baby products | 11 | 5 | 3 |
| **All** | **71** | **39 (55%)** | **28 (39%)** |

**What it means: about six scans in ten will need a photo of the label.** For food the photo is the
fallback. For beauty it will be the main way in.

Limits of this count: the barcodes came from search-result summaries of retailer pages, not the
pages themselves. One product is sold in several sizes, each with its own barcode, so a product
counted "not found" may be in the database under another size. Eleven products had no barcode that
could be trusted and were left out.

## 2. What the database's records are like

- Open Beauty Facts holds 84,998 products, 6,856 of them from the US.
- A sample of 1,000 US records was read. (The database returned error pages beyond that, and the
  download was not forced.)
- **83% have a full ingredient list**, 9% a short one, 9% none.
- **91% have no category.** The database cannot say whether a product is a lotion or a shampoo, and
  the scoring rules depend on that. The app has to work it out from the product's name and ask the
  person when it is unsure.
- **Active ingredients are often missing.** In the step 2 test, 6 of 10 sunscreens had only their
  inactive ingredients. In this sample, 2 of the 6 sunscreens with a full list name no sun filter.
  Antiperspirants do better: 20 of 22 name their aluminium salt.
- Nearly every record is in English. About 3% of the full lists look cut off (a rough check).

## 3. Ingredient names

**A dictionary exists and can be used.** Open Beauty Facts publishes its dictionary of cosmetic
ingredients: 22,286 names taken from the EU's official ingredient database. It also holds:

- the US drug name beside the cosmetic name for 449 ingredients (oxybenzone = benzophenone-3,
  avobenzone = butyl methoxydibenzoylmethane, octinoxate = ethylhexyl methoxycinnamate);
- ready-made groups: 26 fragrance allergens, 10 formaldehyde-releasing preservatives, 9 parabens,
  8 aluminium salts;
- what each ingredient is for (169 preservatives, 136 UV absorbers, 2,359 with a perfuming use).

**How much of a real label it recognizes: 82%.** Measured on 18,142 ingredient names from 827 US
labels. For half the products it recognizes 86% or more; for four products in five, at least three
quarters.

What it misses, and the fix for each:

| Missed | Example | Fix |
|---|---|---|
| US colour names | "Yellow 5", "Red 33", "Blue 1" (the EU dictionary uses colour index numbers) | A small table matching US colour names to their numbers, built from the FDA's colour list |
| Plant ingredients written the US way | "aloe barbadensis leaf juice", "helianthus annuus seed oil" | Add the names that real labels use |
| Newer ingredients | "isohexadecane", "sodium phytate" | The same |
| Names with a comma inside | "1,2-hexanediol" is split in two | The reader must not split at a comma between two digits |
| Three languages in one name | "aqua/water/eau", "fragrance/parfum" | Accept the name when any part is known |

Proposal: "recognized" means in the dictionary, or used by at least three real labels. That is how
the food word list was built.

**The photo reader needs its own word list.** Of the 1,072 words that beauty labels commonly use,
61% are not in today's food word list ("phenoxyethanol", "dimethicone", "cocamidopropyl",
"panthenol"). The script that built the food list can build a beauty list from the beauty dictionary
and real labels. It goes in its own file. The food list is not touched.

## 4. The four rule books: where each list comes from

| Rule book | Source | How current | How far verified |
|---|---|---|---|
| US | The FDA's list of prohibited and restricted ingredients (11 entries) and its sunscreen pages | Pages dated 2022 to 2026 | Read at the source |
| EU | The dictionary carries the EU's rule reference for 1,219 ingredients: 177 on the banned list, 697 restricted, 134 approved preservatives, 27 approved sun filters | **Stops around 2018** | Official data, passed on by the open database |
| EU, changes since 2018 | The EU's amending regulations, added by hand | To 2026 | Summaries only, plus the EU scientific committee's opinions (read) |
| Japan | The health ministry's Standards for Cosmetics: 30 banned ingredients, the approved preservatives and sun filters, each with limits for washed-off, left-on and lip products | Date not stated | Read at the source, in full |
| Korea | No official list could be opened. Compliance firms report about 1,300 banned entries and rules close to the EU's | Unknown | Summaries only |

EU changes since 2018 that the starter list needs, all to be added by hand: the bans on lilial and
zinc pyrithione (2022), on 4-MBC, and on TPO in nail gels (2025); formaldehyde; the new limits for
oxybenzone, octocrylene and homosalate; the vitamin A limits; the longer list of fragrance allergens.

### The starter list

These are the ingredients the step 2 test used, with the names a label may print.

| Ingredient, and other names on labels | US | EU | Korea | Japan |
|---|---|---|---|---|
| Methylisothiazolinone | allowed | not in leave-on; 0.0015% in rinse-off (dictionary) | not confirmed | 0.01%, washed-off or left-on; not on lips (read) |
| Methylchloroisothiazolinone (with methylisothiazolinone) | allowed | rinse-off only (dictionary) | rinse-off only, 0.0015% (journal paper) | washed-off only (read) |
| DMDM hydantoin | allowed | allowed with a limit (dictionary) | not confirmed | washed-off only, 0.3% (read) |
| Imidazolidinyl urea (imidurea) | allowed | allowed with a limit (dictionary) | not confirmed | washed-off only, 0.3% (read) |
| Formaldehyde, formalin, methylene glycol | no federal ban | banned (summary) | not confirmed | banned (read) |
| Isobutylparaben, isopropylparaben | no federal ban; California bans both (summary) | banned (dictionary) | not confirmed | within the 1.0% paraben total (read) |
| Hydroquinone | not confirmed | banned in skin products (dictionary) | not confirmed | not listed as banned (read) |
| HICC (hydroxyisohexyl 3-cyclohexene carboxaldehyde) | allowed | banned since 2019 (dictionary) | not confirmed | not listed |
| Lilial (butylphenyl methylpropional) | allowed | banned since 2022 (summary) | not confirmed | not listed |
| Zinc pyrithione (pyrithione zinc) | a dandruff drug ingredient | banned since 2022 (summary) | not confirmed | allowed: 0.1% washed-off, 0.01% left-on (read) |
| Homosalate (homomenthyl salicylate) | allowed in sunscreens; FDA wants more data (read) | 7.34%, face products only (summary) | not confirmed | 10% (read) |
| Oxybenzone (benzophenone-3) | the same | 6% face, hands and lips; 2.2% body (read) | 5%, or 2.4% on the body (summary) | 5% left-on (read) |
| Octocrylene (octocrilene) | the same | 10%; 9% in propellant sprays (read) | not confirmed | 10% (read) |
| Avobenzone (butyl methoxydibenzoylmethane) | the same | approved filter (dictionary) | not confirmed | 10% (read) |
| Octinoxate (ethylhexyl methoxycinnamate) | the same | approved filter (dictionary) | not confirmed | 20%; 8% on lips (read) |
| Methyl-, ethyl-, propyl-, butylparaben | allowed | 0.4% each, 0.8% together; propyl and butyl 0.14% (read) | not confirmed | 1.0% together (read) |
| Salicylic acid | allowed | limits; not for children under 3 except in shampoo (summary) | not confirmed | 0.2% (read) |

"Dictionary" means the EU's own data as carried by the open database, current to about 2018.

## 5. Checks before a list is scored

Food has checks like these already. The beauty ones:

- **The list looks cut off**: it ends in a comma or in the middle of a word, or has fewer than six
  ingredients when the product is not a one-ingredient product such as petroleum jelly. The score
  is marked "estimated".
- **The list is not in English.** The app asks for a photo of the English list.
- **A sunscreen, antiperspirant or dandruff shampoo, going by its name, with no active ingredient
  in the list.** The score is marked "incomplete" and the app asks for the "Drug Facts" panel.
- **More than a quarter of the ingredients are not recognized.** The score is marked "estimated".
- **Make-up lists that end "may contain"** followed by colours shared across shades. The colours
  are read as possibly present and are not scored.

## 6. What the label editor needs for beauty

1. No nutrition section.
2. **A "how it is used" choice**: left on, rinsed off, used on lips, or a spray or loose powder. The
   app fills it in from the product's name and the person can change it. The score needs it, and
   the database does not supply it.
3. **An "active ingredients" box with percentages**, for products with a "Drug Facts" panel:
   sunscreens, antiperspirants, dandruff shampoos, acne products, nappy creams.
4. The beauty word list for the photo reader (section 3).
5. Ingredient splitting that keeps "1,2-hexanediol" whole, accepts "aqua/water/eau", and reads a
   common name in brackets after a Latin plant name.

Not measurable from here: how well the photo reader copes with small print on curved tubes and
bottles. Real use in step 6 will show it.

## Approved by the owner

1. **Korea:** a Korea flag is shown only where the rule is confirmed. Where it is not, Korea is
   left out and not mentioned.
2. **How the product is used:** the app works out "left on" or "rinsed off" from the product's
   name and asks only when the name does not settle it. The person can change the answer on the
   product page, and the score follows.
