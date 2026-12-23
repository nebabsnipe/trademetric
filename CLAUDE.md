# TradeMetric — project rules for Claude

TradeMetric (trademetric.app) is a paid fantasy football trade analyzer. Hosted on Vercel, deployed from this repo (`nebabsnipe/trademetric`). Domain registered at GoDaddy.

**This repo is public.** Never commit secrets (API keys, passwords, private league IDs, personal emails) or the TM Score weights to it, in code comments or docs. Secrets go in Vercel environment variables.

## How this codebase works (read before editing)
- Plain HTML/CSS/vanilla JS, no framework, no build step. `index.html` + `css/styles.css` + `js/app.js` (most logic), `js/news.js`, `js/mobile.js`. Serverless functions in `api/` (Vercel). Data in `data/` (rebuilt daily by `.github/workflows/update-data.yml`). Database/auth is Supabase (`supabase/*.sql`). See `README.md` for the full file map.
- Run locally: `npm run dev` → http://localhost:3000. AI features and `/api` need Vercel (`vercel dev`) or the deployed preview.
- **Bump the `?v=` cache-busters in `index.html` whenever you change any css or js file**, otherwise users keep the old file.
- Test changes in a browser at desktop (1280) and phone (390) widths, light and dark mode, and check the console for errors before pushing.
- Don't only test as the owner: other users differ in address, platform (Sleeper vs ESPN), account age and empty browser caches.
- The Vercel preview environment is missing `SUPABASE_SECRET_KEY` and `ANTHROPIC_API_KEY`, so previews show raw headlines and no shared store.
- Pushing to `main` deploys to www.trademetric.app in about a minute. Only push to main when the owner says to.
- The owner isn't a programmer: explain changes in plain words, not code terms.

