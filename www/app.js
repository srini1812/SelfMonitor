'use strict';

/* ================= state & storage ================= */
const CATS = ['food', 'travel', 'shopping', 'bills', 'medical', 'fun', 'family', 'emi', 'other'];
const CAT_ICON = { food: '🍔', travel: '🚌', shopping: '🛍️', bills: '💡', medical: '💊', fun: '🎉', family: '👨‍👩‍👧', emi: '🏦', other: '📦' };
const CAT_COLOR = { food: '#f59e0b', travel: '#0ea5e9', shopping: '#7c3aed', bills: '#64748b', medical: '#e11d48', fun: '#ec4899', family: '#16a34a', emi: '#ef4444', other: '#94a3b8' };
const MOODS = ['😞', '😕', '😐', '🙂', '😄'];

const fresh = () => ({
  v: 1,
  profile: { name: '', lang: 'en', wake: '07:00', bed: '22:00', waterGoal: 2400, budget: 30000, pinHash: null, pinSalt: null, paName: 'Thunai', friendName: 'Machan', onboarded: false,
    avatar: { s: '#e0a878', hc: '#1e293b', c: '#0ea5e9', h: 'short', g: 1, b: 0 }, remindOn: true, glass: 250, snooze: 15, budgetPlan: null, subsIgnored: [], theme: 'dark', lite: null },
  expenses: [], tasks: [], water: [], habits: [], bills: [], goals: [], meds: [], focus: [], days: {}, del: {}, profileU: 0,
});
let S = fresh();
const ui = { focus: null, receipt: null, focusLen: 25, page: null, bw: null, aiMode: 'pa', scrollBottom: false, popup: null, sub: null, restore: false, tab: 'home', taskFilter: 'today', settings: false, locked: false, flash: '' };

let saveTimer;
function persist() { stamp(); scheduleSync(); scheduleNativeSoon(); clearTimeout(saveTimer); saveTimer = setTimeout(() => DB.set('state', S).catch(console.error), 150); }

/* ================= helpers ================= */
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const keyOfTs = (ts) => dayKey(new Date(ts));
const inr = (n) => '₹ ' + (Math.round(n * 100) / 100).toLocaleString('en-IN');
const today = () => (S.days[dayKey()] ||= { mood: 0, sleep: '', weight: '', habits: {} });

function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (k === 'class') n.className = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  kids.flat().forEach((c) => { if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c)); });
  return n;
}
const mutate = (fn) => { fn(); persist(); render(); };
function toast(msg) { ui.flash = msg; render(); setTimeout(() => { ui.flash = ''; render(); }, 1800); }

function addWater(ml) { mutate(() => S.water.push({ id: uid(), ml, ts: Date.now() })); }
const waterToday = () => S.water.filter((w) => keyOfTs(w.ts) === dayKey()).reduce((s, w) => s + w.ml, 0);
const monthExpenses = () => S.expenses.filter((e) => monthKey(new Date(e.ts)) === monthKey());
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

function greeting() {
  const hr = new Date().getHours();
  return t(hr < 5 ? 'gNight' : hr < 12 ? 'gMorning' : hr < 17 ? 'gAfternoon' : hr < 21 ? 'gEvening' : 'gNight');
}
function habitStreak(id) {
  let n = 0; const d = new Date();
  if (!((S.days[dayKey(d)] || {}).habits || {})[id]) d.setDate(d.getDate() - 1);
  while (((S.days[dayKey(d)] || {}).habits || {})[id]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function avatar(size, e = 'happy') {
  const box = h('div', { class: 'av', style: `width:${size}px;height:${Math.round(size * 1.167)}px` });
  box.innerHTML = avatarSVG(Object.assign({}, S.profile.avatar, { e }));
  return box;
}

/* ================= PIN lock ================= */
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (S.profile.pinHash && hiddenAt && Date.now() - hiddenAt > 30000) { ui.locked = true; render(); }
});

