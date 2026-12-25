/* ---------- util + projection ---------- */
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (a, n) => ((a % n) + n) % n;
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const lonX = lon => (lon + 180) / 360;
const latY = lat => { const s = Math.sin(clamp(lat, -85, 85) * D2R); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const xLon = x => mod(x, 1) * 360 - 180;
const yLat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * R2D;
function distNm(la1, lo1, la2, lo2) {
    const a = Math.sin((la2 - la1) * D2R / 2) ** 2 + Math.cos(la1 * D2R) * Math.cos(la2 * D2R) * Math.sin((lo2 - lo1) * D2R / 2) ** 2;
    return 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(a)));
}
function brgDeg(la1, lo1, la2, lo2) {
    const d = (lo2 - lo1) * D2R, y = Math.sin(d) * Math.cos(la2 * D2R);
    const x = Math.cos(la1 * D2R) * Math.sin(la2 * D2R) - Math.sin(la1 * D2R) * Math.cos(la2 * D2R) * Math.cos(d);
    return mod(Math.atan2(y, x) * R2D, 360);
}
function dest(la, lo, brg, nm) {
    const d = nm / 3440.065, b = brg * D2R, p = la * D2R;
    const q = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b));
    return [q * R2D, lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(q)) * R2D];
}
const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const k in attrs || {}) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'html') n.innerHTML = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else if (k === 'style') n.style.cssText = v;
        else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(9)) if (c != null && c !== false) n.append(c);
    return n;
};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
/* Compare before write: a 1 Hz tick must not touch DOM that did not change. */
const setText = (n, t) => { t = String(t); if (n && n._t !== t) { n._t = t; n.textContent = t; } };
const setAttr = (n, k, v) => { v = String(v); if (n && n.getAttribute(k) !== v) n.setAttribute(k, v); };

/* ---------- geography (Natural Earth 1:10m, public domain) ---------- */
const GEO = /*@GEO*/;
const SHAPES = /*@SHAPES*/;
function decodeLines(str, q) {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', I = {};
    for (let i = 0; i < 64; i++) I[A[i]] = i;
    return str.split('.').map(s => {
        const out = []; let i = 0, x = 0, y = 0;
        const next = () => { let r = 0, sh = 0, b; do { b = I[s[i++]]; r += (b & 31) * 2 ** sh; sh += 5; } while (b & 32); return r & 1 ? -(r + 1) / 2 : r / 2; };
        while (i < s.length) { x += next(); y += next(); out.push([x * q, y * q]); }
        return out;
    });
}
/* A group is a set of Path2D in its own local units, so paths stay precise at high zoom. */
function makeGroup(lines, ox, oy, U, close) {
    const paths = lines.map(l => {
        const p = new Path2D(); let a = 9, b = 9, c = -9, d = -9;
        l.forEach(([lo, la], i) => {
            const x = lonX(lo), y = latY(la);
            a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y);
            i ? p.lineTo((x - ox) * U, (y - oy) * U) : p.moveTo((x - ox) * U, (y - oy) * U);
        });
        if (close) p.closePath();
        return { p, a, b, c, d };
    });
    return { ox, oy, U, paths };
}
const LOCAL_BOX = [-126.9, GEO.localBot + .02, -115.5, GEO.localTop - .02];
const LAND = {
    world: makeGroup(decodeLines(GEO.world, .02), .5, .5, 4096, true),
    low: makeGroup(decodeLines(GEO.low, .05), .5, .5, 4096, true),
    local: makeGroup(decodeLines(GEO.local, .001), lonX(-122), latY(37.5), 65536, true),
};
const ARTCC = GEO.artcc.map(z => ({ name: z[0], g: makeGroup(decodeLines(z[1], .01), .5, .5, 4096, false) }));

const SITE = { name: 'SFO BAY', lat: 37.752, lon: -122.447, elevFt: 910 };
/* iata, name, lat, lon, [runway pairs]. Positions approximate; not for navigation. */
const AIRPORTS = [
    ['SFO', 'San Francisco', 37.619, -122.375, [[37.6287, -122.3934, 37.6135, -122.3571], [37.6262, -122.3931, 37.6117, -122.3583], [37.6090, -122.3830, 37.6265, -122.3706], [37.6063, -122.3810, 37.6273, -122.3671]]],
    ['OAK', 'Oakland', 37.721, -122.221, [[37.7201, -122.2422, 37.7014, -122.2147], [37.7306, -122.2220, 37.7252, -122.2045]]],
    ['SJC', 'San Jose', 37.363, -121.929, [[37.3751, -121.9417, 37.3516, -121.9156], [37.3737, -121.9444, 37.3503, -121.9182]]],
    ['SMF', 'Sacramento', 38.695, -121.591, [[38.7079, -121.6001, 38.6843, -121.5993], [38.7050, -121.5806, 38.6814, -121.5799]]],
    ['SUU', 'Travis AFB', 38.263, -121.927, [[38.2560, -121.9480, 38.2690, -121.9090]]],
    ['PAO', 'Palo Alto', 37.461, -122.115, [[37.4643, -122.1184, 37.4579, -122.1117]]],
    ['HWD', 'Hayward', 37.659, -122.122, [[37.6640, -122.1300, 37.6545, -122.1145]]],
    ['CCR', 'Concord', 37.990, -122.057, [[37.9840, -122.0640, 37.9950, -122.0500]]],
    ['LVK', 'Livermore', 37.693, -121.820, [[37.6938, -121.8290, 37.6931, -121.8110]]],
    ['MRY', 'Monterey', 36.587, -121.843, [[36.5880, -121.8560, 36.5850, -121.8300]]],
    ['STS', 'Santa Rosa', 38.509, -122.813, [[38.5030, -122.8190, 38.5150, -122.8070]]],
    ['BAB', 'Beale AFB', 39.136, -121.437, [[39.1540, -121.4400, 39.1180, -121.4330]]],
    ['RNO', 'Reno', 39.499, -119.768, [[39.5150, -119.7690, 39.4850, -119.7690]]],
    ['FAT', 'Fresno', 36.776, -119.718, [[36.7840, -119.7290, 36.7690, -119.7060]]],
];
const HUBS = 'ATL 33.64 -84.43 9,ORD 41.98 -87.9 8,DFW 32.9 -97.04 8,DEN 39.86 -104.67 7,LAX 33.94 -118.41 8,JFK 40.64 -73.78 7,EWR 40.69 -74.17 5,CLT 35.21 -80.94 5,MIA 25.79 -80.29 6,SEA 47.45 -122.31 5,PHX 33.43 -112.01 5,IAH 29.98 -95.34 5,BOS 42.36 -71.01 4,MSP 44.88 -93.22 4,DTW 42.21 -83.35 4,PHL 39.87 -75.24 4,SFO 37.62 -122.38 6,LAS 36.08 -115.15 5,MCO 28.43 -81.31 5,YYZ 43.68 -79.63 5,YVR 49.19 -123.18 3,YUL 45.47 -73.74 3,ANC 61.17 -150 2,HNL 21.32 -157.92 2,MEX 19.44 -99.07 4,GRU -23.43 -46.47 3,EZE -34.82 -58.54 2,BOG 4.7 -74.15 2,LIM -12.02 -77.11 2,SCL -33.39 -70.79 2,LHR 51.47 -.45 10,CDG 49.01 2.55 9,FRA 50.03 8.57 9,AMS 52.31 4.76 9,MAD 40.47 -3.56 7,BCN 41.3 2.08 6,FCO 41.8 12.24 5,MUC 48.35 11.79 6,ZRH 47.46 8.55 5,VIE 48.11 16.57 5,CPH 55.62 12.65 5,ARN 59.65 17.92 4,OSL 60.19 11.1 4,HEL 60.32 24.96 3,WAW 52.17 20.97 4,ATH 37.94 23.94 4,IST 41.26 28.74 7,LIS 38.77 -9.13 4,DUB 53.42 -6.27 4,MAN 53.35 -2.27 4,CMN 33.37 -7.59 2,CAI 30.12 31.41 3,JNB -26.14 28.25 2,CPT -33.97 18.6 1,NBO -1.32 36.93 1,ADD 8.98 38.8 2,DXB 25.25 55.36 7,DOH 25.27 51.61 5,RUH 24.96 46.7 3,TLV 32.01 34.89 2,DEL 28.56 77.1 6,BOM 19.09 72.87 5,BLR 13.2 77.71 4,CCU 22.65 88.45 2,BKK 13.69 100.75 5,SIN 1.36 103.99 6,KUL 2.75 101.71 4,CGK -6.13 106.66 4,HKG 22.31 113.91 5,CAN 23.39 113.3 4,PVG 31.14 121.81 5,PEK 40.08 116.58 4,ICN 37.46 126.44 5,HND 35.55 139.78 7,KIX 34.43 135.24 4,TPE 25.08 121.23 4,MNL 14.51 121.02 3,SYD -33.95 151.18 4,MEL -37.67 144.84 3,PER -31.94 115.97 2,AKL -37.01 174.79 2'
    .split(',').map(s => { const [i, a, o, w] = s.split(' '); return { i, la: +a, lo: +o, w: +w }; });