## Codex second opinion
- Before telling the owner that a change to **payments, sign-in, trade values, alerts or emails** is finished, run a Codex review of it, fix the real problems, and tell the owner in plain words what it found.
- Not committed yet: `codex review --uncommitted`. Committed on a branch: `codex review --base origin/main` (use `origin/offseason-main` for offseason work). Check `codex review --help` if an option is refused.
- If you fail to fix the same bug twice, hand it to Codex (`/codex:rescue`, or `codex exec` if the plugin isn't there).
- Skip Codex for small text or style changes.
- If Codex isn't installed or signed in, say the review didn't happen. Never skip it silently.
- Leave the Codex review gate off.

## Design tools
- Before any visual work, read the `trademetric-design` skill (`.claude/skills/trademetric-design`). It says which tool fits which job and the order to work in.
- Use the design skills and connectors whenever they make the result better, without asking first. Ask before anything that costs money.
- In the repo: `impeccable`, `ui-ux-pro-max`, `web-design-guidelines`, `fontpool-typography`, and three servers in `.mcp.json` (`magicui`, `shadcn` for React Bits and Canvas UI, `fontpool`). The versions are pinned; don't move them to `@latest`.
- The rules in this file beat anything a design skill suggests.

## Feature plans and history
Longer plans and build notes are in `docs/`: offseason mode, season recap, trade visuals, advanced stats, accounts, account sync, push notifications, emails, and a running feature-notes list. Read the relevant one before working on that area, and update it when something ships or a decision changes.

## Hard rules — never break these
- **Never name other fantasy sites or data sources** anywhere on the site. Exceptions the owner approved (2026-12-23): Sleeper and ESPN as league platforms, the outlet name on a news story or video, and credits a source's terms require. Those go on `/credits` (`credits.html`), plus the market value credit next to trade values, grades and ideas (`mkCredit` in `js/app.js`, `.mk-credit` in `index.html`). Don't remove a credit without checking the source's terms.
- **Never show the TM Score weights or formula** anywhere on the site. This covers every blend percentage and grading cutoff, in-season ones too (projections, player values, trade values, trade grades). Numbers people need to use the site are fine, like when a lineup alert fires.
- **Never show a 100% chance to win** unless the user is truly 100% to win.
- **Every trade must be verified as real** before it is shown as a trade alert (we once showed a false "Brock Bowers traded to the Raiders" alert).
- **Redraft only** for now. No dynasty features yet.
- **Rankings stay free/public.** Everything else is premium. During the beta, everyone gets Pro unlocked.
- **Keep the site simple and uncluttered.** Aim for a clean, professional look (in the spirit of the big fantasy analysis sites) and avoid anything that looks like generic "AI slop" UI.

## Branches & deploys
- `main` = live site.
- Offseason mode work goes on the `offseason-main` branch (Vercel preview), **not** main. It was built as a copy of the real site's code and gets merged in later.

## Data & accounts
- User data (news history, alerts, league data) is saved **on the server, not in the browser**, so every device gets the same state. The site should work for every user exactly as it does on the owner's machine.
- Player injury/status data comes from one consistent source, preferring the user's own league platform (Sleeper league → Sleeper data, ESPN → ESPN).
- If a user imports a league with the same ID as one already saved, delete the old one and keep the new import.
- Sign-in sessions last one season. Social sign-in (Google, Apple, etc.). The account area should be ready for a subscription system: about $6–8/month or around $50/year, with a 7-day free trial that requires a card up front.
- Account icon letter = first letter of the username.

## Offseason mode
- Offseason is the default/baseline state. Connecting an active league unlocks the in-season trade analyzer and live updates.
- After a league's season ends, accounts auto-switch to offseason mode (owner said about a week; `docs/offseason-mode-plan.md` says 10 days). A season recap ("wrapped") event happens when leagues end.
- The top nav shows all premium tabs; clicking one requires sign-in.
- Offseason TM Score blends expert consensus, ADP and the TradeMetric opportunity score. The weights live in `TMO_W` in `js/offseason.js` (on the `offseason-main` branch). **Never write the weights on the site or in docs** — this repo is public.
- The ranking model should also factor in reports (team usage talk, likely backfield additions, etc.), not just stats.
- Rankings player breakdown: trimmed (no depth chart or extra lines), plus a short per-player "TradeMetric take". Leave the rankings table itself as is.

## My Team (home page)
- Start or sit: **click-only** (no drag), no bulky on/off buttons, and **empty on load** (no pre-placed players).
- No recommended-trades section on My Team.
- No "add a player" type-in box at the bottom.
- Injured reserve card: no "X is IR eligible" text and no "Synced from ESPN" footer.
- No "Week X · stats through Week Y" line at the top. "Load sample league" is removed entirely.
- "Weakest spot" must never pick DEF or K.
- Matchup position comparison: show a "peek" (first few slots, then a fade and a "see all positions" link).
- Lineup alerts: an empty slot, or a bench player projected above the starter. **0.7 to 2.3 points more** = a "consider changing" alert, on the site only. **More than 2.3 points** = a bigger phone notification. Under 0.7 = no alert. (Replaces the old 5-point rule.)
- Injury opportunities: only backups projected over about 7 pts/game with the extra work; can include players to trade for.

## Trades tab
- Big full-width "Trade builder" / "Trade ideas" tabs under the header, with the idea count shown as a badge.
- "Tell us what you want" request box: one input and a few chips. No chat window or extra panels. The AI returns **structured preferences only, never trades**.
- Trade rating "Your starting lineup": a week-by-week chart. No slot-by-slot bars, no position-by-position breakdown, no separate points-per-week strip.
- Trade visuals should make differences clearly visible (slightly exaggerated), since most trades are close.
- Trade recommendations should account for league teams' standings and lineups.

## Other tabs
- No Draft tab in the in-season site.
- Alerts: opening the Alerts tab marks them seen. Seen alerts clear after 3 days, unseen after 7. Trade and #1-finish notifications pop up for users who missed them, only within 7 days.

## Emails
- Owner's list (changed 2026-11-25; the first plan sent almost nothing). Account emails, always sent: welcome, sign-in codes, a league that stops updating. Update emails, each with its own switch in Account → Email: the weekly recap (matchup result, standout games, #1 at his position, highlights, one email after Monday night), injuries (ruled out or IR only, one morning email at most, **off by default**), trade deadline, clinched, championship, and offseason: season recap, player moves, draft reminder.
- Never emailed: lineup alerts, live big plays, news or rumors, unverified trades.
- Every fact in an email comes from the league's own data and is left out rather than risk being wrong (e.g. "#1 at his position" only when the whole position could be checked).
- Every send goes through `sendEmail()` in `api/_email.js`. Never call the email service from anywhere else.
- `EMAIL_LIVE` is on in Production (live since 2026-11-25), so real people get these emails. Don't switch on new kinds, change the schedule or send to everyone without the owner's say. See `docs/emails.md`.

## Phone layout
- A separate phone layout switches automatically from desktop. It should feel app-like (like a native iPhone app), be easy to scroll, and have fewer click-into screens.

## Future plans (don't build unless asked)
- Dynasty support: formulas will change; users would tell the AI their strategy (contending vs. rebuilding, target year).
- Mobile app with big-play banners/notifications linking to highlights.
- Google search configuration (SEO).
- A full professional visual redesign of the whole site.
