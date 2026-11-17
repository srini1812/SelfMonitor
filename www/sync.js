'use strict';
/* Cloud sync via Supabase (open source, free tier). Offline-first: local data is the source of truth.
   The cloud holds one private JSON snapshot per user (row-level security) that is merged
   record-by-record (last edit wins, deletes tracked). */
const SYNC_COLS = ['expenses', 'tasks', 'water', 'habits', 'bills', 'goals', 'meds', 'focus'];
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

/* ---------- Supabase transport (plain fetch, no SDK) ---------- */
const CLOUD_ON = !!(SUPABASE_URL && SUPABASE_KEY);
let SES = null; // { access, refresh, exp, uid }
const sbHeaders = (extra) => Object.assign({ apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, extra);

async function sbAuth(path, body) {
  const r = await fetch(SUPABASE_URL + '/auth/v1/' + path, { method: 'POST', headers: sbHeaders(), body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) };
}
function takeSession(j) {
  SES = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000, uid: j.user.id };
  SYNC.email = j.user.email || SYNC.email;
}
function authErr(r) {
  const m = `${r.j.error_code || ''} ${r.j.msg || ''} ${r.j.error_description || ''}`;
  return /invalid_credentials|invalid login/i.test(m) ? 'creds' : /exists|already/i.test(m) ? 'exists' : /weak|at least|password/i.test(m) ? 'weak' : 'fail';
}
async function ensureSession() {
  if (SES && SES.exp > Date.now() + 30000) return;
  if (!SES || !SES.refresh) throw new Error('auth');
  const r = await sbAuth('token?grant_type=refresh_token', { refresh_token: SES.refresh });
  if (!r.ok) { if (r.status >= 400 && r.status < 500) { SES = null; throw new Error('auth'); } throw new Error('fail'); }
  takeSession(r.j); saveSync();
}
async function rest(path, opt = {}) {
  await ensureSession();
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, Object.assign({}, opt, { headers: sbHeaders(Object.assign({ Authorization: 'Bearer ' + SES.access }, opt.headers || {})) }));
  if (r.status === 401) { SES = null; throw new Error('auth'); }
  return r;
}

/* ---------- public API ---------- */
const saveSync = () => DB.set('sync', { connected: SYNC.connected, email: SYNC.email, auto: SYNC.auto, last: SYNC.last, ses: SES }).catch(() => {});

async function syncNow() {
  if (!SYNC.connected || SYNC.busy || !CLOUD_ON) return false;
  SYNC.busy = true; SYNC.err = ''; render();
  try {
    stamp();
    let done = false;
    for (let i = 0; i < 4 && !done; i++) {
      const g = await rest(`snapshots?select=data,version&user_id=eq.${SES.uid}`);
      if (!g.ok) throw new Error('fail');
      const row = (await g.json())[0];
      if (row && row.data && row.data.profile) { S = mergeData(S, row.data); LANG = S.profile.lang || LANG; initSnap(); }
      await DB.set('state', S);
      if (row) {
        // optimistic concurrency: only update if nobody else wrote since we read
        const u = await rest(`snapshots?user_id=eq.${SES.uid}&version=eq.${row.version}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ data: S, version: row.version + 1 }) });
        if (!u.ok) throw new Error('fail');
        done = (await u.json()).length > 0;
      } else {
        const c = await rest('snapshots', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: SES.uid, data: S, version: 1 }) });
        if (!c.ok && c.status !== 409) throw new Error('fail');
        done = c.ok;
      }
    }
    if (!done) throw new Error('fail');
    SYNC.last = Date.now(); saveSync();
    return true;
  } catch (e) {
    SYNC.err = e.message === 'auth' ? 'reauth' : e instanceof TypeError ? 'offline' : 'fail';
    return false;
  } finally { SYNC.busy = false; render(); }
}

// Returns 'ok' | 'confirm' | 'creds' | 'exists' | 'weak' | 'offline' | 'fail' | 'reauth'
async function cloudSignIn(email, password, create) {
  if (!CLOUD_ON) return 'fail';
  try {
    const r = create ? await sbAuth('signup', { email, password }) : await sbAuth('token?grant_type=password', { email, password });
    if (!r.ok) return authErr(r);
    if (!r.j.access_token) return 'confirm'; // project requires email confirmation first
    takeSession(r.j); SYNC.connected = true; saveSync();
    await syncNow();
    return SYNC.err || 'ok';
  } catch (e) { return 'offline'; }
}

async function cloudSignOut() {
  try { if (SES) await fetch(SUPABASE_URL + '/auth/v1/logout', { method: 'POST', headers: sbHeaders({ Authorization: 'Bearer ' + SES.access }) }); } catch (_) { /* ignore */ }
  SES = null; Object.assign(SYNC, { connected: false, email: '', last: 0, err: '' }); saveSync(); render();
}

let syncTimer;
function scheduleSync() {
  clearTimeout(syncTimer);
  if (SYNC.connected && SYNC.auto && navigator.onLine) syncTimer = setTimeout(() => syncNow(), 8000);
}

async function syncBoot() {
  try { const d = (await DB.get('sync')) || {}; SES = d.ses || null; delete d.ses; Object.assign(SYNC, d); } catch (_) { /* ignore */ }
  SYNC.busy = false;
  if (SYNC.connected && !SES) { SYNC.connected = false; }
  if (SYNC.connected && SYNC.auto) setTimeout(() => syncNow(), 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && SYNC.connected && SYNC.auto) scheduleSync(); });
  addEventListener('online', scheduleSync);
}
