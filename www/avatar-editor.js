'use strict';
/* Avatar editor. The photo is only used in memory to pick colours (tap skin / hair / shirt); it is never stored or uploaded. */
const AV_SKIN = ['#fcd9b6', '#e0a878', '#c68642', '#8d5524', '#5c3a1e'];
const AV_HAIR = ['#1e293b', '#4b2e1a', '#7a4a2a', '#c9a227', '#9ca3af', '#b91c1c'];
const AV_SHIRT = ['#0ea5e9', '#7c3aed', '#e11d48', '#16a34a', '#f59e0b', '#0f766e'];

const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

let avCanvas = null, avTarget = 's';
function avReset() { if (avCanvas) { avCanvas.width = 1; avCanvas.height = 1; avCanvas.hidden = true; } avTarget = 's'; } // wipe photo pixels
function setAvatar(patch) { mutate(() => { S.profile.avatar = Object.assign({}, S.profile.avatar, patch); }); }

function viewAvatar() {
  const a = S.profile.avatar;
  const swatches = (key, list) => h('div', { class: 'row wrap-s' }, list.map((c) =>
    h('button', { type: 'button', class: 'sw' + (a[key] === c ? ' sel' : ''), style: `background:${c}`, 'aria-label': c, onclick: () => setAvatar({ [key]: c }) })));
  const opt = (label, on, fn) => h('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), onclick: fn }, label);

  if (!avCanvas) {
    avCanvas = h('canvas', { class: 'photo', width: 1, height: 1, hidden: true });
    avCanvas.addEventListener('click', (ev) => {
      const r = avCanvas.getBoundingClientRect();
      const x = Math.round((ev.clientX - r.left) * (avCanvas.width / r.width)), y = Math.round((ev.clientY - r.top) * (avCanvas.height / r.height));
      const d = avCanvas.getContext('2d', { willReadFrequently: true }).getImageData(Math.max(0, x - 3), Math.max(0, y - 3), 7, 7).data;
      let R = 0, G = 0, B = 0; const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; }
      setAvatar({ [avTarget]: hex(R / n, G / n, B / n) });
    });
  }
  const hasPhoto = !avCanvas.hidden;
  const hint = h('div', { class: 'muted' }, t(hasPhoto ? 'avTap' : 'avPhotoHint'));
  const targetBar = h('div', { class: 'chips', hidden: !hasPhoto }, [['s', 'avSkin'], ['hc', 'avHair'], ['c', 'avShirt']].map(([k, l]) =>
    h('button', { type: 'button', class: 'chip' + (k === avTarget ? ' on' : ''), onclick: (e) => { avTarget = k; [...targetBar.children].forEach((c) => c.classList.remove('on')); e.currentTarget.classList.add('on'); } }, t(l))));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 320 / bmp.width);
      avCanvas.width = Math.round(bmp.width * k); avCanvas.height = Math.round(bmp.height * k);
      avCanvas.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, avCanvas.width, avCanvas.height);
      avCanvas.hidden = false; render();
    } catch (_) { hint.textContent = t('importBad'); }
    e.target.value = '';
  } });

  const prev = h('div', { class: 'row', style: 'justify-content:center;gap:10px' },
    ['happy', 'cheer', 'sleepy', 'thirsty'].map((e) => h('div', { class: 'center' }, avatar(e === 'happy' ? 96 : 64, e), h('div', { class: 'muted' }, t('ex_' + e)))));
  return h('div', null,
    h('div', { class: 'card' }, prev),
    h('div', { class: 'card stack' }, h('h3', null, '📷 ' + t('avFromPhoto')), hint,
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => file.click() }, t('avUpload')), hasPhoto ? h('button', { type: 'button', class: 'secondary', onclick: () => aiDetectAvatar(avCanvas) }, t('avDetect')) : null, hasPhoto ? h('button', { type: 'button', class: 'secondary', onclick: () => { avReset(); render(); } }, t('del')) : null), file, targetBar, avCanvas,
      h('p', { class: 'muted' }, t('avPrivacy'))),
    h('div', { class: 'card stack' }, h('h3', null, t('avCustom')),
      h('div', { class: 'muted' }, t('avSkin')), swatches('s', AV_SKIN),
      h('div', { class: 'muted' }, t('avHair')), swatches('hc', AV_HAIR),
      h('div', { class: 'row wrap-s' }, [['short', 'avShort'], ['long', 'avLong'], ['none', 'avNone']].map(([v, l]) => opt(t(l), a.h === v, () => setAvatar({ h: v })))),
      h('div', { class: 'row wrap-s' }, opt('👓 ' + t('avGlasses'), !!a.g, () => setAvatar({ g: a.g ? 0 : 1 })), opt('🧔 ' + t('avBeard'), !!a.b, () => setAvatar({ b: a.b ? 0 : 1 }))),
      h('div', { class: 'muted' }, t('avShirt')), swatches('c', AV_SHIRT)),
    outfitsCard());
}
