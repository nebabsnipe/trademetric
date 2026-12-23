# Season Recap (Draft Plan)

**Working title: "Recap" — final name TBD before launch.**

**Status: Draft — in progress, more cards/features to be added**

A unique, full-screen slideshow experience. NOT a Spotify Wrapped clone — built around the "War Room" identity: dark, data-driven, feels like a front office scouting report being revealed. Each card feels like a verdict being handed down, not a music app stat.

**Format:** Full-screen cards, one idea per screen, tap/click to advance. Dark background, data-reactive accent colors, smooth transitions. Final card is shareable as an image.

**Core identity:** The grade stamp is TradeMetric's signature visual — it hits the screen with authority. The data being shown is *their league's* data, so nothing can replicate it.

---

## Access & Sharing

- **Private by default**: `/recap/[leagueId]/[year]` requires you to be signed in as the owner — no public access, no other league members can view it.
- **Share the final card**: the shareable summary (last card) can be downloaded as an image or shared via link/OG meta. The *card image* is shareable; the *full slideshow* is not.

---

## Card Sequence (Current Draft)

### Card 1 — League Trades Total
**"Your league made X trades this season"**
- Giant animated number counts up to X
- Subtext: "That's X more than the average fantasy league" (if benchmark exists)
- Minimal — the number IS the design
- Background: slow CSS gradient pulse

### Card 2 — Personal Hook + Podium
**"You were involved in X of them"**
- Your number drops in big and bold first
- Podium animates in — 3-step (2nd, 1st, 3rd order like awards ceremony)
- Each slot: manager avatar/initials, name, trade count
- Crown on the most active trader
- Smooth staggered fade-in per podium position

### Card 3 — Your Best Trade
**"Your best trade"**
- Two player cards side by side — what you gave vs. what you got
- Grade badge (A+, A) animates in with a glow effect
- One-line verdict: *"You saw something nobody else did"*
- Green accent

### Card 4 — Your Worst Trade
**"Your worst trade"**
- Same two-card layout
- Grade badge (D, F) with a slight shake/wince animation
- One-liner that's fun not brutal: *"We've all been there"* / *"Hindsight is 20/20"*
- Red accent, light tone

### Card 5 — Trade That Defined Your Season
**"The trade that defined your season"**
- Shows trade + standings impact: before/after position with arrow
- *"You went from X to X in the standings after this"*
- Gold/amber accent

### Card 6 — Most Controversial League Trade
**"Your league's most controversial trade"**
- Trade between two managers (you if applicable)
- Split-screen grade: what each side got per TradeMetric
- *"The trade your league couldn't stop talking about"*
- Closest formula split = most controversial

### Card 7 — Your Best Waiver Add → League Top 5
**"Your best waiver add"**
- Your pickup: player card, week added, points contributed after pickup
- Points-after-pickup calculated by cross-referencing transaction date with weekly scores
- Transitions after 2s to: **"Your league's top 5 waiver adds"**
- Ranked list fades in one by one — manager, player, week, season impact
- ✅ Confirmed: ESPN API returns `WAIVER`, `BBID_WAIVER`, `FREE_AGENT` transaction types with auth cookies already in use

### Card 8 — Rankings Timelapse
**"Here's how your season unfolded"**
- Animated standings race across weeks (bar race or timeline)
- Highlights at start → mid-season → final position
- Auto-callouts at big jumps: *"Week 7 — you climbed 3 spots"*
- Performance comments: *"Went 4-0 in October"* / *"Tough stretch Week 10–12"*
- Most cinematic card — 5–8 seconds to play out

### Card 9 — Highest Scoring Games
**"Your best weeks"**
- Top 3 highest-scoring weeks: week number, score, opponent, W/L
- Shout out standout player performances if player-level data accessible
- *"Week 9 — [Player] dropped 48 for you"*

### Card 10 — Clutch Moments
**"You showed up when it mattered"**
- Playoff week record, close game record (decided by <10 pts)
- Biggest comeback win
- Clutch player: who won you a close matchup
- Stat callouts: *"X-X in elimination games"*

