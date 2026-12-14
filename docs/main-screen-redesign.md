# Main screen redesign (branch `main-screen-polish`)

A calmer, more professional look for the desktop site (701px and up), starting with My Team. Same features,
same data, same clicks. The phone layout (700px and under) must not change at all.

Chats: 1 audit and direction (this doc) · 2 tokens and shell · 3 My Team · 4 other tabs · 5 polish and QA.

---

## Decisions

- **2026-12-14, start from `main`, not the earlier redesign.** The `desktop-redesign` branch (a dark "glass stadium"
  look: drawn stadium backdrop, glass top bar, blue accent, 3-column My Team, unlicensed photo switch) is not used.
  Only its local test kit was copied: `scripts/dev/` (fake server answers, a 12-team league built from
  `data/nfl.json`, screenshot and compare scripts). Owner's choice.
- *Waiting on the owner's notes on the direction below (Chat 1 STOP).*

## How to run it locally (for every chat)

```
node scripts/dev/shots.mjs --out <folder> --widths 1280,1440 --tabs team,news --theme dark [--full] [--state league|noleague|signedout]
```
- Starts the site on a local server, fakes Supabase, Sleeper and every `/api` answer (see `scripts/dev/fixtures.mjs`),
  signs in as a test user, imports a 12-team half-PPR league and takes screenshots. Prints console errors at the end.
- The clock is frozen at the Sunday of the current week in `data/nfl.json`, an hour before the early games
  (Thursday's game is final). Time zone is US Eastern. Screenshots are repeatable: the same run gives identical files.
- `--eval "<js>"` runs a snippet on the page instead of taking screenshots (used to measure widths).
- `python3 scripts/dev/compare.py <before-folder> <after-folder> '*-390-*'` lists any screenshot that differs.
  This is the phone check: every `*-390-*` file must report 0 different.
- The test league has no one on injured reserve, so the IR card is not in the screenshots.
- Telemetry (error and usage tracking) is blocked in these runs, so local tests never send anything.

## Design tokens

*Proposed, not built yet. Chat 2 puts the agreed values into `css/styles.css`.* See "Proposed direction" below.

## Done

- Chat 1: branch created from `main`, test kit copied, baseline screenshots in `design-audit/before/`, this audit,
  a static mockup in `design-audit/proposal/`.

## Left to do

- Chat 2: tokens, fonts, page frame, top bar, base components.
- Chat 3: My Team.
- Chat 4: every other tab.
- Chat 5: polish, QA, hand-off.

## Open questions

1. **Three different "projected" numbers for your team on My Team.** In the test league the "Week 14 projection"
   tile says 102.6, the matchup says "proj 105.7", and the lineup's "Projected total" says 103.0. The matchup table
   also shows different per-player projections from the lineup (Gibbs 28.8 vs 25.4, Nabers 8.7 vs 11.5). Part of this
   is the test league (it fakes the platform's own projections), but the tile and the lineup total come from the same
   site numbers and still differ. The redesign shows one projection per place and does not change any number. Worth
   checking on a real league before Chat 3.
2. **A possible 100% on Season Sim.** "What needs to happen" shows "8-6 · 1-0 · **100%**" and "you make it 100% of
   the time", right under "No record guarantees a spot yet" (`js/app.js:1802`, `pct()` at `js/app.js:1652` rounds
   99.5%+ up to 100%). That breaks the "never show 100% unless truly 100%" rule. It is a logic fix, not a design one,
   so it is not done on this branch unless you say so.
3. **Wordmark.** The mockup sets "TradeMetric" in the new face, in normal case, next to the existing TM mark image.
   Today's wordmark is slanted all-caps Kanit. Is the slanted caps wordmark part of the brand you want to keep?
   If yes, we keep it in the logo only and nowhere else.

---

## Audit (Chat 1, 2026-12-14, from `main` at 873fbfb)

Screenshots: `design-audit/before/`. Naming: `<tab>-<width>-<theme>[-full|-signedout|-noleague].png`. `-full` is the
whole page; without it, the first 900px (what you see on opening). Phone shots (`-390-`) are full pages.
Tabs: team = My Team, rankings = Players, trade = Trades, season = Season Sim, hub = League, help = How it works.

### What reads as AI-made

Checklist from the brief, each with where it lives (`css/styles.css` unless noted).

**Gradients, glows, washes**
- 70 `gradient(` uses in the CSS. The loudest: orange radial glows on the sign-in brand panel (`.auth-brand::before`,
  l.544) and the Account hero (`.acc-hero::before`, l.960); orange-to-gold gradient fills and a glow blob on the #1 card
  (`.tmn-top`, `.tmn-top-glow`, `.tmn-rays` spinning sunburst, l.1855-1864, l.1880); brushed gold and silver gradients on
  #1/#2 cards, medals and alert rows (l.1975-1986, l.2056-2078); a gradient wash on the Season Sim hero (`.sim-hero`,
  l.867); a red radial wash on the trade-deadline banner (l.2494, l.2526); gradient fades on featured price card
  (l.2385), plan card (l.1004), lineup-alert rows (`.lrow.lu-flag`, l.2371).