const PLACES = [['San Francisco', 37.775, -122.43, 6], ['Oakland', 37.805, -122.245, 8], ['San Jose', 37.325, -121.88, 6.5], ['Sacramento', 38.575, -121.49, 6], ['Fresno', 36.74, -119.79, 6.5], ['Santa Rosa', 38.45, -122.70, 7.5], ['Monterey', 36.60, -121.90, 7.5], ['Stockton', 37.955, -121.29, 7.5], ['Modesto', 37.64, -121.0, 8], ['Reno', 39.53, -119.82, 6], ['Redding', 40.585, -122.385, 6.5], ['Eureka', 40.80, -124.15, 6.5], ['Santa Cruz', 36.98, -122.02, 8.5], ['Vallejo', 38.11, -122.25, 9], ['Livermore', 37.68, -121.765, 9], ['Los Angeles', 34.05, -118.24, 4], ['Seattle', 47.61, -122.33, 4], ['Denver', 39.74, -104.99, 4], ['Chicago', 41.88, -87.63, 3.5], ['New York', 40.71, -74.0, 3], ['Miami', 25.76, -80.19, 4], ['Mexico City', 19.43, -99.13, 3.5], ['São Paulo', -23.55, -46.63, 3], ['London', 51.51, -.12, 3], ['Paris', 48.86, 2.35, 4], ['Madrid', 40.42, -3.7, 4], ['Frankfurt', 50.11, 8.68, 5], ['Rome', 41.9, 12.5, 4], ['Istanbul', 41.01, 28.97, 3.5], ['Cairo', 30.04, 31.24, 3.5], ['Dubai', 25.2, 55.27, 3], ['Delhi', 28.61, 77.21, 3], ['Bangkok', 13.76, 100.5, 3.5], ['Singapore', 1.35, 103.82, 3], ['Hong Kong', 22.32, 114.17, 3.5], ['Tokyo', 35.68, 139.69, 3], ['Seoul', 37.57, 126.98, 4], ['Sydney', -33.87, 151.21, 3], ['Johannesburg', -26.2, 28.05, 3.5], ['Anchorage', 61.22, -149.9, 4]];
const ROADS = [
    [[-121.655, 36.677], [-121.568, 37.005], [-121.65, 37.13], [-121.89, 37.34], [-122.07, 37.41], [-122.22, 37.49], [-122.30, 37.56], [-122.395, 37.615], [-122.405, 37.77], [-122.478, 37.82], [-122.52, 37.97], [-122.565, 38.107], [-122.62, 38.235], [-122.71, 38.44], [-123.02, 38.8], [-123.2, 39.15], [-123.75, 39.9], [-124.1, 40.6], [-124.15, 40.8]],
    [[-122.39, 37.79], [-122.30, 37.825], [-122.305, 37.87], [-122.23, 38.1], [-122.05, 38.25], [-121.98, 38.36], [-121.74, 38.545], [-121.5, 38.58], [-121.07, 38.9], [-120.6, 39.25], [-120.18, 39.33], [-119.81, 39.53]],
    [[-122.36, 40.58], [-122.25, 40.15], [-122.2, 39.52], [-121.95, 38.95], [-121.75, 38.68], [-121.51, 38.58], [-121.32, 37.95], [-121.33, 37.72], [-121.01, 37.06], [-120.3, 36.2], [-119.47, 35.4], [-118.8, 34.8], [-118.4, 34.2]],
    [[-121.49, 38.58], [-121.29, 37.96], [-121.0, 37.64], [-120.48, 37.3], [-119.79, 36.74], [-119.3, 36.2], [-119.02, 35.37], [-118.9, 34.9]],
    [[-122.29, 37.82], [-122.2, 37.74], [-122.08, 37.63], [-121.98, 37.5], [-121.92, 37.4], [-121.9, 37.33]],
    [[-122.27, 37.82], [-122.05, 37.7], [-121.77, 37.7], [-121.55, 37.74], [-121.33, 37.72]],
    [[-122.12, 38.05], [-122.04, 37.95], [-121.98, 37.78], [-121.92, 37.67], [-121.87, 37.5], [-121.85, 37.33]],
];

/* ---------- type table ---------- */
/* code: [description, long name, icon, category, tas at cruise, ceiling] */
const TYPES = {
    A20N: ['L2J', 'AIRBUS A-320neo', 'a320', 'A3', 450], A321: ['L2J', 'AIRBUS A-321', 'a320', 'A3', 450], B738: ['L2J', 'BOEING 737-800', 'airliner', 'A3', 452], B39M: ['L2J', 'BOEING 737 MAX 9', 'airliner', 'A3', 453], E75L: ['L2J', 'EMBRAER ERJ-175 (long wing)', 'jet_nonswept', 'A3', 438],
    CRJ7: ['L2J', 'BOMBARDIER CRJ-700', 'jet_swept', 'A3', 440], B77W: ['L2J', 'BOEING 777-300ER', 'heavy_2e', 'A5', 490], A359: ['L2J', 'AIRBUS A-350-900', 'heavy_2e', 'A5', 488], B789: ['L2J', 'BOEING 787-9', 'heavy_2e', 'A5', 487], B763: ['L2J', 'BOEING 767-300', 'heavy_2e', 'A5', 470], B748: ['L4J', 'BOEING 747-8', 'heavy_4e', 'A5', 492],
    C172: ['L1P', 'CESSNA 172 SKYHAWK', 'cessna', 'A1', 110], SR22: ['L1P', 'CIRRUS SR-22', 'cirrus_sr22', 'A1', 165], BE58: ['L2P', 'BEECH 58 BARON', 'twin_small', 'A1', 180], PC12: ['L1T', 'PILATUS PC-12', 'single_turbo', 'A1', 260], C208: ['L1T', 'CESSNA 208 CARAVAN', 'single_turbo', 'A1', 170],
    B350: ['L2T', 'BEECH SUPER KING AIR 350', 'twin_large', 'A2', 290], GLF6: ['L2J', 'GULFSTREAM G650', 'jet_swept', 'A3', 488], C56X: ['L2J', 'CESSNA CITATION EXCEL', 'jet_swept', 'A2', 410], EC35: ['H2T', 'AIRBUS HELICOPTERS H135', 'helicopter', 'A7', 125], B407: ['H1T', 'BELL 407', 'helicopter', 'A7', 120], H60: ['H2T', 'SIKORSKY UH-60 BLACK HAWK', 'blackhawk', 'A7', 140],
    C17: ['L4J', 'BOEING C-17 GLOBEMASTER III', 'c17', 'A5', 450], C130: ['L4T', 'LOCKHEED C-130 HERCULES', 'c130', 'A4', 320], K35R: ['L4J', 'BOEING KC-135 STRATOTANKER', 'heavy_4e', 'A5', 460], F15: ['L2J', 'BOEING F-15 EAGLE', 'hi_perf', 'A6', 500], P8: ['L2J', 'BOEING P-8 POSEIDON', 'airliner', 'A4', 440], U2: ['L1J', 'LOCKHEED U-2', 'glider', 'A6', 410],
    GLID: ['G0', 'SCHLEICHER ASK-21', 'glider', 'B1', 55], BALL: ['B0', 'BALLOON', 'balloon', 'B2', 12], GND: ['', 'SURFACE VEHICLE', 'ground', 'C2', 20], TWR: ['', 'FIXED GROUND STATION', 'ground_tower', 'C3', 0],
};
/* ---------- local scripted traffic: 45 contacts around the receiver ---------- */
/* Every callsign, registration and hex here is invented. Civil hex codes are drawn from adf8xx-adfexx, which the FAA
   never assigns to N-numbers, and registrations start with N0, which is not a valid mark, so nothing points at a real airframe. */
