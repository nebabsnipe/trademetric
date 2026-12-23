// Server function for the AI Helper, scouting reports and screenshot reading.
// Runs on Vercel. Your Anthropic API key lives in the ANTHROPIC_API_KEY
// (or APIKEY1) environment variable, never in the browser.
import { withSentry } from './_sentry.js';
import { proOnly } from './_plan.js';
import { aiViewer, aiSpend, AI_LIMIT_TXT } from './_ai_guard.js';

const API_KEY = process.env.ANTHROPIC_API_KEY || process.env.APIKEY1;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const MAX_PROMPT = 40000;          // characters. The longest real one (a big league with a full page of news) is about 34,000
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
    return res.status(200).json({ ok: !!API_KEY });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!API_KEY) return res.status(503).json({ code: 'not_configured', error: 'AI is not set up yet.' });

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

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2500,
        system: 'You are the analysis engine for TradeMetric, a fantasy football site. Reply with valid JSON only, no prose around it.',
        messages: [{ role: 'user', content }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ code: 'upstream', error: j?.error?.message || 'AI service error' });
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    const data = parseJSON(text);
    if (data === undefined) return res.status(502).json({ code: 'invalid_json', error: 'AI reply was not JSON', text });
    return res.status(200).json({ data });
  } catch (e) {
    return res.status(500).json({ code: 'error', error: 'AI request failed' });
  }
}

export const config = { maxDuration: 60 };

/* GET only says whether the AI is set up. Asking it anything takes a signed-in account, always (api/_ai_guard.js), and Pro once the beta switch is off (api/_plan.js) */
export default withSentry(proOnly(handler, req => req.method !== 'GET'), 'ai');
