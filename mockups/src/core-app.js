/* ---------- units and number formats ---------- */
const UNITS = { nautical: { n: 'Aeronautical', alt: ['ft', 1], spd: ['kt', 1], dst: ['nm', 1], vs: ['fpm', 1] }, metric: { n: 'Metric', alt: ['m', .3048], spd: ['km/h', 1.852], dst: ['km', 1.852], vs: ['m/s', .00508] }, imperial: { n: 'Imperial', alt: ['ft', 1], spd: ['mph', 1.15078], dst: ['mi', 1.15078], vs: ['fpm', 1] } };
const NF = [0, 1, 2, 3].map(d => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })), num = (v, d = 0) => NF[d].format(v);
const deg3 = v => String(Math.round(mod(v, 360)) % 360).padStart(3, '0') + '°';
const pad2 = v => String(v).padStart(2, '0');
const mmss = s => { s = Math.max(0, Math.floor(s)); return s >= 3600 ? `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}` : `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`; };
const F = { u: 'nautical',
    alt: (v, unit = true) => v == null ? null : v === 'ground' ? 'GND' : num(v * UNITS[F.u].alt[1]) + (unit ? ' ' + UNITS[F.u].alt[0] : ''),
    spd: (v, unit = true) => v == null ? null : num(v * UNITS[F.u].spd[1]) + (unit ? ' ' + UNITS[F.u].spd[0] : ''),
    dst: (v, unit = true) => v == null ? null : num(v * UNITS[F.u].dst[1], 1) + (unit ? ' ' + UNITS[F.u].dst[0] : ''),
    vs: (v, unit = true) => v == null ? null : (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v * UNITS[F.u].vs[1]), F.u === 'metric' ? 1 : 0) + (unit ? ' ' + UNITS[F.u].vs[0] : ''),
    arrow: v => v == null ? '' : v > 200 ? '▲' : v < -200 ? '▼' : '' };

/* ---------- telemetry schema: one list drives every inspector, the glossary and the parity check ---------- */
/* key: [label, group, formatter(d), meaning, flag] flag d = derived by readsb, n = not in tar1090 today */
const FIELDS = {
    flight: ['CALLSIGN', 'ident', d => d.flight || null, 'Flight identification sent by the aircraft.'],
    hex: ['ICAO', 'ident', d => d.hex.toUpperCase(), '24-bit aircraft address. A leading ~ means the address is not an ICAO address.'],
    r: ['REG', 'ident', d => d.r || null, 'Registration, from the aircraft database.'],
    country: ['COUNTRY', 'ident', d => d.country || null, 'Country of the address block.'],
    airline: ['AIRLINE', 'ident', d => d.airline || null, 'From the callsign prefix.'],
    ownOp: ['OPERATOR', 'ident', d => d.ownOp ? d.ownOp + (d.year ? ` (${d.year})` : '') : null, 'Owner or operator and year built, from the database.'],
    t: ['TYPE', 'ident', d => d.t || null, 'ICAO type designator.'],
    typeLong: ['MODEL', 'ident', d => d.typeLong || null, 'Long type name.'],
    desc: ['CLASS', 'ident', d => d.desc || null, 'Land/sea/helicopter, engine count, engine type.'],
    category: ['CATEGORY', 'ident', d => d.category ? d.category + ' ' + ({ A1: 'light', A2: 'small', A3: 'large', A4: 'high vortex', A5: 'heavy', A6: 'high perf.', A7: 'rotorcraft', B1: 'glider', B2: 'balloon', C2: 'service vehicle', C3: 'fixed obstacle' }[d.category] || '') : null, 'Emitter category.'],
    dbFlags: ['DB FLAGS', 'ident', d => d.dbFlags, 'MIL military, PIA privacy address, LADD limited data display.'],
    route: ['ROUTE', 'ident', d => APP.routeText(d) ?? '--', 'From the route lookup service, not from the aircraft.'],
    squawk: ['SQK', 'ident', d => d.squawk ? d.squawk + (EMERG[d.squawk] ? ' ' + EMERG[d.squawk] : '') : null, 'Transponder code. 7500 hijack, 7600 radio failure, 7700 emergency.'],
    emergency: ['EMERGENCY', 'ident', d => d.emergency, 'ADS-B emergency state, separate from the squawk.'],
    spi: ['IDENT', 'ident', d => d.spi ? 'ACTIVE' : 'off', 'Special position ident. The pilot pressed IDENT.', 'n'],
    alt_baro: ['ALT', 'alt', d => F.alt(d.alt_baro), 'Barometric altitude at standard pressure.'],
    alt_geom: ['ALT GEOM', 'alt', d => F.alt(d.alt_geom), 'GNSS altitude above the WGS84 ellipsoid.'],
    baro_rate: ['V/S', 'alt', d => F.vs(d.baro_rate), 'Barometric climb or descent rate.'],
    geom_rate: ['V/S GEOM', 'alt', d => F.vs(d.geom_rate), 'GNSS climb or descent rate.'],
    gs: ['GS', 'spd', d => F.spd(d.gs), 'Ground speed.'],
    ias: ['IAS', 'spd', d => F.spd(d.ias), 'Indicated airspeed (EHS).'],
    tas: ['TAS', 'spd', d => F.spd(d.tas), 'True airspeed (EHS).'],
    mach: ['MACH', 'spd', d => d.mach == null ? null : d.mach.toFixed(3), 'Mach number (EHS).'],
    wd: ['WIND DIR', 'air', d => d.wd == null ? null : deg3(d.wd), 'Direction the wind blows from. Derived from track, heading, GS and TAS.', 'd'],
    ws: ['WIND SPD', 'air', d => F.spd(d.ws), 'Derived with the wind direction.', 'd'],
    oat: ['OAT', 'air', d => d.oat == null ? null : Math.round(d.oat) + ' °C', 'Outside air temperature. Derived from TAS and Mach above Mach 0.395.', 'd'],
    tat: ['TAT', 'air', d => d.tat == null ? null : Math.round(d.tat) + ' °C', 'Total air temperature. Derived.', 'd'],
    nav_altitude_mcp: ['SEL ALT MCP', 'nav', d => F.alt(d.nav_altitude_mcp), 'Altitude dialled on the mode control panel or FCU.'],
    nav_altitude_fms: ['SEL ALT FMS', 'nav', d => F.alt(d.nav_altitude_fms), 'Altitude target from the flight management system.'],
    nav_heading: ['SEL HDG', 'nav', d => d.nav_heading == null ? null : deg3(d.nav_heading), 'Selected magnetic heading.'],
    nav_qnh: ['QNH', 'nav', d => d.nav_qnh == null ? null : `${d.nav_qnh.toFixed(1)} hPa / ${(d.nav_qnh * .02953).toFixed(2)}`, 'Altimeter setting, hPa and inHg.'],
    nav_modes: ['NAV MODES', 'nav', d => d.nav_modes == null ? null : d.nav_modes.length ? d.nav_modes.map(m => MODE_LABEL[m]).join(' ') : 'none', 'Engaged autoflight modes.'],
    track: ['TRK', 'dir', d => d.track == null ? null : deg3(d.track), 'True track over the ground.'],
    true_heading: ['HDG TRUE', 'dir', d => d.true_heading == null ? null : deg3(d.true_heading), 'True heading.'],
    mag_heading: ['HDG MAG', 'dir', d => d.mag_heading == null ? null : deg3(d.mag_heading), 'Magnetic heading (EHS).'],
    magDecl: ['MAG DECL', 'dir', d => d.magDecl == null ? null : d.magDecl.toFixed(1) + '° E', 'Magnetic declination at the aircraft.'],
    roll: ['ROLL', 'dir', d => d.roll == null ? null : Math.abs(d.roll).toFixed(1) + '°' + (d.roll > .5 ? ' R' : d.roll < -.5 ? ' L' : ''), 'Bank angle (EHS).'],
    track_rate: ['TRK RATE', 'dir', d => d.track_rate == null ? null : Math.abs(d.track_rate).toFixed(2) + '°/s' + (d.track_rate > .05 ? ' R' : d.track_rate < -.05 ? ' L' : ''), 'Rate of turn (EHS).'],
    r_dst: ['DIST', 'pos', d => F.dst(d.r_dst), 'Distance from the receiver.'],
    r_dir: ['BRG', 'pos', d => d.r_dir == null ? null : deg3(d.r_dir), 'Bearing from the receiver.'],
    lat: ['LAT', 'pos', d => d.lat == null ? null : d.lat.toFixed(4), 'Latitude.'],
    lon: ['LON', 'pos', d => d.lon == null ? null : d.lon.toFixed(4), 'Longitude.'],
    type: ['SOURCE', 'sig', d => SRC[d.type][1], 'How the position was obtained.'],
    rssi: ['RSSI', 'sig', d => d.rssi == null ? null : d.rssi.toFixed(1) + ' dBFS', 'Average signal level. Closer to zero is stronger.'],
    messageRate: ['MSG RATE', 'sig', d => d.messageRate.toFixed(1) + ' /s', 'Messages per second.'],
    messages: ['MESSAGES', 'sig', d => num(d.messages), 'Messages received since first contact.'],
    seen_pos: ['LAST POS', 'sig', d => d.seen_pos == null ? null : (d.seen_pos < 100 ? d.seen_pos.toFixed(1) : num(d.seen_pos)) + ' s', 'Age of the last position.'],
    seen: ['LAST MSG', 'sig', d => d.seen.toFixed(1) + ' s', 'Age of the last message of any kind.'],
    receiverCount: ['RECEIVERS', 'sig', d => d.receiverCount ?? null, 'Receivers that heard this aircraft (aggregator only).'],
    rId: ['RECEIVER ID', 'sig', d => d.rId ?? null, 'Receiver that sent the last position (aggregator only).'],
    version: ['ADS-B VER', 'int', d => d.version == null ? null : `v${d.version} ${['DO-260', 'DO-260A', 'DO-260B'][d.version]}`, 'ADS-B message version.'],
    nic: ['NIC', 'int', d => d.nic ?? null, 'Navigation integrity category. US rule needs 7 or more.', 'n'],
    rc: ['Rc', 'int', d => d.rc == null ? null : num(d.rc) + ' m', 'Containment radius that belongs to the NIC.'],
    nac_p: ['NACp', 'int', d => d.nac_p ?? null, 'Navigation accuracy, position. US rule needs 8 or more.'],
    nac_v: ['NACv', 'int', d => d.nac_v ?? null, 'Navigation accuracy, velocity. US rule needs 1 or more.'],
    sil: ['SIL', 'int', d => d.sil == null ? null : `${d.sil} ${d.sil_type === 'perhour' ? '/hr' : d.sil_type}`, 'Source integrity level. US rule needs 3.'],
    sda: ['SDA', 'int', d => d.sda ?? null, 'System design assurance. US rule needs 2 or more.', 'n'],
    gva: ['GVA', 'int', d => d.gva ?? null, 'Geometric vertical accuracy.', 'n'],
    nic_baro: ['NIC BARO', 'int', d => d.nic_baro == null ? null : d.nic_baro ? '1 checked' : '0 unchecked', 'Whether barometric altitude is cross-checked.'],
    pos_epoch: ['POS TIME', 'int', d => d.pos_epoch == null ? null : new Date(d.pos_epoch * 1000).toISOString().slice(11, 19) + 'Z', 'UTC time of the last position.'],
};
const GROUPS = { ident: 'Identity', alt: 'Altitude', spd: 'Speed', nav: 'Autoflight', air: 'Air data', dir: 'Direction', pos: 'Position', sig: 'Signal', int: 'Integrity' };
const MODES = [['autopilot', 'AP'], ['vnav', 'VNAV'], ['lnav', 'LNAV'], ['althold', 'ALT HOLD'], ['approach', 'APP'], ['tcas', 'TCAS']], MODE_LABEL = Object.fromEntries(MODES);

