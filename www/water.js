'use strict';
/* Water reminders: cartoon popup (app open), web notification (app in background),
   native local notifications (Android APK via Capacitor). */
const LN = (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) ? Capacitor.Plugins.LocalNotifications : null;
let lastShown = 0, popupTimer;

const toMin = (hhmm) => { const [h, m] = (hhmm || '00:00').split(':').map(Number); return h * 60 + m; };
function dayAt(minutes, base = new Date()) { const d = new Date(base); d.setHours(0, 0, 0, 0); return d.getTime() + minutes * 60000; }
function reminderWindow(base = new Date()) {
  const w = toMin(S.profile.wake); let b = toMin(S.profile.bed); if (b <= w) b += 1440;
  return { start: dayAt(w, base), end: dayAt(b, base), w, b };
}
function reminderInterval() {
  const { w, b } = reminderWindow();
  const glass = S.profile.glass || 250, n = Math.max(1, Math.ceil(S.profile.waterGoal / glass));
  return Math.min(180, Math.max(45, Math.round((b - w) / n))); // minutes
}
function reminderDue(now = Date.now()) {
  const { start } = reminderWindow(new Date(now));
  const drinks = S.water.filter((x) => keyOfTs(x.ts) === dayKey(new Date(now))).map((x) => x.ts);
  const last = Math.max(start, ...drinks, lastShown);
  return last + reminderInterval() * 60000;
}
function reminderActive(now = Date.now()) {
  const { start, end } = reminderWindow(new Date(now));
  return S.profile.remindOn && now >= start && now <= end && waterToday() < S.profile.waterGoal;
}

const MSGS = {
  en: ['Hey {n}! Time for a glass of water 💧', "{n}, your body says: water please! 🥤", 'Quick sip break, {n}? 💧'],
  ta: ['{n}, ஒரு கிளாஸ் தண்ணீர் குடிக்கலாமா? 💧', '{n}, தண்ணீர் குடிக்க நேரம்! 🥤', '{n}, கொஞ்சம் தண்ணீர் குடியுங்கள் 💧'],
};
const remindMsg = () => { const l = MSGS[LANG] || MSGS.en; return l[Math.floor(Math.random() * l.length)].replace('{n}', S.profile.name || ''); };

/* ---------- popup ---------- */
function showReminder(msg) { lastShown = Date.now(); ui.popup = { mode: 'ask', msg: msg || remindMsg() }; render(); }
function closeReminder() { clearTimeout(popupTimer); ui.popup = null; render(); }
function reminderDrank() {
  addWater(S.profile.glass || 250);
  ui.popup = { mode: 'cheer', msg: t('popCheer', { ml: S.profile.glass || 250 }) };
  render(); clearTimeout(popupTimer); popupTimer = setTimeout(closeReminder, 2200);
}
function reminderSnooze() { lastShown = Date.now() - reminderInterval() * 60000 + (S.profile.snooze || 15) * 60000; closeReminder(); }

function popupView() {
  const p = ui.popup, kind = p.kind || 'water';
  const face = p.mode === 'cheer' || kind === 'focus' ? 'cheer' : kind === 'med' ? 'happy' : 'thirsty';
  let meta = null, btns = null;
  if (kind === 'water') {
    const w = waterToday(), goal = S.profile.waterGoal, left = Math.max(0, Math.ceil((goal - w) / (S.profile.glass || 250)));
    meta = `${(w / 1000).toFixed(2)} / ${(goal / 1000).toFixed(1)} L · ${t('popLeft', { n: left })}`;
    if (p.mode === 'ask') btns = [h('button', { class: 'water', onclick: reminderDrank }, t('popDrank')), h('button', { class: 'secondary', onclick: reminderSnooze }, t('popSnooze', { m: S.profile.snooze || 15 }))];
  } else if (kind === 'med' && p.mode === 'ask') {
    btns = [h('button', { class: 'water', onclick: () => medTaken(p.key) }, '✔ ' + t('medPopTaken')), h('button', { class: 'secondary', onclick: () => medSnooze(p.key) }, t('popSnooze', { m: S.profile.snooze || 15 }))];
  } else if (kind === 'focus') {
    btns = [p.brk ? h('button', { class: 'water', onclick: () => { ui.popup = null; startFocus('break', 5, ''); } }, t('focusBreakStart')) : null, h('button', { class: 'secondary', onclick: closeReminder }, t('close'))];
  }
  return h('div', { class: 'overlay popup' }, h('div', { class: 'bubble' }, p.msg), h('div', { class: 'halo' }, h('div', { class: 'mas' }, avatar(170, face))),
    meta ? h('div', { class: 'pmeta' }, meta) : null, btns ? h('div', { class: 'row', style: 'justify-content:center' }, btns) : null);
}

