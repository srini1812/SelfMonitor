'use strict';
/* Budget planner (numbers computed by code, AI only explains), EMI & bills calendar. */
const CAT_ENV = { emi: 'emi', food: 'ess', bills: 'ess', travel: 'ess', medical: 'ess', family: 'fam', shopping: 'want', fun: 'want', other: 'want' };
const ENV_COLOR = { emi: '#ef4444', ess: '#f59e0b', sav: '#16a34a', want: '#7c3aed', fam: '#0ea5e9', buf: '#64748b' };
const round100 = (n) => Math.round(n / 100) * 100;

/* ---------- bills / EMI helpers ---------- */
function monthsBetween(a, b) { const [ay, am] = a.split('-').map(Number), [by, bm] = b.split('-').map(Number); return (by - ay) * 12 + (bm - am); }
function billLeft(b) { return b.type === 'emi' && b.monthsLeft != null ? Math.max(0, b.monthsLeft - monthsBetween(b.asOf || monthKey(), monthKey())) : null; }
const billActive = (b) => b.type !== 'emi' || b.monthsLeft == null || billLeft(b) > 0;
function dueOn(b, base = new Date()) { const dim = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate(); return new Date(base.getFullYear(), base.getMonth(), Math.min(b.dueDay || 1, dim)); }
function daysUntil(d, now = new Date()) { const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()); return Math.round((d - a) / 86400000); }
// a bill added after its due day has already passed this month starts as handled (no false "overdue")
const initialPaid = (day) => (day < new Date().getDate() ? { [monthKey()]: true } : {});
const billPaid = (b) => !!(b.paid || {})[monthKey()];
function dueWhen(n) { return n < 0 ? t('overdue') : n === 0 ? t('dueToday') : n === 1 ? t('dueTom') : t('dueIn', { n }); }

function markBillPaid(b) {
  mutate(() => {
    b.paid = Object.assign({}, b.paid, { [monthKey()]: true });
    S.expenses.push({ id: uid(), amt: b.amt, cat: b.type === 'emi' ? 'emi' : 'bills', note: b.name, ts: Date.now() });
  });
}

/* reminders for native notifications: 2 days before and on the day, 9:00 */
function billReminders(now = Date.now()) {
  const out = [];
  S.bills.filter(billActive).forEach((b, i) => {
    for (let m = 0; m < 2; m++) {
      const base = new Date(new Date(now).getFullYear(), new Date(now).getMonth() + m, 1), due = dueOn(b, base);
      if (m === 0 && billPaid(b)) continue;
      [2, 0].forEach((before, k) => {
        const at = new Date(due.getFullYear(), due.getMonth(), due.getDate() - before, 9, 0).getTime();
        if (at > now + 60000 && at < now + 7 * 86400000)
          out.push({ id: 1000 + i * 10 + m * 2 + k, at: new Date(at), title: '⏰ ' + b.name, body: `${inr(b.amt)} · ${before ? t('dueIn', { n: before }) : t('dueToday')}` });
      });
    }
  });
  return out;
}

/* ---------- plan computation (pure) ---------- */
function computePlan(bp, emis) {
  const income = +bp.income || 0, emi = emis.reduce((s, e) => s + e.amt, 0);
  const ess = (+bp.rent || 0) + (+bp.groc || 0) + (+bp.bills || 0) + (+bp.transport || 0), fam = +bp.family || 0;
  const fixed = emi + ess + fam, left = income - fixed;
  const o = { income, emi, ess, fam, fixed, left, ratio: income ? emi / income : 0, sav: 0, want: 0, buf: 0 };
  if (left < 0) o.deficit = -left;
  else {
    o.sav = Math.min(+bp.savings || round100(income * 0.2), left);
    const rest = left - o.sav; o.want = Math.min(round100(rest * 0.6), rest); o.buf = rest - o.want;
  }
  o.status = o.ratio <= 0.4 ? 'healthy' : o.ratio <= 0.55 ? 'caution' : 'high';
  o.emTarget = fixed * 6; o.emHave = +bp.emerg || 0;
  const gap = Math.max(0, o.emTarget - o.emHave);
  o.emScen = o.sav > 0 && gap > 0 ? [0.5, 1].map((f) => { const x = round100(o.sav * f) || 100; return { x, n: Math.ceil(gap / x) }; }) : [];
  return o;
}
const activeEmis = () => S.bills.filter((b) => b.type === 'emi' && billActive(b));
const planNumbers = () => (S.profile.budgetPlan && S.profile.budgetPlan.done) ? computePlan(S.profile.budgetPlan, activeEmis()) : null;

