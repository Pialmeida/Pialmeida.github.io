# Pedro Ivo Almeida — Portfolio

Personal portfolio site, hosted on GitHub Pages. Plain HTML/CSS/JS, no build step.

The hero is a live **lattice-Boltzmann** simulation of flow past a cylinder. `js/flow.js` runs it on the
graphics card (WebGL2, D2Q9 BGK, Re = 150): smoke lines, dye shed from the cylinder, a flow-control switch
(the cylinder's surface moves with the stream) and a live drag coefficient from momentum exchange. Measured
at 1280 px wide: Cd 1.39 without control, 0.51 with it. Phones get a coarser grid at half the frame rate, and the
flow rests after 30 s without interaction. Move the cursor to stir it.

Without a graphics card it falls back to `js/fluid.js`, a CPU version: Re = 120, with the vortex street
cooling a heated plate (D2Q5 temperature lattice, Pr = 0.7) and a Nusselt number readout.

## Structure

```
index.html        single-page site (all content lives here)
404.html          not-found page
css/style.css     styles, light/dark tokens, print styles
js/flow.js        GPU LBM solver + renderer for the hero, flow control, drag readout
js/fluid.js       CPU version of the hero simulation, used when there is no GPU
js/main.js        theme toggle, mobile nav, pixel-art icons
js/projects.js    project-card detail dialog (click a card to open it)
js/fourier.js     live Fourier-descriptor demo inside the eyewear-frame project card
assets/           favicon, Pip the mail bird, resume PDF, self-hosted fonts (SIL OFL)
tests/unit/       solver checks: stability, vortex shedding, Nusselt number, cylinder placement
tests/e2e/        Playwright rendering checks at desktop / laptop / phone sizes
tests/serve.js    tiny static server used by the tests
```

## Run locally

```bash
npm run serve                 # http://127.0.0.1:4173
```

## Tests

```bash
npm ci && npx playwright install chromium   # once
npm test                                    # lint + solver tests + browser rendering tests
```

The browser tests fail on console errors, broken links or assets, horizontal scrolling, fonts
that don't load, text under 12px, captions overlapping the hero text, a frozen or blank
simulation, and serious accessibility (axe) violations in light and dark themes. Full-page
screenshots land in `test-results/screenshots/`.

A pre-push hook runs `npm test` before any push to `main` (enable with
`git config core.hooksPath .githooks`).

## Deploy (GitHub Pages)

`.github/workflows/ci.yml` runs every check on pull requests and on pushes to `main`.
It deploys to https://pialmeida.github.io/ **only after the tests pass**, so a broken
change never goes live. Pages source must be set to **GitHub Actions**
(Settings → Pages → Source). Each run uploads screenshots as an artifact.

## Editing content

- Text, jobs, projects: edit the matching `<section>` in `index.html`.
- Pixel icons: ASCII maps in `ICONS` inside `js/main.js` (`#` ink, `a` teal, `b` amber).
- Resume: replace `assets/Pedro_Ivo_Almeida_Resume.pdf` (keep the phone number off the public copy).
