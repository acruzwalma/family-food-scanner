# Beauty section: the scoring rules (step 2 of the plan)

Status: **a proposal, waiting for the owner's approval.** Nothing in the app was built or changed.
Every rule below points back to `docs/beauty-evidence.md`. Written 25 December 2026.

## What the number means

A score from 0 to 100 with the same four words as food: Excellent (80 and up), Good (50 to 79),
Poor (25 to 49), Bad (under 25).

It answers one question: **going by the ingredient list, how likely is this product to cause a skin
problem for most people, and does any of four rule books object to something in it?**

- 100 means nothing of concern was found on the label. It never means "safe".
- It says nothing about whether the product works. A label cannot show that.
- Marketing words on the pack ("natural", "clean", "hypoallergenic", "dermatologist recommended")
  do not move the score in either direction. Evidence: topic 6.

## How points come off

Every product starts at 100.

### 1. The rule books: the US, the EU, Korea and Japan

| What is found | Points off | Ceiling |
|---|---|---|
| An ingredient that is banned, or not allowed in this kind of product (for example in a leave-on product) | 25 if one rule book says so, 40 if two or more do | One rule book: Good at best. Two or more: Poor at best |
| An amount above a country's limit, when the label prints the amount (US sunscreens print it) | 10 if one rule book, 15 if two or more | Good at best |
| An ingredient a country limits by amount, when the amount is not printed | None. A note: "limited to 2.2% in the EU; the amount here is not known" | None |