function lockScreen() {
  const err = h('div', { class: 'err' });
  const inp = h('input', { type: 'password', inputmode: 'numeric', maxlength: 6, placeholder: t('enterPin'), autocomplete: 'off' });
  const go = async () => {
    if (await sha(S.profile.pinSalt + inp.value) === S.profile.pinHash) { ui.locked = false; render(); }
    else { err.textContent = t('wrongPin'); inp.value = ''; }
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  return h('div', { class: 'overlay' }, h('div', { class: 'modal center' }, avatar(90), h('h2', null, t('app')), inp, err, h('button', { onclick: go }, '🔓')));
}

/* ================= onboarding ================= */
function onboarding() {
  const p = S.profile;
  const f = {};
  const field = (label, el) => h('label', { class: 'fld' }, h('span', null, label), el);
  const langSel = h('div', { class: 'row' }, ['en', 'ta'].map((l) =>
    h('button', { type: 'button', class: 'secondary' + (LANG === l ? ' on' : ''), onclick: () => { LANG = l; p.lang = l; render(); } }, l === 'en' ? 'English' : 'தமிழ்')));
  f.name = h('input', { value: p.name, placeholder: t('name'), required: true });
  f.wake = h('input', { type: 'time', value: p.wake });
  f.bed = h('input', { type: 'time', value: p.bed });
  f.goal = h('input', { type: 'number', step: '0.1', min: '0.5', max: '6', value: p.waterGoal / 1000, inputmode: 'decimal' });
  f.budget = h('input', { type: 'number', min: '0', value: p.budget, inputmode: 'numeric' });
  const form = h('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    mutate(() => {
      Object.assign(p, { name: f.name.value.trim() || 'Friend', wake: f.wake.value || '07:00', bed: f.bed.value || '22:00',
        waterGoal: Math.round((parseFloat(f.goal.value) || 2.4) * 1000), budget: parseFloat(f.budget.value) || 0, onboarded: true });
    });
  } },
    field(t('language'), langSel), field(t('name'), f.name), field(t('wake'), f.wake), field(t('bed'), f.bed),
    field(t('waterGoal'), f.goal), field(t('budget') + ' (₹)', f.budget), h('button', null, t('start')),
    CLOUD_ON ? h('button', { type: 'button', class: 'secondary', onclick: () => { ui.restore = !ui.restore; render(); } }, '☁️ ' + t(ui.restore ? 'cloudHide' : 'cloudRestore')) : null,
    CLOUD_ON && ui.restore ? cloudForm(() => { LANG = S.profile.lang || LANG; render(); }) : null);
  return h('div', { class: 'overlay' }, h('div', { class: 'modal' }, h('div', { class: 'center' }, avatar(80, 'cheer'), h('h2', null, t('welcome')), h('p', { class: 'muted' }, t('welcomeSub'))), form));
}

/* ================= views ================= */
function ring(pct, label, size = 80, stroke = 9, grad = 'gA') {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
  const box = h('div', { class: 'ring', style: `width:${size}px;height:${size}px` });
  box.innerHTML = `<svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${stroke}"/><circle class="f" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${grad})" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/></svg>`;
  box.append(h('div', { class: 'rc', style: `font-size:${(size / 4.6).toFixed(1)}px` }, label));
  return box;
}
function sparkline(values) {
  const max = Math.max(1, ...values), pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${24 - (v / max) * 20}`).join(' ');
  const s = h('div'); s.innerHTML = `<svg viewBox="0 0 100 26" width="100%" height="26" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="url(#gA)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return s;
}
function waterButtons() {
  const add = addWater;
  const cu = h('input', { type: 'number', min: '1', placeholder: 'ml', inputmode: 'numeric', class: 'small' });
  return h('div', { class: 'row wrap' },
    h('button', { class: 'water', onclick: () => add(250) }, '+250 ml'), h('button', { class: 'water', onclick: () => add(500) }, '+500 ml'),
    cu, h('button', { class: 'secondary', onclick: () => { const v = parseInt(cu.value, 10); if (v > 0 && v <= 3000) add(v); } }, t('add')));
}
function moodPicker() {
  const d = today();
  return h('div', { class: 'moods' }, MOODS.map((m, i) =>
    h('button', { type: 'button', 'aria-label': `${t('mood')} ${i + 1}`, class: d.mood === i + 1 ? 'sel' : '', onclick: () => mutate(() => { d.mood = d.mood === i + 1 ? 0 : i + 1; }) }, m)));
}

