# Feature notes (running list)

Notes taken 2026-11-09. Build only when the owner says to.

## Planned (not started)

### Google Search setup (added 2026-11-14)
Configure Google Search for www.trademetric.app so the site shows up properly in Google.
- Set up Google Search Console and verify the domain (DNS TXT record at GoDaddy).
- Add a `sitemap.xml` and `robots.txt`, and submit the sitemap in Search Console.
- Check page titles, meta descriptions and share previews (Open Graph) on the public pages, especially the free rankings page.
- Keep paid/signed-in pages out of the index; let rankings be indexed.
- Request indexing once it's live and watch the coverage report for errors.

## 1. Big-play banners + News tab

**Status: LIVE. Merged to main 2026-11-09 (merge commit e6bb756), deploys to www.trademetric.app.** The `news-tab` branch is pushed too (b55d59f).
- Merge note: main had moved on (roster picker + IR). The only conflict was css/styles.css, where both sides added a block at the same spot (IR styles and News styles). Both were kept. Cache-busters: app.js?v=5, news.js?v=2, styles.css?v=5. After the merge, My Team, Trades, Players, Hub, Season and News all rendered with no console errors.
- **Matchup strip:** it is hidden for the sample league (`tmnNowHtml` skips key `sample` / `S.example`). It only shows real imported leagues' matchups. The owner thought the sample score was a placeholder, so it should never show demo data.

### Refresh round (owner asked: refresh the whole tab, better and less repetitive headings, clips attached to their play, remove Final lines)
- **Final lines removed:** the `Finals` filter and the Final lines card (`tmnFinalsCard`) are gone. Filters are now `All · Big plays · Injuries · Clips`, each with a count. Matchup results stay as cards in a "Results" section under All, with headlines written from the margin (Survived / Blowout / Heartbreaker…).
- **Layout:** header with a Live pill and a one-line summary ("6 big plays · 1 injury to watch · 3 with video"). The Now strip has two rows (your team, their team) and a win-% bar, and clicking a tile filters to that league. The feed is split into sections (Big plays, Injuries, Results, Trade and waiver signals) in mood order. Big plays are a **timeline**: day headers, the real time of the play plus the quarter and clock on the left rail, and a colored dot per type.
- **Headlines:** `TMN_COPY` in js/news.js, 4–8 templates per type. They are filled with real details: `{p}` / `{last}` (name), `{y}` (yards), `{nick}` (NFL opponent, e.g. Ravens), `{qtxt}` (in the 3rd), `{pts}`, `{wp}` / `{wp0}`, `{opp}` / `{team}` (fantasy teams), `{x}` / `{pr}` (vs projection). An `r|` or `c|` prefix makes a template runs-only or catches-only. A template is skipped if this play lacks a detail it needs. `tmnHead` rotates through every template for a type before any repeats (`TMN.used`, saved in localStorage). Labels: Long touchdown, Second TD, Hat trick, Breakaway, Big run, Deep ball, Going off, Lead change, Opponent hurt, Against you.
- **Clips attached to the play:** `tmnClipMap()`. Each clip goes to at most one play, and only if it is the same player in the same game (ESPN clips carry the game id; `api/live.js` now adds `id` to each game). The title's yardage must match within 1 yard. With no yardage in the title, the clip still matches if it names the TD ("second TD") or if he had only one big play that game. TD versus non-TD and run versus catch wording are checked, and the clip must be posted after the play. A matched clip shows on the card as "Watch the play" and opens the viewer. The Clips filter shows every clip, with matched ones outlined and linked back to their play.
- **Tested:** Playwright, all `/api` mocked, sample league, 5 plays + 1 big game, 4 clips. The right clips attached; a "12-yard run" clip was correctly NOT attached to a 31-yd run. Headlines rotate. No console errors in light/dark at 1280 and 390.

### What was built (round 1)
- **Files:** `js/news.js` (engine, banners, News tab, settings; loaded before app.js), `api/plays.js` (ESPN play-by-play), small hooks in `js/app.js` (tab, live poll, bell, Account → Leagues), `index.html` (News nav button, view, FAQ entry "News tab and big-play banners"), styles in the "News tab and big-play banners" block of `css/styles.css`.
- **Thresholds** live in `TMN_R` at the top of `js/news.js`.
- **`/api/plays`** reads ESPN's scoreboard + game summary for every game that has kicked off, keeps TDs and 20+ yd runs/catches, parses names from both text styles, drops penalty no-plays. Cached 1 min live. **Not yet verified against live ESPN.** If it returns `ok:false`, the page falls back to comparing stat totals between 2-minute checks.
- **Banners:** arrive big (8s hold, timer bar), shrink into a corner chip that lasts 5 minutes; tap either → News. Clincher holds 20s, gold, stamped. One banner per 90s. Bell counts unseen News events.
- **First load is silent:** whatever already happened when the page opens goes into the feed without popping banners.
- **Settings:** Account → Leagues → Notifications: a banner switch per league + "Your opponents' big plays" (off by default). Saved in `S.notif`.

