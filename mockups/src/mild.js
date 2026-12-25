/* ===== 01 Mild: surgical modernization ===== */
const app = new App({ id: '01' }), S = app.S, root = document.documentElement, host = $('#app'), ST = matchMedia('(pointer: coarse)');
const mapEl = el('div', { class: 'map' }), mapw = el('main', { class: 'mapw', 'aria-label': 'Map' }, mapEl), side = el('aside', { class: 'side sheet', 'aria-label': 'Aircraft, filters and layers' });
const css = getComputedStyle(root), mono = css.getPropertyValue('--mono').trim(), sans = css.getPropertyValue('--sans').trim();
const map = new ScopeMap(mapEl, { app: () => app.S, list: () => app.vis, now: () => app.now(), sim: app.sim, cells: () => app.inCells, gap: () => app.gapSpan, trace: () => app.traceSpan(), past: () => app.replay.on, stale: () => app.stale(), label: defaultLabel, mono, sans });
app.map = map; root.classList.toggle('touch', ST.matches || !!app.usp.get('embed') || phone());
/* toolbar */
const settings = UI.panel('Settings', () => UI.settings()), help = UI.panel('Help', () => UI.help()), search = UI.search(), sideOn = () => !root.classList.contains('side-off'), setSide = on => { root.classList.toggle('side-off', !on); layout(); };
const bar = el('header', { class: 'bar hideable' }, el('h1', { class: 'brand' }, 'tar1090'), search,
    el('div', { class: 'chips', role: 'group', 'aria-label': 'Quick filters and labels' }, UI.chips.mil(), UI.chips.pia(), UI.chips.ladd(), UI.chips.uat(), UI.chips.emerg(), UI.chips.tracks(), UI.chips.labels()), el('span', { class: 'gap' }),
    UI.chip('Replay', () => app.replay.on, () => UI.toggleReplay(), { icon: 'clock', key: 'Y', class: 'opt d', act: 'replay' }), UI.btn('Copy Share Link', 'link', () => app.share(), { act: 'share', class: 'opt d' }), UI.btn('Reset View', 'home', () => app.resetView(), { act: 'reset-view', class: 'opt d', key: 'h' }), UI.btn('Settings', 'gear', settings, { act: 'settings', class: 'opt d' }), UI.btn('Help', 'help', help, { act: 'help', class: 'opt d', key: '?' }), UI.chip('Panel', () => sideOn(), () => setSide(!sideOn()), { icon: 'list', class: 'opt d', act: 'panel' }),
    UI.btn('More', 'more', () => more(), { text: false, class: 'opt mob', act: 'more' }));
