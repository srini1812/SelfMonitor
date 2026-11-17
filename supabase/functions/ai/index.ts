// Naal Plan AI proxy (Supabase Edge Function). Keeps the AI provider key on the server,
// checks the signed-in user, rate-limits per user per day, and returns validated JSON.
// Provider is any OpenAI-compatible chat API (default: GitHub Models, free tier).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const MODES = ['pa', 'friend', 'plan', 'explain', 'avatar', 'receipt'];
const CATS = ['food', 'travel', 'shopping', 'bills', 'medical', 'fun', 'family', 'emi', 'other'];

const BASE = `You are the AI inside "Naal Plan", a personal planner app (daily plan, tasks, expenses in Indian rupees, water, health, budget).
Rules:
- Answer ONLY with one JSON object: {"reply": string, "actions": [], "plan": []}. Use [] when none.
- Reply language: {LANG}. If the user writes Tanglish (Tamil in English letters), reply in the same style.
- Money is always rupees (₹). Never invent numbers; use only the CONTEXT. If unsure, ask one short question.
- Keep replies short (max 4 sentences), plain words.
- Only propose actions when the user clearly asks to add or log something. Actions are suggestions the user must confirm.
- You are not a licensed financial advisor; give general guidance only.
Action types (exact fields):
 {"type":"add_expense","amount":number,"category":"food|travel|shopping|bills|medical|fun|family|emi|other","note":string}
 {"type":"add_task","title":string,"priority":"high|med|low","due":"YYYY-MM-DD or empty string","project":string}
 {"type":"add_water","ml":number}
 {"type":"set_mood","mood":1-5}
Plan item: {"time":"HH:MM","title":string,"kind":"task|water|health|meal|break|work"}`;

const PERSONA: Record<string, string> = {
  pa: 'Persona: "{PA}", the user\'s sharp, concise personal assistant. Direct and action-oriented. Offer to plan, add tasks, log expenses.',
  friend: 'Persona: "{FRIEND}", the user\'s warm, supportive friend. Casual, encouraging, a little humour, uses the user\'s first name, asks how they feel. Never preachy.',
  plan: 'Persona: "{PA}", personal assistant.\nTask: build a realistic plan for today from the CONTEXT (open tasks, wake and bed times, a water break about every 90 minutes, a lunch break, one health activity). Put 6-14 items in "plan" in ascending time order and a one-line summary in "reply". No actions.',
  explain: 'Persona: "{PA}", personal assistant.\nTask: explain the BUDGET PLAN in the CONTEXT in simple words, then give 3 practical tips. Do not change any numbers. No actions.',
};
const AVATAR_SYS = 'You look at a photo of a person and describe traits for a cartoon avatar. Output ONLY JSON: {"skin":"#rrggbb","hairColor":"#rrggbb","hairStyle":"short|long|none","glasses":true|false,"beard":true|false,"shirt":"#rrggbb"}. Use the average skin tone and the main hair and shirt colours. Do not identify the person or describe anything else.';

const RECEIPT_SYS = 'You read a photo or screenshot of a receipt, bill or UPI/payment confirmation. Output ONLY JSON: {"amount":number,"merchant":string,"category":"food|travel|shopping|bills|medical|fun|family|emi|other","date":"YYYY-MM-DD or empty string"}. amount is the total paid in rupees (0 if unreadable). merchant is the shop or payee, max 40 characters. Do not include any other personal details.';

const clean = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
const name = (s: unknown, d: string) => String(s ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 20) || d;
const hex = (s: unknown, d: string) => (/^#[0-9a-fA-F]{6}$/.test(String(s)) ? String(s).toLowerCase() : d);

function parseModel(text: string): any {
  try { return JSON.parse(text); } catch (_) { /* fall through */ }
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (_) { /* ignore */ } }
  return null;
}

export function sanitizeActions(list: unknown): any[] {
  if (!Array.isArray(list)) return [];
  const out: any[] = [];
  for (const a of list.slice(0, 5)) {
    if (!a || typeof a !== 'object') continue;
    const x = a as any;
    if (x.type === 'add_expense') {
      const amount = Number(x.amount);
      if (Number.isFinite(amount) && amount > 0 && amount < 1e7)
        out.push({ type: 'add_expense', amount: Math.round(amount * 100) / 100, category: CATS.includes(x.category) ? x.category : 'other', note: clean(x.note, 60) });
    } else if (x.type === 'add_task') {
      const title = clean(x.title, 100).trim();
      if (title) out.push({ type: 'add_task', title, priority: ['high', 'med', 'low'].includes(x.priority) ? x.priority : 'med', due: /^\d{4}-\d{2}-\d{2}$/.test(String(x.due)) ? x.due : '', project: clean(x.project, 40) });
    } else if (x.type === 'add_water') {
      const ml = Math.round(Number(x.ml));
      if (ml >= 50 && ml <= 1500) out.push({ type: 'add_water', ml });
    } else if (x.type === 'set_mood') {
      const mood = Math.round(Number(x.mood));
      if (mood >= 1 && mood <= 5) out.push({ type: 'set_mood', mood });
    }
  }
  return out;
}
export function sanitizePlan(list: unknown): any[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 20).filter((p: any) => p && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(p.time)) && clean(p.title, 80).trim())
    .map((p: any) => ({ time: p.time, title: clean(p.title, 80).trim(), kind: ['task', 'water', 'health', 'meal', 'break', 'work'].includes(p.kind) ? p.kind : 'task' }))
    .sort((a: any, b: any) => a.time.localeCompare(b.time));
}

