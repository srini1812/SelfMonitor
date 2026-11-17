'use strict';
/* Phase 5 extras: savings goals, subscription detection, focus timer, medicines, weekly review, outfits, receipt scan, launch shortcuts. */
const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const fmtMin = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
const dayAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return dayKey(d); };
const lastNDays = (n, from = 0) => Array.from({ length: n }, (_, i) => dayAgo(i + from));

/* ================= outfits (unlocked by streaks) ================= */
const OUTFITS = [{ id: 'cap', need: 3 }, { id: 'headband', need: 7 }, { id: 'shades', need: 10 }, { id: 'crown', need: 14 }];
function waterStreak() {
  const met = (k) => sum(S.water.filter((w) => keyOfTs(w.ts) === k), (w) => w.ml) >= S.profile.waterGoal;
  let n = 0; const d = new Date();
  if (!met(dayKey(d))) d.setDate(d.getDate() - 1);
  while (met(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
const bestStreak = () => Math.max(waterStreak(), ...S.habits.map((hb) => habitStreak(hb.id)), 0);
function outfitsCard() {
  const best = bestStreak(), cur = S.profile.avatar.x || '';
  return h('div', { class: 'card stack' }, h('h3', null, '🎽 ' + t('outfits')), h('div', { class: 'muted' }, t('ofBest', { n: best })),
    h('div', { class: 'row wrap-s' },
      h('button', { type: 'button', class: 'chip' + (!cur ? ' on' : ''), onclick: () => setAvatar({ x: '' }) }, t('ofNone')),
      OUTFITS.map((o) => best >= o.need
        ? h('button', { type: 'button', class: 'chip' + (cur === o.id ? ' on' : ''), onclick: () => setAvatar({ x: o.id }) }, t('of_' + o.id))
        : h('span', { class: 'chip lockd' }, `${t('of_' + o.id)} ${t('ofLocked', { n: o.need })}`))));
}

/* ================= savings goals ================= */
function goalNeed(g) {
  if (!g.deadline) return 0;
  const months = Math.max(1, Math.ceil((new Date(g.deadline) - Date.now()) / (30.4 * 86400000)));
  return Math.max(0, (g.target - g.saved) / months);
}
function addToGoal(g, amt) {
  if (!(amt > 0)) return;
  const was = g.saved >= g.target;
  mutate(() => { g.saved = Math.round((g.saved + amt) * 100) / 100; });
  if (!was && g.saved >= g.target) toast(t('goalDone'));
}
function viewGoals() {
  const nm = h('input', { placeholder: t('goalName') }), tg = h('input', { type: 'number', placeholder: t('goalTarget'), inputmode: 'numeric' });
  const sv = h('input', { type: 'number', placeholder: t('goalSaved'), inputmode: 'numeric' }), dl = h('input', { type: 'date' });
  return h('div', null,
    S.goals.length ? S.goals.map((g) => {
      const pct = g.target ? Math.min(100, (g.saved / g.target) * 100) : 0, need = goalNeed(g);
      return h('div', { class: 'card' }, h('div', { class: 'row' }, ring(pct, Math.round(pct) + '%', 60, 7, pct >= 100 ? 'gC' : 'gB'), h('b', { class: 'grow' }, `🎯 ${g.name}`),
        h('button', { class: 'del', 'aria-label': t('del'), onclick: () => confirm(t('confirmDel')) && mutate(() => { S.goals = S.goals.filter((x) => x.id !== g.id); }) }, '✕')),
        h('div', { class: 'bar' }, h('i', { style: `width:${pct}%;background:${pct >= 100 ? '#16a34a' : 'var(--accent)'}` })),
        h('div', { class: 'muted' }, t('goalOf', { a: inr(g.saved), b: inr(g.target) })),
        g.saved >= g.target ? h('div', { class: 'ok' }, t('goalDone')) : need ? h('div', { class: 'muted' }, t('goalNeed', { x: inr(need), d: new Date(g.deadline).toLocaleDateString() })) : null,
        h('div', { class: 'row wrap' }, [500, 1000, 5000].map((v) => h('button', { class: 'chip', onclick: () => addToGoal(g, v) }, `${t('goalAdd')} ${v.toLocaleString('en-IN')}`)),
          h('button', { class: 'chip', onclick: () => { const v = parseFloat(prompt(t('goalAdd') + ' ₹')); addToGoal(g, v); } }, t('goalCustom'))));
    }) : h('div', { class: 'card muted' }, t('noGoals')),
    h('form', { class: 'card stack', onsubmit: (e) => { e.preventDefault(); const tv = parseFloat(tg.value); if (!nm.value.trim() || !(tv > 0)) return;
      mutate(() => S.goals.push({ id: uid(), name: nm.value.trim(), target: tv, saved: parseFloat(sv.value) || 0, deadline: dl.value })); } },
      h('h3', null, t('addGoal')), nm, tg, sv, h('label', { class: 'fld' }, h('span', null, t('goalDeadline')), dl), h('button', null, t('addGoal'))));
}
function homeGoalCard() {
  const g = S.goals.filter((x) => x.saved < x.target).sort((a, b) => b.saved / b.target - a.saved / a.target)[0];
  if (!g) return null;
  const pct = Math.min(100, (g.saved / g.target) * 100);
  return h('div', { class: 'card', style: 'cursor:pointer', onclick: () => { ui.tab = 'money'; ui.page = 'goals'; render(); } },
    h('div', { class: 'row' }, h('b', { class: 'grow' }, `🎯 ${g.name}`), h('span', { class: 'muted' }, Math.round(pct) + '%')), h('div', { class: 'bar' }, h('i', { style: `width:${pct}%` })));
}

/* ================= subscription detection ================= */
function detectSubs() {
  const ign = new Set(S.profile.subsIgnored || []), billNames = new Set(S.bills.map((b) => norm(b.name))), groups = {};
  S.expenses.forEach((e) => { const k = norm(e.note); if (k) (groups[k] = groups[k] || []).push(e); });
  return Object.entries(groups).map(([k, es]) => {
    if (es.length < 2 || ign.has(k) || billNames.has(k)) return null;
    es.sort((a, b) => a.ts - b.ts);
    const amts = es.map((e) => e.amt).sort((a, b) => a - b), med = amts[Math.floor(amts.length / 2)];
    if (es.some((e) => Math.abs(e.amt - med) > med * 0.1)) return null;
    const gaps = []; for (let i = 1; i < es.length; i++) gaps.push((es[i].ts - es[i - 1].ts) / 86400000);
    gaps.sort((a, b) => a - b);
    const g = gaps[Math.floor(gaps.length / 2)];
    if (g < 25 || g > 35 || new Set(es.map((e) => monthKey(new Date(e.ts)))).size < 2) return null;
    const last = es[es.length - 1];
    return { key: k, name: last.note.trim(), amt: med, count: es.length, day: new Date(last.ts).getDate() };
  }).filter(Boolean);
}
function subsCard() {
  const subs = detectSubs();
  if (!subs.length) return null;
  return h('div', { class: 'card tip' }, h('h3', null, t('subsTitle')), h('p', { class: 'muted', style: 'color:inherit;opacity:.8' }, t('subsHint')),
    subs.map((s) => h('div', { class: 'row', style: 'margin:6px 0' }, h('div', { class: 'grow' }, h('b', null, s.name), h('div', { class: 'muted', style: 'color:inherit;opacity:.8' }, t('subEvery', { amt: inr(s.amt), n: s.count }))),
      h('button', { class: 'mini-btn', onclick: () => mutate(() => S.bills.push({ id: uid(), name: s.name, type: 'bill', amt: s.amt, dueDay: s.day, monthsLeft: null, asOf: monthKey(), paid: initialPaid(s.day) })) }, t('subAdd')),
      h('button', { class: 'mini-btn secondary', onclick: () => mutate(() => { S.profile.subsIgnored = [...(S.profile.subsIgnored || []), s.key]; }) }, t('subIgnore')))));
}

/* ================= focus timer ================= */
function focusFmtTask(id) { const x = S.tasks.find((y) => y.id === id); return x ? x.title : t('focusNoTask'); }
async function focusNotify(end, body) {
  if (LN) { try { await LN.cancel({ notifications: [{ id: 3001 }] }); if (end) await LN.schedule({ notifications: [{ id: 3001, title: '⏱️ ' + t('app'), body, schedule: { at: new Date(end), allowWhileIdle: true } }] }); } catch (_) { /* ignore */ } }
}
function startFocus(kind, mins, taskId) {
  const end = Date.now() + mins * 60000;
  ui.focus = { kind, end, mins, taskId: taskId || '' };
  DB.set('focusRun', ui.focus).catch(() => {});
  focusNotify(end, kind === 'work' ? t('focusDone', { m: mins }) : t('focusEnded'));
  render();
}
function stopFocus() { ui.focus = null; DB.set('focusRun', null).catch(() => {}); focusNotify(0); render(); }
function finishFocus() {
  const f = ui.focus; if (!f) return;
  ui.focus = null; DB.set('focusRun', null).catch(() => {});
  const msg = f.kind === 'work' ? t('focusDone', { m: f.mins }) : t('focusEnded');
  if (f.kind === 'work') mutate(() => S.focus.push({ id: uid(), taskId: f.taskId, mins: f.mins, ts: Date.now() }));
  if (document.visibilityState === 'visible') { ui.popup = { kind: 'focus', mode: 'info', msg, brk: f.kind === 'work' }; render(); }
  else webNotifyText(msg);
}
function focusTick() {
  const f = ui.focus; if (!f) return;
  const left = f.end - Date.now(), el = document.getElementById('ftime');
  if (el) el.textContent = fmtMin(left);
  const cf = document.querySelector('#fring circle.f'); if (cf) cf.style.strokeDashoffset = parseFloat(cf.getAttribute('stroke-dasharray')) * (1 - Math.max(0, left) / (f.mins * 60000));
  if (left <= 0) finishFocus();
}
async function webNotifyText(body) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
  try { (await navigator.serviceWorker.ready).showNotification('⏱️ ' + t('app'), { body, icon: 'icons/icon-192.png', tag: 'focus' }); } catch (_) { /* ignore */ }
}
function focusRing(f, len) {
  const total = f ? f.mins * 60000 : len * 60000, left = f ? Math.max(0, f.end - Date.now()) : total;
  const r = ring((left / total) * 100, '', 210, 14, f && f.kind === 'break' ? 'gA' : 'gB'); r.id = 'fring';
  r.querySelector('.rc').replaceChildren(h('div', { id: f ? 'ftime' : '', class: 'ftime' }, fmtMin(left)));
  return r;
}
function viewFocus() {
  const f = ui.focus, todayMin = sum(S.focus.filter((x) => keyOfTs(x.ts) === dayKey()), (x) => x.mins);
  const sel = h('select', null, h('option', { value: '' }, t('focusNoTask')), S.tasks.filter((x) => !x.done).map((x) => h('option', { value: x.id }, x.title)));
  const len = ui.focusLen || 25;
  const recent = [...S.focus].sort((a, b) => b.ts - a.ts).slice(0, 8);
  return h('div', null,
    h('div', { class: 'card center stack' },
      f ? [h('div', { class: 'muted' }, f.kind === 'work' ? t('focusRunning') : t('focusBreakRun')), focusRing(f),
        f.kind === 'work' ? h('div', { class: 'muted' }, `${t('focusFor')}: ${focusFmtTask(f.taskId)}`) : null, h('button', { class: 'secondary', onclick: stopFocus }, t('focusStop'))]
        : [h('div', { style: 'display:grid;place-items:center' }, focusRing(null, len)), h('label', { class: 'fld' }, h('span', null, t('focusFor')), sel),
          h('div', { class: 'chips', style: 'justify-content:center' }, [15, 25, 45].map((m) => h('button', { class: 'chip' + (len === m ? ' on' : ''), onclick: () => { ui.focusLen = m; render(); } }, `${m} ${t('mins')}`))),
          h('button', { onclick: () => startFocus('work', len, sel.value) }, '▶ ' + t('focusStart'))]),
    h('div', { class: 'card' }, h('b', null, t('focusToday', { m: todayMin })),
      recent.length ? [h('h3', { style: 'margin-top:10px' }, t('focusRecent')), h('ul', { class: 'list' }, recent.map((x) => h('li', null, h('span', { class: 'grow' }, focusFmtTask(x.taskId)), h('span', { class: 'muted' }, `${x.mins} ${t('mins')} · ${new Date(x.ts).toLocaleDateString()}`))))] : null));
}

/* ================= medicines ================= */
const medShown = {};
const doseKey = (m, time) => m.id + '@' + time;
const doseTaken = (key, k = dayKey()) => !!((S.days[k] || {}).meds || {})[key];
function takeDose(key) { mutate(() => { const d = today(); d.meds = Object.assign({}, d.meds, { [key]: true }); }); }
function nextDoses() {
  const out = [];
  S.meds.forEach((m) => m.times.forEach((time) => out.push({ m, time, key: doseKey(m, time), taken: doseTaken(doseKey(m, time)) })));
  return out.sort((a, b) => a.time.localeCompare(b.time));
}
function medDue(now = Date.now()) {
  const k = dayKey(new Date(now));
  for (const m of S.meds) for (const time of m.times) {
    const key = doseKey(m, time); if (doseTaken(key, k)) continue;
    const at = dayAt(toMin(time), new Date(now));
    if (now >= at && now < at + 180 * 60000 && now >= (medShown[k + key] || 0)) return { m, time, key, k };
  }
  return null;
}
function medTick() {
  if (ui.popup || !S.meds.length) return false;
  const x = medDue(); if (!x) return false;
  medShown[x.k + x.key] = Date.now() + 60 * 60000;
  const msg = t('medPop', { name: x.m.name, dose: x.m.dose || '' }).trim();
  if (document.visibilityState === 'visible') { ui.popup = { kind: 'med', mode: 'ask', msg, key: x.key }; render(); }
  else webNotifyText(msg);
  return true;
}
function medSnooze(key) { medShown[dayKey() + key] = Date.now() + (S.profile.snooze || 15) * 60000; closeReminder(); }
function medTaken(key) {
  takeDose(key); ui.popup = { kind: 'med', mode: 'cheer', msg: t('medCheer') }; render();
  clearTimeout(popupTimer); popupTimer = setTimeout(closeReminder, 1800);
}
function viewMeds() {
  const nm = h('input', { placeholder: t('medName') }), ds = h('input', { placeholder: t('medDose') });
  const times = [h('input', { type: 'time', value: '08:00' }), h('input', { type: 'time' }), h('input', { type: 'time' })];
  const doses = nextDoses();
  return h('div', null,
    h('div', { class: 'card' }, h('h3', null, t('medToday')), doses.length ? h('ul', { class: 'list' }, doses.map((d) =>
      h('li', null, h('label', { class: 'grow tk' + (d.taken ? ' d' : '') }, h('input', { type: 'checkbox', checked: d.taken, onchange: (e) => { if (e.target.checked) takeDose(d.key); else mutate(() => { const x = today(); x.meds = Object.assign({}, x.meds, { [d.key]: false }); }); } }),
        h('span', null, `${d.time} · ${d.m.name}`, h('div', { class: 'muted' }, d.m.dose || ''))), d.taken ? h('span', { class: 'ok mini' }, t('medTaken')) : null))) : h('p', { class: 'muted' }, t('noMeds'))),
    S.meds.length ? h('div', { class: 'card' }, h('ul', { class: 'list' }, S.meds.map((m) => h('li', null, h('span', { class: 'grow' }, `💊 ${m.name} ${m.dose || ''}`, h('div', { class: 'muted' }, m.times.join(', '))),
      h('button', { class: 'del', 'aria-label': t('del'), onclick: () => confirm(t('confirmDel')) && mutate(() => { S.meds = S.meds.filter((x) => x.id !== m.id); }) }, '✕'))))) : null,
    h('form', { class: 'card stack', onsubmit: (e) => { e.preventDefault(); const ts = [...new Set(times.map((x) => x.value).filter(Boolean))].sort(); if (!nm.value.trim() || !ts.length) return;
      mutate(() => S.meds.push({ id: uid(), name: nm.value.trim(), dose: ds.value.trim(), times: ts })); } },
      h('h3', null, t('addMed')), nm, ds, h('div', { class: 'row' }, times), h('button', null, t('addMed'))));
}
function homeMedCard() {
  const next = nextDoses().filter((d) => !d.taken)[0];
  if (!next) return null;
  return h('div', { class: 'card tip', style: 'cursor:pointer', onclick: () => { ui.tab = 'health'; ui.page = 'meds'; render(); } }, t('medHome', { name: next.m.name, time: next.time }));
}
function medReminders(now = Date.now()) {
  const out = [];
  S.meds.forEach((m, mi) => m.times.forEach((time, ti) => {
    for (let d = 0; d < 3; d++) {
      const base = new Date(now + d * 86400000), at = dayAt(toMin(time), base);
      if (at <= now + 60000 || (d === 0 && doseTaken(doseKey(m, time)))) continue;
      out.push({ id: 5000 + d * 100 + mi * 10 + ti, at: new Date(at), title: '💊 ' + m.name, body: `${m.dose || ''} · ${time}`.trim() });
    }
  }));
  return out;
}

/* ================= weekly review ================= */
function weeklyStats() {
  const wk = lastNDays(7), prev = lastNDays(7, 7), inWk = (ts) => wk.includes(keyOfTs(ts));
  const ex = S.expenses.filter((e) => inWk(e.ts)), spent = sum(ex, (e) => e.amt), prevSpent = sum(S.expenses.filter((e) => prev.includes(keyOfTs(e.ts))), (e) => e.amt);
  const by = {}; ex.forEach((e) => { by[e.cat] = (by[e.cat] || 0) + e.amt; });
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  const moods = wk.map((k) => (S.days[k] || {}).mood).filter(Boolean), sleeps = wk.map((k) => parseFloat((S.days[k] || {}).sleep)).filter((x) => x > 0);
  const avg = (a) => (a.length ? Math.round((sum(a, (x) => x) / a.length) * 10) / 10 : null);
  return {
    spent, prevSpent, topCat: top ? { cat: top[0], amt: top[1] } : null,
    tasksDone: S.tasks.filter((x) => x.done && x.doneTs && inWk(x.doneTs)).length,
    waterDays: wk.filter((k) => sum(S.water.filter((w) => keyOfTs(w.ts) === k), (w) => w.ml) >= S.profile.waterGoal).length,
    mood: avg(moods), sleep: avg(sleeps), focusMin: sum(S.focus.filter((x) => inWk(x.ts)), (x) => x.mins), bestHabit: Math.max(0, ...S.habits.map((hb) => habitStreak(hb.id))),
  };
}
const weeklyContext = (w) => `WEEK (last 7 days): spent ${inr(w.spent)} (previous week ${inr(w.prevSpent)}); top category ${w.topCat ? w.topCat.cat + ' ' + inr(w.topCat.amt) : 'none'}; tasks completed ${w.tasksDone}; water goal met on ${w.waterDays}/7 days; average mood ${w.mood ?? 'n/a'}; average sleep ${w.sleep ?? 'n/a'} h; focus ${w.focusMin} min; best habit streak ${w.bestHabit} days.`;

let reviewText = '', reviewBusy = false;
function viewReview() {
  const w = weeklyStats(), row = (label, val, sub) => h('div', { class: 'card' }, h('div', { class: 'muted' }, label), h('b', { class: 'big' }, val), sub ? h('div', { class: 'muted' }, sub) : null);
  const ask = async () => {
    if (reviewBusy) return; reviewBusy = true; reviewText = t('aiThinking'); render();
    const r = await callAI({ mode: 'friend', messages: [{ role: 'user', content: t('rvPrompt') }], context: aiContext('friend') + '\n' + weeklyContext(w) });
    reviewBusy = false; reviewText = r.ok ? r.reply : aiErrText(r.error); render();
  };
  return h('div', null,
    h('div', { class: 'row' }, h('div', { class: 'grow' }, row(t('rvSpent'), inr(w.spent), t('rvPrev', { a: inr(w.prevSpent) }))), h('div', { class: 'grow' }, row(t('rvTop'), w.topCat ? `${CAT_ICON[w.topCat.cat]} ${t('c_' + w.topCat.cat)}` : t('rvNone'), w.topCat ? inr(w.topCat.amt) : ''))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, row(t('rvTasks'), w.tasksDone)), h('div', { class: 'grow' }, row(t('rvWater'), `${w.waterDays}/7`))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, row(t('rvMood'), w.mood ? `${MOODS[Math.round(w.mood) - 1]} ${w.mood}` : t('rvNone'))), h('div', { class: 'grow' }, row(t('rvSleep'), w.sleep ? `${w.sleep} h` : t('rvNone')))),
    h('div', { class: 'row' }, h('div', { class: 'grow' }, row(t('rvFocus'), `${w.focusMin} ${t('mins')}`)), h('div', { class: 'grow' }, row(t('rvHabit'), `${w.bestHabit} ${t('days')}`))),
    reviewText ? h('div', { class: 'card tip' }, reviewText) : null,
    h('button', { style: 'background:#e11d48;width:100%', disabled: reviewBusy, onclick: ask }, t('rvAsk', { name: S.profile.friendName })));
}
function homeReviewCard() {
  if (new Date().getDay() !== 0) return null;
  return h('div', { class: 'card tip', style: 'cursor:pointer', onclick: () => { ui.page = 'review'; render(); } }, t('rvHome'));
}
function reviewReminder(now = Date.now()) {
  for (let d = 0; d < 8; d++) {
    const x = new Date(now + d * 86400000); if (x.getDay() !== 0) continue;
    const at = new Date(x.getFullYear(), x.getMonth(), x.getDate(), 19, 0).getTime();
    if (at > now + 60000) return { id: 2000, at: new Date(at), title: '📊 ' + t('reviewTitle'), body: t('rvHome') };
  }
  return null;
}