The flag always names the country. Only rules made for health reasons count. A limit made to
protect rivers (the EU's on some silicones), or a ban that exists only because the country treats
the ingredient as a medicine (fluoride in Japan), is left out. Evidence: topics 1 and 1b.

### 2. Skin reactions: allergy and irritation

This is the best-proven harm (topic 2), so it carries the most everyday weight. A product that is
rinsed off counts at one third (topic 5, and decision 4).

| What is found | Left on | Rinsed off | Why |
|---|---|---|---|
| A strong allergen that regulators have acted against: the isothiazolinone preservatives, and preservatives that release formaldehyde | 20 | 7 | 9.2% of North American allergy-clinic patients react to methylisothiazolinone; the EU banned it in leave-on products; formaldehyde is banned in the EU and Japan |
| Fragrance of any kind (the word "fragrance", an essential oil, or a named fragrance substance), counted once | 8 | 3 | The most common cosmetic allergen, 2 to 4% of the public. Decision 2: a small minus |
| A regular but less frequent allergen, each: lanolin, propylene glycol, cocamidopropyl betaine, the glucoside cleansers, propolis | 5 | 2 | Roughly 1 to 5% of clinic patients each |
| Sodium lauryl sulfate left on the skin | 5 | 0 | Damages the skin barrier when left on (topic 3, small studies). In a rinse-off cleanser it is not counted |

Fragrance is counted once however many fragrance substances are named. Otherwise a label that
honestly names its ten fragrance allergens would score worse than one that hides them all behind the
single word "fragrance".

### 3. Debated ingredients

Decision 1: a slightly lower score, with a note.

| What is found | Left on | Rinsed off |
|---|---|---|
| Parabens; chemical sunscreen filters; aluminium salts. Each group counted once | 3, with the note "debated: no harm has been shown in people" | No points, note only |

Sunscreens are scored by these same rules, with no special treatment (the owner's decision).

### Not counted at all

Phenoxyethanol and vitamin E (rare allergens), mineral sunscreen filters on skin, and anything the
evidence table marks "none shown" other than the three debated groups.

## Personal settings

Proposed: each setting shows a banner on the product page and **does not change the number**, the
way food allergens work today. The same product then shows the same score on everyone's phone.

| Setting | What triggers the banner | Evidence |
|---|---|---|
| Fragrance sensitivity | Any fragrance, essential oil or named fragrance substance. Stronger wording on leave-on products. "Unscented" on the pack is ignored | Topics 2 and 6 |
| A known contact allergy, chosen from a list | That ingredient and its close relatives, in any product, rinsed off or not | Rinse-off products still trigger reactions in allergic people |
| Sensitive or eczema-prone skin | Fragrance; a strong allergen; sodium lauryl sulfate left on; a true soap bar | Topic 3 |
| A baby or young child | Fragrance left on; salicylic acid; propyl- or butylparaben left on; loose powder; sprays | Topics 1, 4 and 5 |
| Pregnancy | Retinol and its relatives; hydroquinone. Wording says this is a precaution and the evidence is weak | Topic 5 |

A banner never says a product is safe for that person. The best it says is "none listed".

## What is unknown

- **"Fragrance"**: counted as fragrance, with the line "the label does not say which substances".
- **An ingredient the app does not recognize**: no points off. The page says how many were not
  recognized. If more than a quarter are unrecognized, or the list looks cut off, the score is
  marked "estimated", as food does.
- **A sunscreen or antiperspirant whose active ingredients are missing**: the score is marked
  "incomplete" and the page asks for the "Drug Facts" panel.
- **Contaminants** (lead, 1,4-dioxane, benzene, PFAS): never scored. The help text says a label
  cannot show them.
- **No ingredient list**: no score.

## The paper test: 52 real products

Ingredient lists came from Open Beauty Facts, the open database the app will use. Its entries are
typed in by volunteers, so a list can be out of date, belong to another country's version of the
product, or contain mistakes. The scores below test the rules. They are not verdicts on the brands.
The baby banner is shown only for baby products, sunscreens and lotions.

**Lotions and creams**

| Product | Used | Score | What took points off | Rule-book flag | Personal banners |
|---|---|---|---|---|---|
| Aveeno Eczema Therapy Daily Moisturizing Cream | left on | 100 Excellent | nothing | none | none |
| Lubriderm lotion | left on | 100 Excellent | nothing | none | none |
| CeraVe Moisturizing Lotion | left on | 100 Excellent | nothing | none | none |
| O'Keeffe's Working Hands Hand & Body Lotion | left on | 100 Excellent | nothing | none | none |
| ISNTREE Hyaluronic Acid Moist Cream (Korean) | left on | 100 Excellent | nothing | none | none |
| Bath & Body Works Vanilla Café Body Cream | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin, baby (fragrance left on) |
| Burt's Bees Almond & Milk Hand Cream | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin, baby (fragrance left on) |
| Trader Joe's Hand and Body Cream | left on | 87 Excellent | fragrance -8; propylene glycol -5 | none | fragrance, sensitive skin, baby (fragrance left on) |
| Jergens Original Scent Dry Skin Moisturizer | left on | 84 Excellent | fragrance -8; lanolin -5; debated, parabens -3 | none | fragrance, sensitive skin, baby (fragrance left on) |
| Bath & Body Works Champagne Toast body lotion | left on | 69 Good | fragrance -8; a formaldehyde-releasing preservative -20; debated, parabens -3 | none | fragrance, sensitive skin, baby (fragrance left on; propyl/butylparaben) |
| Equate Advanced Recovery Skin Care Lotion | left on | 52 Good | not allowed here: DMDM hydantoin -25; a formaldehyde-releasing preservative -20; debated, parabens -3 | DMDM hydantoin: not allowed in leave-on products in Japan | sensitive skin, baby (propyl/butylparaben) |

**Shampoos, conditioners and washes**

| Product | Used | Score | What took points off | Rule-book flag | Personal banners |
|---|---|---|---|---|---|
| CeraVe Hydrating Facial Cleanser | rinsed off | 100 Excellent | nothing | none | none |
| CeraVe Gentle Hydrating Shampoo | rinsed off | 96 Excellent (incomplete) | propylene glycol -2; cocamidopropyl betaine -2 | none | none |
| Dove Men+Care body and face wash | rinsed off | 95 Excellent | fragrance -3; cocamidopropyl betaine -2 | none | fragrance, sensitive skin |
| Head & Shoulders shampoo | rinsed off | 93 Excellent | fragrance -3; propylene glycol -2; cocamidopropyl betaine -2 | none | fragrance, sensitive skin |
| Nizoral Anti-Dandruff Shampoo | rinsed off | 90 Excellent | fragrance -3; a formaldehyde-releasing preservative -7 | none | fragrance, sensitive skin |
| Pantene Pro-V Repair & Protect Conditioner | rinsed off | 90 Excellent | fragrance -3; an isothiazolinone preservative -7 | none | fragrance, sensitive skin |
| Pantene Pro-V Daily Moisture 2 in 1 | rinsed off | 88 Excellent | fragrance -3; an isothiazolinone preservative -7; cocamidopropyl betaine -2 | none | fragrance, sensitive skin |
| Old Spice wavy curly shampoo | rinsed off | 88 Excellent | fragrance -3; an isothiazolinone preservative -7; cocamidopropyl betaine -2 | none | fragrance, sensitive skin |

**Sunscreens**

| Product | Used | Score | What took points off | Rule-book flag | Personal banners |
|---|---|---|---|---|---|
| Blue Lizard Sensitive Mineral Sunscreen | left on | 100 Excellent (incomplete) | nothing | none | none |
| Aveeno sensitive skin sunscreen | left on | 100 Excellent (incomplete) | nothing | none | none |
| Badger Daily Mineral Sunscreen SPF 30 | left on | 100 Excellent (incomplete) | nothing | none | none |
| CeraVe Invisible Mineral Sunscreen SPF 50 Face | left on | 100 Excellent | nothing | none | none |
| Thinkkids Zinc Oxide Sunscreen SPF 50 | left on | 92 Excellent (incomplete) | fragrance -8 | none | fragrance, sensitive skin, baby (fragrance left on) |
| Hawaiian Tropic Clear Spray SPF 30 | left on | 92 Excellent (incomplete) | fragrance -8 | none | fragrance, sensitive skin, baby (fragrance left on) |
| Equate Baby Sunscreen SPF 50 | left on | 90 Excellent (incomplete) | propylene glycol -5; a glucoside cleanser -5 | none | none |
| Neutrogena Ultra Sheer Dry-Touch Sunscreen | left on | 79 Good | above limit: homosalate -15; debated, chemical sunscreen filters -3 | homosalate 15%: above EU limit 7.34%, Japan limit 10% | none |
| Sun Bum Sunscreen Spray | left on | 74 Good | above limit: homosalate -15; fragrance -8; debated, chemical sunscreen filters -3 | homosalate 15%: above EU limit 7.34%, Japan limit 10% | fragrance, sensitive skin, baby (fragrance left on) |
| Sun Bum Moisturizing Sunscreen Lotion SPF 30 | left on | 47 Poor (incomplete) | not allowed here: methylisothiazolinone -25; fragrance -8; an isothiazolinone preservative -20 | methylisothiazolinone: not allowed in leave-on products in EU | fragrance, sensitive skin, baby (fragrance left on) |

**Make-up and lip products**

| Product | Used | Score | What took points off | Rule-book flag | Personal banners |
|---|---|---|---|---|---|
| Maybelline SuperStay Full Coverage Foundation | left on | 100 Excellent | nothing | none | none |
| Clinique Dramatically Different Lipstick | left on | 100 Excellent | nothing | none | none |
| L'Oréal Telescopic mascara | left on | 95 Excellent | propylene glycol -5 | none | none |
| Maybelline Lash Sensational mascara | left on | 95 Excellent | propylene glycol -5 | none | none |
| Maybelline Super Stay Matte Ink lipstick | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin |
| rom&nd Glasting Melting Balm (Korean) | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin |
| eos lip balm | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin |
| ChapStick | left on | 87 Excellent | fragrance -8; lanolin -5 | none | fragrance, sensitive skin |

**Deodorants and antiperspirants**

| Product | Used | Score | What took points off | Rule-book flag | Personal banners |
|---|---|---|---|---|---|
| Gillette ClearShield antiperspirant | left on | 92 Excellent (incomplete) | fragrance -8 | none | fragrance, sensitive skin |
| Dove Women Cool Essentials antiperspirant | left on | 92 Excellent (incomplete) | fragrance -8 | none | fragrance, sensitive skin |
| Native Sea Salt & Cedar Deodorant | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin |
| Arm & Hammer Essentials deodorant | left on | 87 Excellent | fragrance -8; propylene glycol -5 | none | fragrance, sensitive skin |
| Dove aluminum free deodorant | left on | 87 Excellent | fragrance -8; propylene glycol -5 | none | fragrance, sensitive skin |

**Baby products**

| Product | Used | Score | What took points off | Rule-book flag | Personal banners |
|---|---|---|---|---|---|
| Aveeno Baby Daily Moisture Lotion | left on | 100 Excellent | nothing | none | none |
| Pampers Sensitive wipes | left on | 100 Excellent | nothing | none | none |
| Dr. Bronner's Baby Unscented soap | rinsed off | 100 Excellent | nothing | none | none |
| Babo Botanicals Sensitive Baby Face Cream | left on | 100 Excellent | nothing | none | none |
| Aquaphor Baby Wash & Shampoo | rinsed off | 96 Excellent | cocamidopropyl betaine -2; a glucoside cleanser -2 | none | none |
| Pipette Baby Shampoo + Wash | rinsed off | 95 Excellent | fragrance -3; a glucoside cleanser -2 | none | fragrance, sensitive skin |
| Johnson's Baby Shampoo | rinsed off | 93 Excellent | fragrance -3; cocamidopropyl betaine -2; a glucoside cleanser -2 | none | fragrance, sensitive skin |
| Baby Dove Hypoallergenic Lotion | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin, baby (fragrance left on) |
| Johnson's Baby Lotion | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin, baby (fragrance left on) |
| Shea Moisture Baby Lotion | left on | 92 Excellent | fragrance -8 | none | fragrance, sensitive skin, baby (fragrance left on) |

## What the test showed

1. **The first draft was too soft and was changed.** With a strong allergen at 15 points, a sunscreen
   preserved with methylisothiazolinone, which the EU bans in leave-on products, came out "Good" at
   59. The strong-allergen points were raised to 20 and the two ceilings were added. It now scores
   47, Poor.
2. **Most products still score high: 47 of the 52 are Excellent.** That matches the evidence. For
   most people most cosmetics cause no problem, so the number mainly picks out the exceptions. The
   everyday differences show in the banners: 29 of the 52 contain fragrance.
3. **A real gap in the data.** In 6 of the 10 sunscreens and both antiperspirants, the database had
   only the inactive ingredients. US "Drug Facts" active ingredients sit in a separate panel on the
   pack. Without them a chemical sunscreen looks cleaner than it is. Step 3 must capture that panel.
4. **Printed amounts make one check possible.** Two sunscreens print homosalate at 15%, above the
   EU's limit and Japan's (10%, read in Japan's standards). They are flagged and capped at Good.
5. **Pack claims.** The lotion sold as "hypoallergenic" for babies lists fragrance.
6. **A mistake caught.** The first run counted grapefruit seed oil as a fragrant essential oil. Seed
   oils are now left out.
7. **Two borderline cases.** A lotion with DMDM hydantoin scores 52, Good, flagged by Japan alone.
   The methylisothiazolinone sunscreen is flagged by the EU alone; Korea's rule on that preservative
   used alone could not be confirmed, and if Korea agrees it drops further.
8. **The two Korean products score like the others.** Nothing in the rules favours or penalizes a
   product for where it is made.

## Rules used in the test, and how far each is verified

- Read at the source: Japan's limits and product-type rules (methylchloroisothiazolinone, DMDM
  hydantoin and imidazolidinyl urea only in washed-off products; homosalate 10%); the EU scientific
  committee's limits for oxybenzone, octocrylene and the parabens.
- From summaries only, to be checked in step 3: the EU bans (lilial, zinc pyrithione, five
  parabens, hydroquinone, formaldehyde), the EU's leave-on ban on methylisothiazolinone (its dates
  are confirmed in a journal paper), the EU's 7.34% homosalate limit, and all Korean limits.
- The full ingredient lists for each rule book are step 3 work. The test used a short starter list.

## Questions for the owner

1. **Is "most products score Excellent" acceptable?** It is what the evidence supports, and the
   exceptions and personal banners carry the differences. The alternative is a stricter scale that
   spreads products out more than the evidence does. Recommended: keep it as tested.
2. **Personal settings as banners that do not change the number?** Recommended: yes.
3. **Where baby warnings show:** on every product, or only on baby products, sunscreens, lotions
   and washes? Recommended: the shorter list, so a parent's dandruff shampoo is not flagged.
