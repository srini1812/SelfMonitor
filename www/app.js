'use strict';

/* ---------- storage ---------- */
const KEY = 'selfmonitor:v1';
const MOODS = ['😞', '😕', '😐', '🙂', '😄'];

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.days && d.habits && d.log) return d;
  } catch (_) { /* fall through */ }
  return { days: {}, habits: ['Exercise', 'Read', 'Drink water'], log: [] };
}
let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

const $ = (id) => document.getElementById(id);
const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => (state.days[dayKey()] ||= { mood: 0, sleep: '', habits: {}, note: '' });

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach((k) => n.append(k));
  return n;
}

/* ---------- tabs ---------- */
document.querySelectorAll('nav button').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('nav button, .tab').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    $('tab-' + b.dataset.tab).classList.add('active');
    if (b.dataset.tab === 'trends') renderTrends();
    if (b.dataset.tab === 'device') renderDevice();
  })
);

/* ---------- today ---------- */
function renderToday() {
  const t = today();
  $('todayLabel').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  const moods = $('moods');
  moods.replaceChildren(...MOODS.map((m, i) =>
    el('button', {
      textContent: m, type: 'button', ariaLabel: `Mood ${i + 1} of 5`,
      className: t.mood === i + 1 ? 'sel' : '',
      onclick: () => { t.mood = t.mood === i + 1 ? 0 : i + 1; save(); renderToday(); },
    })
  ));

  $('sleep').value = t.sleep;
  $('note').value = t.note;

  $('habits').replaceChildren(...state.habits.map((h) => {
    const cb = el('input', { type: 'checkbox', checked: !!t.habits[h] });
    cb.addEventListener('change', () => { t.habits[h] = cb.checked; save(); });
    const del = el('button', { className: 'del', textContent: '✕', type: 'button', ariaLabel: 'Delete habit ' + h });
    del.addEventListener('click', () => {
      if (!confirm(`Delete habit "${h}"?`)) return;
      state.habits = state.habits.filter((x) => x !== h); save(); renderToday();
    });
    return el('li', {}, el('label', {}, cb, h), del);
  }));
}

$('sleep').addEventListener('input', (e) => { today().sleep = e.target.value; save(); });
$('note').addEventListener('input', (e) => { today().note = e.target.value; save(); });
$('habitForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('newHabit').value.trim();
  if (v && !state.habits.includes(v)) { state.habits.push(v); save(); renderToday(); }
  $('newHabit').value = '';
});

/* ---------- trends ---------- */
function lastDays(n) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (n - 1 - i));
    return { d, k: dayKey(d) };
  });
}

function bars(container, values, max) {
  container.replaceChildren(...values.map(({ label, v }) => {
    const bar = el('div', { className: 'bar' + (v ? '' : ' empty') }, el('span', { textContent: label }));
    bar.style.height = v ? Math.max(4, (v / max) * 100) + '%' : '2px';
    bar.title = v ? String(v) : 'no data';
    return bar;
  }));
}

function renderTrends() {
  const days = lastDays(14);
  bars($('moodChart'), days.map(({ d, k }) => ({ label: d.getDate(), v: (state.days[k] || {}).mood || 0 })), 5);
  bars($('sleepChart'), days.map(({ d, k }) => ({ label: d.getDate(), v: Number((state.days[k] || {}).sleep) || 0 })), 12);

  $('streaks').replaceChildren(...state.habits.map((h) => {
    let streak = 0;
    const d = new Date();
    if (!(state.days[dayKey(d)] || { habits: {} }).habits[h]) d.setDate(d.getDate() - 1); // today not done yet
    while ((state.days[dayKey(d)] || { habits: {} }).habits[h]) { streak++; d.setDate(d.getDate() - 1); }
    return el('li', {}, h, el('strong', { textContent: streak ? `🔥 ${streak} day${streak > 1 ? 's' : ''}` : '–' }));
  }));
}

/* ---------- log ---------- */
function renderLog() {
  const items = [...state.log].sort((a, b) => b.ts - a.ts);
  $('logList').replaceChildren(...items.map((it) => {
    const del = el('button', { className: 'del', textContent: '✕', type: 'button', ariaLabel: 'Delete entry' });
    del.addEventListener('click', () => { state.log = state.log.filter((x) => x.id !== it.id); save(); renderLog(); });
    const when = new Date(it.ts).toLocaleDateString();
    return el('li', {}, el('span', {}, `${it.type === 'expense' ? '💸' : '❤️'} ${it.label} `, el('span', { className: 'muted', textContent: when })),
      el('span', {}, el('strong', { textContent: String(it.value) }), del));
  }));
  const spent = state.log.filter((x) => x.type === 'expense').reduce((s, x) => s + x.value, 0);
  $('logTotal').textContent = state.log.length ? `· spent ${Math.round(spent * 100) / 100}` : '· none yet';
}

$('logForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const value = parseFloat($('logValue').value);
  if (!Number.isFinite(value)) return;
  state.log.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    type: $('logType').value, label: $('logLabel').value.trim(), value, ts: Date.now() });
  save(); e.target.reset(); renderLog();
});

function download(name, text, mime) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('exportJson').addEventListener('click', () => download('selfmonitor.json', JSON.stringify(state, null, 2), 'application/json'));
$('exportCsv').addEventListener('click', () => {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [['date', 'type', 'label', 'value'], ...state.log.map((x) => [new Date(x.ts).toISOString(), x.type, x.label, x.value])];
  download('selfmonitor-log.csv', rows.map((r) => r.map(q).join(',')).join('\n'), 'text/csv');
});

/* ---------- device ---------- */
let battery = null;
if (navigator.getBattery) {
  navigator.getBattery().then((b) => {
    battery = b;
    ['levelchange', 'chargingchange'].forEach((ev) => b.addEventListener(ev, renderDevice));
    renderDevice();
  }).catch(() => {});
}
const conn = navigator.connection;
if (conn) conn.addEventListener('change', renderDevice);
['online', 'offline'].forEach((ev) => addEventListener(ev, renderDevice));

async function renderDevice() {
  const rows = [
    ['Online', navigator.onLine ? 'Yes' : 'No'],
    ['Battery', battery ? `${Math.round(battery.level * 100)}%${battery.charging ? ' (charging)' : ''}` : 'Not available'],
    ['Network', conn ? `${conn.effectiveType || '?'}${conn.downlink ? ` · ${conn.downlink} Mbps` : ''}` : 'Not available'],
    ['Memory', navigator.deviceMemory ? `~${navigator.deviceMemory} GB` : 'Not available'],
    ['CPU cores', navigator.hardwareConcurrency || 'Not available'],
    ['Screen', `${screen.width}×${screen.height} @${devicePixelRatio}x`],
    ['Language', navigator.language],
  ];
  if (navigator.storage && navigator.storage.estimate) {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    rows.push(['App storage', `${(usage / 1048576).toFixed(1)} MB of ${(quota / 1073741824).toFixed(1)} GB`]);
  }
  $('deviceInfo').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: String(v) })]));
}

/* ---------- PWA: install + service worker ---------- */
let deferredPrompt;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e; $('installBtn').hidden = false;
});
$('installBtn').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt(); await deferredPrompt.userChoice;
  deferredPrompt = null; $('installBtn').hidden = true;
});
addEventListener('appinstalled', () => { $('installBtn').hidden = true; });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

renderToday(); renderLog(); renderDevice();
