// Which news stories the AI may summarise. Helper for /api/news and /api/feed, not an endpoint.
//
// A summary is written once and then shown to everybody, so its text must never come from a visitor. The server
// "seals" every story it hands out: a code made from the story's address, headline, text and players with a secret
// only the server knows. The page sends the seal back when it asks for a summary. A story without a matching seal,
// or with one word changed, is never summarised. Facts about the player (team, recent games, status, a confirmed
// move) are looked up here in data/nfl.json, never taken from the request.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const SECRET = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY
  || process.env.ANTHROPIC_API_KEY || process.env.APIKEY1 || '';
const KEY = SECRET ? createHmac('sha256', SECRET).update('tm-story-seal-v1').digest() : null;

export const normName = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’`.]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').replace(/ (jr|sr|ii|iii|iv|v)(?= |$)/g, '').trim();
const mac = (x, names) => createHmac('sha256', KEY).update(JSON.stringify([String(x.url || ''), String(x.title || ''), String(x.desc || ''), !!x.pay, names])).digest('base64url').slice(0, 32);

/* seal(story, names): names = the players this story is known to be about. '' when there is no secret (previews). */
export function seal(x, names) {
  if (!KEY || !x || !x.url || !x.title) return '';
  const who = [...new Set((names || []).map(normName).filter(Boolean))].slice(0, 12);
  return Buffer.from(JSON.stringify(who)).toString('base64url') + '.' + mac(x, who);
}
/* the names inside a seal that really belongs to this story, or null */
export function openSeal(sg, x) {
  if (!KEY || typeof sg !== 'string' || sg.length > 1500) return null;
  const [a, b] = sg.split('.'); let who;
  try { who = JSON.parse(Buffer.from(a || '', 'base64url').toString('utf8')); } catch { return null; }
  if (!b || !Array.isArray(who) || who.some(n => typeof n !== 'string')) return null;
  const want = Buffer.from(mac(x, who)), got = Buffer.from(b);
  return want.length === got.length && timingSafeEqual(want, got) ? who : null;
}

/* ---------- what we know about a player, from last night's data ---------- */
let NFL = null, NFL_AT = 0, LOADING = null;
/* thirty stories can ask at once: they all wait for the same load */
function nfl(host) {
  if (NFL && Date.now() - NFL_AT < 6 * 3600e3) return NFL;
  return LOADING = LOADING || loadNfl(host).finally(() => { LOADING = null; });
}
async function loadNfl(host) {
  let d = null;
  try { d = JSON.parse(await readFile(new URL('../data/nfl.json', import.meta.url), 'utf8')); } catch {}
  if (!d && host) { try { const r = await fetch(`https://${host}/data/nfl.json`); if (r.ok) d = await r.json(); } catch {} }
  if (!d) return NFL;
  const by = new Map(), add = (id, n, pos, t, st, avg, log) => { const k = normName(n); if (!by.has(k)) by.set(k, []); by.get(k).push({ id, n, pos, t, st: st || '', avg, log }); };
  (d.players || []).forEach(p => add(p[0], p[1], p[2], p[3], p[4], p[6], p[7]));
  (d.k || []).forEach(p => add(p[0], p[1], 'K', p[2], p[3]));
  const hurt = {}; for (const L of by.values()) for (const p of L) if (/^(O|IR|PUP|D|SUS)$/.test(p.st) && p.avg) (hurt[p.t] = hurt[p.t] || []).push(p);
  NFL = { d, by, hurt }; NFL_AT = Date.now();
  return NFL;
}
const ST = { Q: 'Questionable', D: 'Doubtful', O: 'Out', IR: 'Injured reserve', PUP: 'PUP list', SUS: 'Suspended' };
const r0 = v => Math.round(v || 0), r1 = v => (v || 0).toFixed(1), many = (n, w) => `${n || 0} ${w}${n === 1 ? '' : 's'}`;
const ord = k => k + ((k % 100 >= 11 && k % 100 <= 13) ? 'th' : (['th', 'st', 'nd', 'rd'][k % 10] || 'th'));
function gameTxt(pos, e) {
  const [, , cmp, pyd, ptd, int, ratt, ryd, rtd, tgt, rec, recyd, rectd, , , snap] = e;
  const pass = `${cmp || 0} comp, ${r0(pyd)} pass yds${ptd ? ', ' + many(ptd, 'pass TD') : ''}${int ? ', ' + many(int, 'INT') : ''}`;
  const rush = `${ratt || 0} ${ratt === 1 ? 'carry' : 'carries'}, ${r0(ryd)} rush yds${rtd ? ', ' + many(rtd, 'rush TD') : ''}`;
  const recv = `${many(tgt, 'target')}, ${rec || 0} catches, ${r0(recyd)} rec yds${rectd ? ', ' + many(rectd, 'rec TD') : ''}`;
  const parts = pos === 'QB' ? [pass, ryd ? rush : ''] : pos === 'RB' ? [rush, tgt ? recv : ''] : [recv, ratt ? rush : ''];
  return parts.filter(Boolean).join(', ') + (snap && snap < 100 ? `, ${r0(snap)}% of snaps` : '');
}
/* { n, pos, t, ctx, move:{from,to,at}|null } for a fantasy-relevant player, or null for anyone else */
export async function factsFor(name, team, host) {
  const N = await nfl(host); if (!N) return null;
  const list = N.by.get(normName(name)) || [], p = list.find(x => x.t === team) || list[0]; if (!p) return null;
  const { d } = N, mv = (d.moves || []).filter(m => m[0] === p.id).pop(), move = mv ? { from: mv[1], to: mv[2], at: mv[3] } : null, out = { n: p.n, pos: p.pos, t: p.t, move, ctx: '' };
  if (!p.avg || !['QB', 'RB', 'WR', 'TE'].includes(p.pos)) return out;
  const F = Object.fromEntries((d.fields || []).map((f, i) => [f, p.avg[i]])), L = (p.log || []).map((e, i) => ({ w: i + 1, e })).filter(x => x.e && x.w <= d.played);
  const bits = L.slice(-3).reverse().map(({ w, e }) => `Week ${w} ${e[1] ? 'vs' : 'at'} ${e[0]}: ${e.length === 2 ? 'did not play' : gameTxt(p.pos, e)}`);
  bits.push('Season average per game: ' + (p.pos === 'QB' ? `${r0(F.pyd)} pass yds, ${r1(F.ptd)} pass TDs, ${r0(F.ryd)} rush yds`
    : p.pos === 'RB' ? `${r1(F.ratt)} carries, ${r0(F.ryd)} rush yds, ${r1(F.tgt)} targets` : `${r1(F.tgt)} targets, ${r1(F.rec)} catches, ${r0(F.recyd)} rec yds`));
  const dc = (d.depth || {})[p.id]; if (dc && dc[0]) bits.push(`${p.pos}${dc[0]} on the ${p.t} depth chart`);
  if (ST[p.st]) bits.push(`his status as of last night: ${ST[p.st]}`);
  const pr = ((d.practice || {})[p.id] || []).slice(-1)[0], PR = { FP: 'full', LP: 'limited', DNP: 'did not practice' };
  if (pr && PR[pr[1]]) bits.push(`latest practice (Week ${pr[0]}): ${PR[pr[1]]}${pr[2] ? ` (${pr[2]})` : ''}`);
  const sn = L.filter(x => x.e.length > 2 && x.e[15]).map(x => x.e[15]);
  if (sn.length >= 5) { const av = a => a.reduce((x, y) => x + y, 0) / a.length, now = av(sn.slice(-3)), was = av(sn.slice(0, -3)); if (Math.abs(now - was) >= 8) bits.push(`snap share ${now > was ? 'up' : 'down'} lately: ${r0(now)}% over his last 3 games vs ${r0(was)}% before`); }
  const hurt = (N.hurt[p.t] || []).filter(q => q.id !== p.id && (q.avg[4] || 0) + (q.avg[7] || 0) + (q.avg[0] || 0) >= 4).slice(0, 3);
  if (hurt.length) bits.push(`teammates hurt or out: ${hurt.map(q => `${q.n} (${q.pos}, ${ST[q.st]})`).join(', ')}`);
  if (move) bits.push(`changed teams: ${mv[1]} to ${mv[2]}, first seen ${mv[3]} (call it a trade only if the story says so)`);
  const nx = d.week <= 18 && ((d.sched || {})[p.t] || [])[d.week - 1], dr = nx && ((d.def || {})[nx[0]] || {})[p.pos];
  if (nx) bits.push(`next game: Week ${d.week} ${nx[1] ? 'vs' : 'at'} ${nx[0]}${dr ? `, whose defense ranks ${ord(dr)} of 32 at stopping ${p.pos}s (1st is toughest)` : ''}`);
  out.ctx = bits.join('; ').slice(0, 1000);
  return out;
}