/* ================= receipt / UPI screenshot scan ================= */
async function fileToJpeg(file) {
  const bmp = await createImageBitmap(file);
  for (const [side, q] of [[1100, 0.75], [900, 0.65], [700, 0.55], [500, 0.5]]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q); if (url.length < 550000) return url;
  }
  throw new Error('big');
}
function scanReceipt() {
  if (!CLOUD_ON || !SYNC.connected) { toast(t('avNeedSignIn')); return; }
  const inp = h('input', { type: 'file', accept: 'image/*', onchange: async (e) => {
    const f = e.target.files[0]; if (!f || !confirm(t('scanConfirm'))) return;
    toast(t('scanning'));
    try {
      const r = await callAI({ mode: 'receipt', image: await fileToJpeg(f) });
      if (r.ok && r.receipt && r.receipt.amount > 0) { ui.receipt = r.receipt; render(); } else toast(r.ok ? t('scanFail') : aiErrText(r.error));
    } catch (_) { toast(t('scanFail')); }
  } });
  inp.click();
}
function receiptCard() {
  const r = ui.receipt; if (!r) return null;
  const am = h('input', { type: 'number', step: 'any', value: r.amount, inputmode: 'decimal' }), nt = h('input', { value: r.merchant || '' });
  const ct = h('select', null, CATS.map((c) => h('option', { value: c, selected: c === r.category }, `${CAT_ICON[c]} ${t('c_' + c)}`)));
  const dt = h('input', { type: 'date', value: r.date || dayKey() });
  return h('div', { class: 'card stack tip' }, h('h3', null, '📸 ' + t('scanTitle')), am, nt, ct, dt,
    h('div', { class: 'row' }, h('button', { onclick: () => { const v = parseFloat(am.value); if (!(v > 0)) return;
      const ts = dt.value ? new Date(dt.value + 'T12:00:00').getTime() : Date.now();
      ui.receipt = null; mutate(() => S.expenses.push({ id: uid(), amt: v, cat: ct.value, note: nt.value.trim(), ts })); } }, t('scanSave')),
      h('button', { class: 'secondary', onclick: () => { ui.receipt = null; render(); } }, t('cancel'))));
}

/* ================= launch shortcuts (long-press app icon) ================= */
function handleLaunchAct(act) {
  if (act === 'drank' || act === 'snooze') return handleWaterAction(act);
  if (act === 'water250') { addWater(250); ui.popup = { mode: 'cheer', msg: t('popCheer', { ml: 250 }) }; render(); clearTimeout(popupTimer); popupTimer = setTimeout(closeReminder, 1800); }
  else if (act === 'expense') { ui.tab = 'money'; render(); }
  else if (act === 'plan') { ui.tab = 'ai'; render(); }
  else if (act === 'focus') { ui.tab = 'tasks'; ui.page = 'focus'; render(); }
}

/* ================= init ================= */
async function extrasInit() {
  try { const f = await DB.get('focusRun'); if (f && f.end) { ui.focus = f; if (f.end <= Date.now()) finishFocus(); } } catch (_) { /* ignore */ }
  setInterval(focusTick, 1000);
}