### Final Card — Shareable Summary
**"[League Name] Recap 2026"** *(final name TBD)*
- Your name + team name
- 4–5 key stats grid: trades made, best trade grade, final standing, highest score, waiver rank
- TradeMetric logo + trademetric.app
- Download as image / share button (card image only — full slideshow stays private)
- OG meta for Twitter/X, iMessage preview
- Background: their entire league's trade network rendered as a constellation — all trades as lines connecting manager nodes, fading in slowly. Completely unique to their season.

---

## Visual Identity — "The War Room"

Not a music app. A front office analytics room.

| Element | Treatment |
|---|---|
| Background base | Near-black (#0d0d0d) or deep navy |
| Texture | Subtle blueprint grid or scouting board feel |
| Accent colors | Data-reactive: green (win), red (loss), gold (defining moment), purple (timelapse) |
| Typography | Heavy, high-contrast — precision over bubbly |
| Grade stamp | Signature TradeMetric visual — stamps in with weight, like a verdict |
| Player cards | Slide in like physical trade chips being moved on a board |
| Transitions | Slide + fade; number count-ups; staggered reveals |
| Podium | CSS/JS animated, staggered easing |
| Timelapse | Animated SVG or canvas bar race, ~5–8s autoplay |
| Final card bg | Procedural trade network graph — their league's data generates the visual |
| Shareable card | html-to-image or canvas export |

**Background approach per card type:**
- Simple stat cards (1, 2): slow CSS aurora/mesh gradient
- Trade cards (3, 4, 5, 6): subtle blueprint grid, grade stamp does the heavy lifting
- Waiver card (7): Lottie animation
- Timelapse (8): Three.js or canvas particle field behind the chart
- Scoring/clutch (9, 10): stadium atmosphere blur at low opacity
- Final card: procedural trade network constellation

---

## Data Requirements

| Card | Data needed | Status |
|---|---|---|
| League trade count | All trades this season | ✅ ESPN API |
| Personal trade count + podium | Per-manager trade counts | ✅ ESPN API |
| Best/worst trade | Trade history + formula grades | ✅ ESPN + formula |
| Defining trade | Standings before/after each trade | ✅ ESPN API |
| Controversial trade | Formula grade split across all trades | ✅ ESPN + formula |
| Best waiver add | Waiver transactions + points after pickup | ✅ Confirmed accessible |
| Rankings timelapse | Weekly standings history | ✅ ESPN API |
| Highest scoring games | Weekly scores | ✅ ESPN API |
| Clutch moments | Matchup results + playoff week flags | ✅ ESPN API |
| Player-level shoutouts | Individual weekly scores | ⚠️ Verify depth of ESPN data |
| Shareable card | Aggregated from above | — |

---

## Open Questions
- **Final name**: "Recap" is the working title — nail down before launch
- **Player-level weekly stats** for Card 9 shoutouts — confirm ESPN returns individual scores or need secondary source
- **Timelapse animation library**: lightweight canvas lib vs. custom SVG?
- **URL**: `/recap/[leagueId]/[year]` works for now, update if name changes
- **Auto-play vs. tap-to-advance**: auto-play with pause, or manual only?

---

## Build notes — Phase 1 (data), Nov 2026

The card list is now the 12-card build prompt (league trades, your trades + podium, best, worst, defining trade, biggest fleece, waivers, standings timelapse, best weeks, biggest beatdown, clutch, share card). The approved look is the reference file `recap-reference.html` (not in the repo yet).

- **Endpoint:** `api/recap.js` → `GET /api/recap?league=<id>&year=<yyyy>` with the user's sign-in token. It reads the user's own saved leagues to confirm the league is theirs and which team is theirs. Private leagues: `POST` with the ESPN codes (used for the request only, never stored). ESPN and Sleeper (Sleeper since 2026-12-01, see below).
- **Trades:** ESPN only shows what was in an accepted trade to league members, so trades are rebuilt by following each player's owner over time (draft, pickups, drops, lineup moves, weekly rosters). A move between two teams with no pickup in between is a trade, and it is only counted if it matches a real accepted trade between those teams (vetoed trades never move players, so they drop out).
- **Trade grades:** what each side's players scored after the deal, measured against a replacement-level player at the same position each week. "Biggest fleece" = the league trade with the most lopsided split.
- **Player-level weekly scores:** confirmed, ESPN returns them (used for "top player" on best weeks, best player, waiver points).
- **Comeback:** uses NFL kickoff times to work out the score as each game window started ("down X going into Monday night").
- **In-progress seasons:** the recap uses finished weeks only and says `seasonComplete: false`.
- **Empty states:** the response has a `cards` list saying which cards have real data; the slideshow skips the rest.
- **Manager grade:** blends final finish, start/sit accuracy, trade results and waiver value. The owner approved the blend on 2026-11-25. The blend can be set with the `RECAP_GRADE_W` environment variable and is never shown on the site.

## Build notes — Phase 2 (slideshow), Nov 2026

- **Page:** `recap.html` + `css/recap.css` + `js/recap.js` (all classes `rc-`). Open as `/recap?league=<id>&year=<yyyy>`; with no league it uses the signed-in user's current ESPN league. `/recap/<id>/<yyyy>` (and `/recap/<id>`) also work, through rewrites in `vercel.json`.
- **Look:** copied from the approved reference file; the design is 390×844 and is scaled to fit the window (centred column on desktop).
- **Skipped cards:** the API's `cards` list decides which cards appear; the progress bar and counter only count those.
- **Save image / Share:** the share card is redrawn onto a canvas (no libraries) and saved as a PNG; Share uses the phone's share sheet when it can, otherwise saves the image.
- **Local testing:** on localhost only, `&dev=<espnTeamId>` builds the recap straight from the league's public data without signing in.
- **Recap tab:** the site's Recap tab (offseason mode) now has an "Open your recap" button for signed-in users.
- **Sample recap:** `/recap?sample=1` plays the slideshow from `data/recap-sample.json`, a made-up 10-team league in the same shape the API returns. No sign-in or league needed, so the preview can always show it.
- **Opens on top of the site (owner's request, 2026-11-25):** the Recap tab's buttons open the recap in a layer over the site, with the page behind dimmed and blurred (`tmoRecapOpen` in `js/offseason.js`, `.rcx` in `css/styles.css`). It is the same `recap.html`, loaded in a frame with `?embed=1`. Close with the X, Escape, or a click outside. `/recap` still works as its own page.
- **Cover screen:** the recap now opens on a cover ("Your season, graded.", team and league, three facts, Start) before card 1.
- **Card list:** on wide screens a list of the cards sits beside the card (click to jump, current card highlighted); the card grows to most of the window's height.
- **Recap tab preview:** the tab shows a phone-shaped preview that loops a short video of the sample recap (`media/recap-sample.mp4`, about 15 seconds: the cover pulls back into a stack of cards, the stack flicks through with each card's name underneath, and the camera pushes in on the best trade, the standings race and the share card before looping back to the cover). It is not clickable. If the sample recap or the card designs change, the video needs to be recorded again. People who have "reduce motion" turned on see a still image instead.
- **Team badges (owner's request, 2026-11-25):** every player on the trade, fleece and waiver cards has a small badge in his NFL team's colors with the team's letters, so you can tell who is who at a glance. Colors are the same list the main site uses (`TC` in `js/recap.js`).
- **Waiver card:** under "Your best waiver add" there is now a smaller "Your next best adds" list (up to three, from `waivers.myNext` in the API). The league top 5 rows also carry the team badge.
- **No sample recap for users (owner's decision, 2026-11-25):** the "Watch a sample" buttons were removed; a sample recap is not a feature. The made-up league in `data/recap-sample.json` is now only used for the silent looping preview on the Recap tab (not clickable).
- **Not done yet:** a public link/preview image for sharing (only the image is shareable for now).

## Clutch card and side panel (2026-11-25, owner's notes)

- **Clutch is only shown when it is true.** The card appears if you had a winning record in games decided by under 10 points (at least two of them), or won an elimination game without a losing record in them, or made a real comeback (down 10 or more at a kickoff window and won). Otherwise the card is left out and the recap is one card shorter. Inside the card, a losing close-game record or a winless elimination record is not shown.
- **Biggest comebacks.** The API now returns `clutch.comebacks` (up to three, one per game, biggest hole first; `clutch.comeback` is still the biggest). The card shows the biggest as before and the next two as short rows under it. With comebacks but no clutch records the headline changes ("You were never out of it").
- **Side panel is a slim rail** (owner picked option A of four mock-ups). A thin pill beside the card: the card number in the card's color, a small round up button (previous card) and down button (next card), one dot per card (the current one is tall and glows; tap a dot to jump), and the card's name with what's next in a small label beside its dot. Shown only when the window has room for it.
- Checked with the sample recap (`/recap?sample`) in three cases: clutch, not clutch (card skipped, 11 cards), and comebacks only.

## Save video (2026-11-25)

- **Where:** a "Save video" button on the last card, above Save image / Share. Code in `js/recap-video.js`, styles at the end of `css/recap.css`.
- **What it makes:** a vertical 1080x1920 highlight reel, about 15 seconds, no sound. Scenes: team name and season, final standing with record, best week with the top player, up to two highlights (biggest comeback, best trade, biggest beatdown, in that order, only when the data exists), then the manager grade stamped in with the TradeMetric wordmark. Each scene has its own color, and story-style progress bars run along the top.
- **How:** drawn on a canvas and recorded in the person's own browser. Nothing is uploaded and no server function was added. A sheet shows the video being made (about 15 seconds, the tab has to stay open), then plays it back with Save video, Share (where the device supports sharing a file) and Done.
- **File type:** MP4 where the browser can record it (Chrome, Safari), otherwise WebM. A browser that cannot record video gets a short message and the image option.
- **Checked:** recorded from the sample recap in headless Chrome: a 16.4 second, 1080x1920 MP4 of about 5 MB. Not yet tried on a real phone.

## Recap tab: slide-to-play screen (phase 1, 2026-11-25)

- **What:** signed-in users now land on a new Recap tab screen instead of the old text + "Open your recap" page. A phone-shaped frame plays a small silent loop of the recap, a slide-to-play track at the bottom of the frame opens the slideshow at card 1, and one side card per recap card sits either side (arrows move them along). On a phone the side cards only peek in and a swipeable row of card chips sits under the frame. Signed-out visitors still get the locked Pro page with the sign-in button.
- **Files:** `js/recap-tab.js` and `css/recap-tab.css` (all classes `rc-`). `renderProTab` in `js/offseason.js` hands the Recap tab to `rcTabRender`; `tmoRecapOpen(card)` can now start on a given card and announces when the recap is closed.
- **The preview is the real cards, not a video file.** The frame loads the slideshow page itself in its preview mode (`/recap?demo=1&sample=1`), so the preview always matches the cards. In that mode the buttons and card counter are hidden. `media/recap-sample.mp4` is now only used on the signed-out page.
- **Colours:** the page uses the site's own colours (orange accent, light and dark). The frame keeps the recap's dark look.
- **Two states.** Before watching: badge "Sample league", side cards faded with a lock, chips dimmed. After watching: badge "Your league", "Slide to watch again", side cards and chips open the slideshow at that card.
- **Phase 2, done (2026-11-25, on the `season-recap` branch):**
  - **Watched** means the slideshow reached its last card. It is saved on the account inside the existing saved data (`S.acct.recapSeen`, one entry per "league id:year"), so no new database table or column. The browser also keeps a copy (`tm-recap-seen`) so the screen does not flash the locked look on load; the two copies are brought level whenever the tab opens.
  - **After watching**, the frame plays the same small loop from the user's own league (`/recap?demo=1&league=…&year=…`), the badge says "Your league", and the side cards and chips open the slideshow at that card. Cards the user's recap leaves out are left out of the side cards and chips too. If their own recap cannot load, the sample keeps playing and the badge stays "Sample league".
  - **The unlock** plays once, when the slideshow is closed after the last card was reached: side cards fade up left to right, the locks give way to "Open card", the badge flips.
  - **Hooks added to `js/recap.js`:** it tells the site when the last card is reached, and the small preview tells the site which league and cards it is playing (or that it failed).
  - `?unlocked=1` is removed. The hint under the frame says "This one is yours. Pick any card to jump in." until Save video ships, then "Save it, or pick any card" comes back.
- **Frame preview tidy-up (2026-11-25):** the preview page is loaded at the recap's full 390x844 size and shrunk to the frame, so it looks exactly like the recap. In the preview the TM mark is hidden along with the buttons and counter (the progress bars stay). With "reduce motion" on, the preview stays still on card 1 instead of playing. The preview's address is `/recap?demo=1` (`&sample=1` for the sample league); `?embed=1` was already taken by the full recap that opens on top of the site.
- **The frame plays the designed video, live (owner's request, 2026-11-25):** the frame no longer runs the cards one after another. It plays the designed clip (the cover fills the screen, pulls back into a stack of cards, the stack flicks through with each card's name underneath, and the view pushes in on the best trade, the standings race and the share card, then loops, about 16 seconds). It is not a video file: it is the real recap page opened with `?reel=1`, with `js/recap-reel.js` and `css/recap-reel.css` moving the real cards. That is why the same clip can play the sample league before watching (`/recap?reel=1&sample=1`) and the user's own league after. Cards a recap does not have are left out of the clip. With "reduce motion" on it shows the cover, still. `media/recap-sample.mp4` is still what signed-out visitors see.
- **Before watching, the frame plays the approved video file (owner's request, 2026-11-25):** `media/recap-sample.mp4` (15.0 seconds, 30 frames a second, 624x1350, never re-encoded), with a still from 1.60s (`media/recap-sample-poster.jpg`) shown while it loads. The frame's video area is exactly the video's 390:844 shape, so nothing is cropped, and nothing is drawn on top of it: the "Sample league" label and the slide-to-play track sit in their own strip under the video, inside the same rounded frame. The frame's size follows the window's height so the screen fits a 900px-tall desktop window and a 390 phone without scrolling. The video pauses when the browser tab is hidden, the frame is off screen, another site tab is showing or the slideshow is open; with "reduce motion" on it shows the still and does not play. The slide track is empty at rest (the orange trail only appears as the knob moves). After watching, the frame still plays the live clip (`?reel=1`) of the user's own league until the new coded clip (`js/recap-clip.js`, matched to the video frame by frame) replaces it; if their recap cannot load, the sample video plays.
- **Wide stage and glass buttons (owner's request, 2026-11-27):** the skinny phone frame is now a wide dark stage, about three quarters as wide as it is tall. The approved video plays in the middle at its own 390:844 shape (never cropped, nothing on top of it, caption readable) and a blurred copy of the same picture glows around it, so the centre reads as one wide panel. The slide-to-play track is gone. Under the video, on the glow, sit see-through "glass" buttons: a wide **Play your recap** pill ("Watch again" after watching) and a small round pause button for the preview, with the "Sample league" label above them. Enter still starts the recap. With "reduce motion" on the video starts paused on the still, and the pause button plays it. Side cards: two beside the stage on most desktop windows, four on very wide ones (about 1430px and up), none on a phone (the chip row is still there).
- **The stage always plays the video file for now (owner, 2026-11-27).** After watching, it no longer switches to the older live clip (`?reel=1`). One switch brings that back: `OWN_CLIP` at the top of `js/recap-tab.js`. The frame-matched personal clip (`js/recap-clip.js`, phases 2 and 3 of the owner's video prompt) is not on any branch yet; when it is built it should plug in at that same switch.
- **Live frame, live side cards, one glass button (owner's request, 2026-12-01):** the landing screen was rebuilt in the "transparent, calm" look.
  - **The frame plays the real cards again, not the video file.** The video's top bar (progress marks, card counter, pause) was only a picture, so it could not be paused from its own bar and the screen could not tell which card it was on. The frame now loads the recap page itself (`/recap?tab=1`, `&sample=1` for the sample league) and plays the cards in order, looping. Its own top bar works and is the only pause control. A click or tap on the card pauses and plays, and so does Space. The frame hugs the card (the recap's own 390:844 shape, as tall as the window allows), so there are no empty bands. `media/recap-sample.mp4` is now only used on the signed-out page.
  - **Sample league / Your league** is a small glass label inside the frame's top bar, where the recap's TM mark would be. Before watching the frame plays the sample league; after watching it plays the user's own league (falling back to the sample if theirs cannot load).
  - **One button under the frame:** a see-through glass pill with a small replay icon, "Watch again" ("Watch your recap" before watching). It opens the slideshow at card 1. No accent colour, glow or gradient on it. The separate round pause button and the big orange play circle are gone.
  - **Side cards are small live copies of the cards** (the recap page showing one card, `/recap?mini=<card key>`), still on their finished frame, with a glass caption strip (number and name) along the bottom. They reuse the recap the frame already loaded, so it is only fetched once. Resting the mouse on one lifts it and plays its animation once. Clicking one opens the slideshow at that card.
  - **The row follows the clip.** Left of the frame are the cards before the one playing, right are the ones after, and the row slides one step every time the clip moves on. It wraps round (after the last card comes the first). Nearest neighbours are a little smaller and faded, the next ones smaller, fainter and slightly blurred, and the row's edges fade out.
  - **Moving it by hand:** the arrows, a sideways scroll, click-and-drag, a swipe on a phone, or the left and right arrow keys (when the row has the focus) each move one card. That pauses the clip and jumps it to the card now in the middle. On a phone the neighbours peek in either side; the old chip row is gone.
  - **Before watching:** the side previews are blurred with a small lock in the caption, and clicking one gives a small shake. Watching once lifts the blur left to right.
  - **Reduce motion:** the row jumps instead of sliding, hovering does not play a preview, the icon does not turn, and the clip stays still on card 1.
  - **Hooks added to `js/recap.js`** (the cards themselves were not touched): the `tab` and `mini` modes, messages to the site saying which card is showing and whether it is paused, and orders from the site (go to a card, pause or play, hold while off screen, play a side preview once).
  - **Checked** in a browser at 1280x900 and 390x844, dark and light, locked and unlocked, and with reduce motion: no page scroll at either size and no new console errors.
- **Plays once, quieter side cards (owner's request, 2026-12-23):** this replaces the looping and caption notes above.
  - The frame plays by itself once per sign-in, stops on the last card and stays still. Coming back to the tab or reloading does not restart it; signing in again allows one more play (`tm-recap-auto` in the browser). After that only **Watch again** plays the recap.
  - Tapping the frame or a side card afterwards opens that card finished and paused.
  - Side cards are fainter (34% beside the frame, 14% further out) and have no label strip or lock.
  - Finished leagues on one platform used to stop at Week 14 with no final place, because playoff byes never counted as finished. Fixed in `api/_recap.js`; final places were compared with the league's own for 18 teams in 6 leagues.
  - "The trade that defined your season" fits two-digit places side by side, and "Daylight robbery" only shows when one side got at least 65% of the value.
- **Phase 3 (not started):** the Save video button in the frame stays hidden. Note: a browser-made "Save video" already exists on the slideshow's last card (`js/recap-video.js`).

- **Planned (owner, 2026-11-25):** the landing screen's layout is approved. Its theme and colours will be changed later to feel more like football. Not started; wait for the owner's direction before restyling.

## Save card (2026-12-01, owner's request, part 1 of 2)

- **Where:** a small round glass button in the slideshow's top bar, between the next arrow and pause (36px circle, 44px tap area, "Save card" label on hover with a mouse). It shows on every card of your own recap. It is hidden in the Recap tab's small previews and for the made-up sample league (on localhost it shows for the sample too, for testing).
- **When:** dim (35%) until the card on screen has finished animating: entrance animations, count-ups, the stamp, the timelapse's last week, the waiver card's second view. Pressing it pauses autoplay. A paused card can be saved straight away, because the image is always the finished card, never what happens to be on screen.
- **What it saves:** that card as a 1080x1920 PNG named `trademetric-recap-<year>-<card number>-<card name>.png` (the number is the card's fixed place in the 12, so the share card is always 12). No top bar, arrows or buttons; a small `TradeMetric` / `trademetric.app` footer. The card keeps its own 390-wide layout in the middle and its background runs to the edges.
- **How (no libraries):** `js/recap-save.js` opens the recap page a second time, off screen, as one finished card (`/recap?shot=<card key>`, a new mode in `js/recap.js` that reuses the recap already loaded), then has the browser draw that card onto a canvas with the fonts packed inside. Nothing is uploaded.
- **Card 12's own Save image and Share buttons** now use the same function, so they give the same 1080x1920 image. The older hand-drawn image is kept only as a fallback if the new one fails on the last card.
- **Phones:** the share sheet opens when the phone can share a file (save to Photos, post); otherwise, and on computers, the file downloads.
- **States:** working (thin spinning ring, second clicks ignored), done (check for 1.5s and a glass "Saved" message), failed ("Couldn't save. Try again." and the error goes to Sentry, tagged `recap-save`). Sentry is only set up on the main site, so errors are reported when the recap is open on top of the site (the normal way), not on the bare `/recap` address.
- **Checked** in Chrome at 1280 and 390 with the sample league: cards 3, 8 and 12 saved in about half a second each, no console errors, the tab / side-preview / clip modes unaffected. **Not yet checked on a real iPhone (Safari) or Android phone.**
- **Part 2 (Save video on the Recap tab):** built, see below.

## Save video on the Recap tab (2026-12-01, owner's request, part 2 of 2)

- **Where:** a glass pill beside Watch again under the frame (same height, 12px apart; stacked on a phone with Watch again on top). Only after the recap has been watched and only while the frame is playing the user's own league. Hidden while locked and never shown for the sample league.
- **What it saves:** the short highlight reel that `js/recap-video.js` draws (the same clip as the last card's Save video), as `trademetric-recap-<year>.mp4`: 1080x1920, 30 frames a second, H.264, no sound, with the `TradeMetric` / `trademetric.app` footer on every frame. The clip is about 16 seconds (16.2 for a recap with every scene), not exactly 15; its timing was not changed.
- **How (owner picked the in-browser option):** `js/recap-video-save.js` draws every frame from the clip's clock and hands it to the browser's own H.264 encoder, so it is not recorded while it plays and a slow phone still gets a smooth video. The MP4 file is put together by hand in the same file, so no library was added. Nothing is uploaded and no server function was added.
- **Fallback:** a browser with no built-in encoder records the clip while it plays instead (MP4 where it can, otherwise WebM, about 16 seconds).
- **Button states:** `Saving… 40%` with a spinning ring and a small x that cancels; a second click while it works does nothing; a check and a glass "Saved" message when done; "Couldn't save. Try again." and a Sentry report (tagged `recap-save`, `video`) on failure. The frame's preview rests while the video is being made.
- **Phones:** the share sheet when the phone can share a file, otherwise a download. If making the video took longer than the phone allows between a tap and the share sheet, the button turns into "Tap to save" and one more tap opens it.
- **The last card's own Save video** (records while it plays, in a sheet) is unchanged.
- **Checked** in Chrome at 1280 and 390, dark and light, with the sample league's numbers standing in for a real league: a 16.2 second, 486 frame, 1080x1920 H.264 MP4 of about 12 MB that decodes cleanly; about 12 seconds to save on a desktop, about 52 seconds with the processor slowed four times as a stand-in for a phone. **Not yet checked on a real iPhone or Android phone, or with a real league.**

## Save photo on the Recap tab, smaller Save video, tidier last card (2026-12-01, owner's request)

- **Recap tab, under the frame:** Watch again, then **Save photo**, then a small round **Save video** icon button (glass, 48px, "Save video" label on hover with a mouse). On a phone Watch again sits on top and the other two share the row below.
- **Save photo** saves the card showing in the frame (your own league only, after watching) as the same 1080x1920 PNG as Save card in the slideshow, named the same way (`trademetric-recap-<year>-<number>-<card>.png`). It pauses the frame on that card. Share sheet on phones, download elsewhere. Working ring, a "Saved" message, or "Couldn't save. Try again." with a Sentry report.
- **Save video** works as before (frame-by-frame MP4); the round button grows into a pill with `Saving… 40%` and a small x while it works, then shrinks back. On a phone Save photo steps back to its icon meanwhile so the row fits.
- **Last card (12) in the slideshow:** its Save video, Save image and Share buttons are gone. The recap card now sits centred with one quiet glass Watch again under it. It can still be saved with Save card in the top bar. `js/recap-video.js` is no longer loaded by the slideshow page; the Recap tab loads it when Save video is pressed.
- `js/recap-save.js` now reads the fonts from the card page itself, so a photo saved from the main site has exactly the slideshow's fonts.
- **Checked** in Chrome at 1280 and 390 (dark and light): photo saved in under a second, video progress and cancel, last card at both sizes, no page scroll, no console errors. Not yet checked on a real phone or a real league.

---

## Recap tab unlock (decided 2026-12-01)
- The side cards on the Recap tab unlock once the user has watched the video at all: the preview in the frame has played on screen, or they opened the full recap. They don't have to reach the last card.
- Clicking out of the video at any point (anywhere outside the frame, or closing the full recap) unlocks the side cards and pauses the video.
- The unlock plays a subtle reveal: nearest cards first, each un-blurring and settling into place. Their own league loads in the frame the next time they press play.
- Works for any league (or none yet); it's saved to the account so it stays unlocked on every device.
- **Sleeper league on screen (owner's call, 2026-12-01):** before Sleeper recaps existed, the Recap tab used the user's saved ESPN league instead. Now that they exist (below), the league on screen is used, whichever platform it is.

## Sleeper recaps (2026-12-01)

Sleeper leagues get the same 12 cards as ESPN leagues.

- **Which league:** the league on screen (ESPN or Sleeper). With neither on screen, a saved ESPN league, else a saved Sleeper one. The recap page asks with `&src=espn` or `&src=sleeper`; without it the server looks among the user's ESPN leagues, then their Sleeper ones.
- **Owner check:** the same as ESPN. The user's own saved data has to list the league and their team in it (Sleeper's roster number).
- **Where the facts come from:** Sleeper's own league records. Trades and pickups are listed exactly (what moved, between which teams, and the waiver bid), so nothing has to be rebuilt the way ESPN trades are. Weekly scores, starters and bench come from each week's matchups. Playoff games and final places come from the league's own playoff brackets.
- **Standings match the league's:** leagues that also play every team against the week's median score get that extra win or loss each week, as the league counts it.
- **Elimination games** are title-path games only. Placement games and games between teams that already lost don't count.
- **A Sleeper league gets a new ID each season.** Asking for an older season follows the league back to that season and finds the same person's team there.
- **Weeks counted:** only finished weeks (in season, every week before the current one). A two-week playoff round counts once both weeks are over.
- **Best effort:** kickoff times for the comeback card come from a public NFL schedule. Without them there is no comeback, and the Clutch card only shows if the close-game or playoff record earns it. Points for a traded player after he was dropped come from that week's stats, scored with the league's own settings. Without them those weeks just don't count.
- **Not covered:** trades of draft picks or bidding money alone (no players) are left out, as on ESPN. Defensive-player (IDP) slots count toward the score but get no position grade.
- **Checked against real public leagues (2025 and 2026):** records, points and final places matched Sleeper's own standings and brackets for a 12-team league with median games. Leagues of 10, 12, 14 and 18 teams, finished and in progress, and a league with no playoffs all built in about a second.