function viewHome() {
  const goal = S.profile.waterGoal, w = waterToday(), pct = Math.round((w / goal) * 100);
  const msg = pct >= 100 ? t('msgDone') : pct < 30 ? t('msgThirsty') : t('msgGoing', { n: Math.max(0, goal - w) });
  const spent = sum(S.expenses.filter((e) => keyOfTs(e.ts) === dayKey()), (e) => e.amt);
  const week = lastNDays(7).reverse().map((k) => sum(S.expenses.filter((e) => keyOfTs(e.ts) === k), (e) => e.amt));
  const doneN = S.tasks.filter((x) => x.done).length, totalN = S.tasks.length, openN = totalN - doneN;
  const streak = bestStreak();
  const nextBill = S.bills.filter((b) => billActive(b) && !billPaid(b)).map((b) => ({ b, n: daysUntil(dueOn(b)) })).filter((x) => x.n >= 0 && x.n <= 7).sort((x, y) => x.n - y.n)[0];
  const { start, end } = reminderWindow(), nowT = Date.now();
  const face = nowT < start || nowT > end ? 'sleepy' : pct >= 100 ? 'cheer' : pct < 30 ? 'thirsty' : 'happy';
  const av = avatar(52, face); av.style.cursor = 'pointer'; av.addEventListener('click', () => { ui.settings = true; ui.sub = 'avatar'; render(); });
  return h('div', { class: 'bento' },
    h('div', { class: 'card row mascot', style: 'padding:10px 14px' }, av,
      h('div', { class: 'grow' }, h('b', { style: 'font-size:1.15rem;letter-spacing:-.02em' }, `${greeting()}, ${S.profile.name}`), h('div', { class: 'muted' }, msg)), streak ? h('span', { class: 'pill' }, `🔥 ${streak}`) : null),
    homeBillsCard(), homePlanCard(), homeReviewCard(), homeMedCard(), homeGoalCard(),
    h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'l' }, '💧 ' + t('water')),
      h('div', { class: 'big' }, `${(w / 1000).toFixed(2)} `, h('span', { class: 'muted' }, `/ ${(goal / 1000).toFixed(1)} L`))), ring(pct, pct + '%', 104, 11, 'gA')), waterButtons()),
    h('div', { class: 'tile' }, h('div', { class: 'l' }, t('spentToday')), h('div', { class: 'big gtext' }, inr(spent)), sparkline(week)),
    h('div', { class: 'tile' }, h('div', { class: 'l' }, t('tasks')), h('div', { class: 'row' }, ring(totalN ? (doneN / totalN) * 100 : 0, `${doneN}/${totalN}`, 56, 7, 'gB'), h('div', { class: 'muted' }, `${openN} ${t('openTasks').toLowerCase()}`))),
    nextBill ? h('div', { class: 'tile gt', style: 'cursor:pointer', onclick: () => { ui.tab = 'money'; ui.page = 'bills'; render(); } }, h('div', { class: 'l' }, '⏰ ' + dueWhen(nextBill.n)), h('div', { class: 'big' }, inr(nextBill.b.amt)), h('div', { class: 'l' }, nextBill.b.name))
      : h('div', { class: 'tile gt' }, h('div', { class: 'l' }, '🔥 ' + t('streak')), h('div', { class: 'big' }, `${streak}`), h('div', { class: 'l' }, t('days'))),
    h('div', { class: 'tile' }, h('div', { class: 'l' }, t('mood')), moodPicker()),
    h('div', { class: 'tile grad s2', style: 'cursor:pointer', onclick: () => { ui.tab = 'ai'; render(); } }, h('div', { class: 'l' }, `✨ ${S.profile.paName}`), h('div', { style: 'font-weight:700;margin:2px 0 8px' }, t('chipPlan')), h('button', { class: 'secondary', style: 'flex:none;background:#fff;color:#7c3aed;border:0' }, '✨ ' + t('ai'))));
}