/* ---------- views ---------- */
function numField(label, get, set, ph) {
  return h('label', { class: 'fld' }, h('span', null, label), h('input', { type: 'number', min: '0', inputmode: 'numeric', value: get() || '', placeholder: ph || '0', oninput: (e) => set(parseFloat(e.target.value) || 0) }));
}

function viewWizard() {
  const bw = ui.bw || (ui.bw = { step: 1, d: Object.assign({}, S.profile.budgetPlan || {}) });
  const d = bw.d, N = 6;
  const go = (s) => { bw.step = s; render(); };
  let body;
  if (bw.step === 1) body = numField('₹', () => d.income, (v) => { d.income = v; });
  if (bw.step === 2) {
    const nm = h('input', { placeholder: t('emiName') }), am = h('input', { type: 'number', placeholder: t('emiAmt'), inputmode: 'numeric' });
    const lf = h('input', { type: 'number', placeholder: t('emiLeft'), inputmode: 'numeric' }), dd = h('input', { type: 'number', min: '1', max: '31', placeholder: t('emiDue'), inputmode: 'numeric' });
    const emis = S.bills.filter((b) => b.type === 'emi');
    body = h('div', { class: 'stack' },
      emis.length ? h('ul', { class: 'list' }, emis.map((b) => h('li', null, h('span', { class: 'grow' }, `🏦 ${b.name} · ${inr(b.amt)} · ${t('emiDue').split(' ')[0]} ${b.dueDay}`), h('span', { class: 'muted' }, b.monthsLeft != null ? t('endsLeft', { n: billLeft(b) }) : ''),
        h('button', { class: 'del', onclick: () => mutate(() => { S.bills = S.bills.filter((x) => x.id !== b.id); }) }, '✕')))) : h('p', { class: 'muted' }, t('bwNoEmi')),
      nm, am, h('div', { class: 'row' }, lf, dd),
      h('button', { class: 'secondary', onclick: () => { const a = parseFloat(am.value); if (!nm.value.trim() || !(a > 0)) return;
        mutate(() => S.bills.push({ id: uid(), name: nm.value.trim(), type: 'emi', amt: a, dueDay: Math.min(31, Math.max(1, parseInt(dd.value, 10) || 1)), monthsLeft: parseInt(lf.value, 10) || null, asOf: monthKey(), paid: initialPaid(Math.min(31, Math.max(1, parseInt(dd.value, 10) || 1))) })); } }, '＋ ' + t('addEmi')));
  }
  if (bw.step === 3) body = h('div', { class: 'stack' }, numField(t('bwRent'), () => d.rent, (v) => { d.rent = v; }), numField(t('bwGroc'), () => d.groc, (v) => { d.groc = v; }), numField(t('bwBills'), () => d.bills, (v) => { d.bills = v; }), numField(t('bwTransport'), () => d.transport, (v) => { d.transport = v; }));
  if (bw.step === 4) body = numField('₹', () => d.family, (v) => { d.family = v; });
  if (bw.step === 5) body = h('div', { class: 'stack' }, numField('₹', () => d.savings, (v) => { d.savings = v; }), h('p', { class: 'muted' }, t('bwHintSave')));
  if (bw.step === 6) body = numField('₹', () => d.emerg, (v) => { d.emerg = v; });
  const last = bw.step === N;
  return h('div', null,
    h('div', { class: 'card' }, h('div', { class: 'muted' }, t('bwStep', { n: bw.step, m: N })), h('div', { class: 'bar' }, h('i', { style: `width:${(bw.step / N) * 100}%;background:var(--vio)` })),
      h('div', { class: 'row', style: 'align-items:flex-start;margin:10px 0' }, avatar(48), h('div', { class: 'bubble-q' }, t('bwQ' + bw.step))), body),
    h('div', { class: 'row' }, bw.step > 1 ? h('button', { class: 'secondary', onclick: () => go(bw.step - 1) }, t('bwBack')) : null,
      h('button', { style: 'flex:1', onclick: () => {
        if (bw.step === 1 && !(d.income > 0)) return;
        if (!last) return go(bw.step + 1);
        mutate(() => { S.profile.budgetPlan = Object.assign({}, d, { done: true }); }); ui.bw = null; ui.page = 'budget'; render();
      } }, last ? t('bwFinish') : t('bwNext'))));
}

