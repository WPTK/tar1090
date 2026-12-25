/* ---------- colour ---------- */
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbHex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => lerp(v, y[i], t))); };
const alpha = (h, a) => { const c = hexRgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const relLum = h => { const [r, g, b] = hexRgb(h).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const ALT_STOPS = [0, 2000, 5000, 10000, 18000, 25000, 32000, 40000];
const RAMPS = {
    /* tar1090's own hues, sampled from ColorByAlt */
    default: ['#f05a0f', '#f19222', '#e6bc0f', '#24c50d', '#0cc0bc', '#367df2', '#5d27f1', '#ce0dce'],
    /* lightness rises at every stop; neighbours differ by 12 or more dE2000 with simulated protanopia and deuteranopia */
    cvd: ['#462d4d', '#374687', '#3d6c87', '#428cb4', '#69a6a8', '#64c1a2', '#8adf93', '#fade2d'],
    /* night vision: one hue family, brightness carries the altitude */
    night: ['#6e1a10', '#86230f', '#9e3010', '#b54312', '#c95a17', '#da7420', '#e8922f', '#f5b54a'],
};
const GROUND_COL = { default: '#8d8f94', cvd: '#8d8f94', night: '#7a4a3a' }, NOALT_COL = { default: '#c9c9c9', cvd: '#c9c9c9', night: '#a8705a' };
const rampCache = {};
function altColor(alt, ramp) {
    if (alt === 'ground') return GROUND_COL[ramp];
    if (alt == null) return NOALT_COL[ramp];
    const b = clamp(Math.round(alt / 500), 0, 90), k = ramp + b;
    if (rampCache[k]) return rampCache[k];
    const v = b * 500, S = ALT_STOPS, R = RAMPS[ramp]; let i = 0;
    while (i < S.length - 2 && v > S[i + 1]) i++;
    return rampCache[k] = mix(R[i], R[i + 1], clamp((v - S[i]) / (S[i + 1] - S[i]), 0, 1));
}

/* ---------- basemaps ---------- */
/* water, land, coast, road, place text, ink (rings and overlay lines), halo (label outline), mean = colour used for outline decisions */
const BASEMAPS = {
    light: { name: 'Light', tag: 'ONLINE', water: '#c3d3dc', land: '#f1efe8', coast: '#7f95a1', road: '#ffffff', roadEdge: '#cfc9ba', place: '#4a555c', ink: '#22343e', halo: '#ffffff', mean: '#dfe3e2' },
    dark: { name: 'Dark', tag: 'ONLINE', water: '#10171c', land: '#232c33', coast: '#52636e', road: '#38444d', place: '#a9b6be', ink: '#c3d0d8', halo: '#0c1114', mean: '#1b2329' },
    sat: { name: 'Satellite style', tag: 'ONLINE', water: '#12324a', land: '#5b6345', coast: '#2b4a55', road: '#8a8468', place: '#ffffff', ink: '#ffffff', halo: '#0a1216', mean: '#48563f', noise: .55 },
    chart: { name: 'Sectional style', tag: 'ONLINE', water: '#bcdcee', land: '#e3e7bf', coast: '#5b88a5', road: '#b9a98c', place: '#5a4a3a', ink: '#23406b', halo: '#fffef2', mean: '#d4e2d2', grat: '#8fa9b8' },
    outline: { name: 'Outlines', tag: 'BUILT IN', water: '#e6eaec', land: '#f8f8f6', coast: '#6d7f8a', place: '#4a555c', ink: '#22343e', halo: '#ffffff', mean: '#eef0f0', vector: true },
    outlineDark: { name: 'Outlines, dark', tag: 'BUILT IN', water: '#07090b', land: '#101418', coast: '#5d6d77', place: '#93a2ab', ink: '#b4c2ca', halo: '#05070a', mean: '#0b0e11', vector: true },
    night: { name: 'Night-Ops outlines', tag: 'BUILT IN', water: '#050202', land: '#0d0504', coast: '#7a2a1c', place: '#c06248', ink: '#c8604a', halo: '#050202', mean: '#0a0403', rim: '#d98a5c', vector: true },
};
/* Outline that keeps an icon at 3:1 or better against the map, whatever its fill. */
function markerOutline(fill, bm) {
    const dark = '#0a0f13', light = bm.rim || '#ffffff', best = contrast(dark, bm.mean) >= contrast(light, bm.mean) ? dark : light;
    const c = contrast(fill, bm.mean);
    return { col: best, light, w: c < 3 ? 2.6 : 1.5, both: bm.noise ? 1 : 0, fillContrast: c, lineContrast: contrast(best, bm.mean) };
}
const NOISE = (() => { // tileable value noise for the satellite style
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n), r = rng(77);
    const oct = [8, 16, 32, 64].map(k => ({ k, g: Float32Array.from({ length: k * k }, r) })), sm = t => t * t * (3 - 2 * t);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        let v = 0, w = .5;
        for (const { k, g } of oct) { const fx = i / n * k, fy = j / n * k, a = fx | 0, b = fy | 0, u = sm(fx - a), q = sm(fy - b), A = (a + 1) % k, B = (b + 1) % k; v += w * lerp(lerp(g[b * k + a], g[b * k + A], u), lerp(g[B * k + a], g[B * k + A], u), q); w /= 2; }
        const o = (j * n + i) * 4, d = (v - .47) * 2.4; im.data[o] = im.data[o + 1] = im.data[o + 2] = d > 0 ? 235 : 12; im.data[o + 3] = clamp(Math.abs(d) * 190, 0, 150);
    }
    x.putImageData(im, 0, 0); return c;
})();

class Emitter {
    on(k, f) { ((this._h ??= {})[k] ??= []).push(f); return this; }
    emit(k, ...a) { for (const f of this._h?.[k] || []) f(...a); }
}