const G = 1; // ground flag in a waypoint
const fin = (rwy, d, off = 0) => { // point on final: d nm out, off nm to the right of the inbound course
    const R = { '28R': [37.6136, -122.3571, 118], '28L': [37.6117, -122.3583, 118], '30': [37.7014, -122.2147, 129], '30L': [37.3503, -121.9182, 132], '04': [38.2560, -121.9480, 233] }[rwy];
    const p = dest(R[0], R[1], R[2], d); return off ? dest(p[0], p[1], R[2] - 90, off) : p;
};
const arr = (pre, rwy, off) => [...pre, [...fin(rwy, 15, off), 5000, 220], [...fin(rwy, 9, off), 3000, 180], [...fin(rwy, 4.5, off), 1500, 145], [...fin(rwy, 0, off), 60, 138], [...fin(rwy, -1.1, off), 0, 70, G], [...fin(rwy, -1.3, off), 0, 14, G], [37.6165, -122.3862, 0, 12, G], [37.6160, -122.3868, 0, 1, G]];
const loop = (la, lo, w, h, alt, gs, n, brg = 0, dAlt = 0) => { // racetrack or circle, n laps
    const out = [];
    for (let i = 0; i <= n * 12; i++) { const a = i / 12 * 2 * Math.PI, x = Math.cos(a) * w, y = Math.sin(a) * h, r = Math.hypot(x, y); const p = dest(la, lo, mod(Math.atan2(x, y) * R2D + brg, 360), r); out.push([p[0], p[1], alt + Math.sin(a * 1.5) * dAlt, gs]); }
    return out;
};
const LOCAL = [
    // hex suffix, callsign, reg, type, source, squawk, route, seconds into path at load, path, extras
    ['f8a1', 'KLT482', 'N0482K', 'E75L', 'adsb', '7700', 'RNO–OAK', 860, [[39.9, -119.6, 24000, 410], [39.2, -120.5, 18000, 360], [38.72, -121.15, 11000, 290], ...loop(38.32, -121.55, 4, 9, 10000, 235, 5, 25), [38.0, -121.75, 7000, 220], [...fin('30', 15), 4500, 200], [...fin('30', 0), 40, 135], [...fin('30', -1.4), 0, 30, G]], { op: 'Klamath Air (fictional)', emergency: 'general', year: 2016 }],
    ['f8a2', 'UAL1175', 'N0751U', 'B39M', 'adsb', '3241', 'DEN–SFO', 1180, arr([[37.9, -118.4, 34000, 455], [37.45, -120.3, 17000, 380], [37.32, -121.3, 9000, 270]], '28R'), { op: 'United Airlines', year: 2021 }],
    ['f8a3', 'ASA338', 'N0238A', 'B738', 'adsb', '3312', 'SEA–SFO', 1295, arr([[40.9, -121.6, 35000, 450], [38.9, -121.3, 18000, 390], [37.6, -121.15, 9000, 280], [37.36, -121.55, 7000, 230]], '28L'), { op: 'Alaska Airlines', year: 2014 }],
    ['f8a4', 'SKW5512', 'N0912S', 'E75L', 'adsb', '1746', 'BOI–SFO', 1090, arr([[39.9, -119.3, 33000, 440], [38.2, -120.6, 16000, 350], [37.38, -121.3, 9000, 265]], '28R'), { op: 'SkyWest Airlines', year: 2018 }],
    ['f8a5', 'DAL1968', 'N0368D', 'A321', 'adsb', '2207', 'MSP–SFO', 860, arr([[38.6, -117.4, 36000, 460], [37.6, -119.9, 19000, 400], [37.33, -121.2, 10000, 290]], '28L'), { op: 'Delta Air Lines', year: 2019 }],
    ['f8a6', 'SWA2281', 'N0281W', 'B738', 'adsb', '4621', 'LAS–OAK', 990, arr([[36.6, -117.2, 38000, 450], [36.9, -119.8, 22000, 410], [37.2, -121.2, 10000, 290], [37.45, -121.75, 6500, 235]], '30'), { op: 'Southwest Airlines', year: 2015 }],
    ['f8a7', 'SWA614', 'N0614W', 'B738', 'adsb', '4633', 'SAN–SJC', 900, arr([[34.9, -119.6, 34000, 440], [36.2, -120.9, 17000, 370], [36.95, -121.5, 7500, 260]], '30L'), { op: 'Southwest Airlines', year: 2012 }],
    ['f8a8', 'ANA108', 'N0108J', 'B77W', 'adsb', '2513', 'HND–SFO', 1500, arr([[39.6, -128.4, 35000, 505], [38.6, -124.6, 24000, 440], [38.0, -122.9, 11000, 310], [37.75, -121.9, 8000, 250], [37.42, -121.75, 5500, 220]], '28R'), { op: 'All Nippon Airways', year: 2017 }],
    ['f8a9', 'UAL2402', 'N0402U', 'A20N', 'adsb', '1523', 'SFO–ORD', 260, [[37.6063, -122.381, 0, 5, G], [37.6085, -122.3795, 0, 60, G], [37.6273, -122.3671, 400, 165], [37.72, -122.32, 3000, 230], [37.9, -122.1, 9000, 310], [38.3, -121.2, 20000, 420], [39.0, -119.2, 33000, 470], [39.8, -116.5, 35000, 480]], { op: 'United Airlines', year: 2022 }],
    ['f8aa', 'JBU916', 'N0916J', 'A321', 'adsb', '1550', 'SFO–JFK', 520, [[37.609, -122.383, 0, 5, G], [37.6265, -122.3706, 350, 160], [37.78, -122.28, 4200, 250], [37.95, -121.8, 12000, 340], [38.2, -120.5, 25000, 450], [38.6, -117.6, 35000, 485]], { op: 'JetBlue', year: 2018 }],
    ['f8ab', 'SWA1809', 'N0809W', 'B39M', 'adsb', '4657', 'OAK–BUR', 350, [[37.7014, -122.2147, 0, 5, G], [37.7201, -122.2422, 500, 160], [37.80, -122.36, 3500, 240], [37.62, -122.62, 9000, 320], [36.9, -122.1, 21000, 420], [35.6, -120.4, 32000, 455], [34.6, -119.0, 21000, 400]], { op: 'Southwest Airlines', year: 2023 }],
    ['f8ac', 'SKW3390', 'N0390S', 'CRJ7', 'adsb', '1712', 'SFO–MFR', 640, [[37.6063, -122.381, 0, 5, G], [37.6273, -122.3671, 400, 155], [37.8, -122.4, 5000, 260], [38.5, -122.6, 17000, 380], [39.8, -122.6, 28000, 430], [41.6, -122.8, 20000, 400]], { op: 'SkyWest Airlines', year: 2006 }],
    ['f8ad', 'UAL837', 'N0837U', 'B789', 'adsb', '2064', 'SFO–NRT', 700, [[37.6287, -122.3934, 0, 5, G], [37.626, -122.42, 600, 170], [37.66, -122.7, 6000, 290], [38.0, -123.6, 18000, 420], [38.8, -126.2, 34000, 485], [39.4, -128.6, 34000, 488]], { op: 'United Airlines', year: 2019 }],
    ['f8ae', 'UAE226', 'N0226E', 'B77W', 'adsb', '7421', 'SFO–DXB', 900, [[37.9, -122.2, 9000, 320], [39.2, -121.2, 24000, 450], [41.2, -119.6, 31000, 500], [43.0, -118.2, 31000, 505]], { op: 'Emirates', year: 2014 }],
    ['f8af', 'ASA1122', 'N0122A', 'B39M', 'adsb', '6014', 'SEA–LAX', 1250, [[41.9, -122.9, 37000, 455], [38.4, -121.9, 37000, 460], [35.2, -120.1, 35000, 452], [34.3, -119.3, 20000, 400]], { op: 'Alaska Airlines', year: 2022 }],
    ['f8b0', 'AAL2714', 'N0714A', 'A321', 'adsb', '2146', 'PDX–PHX', 1100, [[42.0, -121.5, 35000, 470], [39.0, -119.8, 35000, 472], [36.4, -117.6, 35000, 470]], { op: 'American Airlines', year: 2016 }],
    ['f8b1', 'QXE2106', 'N0106Q', 'E75L', 'adsb', '1132', 'SAN–PDX', 1500, [[34.4, -119.8, 34000, 430], [37.4, -121.3, 36000, 432], [40.2, -122.2, 36000, 430], [42.0, -122.6, 30000, 420]], { op: 'Horizon Air', year: 2020 }],
    ['f8b2', 'FDX1411', 'N0411F', 'B763', 'adsb', '3525', 'MEM–OAK', 1350, arr([[37.0, -117.2, 38000, 455], [37.3, -119.8, 20000, 400], [37.35, -121.2, 10000, 280]], '30'), { op: 'FedEx', year: 2015 }],
    ['f8b3', 'CPA892', 'N0892C', 'A359', 'adsb', '2071', 'HKG–SFO', 700, arr([[38.9, -126.6, 33000, 500], [38.3, -124.0, 21000, 430], [37.95, -122.75, 11000, 300], [37.7, -121.85, 8000, 250], [37.4, -121.7, 5500, 220]], '28L'), { op: 'Cathay Pacific', year: 2018 }],
    ['f8b4', 'ROU1893', 'N0893R', 'A321', 'adsb', '3364', 'YVR–SFO', 980, arr([[41.8, -123.6, 36000, 455], [39.2, -123.0, 24000, 420], [38.0, -122.6, 11000, 300], [37.72, -121.95, 8000, 250], [37.4, -121.8, 5500, 225]], '28R'), { op: 'Air Canada Rouge', year: 2017 }],
    ['f8b5', 'GLF6', 'N0650G', 'GLF6', 'adsb', '4110', 'SJC–TEB', 600, [[37.3503, -121.9182, 0, 8, G], [37.3751, -121.9417, 500, 170], [37.5, -121.8, 6000, 290], [37.9, -120.6, 22000, 450], [38.4, -118.6, 41000, 495], [38.9, -116.4, 43000, 500]], { ladd: 1, op: 'Owner data limited (LADD)', year: 2018, noCall: 1 }],
    ['f8b6', 'DCM2148', '', 'C56X', 'adsb', '1427', '', 760, [[35.4, -119.9, 29000, 400], [36.6, -121.2, 14000, 330], [37.0, -121.7, 6000, 250], [37.5, -122.1, 2500, 180], [37.66, -122.12, 200, 110]], { pia: 1, op: 'Privacy ICAO address' }],
    ['f8b7', 'EJA491', 'N0491Q', 'C56X', 'adsb', '1455', 'MRY–TRK', 700, [[36.587, -121.843, 200, 140], [36.95, -121.4, 12000, 320], [37.9, -121.0, 23000, 400], [39.0, -120.3, 14000, 330], [39.3, -120.1, 7000, 180]], { op: 'NetJets', year: 2011 }],
    // general aviation, mostly 978 MHz UAT
    ['f8c0', 'N0721C', 'N0721C', 'C172', 'uat', '1200', '', 700, loop(37.474, -122.128, 1.4, .55, 750, 88, 8, 135, 250), { op: 'Peninsula Flying Club (fictional)', year: 1981 }],
    ['f8c1', 'N0184P', 'N0184P', 'C172', 'uat', '1200', '', 1100, loop(37.674, -122.142, 1.3, .5, 850, 92, 9, 140, 300), { year: 1977 }],
    ['f8c2', 'N0522R', 'N0522R', 'SR22', 'adsb', '1200', '', 900, [[36.6, -121.8, 1200, 130], [37.0, -121.9, 6500, 158], [37.62, -122.55, 6500, 166], [38.2, -122.4, 5500, 168], [38.5, -122.81, 1300, 120]], { year: 2019 }],
    ['f8c3', 'N0338B', 'N0338B', 'BE58', 'uat', '4252', '', 1200, [[38.69, -121.6, 1500, 130], [38.1, -121.9, 6000, 175], [37.5, -121.9, 6000, 178], [36.6, -121.8, 1500, 140]], { year: 1996 }],
    ['f8c4', 'N0907V', 'N0907V', 'C172', 'uat', '1200', '', 600, loop(37.92, -121.98, 4, 3, 2800, 98, 5, 20, 500), { year: 2004 }],
    ['f8c5', 'N0467T', 'N0467T', 'PC12', 'adsb', '4177', 'CCR–SBA', 800, [[37.99, -122.06, 300, 120], [37.6, -121.7, 12000, 230], [36.4, -120.9, 21000, 270], [35.0, -120.0, 15000, 250]], { year: 2015 }],
    ['f8c6', 'N0021L', 'N0021L', 'GLID', 'uat', '1202', '', 900, loop(39.28, -120.15, 2.2, 1.8, 12500, 52, 10, 0, 1800), { year: 1984 }],
    ['f8c7', 'SKYBAY1', 'N0777H', 'BALL', 'uat', '1200', '', 500, [[38.40, -122.38, 900, 6], [38.41, -122.36, 1800, 8], [38.415, -122.33, 1400, 7], [38.42, -122.30, 500, 5]], { year: 2012 }],
    // helicopters
    ['f8d0', 'NEWS7', 'N0070N', 'B407', 'adsb', '1200', '', 800, loop(37.785, -122.405, .9, .7, 1100, 62, 14, 0, 120), { op: 'Bay News Pool (fictional)', year: 2009 }],
    ['f8d1', 'REACH5', 'N0005R', 'EC35', 'adsb', '1200', 'STS–SFO', 420, [[38.44, -122.70, 900, 118], [38.1, -122.52, 1400, 128], [37.86, -122.47, 1300, 126], [37.766, -122.39, 300, 60], [37.7655, -122.3895, 60, 4]], { op: 'Air ambulance (fictional)', year: 2017 }],
    ['ae0a', '', '', 'H60', 'mlat', '4401', '', 700, loop(37.42, -122.03, 6, 2, 1500, 118, 5, 320, 300), { mil: 1, op: 'California Air National Guard' }],
    // military
    ['ae0b', 'RCH482', '', 'C17', 'adsb', '3405', 'SUU–HIK', 620, [[38.2560, -121.9480, 0, 10, G], [38.2690, -121.9090, 600, 165], [38.36, -121.98, 4500, 250], [38.2, -122.7, 14000, 370], [37.5, -124.6, 28000, 440], [36.9, -127.4, 32000, 455]], { mil: 1, op: 'United States Air Force', year: 2001 }],
    ['ae0c', 'HOBO51', '', 'C130', 'mlat', '4433', '', 1500, loop(38.6, -123.7, 9, 22, 9500, 285, 3, 330, 400), { mil: 1, op: 'United States Air Force' }],
    ['ae0d', 'PEARL12', '', 'P8', 'adsb', '1300', '', 1700, loop(37.1, -124.2, 14, 24, 21000, 390, 3, 350, 900), { mil: 1, op: 'United States Navy', year: 2016 }],
    ['ae0e', 'DRAGN81', '', 'U2', 'mlat', '', '', 1600, [[39.136, -121.437, 2000, 160], [39.4, -122.4, 30000, 260], [38.7, -124.2, 60000, 390], [36.6, -123.2, 60000, 395], [37.9, -120.4, 60000, 395], [39.1, -121.4, 24000, 260]], { mil: 1, op: 'United States Air Force', year: 1988, noAlt: 1 }],
    ['ae0f', 'BAGR21', '', 'F15', 'mlat', '4501', '', 900, loop(36.7, -120.6, 16, 9, 24000, 430, 5, 40, 5000), { mil: 1, op: 'California Air National Guard' }],
    ['ae10', 'BAGR22', '', 'F15', 'mlat', '4502', '', 912, loop(36.72, -120.61, 16, 9, 23500, 430, 5, 40, 5000), { mil: 1, op: 'California Air National Guard' }],
    // rebroadcast and anonymous targets, ids are not ICAO addresses
    ['~2a01f4', '', '', '', 'tisb', '', '', 600, [[37.86, -121.9, 2400, 96], [37.7, -121.75, 3200, 102], [37.5, -121.6, 2800, 100]], { tisb: 1 }],
    ['~2a0217', '', '', '', 'adsr', '1200', '', 900, [[38.3, -122.28, 1800, 88], [38.05, -122.2, 2900, 97], [37.8, -121.95, 2500, 95]], {}],
    ['~ff00a3', '', '', '', 'mlat', '', '', 700, [[37.2, -121.6, 7600, 210], [37.9, -121.5, 11500, 260], [38.7, -121.5, 6000, 190]], {}],
    // surface
    ['f8e0', 'OPS7', '', 'GND', 'adsb', '', '', 300, [[37.6155, -122.3900, 0, 14, G], [37.6215, -122.3835, 0, 22, G], [37.6255, -122.3760, 0, 25, G], [37.6205, -122.3790, 0, 18, G], [37.6155, -122.3900, 0, 10, G]], { op: 'Airport operations' }],
    ['f8e1', 'SFOTWR', '', 'TWR', 'adsb', '', '', 0, [[37.6148, -122.3838, 0, 0, G], [37.6148, -122.38381, 0, 0, G]], { op: 'Test transponder' }],
];
const NOPOS = [ // Mode S only: in the table, not on the map
    ['f8f0', 'UPS2958', 'N0958P', 'B763', '2351', 37000, 462], ['f8f1', '', 'N0060T', 'B350', '4066', 24000, 281], ['ae11', 'TOPCT34', '', 'K35R', '3411', 26000, 430],
];
const REGION = { iN: 'United States', cc: 'US' };
/* carriers by home region: a flight is flown by a carrier from one of its two ends */
const AIRLINES = {NA: 'UAL|United Airlines|US,DAL|Delta Air Lines|US,AAL|American Airlines|US,SWA|Southwest Airlines|US,ASA|Alaska Airlines|US,JBU|JetBlue Airways|US,SKW|SkyWest Airlines|US,ACA|Air Canada|CA,WJA|WestJet|CA,AMX|Aeromexico|MX'.split(',').map(s => s.split('|')), SA: 'TAM|LATAM Brasil|BR,GLO|Gol|BR,AZU|Azul|BR,AVA|Avianca|CO,LAN|LATAM Chile|CL'.split(',').map(s => s.split('|')), EU: 'RYR|Ryanair|IE,EZY|easyJet|GB,BAW|British Airways|GB,DLH|Lufthansa|DE,AFR|Air France|FR,KLM|KLM|NL,WZZ|Wizz Air|HU,SAS|SAS|SE,IBE|Iberia|ES,VLG|Vueling|ES,SWR|SWISS|CH,AUA|Austrian Airlines|AT,LOT|LOT Polish Airlines|PL,TAP|TAP Air Portugal|PT,THY|Turkish Airlines|TR,EIN|Aer Lingus|IE'.split(',').map(s => s.split('|')), ME: 'UAE|Emirates|AE,QTR|Qatar Airways|QA,ETD|Etihad Airways|AE,SVA|Saudia|SA'.split(',').map(s => s.split('|')), AF: 'ETH|Ethiopian Airlines|ET,SAA|South African Airways|ZA,MSR|EgyptAir|EG,RAM|Royal Air Maroc|MA'.split(',').map(s => s.split('|')), IN: 'AIC|Air India|IN,IGO|IndiGo|IN'.split(',').map(s => s.split('|')), EA: 'CES|China Eastern|CN,CCA|Air China|CN,CSN|China Southern|CN,ANA|All Nippon Airways|JP,JAL|Japan Airlines|JP,KAL|Korean Air|KR,CPA|Cathay Pacific|HK,EVA|EVA Air|TW,SIA|Singapore Airlines|SG,THA|Thai Airways|TH'.split(',').map(s => s.split('|')), OC: 'QFA|Qantas|AU,VOZ|Virgin Australia|AU,ANZ|Air New Zealand|NZ'.split(',').map(s => s.split('|'))};
const regionOf = (la, lo) => lo < -30 ? (la > 13 ? 'NA' : 'SA') : la > 34.5 && lo < 42 ? 'EU' : la < 34.5 && la > 11 && lo > 34 && lo < 60 ? 'ME' : lo < 52 ? 'AF' : lo < 92 ? 'IN' : la < -8 ? 'OC' : 'EA';
const CC_NAME = { US: 'United States', GB: 'United Kingdom', DE: 'Germany', FR: 'France', NL: 'Netherlands', IE: 'Ireland', TR: 'Türkiye', AE: 'United Arab Emirates', QA: 'Qatar', IN: 'India', SG: 'Singapore', HK: 'Hong Kong', CN: 'China', JP: 'Japan', KR: 'Republic of Korea', AU: 'Australia', BR: 'Brazil', ET: 'Ethiopia', SE: 'Sweden', ES: 'Spain' , CA: 'Canada', MX: 'Mexico', CO: 'Colombia', CL: 'Chile', HU: 'Hungary', CH: 'Switzerland', AT: 'Austria', PL: 'Poland', PT: 'Portugal', SA: 'Saudi Arabia', ZA: 'South Africa', EG: 'Egypt', MA: 'Morocco', TW: 'Taiwan', TH: 'Thailand', NZ: 'New Zealand' };
const EMERG = { 7500: 'HIJACK', 7600: 'NORDO', 7700: 'EMERG' };
const SRC = { // data source -> [short code, label, tar1090 row tint light, dark]
    adsb: ['ADS-B', 'ADS-B', '#d8f4ff', '#2a5363'], uat: ['UAT', 'UAT 978', '#c4ffdc', '#295f3e'], adsr: ['ADS-R', 'ADS-R', '#c4ffdc', '#295f3e'], mlat: ['MLAT', 'MLAT', '#fdf7dd', '#60572e'],
    tisb: ['TIS-B', 'TIS-B', '#ffd8e6', '#632a3f'], modeS: ['MODE-S', 'Mode S', '#d8d8ff', '#2a2a63'], adsc: ['ADS-C', 'ADS-C', '#9efa9e', '#275327'], other: ['OTHER', 'Other', '#dcdcdc', '#424242'], ais: ['AIS', 'AIS', '#dcdcdc', '#424242'],
};

