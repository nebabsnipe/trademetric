// The one way the site asks an AI: Vercel's AI Gateway, paid from the free monthly credit of the Vercel account.
//
// There is no key to make or paste. Vercel hands every running function a short-lived pass (the x-vercel-oidc-token
// header) that only works for this project, and the gateway accepts it. When the free credit is used up the gateway
// says no until next month; nothing can be billed unless someone buys credit in Vercel.
// The free credit covers some models only. If you change MODEL, pick one marked "free tier" in Vercel's model list.
// Files in /api that start with "_" are helpers, not endpoints.
const MODEL = process.env.AI_MODEL || 'google/gemini-2.5-flash';
const passOf = req => String((req && req.headers && req.headers['x-vercel-oidc-token']) || process.env.AI_GATEWAY_API_KEY || '');

/* can this request ask the AI at all? (false on a computer, true on Vercel) */
export const aiOn = req => !!passOf(req);

/* content: text, or a list of text and picture blocks. -> { text } or { error, status } and never throws.
   Asks once more when the gateway is briefly busy, which the free credit's lower limits make more likely. */
export async function askAI(req, content, { system, max = 2500, ms = 25000 } = {}) {
  const pass = passOf(req); if (!pass) return { error: 'AI is not available here', status: 0 };
  const end = Date.now() + ms;
  for (let i = 0; ; i++) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), Math.max(1000, end - Date.now()));
    try {
      const r = await fetch('https://ai-gateway.vercel.sh/v1/messages', {
        method: 'POST', signal: ctl.signal,
        headers: { authorization: 'Bearer ' + pass, 'content-type': 'application/json', 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: MODEL, max_tokens: max, temperature: 0, thinking: { type: 'disabled' }, ...(system ? { system } : {}), messages: [{ role: 'user', content }] }),
      });
      if ((r.status === 429 || r.status === 503) && !i && end - Date.now() > 8000) { await new Promise(ok => setTimeout(ok, 3000)); continue; }
      if (!r.ok) return { error: `HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`, status: r.status };
      const j = await r.json(), text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
      return text ? { text } : { error: 'empty answer, stop=' + j.stop_reason, status: r.status };
    } catch (e) { return { error: String(e && e.message || e).slice(0, 150), status: 0 }; } finally { clearTimeout(t); }
  }
}

/* Is this line backed by what the AI was given? Every number in it has to appear in the source, and a prediction ("should
   play", "likely out", "opens a window") only counts when the source makes it. Lines that fail are dropped, not shown. */
const GUESS = ['should', 'likely', 'unlikely', 'probably', 'could', 'may', 'might', 'expect', 'expected', 'expects', 'poised', 'set to', 'window', 'potentially', 'potential', 'hopes', 'opportunity', 'eligible', 'at least',
  'not played', 'hasnt played', 'yet to play', 'since week', 'all season', 'first time', 'history of', 'every game'];
export function backed(line, source) {
  const flat = s => ' ' + String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9.%]+/g, ' ').replace(/\.(?=\s|$)/g, ' ').replace(/\s+/g, ' ') + ' ';
  const L = flat(line), S = flat(source), nums = s => (s.match(/\d+(?:\.\d+)?/g) || []).map(Number), have = new Set(nums(S));
  return nums(L).every(n => have.has(n)) && GUESS.every(g => !L.includes(' ' + g + ' ') || S.includes(' ' + g + ' '));
}