- Team-colour gradients behind headers: player card top (`.pc-top`, l.424), modal head (`.mhead`, l.204), the
  "following" chips (l.820), every jersey badge (`.av`, l.109).
- Sweeping "sheen" animations across banners (`.tmn-ban::after`, l.1659; `.tmn-top::after`, l.1858).

**Decorative patterns**
- Vertical-stripe texture on the sign-in brand panel and Account hero (`repeating-linear-gradient(90deg,#fff 0 1px…)`,
  l.545, l.961) and on the modal header (`.mhead::after`, l.205).

**All-caps display headings and tiny caps labels**
- 126 `text-transform:uppercase` and 57 `font-style:italic`. Every page title is slanted all-caps Kanit
  (`.hero h1`, l.64), every card title is slanted all-caps (`.card h2,.card h3`, l.77), team names in the matchup are
  slanted caps 26-46px (`.mu-team b`, l.322; `.mu-name`, l.1080), the Start or sit verdict too (`.ss-verdict b`, l.1182).
- Orange spaced-caps kicker above every page title (`.kicker`, l.66): "SUNDAY NIGHT LEAGUE · WEEK 14".
- Spaced caps labels on tiles, section labels, table heads, chips, the matchup peek and more (`.tile .lab` l.70,
  `.card h4` l.78, `.mu-peek-h` l.330, `.ss-lu-k`, `.ss-conf`, `.ss-swap-k`, `.mu-st span`, `.mu-wk` …).
- Numbers in IBM Plex Mono everywhere (`.num`, l.33, 80 uses of `--f-mono`): reads as "developer dashboard", and next to
  the slanted display numbers there are two competing number styles on the same screen.

**Same card for everything**
- `.card` (l.76) is used for every block on every tab: same 10px radius, same 1px border, same shadow, same 18px
  padding. On My Team the matchup, lineup, bench, roster strength, start or sit, weakest spot and injury opportunities
  all look equally important. Cards also sit inside cards (Start or sit has a card with three more boxed areas inside;
  `.ss-lu`, l.1214).
- 26 different border-radius values (99px ×81, 50% ×53, 10px, 6px, 4px, 12px, 8px, 2px, 5px, 14px, 16px, 7px, 3px, 18px…).

**Same coloured dot/icon in front of every item; emoji as icons**
- A fantasy-team colour square before every team name (matchup head, Players "League team" column, power rankings,
  playoff race, tiebreaker, root-for list). Twelve near-random colours on one table.
- Red "!" circle on every lineup alert (`.lu-a i`, l.2370). Orange solid slot pill on every lineup row.
- Emoji: 🔒 in Season Sim "What needs to happen" (`js/app.js:1804`), ☆/★ for follow, ✕ for close.