/* ---------- table columns: tar1090's 22 ---------- */
/* id: [header, title, width ch, right aligned, sort value, text] */
const COLS = {
    icao: ['ICAO', 'ICAO address', 8, 0, a => a.hex, a => a.hex.toUpperCase()],
    country: ['CC', 'Country', 4, 0, a => a.cc, a => a.cc || '--'],
    flight: ['CALLSIGN', 'Callsign', 9, 0, a => a.flight || '~', a => a.flight || '--'],
    route: ['ROUTE', 'Route', 9, 0, a => APP.routeText(a) ?? '~', a => APP.routeText(a) ?? '--'],
    registration: ['REG', 'Registration', 8, 0, a => a.r || '~', a => a.r || '--'],
    type: ['TYPE', 'Type', 6, 0, a => a.t || '~', a => a.t || '--'],
    squawk: ['SQK', 'Squawk', 6, 0, a => (EMERG[a.squawk] ? '0' : '1') + (a.squawk || '~'), a => a.squawk || '--'],
    altitude: ['ALT', 'Altitude', 9, 1, a => a.alt === 'ground' ? -1 : a.alt ?? -2, a => a.alt == null ? '--' : F.arrow(a.vs) + F.alt(a.alt, false)],
    speed: ['GS', 'Ground speed', 6, 1, a => a.gs ?? -1, a => F.spd(a.gs, false) ?? '--'],
    vert_rate: ['V/S', 'Vertical speed', 8, 1, a => a.vs ?? -1e9, a => F.vs(a.vs, false) ?? '--'],
    sitedist: ['DIST', 'Distance', 7, 1, a => a.dist ?? 1e9, a => F.dst(a.dist, false) ?? '--'],
    track: ['TRK', 'Track', 6, 1, a => a.trk ?? -1, a => a.trk == null ? '--' : deg3(a.trk)],
    msgs: ['MSGS', 'Messages', 9, 1, a => a.msgs, a => num(a.msgs)],
    seen: ['SEEN', 'Seconds since last message', 6, 1, a => a.seen, a => a.seen.toFixed(0)],
    rssi: ['RSSI', 'Signal, dBFS', 7, 1, a => a.rssi ?? -99, a => a.rssi == null ? '--' : a.rssi.toFixed(1)],
    data_source: ['SRC', 'Data source', 8, 0, a => a.src, a => SRC[a.src][0]],
    airline: ['AIRLINE', 'Airline', 18, 0, a => a.airline || '~', a => a.airline || '--'],
    military: ['FLAG', 'Database flags', 6, 0, a => a.mil ? 0 : a.pia ? 1 : a.ladd ? 2 : 9, a => a.mil ? 'MIL' : a.pia ? 'PIA' : a.ladd ? 'LADD' : ''],
    lat: ['LAT', 'Latitude', 9, 1, a => a.lat ?? -99, a => a.lat == null ? '--' : a.lat.toFixed(3)],
    lon: ['LON', 'Longitude', 10, 1, a => a.lon ?? -999, a => a.lon == null ? '--' : a.lon.toFixed(3)],
    ws: ['WS', 'Wind speed', 6, 1, a => APP.sim.detail(a, APP.now()).ws ?? -1, a => F.spd(APP.sim.detail(a, APP.now()).ws, false) ?? '--'],
    wd: ['WD', 'Wind direction', 6, 1, a => APP.sim.detail(a, APP.now()).wd ?? -1, a => { const v = APP.sim.detail(a, APP.now()).wd; return v == null ? '--' : deg3(v); }],
};
const COL_DEFAULT = ['flight', 'type', 'squawk', 'altitude', 'speed', 'sitedist', 'data_source', 'military', 'registration', 'icao', 'route', 'vert_rate', 'track', 'rssi', 'seen', 'msgs', 'country', 'airline', 'lat', 'lon', 'ws', 'wd'];

