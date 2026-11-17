'use strict';
// Vector cartoon avatar with expressions. Later phases fill options from the user's photo (AI-read traits).
function avatarSVG(o) {
  o = Object.assign({ s: '#e0a878', h: 'short', g: 1, b: 0, c: '#0ea5e9', e: 'happy', hc: '#1e293b' }, o);
  const ink = '#0f172a';
  let hair = '';
  if (o.h === 'short') hair = `<path d="M26 54c0-28 18-36 34-36s34 8 34 36c-8-15-20-19-34-19S34 39 26 54z" fill="${o.hc}" stroke="${ink}" stroke-width="3"/>`;
  if (o.h === 'long') hair = `<path d="M24 80c-6-40 10-62 36-62s42 22 36 62c-6-8-8-20-10-28-12-4-24-12-26-16-4 10-18 20-30 24-2 8-4 20-6 20z" fill="${o.hc}" stroke="${ink}" stroke-width="3"/>`;
  let eyes = `<circle cx="47" cy="58" r="5" fill="${ink}"/><circle cx="73" cy="58" r="5" fill="${ink}"/><circle cx="49" cy="56" r="1.8" fill="#fff"/><circle cx="75" cy="56" r="1.8" fill="#fff"/>`;
  let mouth = `<path d="M46 73q14 14 28 0" fill="#fff" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;
  let extra = '';
  if (o.e === 'cheer') { mouth = `<path d="M45 70q15 22 30 0z" fill="#be123c" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>`; extra = '<text x="90" y="30" font-size="16">✨</text>'; }
  if (o.e === 'sleepy') { eyes = `<path d="M41 59q6 5 12 0M67 59q6 5 12 0" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`; mouth = `<path d="M52 76h16" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`; extra = '<text x="88" y="30" font-size="16">💤</text>'; }
  if (o.e === 'thirsty') { mouth = `<ellipse cx="60" cy="76" rx="6" ry="5" fill="#be123c" stroke="${ink}" stroke-width="3"/>`; extra = '<path d="M92 40q6 10 0 14q-6-4 0-14z" fill="#38bdf8"/>'; }
  const beard = o.b ? `<path d="M30 66c4 28 18 36 30 36s26-8 30-36c-6 10-14 12-30 12S36 76 30 66z" fill="${o.hc}" opacity=".9" stroke="${ink}" stroke-width="2"/>` : '';
  const gl = o.g ? `<g fill="none" stroke="${ink}" stroke-width="2.5"><circle cx="47" cy="58" r="10"/><circle cx="73" cy="58" r="10"/><path d="M57 58h6"/></g>` : '';
  const x = o.x || '';
  const acc = x === 'cap' ? `<path d="M25 46c2-22 18-30 35-30s33 8 35 30z" fill="#e11d48" stroke="${ink}" stroke-width="3"/><rect x="16" y="43" width="52" height="8" rx="4" fill="#be123c" stroke="${ink}" stroke-width="3"/>`
    : x === 'headband' ? `<path d="M27 40q33-15 66 0" stroke="#f59e0b" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M27 40q33-15 66 0" stroke="${ink}" stroke-width="1.5" fill="none"/>`
    : x === 'crown' ? `<path d="M33 26l7-18 12 12 8-16 8 16 12-12 7 18z" fill="#facc15" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>` : '';
  const shades = x === 'shades' ? `<g fill="${ink}"><rect x="35" y="51" width="24" height="15" rx="6"/><rect x="61" y="51" width="24" height="15" rx="6"/><rect x="57" y="54" width="6" height="3"/></g>` : '';
  const cheeks = o.e === 'happy' ? '<circle cx="38" cy="70" r="5" fill="#fda4af" opacity=".7"/><circle cx="82" cy="70" r="5" fill="#fda4af" opacity=".7"/>' : '';
  return `<svg viewBox="0 0 120 140" width="100%" height="100%" aria-hidden="true"><ellipse cx="60" cy="133" rx="30" ry="5" fill="#0002"/><path d="M30 130c0-26 14-38 30-38s30 12 30 38z" fill="${o.c}"/><circle cx="60" cy="56" r="34" fill="${o.s}" stroke="${ink}" stroke-width="3"/>${beard}${hair}${acc}${eyes}${shades ? '' : gl}${shades}${cheeks}${mouth}${extra}<rect x="86" y="96" width="20" height="28" rx="4" fill="#bae6fd" stroke="${ink}" stroke-width="3"/><rect x="88" y="107" width="16" height="15" fill="#38bdf8"/></svg>`;
}
