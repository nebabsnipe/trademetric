---
name: trademetric-design
description: How to design or restyle any TradeMetric screen, card, chart, menu or phone layout. Use before any visual work on this site, to pick the right design tool or connector, turn references into a brief, show variants, add a tweak panel, and check the result for the AI-made look.
---

# TradeMetric design workflow

Start here for visual work. This file says which tool to use when, and the order to work in. It does not replace the site rules.

**What wins when things disagree:** `CLAUDE.md`, then what the owner picked or said, then the approved design (`DESIGN.md` or the design tokens, if they exist), then this file, then any other design skill or library.

**Don't restart finished decisions.** If the owner has already picked a direction, build that one. Make variants only for the parts still open.

## Which tool for which job

Use a tool when it improves the result. Don't use one just because it is here.

| Job | Use | Notes |
|---|---|---|
| Direction for a new screen | Taste Skill (`design-taste-frontend`) or `frontend-design` | Pick **one** to lead. Loading several design skills together pulls the work toward the average. |
| Critique, audit, polish | `/impeccable critique`, `audit`, `polish`, `bolder`, `quieter`, `distill`, `clarify` | The default for improving a screen that already exists. |
| Look up a chart type, UX rule or palette | `ui-ux-pro-max` | A reference to search. It doesn't choose the look of the site. Use `--stack html-tailwind` only for general HTML tips: this site has no Tailwind. |
| Real screens and page sections for reference | Mobbin, 21st.dev `find` | Mobbin's connector needs a paid plan. If it returns a plan error, use 21st.dev and the browser. |
| Component and motion ideas | 21st.dev, `magicui`, `shadcn` (holds `@react-bits` and `@canvas-ui`) | Nearly all React. See "Using a component from a library". |
| Fonts | `fontpool-typography` with the `fontpool` server | See "Fonts". |
| Logos of companies we may show | Brandfetch | Only names `CLAUDE.md` allows on the site. |
| Backgrounds, textures, cut-outs | Adobe, Canva | Check credits first on anything paid (Runway, Higgsfield) and ask the owner before spending. |
| Accessibility and interface details | `web-design-guidelines`, 21st.dev `check` | Run on changed files before calling a screen done. |
| Charts | `dataviz` if available, else `ui-ux-pro-max --domain chart` | Follow the trade visual rules in `CLAUDE.md`. |
| Text on the site | `taste-copywriting` or `unslop` if available | Plain words. No slogans inside the app. |
| Real phones | BrowserStack | After the 390px check passes. |

If a server fails to start or can't reach its website, say so in one line and carry on without it. Common causes: the server is waiting for approval in `/mcp`, or the environment's network settings block its site. The sites needed are `magicui.design`, `ui.shadcn.com`, `reactbits.dev`, `canvasui.dev`, `api.fontshare.com`, `cdn.fontshare.com`, `api.fontsource.org`, `cdn.jsdelivr.net`, `fonts.google.com` and `fonts.gstatic.com`.

## The order to work in

### 1. Collect references, with notes
Find three to five for the exact thing being designed (a matchup card, a rankings table), not for "a sports site". For each one write two lines:
- **Take:** the one idea worth using, such as "scores sit in the middle, teams on the outside edges".
- **Skip:** what must not come across, such as "their yellow and their font".

References without notes produce a page stitched together from all of them. Borrow the idea, never the wording, artwork, logo or numbers.

### 2. Write a short brief
Four parts, a line or two each:
1. **Look:** name the style precisely. "Broadcast scoreboard, flat, high contrast" works. "Modern and clean" doesn't.
2. **References:** the notes from step 1.
3. **Purpose:** the question this screen answers (Who do I start? Who do I trade for?), for whom, and what they do next.
4. **Always and never:** the site rules that apply, plus the list under "What makes it look AI-made".

### 3. Go wide, then narrow
- Work on one section or screen at a time.
- Show three variants (five for something big and still open). Each needs a different layout or idea. Different colors alone don't count as a variant.
- Put them side by side on one page or design canvas, with the same league and the same numbers, so the owner compares design and not data.
- After a pick, make two or three versions of that one only, then settle the details.