function viewMoney() {
  const me = monthExpenses(), total = sum(me, (e) => e.amt), bud = S.profile.budget;
  const amt = h('input', { type: 'number', step: 'any', min: '0', placeholder: t('amount'), inputmode: 'decimal', required: true });
  const cat = h('select', null, CATS.map((c) => h('option', { value: c }, `${CAT_ICON[c]} ${t('c_' + c)}`)));
  const note = h('input', { placeholder: t('note') });
  const by = CATS.map((c) => ({ c, v: sum(me.filter((e) => e.cat === c), (e) => e.amt) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const pct = bud ? Math.min(100, (total / bud) * 100) : 0;
  const list = [...S.expenses].sort((a, b) => b.ts - a.ts).slice(0, 40);
  return h('div', null,
    h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'secondary', onclick: () => { ui.page = 'bills'; render(); } }, t('btnBills')),
      h('button', { class: 'secondary', onclick: () => { ui.bw = null; ui.page = S.profile.budgetPlan && S.profile.budgetPlan.done ? 'budget' : 'wizard'; render(); } }, t('btnBudget'))),
    h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'secondary', onclick: () => { ui.page = 'goals'; render(); } }, t('btnGoals')), h('button', { class: 'secondary', onclick: scanReceipt }, t('btnScan'))),
    receiptCard(),
    h('div', { class: 'hero' }, h('div', { class: 'muted' }, t('thisMonth')), h('div', { class: 'hero-n gtext' }, inr(total))),
    h('div', { class: 'card' },
      bud ? [h('div', { class: 'bar' }, h('i', { style: `width:${pct}%;background:${total > bud ? 'var(--danger)' : 'var(--accent)'}` })),
        h('div', { class: 'muted' }, total > bud ? `${inr(total - bud)} ${t('over')}` : `${inr(bud - total)} ${t('left')} · ${t('budget')} ${inr(bud)}`)] : null),
    h('form', { class: 'card stack', onsubmit: (e) => {
      e.preventDefault(); const v = parseFloat(amt.value); if (!(v > 0)) return;
      mutate(() => S.expenses.push({ id: uid(), amt: v, cat: cat.value, note: note.value.trim(), ts: Date.now() }));
    } }, h('h3', null, t('addExpense')), amt, cat, note, h('button', null, t('add'))),
    by.length ? h('div', { class: 'card' }, h('div', { class: 'l' }, t('byCategory')), h('div', { class: 'stackbar' }, by.map(({ c, v }) => h('i', { style: `width:${(v / total) * 100}%;background:${CAT_COLOR[c]}` }))),
      h('div', { class: 'leg' }, by.map(({ c, v }) => h('span', { style: `--c:${CAT_COLOR[c]}` }, `${t('c_' + c)} ${inr(v)}`)))) : null,
    h('div', { class: 'card' }, h('h3', null, t('recent')), list.length ? h('ul', { class: 'list' }, list.map((e) =>
      h('li', null, h('span', { class: 'grow' }, `${CAT_ICON[e.cat]} ${e.note || t('c_' + e.cat)} `, h('span', { class: 'muted' }, new Date(e.ts).toLocaleDateString())),
        h('b', null, inr(e.amt)), h('button', { class: 'del', 'aria-label': t('del'), onclick: () => confirm(t('confirmDel')) && mutate(() => { S.expenses = S.expenses.filter((x) => x.id !== e.id); }) }, '✕')))) : h('p', { class: 'muted' }, t('noData'))));
}