let explainText = '', explainBusy = false;
function viewBudget() {
  const p = planNumbers();
  if (!p) return h('div', { class: 'card center' }, h('p', { class: 'muted' }, t('noPlan')), h('button', { onclick: () => { ui.bw = null; ui.page = 'wizard'; render(); } }, t('startPlan')));
  const month = new Date().toLocaleDateString(LANG === 'ta' ? 'ta-IN' : 'en-IN', { month: 'long' });
  const spent = { emi: 0, ess: 0, fam: 0, want: 0 };
  monthExpenses().forEach((e) => { spent[CAT_ENV[e.cat] || 'want'] += e.amt; });
  const rows = [['emi', p.emi], ['ess', p.ess], ['sav', p.sav], ['want', p.want], ['fam', p.fam], ['buf', p.buf]];
  const ending = activeEmis().filter((b) => b.monthsLeft != null && billLeft(b) <= 12).sort((a, b) => billLeft(a) - billLeft(b))[0];
  const askAI = async () => {
    if (explainBusy) return; explainBusy = true; explainText = t('aiThinking'); render();
    const r = await callAI({ mode: 'explain', messages: [{ role: 'user', content: LANG === 'ta' ? 'என் பட்ஜெட் திட்டத்தை விளக்கு' : 'Explain my budget plan' }], context: aiContext('explain') });
    explainBusy = false; explainText = r.ok ? r.reply : aiErrText(r.error); render();
  };
  return h('div', null,
    h('div', { class: 'card' }, h('div', { class: 'muted' }, t('planFor', { m: month })), h('div', { class: 'row' }, h('b', { class: 'big grow gtext' }, `${t('income')} ${inr(p.income)}`), ring(Math.min(100, p.ratio * 100), Math.round(p.ratio * 100) + '%', 74, 9, p.status === 'healthy' ? 'gC' : 'gB')),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('b', { class: 'grow' }, t('emiLoad')), h('span', { class: p.status === 'healthy' ? 'ok' : p.status === 'caution' ? 'warn' : 'err' }, `${Math.round(p.ratio * 100)}% · ${t('st_' + p.status)}`)),
      h('div', { class: 'gauge' }, h('b', { style: `left:${Math.min(97, p.ratio * 100)}%` })), h('div', { class: 'muted' }, t('safeLimit'))),
    p.deficit ? h('div', { class: 'card err' }, t('deficit', { x: inr(p.deficit) })) : null,
    h('div', { class: 'card' }, h('h3', null, t('envelopes')), h('div', { class: 'stackbar', style: 'height:20px' }, rows.filter(([, v]) => v > 0).map(([k, v]) => h('i', { style: `width:${(v / p.income) * 100}%;background:${ENV_COLOR[k]}` }))), rows.map(([k, v]) => {
      const sp = spent[k];
      return h('div', { class: 'envr' }, h('div', { class: 'env' }, h('span', { class: 'n' }, t('env_' + k)), h('div', { class: 'bar' }, h('i', { style: `width:${p.income ? Math.min(100, (v / p.income) * 100 * 2.2) : 0}%;background:${ENV_COLOR[k]}` })), h('span', { class: 'v' }, inr(v))),
        sp !== undefined && v ? h('div', { class: 'muted', style: 'margin-left:98px' }, t('spentOf', { a: inr(sp), b: inr(v) })) : null);
    })),
    h('div', { class: 'card' }, h('h3', null, t('emFund')), h('div', { class: 'bar' }, h('i', { style: `width:${p.emTarget ? Math.min(100, (p.emHave / p.emTarget) * 100) : 0}%;background:#16a34a` })),
      h('div', { class: 'muted' }, t('emGoal', { a: inr(p.emHave), b: inr(p.emTarget) })),
      p.emHave >= p.emTarget ? h('div', { class: 'ok' }, t('emDone')) : p.emScen.map((s) => h('div', { class: 'muted' }, t('emAt', { x: inr(s.x), n: s.n })))),
    ending ? h('div', { class: 'card tip' }, '💡 ' + t('freed', { name: ending.name, n: billLeft(ending), amt: inr(ending.amt) })) : null,
    explainText ? h('div', { class: 'card tip' }, explainText) : null,
    h('p', { class: 'muted' }, t('disclaimer')),
    h('div', { class: 'row' }, h('button', { class: 'secondary', onclick: () => { ui.bw = null; ui.page = 'wizard'; render(); } }, t('editAnswers')), h('button', { style: 'background:var(--vio)', disabled: explainBusy, onclick: askAI }, t('explainAI'))));
}

