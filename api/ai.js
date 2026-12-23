// Server function that reads a typed trade request and a roster screenshot. The AI itself is behind api/_ai.js.
import { withSentry } from './_sentry.js';
import { proOnly } from './_plan.js';
import { aiOn, askAI } from './_ai.js';
import { aiViewer, aiSpend, AI_LIMIT_TXT } from './_ai_guard.js';

const MAX_PROMPT = 12000;          // characters. The longest real one (a trade request with a big roster) is about 5,000
const MAX_IMAGE = 3e6;             // characters of base64, about 2 MB. The page shrinks a screenshot well below that before sending it

function parseJSON(text) {
  try { return JSON.parse(text); } catch {}
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) { try { return JSON.parse(m[1]); } catch {} }
  const a = text.search(/[\[{]/), b = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch {} }
  return undefined;
}

async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ ok: aiOn(req) });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!aiOn(req)) return res.status(503).json({ code: 'not_configured', error: 'AI is not set up yet.' });

  const who = await aiViewer(req, res); if (!who) return;          // signed-in accounts only, during the beta too

  const { prompt } = req.body || {}, images = Array.isArray(req.body && req.body.images) ? req.body.images : [];
  if (typeof prompt !== 'string' || !prompt.trim()) return res.status(400).json({ error: 'Missing prompt' });
  if (prompt.length > MAX_PROMPT) return res.status(413).json({ error: 'Prompt too long' });

  const content = [];
  for (const img of images.slice(0, 1)) {                          // the site only ever sends one screenshot
    if (img && typeof img.data === 'string' && img.data.length > MAX_IMAGE) return res.status(413).json({ error: 'Picture too large' });
    if (img && typeof img.data === 'string' && /^image\/(png|jpeg|gif|webp)$/.test(img.media_type)) {
      content.push({ type: 'image', source: { type: 'base64', media_type: img.media_type, data: img.data } });
    }
  }
  content.push({ type: 'text', text: prompt });

  const stop = await aiSpend('ask', who.id);
  if (stop) return res.status(429).json({ code: stop === 'you' || stop === 'site' ? 'daily_limit' : 'rate_limited', error: AI_LIMIT_TXT[stop] });

  const r = await askAI(req, content, { system: 'You are the analysis engine for TradeMetric, a fantasy football site. Reply with valid JSON only, no prose around it.', ms: 45000 });
  if (!r.text) return res.status(r.status === 429 || r.status === 402 ? 429 : 502).json({ code: r.status === 402 ? 'used_up' : r.status === 429 ? 'rate_limited' : 'upstream', error: 'AI service error' });
  const data = parseJSON(r.text);
  if (data === undefined) return res.status(502).json({ code: 'invalid_json', error: 'AI reply was not JSON', text: r.text });
  return res.status(200).json({ data });
}

export const config = { maxDuration: 60 };

/* GET only says whether the AI is set up. Asking it anything takes a signed-in account, always (api/_ai_guard.js), and Pro once the beta switch is off (api/_plan.js) */
export default withSentry(proOnly(handler, req => req.method !== 'GET'), 'ai');