### Differences from the spec (decide if any should change)
- **Not built (no live data source):** 25+ yd catch with 20+ YAC, and bench player hitting 70%+ snaps.
- **2.2× projection rule also requires 12+ pts.**
- **Banners fire only when he's in your starting lineup** in a league with banners on. Bench plays still go into the feed, tagged "bench".
- **QB passing TDs don't count as "his" TD** — the receiver gets the banner.
- **Crunch swing** uses the projected final margin flipping from ≤0 to >0 with ≤30 projected pts left; max one per league per 10 min.
- **Clincher hard check:** lead > (sum over their unfinished starters of max(3× remaining projection, 8× fraction of game left)) + 2, and win % ≥ 99%.
- **Opponent ruled out mid-game** uses Sleeper's status flipping to Out/IR during his game (best effort).
- **Other leagues' win %** use that league's scoring and real lineups/schedule when the import has them. A league with no imported schedule shows no matchup.

### Still open
1. Verify `/api/plays` against a real Sunday (`/api/plays?week=N` during games), and check how often real clip titles carry yardage.
2. Web push / mobile app for phone alerts when the site is closed.

---

### Banner trigger rules (spec)
- **Rushes:** 30+ yards; 50+ automatic.
- **Receptions:** 40+ yards; 25+ with 20+ YAC (*not built*).
- **Touchdowns:** 1st TD only if 20+ yards or worth 12+ pts; 2nd always; 3rd+ always, escalating copy.
- **Big game:** 28+ pts, or 2.2× pregame projection.
- **Clincher:** WP 99%+ and nothing left on their side can catch you; once per matchup.
- **Crunch swing:** losing or tied, late in the final game, your player scores and you flip to winning.
- **Opponent / roster impact:** opponent's starting RB or WR out mid-game; bench player at 70%+ snaps (*not built*).

### News tab scope — GLOBAL across all leagues
- Every item carries a league chip; `All leagues ▾` dropdown; Now strip = your real matchups; banner on/off per league in Account → Leagues.

### News tab moods
- **Gameday (live):** big plays first. **Day-after:** results first. **Midweek:** injuries, waiver and trade signals first.

## Motion polish ported from 21st.dev (added 2026-11-16)
All of it lives in `js/polish.js` (loaded last, never changes app.js logic) with styles at the end of `css/styles.css`. Everything respects the "reduce motion" setting.
- **Round 1:** sliding highlight under segmented controls and the Trade builder / Trade ideas tabs; table rows glide to their new spot on re-sort; key numbers roll to their new value; shimmer loaders; weekly points chart in the player card; alerts grouped by day. Animated theme switch (circle reveal from the sun/moon button, phone menu too) is in app.js.
- **Round 2:** alerts popup items and News cards arrive one after another (Magic UI "Animated List", only when the popup opens or the tab is first shown, not on every refresh); the Live dot ripples (iconiq "Status Dot"); confetti bursts out of a "clinched" banner (Magic UI "Confetti", own small canvas, no library); the toast gets a green check or amber "!" icon and slides up (cnippet "Toast").
- Not used: the Colorful-Pricing section (owner decided to keep the current pricing grid). A win-chance ring on the matchup (Magic UI "Animated Circular Progress Bar") shipped briefly and was removed the same day at the owner's request.

## Scoreboard touches (added 2026-11-16, live on main)
Owner tried two bigger restyles (a red palette, then a fully "turned up" orange version) and kept only three pieces, then put Season Sim and the My Team matchup back to normal the same day; only the trade chart change remains. Everything else stays exactly as on main, including the My Team tiles and colors.
- **Trade week chart:** playoffs shown as an orange band with an orange top edge and label; bold slanted bar values and week labels.

