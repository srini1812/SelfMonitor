'use strict';
/* Google Drive sync (hidden appDataFolder). Offline-first: local data is the source of truth,
   Drive holds one JSON snapshot that is merged record-by-record (last edit wins, deletes tracked). */
const SYNC_FILE = 'naalplan-data.json';
const SYNC_SCOPE = 'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.email';
const SYNC_COLS = ['expenses', 'tasks', 'water', 'habits'];
const SYNC = { connected: false, email: '', auto: true, last: 0, busy: false, err: '' };

/* ---------- change tracking (stamps `u` on edited records, tombstones for deletes) ---------- */
const snap = new Map();
const rj = (o) => { const { u, ...r } = o; return JSON.stringify(r); };
const pj = (p) => { const { pinHash, pinSalt, ...r } = p; return JSON.stringify(r); };

function initSnap() {
  snap.clear();
  S.del = S.del || {}; S.profileU = S.profileU || 0;
  SYNC_COLS.forEach((c) => S[c].forEach((r) => { if (r.u == null) r.u = 0; snap.set(c + ':' + r.id, rj(r)); }));
  Object.keys(S.days).forEach((k) => { const d = S.days[k]; if (d.u == null) d.u = 0; snap.set('day:' + k, rj(d)); });
  snap.set('profile', pj(S.profile));
}

function stamp() {
  const now = Date.now(), seen = new Set();
  const check = (key, obj) => { seen.add(key); const j = rj(obj); if (snap.get(key) !== j) { obj.u = now; snap.set(key, j); delete S.del[key]; } };
  SYNC_COLS.forEach((c) => S[c].forEach((r) => check(c + ':' + r.id, r)));
  Object.keys(S.days).forEach((k) => check('day:' + k, S.days[k]));
  for (const k of [...snap.keys()]) {
    if (k === 'profile' || seen.has(k) || k.startsWith('day:')) continue;
    S.del[k] = now; snap.delete(k);
  }
  const pjs = pj(S.profile);
  if (snap.get('profile') !== pjs) { S.profileU = now; snap.set('profile', pjs); }
}

/* ---------- merge (pure) ---------- */
function mergeData(L, R) {
  const out = JSON.parse(JSON.stringify(L));
  const del = Object.assign({}, R.del || {});
  for (const k in (L.del || {})) del[k] = Math.max(del[k] || 0, L.del[k]);
  out.del = del;
  SYNC_COLS.forEach((c) => {
    const m = new Map();
    [...(L[c] || []), ...(R[c] || [])].forEach((r) => { const cur = m.get(r.id); if (!cur || (r.u || 0) > (cur.u || 0)) m.set(r.id, r); });
    out[c] = [...m.values()].filter((r) => !(del[c + ':' + r.id] >= (r.u || 0) && del[c + ':' + r.id]));
  });
  out.days = {};
  new Set([...Object.keys(L.days || {}), ...Object.keys(R.days || {})]).forEach((k) => {
    const a = (L.days || {})[k], b = (R.days || {})[k];
    out.days[k] = !a ? b : !b ? a : ((b.u || 0) > (a.u || 0) ? b : a);
  });
  if ((R.profileU || 0) > (L.profileU || 0)) out.profile = Object.assign({}, R.profile, { pinHash: L.profile.pinHash, pinSalt: L.profile.pinSalt });
  out.profileU = Math.max(L.profileU || 0, R.profileU || 0);
  return out;
}

/* ---------- Google auth (Google Identity Services token flow) ---------- */
let gsiPromise, tokClient, tok = null;
const loadGSI = () => gsiPromise || (gsiPromise = new Promise((res, rej) => {
  if (window.google && google.accounts && google.accounts.oauth2) return res();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = res; s.onerror = () => { gsiPromise = null; rej(new Error('offline')); };
  document.head.append(s);
}));

async function getToken(prompt) {
  if (tok && tok.exp > Date.now()) return tok.v;
  await loadGSI();
  return new Promise((res, rej) => {
    tokClient = tokClient || google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: SYNC_SCOPE, callback: () => {} });
    tokClient.callback = (r) => {
      if (r.error) return rej(new Error(r.error));
      tok = { v: r.access_token, exp: Date.now() + (Number(r.expires_in) - 60) * 1000 };
      res(tok.v);
    };
    tokClient.error_callback = (e) => rej(new Error((e && e.type) || 'popup'));
    tokClient.requestAccessToken({ prompt });
  });
}

async function gapi(url, opt = {}, prompt = '') {
  const t = await getToken(prompt);
  const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + t }, opt.headers || {}) }));
  if (r.status === 401) { tok = null; throw new Error('auth'); }
  if (!r.ok) throw new Error('http ' + r.status);
  return r;
}

async function driveFind() {
  const q = encodeURIComponent(`name='${SYNC_FILE}'`);
  const r = await gapi(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)`);
  return ((await r.json()).files || [])[0] || null;
}
async function driveDownload(id) { return (await gapi(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json(); }
async function driveUpload(id, body) {
  const json = JSON.stringify(body);
  if (id) return gapi(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: json });
  const b = 'naalplan' + Date.now();
  const multi = `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name: SYNC_FILE, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${b}--`;
  return gapi('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: multi });
}

/* ---------- public API ---------- */
const saveSync = () => DB.set('sync', { connected: SYNC.connected, email: SYNC.email, auto: SYNC.auto, last: SYNC.last }).catch(() => {});

async function syncNow(prompt = '') {
  if (!SYNC.connected || SYNC.busy || !GOOGLE_CLIENT_ID) return false;
  SYNC.busy = true; SYNC.err = ''; render();
  try {
    stamp();
    const file = await driveFind();
    let merged = S;
    if (file) {
      const remote = await driveDownload(file.id);
      if (remote && remote.data && remote.data.profile) merged = mergeData(S, remote.data);
    }
    S = merged; LANG = S.profile.lang || LANG; initSnap();
    await DB.set('state', S);
    await driveUpload(file && file.id, { v: 1, updatedAt: Date.now(), data: S });
    SYNC.last = Date.now(); saveSync();
    return true;
  } catch (e) {
    SYNC.err = e.message === 'auth' || /popup|access_denied|immediate/.test(e.message) ? 'reauth' : e.message === 'offline' ? 'offline' : 'fail';
    return false;
  } finally { SYNC.busy = false; render(); }
}

async function connectDrive() {
  if (!GOOGLE_CLIENT_ID) return false;
  try {
    await getToken('consent');
    const u = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + tok.v } })).json();
    SYNC.connected = true; SYNC.email = u.email || ''; saveSync();
    return await syncNow();
  } catch (e) { SYNC.err = 'fail'; render(); return false; }
}

function disconnectDrive() {
  try { if (tok && window.google) google.accounts.oauth2.revoke(tok.v, () => {}); } catch (_) { /* ignore */ }
  tok = null; Object.assign(SYNC, { connected: false, email: '', last: 0, err: '' }); saveSync(); render();
}

let syncTimer;
function scheduleSync() {
  clearTimeout(syncTimer);
  if (SYNC.connected && SYNC.auto && navigator.onLine) syncTimer = setTimeout(() => syncNow(), 8000);
}

async function syncBoot() {
  try { Object.assign(SYNC, (await DB.get('sync')) || {}); } catch (_) { /* ignore */ }
  SYNC.busy = false;
  if (SYNC.connected && SYNC.auto) setTimeout(() => syncNow(), 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && SYNC.connected && SYNC.auto) scheduleSync(); });
  addEventListener('online', scheduleSync);
}
