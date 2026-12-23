// Current FantasyCalc redraft trade values (1-QB and superflex). Their terms allow each set of values to be refreshed
// once every 3 hours at most. So one copy is kept in the shared store, every visitor gets that one (Vercel's edge keeps
// its own copy in front of it), and before asking for new values a server has to claim the refresh in the store, so
// two at once can't both ask. The daily data job saves a copy of what this returns (data/market.json): the fallback
// when this can't answer, and what previews use, since they have no shared store.
import { withSentry } from './_sentry.js';
import { kvGet, kvPut } from './_shared.js';

const MIN = 60e3, EVERY = 180 * MIN;

async function fc(qbs) {
  const r = await fetch(`https://api.fantasycalc.com/values/current?isDynasty=false&numQbs=${qbs}&numTeams=12&ppr=1`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (TradeMetric market values)' },
  });
  if (!r.ok) throw new Error('fantasycalc ' + r.status);
  const rows = await r.json(), out = [];
  for (const x of Array.isArray(rows) ? rows : []) {
    const p = x.player || {}, v = x.redraftValue || x.value;
    if (p.name && p.position && v) out.push([p.name, p.position, Math.round(+v), p.maybeTeam || '']);
  }
  return out;
}

/* One set of values, kept under its own key: { at, tried, rows }. `at` is when the rows came, `tried` when they were
   last asked for. A failed try waits the full 3 hours too; the rows from before it stay in use. */
async function kept(key, qbs) {
  const now = Date.now(), had = await kvGet(key);
  if (!had) throw new Error('no shared store');   // without it the limit can't be kept: the page uses the daily copy
  const v = had.value || {};
  if (now - v.tried < EVERY) return v;
  const claim = { ...v, tried: now };
  if (!(await kvPut(key, claim, had.updated_at))) return v;   // another server claimed it: what's kept will do
  const rows = await fc(qbs).catch(() => []);
  if (rows.length < 50) return claim;
  const fresh = { at: now, tried: now, rows };
  await kvPut(key, fresh);
  return fresh;
}

async function handler(req, res) {
  try {
    const sets = await Promise.all([kept('market:fc1', 1), kept('market:fc2', 2)]), got = sets.filter(x => x.rows);
    if (!got.length) throw new Error('empty');
    // kept at the edge until the next refresh is due. Only a minute while one is under way or has failed (asked for
    // since these rows came), so old values aren't held on to
    const left = Math.min(...sets.map(x => x.rows && x.tried === x.at ? x.at + EVERY - Date.now() : 0));
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${Math.round(Math.max(MIN, left) / 1000)}`);
    return res.status(200).json({ updated: new Date(Math.min(...got.map(x => x.at))).toISOString(), fc1: sets[0].rows || [], fc2: sets[1].rows || [] });
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({ error: 'Market values unavailable' });
  }
}

export default withSentry(handler, 'market');
