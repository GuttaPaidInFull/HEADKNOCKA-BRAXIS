// Braxis · HEADKNOCKA staff panel for FasterMP (resource: HEADKNOCKA-BRAXIS, XEL 1.0)
const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'HEADKNOCKA-BRAXIS';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { open: false, data: null, perms: {}, tab: 'dash', sel: null, detailTab: 'warnings', tools: {}, badges: { reports: 0, flags: 0 }, cache: {} };
const can = p => !!S.perms[p];

// Luau sends an empty list as {} in JSON. An empty {} reads the same as [] for every use here,
// so turn them all into [] (.map, .length and .forEach then work).
function lists(v) {
  if (Array.isArray(v)) return v.map(lists);
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (keys.length === 0) return [];
    for (const k of keys) v[k] = lists(v[k]);
  }
  return v;
}
async function post(path, body) {
  try {
    const r = await fetch(`/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    return lists(await r.json());
  } catch (e) { return { ok: false, message: 'No answer from the game.' }; }
}
const call = (name, args) => post('call', { name, args });
const tool = (name, args) => post('tool', { name, args });
async function run(promise, okToast = true) {
  const r = await promise;
  if (r && r.message && (okToast || !r.ok)) toast(r.message, r.ok ? 'success' : 'error');
  return r || { ok: false };
}

// ── time helpers ──
const ago = t => { if (!t) return ''; const s = Math.max(0, Math.floor(Date.now() / 1000 - t)); if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago'; };
const dur = s => { s = Math.max(0, s | 0); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; };
const when = t => { const d = new Date(t * 1000); return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
const hoursLabel = h => { if (h === 0) return 'Permanent'; if (h === 168) return '1 week'; if (h % 24 === 0) { const d = h / 24; return d + (d === 1 ? ' day' : ' days'); } return h + (h === 1 ? ' hour' : ' hours'); };

// ── layout ──
const NAV = [
  { id: 'dash', icon: 'fa-gauge-high', label: 'Overview', perm: 'panel', sec: 'Monitor' },
  { id: 'players', icon: 'fa-users', label: 'Players', perm: 'players.view', sec: 'Monitor' },
  { id: 'reports', icon: 'fa-flag', label: 'Reports', perm: 'reports.handle', sec: 'Monitor', badge: 'reports', bad: true },
  { id: 'bans', icon: 'fa-gavel', label: 'Bans', perm: 'bans.view', sec: 'Enforce' },
  { id: 'audit', icon: 'fa-magnifying-glass-dollar', label: 'Economy', perm: 'audit.view', sec: 'Enforce' },
  { id: 'tools', icon: 'fa-wand-magic-sparkles', label: 'Tools', any: ['tools.noclip', 'tools.godmode', 'tools.teleport', 'tools.vehicles', 'server.cleanup', 'server.announce'], sec: 'System' },
  { id: 'server', icon: 'fa-server', label: 'Server', any: ['server.resources', 'server.world', 'server.bringall'], sec: 'System' },
  { id: 'logs', icon: 'fa-clock-rotate-left', label: 'Logs', perm: 'logs.view', sec: 'System' },
  { id: 'access', icon: 'fa-key', label: 'Access', perm: 'access.manage', sec: 'System' },
];
const TITLES = { dash: ['Overview', 'Live state of the city'], reports: ['Reports', 'What players sent staff'], players: ['Players', 'Everyone online right now'], bans: ['Bans', 'Active and past bans'], tools: ['Tools', 'Your staff tools and server actions'], server: ['Server', 'Resources, the world and events'], logs: ['Logs', 'Every staff action, newest first'], audit: ['Economy', 'Money movements of a player'], access: ['Access', 'XEL staff groups and what they can do'] };
const THEMES = [
  { id: 'crimson', name: 'Crimson', sub: 'Icon rail, red accent' },
  { id: 'command', name: 'Command', sub: 'Top tabs, cyan accent' },
  { id: 'mono', name: 'Mono', sub: 'Labelled sidebar, emerald' },
];
const getTheme = () => { try { const t = localStorage.getItem('braxis.theme'); if (THEMES.some(x => x.id === t)) return t; } catch (e) {} return (S.data && S.data.theme) || 'crimson'; };
function applyTheme(t) {
  const p = $('#panel');
  THEMES.forEach(x => { p.classList.remove('t-' + x.id); document.body.classList.remove('t-' + x.id); });
  p.classList.add('t-' + t); document.body.classList.add('t-' + t);
}
const navAllowed = n => (n.any ? n.any.some(can) : can(n.perm));

const badgeHtml = n => n.badge && S.badges[n.badge] ? `<span class="badge ${n.bad ? 'bad' : ''}">${S.badges[n.badge]}</span>` : '';
const lockup = (size, stack) => `<div class="lockup ${stack ? 'stack' : ''}">${BRAXIS_MARK(size)}<div class="wm">${BRAXIS_WORD}<small>${BRAXIS_SUB}</small></div></div>`;
function headActions() {
  return `<button class="iconbtn" data-act="refresh" data-tip="Refresh"><i class="fa-solid fa-rotate"></i></button>
    <button class="iconbtn" data-act="theme" data-tip="Panel theme"><i class="fa-solid fa-sliders"></i></button>
    <button class="iconbtn" data-act="xel" data-tip="XEL menus (places, blips, world)"><i class="fa-solid fa-layer-group"></i></button>
    <span class="status"><i></i>Live</span>
    <button class="iconbtn" data-act="close" data-tip="Close (Esc)"><i class="fa-solid fa-xmark"></i></button>`;
}
function shell() {
  const me = S.data.me, t = getTheme(), items = NAV.filter(navAllowed), T = TITLES[S.tab];
  if (t === 'command') {
    const half = Math.ceil(items.length / 2);
    const tn = n => `<button class="tn ${S.tab === n.id ? 'on' : ''}" data-nav="${n.id}">${n.label}${badgeHtml(n)}</button>`;
    return `<section class="main">
      <header class="top"><nav class="tnav">${items.slice(0, half).map(tn).join('')}</nav>${lockup(34)}<nav class="tnav r">${items.slice(half).map(tn).join('')}</nav></header>
      <div class="sub"><div class="title"><b>${T[0]}</b><small>${T[1]}</small></div><div class="acts">${headActions()}</div></div>
      <div class="page" id="page"></div></section>`;
  }
  if (t === 'mono') {
    let sec = '', nav = '';
    items.forEach(n => { if (n.sec !== sec) { sec = n.sec; nav += `<div class="sec">${sec.toUpperCase()}</div>`; } nav += `<button class="snav ${S.tab === n.id ? 'on' : ''}" data-nav="${n.id}"><i class="fa-solid ${n.icon}"></i>${n.label}${badgeHtml(n)}</button>`; });
    return `<aside class="side">${nav}<div class="grow"></div>
        <div class="me"><div class="av">${esc((me.name || '?').slice(0, 1).toUpperCase())}</div><div><b>${esc(me.name)}</b><small>${esc(me.rank)} · ID ${me.id}</small></div></div></aside>
      <section class="main"><header class="top"><div class="title"><small>${T[1]}</small><b>${T[0]}</b></div>
        <div class="lockup">${BRAXIS_MARK(34)}<div class="wm"><b>BRA</b>XIS</div></div><div class="acts">${headActions()}</div></header>
        <div class="page" id="page"></div></section>`;
  }
  return `<aside class="irail"><div class="mk">${BRAXIS_MARK(30)}</div>
      ${items.map(n => `<button class="inav ${S.tab === n.id ? 'on' : ''}" data-nav="${n.id}" data-tip="${n.label}"><i class="fa-solid ${n.icon}"></i>${badgeHtml(n)}</button>`).join('')}
      <div class="grow"></div><div class="av" data-tip="${esc(me.name)} · ${esc(me.rank)}">${esc((me.name || '?').slice(0, 1).toUpperCase())}</div></aside>
    <section class="main"><header class="top"><div class="title"><small>${T[1]}</small><b>${T[0]}</b></div>${lockup(36, true)}<div class="acts">${headActions()}</div></header>
      <div class="page" id="page"></div></section>`;
}
function render() {
  const p = $('#panel');
  applyTheme(getTheme());
  p.innerHTML = shell();
  $$('[data-nav]', p).forEach(b => b.onclick = () => go(b.dataset.nav));
  $$('[data-act="close"]', p).forEach(b => b.onclick = close);
  $('[data-act="refresh"]', p).onclick = () => go(S.tab);
  $('[data-act="theme"]', p).onclick = themePicker;
  $('[data-act="xel"]', p).onclick = () => run(call('xel.menu'), false);
}
function themePicker() {
  const cur = getTheme();
  const pv = { crimson: `<div class="pv" style="grid-template-columns:16px 1fr;background:#0e1015"><div style="background:#0a0b0f;border-right:1px solid #22252e"></div><div style="display:grid;grid-template-rows:16px 1fr;"><div style="border-bottom:1px solid #22252e;display:grid;place-items:center"><i style="width:8px;height:8px;border:1.5px solid #f0384b;border-radius:2px"></i></div><div style="padding:6px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px"><i style="background:#14161c;border-radius:3px"></i><i style="background:#14161c;border-radius:3px"></i><i style="background:#f0384b33;border-radius:3px"></i></div></div></div>`,
    command: `<div class="pv" style="grid-template-rows:16px 1fr;background:#0a0f19"><div style="border-bottom:1px solid #1a2335;display:flex;align-items:center;justify-content:center;gap:5px"><i style="width:14px;height:4px;background:#3cc3f544;border-radius:2px"></i><i style="width:8px;height:8px;border:1.5px solid #3cc3f5;border-radius:2px"></i><i style="width:14px;height:4px;background:#1a2335;border-radius:2px"></i></div><div style="padding:6px;display:grid;grid-template-columns:1fr 2fr 1fr;gap:4px"><i style="background:#0f1522;border-radius:3px"></i><i style="background:#0f1522;border-radius:3px;box-shadow:inset 0 0 0 1px #3cc3f533"></i><i style="background:#0f1522;border-radius:3px"></i></div></div>`,
    mono: `<div class="pv" style="grid-template-columns:30px 1fr;background:#0b0b0d"><div style="background:#08080a;border-right:1px solid #1f1f24;padding:6px 4px;display:grid;gap:3px;align-content:start"><i style="height:4px;background:#17171b;border-radius:2px;box-shadow:inset 2px 0 0 #35d39a"></i><i style="height:4px;background:#17171b;border-radius:2px"></i><i style="height:4px;background:#17171b;border-radius:2px"></i></div><div style="padding:6px;display:grid;grid-template-columns:1fr 2fr;gap:4px"><i style="background:#111114;border-radius:3px"></i><i style="background:#111114;border-radius:3px"></i></div></div>` };
  const el = modal({ title: 'Panel theme', icon: 'fa-sliders', wide: true, text: 'Saved for you on this PC. Every page works the same in each theme.', body: `<div class="themes">${THEMES.map(x => `<button class="th ${x.id === cur ? 'on' : ''}" data-th="${x.id}">${pv[x.id]}<b>${x.name}</b><small>${x.sub}</small></button>`).join('')}</div>`, cancel: 'Done' });
  $$('[data-th]', el).forEach(b => b.onclick = () => { try { localStorage.setItem('braxis.theme', b.dataset.th); } catch (e) {} $$('[data-th]', el).forEach(x => x.classList.toggle('on', x === b)); go(S.tab); });
}
function refreshNav() {
  $$('[data-nav]').forEach(b => {
    const n = NAV.find(x => x.id === b.dataset.nav);
    const old = $('.badge', b); if (old) old.remove();
    if (n && n.badge && S.badges[n.badge]) b.insertAdjacentHTML('beforeend', `<span class="badge ${n.bad ? 'bad' : ''}">${S.badges[n.badge]}</span>`);
  });
}

async function go(tab) {
  S.tab = tab;
  render();
  const page = $('#page');
  page.innerHTML = `<div class="empty"><i class="fa-solid fa-circle-notch fa-spin"></i>Loading</div>`;
  const fn = VIEWS[tab];
  if (fn) await fn(page);
}

// ── modals ──
function modal({ title, icon = 'fa-pen', text, fields = [], confirm = 'Confirm', danger = false, wide = false, body = '', onOk, cancel = 'Cancel', noFoot = false }) {
  const root = $('#modal-root');
  const id = 'm' + Date.now();
  root.insertAdjacentHTML('beforeend', `<div class="scrim" id="${id}"><div class="modal ${danger ? 'danger' : ''} ${wide ? 'wide' : ''}">
    <h3><i class="fa-solid ${icon}"></i>${esc(title)}</h3>${text ? `<div class="lead">${text}</div>` : ''}
    <div class="mbody">${fields.map(fieldHtml).join('')}${body}</div>
    ${noFoot ? '' : `<div class="foot"><button class="btn" data-m="cancel">${cancel}</button>${onOk ? `<button class="btn ${danger ? 'danger' : 'primary'}" data-m="ok">${confirm}</button>` : ''}</div>`}
  </div></div>`);
  const el = $('#' + id);
  const shut = () => el.remove();
  el.onclick = e => { if (e.target === el) shut(); };
  const c = $('[data-m="cancel"]', el); if (c) c.onclick = shut;
  $$('.chips[data-field]', el).forEach(g => $$('.chip', g).forEach(ch => ch.onclick = () => { $$('.chip', g).forEach(x => x.classList.remove('on')); ch.classList.add('on'); }));
  const ok = $('[data-m="ok"]', el);
  if (ok) ok.onclick = async () => {
    const v = {};
    fields.forEach(f => {
      if (f.type === 'chips') { const on = $(`.chips[data-field="${f.key}"] .chip.on`, el); v[f.key] = on ? on.dataset.v : null; }
      else { const inp = $(`[data-field="${f.key}"]`, el); v[f.key] = inp ? inp.value : null; }
    });
    ok.disabled = true;
    const keep = await onOk(v, el);
    ok.disabled = false;
    if (keep !== true) shut();
  };
  const first = $('input, textarea', el); if (first) setTimeout(() => first.focus(), 30);
  return el;
}
function fieldHtml(f) {
  const lab = f.label ? `<label class="f">${esc(f.label)}</label>` : '';
  if (f.type === 'textarea') return lab + `<textarea class="input" data-field="${f.key}" maxlength="${f.max || 300}" placeholder="${esc(f.placeholder || '')}">${esc(f.value || '')}</textarea>`;
  if (f.type === 'select') return lab + `<select class="input" data-field="${f.key}">${(f.options || []).map(o => `<option value="${esc(o.v)}" ${String(o.v) === String(f.value) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`;
  if (f.type === 'chips') return lab + `<div class="chips" data-field="${f.key}">${(f.options || []).map(o => `<button class="chip ${String(o.v) === String(f.value) ? 'on' : ''}" data-v="${esc(o.v)}">${esc(o.l)}</button>`).join('')}</div>`;
  return lab + `<input class="input" data-field="${f.key}" type="${f.type || 'text'}" value="${esc(f.value == null ? '' : f.value)}" placeholder="${esc(f.placeholder || '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} maxlength="${f.maxlength || 200}">`;
}
const durationOptions = () => (S.data.durations || []).map(h => ({ v: h, l: hoursLabel(h) })).concat(can('bans.perm') ? [{ v: 0, l: 'Permanent' }] : []);

// ── OVERVIEW ──
const VIEWS = {};
function hourly(flags) {
  const now = Date.now() / 1000, b = new Array(24).fill(0);
  (flags || []).forEach(f => { const h = Math.floor((now - f.t) / 3600); if (h >= 0 && h < 24) b[23 - h]++; });
  return b;
}
function chartSvg(b) {
  const W = 700, H = 180, P = 22, max = Math.max(4, ...b), step = (W - P) / (b.length - 1);
  const pts = b.map((v, i) => [P + i * step, H - 22 - (v / max) * (H - 44)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const grid = [0.25, 0.5, 0.75].map(f => `<line class="grid-l" x1="${P}" x2="${W}" y1="${(H - 22 - f * (H - 44)).toFixed(1)}" y2="${(H - 22 - f * (H - 44)).toFixed(1)}"/>`).join('');
  const labels = [0, 6, 12, 18, 23].map(i => `<text class="ax" x="${(P + i * step).toFixed(1)}" y="${H - 4}" text-anchor="${i === 23 ? 'end' : i === 0 ? 'start' : 'middle'}">${i === 23 ? 'now' : '-' + (23 - i) + 'h'}</text>`).join('');
  const yl = `<text class="ax" x="0" y="${(H - 22 - (H - 44)) + 4}">${max}</text><text class="ax" x="0" y="${H - 18}">0</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}<path class="area" d="${line} L${W} ${H - 22} L${P} ${H - 22} Z"/><path class="ln" d="${line}"/>${labels}${yl}</svg>`;
}
function playerSeries(samples) {
  const now = Date.now() / 1000, b = new Array(24).fill(null);
  (samples || []).forEach(x => { const h = Math.floor((now - x.t) / 3600); if (h >= 0 && h < 24) b[23 - h] = Math.max(b[23 - h] || 0, x.n); });
  let last = 0; return b.map(v => (v == null ? last : (last = v)));
}
// ── REPORTS ──
// Braxis's own reports, or HEADKNOCKA-REPORTS's when it runs (the same list, chat and states here,
// plus a button for its full menu).
const RSTATE = { new: ['New', 'warn'], progress: ['In progress', 'blue'], solved: ['Solved', 'ok'] };
const rpill = st => `<span class="pill ${(RSTATE[st] || ['', ''])[1]}">${(RSTATE[st] || [st])[0]}</span>`;
VIEWS.reports = async page => {
  S.rep = S.rep || { filter: 'active', sel: null, draft: '' };
  const R = S.rep;
  page.innerHTML = `<div class="row"><div class="chips">${[['active', 'Active'], ['solved', 'Solved'], ['all', 'All']].map(([k, l]) => `<button class="chip ${R.filter === k ? 'on' : ''}" data-rf="${k}">${l}</button>`).join('')}</div>
    <div class="spacer"></div><span class="muted" id="rsrc"></span><button class="btn sm hidden" id="rfull"><i class="fa-solid fa-up-right-from-square"></i>Open the full report menu</button></div>
    <div class="rgrid"><div class="list rlist" id="rlist"></div><div class="card rdet" id="rdet"></div></div>`;
  $$('[data-rf]', page).forEach(b => b.onclick = () => { R.filter = b.dataset.rf; R.sel = null; go('reports'); });
  $('#rfull', page).onclick = () => run(call('reports.open'), false);
  const loadDetail = async () => {
    const box = $('#rdet', page); if (!box) return;
    if (!R.sel) { box.innerHTML = '<div class="empty"><i class="fa-solid fa-flag"></i>Pick a report</div>'; return; }
    const r = await call('reports.detail', { id: R.sel });
    if (!r.ok) { box.innerHTML = `<div class="empty">${esc(r.message || 'Gone.')}</div>`; return; }
    const d = r.data; const by = d.by || {}; const T = by.online ? { target: by.online } : null;
    const solved = d.state === 'solved';
    box.innerHTML = `<div class="rhead"><div style="min-width:0;flex:1"><div class="muted mono">#${d.id} · ${ago(d.at)}</div><h3 class="clip">${esc(d.title)}</h3></div>${rpill(d.state)}</div>
      <div class="row" style="margin:10px 0"><span class="dotx ${by.online ? 'on' : ''}"></span><b>${esc(by.name || '?')}</b><span class="muted">${by.online ? '#' + by.online : 'offline'}</span>${d.staff ? `<span class="muted">· ${esc(d.staff)}</span>` : ''}</div>
      <div class="acts" style="margin-bottom:10px">
        ${['new', 'progress', 'solved'].filter(st => st !== d.state).map(st => `<button class="act" data-rs="${st}"><i class="fa-solid ${st === 'solved' ? 'fa-circle-check' : st === 'progress' ? 'fa-hand' : 'fa-rotate-left'}"></i>${st === 'progress' ? 'Take it' : st === 'solved' ? 'Solve' : 'Back to new'}</button>`).join('')}
        ${T ? `${can('players.teleport') ? '<button class="act" data-ra="players.goto"><i class="fa-solid fa-person-walking-arrow-right"></i>Go to</button><button class="act" data-ra="players.bring"><i class="fa-solid fa-person-walking-arrow-loop-left"></i>Bring</button>' : ''}${can('players.revive') ? '<button class="act" data-ra="players.heal"><i class="fa-solid fa-bandage"></i>Heal</button><button class="act" data-ra="players.revive"><i class="fa-solid fa-heart-pulse"></i>Revive</button>' : ''}${can('players.view') ? '<button class="act" data-rp><i class="fa-solid fa-user"></i>Player page</button>' : ''}` : ''}
      </div>
      <div class="rchat" id="rchat">${(d.chat || []).filter(m => !m.hidden).map(m => m.from === 'system' ? `<div class="rsys">${esc(m.text)}</div>` : `<div class="rmsg ${m.from === 'staff' ? 'st' : ''}"><small>${esc(m.name)} · ${ago(m.at)}</small>${esc(m.text)}</div>`).join('') || '<div class="empty">No messages</div>'}</div>
      ${solved ? '' : `<div class="row" style="margin-top:10px"><input class="input" id="rmsg" style="flex:1" placeholder="Answer ${esc(by.name || 'them')}" value="${esc(R.draft)}"><button class="btn primary" id="rsend"><i class="fa-solid fa-paper-plane"></i>Send</button></div>`}`;
    const c = $('#rchat', box); c.scrollTop = c.scrollHeight;
    $$('[data-rs]', box).forEach(b => b.onclick = async () => { const x = await run(call('reports.state', { id: d.id, state: b.dataset.rs }), false); if (x.ok) go('reports'); });
    $$('[data-ra]', box).forEach(b => b.onclick = () => run(call(b.dataset.ra, T)));
    const pp = $('[data-rp]', box); if (pp) pp.onclick = () => { S.tab = 'players'; go('players').then(() => openPlayer(by.online)); };
    const inp = $('#rmsg', box);
    const send = async () => { const t = inp.value.trim(); if (!t) return; const x = await run(call('reports.reply', { id: d.id, text: t }), false); if (x.ok) { R.draft = ''; loadDetail(); } };
    if (inp) { inp.oninput = () => { R.draft = inp.value; }; inp.onkeydown = e => { if (e.key === 'Enter') send(); }; $('#rsend', box).onclick = send; }
  };
  const r = await call('reports.list', { filter: R.filter });
  const list = (r.data && r.data.list) || [];
  if (r.data && r.data.ext) { $('#rsrc', page).textContent = 'From HEADKNOCKA-REPORTS'; $('#rfull', page).classList.remove('hidden'); }
  if (!R.sel && list.length) R.sel = list[0].id;
  $('#rlist', page).innerHTML = list.length ? list.map(x => `<div class="item rit ${R.sel === x.id ? 'on' : ''}" data-rid="${x.id}"><div class="main-t"><b class="clip">#${x.id} · ${esc(x.title)}</b><small>${esc((x.by && x.by.name) || '?')} · ${ago(x.at)} · ${x.msgs || 0} msg${x.staff ? ' · ' + esc(x.staff) : ''}</small></div>${rpill(x.state)}</div>`).join('') : `<div class="empty" style="padding-top:60px"><i class="fa-solid fa-circle-check"></i>Nothing here</div>`;
  $$('[data-rid]', page).forEach(el => el.onclick = () => { R.sel = +el.dataset.rid; R.draft = ''; $$('[data-rid]', page).forEach(x => x.classList.toggle('on', x === el)); loadDetail(); });
  loadDetail();
};

// ── PLAYERS' REPORT MENU (/report, Braxis's own) ──
const PM = { open: false, cats: [], mine: [], cat: null, text: '', sel: null, reply: '' };
function pmDraw() {
  const box = $('#pmenu'); if (!box) return;
  if (!PM.open) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const r = PM.mine.find(x => x.id === PM.sel);
  box.innerHTML = `<div class="pm"><div class="pmh">${BRAXIS_MARK(30)}<div><b>Reports</b><small>Tell staff what's going on</small></div><div class="spacer"></div><button class="iconbtn" id="pmx"><i class="fa-solid fa-xmark"></i></button></div>
    <div class="pmb"><div class="pmc">
      <h4>New report</h4><div class="chips">${PM.cats.map(c => `<button class="chip ${PM.cat === c ? 'on' : ''}" data-pc="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <textarea class="input" id="pmt" rows="5" placeholder="What happened, where and who. Where you stand is sent with it.">${esc(PM.text)}</textarea>
      <button class="btn primary" id="pms"><i class="fa-solid fa-paper-plane"></i>Send report</button>
      <h4 style="margin-top:14px">My reports</h4><div class="list">${PM.mine.map(x => `<div class="item rit ${PM.sel === x.id ? 'on' : ''}" data-pr="${x.id}"><div class="main-t"><b class="clip">#${x.id} · ${esc(x.title)}</b><small>${ago(x.at)}${x.staff ? ' · ' + esc(x.staff) : ''}</small></div>${rpill(x.state)}</div>`).join('') || '<div class="muted">None yet</div>'}</div>
    </div><div class="pmc">${r ? `<h4>#${r.id} · ${esc(r.title)}</h4><div class="rchat" id="pmchat">${(r.chat || []).map(m => m.from === 'system' ? `<div class="rsys">${esc(m.text)}</div>` : `<div class="rmsg ${m.from === 'staff' ? 'st' : ''}"><small>${esc(m.name)} · ${ago(m.at)}</small>${esc(m.text)}</div>`).join('')}</div>
      ${r.state === 'solved' ? '<div class="muted">Solved. Make a new report if you need more help.</div>' : `<div class="row"><input class="input" id="pmr" style="flex:1" placeholder="Add something for staff" value="${esc(PM.reply)}"><button class="btn" id="pmrs">Send</button></div>`}` : '<div class="empty"><i class="fa-solid fa-flag"></i>Your reports and staff answers show here</div>'}</div></div></div>`;
  $('#pmx').onclick = pmClose;
  $$('[data-pc]', box).forEach(b => b.onclick = () => { PM.cat = b.dataset.pc; pmDraw(); });
  $$('[data-pr]', box).forEach(b => b.onclick = () => { PM.sel = +b.dataset.pr; pmDraw(); });
  $('#pmt').oninput = e => { PM.text = e.target.value; };
  $('#pms').onclick = async () => { const x = await post('p', { op: 'create', args: { cat: PM.cat, text: PM.text } }); toast(x.message || (x.ok ? 'Sent.' : 'Not sent.'), x.ok ? 'success' : 'error'); if (x.ok) { PM.text = ''; PM.sel = null; pmDraw(); } };
  const rr = $('#pmr'); if (rr) { rr.oninput = e => { PM.reply = e.target.value; }; const send = async () => { const x = await post('p', { op: 'reply', args: { id: r.id, text: PM.reply } }); if (x.ok) PM.reply = ''; else toast(x.message || 'Not sent.', 'error'); }; rr.onkeydown = e => { if (e.key === 'Enter') send(); }; $('#pmrs').onclick = send; }
  const c = $('#pmchat'); if (c) c.scrollTop = c.scrollHeight;
}
function pmClose() { PM.open = false; pmDraw(); post('pclose'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && PM.open && !S.open) pmClose(); });

VIEWS.dash = async page => {
  const r = await call('dash');
  const d = r.data || {};
  const staff = d.staff || [];
  const ring = pct => { const R = 62, C = 2 * Math.PI * R; return `<svg class="track" viewBox="0 0 132 132"><circle cx="66" cy="66" r="${R}" fill="none" stroke="var(--line2)" stroke-width="3"/><circle cx="66" cy="66" r="${R}" fill="none" stroke="var(--ac)" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}"/></svg>`; };
  page.innerHTML = `
  <div class="grid" style="grid-template-columns:1fr 330px;align-items:start">
    <div class="grid">
      <div class="grid g4">
        <div class="card kpi"><small>Players online</small><b>${d.players || 0}<span>/ ${d.maxPlayers || 0}</span></b><div class="meter"><i style="width:${Math.min(100, (d.players || 0) / Math.max(1, d.maxPlayers || 1) * 100)}%"></i></div></div>
        <div class="card kpi"><small>Warnings · 24h</small><b>${d.warnings || 0}</b><em class="${d.warnings ? 'bad' : ''}">${d.warnings ? 'Given today' : 'None today'}</em></div>
        <div class="card kpi"><small>Active bans</small><b>${d.bans || 0}</b><em>License and Fluxer</em></div>
        <div class="card kpi"><small>Uptime</small><b>${dur(d.uptime)}</b><em>${staff.length} staff online</em></div>
      </div>
      <div class="card"><h3>Players<span class="aside">Last 24 hours</span></h3>${chartSvg(playerSeries(d.samples))}</div>
      <div class="card updates"><div class="uhead"><i class="fa-solid fa-clock-rotate-left"></i>Recent staff actions</div>${(d.logs || []).map(logRow).join('') || '<div class="urow"><div class="ut muted">Nothing yet</div></div>'}</div>
    </div>
    <div class="grid">
      <div class="card guard"><div class="ring">${ring(Math.max(.08, Math.min(1, (d.players || 0) / Math.max(1, d.maxPlayers || 1))))}${BRAXIS_MARK(58)}</div>
        <b>${esc((S.data && S.data.serverName) || 'The city')} is live</b>
        <small>FasterMP · ${esc((S.data && S.data.framework) || 'XEL 1.0')}<br>${d.players || 0} in the city right now</small></div>
      <div class="card updates"><div class="uhead"><i class="fa-solid fa-user-shield"></i>Staff online<span class="spacer"></span><span class="muted" style="font-size:12px">${staff.length}</span></div>${staff.map(s => `<div class="urow"><div class="ui" style="font-size:12px;font-weight:600">${s.id}</div><div class="ut">${esc(s.name)}</div><div class="uw">${esc(s.rank || '')}</div></div>`).join('') || '<div class="urow"><div class="ut muted">No staff online</div></div>'}</div>
    </div>
  </div>`;
};
VIEWS.tools = async page => {
  const r = await call('dash');
  const d = r.data || {};
  const toolsOn = S.tools || {};
  const T = (id, icon, label, sub, perm) => can(perm) ? `<button class="toggle ${toolsOn[id] ? 'on' : ''}" data-toggle="${id}"><i class="fa-solid ${icon}"></i><div><b>${label}</b><small>${sub}</small></div></button>` : '';
  page.innerHTML = `
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-items:start">
    <div class="card"><h3><i class="fa-solid fa-wand-magic-sparkles"></i>Your tools</h3><div class="lead">Only you are affected. God mode tells the server's god-mode check to leave you alone.</div>
      <div class="grid" style="gap:8px;grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">
        ${T('noclip', 'fa-feather', 'Noclip', 'Fly through walls', 'tools.noclip')}
        ${T('godmode', 'fa-heart-pulse', 'God mode', 'Cannot be hurt', 'tools.godmode')}
      </div>
      <div class="row" style="margin-top:12px">
        ${can('tools.teleport') ? `<button class="btn sm" data-q="waypoint" data-tip="Teleport to the waypoint on your map"><i class="fa-solid fa-location-crosshairs"></i>To waypoint</button>
        <button class="btn sm" data-q="coords" data-tip="Teleport to exact coordinates"><i class="fa-solid fa-map-pin"></i>To coords</button>
        <button class="btn sm" data-q="back" data-tip="Go back to where you were before your last goto"><i class="fa-solid fa-rotate-left"></i>Back</button>` : ''}
        <button class="btn sm" data-q="myCoords" data-tip="Copy your position as vector3 / vector4"><i class="fa-solid fa-copy"></i>Copy my coords</button>
        ${can('players.revive') ? `<button class="btn sm" data-q="reviveMe"><i class="fa-solid fa-kit-medical"></i>Revive me</button>` : ''}
      </div>
    </div>
    ${can('server.cleanup') ? `<div class="card"><h3><i class="fa-solid fa-broom"></i>Clear vehicles</h3><div class="lead">Takes away empty cars around you: the city's traffic and parked cars, and spawned ones. Owned cars go back to their garage.</div>
      <label class="f" style="margin-top:0">How far</label><div class="chips" id="cr">${(S.data.radii || [25, 50, 100, 250, 500]).map(x => `<button class="chip ${x === 50 ? 'on' : ''}" data-v="${x}">${x} m</button>`).join('')}</div>
      <button class="btn primary wide" style="margin-top:14px" id="clean"><i class="fa-solid fa-broom"></i>Clear</button></div>` : ''}
    <div class="grid" style="gap:14px;align-content:start">
      ${can('tools.vehicles') ? `<div class="card"><h3><i class="fa-solid fa-car-side"></i>Vehicle</h3><div class="row" style="margin-top:10px"><input class="input" id="vmodel" placeholder="Model, e.g. thrax or maverick" style="flex:1"><button class="btn primary" id="vspawn">Spawn</button></div>
        <div class="row" style="margin-top:8px"><button class="btn sm" data-q="fixVehicle"><i class="fa-solid fa-screwdriver-wrench"></i>Repair</button><button class="btn sm danger" data-q="deleteVehicle"><i class="fa-solid fa-trash"></i>Delete</button></div></div>` : ''}
      ${can('server.announce') ? `<div class="card"><h3><i class="fa-solid fa-bullhorn"></i>Announcement</h3><textarea class="input" id="ann" style="height:62px;margin-top:10px" maxlength="300" placeholder="Shown to everyone at the top of the screen"></textarea><button class="btn wide" style="margin-top:8px" id="annsend">Send to everyone</button></div>` : ''}
    </div>
  </div>
  <div class="section-label">Team</div>
  <div class="grid g2">
    <div class="card updates"><div class="uhead"><i class="fa-solid fa-user-shield"></i>Staff online<span class="spacer"></span><span class="muted" style="font-size:12px">${(d.staff || []).length}</span></div>${(d.staff || []).map(s => `<div class="urow"><div class="ui" style="font-size:12px;font-weight:600">${s.id}</div><div class="ut">${esc(s.name)}</div><div class="uw">${esc(s.rank || '')}</div></div>`).join('') || '<div class="urow"><div class="ut muted">No staff online</div></div>'}</div>
    <div class="card updates"><div class="uhead"><i class="fa-solid fa-clock-rotate-left"></i>Recent staff actions</div>${(d.logs || []).map(logRow).join('') || '<div class="urow"><div class="ut muted">Nothing yet</div></div>'}</div>
  </div>`;
  $$('[data-toggle]', page).forEach(b => b.onclick = async () => { const r = await tool('toggle', { tool: b.dataset.toggle }); if (r && r.ok && r.data) { S.tools[b.dataset.toggle] = r.data.on; b.classList.toggle('on', r.data.on); } else if (r && r.message) toast(r.message, 'error'); });
  $$('[data-q]', page).forEach(b => b.onclick = () => quick(b.dataset.q));
  ['#cr'].forEach(sel => { const g = $(sel, page); if (g) $$('.chip', g).forEach(ch => ch.onclick = () => { $$('.chip', g).forEach(x => x.classList.remove('on')); ch.classList.add('on'); }); });
  const clean = $('#clean', page);
  if (clean) clean.onclick = () => {
    const radius = +$('#cr .chip.on', page).dataset.v;
    const go2 = async () => { clean.disabled = true; await run(tool('cleanup', { radius })); clean.disabled = false; };
    if (radius >= 250) modal({ title: `Clear every car within ${radius} m?`, icon: 'fa-broom', danger: true, text: 'Empty cars only. People sitting in a car keep it.', confirm: 'Clear', onOk: go2 });
    else go2();
  };
  const vs = $('#vspawn', page); if (vs) { const m = $('#vmodel', page); const f = () => m.value.trim() && run(tool('spawnVehicle', { model: m.value.trim() })); vs.onclick = f; m.onkeydown = e => { if (e.key === 'Enter') f(); }; }
  const an = $('#annsend', page); if (an) an.onclick = async () => { const t = $('#ann', page); if (t.value.trim().length < 3) return toast('Write the announcement first.', 'error'); const r = await run(call('server.announce', { text: t.value.trim() })); if (r.ok) t.value = ''; };
};
async function quick(q) {
  if (q === 'coords') return modal({ title: 'Teleport to coordinates', icon: 'fa-map-pin', fields: [{ key: 'x', label: 'X', type: 'number' }, { key: 'y', label: 'Y', type: 'number' }, { key: 'z', label: 'Z', type: 'number' }], confirm: 'Teleport', onOk: v => run(tool('coords', v)) });
  if (q === 'myCoords') {
    const r = await tool('myCoords');
    if (!r.ok) return;
    const c = r.data, f = n => Number(n).toFixed(2);
    const v3 = `vector3(${f(c.x)}, ${f(c.y)}, ${f(c.z)})`, v4 = `vector4(${f(c.x)}, ${f(c.y)}, ${f(c.z)}, ${f(c.h)})`;
    return modal({ title: 'Your position', icon: 'fa-location-dot', body: `<label class="f">vector3</label><div class="row"><input class="input mono" readonly value="${v3}" id="cv3"><button class="btn" data-copy="cv3">Copy</button></div><label class="f">vector4 (with heading)</label><div class="row"><input class="input mono" readonly value="${v4}" id="cv4"><button class="btn" data-copy="cv4">Copy</button></div>`, cancel: 'Done' })
      .querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copy($('#' + b.dataset.copy).value));
  }
  if (q === 'reviveMe') return run(call('players.revive', { target: S.data.me.id }));
  if (q === 'back') return run(tool('back'));
  return run(tool(q), true);
}
function copy(text) {
  const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
  try { document.execCommand('copy'); toast('Copied.', 'success'); } catch (e) { toast('Copy did not work.', 'error'); }
  t.remove();
}
const logRow = e => `<div class="urow"><div class="ui"><i class="fa-solid fa-circle-exclamation"></i></div><div class="ut">${esc(e.actor)} ${esc(e.action)}${e.target ? ' ' + esc(e.target) : ''}${e.detail ? `<small>${esc(e.detail)}</small>` : ''}</div><div class="uw">${ago(e.t)}</div></div>`;

// ── PLAYERS ──
VIEWS.players = async page => {
  page.innerHTML = `<div class="players"><div class="plist"><div class="search"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="pq" placeholder="Search name or ID"></div><div class="list" id="plist"></div></div><div class="pdetail" id="pdetail"></div></div>`;
  const r = await call('players.list');
  S.cache.players = r.data || [];
  drawPlayerList();
  $('#pq').oninput = drawPlayerList;
  if (S.sel && S.cache.players.find(p => p.id === S.sel)) openPlayer(S.sel); else $('#pdetail').innerHTML = `<div class="empty" style="padding-top:120px"><i class="fa-solid fa-user"></i>Pick a player on the left</div>`;
};
function drawPlayerList() {
  const q = ($('#pq') && $('#pq').value || '').toLowerCase().trim();
  const list = S.cache.players.filter(p => !q || String(p.id) === q || p.name.toLowerCase().includes(q));
  $('#plist').innerHTML = list.map(p => `<div class="item prow ${S.sel === p.id ? 'on' : ''}" data-p="${p.id}"><div class="pid">${p.id}</div><div class="main-t"><b>${esc(p.name)}</b><small>${esc(p.job || 'No job')} · ${p.ping} ms</small></div>
    <div class="meta">${p.rank ? `<span class="pill blue">${esc(p.rank)}</span>` : ''}${p.warnings ? `<span class="pill warn" data-tip="Warnings in the last 7 days">${p.warnings}</span>` : ''}${p.frozen ? '<i class="fa-solid fa-snowflake" style="color:#8db6ff" data-tip="Frozen"></i>' : ''}${p.muted ? '<i class="fa-solid fa-microphone-slash" style="color:var(--warn)" data-tip="Muted"></i>' : ''}</div></div>`).join('') || `<div class="empty">Nobody matches</div>`;
  $$('[data-p]').forEach(el => el.onclick = () => openPlayer(+el.dataset.p));
}
async function openPlayer(id) {
  S.sel = id;
  $$('[data-p]').forEach(el => el.classList.toggle('on', +el.dataset.p === id));
  const box = $('#pdetail');
  box.innerHTML = `<div class="empty" style="padding-top:120px"><i class="fa-solid fa-circle-notch fa-spin"></i>Loading</div>`;
  const r = await call('players.detail', { target: id });
  if (!r.ok) { box.innerHTML = `<div class="empty" style="padding-top:120px"><i class="fa-solid fa-user-slash"></i>${esc(r.message || 'They left.')}</div>`; return; }
  const p = r.data; S.cache.detail = p;
  const A = (key, icon, label, perm, cls = '', tip = '') => can(perm) ? `<button class="act ${cls}" data-a="${key}" ${tip ? `data-tip="${esc(tip)}"` : ''}><i class="fa-solid ${icon}"></i>${label}</button>` : '';
  const isMe = id === S.data.me.id;
  const lock = !p.canTarget && !isMe;
  box.innerHTML = `
  <div class="card"><div class="phead"><div class="big">${p.id}</div><div style="flex:1;min-width:0"><h2>${esc(p.name)}</h2><div class="row" style="margin-top:6px">
      ${p.rank ? `<span class="pill blue">${esc(p.rank)}</span>` : ''}<span class="pill">${p.ping} ms</span>${p.esx ? `<span class="pill">${esc(p.esx.job)}${p.esx.gradeLabel ? ' · ' + esc(p.esx.gradeLabel) : ''}</span>` : ''}${p.frozen ? '<span class="pill blue"><i class="fa-solid fa-snowflake"></i>Frozen</span>' : ''}
      ${p.joined ? `<span class="pill">Joined ${ago(p.joined)}</span>` : ''}${p.bucket ? `<span class="pill warn" data-tip="Routing bucket (instance)">Bucket ${p.bucket}</span>` : ''}${lock ? '<span class="pill bad">Your rank or above</span>' : ''}</div></div></div>
    ${p.account ? `<div class="lead" style="margin:10px 0 0">FasterMP name <b>${esc(p.account)}</b>${p.esx && p.esx.citizenid ? ` · citizen ID <b class="mono">${esc(p.esx.citizenid)}</b>` : ''}</div>` : ''}
  </div>
  <div class="groups">
    <div class="group"><h4><i class="fa-solid fa-gavel"></i>Moderate</h4><div class="acts">
      ${A('message', 'fa-comment', 'Message', 'players.message')}${A('warn', 'fa-triangle-exclamation', 'Warn', 'players.warn')}
      ${A('freeze', 'fa-snowflake', p.frozen ? 'Unfreeze' : 'Freeze', 'players.freeze', p.frozen ? 'on' : '')}${A('mute', 'fa-microphone-slash', p.muted ? 'Unmute' : 'Mute', 'players.mute', p.muted ? 'on' : '')}
      ${A('slap', 'fa-hand', 'Slap', 'players.slap')}${A('kick', 'fa-right-from-bracket', 'Kick', 'players.kick', 'danger')}
      ${(can('bans.temp') || can('bans.perm')) ? A('ban', 'fa-ban', 'Ban', 'bans.view', 'danger') : ''}
    </div></div>
    <div class="group"><h4><i class="fa-solid fa-location-arrow"></i>Move</h4><div class="acts">
      ${A('goto', 'fa-person-walking-arrow-right', 'Go to', 'players.teleport')}${A('bring', 'fa-person-walking-arrow-loop-left', 'Bring', 'players.teleport')}
      ${A('return', 'fa-rotate-left', 'Send back', 'players.teleport', '', 'Return them to where they were before you brought them')}${A('spectate', 'fa-eye', 'Spectate', 'players.spectate', '', 'Watch them unseen. /spectate on its own stops it.')}
    </div></div>
    <div class="group"><h4><i class="fa-solid fa-kit-medical"></i>Care</h4><div class="acts">
      ${A('revive', 'fa-heart-pulse', 'Revive', 'players.revive')}${A('heal', 'fa-bandage', 'Heal', 'players.revive')}
      ${A('note', 'fa-note-sticky', 'Add note', 'players.notes')}
    </div></div>
    ${(p.extra || []).length ? `<div class="group"><h4><i class="fa-solid fa-puzzle-piece"></i>More</h4><div class="acts">${p.extra.map(x => `<button class="act" data-x="${esc(x.key)}"><i class="fa-solid ${esc(x.icon)}"></i>${esc(x.label)}</button>`).join('')}</div></div>` : ''}
    ${p.esx ? `<div class="group"><h4><i class="fa-solid fa-id-card"></i>Character</h4><div class="acts">
      ${A('money', 'fa-sack-dollar', 'Money', 'esx.money')}${A('item', 'fa-box', 'Items', 'esx.items')}
      ${A('job', 'fa-briefcase', 'Set job', 'esx.job')}
    </div></div>` : ''}
  </div>
  <div class="tabs">${[['warnings', `Warnings (${p.warnings.length})`], ['notes', `Notes (${p.notes.length})`], p.esx ? ['money', 'Money and items'] : null, p.ids ? ['ids', 'Identifiers'] : null].filter(Boolean).map(t => `<button class="tab ${S.detailTab === t[0] ? 'on' : ''}" data-dt="${t[0]}">${t[1]}</button>`).join('')}</div>
  <div id="dt"></div>`;
  $$('[data-dt]', box).forEach(b => b.onclick = () => { S.detailTab = b.dataset.dt; $$('[data-dt]', box).forEach(x => x.classList.toggle('on', x === b)); drawDetailTab(); });
  $$('[data-a]', box).forEach(b => b.onclick = () => playerAction(b.dataset.a, p));
  $$('[data-x]', box).forEach(b => b.onclick = async () => { const r = await run(call('players.extra', { key: b.dataset.x, target: p.id })); if (r.ok) openPlayer(p.id); });
  if (lock) $$('[data-a]', box).forEach(b => { if (!['goto', 'spectate', 'note', 'message', 'revive', 'heal', 'money', 'item'].includes(b.dataset.a)) b.disabled = true; });
  drawDetailTab();
}
function drawDetailTab() {
  const p = S.cache.detail, el = $('#dt');
  if (!p || !el) return;
  const t = S.detailTab;
  if (t === 'warnings') el.innerHTML = p.warnings.length ? `<div class="list">${p.warnings.map(w => `<div class="item"><div class="main-t"><b>${esc(w.reason)}</b><small>By ${esc(w.by)} · ${ago(w.t)}</small></div></div>`).join('')}</div>${can('bans.edit') ? '<div class="row end" style="margin-top:8px"><button class="btn sm" id="clw">Clear warnings</button></div>' : ''}` : `<div class="empty">No warnings</div>`;
  if (t === 'notes') el.innerHTML = p.notes.length ? `<div class="list">${p.notes.map(n => `<div class="item"><div class="main-t"><b style="white-space:normal">${esc(n.text)}</b><small>${esc(n.by)} · ${ago(n.t)}</small></div></div>`).join('')}</div>` : `<div class="empty">No notes. Staff notes stay with the player across sessions.</div>`;
  if (t === 'flags') el.innerHTML = p.flags.length ? `<div class="list">${p.flags.map(f => `<div class="item"><div class="main-t"><b>${esc(f.label)}</b><small>${esc(f.detail || '')} · ${ago(f.t)}</small></div><span class="pill ${f.action === 'log' ? 'warn' : 'bad'}">${esc(f.action)}</span></div>`).join('')}</div>` : `<div class="empty">Nothing caught</div>`;
  if (t === 'money' && p.esx) el.innerHTML = `<div class="grid g2"><div class="card"><h3><i class="fa-solid fa-wallet"></i>Accounts</h3><div class="kv" style="margin-top:10px">${p.esx.accounts.map(a => `<span>${esc(a.label)}</span><b>$${Number(a.money).toLocaleString()}</b>`).join('')}</div></div>
    <div class="card"><h3><i class="fa-solid fa-box"></i>Inventory</h3><div class="kv" style="margin-top:10px;max-height:220px;overflow:auto">${p.esx.items.map(i => `<span>${esc(i.label)}</span><b>${i.count}</b>`).join('') || '<span>Empty</span>'}</div></div></div>`;
  if (t === 'ids') el.innerHTML = `<div class="list">${(p.ids || []).map(i => `<div class="item"><div class="main-t mono">${esc(i)}</div><button class="btn sm" data-cp="${esc(i)}">Copy</button></div>`).join('')}</div>`;
  $$('[data-cp]', el).forEach(b => b.onclick = () => copy(b.dataset.cp));
  const clw = $('#clw', el); if (clw) clw.onclick = async () => { const r = await run(call('players.clearWarnings', { target: p.id })); if (r.ok) openPlayer(p.id); };
}
async function playerAction(a, p) {
  const T = { target: p.id };
  const refresh = () => openPlayer(p.id);
  switch (a) {
    case 'message': return modal({ title: 'Message ' + p.name, icon: 'fa-comment', text: 'Shown in the middle of their screen.', fields: [{ key: 'text', type: 'textarea', placeholder: 'Your message' }], confirm: 'Send', onOk: v => run(call('players.message', { ...T, text: v.text })) });
    case 'warn': return modal({ title: 'Warn ' + p.name, icon: 'fa-triangle-exclamation', text: `They see it on screen. ${S.data.warnLimit} warnings in 7 days kicks them automatically.`, fields: [{ key: 'reason', type: 'textarea', placeholder: 'Reason' }], confirm: 'Warn', onOk: async v => { const r = await run(call('players.warn', { ...T, reason: v.reason })); if (r.ok) refresh(); } });
    case 'kick': return modal({ title: 'Kick ' + p.name, icon: 'fa-right-from-bracket', danger: true, fields: [{ key: 'reason', type: 'textarea', placeholder: 'Reason (they will see this)' }], confirm: 'Kick', onOk: async v => { const r = await run(call('players.kick', { ...T, reason: v.reason })); if (r.ok) go('players'); } });
    case 'ban': return modal({ title: 'Ban ' + p.name, icon: 'fa-ban', danger: true, text: 'Bans cover their FasterMP license and, when they sign in with it, their Fluxer account.', fields: [{ key: 'reason', type: 'textarea', placeholder: 'Reason (shown when they try to join)' }, { key: 'hours', label: 'Length', type: 'chips', options: durationOptions(), value: 24 }], confirm: 'Ban', onOk: async v => { if (v.hours == null) { toast('Pick a length.', 'error'); return true; } const r = await run(call('bans.player', { ...T, reason: v.reason, hours: +v.hours })); if (r.ok) go('players'); } });
    case 'freeze': { const r = await run(call('players.freeze', T)); if (r.ok) refresh(); return; }
    case 'mute': { const r = await run(call('players.mute', T)); if (r.ok) refresh(); return; }
    case 'slap': return run(call('players.slap', T));
    case 'goto': return run(call('players.goto', T));
    case 'bring': return run(call('players.bring', T));
    case 'return': return run(call('players.return', T));
    case 'spectate': return run(tool('spectate', T), false);
    case 'revive': return run(call('players.revive', T));
    case 'heal': return run(call('players.heal', T));
    case 'note': return modal({ title: 'Note about ' + p.name, icon: 'fa-note-sticky', text: 'Only staff see notes. They stay with this player.', fields: [{ key: 'text', type: 'textarea', placeholder: 'What happened' }], confirm: 'Save note', onOk: async v => { const r = await run(call('players.note', { ...T, text: v.text })); if (r.ok) { S.detailTab = 'notes'; refresh(); } } });
    case 'money': {
      const accts = (p.esx.accounts || []).map(x => ({ v: x.name, l: `${x.label} ($${Number(x.money).toLocaleString()})` }));
      return modal({ title: 'Money for ' + p.name, icon: 'fa-sack-dollar', text: 'Whole dollars only. Cash and marked bills are items in their pockets, so they need room for them.', fields: [{ key: 'account', label: 'Account', type: 'select', options: accts }, { key: 'mode', label: 'Change', type: 'chips', value: 'add', options: [{ v: 'add', l: 'Add' }, { v: 'remove', l: 'Remove' }, { v: 'set', l: 'Set to' }] }, { key: 'amount', label: 'Amount', type: 'number', min: 0, placeholder: '0' }], confirm: 'Apply', onOk: async v => { const r = await run(call('esx.money', { ...T, account: v.account, mode: v.mode, amount: Math.floor(+v.amount) })); if (r.ok) { S.detailTab = 'money'; refresh(); } } });
    }
    case 'item': { const il = await call('esx.items'); const el = modal({ title: 'Items for ' + p.name, icon: 'fa-box', body: `<datalist id="xitems">${(il.data || []).map(i => `<option value="${esc(i.name)}">${esc(i.label)}</option>`).join('')}</datalist>`, fields: [{ key: 'item', label: 'Item name', placeholder: 'Start typing, e.g. water' }, { key: 'count', label: 'Amount', type: 'number', min: 1, value: 1 }, { key: 'mode', label: 'Change', type: 'chips', value: 'add', options: [{ v: 'add', l: 'Give' }, { v: 'remove', l: 'Take' }] }], confirm: 'Apply', onOk: async v => { const r = await run(call('esx.item', { ...T, item: v.item.trim(), count: Math.floor(+v.count), mode: v.mode })); if (r.ok) { S.detailTab = 'money'; refresh(); } } });
      const inp = $('[data-field="item"]', el); if (inp) inp.setAttribute('list', 'xitems'); return; }
    case 'job': {
      const r = await call('esx.jobs'); const jobs = r.data || [];
      const el = modal({ title: 'Set job for ' + p.name, icon: 'fa-briefcase', fields: [{ key: 'job', label: 'Job', type: 'select', value: p.esx.jobName, options: jobs.map(j => ({ v: j.name, l: j.label })) }, { key: 'grade', label: 'Rank', type: 'select', options: [] }], confirm: 'Set job', onOk: async v => { const x = await run(call('esx.job', { ...T, job: v.job, grade: +v.grade })); if (x.ok) refresh(); } });
      const js = $('[data-field="job"]', el), gs = $('[data-field="grade"]', el);
      const fill = () => { const j = jobs.find(x => x.name === js.value); gs.innerHTML = (j ? j.grades : []).map(g => `<option value="${g.grade}" ${js.value === p.esx.jobName && g.grade === p.esx.grade ? 'selected' : ''}>${g.grade} · ${esc(g.label)}</option>`).join(''); };
      js.onchange = fill; fill(); return;
    }
  }
}
async function screenshot(p) {
  const el = modal({ title: 'Screenshot of ' + p.name, icon: 'fa-camera', wide: true, body: `<div class="empty"><i class="fa-solid fa-circle-notch fa-spin"></i>Asking their game for a screenshot</div>`, cancel: 'Close' });
  const r = await call('players.screenshot', { target: p.id });
  const b = $('.mbody', el); if (!b) return;
  b.innerHTML = r.ok ? `<img class="shot" src="${r.data.image}"><div class="lead">${when(r.data.at)}</div>` : `<div class="empty"><i class="fa-solid fa-image"></i>${esc(r.message)}</div>`;
}

// ── BANS ──
VIEWS.bans = async page => {
  page.innerHTML = `<div class="row"><div class="search" style="flex:1;max-width:420px"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="bq" placeholder="Search name, reason, staff, ban ID or identifier"></div>
    <button class="chip" id="ball">Show expired</button><div class="spacer"></div>${can('bans.offline') ? '<button class="btn primary" id="boff"><i class="fa-solid fa-user-clock"></i>Ban someone offline</button>' : ''}</div><div id="blist" style="margin-top:12px"></div>`;
  let all = false, timer;
  const load = async () => {
    const r = await call('bans.list', { q: $('#bq').value.trim(), all });
    const list = r.data || [];
    $('#blist').innerHTML = list.length ? `<table class="table"><tr><th>ID</th><th>Player</th><th>Reason</th><th>By</th><th>Expires</th><th></th></tr>${list.map(b => `<tr>
      <td class="mono">${b.id}</td><td><b>${esc(b.name)}</b><div class="muted" style="font-size:11px;margin-top:2px">${b.idCount} identifier${b.idCount === 1 ? '' : 's'}${b.source ? ' · ' + esc(b.source) : ''}</div></td>
      <td class="clip" data-tip="${esc(b.reason)}">${esc(b.reason)}</td><td>${esc(b.by)}<div class="muted" style="font-size:11px">${ago(b.created)}</div></td>
      <td>${!b.active ? '<span class="pill">Expired or lifted</span>' : b.expires === 0 ? '<span class="pill bad">Permanent</span>' : `<span class="pill warn">${when(b.expires)}</span>`}</td>
      <td style="text-align:right;white-space:nowrap">${can('bans.edit') && b.active ? `<button class="btn sm" data-b="edit" data-id="${b.id}">Edit</button>` : ''}${can('bans.remove') && b.active ? ` <button class="btn sm danger" data-b="lift" data-id="${b.id}" data-n="${esc(b.name)}">Unban</button>` : ''}</td></tr>`).join('')}</table>` : `<div class="empty" style="padding-top:80px"><i class="fa-solid fa-gavel"></i>No bans match</div>`;
    $$('[data-b]').forEach(btn => btn.onclick = () => {
      const id = +btn.dataset.id, b = list.find(x => x.id === id);
      if (btn.dataset.b === 'lift') return modal({ title: 'Unban ' + btn.dataset.n + '?', icon: 'fa-unlock', text: 'They can join again straight away. The ban stays in the list as lifted.', confirm: 'Unban', onOk: async () => { await run(call('bans.remove', { id })); load(); } });
      modal({ title: 'Edit ban #' + id, icon: 'fa-pen', fields: [{ key: 'reason', label: 'Reason', type: 'textarea', value: b.reason }, { key: 'hours', label: 'New length from now (leave unselected to keep)', type: 'chips', options: durationOptions() }], confirm: 'Save', onOk: async v => { const args = { id, reason: v.reason }; if (v.hours != null) args.hours = +v.hours; await run(call('bans.edit', args)); load(); } });
    });
  };
  $('#bq').oninput = () => { clearTimeout(timer); timer = setTimeout(load, 250); };
  $('#ball').onclick = () => { all = !all; $('#ball').classList.toggle('on', all); load(); };
  const off = $('#boff'); if (off) off.onclick = offlineBan;
  load();
};
async function offlineBan() {
  const r = await call('players.offline');
  const list = r.data || [];
  const el = modal({ title: 'Ban someone who left', icon: 'fa-user-clock', wide: true, text: 'Players seen recently. Pick one, then give a reason and length.', body: `<div class="search" style="margin-top:12px"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="oq" placeholder="Search name"></div><div class="list" id="ol" style="margin-top:10px;max-height:330px;overflow:auto"></div>`, cancel: 'Close' });
  const draw = () => {
    const q = $('#oq', el).value.toLowerCase();
    $('#ol', el).innerHTML = list.filter(x => !q || (x.name || '').toLowerCase().includes(q)).map(x => `<div class="item"><div class="main-t"><b>${esc(x.name)}</b><small>Last seen ${ago(x.seen)}</small></div><button class="btn sm danger" data-k="${esc(x.key)}" data-n="${esc(x.name)}">Ban</button></div>`).join('') || '<div class="empty">Nobody matches</div>';
    $$('[data-k]', el).forEach(b => b.onclick = () => modal({ title: 'Ban ' + b.dataset.n, icon: 'fa-ban', danger: true, fields: [{ key: 'reason', type: 'textarea', placeholder: 'Reason' }, { key: 'hours', label: 'Length', type: 'chips', options: durationOptions(), value: 24 }], confirm: 'Ban', onOk: async v => { if (v.hours == null) { toast('Pick a length.', 'error'); return true; } const x = await run(call('bans.offline', { key: b.dataset.k, reason: v.reason, hours: +v.hours })); if (x.ok) { el.remove(); if (S.tab === 'bans') go('bans'); } } }));
  };
  $('#oq', el).oninput = draw; draw();
}

// ── SERVER ──
const WEATHERS = ['cycle', 'sunny', 'clear', 'clouds', 'overcast', 'fog', 'drizzle', 'rain', 'thunder', 'hurricane'];
VIEWS.server = async page => {
  page.innerHTML = `<div class="grid" style="grid-template-columns:1.6fr 1fr;align-items:start">
    <div class="card">${can('server.resources') ? `<h3><i class="fa-solid fa-cubes"></i>Resources</h3><div class="lead">Running resources. Stop and start take effect at once; restart reloads one without restarting the server.</div><div class="row" style="margin-top:10px"><div class="search" style="flex:1"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="rq" placeholder="Search resources"></div><button class="chip" id="rstopped">Stopped only</button></div><div class="list" id="rl" style="margin-top:10px;max-height:560px;overflow:auto"></div>` : '<div class="empty">No resource access</div>'}</div>
    <div class="grid">
      ${can('server.world') ? `<div class="card"><h3><i class="fa-solid fa-clock"></i>World</h3><div class="lead">For everyone, until the server restarts.</div><div id="world"><div class="empty"><i class="fa-solid fa-circle-notch fa-spin"></i></div></div></div>` : ''}
      ${can('server.bringall') ? `<div class="card"><h3><i class="fa-solid fa-people-arrows"></i>Bring everyone</h3><div class="lead">Teleports every player below your rank to you. Use it for events.</div><button class="btn danger" id="ball2">Bring everyone</button></div>` : ''}
    </div></div>`;
  if (can('server.resources')) {
    const r = await call('server.resources'); const list = r.data || []; let stoppedOnly = false;
    const draw = () => {
      const q = $('#rq').value.toLowerCase();
      $('#rl').innerHTML = list.filter(x => (!q || x.name.toLowerCase().includes(q)) && (!stoppedOnly || x.state !== 'started')).slice(0, 250).map(x => `<div class="item"><span class="dot ${x.state === 'started' ? 'ok' : ''}"></span><div class="main-t"><b>${esc(x.name)}</b><small>${x.state === 'started' ? 'Running' : 'Stopped from the panel'}${x.protected ? ' · protected' : ''}</small></div>
        ${x.state === 'started' ? `<button class="btn sm" data-ro="restart" data-n="${esc(x.name)}">Restart</button>${x.protected ? '' : `<button class="btn sm danger" data-ro="stop" data-n="${esc(x.name)}">Stop</button>`}` : `<button class="btn sm ok" data-ro="start" data-n="${esc(x.name)}">Start</button>`}</div>`).join('') + (($('#rq').value.trim() && !list.some(x => x.name.toLowerCase() === q)) ? `<div class="item"><span class="dot"></span><div class="main-t"><b>${esc($('#rq').value.trim())}</b><small>Not in the list: FasterMP lists only resources with commands</small></div><button class="btn sm" data-ro="restart" data-n="${esc($('#rq').value.trim())}">Restart</button><button class="btn sm ok" data-ro="start" data-n="${esc($('#rq').value.trim())}">Start</button></div>` : '') || '<div class="empty">Nothing matches</div>';
      $$('[data-ro]').forEach(b => b.onclick = () => {
        const op = b.dataset.ro, n = b.dataset.n;
        const doIt = async () => { const x = await run(call('server.resource', { name: n, op })); if (x.ok) { const it = list.find(i => i.name === n); if (it) it.state = op === 'stop' ? 'stopped' : 'started'; draw(); } };
        if (op === 'start') doIt(); else modal({ title: `${op === 'stop' ? 'Stop' : 'Restart'} ${n}?`, icon: 'fa-cube', danger: op === 'stop', text: 'Players using it may lose what they were doing.', confirm: op === 'stop' ? 'Stop' : 'Restart', onOk: doIt });
      });
    };
    $('#rq').oninput = draw; $('#rstopped').onclick = () => { stoppedOnly = !stoppedOnly; $('#rstopped').classList.toggle('on', stoppedOnly); draw(); }; draw();
  }
  const ba = $('#ball2'); if (ba) ba.onclick = () => modal({ title: 'Bring everyone to you?', icon: 'fa-people-arrows', danger: true, confirm: 'Bring everyone', onOk: () => run(call('server.bringall')) });
  if (can('server.world')) {
    const w = (await call('server.world')).data || {};
    const pad = n => String(n == null ? 0 : n).padStart(2, '0');
    const time = w.hour != null ? `${pad(w.hour)}:${pad(w.minute)}` : '12:00';
    $('#world').innerHTML = `<label class="f">Time of day</label><div class="row"><input class="input mono" id="wt" type="time" value="${time}" style="flex:1"><button class="btn sm" id="wts">Set</button></div>
      <label class="f">Weather</label><div class="chips" id="ww">${WEATHERS.map(x => `<button class="chip ${w.cycle && x === 'cycle' || (!w.cycle && w.weather === x) ? 'on' : ''}" data-v="${x}">${x === 'cycle' ? 'Changing' : x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
      <label class="f">Traffic <span class="muted" id="wtrv">${Math.round((w.traffic == null ? 1 : w.traffic) * 100)}%</span></label><input type="range" min="0" max="100" value="${Math.round((w.traffic == null ? 1 : w.traffic) * 100)}" id="wtr" style="width:100%">
      <label class="f">People on foot <span class="muted" id="wpv">${Math.round((w.people == null ? 1 : w.people) * 100)}%</span></label><input type="range" min="0" max="100" value="${Math.round((w.people == null ? 1 : w.people) * 100)}" id="wp" style="width:100%">`;
    $('#wts').onclick = () => run(call('server.world', { set: 'time', value: $('#wt').value }));
    $$('#ww .chip').forEach(c => c.onclick = async () => { const x = await run(call('server.world', { set: 'weather', value: c.dataset.v })); if (x.ok) $$('#ww .chip').forEach(o => o.classList.toggle('on', o === c)); });
    [['#wtr', '#wtrv', 'traffic'], ['#wp', '#wpv', 'people']].forEach(([i, v, k]) => { const el = $(i); el.oninput = () => { $(v).textContent = el.value + '%'; }; el.onchange = () => run(call('server.world', { set: k, value: el.value / 100 })); });
  }
};

// ── LOGS ──
VIEWS.logs = async page => {
  page.innerHTML = `<div class="search" style="max-width:420px"><i class="fa-solid fa-magnifying-glass"></i><input class="input" id="lq" placeholder="Search staff, player, action or detail"></div><div class="list" id="ll" style="margin-top:12px"></div>`;
  let timer;
  const load = async () => { const r = await call('logs.list', { q: $('#lq').value.trim() }); $('#ll').innerHTML = (r.data || []).map(e => `<div class="item"><div class="main-t"><b>${esc(e.actor)} <span class="muted" style="font-weight:400">${esc(e.action)}</span>${e.target ? ' ' + esc(e.target) : ''}</b><small>${esc(e.detail || '')}</small></div><small class="muted" style="white-space:nowrap">${when(e.t)}</small></div>`).join('') || '<div class="empty">Nothing logged</div>'; };
  $('#lq').oninput = () => { clearTimeout(timer); timer = setTimeout(load, 250); };
  load();
};

// ── ECONOMY ──
VIEWS.audit = async page => {
  page.innerHTML = `<div class="card"><div class="lead" style="margin-bottom:6px">XEL keeps every money movement of a character: pay, shops, banks, staff changes. Look someone up to spot duped money.</div>
    <div class="grid" style="grid-template-columns:1fr 1fr auto;align-items:end;gap:10px">
      <div><label class="f">Player ID (online)</label><input class="input" id="ac2" placeholder="e.g. 4"></div>
      <div><label class="f">Account</label><select class="input" id="ac1"><option value="all">All</option><option value="cash">Cash</option><option value="bank">Bank</option><option value="dirty">Marked bills</option></select></div>
      <button class="btn primary" id="ago">Search</button></div></div>
    <pre class="out" id="aout" style="margin-top:14px">Search to see records.</pre>`;
  const goSearch = async () => { const r = await call('audit.search', { category: $('#ac1').value, player: $('#ac2').value.trim() }); $('#aout').textContent = r.ok ? (r.message ? r.message + '\n\n' : '') + r.data.text : r.message; };
  $('#ago').onclick = goSearch; $('#ac2').onkeydown = e => { if (e.key === 'Enter') goSearch(); };
};

// ── ACCESS ──
const PERM_LABELS = { 'panel': 'Open the panel', 'players.view': 'See players', 'players.teleport': 'Go to, bring, send back', 'players.revive': 'Revive and heal', 'players.message': 'Message players', 'players.notes': 'Staff notes', 'players.warn': 'Warn', 'logs.view': 'Staff log', 'tools.teleport': 'Teleport tools', 'players.freeze': 'Freeze', 'players.slap': 'Slap', 'players.kick': 'Kick', 'bans.view': 'See and give bans', 'bans.temp': 'Timed bans', 'bans.offline': 'Ban offline', 'esx.view': 'See money and items', 'tools.noclip': 'Noclip', 'tools.godmode': 'God mode', 'tools.vehicles': 'Spawn, fix, delete cars', 'server.announce': 'Announcements', 'server.cleanup': 'Clear cars', 'bans.perm': 'Permanent bans', 'bans.edit': 'Edit bans, clear warnings', 'bans.remove': 'Unban', 'esx.money': 'Change money', 'esx.items': 'Give and take items', 'esx.job': 'Set jobs', 'players.identifiers': 'See identifiers', 'server.world': 'Time, weather, traffic', 'server.bringall': 'Bring everyone', 'server.resources': 'Start, stop, restart resources', 'audit.view': 'Economy page', 'access.manage': 'Give staff groups', 'reports.handle': 'Handle reports' };
VIEWS.access = async page => {
  const sr = await call('access.staff');
  const st = sr.data || { players: [], ranks: [], myLevel: 0, perms: {}, order: [] };
  const rankOpts = st.ranks.filter(x => x.level <= st.myLevel || st.myLevel >= 1000).map(x => `<option value="${esc(x.group)}">${esc(x.label)}</option>`).join('');
  const label = g => (st.ranks.find(r => r.group === g) || {}).label || g;
  page.innerHTML = `<div class="card" style="margin-bottom:14px"><h3><i class="fa-solid fa-user-shield"></i>Give a staff group</h3><div class="lead">XEL's staff groups. It takes effect right away, in the panel and in every XEL command, and stays with their character. Up to your own group, to people below you. Owners also become FasterMP server admins.</div>
      <div class="row" style="margin-top:10px;gap:10px;align-items:end;flex-wrap:wrap">
        <div style="flex:2;min-width:220px"><label class="f">Player</label><select class="input" id="rk_p">${st.players.map(p => `<option value="${p.id}">[${p.id}] ${esc(p.name)} · ${esc(p.rank || 'Player')}</option>`).join('') || '<option value="">Nobody with a character online</option>'}</select></div>
        <div style="flex:1;min-width:160px"><label class="f">Group</label><select class="input" id="rk_g">${rankOpts}</select></div>
        <button class="btn primary" id="rk_go">Set group</button>
      </div></div>
    ${st.serverAdmin ? `<div class="card" style="margin-bottom:14px"><h3><i class="fa-solid fa-crown"></i>Server admin (FasterMP)</h3><div class="lead">The server's own admins (admins.txt): everything in Braxis, F9's tools and FasterMP's admin commands, on any character. It's saved for their account. Only server admins see this.</div>
      <div class="row" style="margin-top:10px;gap:10px;align-items:end;flex-wrap:wrap">
        <div style="flex:2;min-width:220px"><label class="f">Player</label><select class="input" id="sa_p">${(st.everyone || []).map(p => `<option value="${p.id}">[${p.id}] ${esc(p.name)}${p.admin ? ' · SERVER ADMIN' : ''}</option>`).join('') || '<option value="">Nobody online</option>'}</select></div>
        <button class="btn primary" id="sa_add">Make server admin</button>
        <button class="btn" id="sa_rm">Remove</button>
      </div></div>` : ''}
    <div class="card"><h3><i class="fa-solid fa-layer-group"></i>What each group can do</h3><div class="lead">Each group has everything of the groups before it. Owners and the server's own admins (admins.txt) can do everything; spectating is for the server's admins only. Change these in HEADKNOCKA-BRAXIS/config.luau, or give one permission to a group as <span class="mono">braxis.&lt;name&gt;</span> in xel_core's permissions.</div>
      <div class="grid g3" style="margin-top:12px">${(st.order || []).map(g => `<div><label class="f">${esc(label(g))}</label><div class="kv">${((st.perms || {})[g] || []).map(p => `<span>${esc(PERM_LABELS[p] || p)}</span><b class="mono" style="font-weight:400">${esc(p)}</b>`).join('')}</div></div>`).join('')}</div></div>`;
  const sa = async on => { const target = $('#sa_p') && $('#sa_p').value; if (!target) return; const x = await run(call('access.serverAdmin', { target: +target, on })); if (x.ok) setTimeout(() => go('access'), 600); };
  if ($('#sa_add')) { $('#sa_add').onclick = () => sa(true); $('#sa_rm').onclick = () => sa(false); }
  $('#rk_go').onclick = async () => { const target = $('#rk_p').value, group = $('#rk_g').value; if (!target || !group) return; const x = await run(call('access.setRank', { target: +target, group })); if (x.ok) go('access'); };
};

// ── open / close ──
function fit() { const s = Math.round(Math.min(window.innerWidth / 1400, window.innerHeight / 840, 1.3) * 20) / 20; /* [perf] snap scale so text is not re-rasterised */ document.documentElement.style.setProperty('--s', s); $('#panel').style.transform = `scale(${s})`; }
window.addEventListener('resize', fit);
function openPanel(data) {
  S.open = true; S.data = data; S.perms = data.perms || {}; S.tools = data.tools || {};
  S.badges.reports = data.reports ? (data.reports.open || 0) + (data.reports.claimed || 0) : 0;
  if (!navAllowed(NAV.find(n => n.id === S.tab) || NAV[0])) S.tab = 'dash';
  const p = $('#panel'); applyTheme(getTheme()); p.classList.remove('hidden', 'closing'); fit();
  go(S.tab);
}
function close() {
  if (!S.open) return;
  S.open = false; hideTip();
  $('#modal-root').innerHTML = '';
  const p = $('#panel'); p.classList.add('closing');
  setTimeout(() => { if (!S.open) { p.classList.add('hidden'); p.innerHTML = ''; } }, 200);
  post('close');
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !S.open) return;
  const m = $$('#modal-root .scrim'); if (m.length) m[m.length - 1].remove(); else close();
});

// ── overlays (work with the panel closed) ──
function toast(text, kind = 'info') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = `<i class="fa-solid ${kind === 'success' ? 'fa-circle-check' : kind === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info'}"></i><div>${esc(text)}</div>`;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 4200);
}
function alertCard(d) {
  const el = document.createElement('div');
  el.className = 'alert ' + (d.kind || '');
  el.innerHTML = `<b><i class="fa-solid ${d.kind === 'detection' ? 'fa-shield-halved' : d.kind === 'report' ? 'fa-flag' : 'fa-bell'}"></i>${esc(d.title)}</b><p>${esc(d.text)}</p><small>${BRAXIS_MARK(12)}Braxis · open with /ssm or Home</small>`;
  $('#alerts').appendChild(el);
  while ($('#alerts').children.length > 4) $('#alerts').firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 9000);
}
function announce(d) {
  const box = $('#announce');
  box.innerHTML = `<div class="ann"><div class="lbl"><i class="fa-solid fa-bullhorn"></i>Announcement</div><p>${esc(d.text)}</p><small>${esc(d.by)}, ${esc((S.data && S.data.serverName) || 'city')} staff</small></div>`;
  clearTimeout(announce.t);
  announce.t = setTimeout(() => { const a = $('.ann', box); if (a) { a.classList.add('out'); setTimeout(() => { box.innerHTML = ''; }, 300); } }, 11000);
}
function notice(d, kind) {
  const box = $('#notice');
  box.innerHTML = kind === 'warn'
    ? `<div class="notice"><div class="icw"><i class="fa-solid fa-triangle-exclamation"></i></div><h3>You have been warned</h3><p>${esc(d.reason)}</p><small>From ${esc(d.by)} · warning ${d.count} of ${d.limit} this week${d.count >= d.limit ? '' : '. Reaching the limit kicks you.'}</small></div>`
    : `<div class="notice msg"><div class="icw"><i class="fa-solid fa-comment"></i></div><h3>Message from staff</h3><p>${esc(d.text)}</p><small>${esc(d.by)}</small></div>`;
  clearTimeout(notice.t);
  notice.t = setTimeout(() => { const n = $('.notice', box); if (n) { n.classList.add('out'); setTimeout(() => { box.innerHTML = ''; }, 300); } }, kind === 'warn' ? 14000 : 10000);
}
function hint(d) {
  $('#hint').innerHTML = d ? `<div class="hint"><b>${esc(d.title)}</b>${(d.keys || []).map(k => `<span><kbd>${esc(k[0])}</kbd>${esc(k[1])}</span>`).join('')}</div>` : '';
}

// tooltips
const tip = $('#tip'); let tipT;
function hideTip() { clearTimeout(tipT); tip.classList.remove('show'); }
document.addEventListener('mouseover', e => {
  const el = e.target.closest && e.target.closest('[data-tip]');
  hideTip();
  if (!el || !S.open) return;
  tipT = setTimeout(() => {
    tip.textContent = el.dataset.tip; tip.classList.add('show');
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    let x = r.left + r.width / 2 - t.width / 2, y = r.top - t.height - 8;
    if (y < 6) y = r.bottom + 8;
    tip.style.left = Math.max(6, Math.min(window.innerWidth - t.width - 6, x)) + 'px'; tip.style.top = y + 'px';
  }, 350);
});
document.addEventListener('mousedown', hideTip);

window.addEventListener('message', e => {
  const m = e.data || {};
  switch (m.action) {
    case 'open': openPanel(lists(m.data)); break;
    case 'close': if (S.open) { S.open = false; $('#modal-root').innerHTML = ''; const p = $('#panel'); p.classList.add('hidden'); p.innerHTML = ''; } break;
    case 'toast': toast(m.data.text, m.data.kind); break;
    case 'alert': alertCard(m.data); break;
    case 'announce': announce(m.data); break;
    case 'warned': notice(m.data, 'warn'); break;
    case 'staffMessage': notice(m.data, 'msg'); break;
    case 'hint': hint(m.data); break;
    case 'pmenu': PM.open = true; PM.cats = (m.data && m.data.cats) || []; if (!PM.cat) PM.cat = PM.cats[0]; pmDraw(); break;
    case 'pmine': PM.mine = Array.isArray(m.data) ? m.data : Object.values(m.data || {}); if (PM.sel == null && PM.mine[0] && PM.mine[0].state !== 'solved') PM.sel = PM.mine[0].id; if (PM.open) { const f = document.activeElement && document.activeElement.id; pmDraw(); if (f) { const el = document.getElementById(f); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (x) {} } } } break;
    case 'badge': if (m.data && m.data.reports) { S.badges.reports = (m.data.reports.open || 0) + (m.data.reports.claimed || 0); } break;
    case 'tools': S.tools = m.data || {}; if (S.open && S.tab === 'tools') $$('[data-toggle]').forEach(b => b.classList.toggle('on', !!S.tools[b.dataset.toggle])); break;
  }
});