function viewTasks() {
  const title = h('input', { placeholder: t('taskTitle'), required: true });
  const pri = h('select', null, [['high', 'pHigh'], ['med', 'pMed'], ['low', 'pLow']].map(([v, k]) => h('option', { value: v, selected: v === 'med' }, t(k))));
  const due = h('input', { type: 'date' });
  const proj = h('input', { placeholder: t('project') });
  const tk = dayKey();
  const filters = { today: (x) => !x.done && (!x.due || x.due <= tk), upcoming: (x) => !x.done && x.due && x.due > tk, done: (x) => x.done, all: () => true };
  const order = { high: 0, med: 1, low: 2 };
  const items = S.tasks.filter(filters[ui.taskFilter]).sort((a, b) => (a.due || '9') .localeCompare(b.due || '9') || order[a.pri] - order[b.pri]);
  return h('div', null,
    h('button', { class: 'secondary', style: 'width:100%;margin-bottom:10px', onclick: () => { ui.page = 'focus'; render(); } }, t('btnFocus') + (ui.focus ? ' · ' + fmtMin(ui.focus.end - Date.now()) : '')),
    h('div', { class: 'chips' }, [['today', 'fToday'], ['upcoming', 'fUpcoming'], ['done', 'fDone'], ['all', 'fAll']].map(([k, l]) =>
      h('button', { class: 'chip' + (ui.taskFilter === k ? ' on' : ''), onclick: () => { ui.taskFilter = k; render(); } }, t(l)))),
    h('form', { class: 'card stack', onsubmit: (e) => {
      e.preventDefault(); if (!title.value.trim()) return;
      mutate(() => S.tasks.push({ id: uid(), title: title.value.trim(), pri: pri.value, due: due.value, project: proj.value.trim(), done: false, ts: Date.now() }));
    } }, h('h3', null, t('newTask')), title, h('div', { class: 'row' }, pri, due), proj, h('button', null, t('add'))),
    h('div', { class: 'card' }, items.length ? h('ul', { class: 'list' }, items.map((x) => {
      const cb = h('input', { type: 'checkbox', checked: x.done, onchange: () => mutate(() => { x.done = !x.done; x.doneTs = x.done ? Date.now() : 0; }) });
      return h('li', null, h('label', { class: 'grow tk' + (x.done ? ' d' : '') }, cb, h('span', null, x.title,
        h('div', { class: 'muted' }, [x.due, x.project].filter(Boolean).join(' · ')))),
        h('i', { class: 'pri ' + x.pri }, t({ high: 'pHigh', med: 'pMed', low: 'pLow' }[x.pri])),
        h('button', { class: 'del', 'aria-label': t('del'), onclick: () => confirm(t('confirmDel')) && mutate(() => { S.tasks = S.tasks.filter((y) => y.id !== x.id); }) }, '✕'));
    })) : h('p', { class: 'muted' }, t('noData'))));
}

function viewHealth() {
  const d = today(), goal = S.profile.waterGoal, w = waterToday();
  const wl = S.water.filter((x) => keyOfTs(x.ts) === dayKey()).sort((a, b) => b.ts - a.ts);
  const sleep = h('input', { type: 'number', min: '0', max: '24', step: '0.5', value: d.sleep, inputmode: 'decimal', onchange: (e) => mutate(() => { d.sleep = e.target.value; }) });
  const wt = h('input', { type: 'number', min: '0', step: '0.1', value: d.weight, inputmode: 'decimal', onchange: (e) => mutate(() => { d.weight = e.target.value; }) });
  const nh = h('input', { placeholder: t('addHabit'), required: true });
  const days7 = Array.from({ length: 7 }, (_, i) => { const x = new Date(); x.setDate(x.getDate() - (6 - i)); return { x, k: dayKey(x) }; });
  return h('div', null,
    h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'secondary', onclick: () => { ui.page = 'meds'; render(); } }, t('btnMeds')), h('button', { class: 'secondary', onclick: () => { ui.page = 'review'; render(); } }, t('btnReview'))),
    h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('h3', null, '💧 ' + t('waterToday')), h('div', { class: 'muted' }, `${(w / 1000).toFixed(2)} / ${(goal / 1000).toFixed(1)} L`)),
      ring(Math.round((w / goal) * 100), Math.round((w / goal) * 100) + '%')), waterButtons(),
      wl.length ? h('ul', { class: 'list' }, wl.slice(0, 8).map((x) => h('li', null, h('span', { class: 'grow' }, `💧 ${x.ml} ml `, h('span', { class: 'muted' }, new Date(x.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))),
        h('button', { class: 'del', 'aria-label': t('del'), onclick: () => mutate(() => { S.water = S.water.filter((y) => y.id !== x.id); }) }, '✕')))) : null),
    h('div', { class: 'card' }, h('h3', null, t('mood')), moodPicker()),
    h('div', { class: 'row' }, h('div', { class: 'card grow' }, h('h3', null, t('sleep')), sleep), h('div', { class: 'card grow' }, h('h3', null, t('weight')), wt)),
    h('div', { class: 'card' }, h('h3', null, t('habits')),
      S.habits.length ? h('ul', { class: 'list' }, S.habits.map((hb) => {
        const n = habitStreak(hb.id);
        return h('li', null, h('label', { class: 'grow tk' }, h('input', { type: 'checkbox', checked: !!d.habits[hb.id], onchange: (e) => mutate(() => { d.habits[hb.id] = e.target.checked; }) }), h('span', null, hb.name)),
          n ? h('span', { class: 'muted' }, `🔥 ${n}`) : null,
          h('button', { class: 'del', 'aria-label': t('del'), onclick: () => confirm(t('confirmDel')) && mutate(() => { S.habits = S.habits.filter((y) => y.id !== hb.id); }) }, '✕'));
      })) : null,
      h('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); const v = nh.value.trim(); if (v) mutate(() => S.habits.push({ id: uid(), name: v })); } }, nh, h('button', null, t('add')))),
    h('div', { class: 'card' }, h('h3', null, t('moodWeek')), h('div', { class: 'chart' }, days7.map(({ x, k }) => {
      const v = (S.days[k] || {}).mood || 0;
      const b = h('div', { class: 'cb' + (v ? '' : ' empty'), style: `height:${v ? v * 20 : 2}%`, title: v ? MOODS[v - 1] : '' }, h('span', null, x.getDate()));
      return b;
    }))));
}