/* ---------- tiles: painted locally, but requested, delayed and failed like network tiles ---------- */
class Tiles {
    constructor(onChange) { this.m = new Map(); this.q = []; this.offline = false; this.onChange = onChange; this.busy = 0; this.fail = 0; this.gen = 0; }
    clear() { this.m.clear(); this.q.length = 0; this.fail = 0; this.gen++; }
    get(bid, z, x, y) {
        const n = 2 ** z; if (y < 0 || y >= n) return null; x = mod(x, n);
        const k = `${bid}/${z}/${x}/${y}`; let t = this.m.get(k);
        if (!t) { t = { k, bid, z, x, y, st: 'load', at: performance.now() }; this.m.set(k, t); this.q.push(t); this.pump(); if (this.m.size > 420) for (const o of this.m.keys()) { this.m.delete(o); if (this.m.size < 340) break; } }
        else { this.m.delete(k); this.m.set(k, t); }
        return t;
    }
    pump() {
        while (this.busy < 8 && this.q.length) {
            const t = this.q.pop(), g = this.gen; if (!this.m.has(t.k)) continue; // newest first, so the current view wins
            this.busy++;
            setTimeout(() => {
                this.busy--; if (g !== this.gen) { this.pump(); return; }
                if (this.offline) { t.st = 'err'; this.fail++; } else { this.paint(t); t.st = 'ok'; this.fail = 0; }
                this.onChange(); this.pump();
            }, this.offline ? 350 : 40 + Math.random() * 130);
        }
    }
    paint(t) {
        const R = Math.min(2, window.devicePixelRatio || 1), P = 256 * R, c = document.createElement('canvas'); c.width = c.height = P;
        const x = c.getContext('2d'), n = 2 ** t.z, B = BASEMAPS[t.bid], x0 = t.x / n, y0 = t.y / n, w = 1 / n;
        paintLand(x, B, x0, y0, w, P, t.z, R);
        if (B.noise) { x.globalAlpha = B.noise; x.globalCompositeOperation = 'overlay'; x.drawImage(NOISE, 0, 0, P, P); x.globalAlpha = B.noise * .5; const s = P / 4; x.drawImage(NOISE, (t.x % 4) * 64, (t.y % 4) * 64, 64, 64, 0, 0, P, P); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
        t.cv = c;
    }
}
function strokeGroup(x, g, x0, y0, w, P, dx = 0, fill) {
    const k = P / w / g.U;
    x.setTransform(k, 0, 0, k, (g.ox + dx - x0) * P / w, (g.oy - y0) * P / w);
    for (const q of g.paths) if (q.c + dx >= x0 && q.a + dx <= x0 + w && q.d >= y0 && q.b <= y0 + w) fill ? x.fill(q.p) : x.stroke(q.p);
    x.setTransform(1, 0, 0, 1, 0, 0); return k;
}
/* Fill water and land for the square x0,y0,w (Mercator units) into P pixels. Used by tiles and by the offline outline map. */
function paintLand(x, B, x0, y0, w, P, z, R, flat) {
    x.fillStyle = B.water; x.fillRect(0, 0, P, P);
    const G0 = z <= 3 ? LAND.low : LAND.world, line = (g, k, lw) => { x.lineWidth = lw * R / k; x.lineJoin = 'round'; };
    const draw = (g, dx) => { const k = P / w / g.U; x.fillStyle = B.land; strokeGroup(x, g, x0, y0, w, P, dx, true); x.strokeStyle = B.coast; line(g, k, z < 4 ? .7 : 1); strokeGroup(x, g, x0, y0, w, P, dx); };
    for (const dx of [-1, 0, 1]) if (x0 + w > dx && x0 < dx + 1) draw(G0, dx);
    const L = LOCAL_BOX, a = lonX(L[0]), b = latY(L[3]), c = lonX(L[2]), d = latY(L[1]);
    if (z >= 7 && c > x0 && a < x0 + w && d > y0 && b < y0 + w) {
        const s = P / w; x.save(); x.beginPath(); x.rect((a - x0) * s, (b - y0) * s, (c - a) * s, (d - b) * s); x.clip();
        x.fillStyle = B.water; x.fillRect(0, 0, P, P); draw(LAND.local, 0); x.restore();
    }
    if (flat || !B.road || z < 7) return;
    const s = P / w; x.lineCap = x.lineJoin = 'round';
    for (const pass of B.roadEdge ? [0, 1] : [1]) { x.strokeStyle = pass ? B.road : B.roadEdge; x.lineWidth = (pass ? 1.1 : 2.6) * R * clamp((z - 5) / 4, .5, 2); x.beginPath(); for (const r of ROADS) r.forEach(([lo, la], i) => { const X = (lonX(lo) - x0) * s, Y = (latY(la) - y0) * s; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.stroke(); }
    if (B.grat) { x.strokeStyle = alpha(B.grat, .55); x.lineWidth = R; x.beginPath(); const st = z >= 9 ? .5 : 1; for (let lo = Math.ceil(xLon(x0) / st) * st - (x0 < 0 ? 360 : 0); lo <= (x0 + w) * 360 - 180; lo += st) { const X = (lonX(lo) - x0) * s; x.moveTo(X, 0); x.lineTo(X, P); } for (let la = Math.ceil(yLat(y0 + w) / st) * st; la <= yLat(y0); la += st) { const Y = (latY(la) - y0) * s; x.moveTo(0, Y); x.lineTo(P, Y); } x.stroke(); }
}

/* ---------- icons ---------- */
SHAPES.ground = { w: 14, h: 14, vb: '0 0 14 14', p: ['M3 3.6 L7 1.4 L11 3.6 V11.4 Q11 12.6 9.8 12.6 H4.2 Q3 12.6 3 11.4 Z'], a: 'M4.6 5.2 H9.4', ss: 1 };
const shapeP = {};
function shapePaths(k) {
    if (shapeP[k]) return shapeP[k];
    const s = SHAPES[k] || SHAPES.unknown, arr = v => v == null ? [] : (Array.isArray(v) ? v : [v]);
    return shapeP[k] = { w: +s.w, h: +s.h, vb: s.vb.split(/[ ,]+/).map(Number), p: arr(s.p).map(d => new Path2D(d)), a: arr(s.a).map(d => new Path2D(d)), ss: +(s.ss || 1), nr: !!s.nr, t: s.t };
}
class Sprites {
    constructor() { this.m = new Map(); }
    get(shape, fill, out, k, R) {
        const id = `${shape}|${fill}|${out.col}${out.w}${out.both}|${k}|${R}`; let c = this.m.get(id); if (c) return c;
        const S = shapePaths(shape), pad = 5, W = (S.w * k + pad * 2) * R, H = (S.h * k + pad * 2) * R; c = document.createElement('canvas'); c.width = Math.ceil(W); c.height = Math.ceil(H);
        const x = c.getContext('2d'), q = Math.min(S.w * k * R / S.vb[2], S.h * k * R / S.vb[3]);
        x.translate(c.width / 2, c.height / 2); x.scale(q, q); x.translate(-S.vb[0] - S.vb[2] / 2, -S.vb[1] - S.vb[3] / 2);
        if (S.t) { const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(S.t), s = /scale\(([-\d.]+)(?:[ ,]+([-\d.]+))?\)/.exec(S.t); if (m) x.translate(+m[1], +m[2]); if (s) x.scale(+s[1], +(s[2] || s[1])); }
        x.lineJoin = 'round'; const st = (col, w) => { x.strokeStyle = col; x.lineWidth = w * 2 * R / q; for (const p of S.p) x.stroke(p); };
        if (out.both) st(out.col === '#ffffff' ? '#0a0f13' : '#ffffff', out.w * .5 + 1.5);
        st(out.col, out.w * .75); x.fillStyle = fill; for (const p of S.p) x.fill(p);
        if (S.a.length) { x.strokeStyle = relLum(fill) > .22 ? 'rgba(10,15,19,.75)' : alpha(out.light, .75); x.lineWidth = Math.max(.6 * R / q, .4 * S.ss); for (const p of S.a) x.stroke(p); }
        c.nr = S.nr; if (this.m.size > 900) this.m.clear(); this.m.set(id, c); return c;
    }
}

/* ---------- map ---------- */
const HIT_PX = 22;
class ScopeMap extends Emitter {
    constructor(host, opt) {
        super(); this.host = host; this.o = opt; this.sp = new Sprites();
        this.base = el('canvas', { class: 'map-base', 'aria-hidden': 'true' }); this.live = el('canvas', { class: 'map-live', tabindex: '0', role: 'application', 'aria-label': 'Aircraft map. Arrow keys pan, plus and minus zoom. The aircraft table lists the same traffic as text.' });
        host.append(this.base, this.live); this.bx = this.base.getContext('2d'); this.lx = this.live.getContext('2d');
        this.cx = lonX(SITE.lon); this.cy = latY(SITE.lat); this.z = 8; this.rot = 0; this.ins = { t: 0, r: 0, b: 0, l: 0 }; this.v = null; this.hover = null;
        this.tiles = new Tiles(() => { this.dirtyBase(); this.emit('tiles'); }); this.dBase = this.dLive = true; this.ptr = new Map(); this.hidden = 0; this.drawn = 0;
        new ResizeObserver(() => this.resize()).observe(host); this.resize(); this.gestures();
        const loop = () => { requestAnimationFrame(loop); if (!document.hidden && this.W) { if (this.dBase) { this.dBase = false; this.drawBase(); } if (this.dLive) { this.dLive = false; this.drawLive(); } } }; requestAnimationFrame(loop);
    }
    dirty() { this.dBase = this.dLive = true; } dirtyBase() { this.dBase = true; } dirtyLive() { this.dLive = true; }
    resize() { const r = this.host.getBoundingClientRect(); this.W = Math.round(r.width); this.H = Math.round(r.height); this.R = Math.min(2.5, window.devicePixelRatio || 1); for (const c of [this.base, this.live]) { c.width = Math.max(1, this.W * this.R); c.height = Math.max(1, this.H * this.R); } this.dirty(); this.emit('view'); }
    get s() { return 256 * 2 ** this.z; }
    get bm() { return { ...BASEMAPS[this.o.app().basemap], ...(this.o.tint || {})[this.o.app().basemap] }; }
    toPx(x, y) { let dx = x - this.cx; dx -= Math.round(dx); const s = this.s, a = dx * s, b = (y - this.cy) * s; if (!this.rot) return [this.W / 2 + a, this.H / 2 + b]; const c = Math.cos(-this.rot * D2R), n = Math.sin(-this.rot * D2R); return [this.W / 2 + a * c - b * n, this.H / 2 + a * n + b * c]; }
    toMerc(X, Y) { const s = this.s, a = X - this.W / 2, b = Y - this.H / 2, c = Math.cos(this.rot * D2R), n = Math.sin(this.rot * D2R); return [this.cx + (a * c - b * n) / s, this.cy + (a * n + b * c) / s]; }
    ll(X, Y) { const [x, y] = this.toMerc(X, Y); return [yLat(y), xLon(x)]; }
    /* centre of the part of the map no panel covers */
    focus() { const i = this.ins; return [(i.l + this.W - i.r) / 2, (i.t + this.H - i.b) / 2]; }
    center() { const f = this.focus(); return this.ll(f[0], f[1]); }
    clampView() { this.z = clamp(this.z, this.minZ(), 16); this.cx = mod(this.cx, 1); const h = this.H / 2 / this.s; this.cy = h > .5 ? .5 : clamp(this.cy, h - .02, 1.02 - h); }
    minZ() { return Math.max(1.6, Math.log2(this.W / 256 / 1.6)); }
    moved() { this.clampView(); this.dirty(); this.emit('view'); }
    setView(lat, lon, z) { if (z != null) this.z = clamp(z, this.minZ(), 16); const f = this.focus(); this.cx = lonX(lon); this.cy = latY(lat); const [x, y] = this.toMerc(f[0], f[1]); this.cx -= x - this.cx; this.cy -= y - this.cy; this.moved(); }
    flyTo(lat, lon, z, ms = 450) {
        z ??= this.z; if (matchMedia('(prefers-reduced-motion: reduce)').matches || !ms) return this.setView(lat, lon, z);
        const [la, lo] = this.center(), z0 = this.z, t0 = performance.now(), id = this.fly = {}; let d = lo - lon; d -= Math.round(d / 360) * 360; const Y0 = latY(la), Y1 = latY(lat), far = Math.hypot((d / 360), Y1 - Y0) * this.s > 3000;
        if (far) return this.setView(lat, lon, z);
        const st = () => { if (this.fly !== id) return; const k = clamp((performance.now() - t0) / ms, 0, 1), e = 1 - (1 - k) ** 3; this.setView(yLat(lerp(Y0, Y1, e)), lon + d * (1 - e), lerp(z0, z, e)); if (k < 1) requestAnimationFrame(st); }; st();
    }
    zoomAt(X, Y, dz) { const [x, y] = this.toMerc(X, Y); const z = clamp(this.z + dz, this.minZ(), 16); if (z === this.z) return; this.z = z; const [a, b] = this.toMerc(X, Y); this.cx += x - a; this.cy += y - b; this.moved(); }
    zoomBy(dz) { const f = this.focus(); let n = 0; const id = this.fly = {}, st = () => { if (this.fly !== id) return; this.zoomAt(f[0], f[1], dz / 8); if (++n < 8) requestAnimationFrame(st); }; matchMedia('(prefers-reduced-motion: reduce)').matches ? this.zoomAt(f[0], f[1], dz) : st(); }
    panBy(dx, dy) { this.fly = null; const c = Math.cos(this.rot * D2R), n = Math.sin(this.rot * D2R); this.cx += (dx * c - dy * n) / this.s; this.cy += (dx * n + dy * c) / this.s; this.moved(); }
    nmPx(lat) { return this.s / (21639 * Math.cos(lat * D2R)); }
    bounds() { const c = [[0, 0], [this.W, 0], [0, this.H], [this.W, this.H]].map(p => this.toMerc(...p)); return [Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1])), Math.max(...c.map(p => p[0])), Math.max(...c.map(p => p[1]))]; }
    inView(a, pad = 24) { if (a.lat == null) return false; const p = this.toPx(a.x, a.y); return p[0] > -pad && p[1] > -pad && p[0] < this.W + pad && p[1] < this.H + pad; }
    /* every contact within the hit radius, nearest first */
    hit(X, Y, r = HIT_PX) { const out = []; for (const a of this.o.list()) { if (a.lat == null) continue; const p = this.toPx(a.x, a.y), d = Math.hypot(p[0] - X, p[1] - Y); if (d <= r) out.push([d, a]); } return out.sort((a, b) => a[0] - b[0]); }

