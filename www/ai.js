'use strict';
/* AI companion: PA + Friend chat, day planner, action cards, voice input. Talks only to our Supabase edge function. */
const CHAT = { pa: [], friend: [] };
let aiDraft = '', aiBusy = false, aiListening = false;

async function callAI(body) {
  if (!CLOUD_ON || !SYNC.connected) return { ok: false, error: 'signin' };
  try {
    await ensureSession();
    const r = await fetch(SUPABASE_URL + '/functions/v1/ai', {
      method: 'POST', headers: sbHeaders({ Authorization: 'Bearer ' + SES.access }),
      body: JSON.stringify(Object.assign({ lang: LANG, user: S.profile.name, names: { pa: S.profile.paName, friend: S.profile.friendName } }, body)),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return Object.assign({ ok: true }, j);
    return { ok: false, error: r.status === 429 ? 'limit' : r.status === 503 ? 'not_configured' : r.status === 401 ? 'reauth' : 'fail' };
  } catch (e) { return { ok: false, error: e.message === 'auth' ? 'reauth' : e instanceof TypeError ? 'offline' : 'fail' }; }
}
const aiErrText = (e) => t({ limit: 'aiLimit', not_configured: 'aiNotReady', offline: 'aiOffline', reauth: 'aiReauth', signin: 'aiReauth' }[e] || 'aiFail');

/* ---------- context sent to the AI (kept short, only what is needed) ---------- */
function aiContext(mode) {
  const p = S.profile, now = new Date(), k = dayKey(), d = S.days[k] || {};
  const L = [];
  L.push(`Now: ${now.toLocaleString('en-IN', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} (${k})`);
  L.push(`Wake ${p.wake}, bed ${p.bed}. Water today ${waterToday()}/${p.waterGoal} ml.`);
  const me = monthExpenses(), spentToday = sum(S.expenses.filter((e) => keyOfTs(e.ts) === k), (e) => e.amt);
  L.push(`Spent today ${inr(spentToday)}; this month ${inr(sum(me, (e) => e.amt))}${p.budget ? ' of budget ' + inr(p.budget) : ''}.`);
  const open = S.tasks.filter((x) => !x.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 10);
  L.push('Open tasks: ' + (open.length ? open.map((x) => `${x.title} [${x.pri}${x.due ? ', due ' + x.due : ''}${x.project ? ', ' + x.project : ''}]`).join('; ') : 'none'));
  const hs = S.habits.map((hb) => `${hb.name} (${habitStreak(hb.id)}-day streak${(d.habits || {})[hb.id] ? ', done today' : ''})`);
  if (hs.length) L.push('Habits: ' + hs.join('; '));
  if (d.mood) L.push(`Mood today ${d.mood}/5.`);
  if (d.sleep) L.push(`Slept ${d.sleep} h.`);
  const due = S.bills.filter((b) => billActive(b) && !billPaid(b)).map((b) => ({ b, n: daysUntil(dueOn(b)) })).filter((x) => x.n <= 10).slice(0, 5);
  if (due.length) L.push('Bills/EMIs due soon: ' + due.map(({ b, n }) => `${b.name} ${inr(b.amt)} (${dueWhen(n)})`).join('; '));
  const bp = planNumbers();
  if (bp && (mode === 'explain' || mode === 'pa' || mode === 'friend')) {
    L.push(`BUDGET PLAN: income ${inr(bp.income)}; EMIs ${inr(bp.emi)} (${Math.round(bp.ratio * 100)}% of income, ${bp.status}); essentials ${inr(bp.ess)}; family ${inr(bp.fam)}; savings ${inr(bp.sav)}; wants ${inr(bp.want)}; buffer ${inr(bp.buf)}; emergency fund ${inr(bp.emHave)} of ${inr(bp.emTarget)}${bp.deficit ? '; DEFICIT ' + inr(bp.deficit) : ''}.`);
  }
  if (d.plan && d.plan.length) L.push("Today's saved plan: " + d.plan.map((x) => `${x.time} ${x.title}`).join('; '));
  return L.join('\n').slice(0, 3400);
}

/* ---------- chat ---------- */
let chatSaveTimer;
const saveChat = () => { clearTimeout(chatSaveTimer); chatSaveTimer = setTimeout(() => DB.set('chat', CHAT).catch(() => {}), 300); };
async function chatBoot() { try { const c = await DB.get('chat'); if (c) { CHAT.pa = c.pa || []; CHAT.friend = c.friend || []; } } catch (_) { /* ignore */ } }

async function sendChat(text, mode, apiMode) {
  text = (text || '').trim(); if (!text || aiBusy) return;
  const list = CHAT[mode];
  list.push({ role: 'user', content: text }); aiDraft = ''; aiBusy = true; ui.scrollBottom = true; render();
  const hist = list.slice(-12).map((m) => ({ role: m.role, content: m.content }));
  const r = await callAI({ mode: apiMode || mode, messages: hist, context: aiContext(apiMode || mode) });
  aiBusy = false;
  if (r.ok) list.push({ role: 'assistant', content: r.reply || '…', actions: (r.actions || []).map((a) => Object.assign({ st: 'pending' }, a)), plan: r.plan && r.plan.length ? r.plan : null });
  else list.push({ role: 'assistant', content: aiErrText(r.error), err: true });
  if (list.length > 40) list.splice(0, list.length - 40);
  saveChat(); ui.scrollBottom = true; render();
}

function actionText(a) {
  if (a.type === 'add_expense') return t('a_expense', { amt: inr(a.amount), cat: t('c_' + a.category) + (a.note ? ' · ' + a.note : '') });
  if (a.type === 'add_task') return t('a_task', { title: a.title });
  if (a.type === 'add_water') return t('a_water', { ml: a.ml });
  if (a.type === 'set_mood') return t('a_mood', { m: a.mood });
  return a.type;
}
function applyAction(a) {
  mutate(() => {
    if (a.type === 'add_expense') S.expenses.push({ id: uid(), amt: a.amount, cat: a.category, note: a.note || '', ts: Date.now() });
    else if (a.type === 'add_task') S.tasks.push({ id: uid(), title: a.title, pri: a.priority, due: a.due || '', project: a.project || '', done: false, ts: Date.now() });
    else if (a.type === 'add_water') S.water.push({ id: uid(), ml: a.ml, ts: Date.now() });
    else if (a.type === 'set_mood') today().mood = a.mood;
    a.st = 'done';
  }); saveChat();
}

function planList(items) {
  return h('div', { class: 'plan' }, items.map((x) => h('div', { class: 'pl pl-' + x.kind }, h('span', { class: 'pt' }, x.time), h('span', null, x.title))));
}

function msgView(m) {
  const box = h('div', { class: 'msg ' + (m.role === 'user' ? 'me' : 'ai') + (m.err ? ' errm' : '') }, m.content);
  (m.actions || []).forEach((a) => {
    box.append(h('div', { class: 'act' }, h('div', null, actionText(a)),
      a.st === 'pending' ? h('div', { class: 'row', style: 'margin-top:5px' }, h('button', { class: 'mini-btn', onclick: () => applyAction(a) }, t('actConfirm')), h('button', { class: 'mini-btn secondary', onclick: () => { a.st = 'no'; saveChat(); render(); } }, t('actDismiss')))
        : h('div', { class: 'muted' }, a.st === 'done' ? t('actDone') : t('actNo'))));
  });
  if (m.plan) {
    box.append(h('div', { class: 'act' }, h('b', null, t('planTitle')), planList(m.plan),
      m.planSaved ? h('div', { class: 'muted' }, t('planSaved')) : h('button', { class: 'mini-btn', style: 'margin-top:6px', onclick: () => { mutate(() => { today().plan = m.plan; m.planSaved = true; }); saveChat(); } }, t('planSave'))));
  }
  return box;
}

function micButton(input) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  return h('button', { type: 'button', class: 'ghost-b' + (aiListening ? ' on' : ''), 'aria-label': t('mic'), onclick: () => {
    if (!SR) { toast(t('micOff')); return; }
    const rec = new SR(); rec.lang = LANG === 'ta' ? 'ta-IN' : 'en-IN'; rec.interimResults = false;
    aiListening = true; render();
    rec.onresult = (e) => { aiDraft = ((aiDraft ? aiDraft + ' ' : '') + e.results[0][0].transcript).trim(); };
    rec.onend = () => { aiListening = false; render(); };
    rec.onerror = () => { aiListening = false; render(); };
    try { rec.start(); } catch (_) { aiListening = false; render(); }
  } }, aiListening ? '🔴' : '🎤');
}

function viewAI() {
  const p = S.profile;
  if (!CLOUD_ON || !SYNC.connected) {
    return h('div', { class: 'card center stack' }, h('div', { class: 'row', style: 'justify-content:center' }, avatar(70), h('div', { style: 'font-size:44px' }, '✨')),
      h('p', null, t('aiSignIn', { pa: p.paName, friend: p.friendName })), h('button', { onclick: () => { ui.settings = true; ui.sub = null; render(); } }, t('aiOpenSettings')));
  }
  const mode = ui.aiMode || 'pa', list = CHAT[mode], name = mode === 'pa' ? p.paName : p.friendName;
  if (!list.length) list.push({ role: 'assistant', content: mode === 'pa' ? t('greetPA', { n: p.name, pa: p.paName }) : t('greetFr', { n: p.name, fr: p.friendName }) });
  const inp = h('input', { placeholder: t('aiPlaceholder'), value: aiDraft, enterkeyhint: 'send', oninput: (e) => { aiDraft = e.target.value; } });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(aiDraft, mode); });
  const chip = (label, fn) => h('button', { class: 'chip', onclick: fn }, label);
  return h('div', { class: 'aiwrap ' + mode },
    h('div', { class: 'seg' }, ['pa', 'friend'].map((m) => h('button', { class: ui.aiMode === m || (!ui.aiMode && m === 'pa') ? 'on' : '', onclick: () => { ui.aiMode = m; ui.scrollBottom = true; render(); } }, (m === 'pa' ? '💼 ' : '🤝 ') + (m === 'pa' ? p.paName : p.friendName)))),
    h('div', { class: 'chat' }, list.map(msgView), aiBusy ? h('div', { class: 'msg ai muted' }, t('aiThinking')) : null),
    h('div', { class: 'chips' }, chip('📅 ' + t('chipPlan'), () => sendChat(t('chipPlan'), mode, 'plan')), chip('💸 ' + t('chipSpent'), () => sendChat(t('chipSpent'), mode)),
      chip('🧮 ' + t('chipBudget'), () => sendChat(t('chipBudget'), mode)), chip('💬 ' + t('chipCheckin'), () => sendChat(t('chipCheckin'), 'friend')), chip('📊 ' + t('chipReview'), () => { ui.page = 'review'; render(); })),
    h('div', { class: 'inputbar' }, micButton(inp), inp, h('button', { disabled: aiBusy, onclick: () => sendChat(aiDraft, mode) }, '➤')),
    h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'ghost-b small-t', onclick: () => { CHAT[mode] = []; saveChat(); render(); } }, t('clearChat'))));
}

/* ---------- avatar detection with AI (photo goes to the AI service only after the user confirms) ---------- */
async function aiDetectAvatar(canvas) {
  if (!CLOUD_ON || !SYNC.connected) { toast(t('avNeedSignIn')); return; }
  if (!confirm(t('avDetectConfirm'))) return;
  toast(t('avDetecting'));
  const k = Math.min(1, 256 / Math.max(canvas.width, canvas.height)), c = document.createElement('canvas');
  c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k);
  c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
  const r = await callAI({ mode: 'avatar', image: c.toDataURL('image/jpeg', 0.7) });
  if (r.ok && r.avatar) { setAvatar(r.avatar); toast(t('avDetected')); } else toast(aiErrText(r.error));
}

/* today's saved plan card for Home */
function homePlanCard() {
  const pl = (S.days[dayKey()] || {}).plan;
  if (!pl || !pl.length) return null;
  const nowM = new Date().getHours() * 60 + new Date().getMinutes();
  const upcoming = pl.filter((x) => toMin(x.time) >= nowM - 15).slice(0, 4);
  return h('div', { class: 'card' }, h('h3', null, '📅 ' + t('planTitle')), planList(upcoming.length ? upcoming : pl.slice(-3)));
}