let moreD; const more = () => { moreD ??= UI.dialog('Menu', el('div', { class: 'filters' }, [['Replay', 'clock', () => UI.toggleReplay()], ['Copy Share Link', 'link', () => app.share()], ['Reset View', 'home', () => app.resetView()], ['Reset Filters', 'reset', () => app.resetFilters()], ['Settings', 'gear', settings], ['Help', 'help', help], ...UI.fullItem(), ['Hide controls', 'close', () => app.toggle('hideUI')]].map(([t, i, f]) => UI.btn(t, i, () => { moreD.close(); f(); }))), { keep: true, lazy: true }); moreD.showModal(); };
/* map furniture */
const zl = el('span', { class: 'zl', title: 'Zoom level' }), notices = UI.notices();
mapw.append(el('div', { class: 'zoomc hideable', role: 'group', 'aria-label': 'Map controls' }, UI.btn('Zoom in', 'plus', () => map.zoomBy(1), { text: false, key: 'e' }), UI.btn('Zoom out', 'minus', () => map.zoomBy(-1), { text: false, key: 'q' }), UI.btn('Reset View', 'home', () => app.resetView(), { text: false, act: 'home' }), zl), notices, el('div', { class: 'kstat' }, UI.status()));
map.on('view', () => setText(zl, map.z.toFixed(1)));
const showUi = UI.btn('SHOW UI', null, () => app.set({ hideUI: false }), { class: 'show-ui' }); UI.bind(showUi, () => { showUi.hidden = !app.S.hideUI; }); mapw.append(showUi);
/* sidebar */
const grab = el('button', { type: 'button', class: 'grab mob' }), count = el('span', {}), insp = el('section', { class: 'insp', 'aria-label': 'Selected aircraft', hidden: true }), tblHost = el('div', { class: 'pane tbl' });
const columns = () => { settings(); $$('.set h3').find(h => h.textContent === 'Table columns')?.scrollIntoView(); };
const tblPane = el('div', { class: 'paneset', role: 'tabpanel', 'aria-label': 'Aircraft' }, el('div', { class: 'tools' }, UI.tableTools(count, columns, true)), UI.filterTags(), tblHost);
const altHere = el('div', { class: 'altw' }, el('span', {}, 'ALT'), UI.altBand()), altSheet = el('div', { class: 'altw mob' }, el('span', {}, 'ALT'), UI.altBand());
const filPane = el('div', { class: 'paneset', role: 'tabpanel', 'aria-label': 'Filters', hidden: true }, UI.filterTags(), el('div', { class: 'pane' }, altSheet, UI.filterForm())), layPane = el('div', { class: 'paneset', role: 'tabpanel', 'aria-label': 'Layers', hidden: true }, el('div', { class: 'pane' }, UI.layers()));
const TABS = [['Aircraft', tblPane], ['Filters', filPane], ['Layers', layPane]], tabs = el('div', { class: 'tabs', role: 'tablist' }, TABS.map(([t, p], i) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(!i), tabindex: i ? '-1' : '0', 'data-tab': t.toLowerCase(), onclick: () => tab(i) }, t)));
const tab = i => { TABS.forEach(([, p], k) => { p.hidden = k !== i; const b = tabs.children[k]; setAttr(b, 'aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; }); if (!sideOn()) setSide(true); if (side.go && side.at() === 0 && phone() && !phoneH()) side.go(1); table?.refresh(); };
tabs.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const n = mod(TABS.findIndex(([, p]) => !p.hidden) + d, 3); tab(n); tabs.children[n].focus(); } });
UI.bind(tabs.children[1], () => setText(tabs.children[1], app.filterCount() ? `Filters (${app.filterCount()})` : 'Filters'));
side.append(grab, el('div', { class: 'side-h' }, UI.status({ long: true })), insp, tabs, tblPane, filPane, layPane);
const split = UI.splitter({ label: 'Resize sidebar', min: 320, max: () => Math.min(900, innerWidth * .5), from: e => innerWidth - e.clientX - 3, get: () => side.offsetWidth, set: w => root.style.setProperty('--pw', w + 'px'), done: () => app.set({ panelW: side.offsetWidth }) });
const replay = UI.replayDock(); host.append(bar, mapw, altHere, split, side, replay);
/* tar1090's row tints, one per source */
const tint = document.createElement('style'); tint.textContent = Object.entries(SRC).map(([k, v]) => `.vt-r[data-src="${k}"]{--tint:${v[2]}}[data-theme="dark"] .vt-r[data-src="${k}"]{--tint:${v[3]}}[data-theme="night"] .vt-r[data-src="${k}"]{--tint:var(--bg)}`).join(''); document.head.append(tint);
/* inspector: identity, five primary values, actions, then groups that open on request */
const head = UI.head(), prim = UI.primary(), photo = UI.photo(), secs = UI.sections(['nav', 'spd', 'air', 'alt', 'dir', 'pos', 'sig', 'int', 'ident'], ['nav']), links = UI.links(), cmp = UI.compare(), one = el('div', {}, prim, el('div', { class: 'duo' }, UI.actions(), photo), secs, links, UI.trace(), UI.exports()), multi = el('div', {}, UI.actions(), cmp);
insp.append(head, el('div', { class: 'body' }, one, multi));
const inspect = () => { const a = app.prim(), on = !!a && app.S.infoBlock, many = app.S.sel.length > 1; insp.hidden = !on; root.classList.toggle('has-sel', on); if (!on) return; const d = app.sim.detail(a, app.now()); head.update(a, d); one.hidden = many; multi.hidden = !many; if (many) cmp.update(); else { prim.update(d); photo.update(a); secs.update(d); links.update(a); } };
/* phone sheet */
app.start(map); UI.mapExtras(mapw); const table = UI.table(tblHost, { count: n => setText(count, `${num(n)} OF ${num(app.sim.list.length)}`) });
UI.sheet(side, grab, { names: ['peek', 'half', 'full'], start: 0, detents: () => { if (!phone() || phoneH()) return [0, 0, 0]; const H = innerHeight, half = Math.round(H * .5), peek = 126 + safe('b') + (app.S.sel.length ? 88 : 0); return [Math.min(peek, half), half, H - 64]; }, onmove: h => { root.style.setProperty('--sheet', h + 'px'); }, onset: () => layout() });
function fullT() { root.classList.toggle('tfull', app.S.tableFull && !phone() && !phoneH() && !tblPane.hidden); }
function layout() {
    const v = phone() && !phoneH(), h = phoneH(); root.classList.toggle('full', v && side.at?.() === 2); fullT(); root.classList.toggle('touch', ST.matches || !!app.usp.get('embed') || phone()); if (!v) side.style.height = '';
    const sh = v ? parseFloat(root.style.getPropertyValue('--sheet')) || 120 : 0; map.ins = v ? { t: 116, r: 0, b: Math.min(sh, innerHeight * .55), l: 0 } : h ? { t: 56, r: sideOn() ? side.offsetWidth : 0, b: 0, l: 0 } : { t: 0, r: 0, b: 0, l: 0 }; root.style.setProperty('--it', v ? `calc(112px + var(--sat))` : h ? '96px' : '0px'); root.style.setProperty('--il', h ? 'var(--sal)' : '0px'); root.style.setProperty('--side', h && !sideOn() ? '0px' : '330px'); map.dirty();
}
let hadSel = false; const sync = k => { applyRoot(); UI.flush(); inspect(); fullT(); const has = !!app.S.sel.length; if (has !== hadSel) { hadSel = has; if (phone() && !phoneH()) { side.go(has ? 1 : 0, true); layout(); const a = app.prim(); if (a?.lat != null && !map.inView(a, -20)) map.flyTo(a.lat, a.lon); } if (phoneH() && has) setSide(true); } };
app.on('change', sync).on('tick', () => { applyRoot(); inspect(); fullT(); }); addEventListener('resize', () => { side.go(phone() && !phoneH() ? side.at() : 0, true); if (!phone()) split.put(app.S.panelW || Math.min(560, Math.max(400, innerWidth * .3))); layout(); });
if (app.S.panelW) split.put(app.S.panelW); else split.put(Math.min(560, Math.max(400, innerWidth * .3)));
if (app.hideSidebar) setSide(false); if (phoneH()) root.style.setProperty('--side', '330px'); layout(); if (!app.S.sel.length || app.urlView.lat != null) map.setView(...app.startView());
UI.keys({ search: () => search.input.focus(), help }); testBar(); sync();