    gestures() {
        const c = this.live, P = this.ptr; let mode = '', start, moved, vel = [0, 0], lastT = 0, lp, tap = 0, tapAt = [0, 0], pinch;
        const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        c.addEventListener('pointerdown', e => {
            if (e.button > 1) return; c.setPointerCapture(e.pointerId); const p = pos(e); P.set(e.pointerId, p); this.fly = null; vel = [0, 0]; clearTimeout(lp);
            if (P.size === 1) { mode = 'maybe'; start = p; moved = false; if (e.pointerType !== 'mouse') lp = setTimeout(() => { if (mode !== 'maybe') return; const h = this.hit(...p); if (h.length) { mode = 'done'; this.emit('long', h[0][1]); } }, 480); }
            else if (P.size === 2) { mode = 'pinch'; const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
        });
        c.addEventListener('pointermove', e => {
            const p = pos(e);
            if (!P.has(e.pointerId)) { if (e.pointerType === 'mouse') { const h = this.hit(...p, 14)[0], a = h ? h[1] : null; if (a !== this.hover) { this.hover = a; c.style.cursor = a ? 'pointer' : ''; this.dirtyLive(); } this.emit('hover', a, p); } return; }
            const q = P.get(e.pointerId); P.set(e.pointerId, p);
            if (mode === 'pinch' && P.size >= 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; this.panBy(pinch.m[0] - m[0], pinch.m[1] - m[1]); this.zoomAt(m[0], m[1], Math.log2(d / pinch.d)); pinch = { d, m }; this.emit('user'); return; }
            if (mode === 'maybe' && Math.hypot(p[0] - start[0], p[1] - start[1]) > (e.pointerType === 'mouse' ? 4 : 9)) { mode = 'pan'; moved = true; clearTimeout(lp); this.emit('user'); }
            if (mode === 'pan') { const dt = Math.max(1, e.timeStamp - lastT); vel = [lerp(vel[0], (q[0] - p[0]) / dt, .4), lerp(vel[1], (q[1] - p[1]) / dt, .4)]; this.panBy(q[0] - p[0], q[1] - p[1]); }
            lastT = e.timeStamp;
        });
        const up = e => {
            if (!P.has(e.pointerId)) return; const p = pos(e); P.delete(e.pointerId); clearTimeout(lp);
            if (mode === 'pinch') { mode = P.size ? 'pan' : ''; return; }
            if (mode === 'pan' && e.type === 'pointerup' && e.timeStamp - lastT < 60 && Math.hypot(...vel) > .25 && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const id = this.fly = {}; let t = performance.now(); const go = () => { if (this.fly !== id) return; const n = performance.now(), dt = n - t; t = n; const k = Math.exp(-dt / 220); const f = id; this.panBy(vel[0] * dt, vel[1] * dt); this.fly = f; vel = [vel[0] * k, vel[1] * k]; if (Math.hypot(...vel) > .02) requestAnimationFrame(go); }; requestAnimationFrame(go); }
            if (mode === 'maybe' && e.type === 'pointerup') {
                const now = e.timeStamp, dbl = now - tap < 320 && Math.hypot(p[0] - tapAt[0], p[1] - tapAt[1]) < 26; tap = dbl ? 0 : now; tapAt = p;
                const h = this.hit(...p), touch = e.pointerType !== 'mouse';
                if (dbl) { h.length ? this.emit('dbl', h[0][1]) : this.zoomAt(p[0], p[1], 1); }
                else if (!h.length) this.emit('bg');
                else { const near = h.filter(k => k[0] <= h[0][0] + (touch ? 14 : 5)); near.length > 1 ? this.emit('cluster', near.map(k => k[1]), p, e) : this.emit('pick', h[0][1], e); }
            }
            mode = P.size ? mode : '';
        };
        c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
        /* the map owns the touch: without this the follow-up click lands on whatever a panel slid under the finger */
        c.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
        c.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && this.hover) { this.hover = null; this.dirtyLive(); this.emit('hover', null); } });
        c.addEventListener('wheel', e => { e.preventDefault(); this.fly = null; const p = pos(e); this.emit('user'); this.zoomAt(p[0], p[1], clamp(-e.deltaY * (e.deltaMode ? .06 : .0022), -.7, .7)); }, { passive: false });
        c.addEventListener('contextmenu', e => { e.preventDefault(); const p = pos(e), h = this.hit(...p); if (h.length) this.emit('long', h[0][1]); });
    }

    /* ----- base canvas: tiles, outlines, overlays ----- */
    drawBase() {
        const x = this.bx, R = this.R, A = this.o.app(), B = this.bm, s = this.s; x.setTransform(R, 0, 0, R, 0, 0); x.clearRect(0, 0, this.W, this.H);
        const diag = Math.hypot(this.W, this.H), w = (this.rot ? diag : Math.max(this.W, this.H)) / s;
        x.save(); x.translate(this.W / 2, this.H / 2); x.rotate(-this.rot * D2R);
        const zt = clamp(Math.round(this.z + (R > 1.4 ? 0 : 0)), 1, 13), n = 2 ** zt, ts = s / n, hx = (this.rot ? diag : this.W) / 2 / s, hy = (this.rot ? diag : this.H) / 2 / s;
        let need = 0, ok = 0, err = 0; const list = [];
        if (!B.vector) for (let ty = Math.floor((this.cy - hy) * n); ty <= (this.cy + hy) * n; ty++) for (let tx = Math.floor((this.cx - hx) * n); tx <= (this.cx + hx) * n; tx++) { const t = this.tiles.get(A.basemap, zt, tx, ty); if (!t) continue; need++; if (t.st === 'ok') { ok++; list.push([t, tx, ty]); } else if (t.st === 'err') err++; }
        this.tileState = B.vector ? 'builtin' : err ? 'offline' : ok < need ? 'loading' : 'ok';
        if (B.vector || ok < need) this.drawOutlines(x, err ? { ...B, land: mix(B.land, B.water, .35) } : B, hx, hy, R);
        for (const [t, tx, ty] of list) x.drawImage(t.cv, Math.floor((tx / n - this.cx) * s), Math.floor((ty / n - this.cy) * s), Math.ceil(ts) + 1, Math.ceil(ts) + 1);
        x.restore(); this.overlays(x, B, A);
        this.emit('basemap');
    }
    drawOutlines(x, B, hx, hy, R) {
        // paint into the current rotated space by building one square that covers the view
        const h = Math.max(hx, hy), P = Math.ceil(2 * h * this.s), x0 = this.cx - h, y0 = this.cy - h, m = x.getTransform(); x.save(); x.beginPath(); x.rect(-P / 2, -P / 2, P, P); x.clip();
        x.fillStyle = B.water; x.fillRect(-P / 2, -P / 2, P, P);
        const grp = (g, dx) => { const k = this.s / g.U; x.setTransform(m); x.translate((g.ox + dx - this.cx) * this.s, (g.oy - this.cy) * this.s); x.scale(k, k); x.lineWidth = (this.z < 4 ? .8 : 1.1) / k; x.lineJoin = 'round'; x.fillStyle = B.land; x.strokeStyle = B.coast; for (const q of g.paths) if (q.c + dx >= x0 && q.a + dx <= x0 + 2 * h && q.d >= y0 && q.b <= y0 + 2 * h) { x.fill(q.p); x.stroke(q.p); } };
        for (const dx of [-1, 0, 1]) if (x0 + 2 * h > dx && x0 < dx + 1) grp(this.z < 3.6 ? LAND.low : LAND.world, dx);
        if (this.z >= 6.6) { x.setTransform(m); const L = LOCAL_BOX, a = (lonX(L[0]) - this.cx) * this.s, b = (latY(L[3]) - this.cy) * this.s, c = (lonX(L[2]) - this.cx) * this.s, d = (latY(L[1]) - this.cy) * this.s; if (c > -P / 2 && a < P / 2 && d > -P / 2 && b < P / 2) { x.beginPath(); x.rect(a, b, c - a, d - b); x.clip(); x.fillStyle = B.water; x.fillRect(a, b, c - a, d - b); grp(LAND.local, 0); } }
        x.restore();
    }
    line(x, pts, close) { let px; x.beginPath(); pts.forEach(([la, lo], i) => { const p = this.toPx(lonX(lo), latY(la)); i && Math.abs(p[0] - px) < this.W * 3 ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); px = p[0]; }); if (close) x.closePath(); }
    text(x, t, X, Y, col, halo, font, align = 'center') { x.font = font; x.textAlign = align; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = halo; x.lineWidth = 3.2; x.strokeText(t, X, Y); x.fillStyle = col; x.fillText(t, X, Y); }
    overlays(x, B, A) {
        const on = k => A.overlays.includes(k), loc = A.profile === 'local', F = `600 ${11 * A.uiScale}px ${this.o.mono}`, ink = B.ink, circ = (la, lo, nm) => { this.line(x, Array.from({ length: 73 }, (_, i) => dest(la, lo, i * 5, nm)), true); };
        x.lineJoin = 'round';
        if (on('nexrad') && !A.saver) { // moving cells; colours follow the usual reflectivity steps
            const t = this.o.now() / 1000, L = [[0, '#3f8f4d', 1], [1, '#c9a227', .62], [2, '#b5462f', .3]];
            for (let i = 0; i < 16; i++) { const cl = loc ? [36.2 + (i * 7 % 9) * .62, -125.4 + (i * 5 % 11) * .55 + ((t / 9000 + i * .13) % 1) * 1.6] : [28 + (i * 7 % 13) * 1.6, -118 + (i * 11 % 17) * 2.9 + ((t / 9000 + i * .1) % 1) * 3]; const p = this.toPx(lonX(cl[1]), latY(cl[0])), k = this.nmPx(cl[0]) * (loc ? 15 + i % 5 * 5 : 60 + i % 5 * 18); if (p[0] < -k * 2 || p[0] > this.W + k * 2 || p[1] < -k * 2 || p[1] > this.H + k * 2) continue; for (const [j, col, m] of L) { if (j > i % 3) continue; x.fillStyle = alpha(A.theme === 'night' ? '#8a2f1c' : col, .42); x.beginPath(); for (let q = 0; q <= 22; q++) { const an = q / 22 * 6.2832, r = k * m * (1 + .24 * Math.sin(an * 3 + i * 2 + j) + .14 * Math.sin(an * 5 + i)); x.lineTo(p[0] + Math.cos(an) * r * 1.5, p[1] + Math.sin(an) * r); } x.fill(); } }
        }
        if (on('artcc')) { x.strokeStyle = alpha(ink, .6); x.lineWidth = 1.2; x.setLineDash([10, 4, 2, 4]); for (const z of ARTCC) for (const dx of [0]) { const g = z.g, k = this.s / g.U, R = this.R; x.save(); let d = g.ox - this.cx; x.translate(this.W / 2, this.H / 2); x.rotate(-this.rot * D2R); x.translate(d * this.s, (g.oy - this.cy) * this.s); x.scale(k, k); x.lineWidth = 1.2 / k; x.setLineDash([10 / k, 4 / k, 2 / k, 4 / k]); for (const q of g.paths) x.stroke(q.p); x.restore(); } x.setLineDash([]); }
        if (on('airspace') && this.z > 6.5) for (const [la, lo, rs, n] of [[37.619, -122.375, [7, 15, 30], 'SFO B'], [37.721, -122.221, [5], 'OAK C'], [37.363, -121.929, [5, 10], 'SJC C'], [38.695, -121.591, [5, 10], 'SMF C']]) { const c = B.vector && A.theme === 'night' ? ink : n.endsWith('B') ? '#2f6fb3' : '#a8327e', col = contrast(c, B.mean) >= 3 ? c : mix(c, '#ffffff', .5); x.strokeStyle = col; x.lineWidth = 1.5; for (const r of rs) { circ(la, lo, r); x.stroke(); } const p = this.toPx(...(q => [lonX(q[1]), latY(q[0])])(dest(la, lo, 200, rs.at(-1)))); this.text(x, n, p[0], p[1], col, B.halo, F); }
        if (on('tfr')) for (const [la, lo, r, n] of [[38.02, -121.42, 9, 'TFR SFC-5000'], [34.2, -116.9, 20, 'TFR SFC-8000'], [28.55, -80.65, 30, 'TFR SFC-UNL']]) { circ(la, lo, r); const c = A.theme === 'night' ? '#e0442a' : relLum(B.mean) > .3 ? '#b3261e' : '#ff8a7a'; x.fillStyle = alpha(c, .14); x.fill(); x.strokeStyle = c; x.lineWidth = 2; x.setLineDash([7, 4]); x.stroke(); x.setLineDash([]); if (this.z > 5) { const p = this.toPx(lonX(lo), latY(la)); this.text(x, n, p[0], p[1], c, B.halo, F); } }
        if (A.heatmap) this.heat(x, A);
        if (!loc && (on('grid') || A.showGrid)) { x.lineWidth = 1; for (const c of this.o.cells?.() || []) { this.line(x, [[c.la, c.lo], [c.la + c.s, c.lo], [c.la + c.s, c.lo + c.s], [c.la, c.lo + c.s]], true); x.strokeStyle = alpha(ink, c.ok ? .3 : .75); x.setLineDash(c.ok ? [] : [4, 4]); x.stroke(); } x.setLineDash([]); }
        if (loc && on('terrain')) { const D = [[2, 4], [7, 4], [12, 5], []]; UPINTHEAIR.rings.forEach((r, i) => { this.line(x, r.points, true); x.strokeStyle = alpha(B.halo, .7); x.lineWidth = 3.4; x.stroke(); x.strokeStyle = alpha(ink, .9); x.lineWidth = 1.4; x.setLineDash(D[i]); x.stroke(); x.setLineDash([]); const q = r.points[[158, 162, 166, 170][i]], p = this.toPx(lonX(q[1]), latY(q[0])); this.text(x, `${[10, 20, 30, 40][i]}K FT`, p[0], p[1], ink, B.halo, F); }); }
        if (loc && on('range')) { this.line(x, ACTUAL_RANGE, true); const c = A.theme === 'night' ? '#d8641e' : relLum(B.mean) > .3 ? '#00596b' : '#7fd0e0'; x.fillStyle = alpha(c, .07); x.fill(); x.strokeStyle = c; x.lineWidth = 1.8; x.stroke(); const q = ACTUAL_RANGE[28], p = this.toPx(lonX(q[1]), latY(q[0])); this.text(x, 'ACTUAL 24 H', p[0], p[1], c, B.halo, F); }
        if (loc && on('rings')) { const L = this.z > 9.4 ? [5, 10, 25, 50] : this.z > 7.4 ? [25, 50, 100, 150, 200] : [50, 100, 150, 200]; x.strokeStyle = alpha(ink, .55); x.lineWidth = 1; for (const r of L) { circ(SITE.lat, SITE.lon, r); x.stroke(); } for (const r of L) { const q = dest(SITE.lat, SITE.lon, 0, r), p = this.toPx(lonX(q[1]), latY(q[0])); this.text(x, `${r}`, p[0], p[1], ink, B.halo, F); } }
        if (on('airports') && this.z > 6.2) for (const a of AIRPORTS) { const p = this.toPx(lonX(a[3]), latY(a[2])); if (p[0] < -200 || p[1] < -200 || p[0] > this.W + 200 || p[1] > this.H + 200) continue; if (this.z > 9.6) { x.strokeStyle = B.ink; x.lineWidth = clamp(this.nmPx(a[2]) * .05, 2, 26); x.lineCap = 'butt'; for (const r of a[4]) { this.line(x, [[r[0], r[1]], [r[2], r[3]]]); x.stroke(); } } else { x.strokeStyle = ink; x.lineWidth = 1.4; x.beginPath(); x.arc(p[0], p[1], 3.6, 0, 7); x.moveTo(p[0] - 5.5, p[1]); x.lineTo(p[0] + 5.5, p[1]); x.stroke(); } if (this.z > 7) this.text(x, a[0], p[0], p[1] + (this.z > 9.6 ? 0 : 13), ink, B.halo, F); }
        if (on('places') && this.z > 3.4) for (const [n, la, lo, mz] of PLACES) { if (this.z < mz || (this.z > 7.6 && mz < 5 && !loc)) continue; const p = this.toPx(lonX(lo), latY(la)); if (p[0] > -60 && p[0] < this.W + 60) this.text(x, n, p[0], p[1], B.place, B.halo, `${12 * A.uiScale}px ${this.o.sans}`); }
        if (loc && on('site')) { const p = this.toPx(lonX(SITE.lon), latY(SITE.lat)); x.beginPath(); x.arc(p[0], p[1], 4.5, 0, 7); x.fillStyle = ink; x.fill(); x.lineWidth = 2; x.strokeStyle = B.halo; x.stroke(); }
    }
    heat(x, A) {
        const q = 4, w = Math.ceil(this.W / q), h = Math.ceil(this.H / q), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }), rad = A.heatRadius ?? 7;
        const b = document.createElement('canvas'); b.width = b.height = rad * 2; const bx = b.getContext('2d'), gr = bx.createRadialGradient(rad, rad, 0, rad, rad, rad); gr.addColorStop(0, `rgba(0,0,0,${A.profile === 'local' ? .16 : .3})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); bx.fillStyle = gr; bx.fillRect(0, 0, rad * 2, rad * 2);
        const now = this.o.now(), put = (mx, my) => { const p = this.toPx(mx, my); if (p[0] > -20 && p[1] > -20 && p[0] < this.W + 20 && p[1] < this.H + 20) g.drawImage(b, p[0] / q - rad, p[1] / q - rad); };
        for (const a of this.o.list()) { if (a.lat == null) continue; if (A.profile === 'local') for (const t of this.o.sim.trail(a, now, 5400, 24)) put(t[0], t[1]); else { put(a.x, a.y); for (const t of this.o.sim.trail(a, now, 1500, 500)) put(t[0], t[1]); } }
        const im = g.getImageData(0, 0, w, h), D = im.data, R = A.theme === 'night' ? RAMPS.night : ['#2a1a4a', '#5a2a6e', '#94366f', '#c94f5c', '#e97a43', '#f6ae3c', '#fbdf6b', '#fff7c4'];
        const lut = Array.from({ length: 256 }, (_, i) => { const f = i / 255 * 7, k = Math.min(6, f | 0); return hexRgb(mix(R[k], R[k + 1], f - k)); });
        for (let i = 0; i < D.length; i += 4) { const v = D[i + 3]; if (!v) continue; const e = Math.min(255, v * 1.5) | 0, C = lut[e]; D[i] = C[0]; D[i + 1] = C[1]; D[i + 2] = C[2]; D[i + 3] = clamp(e * 1.6, 0, 215); }
        g.putImageData(im, 0, 0); x.imageSmoothingEnabled = true; x.globalAlpha = A.heatAlpha ?? 1; x.drawImage(c, 0, 0, this.W, this.H); x.globalAlpha = 1;
    }

    /* ----- live canvas: trails, vectors, icons, labels ----- */
    trailPath(x, a, A, B, back, step, w, casing, op = 1, span = null) {
        const now = this.o.now(); let T = this.o.sim.trail(a, now, back, step); if (span) T = T.filter(t => t[3] >= span[0] - 1 && t[3] <= span[1] + 1); if (T.length < 2) return T;
        const P = T.map(t => this.toPx(t[0], t[1])), far = this.W * 1.2, gap = this.o.gap?.();
        if (casing) { x.strokeStyle = alpha(B.halo, .85); x.lineWidth = w + 3; x.beginPath(); P.forEach((p, i) => i && Math.abs(p[0] - P[i - 1][0]) < far ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); }
        x.lineWidth = w; x.globalAlpha = op; let i = 1;
        while (i < P.length) {
            const mid = T[i][4] ? 'ground' : T[i][2] == null ? null : (T[i][2] + (T[i - 1][2] ?? T[i][2])) / 2, col = A.colorTrails ? altColor(mid, this.ramp) : B.ink, g = gap && T[i][3] > gap[0] && T[i - 1][3] < gap[1];
            x.strokeStyle = col; x.setLineDash(g ? [5, 5] : []); x.beginPath(); x.moveTo(P[i - 1][0], P[i - 1][1]);
            for (; i < P.length; i++) { const m2 = T[i][4] ? 'ground' : T[i][2] == null ? null : (T[i][2] + (T[i - 1][2] ?? T[i][2])) / 2, c2 = A.colorTrails ? altColor(m2, this.ramp) : B.ink, g2 = gap && T[i][3] > gap[0] && T[i - 1][3] < gap[1]; if (c2 !== col || g2 !== g) break; Math.abs(P[i][0] - P[i - 1][0]) < far ? x.lineTo(P[i][0], P[i][1]) : x.moveTo(P[i][0], P[i][1]); }
            x.stroke();
        }
        x.setLineDash([]); x.globalAlpha = 1; return T;
    }
    iconScale(A) { return Math.round((this.z < 4 ? .42 : this.z < 5.5 ? .55 : this.z < 7 ? .72 : this.z < 9 ? .9 : this.z < 11 ? 1.02 : 1.15) * A.iconScale * (A.profile === 'global' && this.z < 5 && this.W < 500 ? .85 : 1) * 20) / 20; }
    drawLive() {
        const x = this.lx, R = this.R, A = this.o.app(), B = this.bm, sel = A.sel, L = this.o.list(), k = this.iconScale(A); this.ramp = A.theme === 'night' ? 'night' : A.cvd ? 'cvd' : 'default';
        x.setTransform(R, 0, 0, R, 0, 0); x.clearRect(0, 0, this.W, this.H); x.lineJoin = x.lineCap = 'round';
        const vis = []; for (const a of L) if (a.lat != null) { const p = this.toPx(a.x, a.y); if (p[0] > -30 && p[1] > -30 && p[0] < this.W + 30 && p[1] < this.H + 30) vis.push([a, p[0], p[1]]); }
        const local = A.profile === 'local', S = new Set(sel), back = A.lastLeg ? 7200 : 14400, span = this.o.trace?.(); this.capped = 0;
        if (A.pTracks || A.allTracks) { const cap = local ? 999 : 350; let n = 0; for (const [a] of vis) { if (S.has(a.hex)) continue; if (n++ >= cap) { this.capped++; continue; } this.trailPath(x, a, A, B, A.pTracks ? 14400 : local ? 900 : 1500, local ? (A.pTracks ? 16 : 10) : 90, A.pTracks ? 1.2 : 1.6, false, A.pTracks ? .55 : .8); } }
        for (const a of L) if (S.has(a.hex) && a.lat != null) { const w = a.hex === A.primary ? span : null, T = this.trailPath(x, a, A, B, w ? 86400 : local ? back : 9e4, local ? 5 : 240, 2.6, true, 1, w); if (A.trackLabels || w) this.trackTimes(x, T, A, B); }
        if (A.vector > 0) { x.strokeStyle = B.ink; x.lineWidth = 1.2; for (const [a, X, Y] of vis) { if (a.gnd || a.trk == null || a.gs < 30) continue; const q = dest(a.lat, a.lon, a.trk, a.gs / 60 * A.vector), p = this.toPx(lonX(q[1]), latY(q[0])); x.beginPath(); x.moveTo(X, Y); x.lineTo(p[0], p[1]); x.stroke(); } }
        const order = A.colorPlanes === false ? null : 1, stale = this.o.stale?.() || 0, dim = (A.pTracks || A.heatmap || span) ? .55 : 1;
        vis.sort((p, q) => (S.has(p[0].hex) - S.has(q[0].hex)) || (!!EMERG[p[0].squawk] - !!EMERG[q[0].squawk]) || ((typeof p[0].alt === 'number' ? p[0].alt : -1) - (typeof q[0].alt === 'number' ? q[0].alt : -1)));
        const outC = {};
        for (const [a, X, Y] of vis) {
            const s = S.has(a.hex), em = EMERG[a.squawk], fill = order ? altColor(a.gnd ? 'ground' : a.alt, this.ramp) : NOALT_COL[this.ramp], out = outC[fill] ??= markerOutline(fill, B), kk = s ? Math.round(k * 1.18 * 20) / 20 : k, c = this.sp.get(a.shape, fill, out, kk, R), old = a.src !== 'adsc' && a.seenPos > 15;
            x.globalAlpha = (s ? 1 : dim) * (stale ? .45 : old ? .6 : 1); const an = c.nr ? 0 : ((a.trk || 0) - this.rot) * D2R, co = Math.cos(an) * R, si = Math.sin(an) * R; x.setTransform(co, si, -si, co, X * R, Y * R); x.drawImage(c, -c.width / 2 / R, -c.height / 2 / R, c.width / R, c.height / R); x.setTransform(R, 0, 0, R, 0, 0); x.globalAlpha = 1;
            if (a.src === 'mlat' && this.z > 6 && !s) { x.strokeStyle = alpha(B.ink, .7); x.lineWidth = 1; x.setLineDash([2, 3]); x.beginPath(); x.arc(X, Y, 15 * k, 0, 7); x.stroke(); x.setLineDash([]); }
            if (em) { const c1 = A.theme === 'night' ? '#ff5a36' : relLum(B.mean) > .3 ? '#b00d1e' : '#ff6b5e'; x.strokeStyle = B.halo; x.lineWidth = 5; x.beginPath(); x.arc(X, Y, 20, 0, 7); x.stroke(); x.strokeStyle = c1; x.lineWidth = 2.4; x.stroke(); }
            if (s || a === this.hover) this.bracket(x, X, Y, s ? 17 * Math.max(.9, kk) : 15 * Math.max(.9, kk), B, s && a.hex === A.primary);
        }
        this.drawn = vis.length; this.labels(x, vis, A, B, S);
        this.emit('drawn');
    }
    bracket(x, X, Y, r, B, primary) { const d = r * .45, go = () => { x.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.moveTo(X + sx * r, Y + sy * (r - d)); x.lineTo(X + sx * r, Y + sy * r); x.lineTo(X + sx * (r - d), Y + sy * r); } x.stroke(); }; x.strokeStyle = B.halo; x.lineWidth = primary ? 5 : 4; go(); x.strokeStyle = B.ink; x.lineWidth = primary ? 2.4 : 1.5; go(); }
    trackTimes(x, T, A, B) { if (T.length < 2) return; let lp = this.toPx(T.at(-1)[0], T.at(-1)[1]); const f = `${10.5 * A.uiScale}px ${this.o.mono}`; for (let i = T.length - 2; i > 0; i--) { const p = this.toPx(T[i][0], T[i][1]); if (Math.hypot(p[0] - lp[0], p[1] - lp[1]) < 92) continue; lp = p; if (p[0] < 0 || p[1] < 0 || p[0] > this.W || p[1] > this.H) continue; const d = new Date(T[i][3]), t = ((this.o.past?.() ? A.utcHist : A.utc) ? d.toISOString().slice(11, 16) + 'Z' : d.toTimeString().slice(0, 5)); x.fillStyle = B.ink; x.beginPath(); x.arc(p[0], p[1], 2.4, 0, 7); x.fill(); this.text(x, t + (T[i][2] ? ' ' + Math.round(T[i][2] / 100) : ''), p[0] + 7, p[1], B.ink, B.halo, f, 'left'); } }
    labels(x, vis, A, B, S) {
        this.hidden = 0; const blk = this.o.block, fs = (blk ? 11.5 : 11.5) * A.uiScale * (A.labelScale || 1), lh = fs * 1.18, cw = fs * .602, cap = A.profile === 'global' ? 260 : 400, grid = new Set(), C = 14;
        const free = (l, t, r, b) => { for (let i = Math.floor(l / C); i <= r / C; i++) for (let j = Math.floor(t / C); j <= b / C; j++) if (grid.has(i * 4096 + j)) return false; return true; }, take = (l, t, r, b) => { for (let i = Math.floor(l / C); i <= r / C; i++) for (let j = Math.floor(t / C); j <= b / C; j++) grid.add(i * 4096 + j); };
        const pr = a => (EMERG[a.squawk] ? 100 : 0) + (S.has(a.hex) ? 80 : 0) + (a === this.hover ? 60 : 0) + (a.mil ? 12 : 0) + (a.gnd ? -20 : 0);
        const want = []; for (const v of vis) { const a = v[0], p = pr(a); if (A.labels || p >= 60) want.push([p, a, v[1], v[2]]); }
        want.sort((a, b) => b[0] - a[0] || (a[1].hex < b[1].hex ? -1 : 1)); x.font = `600 ${fs}px ${this.o.mono}`; x.textAlign = 'left'; x.textBaseline = 'middle';
        for (const w of want.slice(0, 60)) if (w[0] >= 60) take(w[2] - 10, w[3] - 10, w[2] + 10, w[3] + 10);
        let n = 0; const R = this.R, keep = this.lc?.size < 1500 ? this.lc : (this.lc = new Map()); for (const [p, a, X, Y] of want) {
            if (n >= cap && p < 60) { this.hidden++; continue; }
            const T = this.o.label(a, A), W = Math.max(...T.map(t => t.length)) * cw, H = T.length * lh, g = blk ? 22 : 14; let put = null;
            for (const [ox, oy] of [[g, -H / 2 - (blk ? 14 : 0)], [g, 4], [-g - W, -H / 2 - (blk ? 14 : 0)], [-W / 2, -g - H], [-W / 2, g], [-g - W, 6]]) { const l = X + ox, t = Y + oy; if (n < cap && free(l - 2, t - 1, l + W + 2, t + H + 1)) { put = [l, t]; break; } }
            if (!put) { if (p >= 60) put = [X + g, Y - H / 2]; else { this.hidden++; continue; } }
            n++; take(put[0] - 2, put[1] - 1, put[0] + W + 2, put[1] + H + 1); const em = EMERG[a.squawk], col = em ? (A.theme === 'night' ? '#ff7a55' : relLum(B.mean) > .3 ? '#a30a1a' : '#ff8d80') : this.o.labelCol?.(a, A) || B.ink;
            if (blk) { x.strokeStyle = alpha(col, .8); x.lineWidth = 1; const lx = put[0] > X ? put[0] - 3 : put[0] + W + 3, ly = put[1] + H / 2, d = Math.hypot(lx - X, ly - Y) || 1, r0 = 11; if (d > r0 + 3) { x.beginPath(); x.moveTo(X + (lx - X) / d * r0, Y + (ly - Y) / d * r0); x.lineTo(lx, ly); x.stroke(); } }
            /* text with a halo is the slowest thing on the map, so each label is drawn once and reused until its text changes */
            const k = T.join('\n') + col + B.halo + fs + R; let c = keep.get(a.hex); if (c?.k !== k) { const cv = c?.cv || document.createElement('canvas'), q = cv.getContext('2d'); cv.width = Math.ceil((W + 8) * R); cv.height = Math.ceil((H + 4) * R); q.setTransform(R, 0, 0, R, 4 * R, 2 * R); q.font = x.font; q.textBaseline = 'middle'; q.lineJoin = 'round'; q.strokeStyle = B.halo; q.lineWidth = 3.4; T.forEach((t, i) => q.strokeText(t, 0, lh * (i + .5))); q.fillStyle = col; T.forEach((t, i) => q.fillText(t, 0, lh * (i + .5))); keep.set(a.hex, c = { k, cv }); }
            x.drawImage(c.cv, Math.round((put[0] - 4) * R) / R, Math.round((put[1] - 2) * R) / R, c.cv.width / R, c.cv.height / R);
        }
    }
}