**Filler marketing lines in the app**
- Sign-in page: "Win the trade. Win the league." (`index.html:186`). Not touched in this project unless a stage says so.
- In-app copy is mostly specific already. Generic bits: "Pick two players / Tap anyone in your lineup below to put
  him on the board…" (Start or sit), "Players gaining work from teammate injuries".

**Too many accent colours, pills and badges**
- 121 distinct hex colours and 80 distinct rgba colours in one stylesheet. Orange (`--accent`) is used 246 times:
  page kickers, active nav, key tile edge, every lineup slot pill, win chance, buttons, "YOURS"/"YOU" tags, the Ask AI
  button, the bell count, the account circle, the trade tab underline, playoff bars. When everything is orange, nothing is.
- The matchup bar is teal vs green (the two teams' random colours), not you vs them.
- Playoff race bars mix green, orange and red with no clear meaning (70% is orange, 81% is green, 56% is orange,
  27% is red).
- Players table rows carry up to five pill styles at once: status badge (Q/IR), matchup-rank chip, position pill,
  BYE pill, team colour square.

**Even, centred layouts with no focal point**
- My Team opens with four equal tiles, then a full-width matchup with the win chance centred between two equal scores.
  The tiles are as loud as the matchup.

**Narrow box on wide screens**
- `.wrap` is `max-width:1240px` (l.31). At 1920 there are 340px of empty space on each side.
- The page also has the browser's default 8px body margin, so the black top bar stops 8px short of each edge
  (visible in every desktop screenshot).

**Other things noticed**
- A floating orange "Ask AI" pill (`.ai-fab`, l.1033) covers table content at the bottom right on every tab.
- Big dashed empty boxes in Start or sit (`.ss-empty`, 2px dashed, 150px tall, l.1203) look like an unfinished upload area.
- Decorative motion: rolling numbers, sliding tab thumbs, gliding rows, staggered list entry, confetti, spinning rays,
  sheen sweeps, pulsing live dots (`js/polish.js`, 30 `@keyframes` in the CSS). Most are already off for reduced motion.
- `.mu-name` is defined twice with different meanings (l.321 and l.1080), a sign of rounds stacked on rounds.
- The stylesheet is organised by "rounds" (News round 3, 4, 6, 7, 8, 9…), each overriding the one before.

### Top 10 AI-tells (most visible first)
1. Slanted all-caps Kanit on every page title, card title and team name.
2. Orange used for everything (kickers, slot pills, tile edge, win chance, buttons, tags, avatar, FAB).
3. Every block in the same card, cards inside cards; nothing is more important than anything else.
4. Four equal stat tiles at the top of My Team, as loud as the matchup.
5. Spaced-caps micro-labels and monospace numbers everywhere.
6. Random team-colour squares before every team name, teal-vs-green matchup bar.
7. Gradients, glows, sheens, medals and sunbursts on News/#1/#2 cards, Account hero, sign-in, deadline banner.
8. Content in a 1240px box with 340px empty each side at 1920.
9. Big red alert boxes and dashed "add" boxes taking the space the important things need.
10. A loud orange floating "Ask AI" pill on top of content.

### Hierarchy on My Team

On a Sunday the question is: **"Am I going to win this week, and is my lineup set?"** So the most important things are
this week's matchup (score/projection, win chance, opponent) and anything that must be fixed before kickoff.

Today, at 1440 × 900 (what you see without scrolling):
- The **largest text on the page is the team name** ("SUNDAY SCARIES", 43px slanted caps), which the user already knows.
- Next come **two full-width red alert boxes** and **four equal tiles** (30px numbers each).
- The **matchup starts at 412px down**; its scores (46px) are about the size of the team name, and the win chance (32px)
  is smaller than the scores. Only the top of the position table is visible.
- The **starting lineup starts at 976px**, below the fold. Start or sit starts at the same height.

What competes with the matchup: the page title, the four tiles (one with an orange edge), the red alert boxes, the
orange "Ask AI" pill, and the matchup's own slanted-caps team names.

### Width and layout today

The page never gets wider than 1240px. Every block has the same width at every desktop size:

| Block | Width (px) | Top at 1440 (px) | Height (px) |
| --- | --- | --- | --- |
| Page content | 1208 | – | – |
| Title | 1208 | 95 | 62 |
| Lineup alerts (2 here) | 1208 | 179 | 86 |
| Four tiles | 1208 (4 × 293) | 287 | 102 |
| Matchup | 1208 | 412 | 542 |
| Starting lineup (left column) | 670 | 976 | 733 |
| Start or sit (right column) | 516 | 976 | 939 |
| Weakest spot / fixes | 516 | 1936 | 297 |
| Bench | 670 | 1806 | 542 |
| Injury opportunities (floats right) | 516 | 2255 | 516 |
| Roster strength | 670 | 2445 | 251 |

Page height: 2,903px. Empty space each side: 20px at 1280, 100px at 1440, 180px at 1600, 340px at 1920.
Between 701 and 820 the tiles go 2×2 and the nav wraps to a second row; under 1100 some two-column areas stack.

### Component inventory (how many visual versions exist today)

| Component | Versions | Where |
| --- | --- | --- |
| Card / panel | ~27 named kinds | `.card`, `.tile`, `.pcard`, `.tcard`, `.rcard`, `.gcard`, `.fd-card`, `.pr-card`, `.upg-card`, `.tmn-ev-card`, `.mu-banner`, `.sim-hero`, `.ss-tile`, `.rt-tile`, `.tb-card`, `.tgt-card`, `.empty-card`, `.follow-card`, `.ask-box`, `.vm-box`, `.schedbox`, `.logbox`, `.scrollbox`, `.tablebox`, `.po-panel`, `.sp-panel`, `.auth-card` |
| Buttons | 9 classes, ~6 looks | `.btn`, `.primary`, `.ghost`, `.acct-btn`, `.alert-btn`, `.theme-btn`, `.follow-btn`, `.shot-btn`, `.auth-cta-btn`, plus `.mu-all`, `.ai-fab`, white pill buttons in League hub |
| Segmented controls / tabs | 6 | `.seg`, `.pl-seg`, `.ros-seg`, `.tr-tabs` (underlined), `.pr-toggle`, News left-rail tabs, top nav pills |
| Chips / badges / tags | ~33 classes | `.chip`, `.pchip`, `.fchip`, `.tchip`, `.ss-chip`, `.mu-chip`, `.ol-chip`, `.as-chip`, `.cmp-chip`, `.tmn-chip`, `.tmn-lchip`, `.tw-chip`, `.badge`, `.acc-badge`, `.mu-badge`, `.tag`, `.vtag`, `.wk-tag`, `.live-tag`, `.pill`, `.ir-pill`, `.tw-pill`, `.demo-pill`, `.pos`, `.slot` (angled), status letters Q/O/IR… |
| Tables | 1 base + ~40 row styles | `table` plus `.lrow`, `.prow`, `.pr-row`, `.tgt-row`, `.road-row`, `.root-row`, `.sh-row`, `.fa-row`, `.ir-row`… |
| Dropdowns / selects | 3 | native select (League hub), `.league-switch`, roster picker |
| Inputs | 3 looks | search fields, "Add a player" inputs, the six-slot code input |
| Modals / drawers / pops | 7 | `.modal` (player card), `.ai-drawer`, `.alert-pop`, `.m-sheet` (phone), `.pr-pop`, `.vid-modal`, head-to-head modal |
| Player card | 1, with team-gradient head | `.modal` + `.pc-top` / `.mhead` |
| Toasts | 1 (+ icon variant from polish.js) | `.toast` |
| Empty states | 12 | `.empty`, `.acc-empty`, `.fd-none`, `.hl-empty`, `.reel-empty`, `.ros-none`, `.rt-empty`, `.ss-empty`, `.tb-empty`, `.tmn-empty`, `.tw-empty`, `.empty-card` |
| Loading skeletons | 8 | `.skel`, `.sk-bar`, `.sk-row`, `.sk-list`, `.auth-loading`, `.hl-loading`, `.nws-load`, `.tmn-loading` |
| Bars / meters | ~6 | matchup bar, strength bars, playoff bars, realism gauge (red-amber-green gradient), Season Sim arc gauge, value bars |

### Current tokens (counted in `css/styles.css`, 2,590 lines)

- **Colours:** 15 named colour variables per theme (`--bg`, `--surface`, `--surface-2`, `--surface-3`, `--ink`, `--muted`,
  `--line`, `--accent`, `--accent-ink`, `--accent-soft`, `--good/-soft`, `--bad/-soft`, `--warn/-soft`, `--bar`,
  `--bar-ink`), plus gold/silver sets for News. But also **331 hard-coded hex colours (121 distinct)** and
  **152 rgba colours (80 distinct)**: `#fff` ×99, `#FF5A14` ×11, `#0B0C0E` ×9, `#000` ×8, `#333` ×6…
  Plus ~104 inline `style="…"` attributes built in `js/app.js` and `js/news.js`.
- **Contrast today:** dark theme passes AA everywhere (muted 6.7:1 on cards). Light theme fails for coloured text:
  orange text 3.3:1 on white, green 3.5:1, amber 3.8:1, red 4.4:1 (AA needs 4.5:1).
- **Radius:** 26 distinct values (99px ×81, 50% ×53, 10px ×30, `--r-sm` ×25, 4px ×18, 6px ×15, `--r` ×14, 12px ×14, 8px ×9…).
- **Shadows:** 124 uses, 88 distinct values.
- **Fonts:** Kanit (slanted display, 5 styles), Inter (5 weights), IBM Plex Mono (3 weights): 3 families
  loaded from Google Fonts, no preload.
- **Font sizes:** 619 uses, **50 distinct sizes** (13px ×75, 12px ×75, 12.5px ×59, 13.5px ×45, 11px ×45, 10.5px ×43,
  11.5px ×40, 14px ×34, 15px ×32, 10px ×17, 16px ×16, 20px ×14, 24px ×13, 26px ×10, 9.5px ×9…).
- **Font weights:** 700 ×113, 600 ×94, 800 ×77, 500 ×10, 900 ×5, 400 ×2.
- **Letter-spacing:** 20 distinct values (.08em ×24, .1em ×21, .06em ×19…).
- **Spacing:** 171 distinct padding values; 42 distinct gap values (10px ×93, 8px ×84, 6px ×59, 12px ×48…).
- **Motion:** 30 `@keyframes`, 45 `animation:` and 49 `transition:` rules; plus `js/polish.js`.
- **Breakpoints:** 23 different media-query widths (600, 700, 560, 820, 900, 1100, 620, 640, 1240, 520…).

---

## Proposed direction (for the owner's notes)

Mockup: `design-audit/proposal/my-team.html` (open it from the repo; add `?light` for light mode).
Screenshots: `design-audit/proposal/my-team-<width>-<theme>.png` at 1280, 1440, 1600 and 1920.

### Type
- **One family: Archivo** (free, Open Font License), self-hosted as one variable file (90KB, Latin) with weight
  400-800 and width 62-125%. Normal width for all text; a condensed cut (78% width, bold) only for big numbers and
  the wordmark, which gives the sports-scoreboard feel without slanted caps. Replaces Kanit + Inter + IBM Plex Mono
  (3 families from Google Fonts). Preloaded, `font-display: swap`.
- **Six sizes:** 12 (labels, meta), 13 (secondary), 14 (body, tables), 16 (section titles), 22 (page title,
  sub-display numbers), 40 (key numbers). Matchup scores go to 56 as the one exception.
- Weights: 400, 500, 600, 700.
- **Tabular figures for every stat** (Archivo's figures are tabular; we also set `tabular-nums`). No monospace.
- **Sentence case** for every heading. Caps only for position codes (QB, RB, FLEX) and status letters (Q, O, IR),
  which are real abbreviations. No letter-spaced caps labels.

### Colour
- Neutral base with real steps, one accent, meaning colours only for meaning.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `--bg` | #0C0D0F | #F4F4F2 | page |
| `--surface` | #141518 | #FFFFFF | panels |
| `--raised` | #1B1D21 | #F0F0EE | hover, selected row, inner wells |
| `--line` | #25282D | #E2E2DF | dividers, panel borders |
| `--line-strong` | #34383E | #C9CACD | inputs, buttons, the "them" side of bars |
| `--ink` | #ECEDEF | #141517 | text |
| `--muted` | #9EA3AB | #5C6168 | secondary text |
| `--subtle` | #80858E | #686D74 | least important text |
| `--accent` (TM orange) | #FF6B2C | #C2410C | primary buttons, your win chance, active tab, key numbers |
| `--good` | #3DCB7E | #10784A | good matchup, gains |
| `--bad` | #F2706B | #C8322F | lineup problems, losses, Out |
| `--warn` | #E6AC3E | #8F5B00 | Questionable, warnings |

- Contrast (all AA): dark ink 15.6:1, muted 7.2:1, subtle 4.9:1, orange 6.4:1, green 8.7:1, red 6.4:1, amber 9.0:1 on panels.
  Light ink 18.3:1, muted 6.2:1, subtle 5.2:1, orange 5.2:1, green 5.5:1, red 5.3:1, amber 5.7:1 on white.
  Buttons: dark text on orange 6.4:1 (dark theme), white on orange 5.2:1 (light theme).
- Light-mode orange is deeper (#C2410C) so orange text passes AA; the logo keeps its own orange.
- Fantasy-team colours stop being decoration: no colour square before every team name. The matchup bar becomes
  "you" (orange) vs "them" (grey). NFL jersey badges stay (they carry the number and team).

### Surfaces
- **Panel** (1px border, 8px radius, no shadow) only for the top-level blocks of a page. Inside a panel: dividers and
  spacing, never another bordered card.
- **Raised fill** (no border) for wells, the selected row and hover.
- **Radius scale: 4px** (badges, small tags) · **8px** (panels, buttons, inputs, chips) · **round** (avatar, dots).
- **Borders over shadows.** One soft shadow only for things that float (menus, modals, toasts, the Ask AI button).

### Layout (desktop, 701px and up)
- `max-width: 1600px`, side padding `clamp(20px, 3vw, 48px)`.
- **1280-1599:** two columns: main (fluid, about 880-970px) + right rail 360px.
  Header row: page title on the left, the season numbers (record, power rank, playoff odds, weakest spot, on bye) as a
  quiet strip on the right, replacing the four tiles.
  Main: matchup (biggest thing on the page) → starting lineup with bench under it in one table → IR → roster strength.
  Rail: "Fix before kickoff" (lineup alerts as short rows) → Start or sit → weakest spot with waiver options → injury opportunities.
- **1600+:** a third column on the left (280px): the season numbers move there with title odds and projected finish
  (from Season Sim), plus a compact playoff race (rank, team, record, playoff odds). Cards never stretch; the extra
  width becomes a column.
- 701-1279: one column, rail content flows under the matchup (worked out in Chat 3).

### Motion
- 160ms ease-out on hover and focus colour changes only. No rolling numbers, sliding thumbs, sheens, confetti, spinning
  rays or pulsing glows. Everything off under `prefers-reduced-motion`.

### What the mockup changes on My Team (nothing removed)
- The four tiles become a quiet strip (1280-1599) or the Season panel (1600+). Same numbers. The "Week 14 projection"
  tile's number lives in the matchup (see Open question 1).
- Lineup alerts move from two full-width red boxes to a "Fix before kickoff" panel next to the matchup, and the two
  flagged lineup rows get a thin red edge.
- Lineup and bench become one dense table (slot, player, average, projection right-aligned). Click still opens the card.
- Start or sit: the same click-to-pick flow, nothing pre-placed, but two small empty slots instead of 150px dashed boxes,
  and your players as small chips instead of a second boxed grid.
- Position peek, "See all 9 positions" link, weakest spot (never DEF or K), injury opportunities, roster strength:
  all kept, restyled.