/* ---------- state ---------- */
const TEXT_FILTERS = [['callsign', 'Callsign', 'filterCallSign', a => a.flight], ['squawk', 'Squawk', 'filterSquawk', a => a.squawk], ['type', 'Type code', 'filterType', a => a.t], ['description', 'Type description', 'filterDescription', a => a.desc + ' ' + a.typeLong], ['icao', 'ICAO hex', 'filterIcao', a => a.hex], ['registration', 'Registration', 'filterRegistration', a => a.r], ['route', 'Route', 'filterRoute', a => a.route], ['country', 'Country', 'filterCountry', a => a.country], ['category', 'Category', 'filterCategory', a => a.category]];
const noFilters = () => ({ mil: false, pia: false, ladd: false, emerg: false, src: [], altMin: null, altMax: null, maxRange: null, noGround: false, noMlatAnon: false, noGps: false, text: {} });
/* layer 1: defaults.js */
const DEFAULTS = {
    profile: 'local', theme: 'day', basemap: 'light', dim: 0, overlays: ['rings', 'terrain', 'airports', 'places', 'site'], labels: true, labelExt: 1, trackLabels: false, allTracks: false, pTracks: false, heatmap: false, persist: false, lastLeg: true, vector: 0,
    colorPlanes: true, colorTrails: true, cvd: false, units: 'nautical', uiScale: 1, iconScale: 1, labelScale: 1, labelUnits: false, utc: true, utcHist: true, geomLabels: false, geomEGM: false, baroQNH: false, windSlim: false, photoApi: 'planespotters', routes: true, saver: false, multi: false, isolate: false, follow: false, sel: [], primary: null,
    inView: false, sortBy: 'sitedist', sortDir: 1, cols: COL_DEFAULT.slice(0, 8), colOrder: COL_DEFAULT.slice(), keys: true, kiosk: false, hideUI: false, hoverCard: true, infoBlock: true, wideInfo: false, shareAddr: false, autoselect: false, updateLocation: false, webgl: true, debugTracks: false, debugAll: false, debug: false, debugPos: false, debugJump: false, trace: false, leg: 0, heatAlpha: 1, heatRadius: 7, showGrid: false, tableFull: false, smooth: true, rot: 0, empty: false,
    simStale: false, simTiles: false,
};
const PERSIST = ['theme', 'basemap', 'dim', 'overlays', 'labels', 'labelExt', 'trackLabels', 'persist', 'lastLeg', 'vector', 'colorPlanes', 'colorTrails', 'cvd', 'units', 'uiScale', 'iconScale', 'labelScale', 'labelUnits', 'utc', 'utcHist', 'geomLabels', 'geomEGM', 'baroQNH', 'windSlim', 'photoApi', 'routes', 'saver', 'inView', 'sortBy', 'sortDir', 'cols', 'colOrder', 'keys', 'hoverCard', 'infoBlock', 'wideInfo', 'shareAddr', 'autoselect', 'updateLocation', 'webgl', 'debugTracks', 'debugAll', 'debug', 'debugPos', 'debugJump', 'smooth', 'panelW'];
/* these three differ by profile, so each profile keeps its own choice and a look at Global never changes Local */
const PER_PROFILE = { local: { sortBy: 'sitedist', sortDir: 1, inView: false }, global: { sortBy: 'altitude', sortDir: -1, inView: true } };
/* stored and linked values pass one check: known key, right type, inside the range of the control */
const LIMIT = { dim: [0, .8], labelExt: [0, 3], vector: [0, 5], uiScale: [.7, 2], iconScale: [.5, 3], labelScale: [.5, 3], panelW: [320, 1000], leg: [0, 99] };
const SITE_LAYERS = ['rings', 'terrain', 'range', 'site'], OVERLAYS = [...SITE_LAYERS, 'airspace', 'artcc', 'tfr', 'nexrad', 'airports', 'places', 'grid'];
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), among = (...L) => v => L.includes(v), str = v => typeof v === 'string';
const ONE_OF = { profile: among('local', 'global'), theme: among('day', 'dark', 'night'), photoApi: among('planespotters', 'planespotting', 'off'), sortDir: among(1, -1), basemap: v => own(BASEMAPS, v), units: v => own(UNITS, v), sortBy: v => own(COLS, v), primary: str };
const LIST_OF = { overlays: v => OVERLAYS.includes(v), cols: v => own(COLS, v), colOrder: v => own(COLS, v), sel: str };
function clean(L) {
    const o = {}; if (!L || typeof L !== 'object' || Array.isArray(L)) return o;
    for (const k of Object.keys(L)) {
        const v = L[k]; if (own(ONE_OF, k)) { if (ONE_OF[k](v)) o[k] = v; }
        else if (own(LIST_OF, k)) { if (!Array.isArray(v)) continue; const a = [...new Set(v.filter(LIST_OF[k]))]; if (a.length || k === 'overlays') o[k] = k === 'colOrder' ? [...a, ...COL_DEFAULT.filter(c => !a.includes(c))] : a; }
        else if (own(LIMIT, k)) { if (Number.isFinite(v)) o[k] = clamp(v, ...LIMIT[k]); } else if (k === 'rot') { if (Number.isFinite(v)) o.rot = mod(v, 360); }
        else if (typeof DEFAULTS[k] === 'boolean' && typeof v === 'boolean') o[k] = v;
    }
    return o;
}
/* shortcut: this catches (x+)+ but not every slow pattern; run the match in a worker with a time limit if one gets through */
const rxProblem = p => { if (p.length > 200) return 'longer than 200 characters'; if (/\((?:[^()\\]|\\.)*(?:[+*]|\{\d+,\d*\})(?:[^()\\]|\\.)*\)(?:[+*]|\{\d+,)/.test(p)) return 'a repeat inside a repeat can freeze the page'; try { new RegExp(p, 'i'); return ''; } catch (e) { return e.message.replace(/^Invalid regular expression: /, ''); } };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: session only */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* same */ } } };
let APP;
class App extends Emitter {
    constructor(cfg) {
        super(); APP = this; this.cfg = cfg; this.key = 'tar1090-mock-' + cfg.id; this.usp = new Map([...new URLSearchParams(location.search)].map(([k, v]) => [k.toLowerCase(), v]));
        /* precedence: defaults.js, then config.js, then localStorage, then the URL. A URL value is never written to storage. */
        const raw = this.usp.has('reset') ? (store.del(this.key), null) : store.get(this.key), saved = clean(raw), savedG = clean(raw?.global), url = this.readUrl(), G = url.profile === 'global'; if (Object.keys(savedG).length) saved.global = savedG;
        this.origin = {}; this.S = { ...structuredClone(DEFAULTS), f: noFilters() };
        for (const [name, layer] of [['config', cfg.config || {}], ['stored', saved], ...(G ? [['config', PER_PROFILE.global], ['stored', savedG]] : []), ['link', { ...clean(url), ...(url.f && { f: url.f }) }]]) for (const k in layer) if (layer[k] !== undefined && (k in this.S || k === 'panelW' || k === 'f')) { this.S[k] = layer[k]; this.origin[k] = name; }
        this.urlView = url._view; this.stored = saved; F.u = this.S.units;
        if (this.origin.theme && !this.origin.basemap) this.S.basemap = this.themeMap(this.S.theme);
        this.sim = new Sim(); this.shift = 0; this.feedAt = Date.now(); this.vis = []; this.acked = new Set(); this.cellsM = new Map(); this.cellQ = []; this.cellBusy = 0; this.replay = { on: false, t: Date.now(), playing: false, speed: 30 }; this.catch = null; this.hist = new Map();
        this.sim.setProfile(this.S.profile, this.S.empty);
    }
    themeMap(t) { return (this.cfg.themeMaps || { day: 'light', dark: 'dark', night: 'night' })[t]; }
    readUrl() {
        const u = this.usp, has = k => u.has(k.toLowerCase()), g = k => u.get(k.toLowerCase()), o = {}, flag = (k, p, v = true) => { if (has(p)) o[k] = /^(0|false|off)$/i.test(g(p)) ? !v : v; }, n = (k, p) => { if (has(p) && isFinite(parseFloat(g(p)))) o[k] = parseFloat(g(p)); };
        flag('labels', 'enableLabels'); n('labelExt', 'extendedLabels'); if (o.labelExt != null) o.labelExt = clamp(o.labelExt + 1, 0, 3); flag('trackLabels', 'trackLabels'); flag('allTracks', 'allTracks'); flag('pTracks', 'pTracks'); flag('heatmap', 'heatmap'); if (has('realHeat')) o.heatmap = true; flag('persist', 'noVanish'); flag('inView', 'tableInView'); flag('kiosk', 'kiosk'); flag('hideUI', 'hideButtons'); flag('showGrid', 'showGrid'); flag('autoselect', 'autoselect'); flag('hideSide', 'hideSidebar'); this.hideSidebar = has('hideSidebar');
        n('uiScale', 'scale'); if (has('largeMode')) o.uiScale = 1 + .2 * (parseFloat(g('largeMode')) - 1 || 0); if (has('kiosk') && !has('scale')) o.uiScale = 1.35; if (o.uiScale) o.uiScale = clamp(o.uiScale, .7, 2); n('iconScale', 'iconScale'); n('labelScale', 'labelScale'); n('rot', 'mapOrientation'); if (has('showTrace')) o.trace = true; n('leg', 'leg'); if (has('mapDim')) o.dim = clamp(parseFloat(g('mapDim')) || .4, 0, .8); n('panelW', 'sidebarWidth');
        if (has('baseMap')) { const b = g('baseMap').toLowerCase(), M = { osm: 'light', light: 'light', dark: 'dark', esri: 'sat', sat: 'sat', vfr_sectional: 'chart', chart: 'chart', outline: 'outline', openfreemapdark: 'dark', openfreemappositron: 'light' }; const k = Object.keys(BASEMAPS).find(x => x.toLowerCase() === b); if (k || own(M, b)) o.basemap = k || M[b]; }
        if (has('overlays')) o.overlays = [...new Set([...DEFAULTS.overlays, ...g('overlays').split(',').map(s => ({ tfrs: 'tfr', us_artcc: 'artcc', rainviewer_radar: 'nexrad', openaip: 'airspace' })[s] || s)])];
        if (has('sortBy')) o.sortBy = g('sortBy'); if (has('sortByReverse')) o.sortDir = -1;
        const f = noFilters(); let any = false; const sf = (k, v) => { f[k] = v; any = true; }, sn = (k, p) => { const v = has(p) ? parseFloat(g(p)) : NaN; if (isFinite(v)) sf(k, v); };
        sn('altMin', 'filterAltMin'); sn('altMax', 'filterAltMax'); sn('maxRange', 'filterMaxRange'); if (has('filterNoGround')) sf('noGround', true); if (has('filterNoAnonMlat')) sf('noMlatAnon', true); if (has('filterSources')) sf('src', g('filterSources').split(',').filter(s => own(SRC, s))); if (has('nogpsOnly')) sf('noGps', true);
        if (has('filterDbFlag')) for (const x of g('filterDbFlag').split(',')) if (['military', 'pia', 'ladd'].includes(x)) sf(x === 'military' ? 'mil' : x, true); if (has('mil')) sf('mil', true); if (has('filterEmergency')) sf('emerg', true);
        for (const [k, , p] of TEXT_FILTERS) if (has(p)) { f.text[k] = g(p); any = true; } if (any) o.f = f;
        if (has('icao')) { o.sel = g('icao').toLowerCase().split(',').filter(Boolean).slice(0, 60); o.primary = o.sel.at(-1); o.isolate = has('isolate') || (!has('noIsolation') && !has('replay') && !has('r')); if (o.sel.length > 1) o.multi = true; }
        const lat = parseFloat(g('lat')), lon = parseFloat(g('lon')), zm = parseFloat(g('zoom')), ap = has('airport') && AIRPORTS.find(a => [a[0], 'K' + a[0]].includes(g('airport').toUpperCase())), here = Math.abs(lat) <= 85 && Math.abs(lon) <= 360; o._view = { lat: here ? lat : ap ? ap[2] : null, lon: here ? lon : ap ? ap[3] : null, z: isFinite(zm) ? zm : null };
        /* mock-only parameters */
        if (/^(local|global)$/.test(g('profile') || '')) o.profile = g('profile'); if (/^(day|dark|night)$/.test(g('theme') || '')) o.theme = g('theme'); flag('cvd', 'cvd'); flag('saver', 'saver'); flag('simStale', 'stale'); if (g('tiles') === 'off') o.simTiles = true; flag('empty', 'empty'); return o;
    }
    start(map) {
        this.map = map; const v = this.urlView; map.rot = this.S.rot; map.setView(...this.startView()); map.tiles.offline = this.S.simTiles;
        if (this.S.simStale) { this.S.simStale = false; this.set({ simStale: true }); }
        this.wake(); if (this.usp.has('replay') || this.usp.has('r')) { this.setReplay({ on: true, playing: !this.usp.has('replaypaused'), speed: clamp(parseFloat(this.usp.get('replayspeed')) || 30, .1, 1000), t: this.parseReplay(this.usp.get('replay') || '') }); }
        const s = this.S.sel.length && this.sim.byHex.get(this.S.primary); if (s && v.lat == null && s.lat != null) map.setView(s.lat, s.lon, v.z ?? 8.5);
        document.addEventListener('visibilitychange', () => document.hidden ? this.sleep() : this.wakeUp()); this.on('change', (k, mine) => this.persist(mine || k)); let at; map.on('view', () => { if (this.S.shareAddr) { clearTimeout(at); at = setTimeout(() => this.address(), 500); } }); this.awake(); const smooth = () => { requestAnimationFrame(smooth); if (document.hidden || !this.S.smooth || this.S.saver || this.stale() || this.replay.on || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const n = performance.now(); if (n - (this._sm || 0) < 90) return; this._sm = n; if (map.drawn > 320 || map.z < 6.5) return; const dt = clamp((n - this.stepAt) / 1000, 0, 1.3); for (const a of this.vis) if (a.vx != null) { a.x = a.x0 + a.vx * dt; a.y = a.y0 + a.vy * dt; } map.dirtyLive(); }; smooth();
    }
    startView() { const v = this.urlView, d = this.home(); return [v.lat ?? d[0], v.lon ?? d[1], v.z ?? d[2]]; }
    /* a kiosk keeps the screen on where the browser allows it (secure pages only) */
    awake() { if (this.S.kiosk && !document.hidden && isSecureContext) navigator.wakeLock?.request('screen').catch(() => { /* refused: nothing to do */ }); }
    home() { const w = this.map?.W || innerWidth; return this.S.profile === 'local' ? [SITE.lat + .1, SITE.lon + .25, w < 600 ? 7.6 : 8.2] : w < 600 ? [40, -88, 3.6] : [38, -92, 4.6]; }
    parseReplay(s) { const m = /(\d{4})-(\d\d)-(\d\d)-(\d\d):(\d\d)/.exec(s); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : Date.now() - 3600e3; }
    /* ----- clock and feed ----- */
    wall() { return Date.now() + this.shift; }
    now() { return this.replay.on ? this.replay.t : this.feedT ?? this.wall(); }
    wake() { clearInterval(this.iv); this.tick(); this.iv = setInterval(() => this.tick(), 1000); }
    sleep() { clearInterval(this.iv); this.sleptAt = Date.now(); }
    wakeUp() { const g = (Date.now() - (this.sleptAt || Date.now())) / 1000; this.wake(); this.awake(); if (g > 5) this.catchUp(g); }
    /* filling a gap needs an answer from the server, so a dead feed stays as it is */
    catchUp(gap) { if (this.S.simStale || this.replay.on) return this.emit('tick'); const to = this.wall(), from = to - gap * 1000; this.catch = { gap: Math.round(gap) }; this.gapSpan = [from, to]; this.announce(`Catching up ${Math.round(gap)} seconds`); this.emit('change', ['catch']); setTimeout(() => { this.catch = null; this.step(); this.emit('change', ['catch']); setTimeout(() => { this.gapSpan = null; this.map.dirtyLive(); this.emit('toast', `${Math.round(gap)} s of trail filled from history`); }, 1800); }, 1400); }
    age() { return this.S.simStale ? (this.wall() - this.feedAt) / 1000 : 0; }
    feed() { const a = this.age(); return this.replay.on ? 'replay' : this.catch ? 'catch' : a >= 60 ? 'offline' : a >= 15 ? 'stale' : a >= 3 ? 'late' : 'live'; }
    stale() { return this.age() >= 15 && !this.replay.on; }
    tick() {
        if (this.replay.on) { if (this.replay.playing) { this.replay.t += 1000 * this.replay.speed; const end = this.wall(); if (this.replay.t >= end) { this.replay.t = end; this.replay.playing = false; } } this.step(this.replay.speed); }
        else if (!this.S.simStale) { if (!this.catch) this.step(1); }
        else { const s = Math.floor(this.age()); for (const [k, t] of [[15, 'Feed stale. No data for 15 seconds.'], [60, 'Feed offline. No data for one minute.'], [300, 'Feed offline. No data for five minutes.']]) if (s >= k && this.said < k) { this.said = k; this.announce(t); } if (s === 15 || s === 16) this.map.dirtyLive(); }
        this.autoSelect(); this.emit('tick');
    }
    /* ?autoselect: every 5 s, the aircraft nearest the middle of the map, as tar1090 does */
    autoSelect() { if (!this.S.autoselect || this.S.multi || !this.map || Date.now() - (this.autoAt || 0) < 5000) return; this.autoAt = Date.now(); const c = this.map.center(); let b = null, d = 1e9; for (const a of this.vis) { if (a.lat == null || a.seenPos > 20) continue; const q = distNm(c[0], c[1], a.lat, a.lon); if (q < d) { d = q; b = a; } } if (b && b.hex !== this.S.primary) this.set({ sel: [b.hex], primary: b.hex }); }
    fetchNow() { if (this.S.simStale) return this.emit('toast', 'Still no data. Turn off Simulate Stale Feed to recover.'); this.step(1); this.emit('toast', 'Fetched'); }
    /* only an answer from the feed moves its clock. Without one, live time stands still at the last good data */
    step(dt = 1) {
        if (!this.replay.on && !this.S.simStale) { this.feedAt = this.wall(); this.liveT = this.feedAt; }
        this.feedT = this.replay.on ? this.replay.t : this.liveT ??= this.wall(); this.sim.step(this.feedT, dt); this.stepAt = performance.now();
        for (const a of this.sim.list) { if (a.lat == null) continue; a.x0 = a.x; a.y0 = a.y; const m = a.gs / 3600 / (21639 * Math.cos(a.lat * D2R)), t = (a.trk || 0) * D2R; a.vx = m * Math.sin(t); a.vy = -m * Math.cos(t); }
        this.refilter(); this.track(); const p = this.prim(); if (this.S.follow && p?.lat != null && !this.map.ptr.size) { const c = this.map.center(); if (distNm(c[0], c[1], p.lat, p.lon) * this.map.nmPx(p.lat) > 3) this.map.flyTo(p.lat, p.lon, null, 260); }
        if (!this.replay.on) for (const a of this.sim.list) if (EMERG[a.squawk]) { const k = a.hex + a.squawk; if (!this.seenEm?.has(k)) { (this.seenEm ??= new Set()).add(k); this.announce(`Emergency. ${a.flight || a.hex} squawking ${a.squawk.split('').join(' ')}, ${({ 7500: 'hijack', 7600: 'radio failure', 7700: 'general emergency' })[a.squawk]}.`, true); } }
        this.map.dirtyLive();
    }
    /* 60-sample altitude and rate history for the sparkline, only for selected aircraft */
    track() { for (const h of this.S.sel) { const a = this.sim.byHex?.get(h); if (!a) continue; let q = this.hist.get(h); if (!q || this.replay.on) { q = []; if (typeof a.alt === 'number' || a.gnd) { const T = this.sim.trail(a, this.now(), 120, 2); for (let i = 1; i < T.length; i++) q.push([T[i][2] || 0, ((T[i][2] || 0) - (T[i - 1][2] || 0)) / Math.max(1, (T[i][3] - T[i - 1][3]) / 1000) * 60]); q = q.slice(-60); } this.hist.set(h, q); } else { q.push([a.gnd ? 0 : a.alt, a.vs || 0]); if (q.length > 60) q.shift(); } } }
    /* ----- filters ----- */
    compile() { this.rx = {}; this.rxErr = {}; for (const [k] of TEXT_FILTERS) { const p = this.S.f.text[k]; if (!p) continue; const e = k === 'route' && (this.S.saver || !this.S.routes) ? 'needs Route lookup on and Data Saver off' : rxProblem(p); if (e) this.rxErr[k] = e; else this.rx[k] = new RegExp(p, 'i'); } }
    /* distance needs a receiver position, so the range filter rests in Global */
    range() { return this.S.profile === 'local' ? this.S.f.maxRange : null; }
    pass(a) {
        const f = this.S.f, rng = this.range(); if (this.S.isolate && this.S.sel.length) return this.S.sel.includes(a.hex);
        if ((f.mil || f.pia || f.ladd) && !((f.mil && a.mil) || (f.pia && a.pia) || (f.ladd && a.ladd))) return false; if (f.emerg && !EMERG[a.squawk]) return false; if (f.src.length && !f.src.includes(a.src)) return false;
        if (f.noGround && a.gnd) return false; if (f.noMlatAnon && a.src === 'mlat' && a.hex[0] === '~') return false; if (f.altMin != null || f.altMax != null) { const v = a.gnd ? 0 : a.alt; if (v == null || (f.altMin != null && v < f.altMin) || (f.altMax != null && v > f.altMax)) return false; } if (rng != null && (a.dist == null || a.dist > rng)) return false; if (f.noGps && !(a.src === 'adsb' && a.emergency === 'nordo')) return false;
        for (const [k, , , g] of TEXT_FILTERS) if (this.rx[k] && !this.rx[k].test(g(a) || '')) return false; return true;
    }
    refilter() { if (!this.rx) this.compile(); const S = this.S; this.vis = this.sim.list.filter(a => (S.profile !== 'global' || S.sel.includes(a.hex) || this.loaded(a)) && this.pass(a)); if (S.profile === 'global') this.needCells(); }
    filterCount() { const f = this.S.f; return (f.mil ? 1 : 0) + (f.pia ? 1 : 0) + (f.ladd ? 1 : 0) + (f.emerg ? 1 : 0) + (f.src.length ? 1 : 0) + (f.altMin != null || f.altMax != null ? 1 : 0) + (this.range() != null ? 1 : 0) + (f.noGround ? 1 : 0) + (f.noMlatAnon ? 1 : 0) + (f.noGps ? 1 : 0) + Object.keys(this.rx || {}).length; }
    filterTags() { const f = this.S.f, o = []; const t = (l, p, bad) => o.push([l, p, bad]); if (f.mil) t('MIL', { mil: false }); if (f.pia) t('PIA', { pia: false }); if (f.ladd) t('LADD', { ladd: false }); if (f.emerg) t('EMERG', { emerg: false }); for (const s of f.src) t(SRC[s][0], { src: f.src.filter(x => x !== s) }); if (f.altMin != null || f.altMax != null) t(`ALT ${f.altMin != null ? num(f.altMin) : '0'}–${f.altMax != null ? num(f.altMax) : 'MAX'}`, { altMin: null, altMax: null }); if (this.range() != null) t(`< ${f.maxRange} NM`, { maxRange: null }); if (f.noGround) t('NO GROUND', { noGround: false }); if (f.noMlatAnon) t('NO ANON MLAT', { noMlatAnon: false }); if (f.noGps) t('NO GPS', { noGps: false }); for (const [k, l] of TEXT_FILTERS) if (f.text[k]) t(`${l.toUpperCase()} ${f.text[k].slice(0, 40)}`, { text: { ...f.text, [k]: '' } }, this.rxErr?.[k]); return o; }
    setF(p) { this.S.f = { ...this.S.f, ...p }; this.compile(); this.set({ f: this.S.f }); }
    resetFilters() { this.S.f = noFilters(); this.compile(); this.set({ f: this.S.f, isolate: false }); this.emit('toast', 'Filters reset'); }
    /* the h key keeps the zoom, as tar1090 does; the Reset View button sets it back too */
    resetView(keepZoom) { const h = this.home(); this.set({ follow: false, rot: 0 }); this.map.rot = 0; this.map.flyTo(h[0], h[1], keepZoom ? this.map.z : h[2]); this.emit('toast', 'View reset'); }
    /* ----- viewport-bounded loading, as globeIndex does it ----- */
    cellSize() { return this.map.z < 3.4 ? 45 : 10; }
    cellKey(la, lo, s) { return s + '/' + Math.floor(la / s) + '/' + Math.floor(mod(lo + 180, 360) / s); }
    loaded(a) { if (a.lat == null) return false; return this.cellsM.get(this.cellKey(a.lat, a.lon, 10))?.ok || this.cellsM.get(this.cellKey(a.lat, a.lon, 45))?.ok; }
    needCells() {
        const s = this.cellSize(), m = this.map, b = m.bounds(), la0 = Math.max(-80, yLat(Math.min(1, b[3]))), la1 = Math.min(80, yLat(Math.max(0, b[1]))), w = Math.min(1, b[2] - b[0]), lo0 = b[0] * 360 - 180, want = [], c = m.ll(m.W / 2, m.H / 2), now = Date.now(), hold = this.S.simStale; this.inCells = [];
        for (let i = Math.floor(la0 / s); i <= Math.floor(la1 / s); i++) for (let j = Math.floor(lo0 / s); j <= Math.floor((lo0 + w * 360) / s); j++) { const la = i * s, lo = j * s, k = this.cellKey(la + .01, mod(lo + .01 + 180, 360) - 180, s); let q = this.cellsM.get(k); if (!q) { q = { la, lo, s, ok: false, k, due: 1, tries: 0 }; this.cellsM.set(k, q); } if (!q.ok && q.due && now >= q.due && !hold) { q.due = 0; want.push([Math.hypot(la + s / 2 - c[0], lo + s / 2 - c[1]), q]); } if (!this.inCells.includes(q)) this.inCells.push(q); }
        want.sort((a, b2) => a[0] - b2[0]); this.cellQ.push(...want.map(x => x[1])); this.pumpCells();
    }
    pumpCells() { while (this.cellBusy < 6 && this.cellQ.length) { const q = this.cellQ.shift(); this.cellBusy++; setTimeout(() => { this.cellBusy--; q.ok = !this.S.simStale; if (!q.ok) q.due = Date.now() + Math.min(30e3, 2000 * 2 ** q.tries++); this.pumpCells(); if (!this.cellT) this.cellT = setTimeout(() => { this.cellT = 0; this.refilter(); this.map.dirty(); this.emit('tick'); }, 120); }, 60 + Math.random() * 160); } }
    areas() { const c = this.inCells || []; return [c.filter(q => q.ok).length, c.length]; }
    /* ----- selection ----- */
    prim() { return this.S.primary ? this.sim.byHex?.get(this.S.primary) : null; }
    get(h) { return this.sim.byHex?.get(h); }
    select(h, add) { let s = this.S.sel; if (add || this.S.multi) { s = s.includes(h) ? s.filter(x => x !== h) : [...s, h]; } else s = [h]; const primary = s.includes(h) ? h : s.at(-1) || null; this.set({ sel: s, primary, multi: this.S.multi || (!!add && s.length > 1), isolate: s.length ? this.S.isolate : false, follow: s.length ? this.S.follow && primary === this.S.primary : false }); this.track(); }
    deselect() { this.set({ sel: [], primary: null, isolate: false, follow: false, multi: false }); }
    /* goto never deselects: in multi-select an aircraft that is already selected only becomes the primary one */
    goto(h) { this.S.sel.includes(h) ? this.set({ primary: h }) : this.select(h); this.fly(h); }
    fly(h) { const a = this.get(h); if (a?.lat != null) this.map.flyTo(a.lat, a.lon, Math.max(this.map.z, this.S.profile === 'local' ? 9 : 6.5)); }
    follow(on = !this.S.follow) { const a = this.prim(); if (!a || a.lat == null) return; this.set({ follow: on }); if (on) this.map.flyTo(a.lat, a.lon, Math.max(this.map.z, 8)); }
    closest(n = 12) { const A = this.S, c = this.map.center(), R = a => (EMERG[a.squawk] ? -1e6 : 0) + (a.dist ?? distNm(c[0], c[1], a.lat, a.lon)) + (a.gnd ? 500 : 0); return this.vis.filter(a => a.lat != null && (A.profile === 'local' || this.map.inView(a))).map(a => [R(a), a]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]); }
    routeText(a) { return this.S.saver ? 'HELD' : !this.S.routes ? 'OFF' : a.route || null; }
    /* ----- trace: one aircraft's day, cut into legs at every stop on the ground ----- */
    legs(a) { const T = a ? this.sim.trail(a, this.now(), 86400, this.S.profile === 'local' ? 10 : 300) : [], L = []; let s = null, q = T[0]; for (const p of T) { if (!p[4] && s == null) s = q[3]; if (p[4] && s != null) { L.push([s, p[3]]); s = null; } q = p; } if (s != null) L.push([s, q[3]]); return L.length || !T.length ? L : [[T[0][3], q[3]]]; }
    stepLeg(d) { this.set({ trace: true, leg: mod(Math.min(this.S.leg, this.legs(this.prim()).length) + d, this.legs(this.prim()).length + 1) }); }
    traceSpan() { const a = this.S.trace && this.prim(), L = a ? this.legs(a) : [], g = Math.min(this.S.leg, L.length); return !L.length ? null : g ? L[g - 1] : [L[0][0], L.at(-1)[1]]; }
    playTrace() { const w = this.traceSpan(); if (w) this.setReplay({ on: true, playing: true, speed: 10, t: w[0] + 10e3 }); }
    /* ----- state changes ----- */
    set(p) {
        const S = this.S, keys = [], derived = new Set(); for (const k in p) if (k === 'f' || S[k] !== p[k]) { S[k] = p[k]; keys.push(k); } if (!keys.length) return; const has = k => keys.includes(k);
        if (has('units')) F.u = S.units; if (has('theme') && !has('basemap')) { S.basemap = this.themeMap(S.theme); keys.push('basemap'); }
        if (has('profile') || has('empty')) { this.sim.setProfile(S.profile, S.empty); S.sel = []; S.primary = null; S.isolate = S.follow = S.multi = false; this.hist.clear(); this.seenEm = null; this.acked.clear(); this.cellsM.clear(); this.cellQ.length = 0; keys.push('sel'); if (has('profile')) { const D = PER_PROFILE[S.profile], mine = (S.profile === 'global' ? this.stored.global : this.stored) || {}; for (const k in D) { S[k] = mine[k] ?? D[k]; keys.push(k); derived.add(k); } } if (this.map) { const h = this.home(); this.map.setView(...h); this.step(0); } }
        if (has('simStale')) { if (S.simStale) { this.liveT ??= this.wall(); this.feedT ??= this.liveT; this.feedAt = this.wall() - 11e3; this.said = 0; } else { const g = (this.wall() - this.feedAt) / 1000; this.feedAt = this.wall(); this.announce('Feed live again'); if (g > 5) this.catchUp(g); } }
        if (has('primary') && !has('leg')) S.leg = 0; if (has('kiosk')) this.awake();
        if (has('simTiles') && this.map) { this.map.tiles.offline = S.simTiles; this.map.tiles.clear(); }
        if (has('rot') && this.map) this.map.rot = S.rot; if (has('saver') && S.saver) this.emit('toast', 'Data Saver on. Photos, weather and route lookups are held.');
        if (has('routes') || has('saver')) this.compile(); this.refilter(); if (this.map) this.map.dirty(); this.emit('change', keys, keys.filter(k => !derived.has(k)));
    }
    redrawHeat() { this.map.dirtyBase(); this.emit('toast', 'Heatmap redrawn'); }
    toggle(k) { this.set({ [k]: !this.S[k] }); }
    overlay(k, on) { const o = this.S.overlays, h = o.includes(k); if (on === undefined) on = !h; if (on !== h) this.set({ overlays: on ? [...o, k] : o.filter(x => x !== k) }); }
    /* only what the user changed is stored. The tile grid is a check, not a preference, so it lasts one visit */
    persist(keys) { let w = false; for (const k of keys) if (PERSIST.includes(k)) { const t = this.S.profile === 'global' && k in PER_PROFILE.local ? this.stored.global ??= {} : this.stored; t[k] = k === 'overlays' ? this.S[k].filter(o => o !== 'grid') : this.S[k]; w = true; } if (w) store.set(this.key, this.stored); this.address(); }
    address() { if (this.S.shareAddr) { try { history.replaceState(null, '', this.shareUrl()); } catch { /* file:// may refuse */ } } }
    setReplay(p) { const was = this.replay.on; Object.assign(this.replay, p); if (was !== this.replay.on) this.hist.clear(); this.step(0); this.emit('change', ['replay']); this.emit('tick'); }
    /* ----- share ----- */
    shareUrl() {
        const c = this.map.center(), S = this.S, f = S.f, q = [], add = (k, v) => q.push(v === undefined ? k : `${k}=${encodeURIComponent(v).replace(/%2C/g, ',').replace(/%3A/g, ':')}`);
        if (this.replay.on) { const d = new Date(this.replay.t).toISOString(); add('replay', d.slice(0, 10) + '-' + d.slice(11, 16)); if (this.replay.speed !== 30) add('replaySpeed', this.replay.speed); if (!this.replay.playing) add('replayPaused'); }
        if (S.sel.length) { add('icao', S.sel.join(',')); if (!S.isolate) add('noIsolation'); else if (this.replay.on) add('isolate'); if (S.trace) { add('showTrace', new Date(this.now()).toISOString().slice(0, 10)); if (S.leg) add('leg', S.leg); } } add('lat', c[0].toFixed(3)); add('lon', c[1].toFixed(3)); add('zoom', this.map.z.toFixed(1)); if (S.rot) add('mapOrientation', S.rot);
        if (f.altMin != null) add('filterAltMin', f.altMin); if (f.altMax != null) add('filterAltMax', f.altMax); if (this.range() != null) add('filterMaxRange', f.maxRange); if (f.noGround) add('filterNoGround'); if (f.noMlatAnon) add('filterNoAnonMlat'); if (f.src.length) add('filterSources', f.src.join(',')); const db = [f.mil && 'military', f.pia && 'pia', f.ladd && 'ladd'].filter(Boolean); if (db.length) add('filterDbFlag', db.join(',')); if (f.noGps) add('nogpsOnly'); if (f.emerg) add('filterEmergency'); for (const [k, , p] of TEXT_FILTERS) if (f.text[k]) add(p, f.text[k]);
        if (S.allTracks) add('allTracks'); if (S.pTracks) add('pTracks'); if (S.heatmap) add('heatmap'); if (S.profile === 'global') add('profile', 'global'); return location.href.replace(/[?#].*$/, '') + '?' + q.join('&');
    }
    async share() {
        const u = this.shareUrl(); let ok = false; try { if (navigator.clipboard && isSecureContext) { await navigator.clipboard.writeText(u); ok = true; } } catch { /* fall through */ }
        if (!ok) { const t = el('textarea', { style: 'position:fixed;left:0;top:0;opacity:0;font-size:16px', 'aria-hidden': 'true', readonly: true }); t.value = u; document.body.append(t); const had = document.activeElement; t.select(); try { ok = document.execCommand('copy'); } catch { /* fall through */ } t.remove(); had?.focus?.(); }
        ok ? this.emit('toast', 'Link copied: ' + ['view', this.filterCount() && 'filters', this.replay.on && 'replay time', this.S.sel.length && `${this.S.sel.length} aircraft`].filter(Boolean).join(', '), u) : this.emit('sharefail', u); this.lastShare = u; return u;
    }
    /* ----- search ----- */
    search(q) {
        q = q.trim(); if (!q) return []; const Q = q.toUpperCase(), out = [], m = /^(-?\d{1,2}(?:\.\d+)?)[ ,]+(-?\d{1,3}(?:\.\d+)?)$/.exec(q); if (m) out.push({ k: 'go', t: `Go to ${m[1]}, ${m[2]}`, s: 'COORD', run: () => this.map.flyTo(+m[1], +m[2], Math.max(this.map.z, 9)) });
        const rank = [], N = this.sim.list; for (const a of N) { const v = [a.flight, a.hex.toUpperCase(), a.r, a.t, a.squawk]; let b = 9; v.forEach((x, i) => { if (!x) return; if (x === Q) b = Math.min(b, i * .1); else if (x.startsWith(Q)) b = Math.min(b, 1 + i * .1); else if (Q.length > 2 && x.includes(Q)) b = Math.min(b, 2 + i * .1); }); if (Q.length > 3 && b > 8 && (a.op || '').toUpperCase().includes(Q)) b = 3; if (b < 9) rank.push([b, a]); }
        rank.sort((a, b) => a[0] - b[0]); for (const [, a] of rank.slice(0, 7)) out.push({ k: 'ac', a, t: a.flight || a.hex.toUpperCase(), s: [a.t, a.r, a.alt == null ? '' : F.alt(a.alt)].filter(Boolean).join('  '), run: () => this.goto(a.hex) });
        for (const p of AIRPORTS) if (Q.length > 1 && (p[0].startsWith(Q) || ('K' + p[0]).startsWith(Q) || p[1].toUpperCase().includes(Q))) out.push({ k: 'go', t: `Go to ${p[0]}`, s: p[1], run: () => this.map.flyTo(p[2], p[3], 11.5) }); if (this.S.profile === 'global') for (const h of HUBS) if (h.i.startsWith(Q) && Q.length > 1 && !AIRPORTS.some(p => p[0] === h.i)) out.push({ k: 'go', t: `Go to ${h.i}`, s: 'AIRPORT', run: () => this.map.flyTo(h.la, h.lo, 8) });
        if (rank.length > 1 || /[\^$|*()[\]]/.test(q)) { const pat = /[\^$|*()[\]]/.test(q) ? q : '^' + Q; out.push({ k: 'filter', t: `Filter callsign ${pat}`, s: 'REGEX', run: () => this.setF({ text: { ...this.S.f.text, callsign: pat } }) }); } return out.slice(0, 10);
    }
    random() { const v = this.vis.filter(a => a.lat != null && !a.gnd); if (v.length) { const a = v[Math.floor(Math.random() * v.length)]; this.goto(a.hex); } }
    /* one polite and one assertive region; repeats are dropped and polite messages are spaced out */
    announce(t, urgent) { const id = urgent ? '#say-now' : '#say'; const n = $(id); if (!n) return; if (urgent) { this.aq = [...(this.aq || []), t]; if (this.aT) return; const go = () => { const m = this.aq.shift(); if (!m) { this.aT = 0; return; } n.textContent = m; this.aT = setTimeout(go, 4000); }; go(); } else { const w = Math.max(0, (this.sayAt || 0) + 3000 - Date.now()); clearTimeout(this.sT); this.sT = setTimeout(() => { this.sayAt = Date.now(); n.textContent = t; }, w); } }
    emergencies() { return this.replay.on ? [] : this.sim.list.filter(a => EMERG[a.squawk] && !this.acked.has(a.hex + a.squawk) && a.hex !== this.S.primary && (this.S.profile !== 'global' || a.lat != null)); }
    json(a) { const d = this.sim.detail(a, this.now()); return JSON.stringify(d, null, 1); }
    kml(a, kind) { const T = this.sim.trail(a, this.now(), 14400, 20), z = v => Math.round((v || 0) * .3048 * (kind === 'baro' ? 1 : 1.021)); return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document><name>${a.flight || a.hex} (simulated)</name><Placemark><gx:Track><altitudeMode>absolute</altitudeMode>${T.map(t => `<when>${new Date(t[3]).toISOString()}</when>`).join('')}${T.map(t => `<gx:coord>${xLon(t[0]).toFixed(5)} ${yLat(t[1]).toFixed(5)} ${z(t[2])}</gx:coord>`).join('')}</gx:Track></Placemark></Document></kml>`; }
}