/* ---------- simulator: position is a pure function of time, so trails, replay and wake-up all agree ---------- */
class Sim {
    constructor() { this.epoch = Date.now(); this.list = []; }
    static buildPath(w) {
        const cum = [0]; let t = 0;
        for (let i = 1; i < w.length; i++) {
            const d = distNm(w[i - 1][0], w[i - 1][1], w[i][0], w[i][1]);
            t += Math.max(2, d / Math.max(4, (w[i - 1][3] + w[i][3]) / 2) * 3600); cum.push(t);
        }
        return { w, cum, dur: t };
    }
    static at(P, t, out) { // raw point on the polyline
        t = clamp(t, 0, P.dur - .001); let a = 0, b = P.cum.length - 1;
        while (b - a > 1) { const m = (a + b) >> 1; P.cum[m] <= t ? a = m : b = m; }
        const f = (t - P.cum[a]) / (P.cum[b] - P.cum[a] || 1), A = P.w[a], B = P.w[b];
        out[0] = A[0] + (B[0] - A[0]) * f; out[1] = A[1] + (B[1] - A[1]) * f; out[2] = A[2] + (B[2] - A[2]) * f; out[3] = A[3] + (B[3] - A[3]) * f; out[4] = A[4] && B[4] ? 1 : 0; out[5] = B[2]; return out;
    }
    static smooth(P, t) { // short moving average rounds the corners into flyable turns
        const o = [0, 0, 0, 0, 0, 0], q = [0, 0, 0, 0, 0, 0];
        for (let k = -2; k <= 2; k++) { Sim.at(P, clamp(t + k * 9, 0, P.dur - .002), q); for (let j = 0; j < 4; j++) o[j] += q[j] / 5; if (!k) { o[4] = q[4]; o[5] = q[5]; } }
        return o;
    }
    base(a) { const T = TYPES[a.t] || ['', '', a.src === 'tisb' || a.hex[0] === '~' ? 'unknown' : 'unknown', '', 200]; a.desc = T[0]; a.typeLong = T[1]; a.shape = T[2]; a.category = a.tisb ? '' : T[3]; a.tasC = T[4]; return a; }
    setProfile(p, empty) {
        this.profile = p; this.list = [];
        if (empty) return;
        p === 'global' ? this.buildGlobal(4800) : this.buildLocal();
        this.list.forEach((a, i) => { a.i = i; a.msgs = 40 + Math.floor(a.rate0 * 420); a.sel = false; });
        this.byHex = new Map(this.list.map(a => [a.hex, a]));
    }
    buildLocal() {
        const r = rng(11);
        for (const [h, cs, reg, t, src, sqk, route, at, w, x] of LOCAL) {
            const hex = h[0] === '~' ? h : (h.startsWith('ae') ? 'ae' + h.slice(2) + '4c' : 'ad' + h);
            const P = Sim.buildPath(w), mil = !!x.mil;
            this.list.push(this.base({ hex, flight: x.noCall ? '' : cs, r: reg, t, src, squawk: sqk, route, P, off: Math.min(at, P.dur * .92), mil, ladd: !!x.ladd, pia: !!x.pia, op: x.op || (reg ? 'Private owner' : ''), year: x.year || '', emergency: x.emergency || 'none', noAlt: x.noAlt, tisb: src === 'tisb', cc: hex[0] === '~' ? '' : 'US', country: hex[0] === '~' ? 'Unassigned' : 'United States', rate0: src === 'mlat' || src === 'tisb' ? .5 + r() : 2 + r() * 6, jit: r(), airline: /Air|Airlines|Emirates|FedEx|NetJets|JetBlue|Pacific|Nippon/.test(x.op || '') ? x.op : '' }));
        }
        for (const [h, cs, reg, t, sqk, alt, gs] of NOPOS) this.list.push(this.base({ hex: (h.startsWith('ae') ? 'ae' + h.slice(2) + '4c' : 'ad' + h), flight: cs, r: reg, t, src: 'modeS', squawk: sqk, route: '', P: null, off: 0, fixAlt: alt, fixGs: gs, mil: h.startsWith('ae'), op: h.startsWith('ae') ? 'United States Air Force' : '', year: '', emergency: 'none', cc: 'US', country: 'United States', rate0: 1 + r(), jit: r(), airline: '' }));
    }
    buildGlobal(n) {
        const r = rng(2026), tw = HUBS.reduce((s, h) => s + h.w, 0);
        const pick = () => { let x = r() * tw; for (const h of HUBS) if ((x -= h.w) <= 0) return h; return HUBS[0]; };
        const jets = ['A20N', 'A321', 'B738', 'B39M', 'E75L', 'CRJ7'], heavy = ['B77W', 'A359', 'B789', 'B763', 'B748'], ga = ['C172', 'SR22', 'BE58', 'PC12', 'C208', 'B350'];
        for (let i = 0; i < n; i++) {
            const k = r(), A = pick(); let B = pick(), g = 0;
            const a = { emergency: 'none', year: 1998 + Math.floor(r() * 28), jit: r(), airline: '', op: '', route: '' };
            if (k < .15) { // general aviation near a hub
                const p = dest(A.la, A.lo, r() * 360, 8 + r() * 130), q = dest(p[0], p[1], r() * 360, 30 + r() * 90);
                a.t = ga[Math.floor(r() * ga.length)]; a.A = p; a.B = q; a.cr = 1500 + Math.floor(r() * 20) * 500; a.gs = TYPES[a.t][4]; g = 1;
            } else {
                let tries = 0; while ((B === A || (distNm(A.la, A.lo, B.la, B.lo) > 2600 && r() < .72)) && tries++ < 30) B = pick();
                const d = distNm(A.la, A.lo, B.la, B.lo); a.t = d > 2400 ? heavy[Math.floor(r() * 5)] : jets[Math.floor(r() * 6)];
                a.A = [A.la + (r() - .5) * .3, A.lo + (r() - .5) * .3]; a.B = [B.la + (r() - .5) * .3, B.lo + (r() - .5) * .3]; a.cr = 29000 + Math.floor(r() * 7) * 2000; a.gs = TYPES[a.t][4] + (r() - .5) * 50; a.route = A.i + '–' + B.i;
            }
            const d = Math.max(20, distNm(a.A[0], a.A[1], a.B[0], a.B[1])); a.dNm = d; a.durS = d / a.gs * 3600; a.f0 = r();
            const us = a.A[1] < -60 && a.A[1] > -130 && a.A[0] > 24 && a.A[0] < 50, RG = regionOf(...(r() < .55 ? a.A : a.B)), set_ = AIRLINES[RG], al = set_[Math.floor(r() * set_.length)];
            const s = r(); a.src = g ? (us && s < .5 ? 'uat' : s < .85 ? 'adsb' : 'mlat') : s < .9 ? 'adsb' : s < .955 ? 'mlat' : s < .975 ? 'tisb' : (d > 2400 ? 'adsc' : 'adsb');
            a.mil = r() < .016; a.ladd = !a.mil && r() < .02; a.pia = !a.mil && us && r() < .004;
            a.cc = al[2]; if (g && us) a.cc = 'US'; a.country = CC_NAME[a.cc];
            if (a.mil) { a.t = ['C17', 'C130', 'K35R', 'P8', 'H60', 'F15'][Math.floor(r() * 6)]; a.flight = ['RCH', 'NATO', 'ASY', 'RRR', 'CNV'][Math.floor(r() * 5)] + (100 + Math.floor(r() * 899)); a.op = 'Military'; a.r = ''; }
            else if (g) { a.r = 'N0' + (100 + Math.floor(r() * 899)) + 'ABCDEFGH'[Math.floor(r() * 8)]; a.flight = a.r; a.op = 'Private owner'; }
            else { a.flight = al[0] + (1 + Math.floor(r() * 8999)); a.op = a.airline = al[1]; a.r = a.cc + '-0' + (100 + Math.floor(r() * 899)); }
            a.hex = (a.mil ? 'ae' : 'ad') + (0x8000 + i).toString(16).padStart(4, '0'); // unassigned block, see note above LOCAL
            a.squawk = g ? '1200' : String(1000 + Math.floor(r() * 5776)).replace(/[89]/g, '3');
            a.rate0 = 1 + r() * 7; a.ehsP = r(); a.rcv = 1 + Math.floor(r() * 9); a.rId = (Math.floor(r() * 0xffffffff)).toString(16).padStart(8, '0') + '-' + (Math.floor(r() * 0xffff)).toString(16).padStart(4, '0');
            const f = D2R, v = (la, lo) => [Math.cos(la * f) * Math.cos(lo * f), Math.cos(la * f) * Math.sin(lo * f), Math.sin(la * f)];
            a.va = v(...a.A); a.vb = v(...a.B); a.om = Math.acos(clamp(a.va[0] * a.vb[0] + a.va[1] * a.vb[1] + a.va[2] * a.vb[2], -1, 1)) || 1e-6;
            a.fUp = Math.min(.3, 110 / d) * (g ? .35 : 1); this.list.push(this.base(a));
        }
        const e = [[7700, 'general', 1210], [7600, 'nordo', 3050]];
        for (const [q, m, i] of e) { let j = i; while (this.list[j].src !== 'adsb' || this.list[j].mil || this.list[j].cr < 20000) j++; const a = this.list[j]; a.squawk = String(q); a.emergency = m; a.flight = 'KLT' + (400 + j % 99); a.op = a.airline = 'Klamath Air (fictional)'; }
    }
    /* great-circle point for a global contact at path fraction f */
    static gc(a, f, o) {
        const s = Math.sin(a.om), p = Math.sin((1 - f) * a.om) / s, q = Math.sin(f * a.om) / s;
        const x = p * a.va[0] + q * a.vb[0], y = p * a.va[1] + q * a.vb[1], z = p * a.va[2] + q * a.vb[2];
        o[0] = Math.atan2(z, Math.hypot(x, y)) * R2D; o[1] = Math.atan2(y, x) * R2D;
        const u = a.fUp, e = f < u ? f / u : f > 1 - u ? (1 - f) / u : 1; o[2] = a.cr * Math.min(1, e); o[3] = a.gs * (.45 + .55 * Math.min(1, e * 1.3)); return o;
    }
    secs(ms) { return (ms - this.epoch) / 1000; }
    /* update every contact to time ms */
    step(ms, dt) {
        const t = this.secs(ms), o = [0, 0, 0, 0];
        for (const a of this.list) {
            if (a.P) {
                const T = mod(a.off + t, a.P.dur), p = Sim.smooth(a.P, T), b = Sim.smooth(a.P, Math.max(0, T - 4)), n = Sim.smooth(a.P, T + 4);
                a.T = T; a.lat = p[0]; a.lon = p[1]; a.gnd = !!p[4]; a.alt = a.gnd ? 'ground' : Math.round(p[2] / 25) * 25; a.gs = Math.max(0, p[3] + Math.sin(t / 7 + a.jit * 9) * 1.2); a.tgt = p[5];
                if (distNm(b[0], b[1], n[0], n[1]) > .004) a.trk = brgDeg(b[0], b[1], n[0], n[1]); else a.trk = a.trk || 0;
                a.vs = a.gnd ? 0 : Math.round((n[2] - b[2]) / 8 * 60 / 64) * 64;
                if (a.noAlt) { a.alt = null; a.vs = null; }
            } else if (a.va) {
                const f = mod(a.f0 + t / a.durS, 1); Sim.gc(a, f, o); a.f = f; a.lat = o[0]; a.lon = o[1]; const alt = o[2]; a.gs = o[3];
                Sim.gc(a, Math.min(1, f + .002), o); a.trk = brgDeg(a.lat, a.lon, o[0], o[1]); a.alt = Math.round(alt / 25) * 25; a.gnd = false;
                a.vs = Math.round((o[2] - alt) / (.002 * a.durS) * 60 / 64) * 64; a.tgt = a.cr; if (Math.abs(a.vs) > 4000) a.vs = Math.sign(a.vs) * 4032;
            } else { a.lat = a.lon = null; a.alt = a.fixAlt; a.gs = a.fixGs; a.trk = null; a.vs = 0; a.tgt = a.fixAlt; }
            if (a.lat != null) { a.x = lonX(a.lon); a.y = latY(a.lat); }
            const slow = a.src === 'mlat' ? 9 : a.src === 'tisb' ? 7 : a.src === 'adsc' ? 900 : a.src === 'uat' ? 2 : 1.1;
            a.seenPos = a.lat == null ? null : mod(t * .37 + a.jit * 31, slow); a.seen = Math.min(a.seenPos == null ? 9 : a.seenPos, mod(t * .61 + a.jit * 17, 1.4));
            a.rate = Math.max(.1, a.rate0 * (1 + Math.sin(t / 11 + a.jit * 20) * .22)); a.msgs += Math.round(a.rate * dt);
            if (this.profile === 'local' && a.lat != null) { a.dist = distNm(SITE.lat, SITE.lon, a.lat, a.lon); a.brg = brgDeg(SITE.lat, SITE.lon, a.lat, a.lon); } else a.dist = a.brg = null;
            a.rssi = a.src === 'mlat' && this.profile === 'global' ? null : clamp(-3.5 - 9.2 * Math.log10(1 + (a.dist == null ? a.jit * 120 : a.dist) / 3) - a.jit * 3 + Math.sin(t / 5 + a.jit * 40) * .9, -49, -1.5);
        }
    }
    /* position history for one contact: [x, y, alt, epochMs, gnd] oldest first */
    trail(a, ms, backS, stepS) {
        const out = [], t = this.secs(ms), o = [0, 0, 0, 0];
        if (a.P) {
            const T = mod(a.off + t, a.P.dur), from = Math.max(0, T - backS);
            for (let u = from; u < T; u += stepS) { const p = Sim.smooth(a.P, u); out.push([lonX(p[1]), latY(p[0]), a.noAlt ? null : p[2], ms - (T - u) * 1000, p[4]]); }
            out.push([a.x, a.y, a.gnd ? 0 : a.alt, ms, a.gnd ? 1 : 0]);
        } else if (a.va) {
            const F = mod(a.f0 + t / a.durS, 1), n = clamp(Math.ceil(Math.min(backS, F * a.durS) / stepS), 1, 90), f0 = Math.max(0, F - backS / a.durS);
            for (let k = 0; k < n; k++) { const f = f0 + (F - f0) * k / n; Sim.gc(a, f, o); out.push([lonX(o[1]), latY(o[0]), o[2], ms - (F - f) * a.durS * 1000, 0]); }
            out.push([lonX(a.lon), latY(a.lat), a.alt, ms, 0]);
        }
        return out;
    }
    /* Mode S EHS and ADS-B v2 fields, named as readsb names them, computed only for contacts on screen in an inspector */
    detail(a, ms) {
        const d = { hex: a.hex, flight: a.flight, r: a.r, t: a.t, desc: a.desc, typeLong: a.typeLong, ownOp: a.op, year: a.year, country: a.country, cc: a.cc, category: a.category, squawk: a.squawk, emergency: a.emergency, route: a.route, airline: a.airline, dbFlags: [a.mil && 'MIL', a.pia && 'PIA', a.ladd && 'LADD'].filter(Boolean).join(' / ') || 'none', type: a.src, lat: a.lat, lon: a.lon, alt_baro: a.alt, gs: a.gs, track: a.trk, baro_rate: a.vs, rssi: a.rssi, messages: a.msgs, messageRate: a.rate, seen: a.seen, seen_pos: a.seenPos, r_dst: a.dist, r_dir: a.brg, pos_epoch: a.lat == null ? null : Math.round(ms / 1000 - (a.seenPos || 0)) };
        const t = this.secs(ms), alt = typeof a.alt === 'number' ? a.alt : 0, full = a.src === 'adsb' || a.src === 'modeS', lite = full || a.src === 'uat' || a.src === 'adsr', air = !a.gnd && a.t !== 'TWR';
        const wnd = a.lat == null ? 0 : 12 + alt / 40000 * 96 + Math.sin(a.lat * 1.7) * 8, wdir = mod(284 + Math.sin((a.lon || 0) * .8) * 22, 360), var_ = this.profile === 'global' ? 0 : 12.9;
        d.magDecl = a.lat == null || !var_ ? null : var_;
        if (this.profile === 'global') { d.rId = a.rId; d.receiverCount = a.rcv; }
        if (typeof a.alt === 'number' && a.src !== 'mlat' && a.src !== 'tisb') { d.alt_geom = Math.round((alt * 1.021 + 145) / 25) * 25; d.geom_rate = a.vs == null ? null : a.vs + (Math.sin(t / 3 + a.jit) > .3 ? 64 : 0); }
        if (full && air) { const ehs = this.profile !== 'global' || a.lat == null || a.ehsP < ({ EU: .94, ME: .6, EA: .5, IN: .45 }[regionOf(a.lat, a.lon)] ?? .22);
            const gv = a.gs, tr = (a.trk || 0) * D2R, wt = (wdir + 180) * D2R; // subtract the wind vector to get air vector
            const vx = gv * Math.sin(tr) - wnd * Math.sin(wt), vy = gv * Math.cos(tr) - wnd * Math.cos(wt), tas = Math.hypot(vx, vy), hdg = mod(Math.atan2(vx, vy) * R2D, 360);
            const Tk = alt > 36089 ? 216.65 : 288.15 - 1.9812 * alt / 1000, M = tas / (661.47 * Math.sqrt(Tk / 288.15)), pr = alt > 36089 ? .22336 * Math.exp(-(alt - 36089) / 20806) : (1 - 6.8756e-6 * alt) ** 5.2559;
            const qc = pr * ((1 + .2 * M * M) ** 3.5 - 1), ias = 661.47 * Math.sqrt(5 * ((qc + 1) ** (2 / 7) - 1));
            d.tas = tas; d.ias = ias; d.mach = M; d.true_heading = hdg; d.mag_heading = mod(hdg - var_, 360);
            if (M > .395) { d.oat = Tk - 273.15; d.tat = Tk * (1 + .2 * M * M) - 273.15; }
            if (a.trk != null && tas > 90) { d.wd = Math.round(wdir); d.ws = Math.round(wnd); }
            if (a.P) { const u = a.T, q = (k) => { const m = Sim.smooth(a.P, Math.max(0, u + k)), n = Sim.smooth(a.P, u + k + 3); return brgDeg(m[0], m[1], n[0], n[1]); }; let w = q(1) - q(-5); w = mod(w + 180, 360) - 180; d.track_rate = clamp(w / 6, -3.2, 3.2); }
            else d.track_rate = Math.sin(t / 40 + a.jit * 30) * .04;
            d.roll = Math.atan(tas * .514444 * d.track_rate * D2R / 9.80665) * R2D;
            const jet = /J|T/.test(a.desc[2] || ''), hi = alt > 17500;
            if (jet) {
                const lvl = Math.abs(a.vs || 0) < 200, tgt = Math.max(1500, Math.round((lvl ? alt : a.tgt) / 100) * 100), app = alt < 5200 && (a.vs || 0) < -300;
                d.nav_altitude_mcp = app ? 3000 : tgt; if (!app && a.src === 'adsb' && a.jit > .35) d.nav_altitude_fms = Math.round(a.tgt / 100) * 100 || null;
                d.nav_heading = mod(hdg - var_ + (a.jit - .5) * 4, 360); d.nav_qnh = hi ? 1013.6 : 1017.6;
                d.nav_modes = app ? ['autopilot', 'approach', 'tcas'] : lvl ? ['autopilot', 'althold', 'lnav', 'tcas'] : ['autopilot', 'vnav', 'lnav', 'tcas'];
                if (a.emergency === 'general') d.nav_modes = lvl ? ['althold', 'tcas'] : ['tcas'];
            } else d.nav_modes = a.t === 'C172' ? [] : ['autopilot'];
            if (!ehs) for (const k of ['tas', 'ias', 'mach', 'true_heading', 'mag_heading', 'oat', 'tat', 'wd', 'ws', 'roll', 'track_rate']) d[k] = null; // Mode S EHS is sent only when a radar asks
        } else if (full) { d.true_heading = a.trk; d.mag_heading = a.trk == null ? null : mod(a.trk - var_, 360); }
        if (lite && a.src !== 'modeS') {
            const old = a.year && a.year < 2010 && a.src === 'adsb', bad = a.emergency === 'nordo';
            d.version = old ? 1 : 2; d.nic = bad ? 6 : old ? 7 : 8; d.rc = bad ? 926 : old ? 371 : 186; d.nac_p = old ? 8 : bad ? 7 : 9 + (a.jit > .6 ? 1 : 0); d.nac_v = old ? 1 : 2; d.sil = 3; d.sil_type = 'perhour'; d.sda = old ? 1 : 2; d.gva = old ? null : 2; d.nic_baro = a.jit > .12 ? 1 : 0;
        }
        d.spi = a.hex === 'adf8c2' && mod(t, 90) < 18 ? 1 : 0;
        return d;
    }
}
/* tar1090 upintheair.json: {rings:[{alt: metres, points:[[lat,lon],...]}]}. Same shape here, generated from a made-up skyline. */
const UPINTHEAIR = (() => {
    const ridge = b => { const g = (c, w, h) => h * Math.exp(-(((mod(b - c + 180, 360) - 180) / w) ** 2)); return .12 + g(188, 24, 1.5) + g(150, 12, .8) + g(330, 20, 1.15) + g(60, 16, .95) + g(20, 9, .5) + .16 * Math.sin(b * D2R * 7) + .07 * Math.sin(b * D2R * 17); };
    return { id: 'MOCKSFO1', refraction: .25, rings: [3048, 6096, 9144, 12192].map(m => ({ alt: m, points: Array.from({ length: 180 }, (_, i) => { const b = i * 2, el_ = Math.max(.02, ridge(b)) * D2R * .9, ft = m * 3.28084 - SITE.elevFt, horizon = 1.23 * (Math.sqrt(ft) + Math.sqrt(SITE.elevFt)); const k = Math.tan(el_) * 6076; let d = horizon; if (k > 40) d = Math.min(d, (-k + Math.sqrt(k * k + 4 * .883 * .78 * ft)) / (2 * .883 * .78)); return dest(SITE.lat, SITE.lon, b, clamp(d, 8, 268)); }) })) };
})();
const ACTUAL_RANGE = UPINTHEAIR.rings[3].points.map((p, i) => { const b = i * 2, d = distNm(SITE.lat, SITE.lon, p[0], p[1]) * (.8 + .1 * Math.sin(b * .21) + .06 * Math.sin(b * .9)); return dest(SITE.lat, SITE.lon, b, d); });