function cloudForm(onOk) {
  const em = h('input', { type: 'email', placeholder: t('email'), autocomplete: 'email', inputmode: 'email' });
  const pw = h('input', { type: 'password', placeholder: t('password'), autocomplete: 'current-password' });
  const msg = h('div', { class: 'err' });
  const go = async (create) => {
    if (!/.+@.+\..+/.test(em.value) || pw.value.length < 8) { msg.textContent = t('e_weak'); return; }
    msg.textContent = t('cloudBusy');
    const r = await cloudSignIn(em.value.trim(), pw.value, create);
    if (r === 'ok') { if (onOk) onOk(); } else msg.textContent = t('e_' + r);
  };
  return h('div', { class: 'stack' }, em, pw, msg,
    h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => go(false) }, t('signIn')), h('button', { type: 'button', class: 'secondary', onclick: () => go(true) }, t('signUp'))));
}

function cloudCard() {
  if (!CLOUD_ON) return h('div', { class: 'card stack' }, h('h3', null, '☁️ ' + t('cloud')), h('p', { class: 'muted' }, t('cloudOff')));
  const status = SYNC.busy ? t('cloudBusy') : SYNC.err ? t('e_' + SYNC.err) : '';
  return h('div', { class: 'card stack' }, h('h3', null, '☁️ ' + t('cloud')),
    SYNC.connected ? [
      h('div', { class: 'muted' }, SYNC.email),
      h('div', null, `${t('cloudLast')}: `, h('b', null, SYNC.last ? new Date(SYNC.last).toLocaleString() : t('cloudNever'))),
      status ? h('div', { class: SYNC.err ? 'err' : 'muted' }, status) : null,
      h('label', { class: 'tk' }, h('input', { type: 'checkbox', checked: SYNC.auto, onchange: (e) => { SYNC.auto = e.target.checked; saveSync(); } }), t('cloudAuto')),
      h('div', { class: 'row' }, h('button', { disabled: SYNC.busy, onclick: () => syncNow() }, t('cloudSync')), h('button', { class: 'secondary', onclick: cloudSignOut }, t('signOut')))]
    : [status ? h('div', { class: 'err' }, status) : null, cloudForm()],
    h('p', { class: 'muted' }, t('cloudNote')));
}

