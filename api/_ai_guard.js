// Who may spend AI money, and how much. Used by /api/ai and by one player's news (/api/news?name=).
//
//   1. Only signed-in accounts, during the beta too. The sign-in is checked with Supabase (api/_plan.js).
//   2. An hourly limit per account, kept in this server's memory.
//   3. A daily limit per account and one for the whole site, kept in the shared store (shared_kv, api/_shared.js), so
//      they add up across servers. Without the store (previews) each server keeps its own count.
//
// The last safety net is outside the code: the monthly spend limit on the AI account.
// Files in /api that start with "_" are helpers, not endpoints.
import { viewerOf } from './_plan.js';
import { hash, kvGet, kvPut } from './_shared.js';

/* ask: the AI Helper, trade requests and screenshots. news: a player's headlines written up, far cheaper per call */
const LIMITS = { ask: { hour: 20, day: 40, site: 300 }, news: { hour: 120, day: 150, site: 1500 } };

const hours = new Map(), days = new Map();
function hourly(key, max) {
  const now = Date.now(), list = (hours.get(key) || []).filter(t => now - t < 3600e3);
  if (list.length >= max) { hours.set(key, list); return true; }
  if (hours.size > 5000) hours.clear();
  list.push(now); hours.set(key, list); return false;
}
const over = (v, who, L) => v.total >= L.site ? 'site' : (v.by[who] || 0) >= L.day ? 'you' : '';
const plus = (v, who) => ({ day: v.day, total: v.total + 1, by: { ...v.by, [who]: (v.by[who] || 0) + 1 } });
const today = (v, day) => v && v.day === day ? v : { day, total: 0, by: {} };

/* counts one use. -> '' (go ahead), 'you' (this account is done for today), 'site' (everyone is) or 'hour' (couldn't be
   counted because too many asked at the same moment: refused, so nothing is ever spent uncounted) */
async function daily(kind, who) {
  const L = LIMITS[kind], day = new Date().toISOString().slice(0, 10), key = 'ai_use:' + kind;
  const mine = today(days.get(kind), day), stop = over(mine, who, L); if (stop) return stop;
  let counted = false;
  for (let i = 0; i < 6 && !counted; i++) {
    if (i) await new Promise(r => setTimeout(r, 20 + Math.random() * 60 * i));
    const r = await kvGet(key); if (!r) { counted = true; break; }  // no store: this server's own count has to do
    const v = today(r.value, day), s = over(v, who, L); if (s) return s;
    counted = await kvPut(key, plus(v, who), r.updated_at);         // false: someone else counted at the same moment, so read it again
  }
  if (!counted) return 'hour';
  days.set(kind, plus(today(days.get(kind), day), who));
  return '';
}

/* the signed-in account asking, or null after the refusal has been sent */
export async function aiViewer(req, res) {
  const v = await viewerOf(req); if (v.signedIn) return v;
  res.setHeader('Cache-Control', 'no-store');
  if (v.error) res.status(503).json({ code: 'try_again', error: 'Couldn\'t check your sign-in. Try again in a moment.' });
  else res.status(401).json({ code: 'signed_out', error: 'Sign in to use this.' });
  return null;
}
/* may this account make one more AI call right now? -> '' yes, or 'hour', 'you', 'site'. Call it just before the AI call. */
export async function aiSpend(kind, id) {
  const who = hash(id).slice(0, 12);
  return hourly(kind + who, LIMITS[kind].hour) ? 'hour' : daily(kind, who);
}
export const AI_LIMIT_TXT = { hour: 'Too many AI requests. Try again in a little while.', you: 'You\'ve used all your AI requests for today. Try again tomorrow.', site: 'The AI is resting for today. Try again tomorrow.' };