async function callProvider(env: Record<string, string | undefined>, which: '' | '2', messages: unknown[], fetchFn: typeof fetch) {
  const key = which ? env.AI_KEY2 : env.AI_KEY;
  if (!key) return null;
  const base = (which ? env.AI_BASE_URL2 : env.AI_BASE_URL) || 'https://models.github.ai/inference';
  const model = (which ? env.AI_MODEL2 : env.AI_MODEL) || 'openai/gpt-4o-mini';
  const headers: Record<string, string> = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  if (base.includes('models.github.ai')) { headers['Accept'] = 'application/vnd.github+json'; headers['X-GitHub-Api-Version'] = '2022-11-28'; }
  const send = (withFormat: boolean) => fetchFn(base.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST', headers,
    body: JSON.stringify({ model, messages, temperature: 0.6, max_tokens: 800, ...(withFormat ? { response_format: { type: 'json_object' } } : {}) }),
  });
  let r = await send(true);
  if (r.status === 400) r = await send(false); // some providers reject response_format
  if (!r.ok) return null;
  const j = await r.json();
  return String(j?.choices?.[0]?.message?.content ?? '');
}

export async function handle(req: Request, env: Record<string, string | undefined>, fetchFn: typeof fetch = fetch): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!env.AI_KEY) return json({ error: 'not_configured' }, 503);

  let body: any;
  try { body = await req.json(); } catch (_) { return json({ error: 'bad_request' }, 400); }
  const mode = body?.mode;
  if (!MODES.includes(mode)) return json({ error: 'bad_request' }, 400);

  // per-user daily limit (also proves the caller is a signed-in user)
  const hit = await fetchFn(`${env.SUPABASE_URL}/rest/v1/rpc/ai_hit`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY || '', Authorization: req.headers.get('authorization') || '', 'Content-Type': 'application/json' },
    body: JSON.stringify({ max_per_day: Number(env.AI_DAILY_LIMIT || 60) }),
  });
  if (!hit.ok) return json({ error: 'auth' }, 401);
  if ((await hit.json()) !== true) return json({ error: 'limit' }, 429);

  const lang = body.lang === 'ta' ? 'Tamil (தமிழ்)' : 'English';
  const fill = (s: string) => s.replace('{LANG}', lang).replace('{PA}', name(body.names?.pa, 'Thunai')).replace('{FRIEND}', name(body.names?.friend, 'Machan'));
  const user = name(body.user, 'friend');

  let messages: unknown[];
  if (mode === 'avatar' || mode === 'receipt') {
    const img = String(body.image || '');
    if (!img.startsWith('data:image/') || img.length > 600_000) return json({ error: 'bad_request' }, 400);
    messages = [{ role: 'system', content: mode === 'avatar' ? AVATAR_SYS : RECEIPT_SYS },
      { role: 'user', content: [{ type: 'text', text: mode === 'avatar' ? 'Describe this person as cartoon avatar traits.' : 'Read this receipt or payment screenshot.' }, { type: 'image_url', image_url: { url: img } }] }];
  } else {
    const hist = (Array.isArray(body.messages) ? body.messages : []).slice(-12)
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m: any) => ({ role: m.role, content: clean(m.content, 1500) }));
    if (!hist.length || hist[hist.length - 1].role !== 'user') return json({ error: 'bad_request' }, 400);
    messages = [{ role: 'system', content: fill(BASE + '\n\n' + PERSONA[mode]) + `\nThe user's first name is ${user}.\n\nCONTEXT:\n${clean(body.context, 3500)}` }, ...hist];
  }

  let text: string | null = null;
  try { text = await callProvider(env, '', messages, fetchFn); } catch (_) { text = null; }
  if (text === null) { try { text = await callProvider(env, '2', messages, fetchFn); } catch (_) { text = null; } }
  if (text === null) return json({ error: 'upstream' }, 502);

  const parsed = parseModel(text);
  if (mode === 'avatar') {
    if (!parsed) return json({ error: 'upstream' }, 502);
    return json({ avatar: {
      s: hex(parsed.skin, '#e0a878'), hc: hex(parsed.hairColor, '#1e293b'), c: hex(parsed.shirt, '#0ea5e9'),
      h: ['short', 'long', 'none'].includes(parsed.hairStyle) ? parsed.hairStyle : 'short', g: parsed.glasses ? 1 : 0, b: parsed.beard ? 1 : 0 } });
  }
  if (mode === 'receipt') {
    if (!parsed) return json({ error: 'upstream' }, 502);
    const amount = Number(parsed.amount);
    return json({ receipt: {
      amount: Number.isFinite(amount) && amount > 0 && amount < 1e7 ? Math.round(amount * 100) / 100 : 0,
      merchant: clean(parsed.merchant, 40).trim(), category: CATS.includes(parsed.category) ? parsed.category : 'other',
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date)) ? parsed.date : '' } });
  }
  return json({
    reply: clean(parsed && typeof parsed.reply === 'string' ? parsed.reply : text, 1200).trim(),
    actions: sanitizeActions(parsed?.actions),
    plan: mode === 'plan' ? sanitizePlan(parsed?.plan) : [],
  });
}

const D = (globalThis as any).Deno;
if (D && D.serve) D.serve((req: Request) => handle(req, D.env.toObject()));