## Trade deadline notifications (added 2026-11-25, LIVE on main, commit 3c9fa96)
All in `js/deadline.js` (loaded after app.js) plus small hooks in news.js (banners/chips), app.js (bell, league settings) and styles at the end of `css/styles.css`.
- **Your fantasy leagues (loud):** for every saved league with a deadline, a pop-up banner and a bell alert about a week out, about 3 days out ("Trade deadline this Friday"), and a final one in the last 24 hours. The final one is a dark card with a red glow, a ticking clock, a big live countdown and a "Build a trade" button. It then stays as a countdown chip in the corner until the deadline passes or you close it, and the Trades tab shows a countdown bar. Within the week before, the Trades tab shows a slim amber line instead. Each notice pops once per account; banners follow the per-league switches in Account → Leagues.
- **Where the deadline comes from:** ESPN gives an exact date and time (`settings.tradeSettings.deadlineDate`). Sleeper gives a week (`settings.trade_deadline`, 99 = no deadline); its deadline is when the last game of that week ends, worked out from the kickoff times. Read at import and on every league sync, so leagues imported earlier pick it up on the next visit.
- **The real NFL deadline (quiet):** two bell rows only, about a week before and on the day. The date is set per season in `TDL_NFL` at the top of `js/deadline.js` (2026: Tue Nov 10, 4:00 pm ET, already passed). Add next season's date there.