/* ---------- notifications ---------- */
async function webNotify(msg) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    lastShown = Date.now();
    reg.showNotification('💧 ' + t('app'), { body: msg || remindMsg(), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'water',
      actions: [{ action: 'drank', title: t('popDrankShort') }, { action: 'snooze', title: t('popSnoozeShort') }] });
  } catch (_) { /* ignore */ }
}
async function askNotifyPermission() {
  if (LN) { const r = await LN.requestPermissions(); nativeSchedule(); return r.display; }
  if ('Notification' in window) { const r = await Notification.requestPermission(); render(); return r; }
}
function notifyState() {
  if (LN) return 'native';
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

let nsTimer;
function scheduleNativeSoon() { if (LN) { clearTimeout(nsTimer); nsTimer = setTimeout(nativeSchedule, 4000); } }
async function nativeSchedule() {
  if (!LN) return;
  try {
    const pend = await LN.getPending();
    if (pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map((n) => ({ id: n.id })) });
    const perm = await LN.checkPermissions();
    if (perm.display !== 'granted') return;
    await LN.registerActionTypes({ types: [{ id: 'WATER', actions: [
      { id: 'drank', title: t('popDrankShort'), foreground: true }, { id: 'snooze', title: t('popSnoozeShort'), foreground: true }] }] });
    const iv = reminderInterval(), now = Date.now(), items = [];
    for (let d = 0; d < 3; d++) {
      const base = new Date(now + d * 86400000), { start, end } = reminderWindow(base);
      if (!S.profile.remindOn || (d === 0 && waterToday() >= S.profile.waterGoal)) continue;
      for (let k = 1; start + k * iv * 60000 <= end; k++) {
        const at = start + k * iv * 60000;
        if (at > now + 60000) items.push({ id: d * 100 + k, title: '💧 ' + t('app'), body: remindMsg(), schedule: { at: new Date(at), allowWhileIdle: true }, actionTypeId: 'WATER' });
      }
    }
    medReminders().forEach((m) => items.push({ id: m.id, title: m.title, body: m.body, schedule: { at: m.at, allowWhileIdle: true } }));
    const rv = reviewReminder(); if (rv) items.push({ id: rv.id, title: rv.title, body: rv.body, schedule: { at: rv.at, allowWhileIdle: true } });
    billReminders().forEach((b) => items.push({ id: b.id, title: b.title, body: b.body, schedule: { at: b.at, allowWhileIdle: true } }));
    if (items.length) await LN.schedule({ notifications: items });
  } catch (e) { console.warn('native schedule failed', e); }
}

function handleWaterAction(action) {
  if (action === 'drank') { reminderDrank(); }
  else if (action === 'snooze') { lastShown = Date.now() - reminderInterval() * 60000 + (S.profile.snooze || 15) * 60000; }
}

/* ---------- scheduler ---------- */
function reminderTick() {
  if (!S.profile.onboarded || ui.locked || ui.popup) return;
  if (medTick()) return;
  if (!reminderActive() || Date.now() < reminderDue()) return;
  if (document.visibilityState === 'visible') showReminder(); else webNotify();
}
function remindersInit() {
  setInterval(reminderTick, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { reminderTick(); scheduleNativeSoon(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'water') handleWaterAction(e.data.action); });
  const act = new URLSearchParams(location.search).get('act');
  if (act) { history.replaceState(null, '', location.pathname); handleLaunchAct(act); }
  if (LN) LN.addListener('localNotificationActionPerformed', (e) => handleWaterAction(e.actionId));
  scheduleNativeSoon();
}

/* ---------- settings card ---------- */
function remindersCard() {
  const p = S.profile;
  const st = notifyState();
  const sel = (key, vals, unit) => h('select', { onchange: (e) => mutate(() => { p[key] = parseInt(e.target.value, 10); scheduleNativeSoon(); }) },
    vals.map((v) => h('option', { value: v, selected: p[key] === v }, `${v} ${unit}`)));
  return h('div', { class: 'card stack' }, h('h3', null, '💧 ' + t('remind')),
    h('label', { class: 'tk' }, h('input', { type: 'checkbox', checked: !!p.remindOn, onchange: (e) => mutate(() => { p.remindOn = e.target.checked; scheduleNativeSoon(); }) }), t('remindOn')),
    h('label', { class: 'fld' }, h('span', null, t('glassSize')), sel('glass', [150, 200, 250, 300, 500], 'ml')),
    h('label', { class: 'fld' }, h('span', null, t('snoozeLen')), sel('snooze', [10, 15, 30], t('min'))),
    h('p', { class: 'muted' }, t('remindEvery', { m: reminderInterval(), a: p.wake, b: p.bed })),
    st === 'default' || st === 'native' ? h('button', { class: 'secondary', onclick: askNotifyPermission }, '🔔 ' + t('enableNotif')) : null,
    st === 'granted' ? h('div', { class: 'ok' }, '🔔 ' + t('notifOn')) : null,
    st === 'denied' ? h('div', { class: 'err' }, t('notifDenied')) : null,
    h('p', { class: 'muted' }, LN ? t('notifNative') : t('notifWeb')),
    h('button', { onclick: () => showReminder() }, '▶ ' + t('testReminder')));
}