### 4. Add a tweak panel to the mockup
For small choices, build sliders and switches into the mockup so the owner can try them live: font, text size, row height, accent color, corner size, card style, chart style, light and dark. Include a "Copy my settings" button. The panel stays in the mockup and never ships to the live site.

### 5. Take and give exact feedback
- Say what to keep as well as what to change, so good parts survive the next round.
- Describe the change like an art director: "make the score twice the size of the team name and drop the labels". "Make it pop" gives nothing to act on.
- Save lasting feedback in `docs/design-feedback.md`: date, screen, what was liked, what was corrected. Read it before starting a new screen. The repo is public, so keep private details out.

### 6. Motion last
- Describe each movement: what moves, from where, how long, with what easing.
- Motion should explain a change, like a grade updating or a player moving between teams. Skip effects that only decorate.
- Try CSS first, then the browser's own animation API. Use GSAP only for a real sequence, such as the season recap. Use Three.js only for a showpiece like the recap or the signed-out home page, never on the working screens.
- Respect `prefers-reduced-motion`, and keep phones smooth.

### 7. Check it
1. Compare the screen with the brief and the reference notes.
2. `/impeccable critique`, then `/impeccable audit`. Fix what is real.
3. `web-design-guidelines` on the changed files.
4. Look at screenshots yourself: 1280 and 1440 wide, 390 wide, light and dark, long names, empty states, loading, errors.
5. No console errors, and `?v=` bumped in `index.html` for any changed css or js.

Report what is still weak. Don't score your own work kindly.

## What makes it look AI-made

Already on this site and being removed:
- the same dark rounded card for every block, and cards inside cards
- slanted all-caps titles, with a tiny spaced caps label above each one
- orange on everything
- glows, gradient washes, stripe and grid patterns
- rows of matching stat boxes
- a pill, badge or colored dot on every line
- a bar for every lineup slot
- emoji as icons

Default looks not to swap in instead:
- cream background, serif headline with one italic word, orange-brown accent
- purple or blue-purple gradients
- near-black with one neon accent
- Inter, Roboto or Poppins chosen without a reason
- floating 3D blobs, or glass panels on everything

A good test: hide the logo. If the screen could belong to any app, it isn't finished.

## Using a component from a library

The site is plain HTML, CSS and JavaScript with no build step.
- Read the component for its idea, then rebuild it in our own code and style. Don't add React, Tailwind or a build step. Don't run `npx shadcn add` in this repo: `components.json` is only there so the `shadcn` server knows which libraries to search.
- Magic UI is React. React Bits has plain-CSS versions (names ending `-JS-CSS`), which are the easiest to convert. Canvas UI has `-vanilla` versions that don't need React.
- React Bits and Canvas UI allow use inside a website, including a paid one, but not republishing the components on their own. This repo is public, so if real code from either is used, keep their licence notice next to it.
- One showpiece effect per page at most.

## Fonts

- Ask the `fontpool` server what exists before naming a font. Try `exclude: ["google"]` to get past the usual choices.
- Show the owner four to six options set in real TradeMetric content (a player row, a trade grade, a page title) on one page.
- Numbers need tabular figures so columns line up. Check that before anything else.
- **Licence:** this repo is public, so committing a font file publishes it. Fonts under the Open Font License are fine. For any other licence, including Fontshare's own, read the terms first and ask the owner.
- Two families at most: one for headings, one for text and numbers.

## Icons and drawings

- One icon set for the whole site (Lucide or Phosphor), as inline SVG. Never mix sets.
- Draw illustrations, diagrams and jerseys as SVG, so parts can be recolored without redoing the picture.

## Phone

The phone layout is its own design, not a squeezed desktop. Design it alongside the desktop version, with thumb-reach actions, 44px touch targets and no sideways scrolling. Check it against Apple's interface guidelines.