## Emails (added 2026-11-25, on the `emails` branch, NOT live)
Account emails (welcome, league stopped updating) plus update emails with their own switches: weekly recap (matchup, standout games, #1 at his position, highlights), injuries (off by default), trade deadline, clinch, championship, and offseason season recap (built, off), player moves and the August draft reminder. Everything goes through `api/_email.js`; `EMAIL_LIVE` is off so emails only reach the owner. Full notes, rules and setup steps: `docs/emails.md`.

## Payments (added 2026-11-25, on the `payments` branch, test mode only, NOT live)
Pro through Stripe: monthly or yearly, 7-day free trial with a card up front, one trial per account ever, 7-day grace after a failed payment with a banner. Stripe's own pages for paying and for card / plan / cancel. Prices are read from Stripe. Billing emails (trial ending in 2 days, receipt, payment failed, yearly renewal 7 days before, cancelled) are always sent. Beta users' deal and the refunds wording are waiting on the owner. Full setup and the go-live checklist: `docs/payments.md`.

## Finished week stays up for an hour (added 2026-12-01)
When the last game of the week ends (normally Monday night), the site keeps showing that week (your matchup and the final scores) for one hour, then moves on to the next week. Before this it moved on the moment the last game went final. `/api/live` sends the time the week ended (`doneAt`): the first server to see every game final saves it in the shared store so all devices agree; without the store it is worked out from the last kickoff. The hold itself is in `checkRollover()` in `js/app.js`.

## Live matchup uses the real set lineups; Season Sim uses best lineups (added 2026-12-09)
- **Live matchup card, full matchup view, position-by-position table (and the briefing line):** exactly the starters each owner has set in the league right now, synced from Sleeper/ESPN. Empty slots score 0, benched players never count, even if they're scoring more. Score = actual points for players whose games have started or finished plus projections for set starters still to play; the win % comes from those lineups. Changes show up on the next league sync.
- **Season Sim (playoff/title odds, standings sim, road ahead, trade ratings, playoff % tiles):** always the best lineup by projection, this week included, so moving players in and out of your lineup doesn't move the odds.
- Lineup alerts (levels changed 2026-12-23) flag an empty slot, a starter who can't play, or a bench player projected higher: 0.7 to 2.3 points more is an amber "consider changing" alert on the site, above 2.3 is red and also a phone notification. Swaps are picked as the best overall combination, each player used once; the card doesn't fix it for you.
- ESPN leaves an empty starting slot out of its lineup data; `realLineup()` now puts it back as "Empty" so the rows line up with the opponent's.
- Code: `weekLine(players, w, tid)` in `js/app.js` uses the set lineup only when given a team id; `simulate()` and the Season Sim road never pass one.

## Season Sim works for every league calendar (fixed 2026-12-23)
- My Team, Trades, League and Season Sim crashed from Week 16 on in leagues with 6 or more playoff teams when the regular season ran 15+ weeks, or when the league also plays the league average each week (two results a week, so the win-loss record looked like twice as many weeks). The playoff rounds in `simulate()` now start after the league's own regular season, and `realPlayed()` turns doubled results back into weeks.
- Not done: for league-average leagues the sim still only plays the head-to-head game in the weeks left, so mid-season odds and projected records are rough. It needs the league's setting saved at import.

## Live fixes (2026-12-23)

- **News summaries only come from stories the server found.** Every story `/api/news` and `/api/feed` hands out carries a seal (`sg`, see `api/_story.js`). `/api/news?recap=1` only writes a summary when the seal matches the story's address, headline and text. Player facts and a trade's teams come from `data/nfl.json`, never from the page. There is one summary per story and player, and a story is only written up as a trade when it says so about him (`tradeSays`, the same text in `api/news.js` and `js/news.js`) and our data confirmed the move. A move first seen between November 15 and March 7 is never called a trade, because the NFL allows none then, and neither is a signing or a waiver claim. Saved summaries now use `v9` keys, so nothing saved before this is shown. Test: `node scripts/test-news-seal.mjs`.
- **Fantasy playoffs** use the league's own bracket (`js/playoffs.js`, kept on `S.real.po`, re-read with every league sync). My Team shows the playoff opponent, a bye, "knocked out" or the champion. Season Sim plays out only what is left of the bracket. While the league hasn't closed last week's games, both say they're waiting and show no odds. Lineup alerts stop once your season is over. Rounds that last two weeks count in the title odds, but the matchup card sends people to their league's app. Leagues added by hand say that we can't see their bracket. Test: `node scripts/test-playoffs.mjs`.
- **100% and 0%** only show when nothing can change them (`sureIn`, `sureOut`, `pctSure`). Division winners are allowed for. Leagues added by hand are never certain, because their schedule is made up. Otherwise ">99%" and "<1%".
- **After Week 18** the site stays on Week 18 (`scripts/update_data.py` and `js/app.js`).
- **Leagues without platform data** no longer crash once the NFL has played more weeks than the made-up schedule has.
- **When merging into `offseason-main`:** `js/offnews.js` must pass `sg` along if it asks for summaries, and `js/playoffs.js` must load before `js/app.js`.

## Data sources and credits (2026-12-23)
- **Credits page:** `/credits` (`credits.html`, linked in the footer) names only the sources whose terms ask for a credit: the NFL stats (CC BY 4.0), the expected points data (CC BY-SA 4.0) and the live market values. Read a source's terms before adding one or removing a credit.
- **Market value credit:** its terms ask for the name and a link near the numbers on every page that shows the values or anything built from them, with at least one link outside sign-in and in the page's own HTML. It sits on the Trades tab (`index.html`) and on Trade values and Compare players (`mkCredit` in `js/app.js`). Anything new that shows trade values or grades needs it too.
- **Market value refresh:** once every 3 hours at most, also from the terms. `/api/market` keeps one copy in the shared store (`market:fc1`, `market:fc2`) and a server has to claim the refresh there first, so two can't ask at once. If the store is down, or there isn't one (previews), it answers with an error and the page uses the daily copy. The daily job (`scripts/market.py`) copies what `/api/market` returns and never asks the source itself.
- **Help** describes how numbers are made in general terms only: no source names, no weights, no cutoffs.

## AI costs (2026-12-23)

- **Only signed-in accounts can spend AI money**, during the beta too: trade requests and screenshots (`/api/ai`) and one player's news (`/api/news?name=`). The rules live in `api/_ai_guard.js`. `tmFetch` in `js/plan.js` always sends the sign-in for these two, and only these two, because a request with a sign-in can't use the shared cache.
- **Limits:** 20 AI requests an hour and 40 a day per account, 300 a day for the whole site. A player's news is far cheaper: 120 an hour and 150 a day per account, 1,500 a day for the site. The daily counts are one row each in `shared_kv` (`ai_use:ask`, `ai_use:news`), overwritten every day, with a scrambled account id. No new table. Past the limit, player news still shows plain headlines.
- A made-up player name gets plain headlines and never reaches the AI. Requests are capped at 12,000 characters and one screenshot.
- News summaries (`?recap=1`) were already limited to stories the server found. Since the same day every line is checked before it is saved (`backed` in `api/_ai.js`): a number or a prediction that isn't in the story or in our own data drops the line, and an unbacked title drops the whole summary.
- **No key and no bill (since 2026-12-23):** the AI runs through Vercel's AI Gateway (`api/_ai.js`) on the free monthly credit of the Vercel account, with a model the free credit covers (Gemini). Vercel gives each running function its own short-lived pass, so there is nothing to paste or lose. When the credit is used up, summaries stop and people see plain headlines until next month. Don't buy credit without the owner's say: that turns the free credit off for good.
- **When merging into `offseason-main`:** the player take there (`api/_take.js`) already asks for a sign-in, but it should count against the same daily limits (`aiSpend`).
- Test: `node scripts/test-ai-guard.mjs`.

## AI Helper removed (2026-12-23)

- The owner took the AI question bot off the site: its button, its panel, the weekly briefing inside it, and `/api/news?batch=`, which only it used. The trade request box, the screenshot reader and news summaries stay.
- Questions people asked before are still in their saved state (`S.chat`) and are no longer read or shown.
- **When merging into `offseason-main`:** take the Helper out there too.