function viewBills() {
  const nm = h('input', { placeholder: t('billName') }), ty = h('select', null, h('option', { value: 'emi' }, t('tEmi')), h('option', { value: 'bill' }, t('tBill')));
  const am = h('input', { type: 'number', placeholder: t('amtMonth'), inputmode: 'numeric' }), dd = h('input', { type: 'number', min: '1', max: '31', placeholder: t('dueDay'), inputmode: 'numeric' }), lf = h('input', { type: 'number', placeholder: t('monthsLeftF'), inputmode: 'numeric' });
  const list = S.bills.filter(billActive).map((b) => ({ b, d: dueOn(b), n: daysUntil(dueOn(b)) })).sort((x, y) => x.d - y.d);
  const tot = sum(list, (x) => x.b.amt), paid = sum(list.filter((x) => billPaid(x.b)), (x) => x.b.amt);
  return h('div', null,
    h('div', { class: 'card' }, h('div', { class: 'row' }, h('h3', { class: 'grow' }, t('dueThisMonth')), h('b', { class: 'big' }, inr(tot))),
      h('div', { class: 'bar' }, h('i', { style: `width:${tot ? (paid / tot) * 100 : 0}%` })), h('div', { class: 'muted' }, `${inr(paid)} ${t('paidSoFar')} · ${inr(tot - paid)} ${t('pendingT')}`)),
    subsCard(),
    h('div', { class: 'card' }, list.length ? h('ul', { class: 'list' }, list.map(({ b, d, n }) => {
      const isPaid = billPaid(b);
      return h('li', null, h('div', { class: 'dcal' }, h('small', null, d.toLocaleDateString(LANG === 'ta' ? 'ta-IN' : 'en-IN', { month: 'short' })), d.getDate()),
        h('div', { class: 'grow' }, h('b', null, `${b.type === 'emi' ? '🏦' : '💡'} ${b.name}`), h('div', { class: 'muted' }, b.type === 'emi' && b.monthsLeft != null ? t('endsLeft', { n: billLeft(b) }) : t(b.type === 'emi' ? 'tEmi' : 'tBill'))),
        h('div', { class: 'center' }, h('b', null, inr(b.amt)), isPaid ? h('div', { class: 'ok mini' }, t('paidT')) : h('button', { class: 'chip', onclick: () => markBillPaid(b) }, t('markPaid')), isPaid ? null : h('div', { class: n <= 2 ? 'warn mini' : 'muted mini' }, dueWhen(n))),
        h('button', { class: 'del', 'aria-label': t('del'), onclick: () => confirm(t('confirmDel')) && mutate(() => { S.bills = S.bills.filter((x) => x.id !== b.id); }) }, '✕'));
    })) : h('p', { class: 'muted' }, t('nothingDue'))),
    h('form', { class: 'card stack', onsubmit: (e) => { e.preventDefault(); const a = parseFloat(am.value); if (!nm.value.trim() || !(a > 0)) return;
      mutate(() => S.bills.push({ id: uid(), name: nm.value.trim(), type: ty.value, amt: a, dueDay: Math.min(31, Math.max(1, parseInt(dd.value, 10) || 1)), monthsLeft: ty.value === 'emi' ? (parseInt(lf.value, 10) || null) : null, asOf: monthKey(), paid: initialPaid(Math.min(31, Math.max(1, parseInt(dd.value, 10) || 1))) })); } },
      h('h3', null, t('addBill')), nm, ty, h('div', { class: 'row' }, am, dd), lf, h('button', null, t('add'))));
}

function homeBillsCard() {
  const soon = S.bills.filter((b) => billActive(b) && !billPaid(b)).map((b) => ({ b, n: daysUntil(dueOn(b)) })).filter((x) => x.n <= 3).sort((a, b) => a.n - b.n).slice(0, 2);
  if (!soon.length) return null;
  return h('div', { class: 'card tip', onclick: () => { ui.tab = 'money'; ui.page = 'bills'; render(); }, style: 'cursor:pointer' },
    soon.map(({ b, n }) => h('div', null, t('homeDue', { name: b.name, amt: inr(b.amt), when: dueWhen(n) }))));
}