function viewSettings() {
  const p = S.profile;
  const mk = (label, input) => h('label', { class: 'fld' }, h('span', null, label), input);
  const name = h('input', { value: p.name, onchange: (e) => mutate(() => { p.name = e.target.value.trim(); }) });
  const wake = h('input', { type: 'time', value: p.wake, onchange: (e) => mutate(() => { p.wake = e.target.value; }) });
  const bed = h('input', { type: 'time', value: p.bed, onchange: (e) => mutate(() => { p.bed = e.target.value; }) });
  const goal = h('input', { type: 'number', step: '0.1', min: '0.5', value: p.waterGoal / 1000, onchange: (e) => mutate(() => { p.waterGoal = Math.round((parseFloat(e.target.value) || 2.4) * 1000); }) });
  const bud = h('input', { type: 'number', min: '0', value: p.budget, onchange: (e) => mutate(() => { p.budget = parseFloat(e.target.value) || 0; }) });
  const pa = h('input', { value: p.paName, onchange: (e) => mutate(() => { p.paName = e.target.value.trim() || 'Thunai'; }) });
  const fr = h('input', { value: p.friendName, onchange: (e) => mutate(() => { p.friendName = e.target.value.trim() || 'Machan'; }) });
  const pin = h('input', { type: 'password', inputmode: 'numeric', maxlength: 6, placeholder: t('pinHint') });
  const file = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: async (e) => {
    try { const d = JSON.parse(await e.target.files[0].text()); if (!d.profile || !d.expenses) throw 0; S = Object.assign(fresh(), d); LANG = S.profile.lang; initSnap(); persist(); toast(t('importOk')); } catch (_) { toast(t('importBad')); }
  } });
  return h('div', null,
    h('div', { class: 'card row' }, avatar(56), h('b', { class: 'grow' }, p.name), h('button', { onclick: () => { ui.sub = 'avatar'; render(); } }, t('editAvatar'))),
    h('div', { class: 'card stack' }, h('h3', null, t('settings')), mk(t('name'), name),
      mk(t('language'), h('div', { class: 'row' }, ['en', 'ta'].map((l) => h('button', { class: 'secondary' + (LANG === l ? ' on' : ''), onclick: () => mutate(() => { LANG = l; p.lang = l; }) }, l === 'en' ? 'English' : 'தமிழ்')))),
      mk(t('wake'), wake), mk(t('bed'), bed), mk(t('waterGoal'), goal), mk(t('budget') + ' (₹)', bud), h('p', { class: 'muted' }, t('currencyNote'))),
    h('div', { class: 'card stack' }, h('h3', null, '🎨 ' + t('appearance')),
      h('div', { class: 'row' }, [['dark', 'thDark'], ['light', 'thLight'], ['auto', 'thAuto']].map(([v, l]) => h('button', { class: 'secondary' + ((p.theme || 'dark') === v ? ' on' : ''), onclick: () => mutate(() => { p.theme = v; }) }, t(l)))),
      h('label', { class: 'tk' }, h('input', { type: 'checkbox', checked: document.body.classList.contains('lite'), onchange: (e) => mutate(() => { p.lite = e.target.checked; }) }), t('liteFx'))),
    remindersCard(),
    cloudCard(),
    h('div', { class: 'card stack' }, h('h3', null, t('aiNames')), mk(t('paName'), pa), mk(t('friendName'), fr)),
    h('div', { class: 'card stack' }, h('h3', null, '🔒 ' + t('appLock')),
      p.pinHash ? h('button', { class: 'secondary', onclick: () => mutate(() => { p.pinHash = null; p.pinSalt = null; }) }, t('removePin'))
        : [pin, h('button', { onclick: async () => {
          if (!/^\d{4,6}$/.test(pin.value)) { toast(t('pinHint')); return; }
          const salt = uid(); const hash = await sha(salt + pin.value); mutate(() => { p.pinSalt = salt; p.pinHash = hash; });
        } }, t('setPin'))]),
    h('div', { class: 'card stack' }, h('p', { class: 'muted' }, t('dataNote')),
      h('div', { class: 'row' }, h('button', { class: 'secondary', onclick: () => {
        const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' })), download: 'naalplan-backup.json' });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } }, t('export')), h('button', { class: 'secondary', onclick: () => file.click() }, t('import')), file)));
}

/* ================= theme ================= */
function applyTheme() {
  const th = S.profile.theme || 'dark';
  const eff = th === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : th;
  document.documentElement.dataset.theme = eff;
  const lite = S.profile.lite == null ? !!(navigator.deviceMemory && navigator.deviceMemory <= 2) : S.profile.lite;
  document.body.classList.toggle('lite', lite);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = eff === 'light' ? '#f6f3ff' : '#070b1a';
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if ((S.profile.theme || 'dark') === 'auto') render(); });

/* ================= shell ================= */
const TABS = [['home', '🏠', viewHome], ['money', '💸', viewMoney], ['ai', '✨', viewAI], ['tasks', '✅', viewTasks], ['health', '❤️', viewHealth]];

function render() {
  const root = document.getElementById('app');
  const keepScroll = window.scrollY;
  document.documentElement.lang = LANG;
  document.body.classList.toggle('ta', LANG === 'ta');
  applyTheme();
  const kids = [];
  if (!(ui.settings && ui.sub === 'avatar')) avReset();
  if (!S.profile.onboarded) kids.push(onboarding());
  else if (ui.locked) kids.push(lockScreen());
  else {
    const PAGES = { bills: [viewBills, 'billsTitle'], budget: [viewBudget, 'budgetTitle'], wizard: [viewWizard, 'bwTitle'], goals: [viewGoals, 'goalsTitle'], focus: [viewFocus, 'focusTitle'], meds: [viewMeds, 'medsTitle'], review: [viewReview, 'reviewTitle'] };
    const view = ui.page ? PAGES[ui.page][0] : ui.settings ? (ui.sub === 'avatar' ? viewAvatar : viewSettings) : TABS.find((x) => x[0] === ui.tab)[2];
    kids.push(
      h('header', null, h('h1', null, ui.page ? t(PAGES[ui.page][1]) : ui.settings ? (ui.sub === 'avatar' ? t('editAvatar') : t('settings')) : t('app')),
        h('div', null, installBtn, h('button', { class: 'ghost', 'aria-label': t('settings'), onclick: () => { if (ui.page) { ui.page = null; ui.bw = null; } else if (ui.settings && ui.sub) ui.sub = null; else ui.settings = !ui.settings; render(); } }, ui.page ? '←' : ui.settings ? (ui.sub ? '←' : '✕') : '⚙️'))),
      h('main', null, view()),
      h('nav', null, TABS.map(([k, ic]) => h('button', { class: (k === 'ai' ? 'orb ' : '') + (!ui.settings && !ui.page && ui.tab === k ? 'active' : ''), 'aria-label': t(k), title: t(k), onclick: () => { ui.tab = k; ui.settings = false; ui.sub = null; ui.page = null; ui.bw = null; render(); } }, ic))));
  }
  if (ui.popup && S.profile.onboarded && !ui.locked) kids.push(popupView());
  if (ui.flash) kids.push(h('div', { class: 'toast' }, ui.flash));
  root.replaceChildren(...kids);
  if (ui.scrollBottom) { ui.scrollBottom = false; window.scrollTo(0, document.body.scrollHeight); } else window.scrollTo(0, keepScroll);
}

/* ================= PWA install + SW ================= */
let deferredPrompt;
const installBtn = h('button', { class: 'ghost install', hidden: true, onclick: async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; installBtn.hidden = true; } }, '⬇ Install');
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; installBtn.hidden = false; });
addEventListener('appinstalled', () => { installBtn.hidden = true; });
if ('serviceWorker' in navigator && location.protocol !== 'file:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

/* ================= boot ================= */
(async function boot() {
  try {
    const saved = await DB.get('state');
    if (saved && saved.profile) S = Object.assign(fresh(), saved, { profile: Object.assign(fresh().profile, saved.profile) });
  } catch (e) { console.error('storage unavailable', e); }
  LANG = S.profile.lang || 'en';
  initSnap();
  await syncBoot();
  await chatBoot();
  await extrasInit();
  remindersInit();
  ui.locked = !!S.profile.pinHash;
  render();
})();
