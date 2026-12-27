# Notes for working on this project

A private food-scanner web app for one family, built for a non-developer owner who tests on a real
iPhone. It is live on GitHub Pages and in daily use.

## Standing rules

- **Costs nothing.** No paid services, no accounts, no server.
- **Push straight to `main`.** No pull requests. A push deploys the site.
- **The repository is public.** Never commit personal details: names, email addresses, places,
  photos of people, screenshots from the owner's phone. Never send them to outside services either.
- **An original app.** Do not copy another scanner app's name, branding or look.
- **The food database's search needs a signed-in user for some routes.** Do not work around that.
- **Health claims need sources.** A statement about nutrition, health or ingredient safety goes into
  the app or a proposal only with a source retrieved at the time. Anything from memory alone is
  marked as unverified.
- **Design questions are proposed first.** When the owner asks for thoughts, a redesign, or says not
  to change anything yet: explain and show mock-ups, and build only after they approve. A plain
  request for a fix or a small feature is built straight away.
- **Write for a non-developer.** Plain words, what changed and what to try on the phone.

## The food side is settled

Food scoring and food screens work well and the owner does not want them changed while other work
goes on. Change them only when asked to. Any change elsewhere must leave them behaving the same:
run `npm test` and the browser checks in `checks/` before pushing.

## The look

The owner chose this on 27 December 2026, from mock-ups. The bottom bar floats and is frosted, on
every screen. The food product page leads with a large score ring in a soft light of the score's
color; the name and a small square photo follow on a see-through strip. Allergy warnings stay
solid and come first. A "Bad" score gets no light: red is kept for warnings.

- The owner turned down a large product photo: the database's photos are too uneven. Keep photos
  small and cut to the same square.
- Only the bottom bar blurs what is behind it. The other panels are see-through and no more, so
  they cost the phone nothing. Measure before adding another blurred surface.
- The beauty and supplements product pages have not been given this top; ask before changing them.
- `checks/look.cjs` covers it.

## Working on it

- `npm test` runs the unit tests. `npm run build` builds into `dist/`.
- An inline style needs its unit: `marginTop: '12px'`, never `marginTop: 12`. This Preact drops a bare
  number without a word. `tests/inline-styles.test.js` catches it.
- `npx vite preview --port 4173 --strictPort` serves the build for the browser checks.
- `checks/` holds the browser checks, run in a simulated iPhone. See `checks/README.md`.
- The live site: the GitHub Pages address for this repository. A push to `main` publishes in about
  a minute; the Actions run shows when.
- New work on the phone cannot be tested from here: say so, and say what to try first.

## What is next

Two sections are planned, each worked through step by step. Read the plan before starting on one.

- `docs/beauty-plan.md`: lotions, make-up, shampoos and similar.
- `docs/supplements-plan.md`: vitamins, minerals, herbal products and similar.

The owner decided on 25 December 2026 that the beauty conversation builds the three shared pieces
(the home screen switch, the label editor and Settings), with room left for Supplements. A
supplements conversation leaves those three alone and says what it needs from them. To add a
section to the switch, add a line to `SECTIONS` in `src/beauty/state.js`.

The beauty section is on for everyone: the owner turned it on on 26 December 2026. A phone can hide
it with the "Beauty section" switch under Settings, More, and that choice is kept. The addresses
ending `#/preview/beauty` and `#/preview/off` still turn it on and off for one phone. The food home
screen and food scans must keep working with the section on and with it off: the browser checks
cover both.

The supplements section is on for everyone: the owner turned it on on 26 December 2026. A phone
can hide it in Settings, under More; `#/preview/supplements-off` hides it too, `#/preview/supplements`
shows it again, and `#/preview/off` hides it and turns beauty off. The browser checks for food and
beauty still pass with it on. Each section's own check starts from a phone that has the other
section off, and `supplements.cjs` also checks the three together. The owner decided on
25 December 2026 that the supplements conversation adds its own entries to the switch, the scan
routing and the app's addresses. The "what it is used for" write-ups are kept in
`docs/supplements-uses.md`; after changing them run `node scripts/build-supplement-uses.mjs`. The
lists by kind come from a catalogue kept in the app, gathered from the two public databases by
`node scripts/build-supplement-catalogue.mjs` (a few hundred requests; run it only to refresh).

Neither section is part of the app's start-up: each is fetched the first time it is used, so the
food app starts as fast as it did without them. A new screen of a section is exported from that
section's `screens.js` and given a line in `src/sections.jsx`; `src/app.jsx` and the food screens
import section screens from there and never from a section's own files. Only the small state
files and `src/beauty/Switch.jsx` are loaded at start.

A job on GitHub (`.github/workflows/supplement-watch.yml`) runs on the 3rd of each month. It
commits to `main` by itself: `src/supplements/watch-data.js`, `src/supplements/catalogue-data.js`
and `docs/supplements-watch.md`, never anything else. Read `docs/supplements-watch.md` to see
which source pages have changed since they were checked. After bringing a write-up or rule up to
date from a changed page, record the page as checked:
`node scripts/watch-supplement-sources.mjs --baseline <address>`.

They may be worked on in separate conversations at the same time. Fetch the latest `main` before
starting a piece of work and before pushing, and see "Two plans at once" in the supplements plan.
