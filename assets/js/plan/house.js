// The house as a simple 3D model, in metres: X runs along the street front, Y is up, Z points at the street.
// Used by scene.js. PHOTO is the camera that took the street photo, so the model lands on it exactly.
import { ShapeUtils, Vector2 } from './three.module.min.js';
import { GROUND_WALLS, GARAGE_BRICK, UPPER_WALLS, UPPER_SOLID } from './walls.js';

export const PHOTO = { W: 2016, H: 1512, f: 1398.2, yaw: -23.472, pitch: 6.995, roll: -0.167, pos: [-10.142, 1.793, 15.110] };

export const G = { GROUND: 0, UPPER: 1, ROOF: 2, LOW: 3, SITE: 4 };
export const K = { PLAIN: 0, WOOD: 1, TILE: 2, SLAB: 3, WATER: 4, DOOR: 5, GLASS: 6, GRAVEL: 7, LAWN: 8, EARTH: 9, DECK: 10, SIDING: 11, BRICK: 12, SEAM: 13, SLAT: 14, WALL: 15, BED: 16, STONE: 17 };

const FT = 0.3048, X = z => (23 - z) * FT, Z = x => (x - 80) * FT, L2 = 11.2;
export const F0 = 0.256, F1 = F0 + L2 * FT, CUT = 1.15;
const Y = y => F0 + y * FT, CF = CUT / FT;
export const DOOR = [X(25.25), Y(3.55), Z(47.9)], LAWN = [-8.73, 2.6, 3.45], SLATS = [X(22.54), X(8.17), Y(14.897)];
const SOFFIT = 6.984, CEIL = 9, PARAPET = 12.02, GRADE = -0.84;

const RZ = 16.34, RY = 22.653, RP = 0.162, RT = 0.26 / FT, RX0 = -4.9, RX1 = 84.85, RN = -2.8, RS = 26.8;
const roofTop = z => RY - Math.abs(z - RZ) * RP, under = z => roofTop(z) - RT;

const FALL = [[-90, -5], [-31, -3.4], [-26, -1.9], [-8.6, 0], [0, 0], [90, -2.34]];
const grade = z => { let i = 0; while (i < FALL.length - 2 && z > FALL[i + 1][0]) i++; const [a, p] = FALL[i], [b, q] = FALL[i + 1]; return p + (q - p) * (z - a) / (b - a); };

const rgb = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
const REAL = { brick: rgb(0xa2968c), siding: rgb(0xa18c81), dark: rgb(0x2b282a), metal: rgb(0x4b5052), glass: rgb(0x1d2428), concrete: rgb(0xc9cac8), inside: rgb(0xb9b2a8), soffit: rgb(0x4a2f22), fence: rgb(0x5d3f35), door: rgb(0xa8491a), garage: rgb(0x6a6e72), cedar: rgb(0x7d452c), earth: rgb(0x2f2827) };
const TINT = { white: rgb(0xffffff), wood: rgb(0xffffff), tile: rgb(0xffffff), slab: rgb(0xffffff), water: rgb(0xffffff), lawn: rgb(0xffffff), gravel: rgb(0xffffff), glass: rgb(0xdedede), soft: rgb(0xffffff), linen: rgb(0xffffff), rug: rgb(0xffffff), metal: rgb(0xf2f2f2), door: rgb(0xd2591c), deck: rgb(0xffffff) };

export function build() {
  const S = { pos: [], nor: [], real: [], tint: [], info: [], floor: [] };
  const N = { a: [], b: [], info: [] };

  const tri = (g, a, b, c, o, fl) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1; n = n.map(k => k / l);
    [a, b, c].forEach((p, i) => { S.pos.push(...p); S.nor.push(...n); S.real.push(...o.real); S.tint.push(...o.tint); S.info.push(g, o.kind); S.floor.push(...(fl ? fl[i] : [0, 0, 0, o.base ?? 0])); });
  };
  const opt = o => ({ real: REAL.inside, tint: TINT.white, kind: K.PLAIN, ...o });
  const line = (g, a, b, cls = 1, w = 1) => {
    if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-4) return;
    N.a.push(...a); N.b.push(...b); N.info.push(g, cls, w);
  };
  const path = (g, pts, cls, w, close) => { for (let i = 0; i < pts.length - (close ? 0 : 1); i++) line(g, pts[i], pts[(i + 1) % pts.length], cls, w); };

  const prism = (g, P, y0, y1, o = {}) => {
    o = opt(o); let area = 0;
    P.forEach((p, i) => { const q = P[(i + 1) % P.length]; area += p[0] * q[1] - q[0] * p[1]; });
    if (area > 0) P = [...P].reverse();
    const lo = p => typeof y0 === 'function' ? y0(p[0], p[1]) : y0, hi = p => typeof y1 === 'function' ? y1(p[0], p[1]) : y1;
    const n = P.length, B = P.map(p => [p[0], lo(p), p[1]]), T = P.map(p => [p[0], hi(p), p[1]]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(g, B[i], B[j], T[j], o); tri(g, B[i], T[j], T[i], o); }
    for (const t of ShapeUtils.triangulateShape(P.map(p => new Vector2(...p)), [])) {
      let [a, b, c] = t; const s = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[c][0] - P[a][0]) * (P[b][1] - P[a][1]);
      if (s > 0) [b, c] = [c, b];
      tri(g, T[a], T[b], T[c], o); tri(g, B[a], B[c], B[b], o);
    }
    if (o.line) for (let i = 0; i < n; i++) {
      const p = P[(i + n - 1) % n], q = P[i], r = P[(i + 1) % n], a1 = Math.atan2(q[1] - p[1], q[0] - p[0]), a2 = Math.atan2(r[1] - q[1], r[0] - q[0]);
      line(g, T[i], T[(i + 1) % n], o.cls ?? 1, o.lw); if (!o.noBase) line(g, B[i], B[(i + 1) % n], o.cls ?? 1, o.lw);
      if (Math.abs(Math.sin(a2 - a1)) > 0.5) line(g, B[i], T[i], o.cls ?? 1, o.lw);
    }
  };
  const box = (g, x0, x1, y0, y1, z0, z1, o) => prism(g, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1, o);
  const round = (x0, x1, z0, z1, r, n = 4) => {
    const P = []; [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]].forEach(([cx, cz, q]) => { for (let i = 0; i <= n; i++) { const t = (q + i / n) * Math.PI / 2; P.push([cx + r * Math.cos(t), cz + r * Math.sin(t)]); } }); return P;
  };
  const disc = (cx, cz, rx, rz = rx, n = 24) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(i / n * 2 * Math.PI), cz + rz * Math.sin(i / n * 2 * Math.PI)]);
  const F = { line: 1, tint: TINT.soft };

  const high = v => typeof v === 'function' ? x => Y(v(23 - x / FT)) : Y(v), pt = (x, y, z) => [X(z), Y(y), Z(x)], at = g => g === G.UPPER ? L2 : 0;
  const fbox = (g, x0, x1, y0, y1, z0, z1, o) => box(g, X(z1), X(z0), high(y0), high(y1), Z(x0), Z(x1), o);
  const fline = (g, a, b, cls, w) => line(g, pt(...a), pt(...b), cls, w), fpath = (g, P, cls, w, close) => path(g, P.map(p => pt(...p)), cls, w, close);
  const frect = (g, x0, x1, z0, z1, y, cls = 1, w = 0.8) => fpath(g, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], cls, w, 1);
  const ring = r => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]]);

  const mass = (g, set, y0, y1, face, lines = true) => {
    const top = p => typeof y1 === 'function' ? y1(p[1]) : y1, base = { real: REAL.inside, tint: TINT.white, kind: K.WALL, base: g === G.UPPER ? F1 : F0 };
    for (const loops of set) {
      const rings = loops.map((r, i) => { let P = ring(r), a = 0; P.forEach((p, j) => { const q = P[(j + 1) % P.length]; a += X(p[1]) * Z(q[0]) - X(q[1]) * Z(p[0]); }); return (a > 0) === !i ? P.reverse() : P; });
      for (const P of rings) P.forEach((p, i) => {
        const q = P[(i + 1) % P.length], o = { ...base, ...face?.(p, q) }, A = pt(p[0], y0, p[1]), B = pt(q[0], y0, q[1]), C = pt(q[0], top(q), q[1]), D = pt(p[0], top(p), p[1]);
        tri(g, A, B, C, o); tri(g, A, C, D, o);
        if (lines) { line(g, A, B, 1, 0.9); line(g, D, C, 1, 0.9); const n = P[(i + P.length - 1) % P.length]; if (Math.abs((p[0] - n[0]) * (q[1] - p[1]) - (p[1] - n[1]) * (q[0] - p[0])) > 1e-3) line(g, A, D, 1, 0.9); }
      });
      const all = rings.flat(), v = rings.map(r => r.map(p => new Vector2(X(p[1]), Z(p[0]))));
      for (let [a, b, c] of ShapeUtils.triangulateShape(v[0], v.slice(1))) {
        const P = [a, b, c].map(i => all[i]), s = (X(P[1][1]) - X(P[0][1])) * (Z(P[2][0]) - Z(P[0][0])) - (X(P[2][1]) - X(P[0][1])) * (Z(P[1][0]) - Z(P[0][0])); if (s > 0) [P[1], P[2]] = [P[2], P[1]];
        tri(g, ...P.map(p => pt(p[0], top(p), p[1])), base); tri(g, ...[P[0], P[2], P[1]].map(p => pt(p[0], y0, p[1])), base);
      }
    }
  };

  const sliced = (g, set, y1, c = at(g) + CF) => { const top = z => Y(typeof y1 === 'function' ? y1(z) : y1); for (const loops of set) for (const r of loops) { const P = ring(r); P.forEach((p, i) => { const q = P[(i + 1) % P.length]; line(g, pt(p[0], c, p[1]), pt(q[0], c, q[1]), 6, Math.min(top(p[1]), top(q[1]))); }); } };

  const win = (g, x0, x1, z0, z1, sill, head, base, top, o = {}, posts = []) => {
    const deep = z1 - z0 > x1 - x0, q = { real: REAL.inside, tint: TINT.white, kind: K.WALL, base: g === G.UPPER ? F1 : F0, ...o }, c = at(g) + CF, t = 0.07, cls = o.cls ?? 1, h = head === 'roof' ? under : head, hz = z => typeof h === 'function' ? h(z) : h;
    if (sill > base) { if (sill > c && base < c) { fbox(g, x0, x1, base, c - 0.04, z0, z1, q); fbox(g, x0, x1, c - 0.04, sill, z0, z1, q); frect(g, x0, x1, z0, z1, c - 0.03, 1, 0.9); const m = deep ? (x0 + x1) / 2 : (z0 + z1) / 2; deep ? fline(g, [m, c - 0.03, z0], [m, c - 0.03, z1], 1) : fline(g, [x0, c - 0.03, m], [x1, c - 0.03, m], 1); } else fbox(g, x0, x1, base, sill, z0, z1, q); }
    if (head !== 'roof' && (typeof top === 'function' || top > head)) fbox(g, x0, x1, head, top, z0, z1, q);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, glass = { real: REAL.glass, tint: TINT.glass, kind: K.GLASS };
    deep ? fbox(g, mx - t, mx + t, sill, h, z0, z1, glass) : fbox(g, x0, x1, sill, h, mz - t, mz + t, glass);
    for (const f of [0, 1]) { const P = deep ? [[f ? x1 : x0, z0], [f ? x1 : x0, z1]] : [[x0, f ? z1 : z0], [x1, f ? z1 : z0]], [a, b] = P; fpath(g, [[a[0], sill, a[1]], [b[0], sill, b[1]], [b[0], hz(b[1]), b[1]], [a[0], hz(a[1]), a[1]]], cls, 1, 1); }
    for (const m of posts) deep ? fbox(g, mx - 0.16, mx + 0.16, sill, h, m - 0.09, m + 0.09, { real: REAL.dark, line: 1 }) : fbox(g, m - 0.09, m + 0.09, sill, h, mz - 0.16, mz + 0.16, { real: REAL.dark, line: 1 });
  };

  const swing = (g, hx, hz, ox, oz, cx, cz) => {
    const y = at(g), a0 = Math.atan2(cz - hz, cx - hx); let a1 = Math.atan2(oz - hz, ox - hx); while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI;
    const r = Math.hypot(ox - hx, oz - hz), P = t => [hx + Math.cos(a0 + (a1 - a0) * t) * r, y + 0.1, hz + Math.sin(a0 + (a1 - a0) * t) * r]; for (let i = 0; i < 14; i++) fline(g, P(i / 14), P((i + 1) / 14), 2, 0.8);
    const along = Math.abs(ox - hx) > Math.abs(oz - hz), t = 0.07; along ? fbox(g, Math.min(hx, ox), Math.max(hx, ox), y, y + 3.3, hz - t, hz + t, { line: 1 }) : fbox(g, hx - t, hx + t, y, y + 3.3, Math.min(hz, oz), Math.max(hz, oz), { line: 1 });
  };

  const half = (P, k) => { const R = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = a[1] * k >= 0, v = b[1] * k >= 0; if (u) R.push(a); if (u !== v) R.push([a[0] + (b[0] - a[0]) * a[1] / (a[1] - b[1]), 0]); }); return R; };
  const site = (P, o) => {
    const up = typeof o.y === 'function' ? o.y : () => o.y ?? 0.012, both = P.some(p => p[1] > 0) && P.some(p => p[1] < 0);
    for (const Q of both ? [half(P, 1), half(P, -1)] : [P]) prism(G.SITE, Q, (x, z) => grade(z) - 0.05, (x, z) => grade(z) + up(x), { ...o, line: 0 });
    if (o.line) P.forEach((a, i) => { const b = P[(i + 1) % P.length], q = (x, z) => [x, grade(z) + up(x), z], m = a[1] * b[1] < 0 && [a[0] + (b[0] - a[0]) * a[1] / (a[1] - b[1]), 0]; if (m) { line(G.SITE, q(...a), q(...m), o.cls ?? 1); line(G.SITE, q(...m), q(...b), o.cls ?? 1); } else line(G.SITE, q(...a), q(...b), o.cls ?? 1); });
  };
  for (let i = 1; i < FALL.length; i++) {
    const [a, b] = [FALL[i - 1][0], FALL[i][0]], o = opt({ kind: K.EARTH, real: REAL.earth }), q = [[-90, a], [-90, b], [90, b], [90, a]].map(p => [p[0], grade(p[1]), p[1]]);
    tri(G.SITE, q[0], q[1], q[2], o); tri(G.SITE, q[0], q[2], q[3], o);
  }

  const conc = { kind: K.SLAB, tint: TINT.white, real: REAL.concrete, line: 1, cls: 0 }, rise = (y = 0) => x => y + 0.0108 * Math.max(0, -1.6 - x);
  site([[-0.82, -7.9], [-1.38, 9.44], [-0.09, 9.55], [0.48, -7.9]], conc);
  site([[-3.86, -5.43], [-4.22, 9.22], [-2.11, 9.39], [-1.72, -5.14]], conc);
  site([[-1.55, -7.9], [-2.11, 9.39], [-1.38, 9.44], [-0.82, -7.9]], { kind: K.GRAVEL, tint: TINT.gravel, y: 0.006 });
  site([[-10.2, -6.45], [-10.25, -0.5], [-4.05, -0.6], [-3.86, -6.45]], { kind: K.GRAVEL, tint: TINT.gravel, y: rise(0.006) });
  line(G.SITE, [-10.25, 0.1, -0.5], [-4.05, 0.03, -0.6], 1);
  site([[-10.85, -7.1], [-10.85, -6.45], [-1.62, -6.45], [-1.62, -7.1]], { ...conc, y: rise(0.016) });
  site([[-8.05, -5.25], [-8.05, -4.6], [-3.88, -4.7], [-3.86, -5.35]], { ...conc, y: rise(0.016) });
  site([[-11.3, -7.1], [-11.35, 0.05], [-10.25, -0.5], [-10.2, -7.1]], { ...conc, y: rise(0.014) });
  const walk = x => 9.56 + x * 0.0792, wide = [-60, 60];
  site([[wide[0], walk(wide[0])], [wide[0], walk(wide[0]) + 1.27], [wide[1], walk(wide[1]) + 1.27], [wide[1], walk(wide[1])]], { ...conc, cls: 1 });
  for (let x = -59; x < 60; x += 1.62) line(G.SITE, [x, grade(walk(x)) + 0.02, walk(x)], [x - 0.1, grade(walk(x) + 1.27) + 0.02, walk(x) + 1.27], 1, 0.6);
  site(disc(LAWN[0], LAWN[1], LAWN[2], LAWN[2], 64), { kind: K.LAWN, tint: TINT.lawn, real: rgb(0x9c8a66), line: 1, cls: 0, y: 0.03 });
  fbox(G.SITE, 79.85, 80.1, GRADE, 5.5, -6.3, -0.1, { real: REAL.fence, line: 1 });
  fbox(G.SITE, 49.9, 50.1, GRADE - 0.6, 5.9, 52.4, 69.5, { real: REAL.fence, line: 1 });
  const lot = x => 56 + (x + 6) * 0.108;
  fline(G.SITE, [50, -0.4, lot(50)], [-7, -0.4, lot(-7)], 2, 1.4);

  const deck = { kind: K.DECK, tint: TINT.deck, real: REAL.fence, line: 1 };
  const plank = (P, y0, y1, o) => prism(G.SITE, P.map(([x, z]) => [X(z), Z(x)]), Y(y0), Y(y1), o);
  fbox(G.SITE, -3.55, 10.5, -4.95, -4.5, 19.8, 45.4, deck);
  plank([[6.9, 49.3], [10.6, 49.3], [10.6, 42.04], [15.6, 42.04], [15.6, 52.3], [6.9, 52.3]], -0.7, -0.04, deck);
  for (let i = 0; i < 8; i++) fbox(G.SITE, 6.9, 10.4, -4.5, -4.5 + (i + 1) * 0.5, 42 + i * 0.91, 42 + (i + 1) * 0.91, { line: 1, noBase: 1 });
  plank([[18.7, 52.36], [30.7, 52.36], [30.7, lot(30.7)], [18.7, lot(18.7)]], -0.6, -0.04, deck);
  plank([[30.8, 52.36], [49.9, 52.36], [49.9, lot(49.9)], [30.8, lot(30.8)]], -6, -0.5, { kind: K.LAWN, tint: TINT.lawn, line: 1 });
  frect(G.SITE, -3.1, 0.9, 37.2, 41.2, -4.48, 1, 0.8);
  for (const [x, z, y] of [[-3.3, 20.1, -4.9], [-3.3, 32, -4.9], [-3.3, 45.1, -4.9], [7.1, 52, -0.7], [18.9, 58, -0.6], [30.4, 59, -0.6]]) fbox(G.SITE, x - 0.2, x + 0.2, -13, y, z - 0.2, z + 0.2, { real: REAL.metal, line: 1, noBase: 1 });
  const rail = (P, y) => { for (const h of [1, 2, 3]) fpath(G.SITE, P.map(([x, z]) => [x, y + h, z]), 1, h === 3 ? 1.2 : 0.5); P.forEach((p, i) => { const q = P[i + 1]; if (!q) { fline(G.SITE, [p[0], y, p[1]], [p[0], y + 3, p[1]], 1, 0.9); return; } const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5)); for (let j = 0; j < n; j++) { const x = p[0] + (q[0] - p[0]) * j / n, z = p[1] + (q[1] - p[1]) * j / n; fline(G.SITE, [x, y, z], [x, y + 3, z], 1, 0.9); } }); };
  rail([[0, 19.95], [-3.4, 19.95], [-3.4, 45.25], [6.8, 45.25]], -4.5); rail([[7.05, 49.4], [7.05, 52.15], [15.5, 52.15]], 0); rail([[10.75, 42], [10.75, 49.3]], 0); rail([[18.85, 52.4], [18.85, lot(18.85) - 0.15], [30.55, lot(30.55) - 0.15]], 0);

  for (const x of [42.8, 52.8]) { fbox(G.SITE, x - 1.5, x + 1.5, -3, 2, -4.7, -1.7, F); path(G.SITE, disc(X(-3.2), Z(x), 0.38, 0.38, 24).map(q => [q[0], Y(2.02), q[1]]), 1, 0.8, 1); }
  fbox(G.SITE, 64.5, 69.3, -3, 2.5, -3.6, -1, F); for (const z of [52.8, 55]) fbox(G.SITE, 46.8, 49.2, -0.5, 3, z, z + 1.9, F);

  const near = (a, b) => Math.abs(a - b) < 0.03, brick = { real: REAL.brick, kind: K.BRICK }, sid = { real: REAL.siding, kind: K.SIDING }, g0 = G.GROUND;
  const base = { real: REAL.concrete, kind: K.SLAB };
  fbox(g0, 57.33, 76.33, -3, -0.06, 0.02, 22.25, base); fbox(g0, 76.33, 79.98, -3, -0.03, 0.02, 22.98, base); fbox(g0, 47.6, 57.33, -3, -0.03, 0.02, 22.98, base);
  fbox(g0, 0, 47.6, -1.5, -0.05, 0.54, 23, { real: REAL.metal }); for (const y of [-1.5, -0.05]) fpath(g0, [[34.8, y, 0.54], [0, y, 0.54], [0, y, 23], [24.3, y, 23]], 1); fbox(g0, 6.47, 47.6, -14, -1.5, 0.6, 20.5, { ...base, line: 1 });
  fbox(g0, 24.3, 47.99, -14, -0.05, 23, 52.31, base); fbox(g0, 15.7, 24.3, -14, -0.05, 42.06, 52.31, base); fbox(g0, 47.99, 53.98, -14, -0.05, 30.02, 52.31, base);
  fbox(g0, 47.99, 54, -3, -0.35, 23, 30, { ...base, line: 1 });
  mass(g0, GROUND_WALLS, -0.02, CEIL, ([x, z], [u, v]) => near(x, 54) && near(u, 54) || near(z, 52.33) && near(v, 52.33) || near(z, 30) && near(v, 30) || near(x, 15.67) && near(u, 15.67) ? brick : near(x, 0) && near(u, 0) || near(z, 0.54) && near(v, 0.54) ? sid : null);
  sliced(g0, GROUND_WALLS, CEIL);
  mass(g0, GARAGE_BRICK, -0.02, SOFFIT, () => brick, false); sliced(g0, GARAGE_BRICK, SOFFIT);
  const rim = [[[48, 30, 54, 30, 54, 52.33, 15.66, 52.33, 15.66, 43.21, 16.66, 43.21, 16.66, 51.33, 53, 51.33, 53, 31, 48, 31]]];
  mass(g0, rim, CEIL + 0.02, PARAPET, () => brick, false); sliced(g0, rim, PARAPET, CEIL + 0.1);
  fpath(g0, [[48, PARAPET, 31], [53, PARAPET, 31], [53, PARAPET, 51.33], [16.66, PARAPET, 51.33], [16.66, PARAPET, 43.21]], 1, 1);
  const wing = { ...brick, cls: 0 };
  win(g0, 53, 54, 45.28, 49.35, 3.055, 7, -0.02, CEIL, wing); win(g0, 39.33, 42.37, 51.33, 52.33, 0.3, 7, -0.02, CEIL, brick); win(g0, 20.7, 27.71, 51.33, 52.33, 0, 7, -0.02, CEIL, brick, [24.2]); win(g0, 15.67, 16.66, 43.6, 51.33, 3.1, 7, -0.02, CEIL, brick, [46]);
  win(g0, 0, 0.46, 4.17, 16.2, 0, CEIL, -0.02, CEIL, {}, [10.2]); win(g0, 0, 0.46, 16.5, 22.54, 0, CEIL, -0.02, CEIL); win(g0, 0.46, 10.57, 22.54, 23, 0, CEIL, -0.02, CEIL, {}, [6.47]); win(g0, 11.16, 21.21, 22.54, 23, 0, CEIL, -0.02, CEIL, {}, [16.2]); win(g0, 24.25, 24.71, 23, 38.04, 0, CEIL, -0.02, CEIL, {}, [28, 33]);
  win(g0, 19.4, 29.46, 0.54, 1, 7, CEIL, -0.02, CEIL, sid, [24.4]); win(g0, 30.84, 34.8, 0.54, 1, 5.5, CEIL, -0.02, CEIL, sid); win(g0, 44.58, 47.65, 0.02, 1, 3, SOFFIT, -0.02, SOFFIT, brick);
  fbox(g0, 38.72, 39, -0.02, 7, 22.62, 30.52, { kind: K.WALL, base: F0, line: 1 });
  { const c = CF, P = [[38.72, 22.62], [39, 22.62], [39, 30.52], [38.72, 30.52]]; P.forEach((p, i) => { const q = P[(i + 1) % 4]; line(g0, pt(p[0], c, p[1]), pt(q[0], c, q[1]), 6, Y(7)); }); }

  fbox(g0, 57.9, 76.33, GRADE + 0.1, SOFFIT, 22.3, 22.42, { real: REAL.garage, tint: TINT.metal }); fbox(g0, 57.33, 57.9, GRADE, SOFFIT, 22.3, 23, { real: REAL.cedar }); fbox(g0, 57.33, 76.33, SOFFIT, CEIL, 22, 22.46, { kind: K.WALL, base: F0 }); fbox(g0, 55.62, 58.66, 7, CEIL, 0.54, 1, { kind: K.WALL, base: F0 });

  for (const [x, z] of [[80, 23], [80, 0], [76.33, 23]]) fline(g0, [x, GRADE, z], [x, SOFFIT, z], 0, 1.4);
  fpath(g0, [[76.33, GRADE, 23], [80, GRADE, 23], [80, GRADE, 0], [30, GRADE, 0]], 0, 1.4); fline(g0, [57.6, GRADE, 23], [57.6, SOFFIT, 23], 0); fline(g0, [57.6, GRADE, 22.4], [76.33, GRADE, 22.4], 0); fline(g0, [48, -0.35, 23], [57.4, GRADE, 23], 0);
  for (const y of [GRADE, PARAPET]) fpath(g0, [[48, y, 30], [54, y, 30], [54, y, 52.33], [15.67, y, 52.33], ...(y > 0 ? [[15.67, y, 43.21]] : [])], 0, 1.4);
  for (const [x, z] of [[54, 30], [54, 52.33], [15.67, 52.33]]) fline(g0, [x, GRADE, z], [x, PARAPET, z], 0, 1.4);

  const dk = { real: REAL.dark, cls: 0 };
  fbox(g0, 47.6, 47.95, 0, CEIL, 23.01, 23.3, dk); fbox(g0, 47.6, 47.95, 7.02, 7.2, 23.3, 30, dk); fbox(g0, 47.6, 47.95, 0, CEIL, 27.2, 27.34, dk);
  fbox(g0, 47.66, 47.88, 0.02, 7.02, 23.3, 27.2, { real: REAL.door, tint: TINT.door, kind: K.DOOR });
  win(g0, 47.6, 47.95, 27.34, 30, 0, 7.02, 0, 7.02, dk); win(g0, 47.6, 47.95, 23.3, 30, 7.2, 8.9, 7.2, 8.9, dk);
  fpath(g0, [[47.95, 0.02, 23.3], [47.95, 7.02, 23.3], [47.95, 7.02, 27.2], [47.95, 0.02, 27.2]], 0, 1, 1);
  { const c = [47.78, 24.02], r = 3.18, P = t => [c[0] - Math.sin(t) * r, 0.1, c[1] + Math.cos(t) * r]; for (let i = 0; i < 18; i++) fline(g0, P(i / 18 * Math.PI / 2), P((i + 1) / 18 * Math.PI / 2), 4, 1.6); fline(g0, [48.5, 0.1, 24.02], P(Math.PI / 2), 4, 3); }

  fbox(G.LOW, 6.2, 53.05, 8.897, 11.278, 23.05, 29.98, { real: REAL.metal, line: 1, cls: 0 });
  fbox(G.LOW, 16.7, 52.96, 9.05, 11, 30, 51.29, { real: rgb(0x8d8c89), line: 1 }); fbox(G.LOW, 6.2, 16.6, 8.95, 11.2, 30, 43.18, { real: REAL.metal, line: 1 });
  for (const [x, z, s] of [[51, 34.6, 1.5], [30, 48.2, 1.15]]) fbox(G.LOW, x - s, x + s, 11, 11.6, z - s, z + s, { line: 1, tint: TINT.glass, real: REAL.metal });

  const lay = (g, x0, x1, z0, z1, kind, open = '') => {
    const y = Y(at(g) - 0.024), c = [X(z1), X(z0), Z(x0), Z(x1)], w = c[1] - c[0], d = c[3] - c[2], far = 40, l = open.includes('s') ? far : 0, r = open.includes('n') ? far : 0, b = open.includes('w') ? far : 0, f = open.includes('e') ? far : 0;
    const o = opt({ kind, tint: TINT.white }), P = [[c[0], y, c[2]], [c[0], y, c[3]], [c[1], y, c[3]], [c[1], y, c[2]]], q = [[l, b], [l, b + d], [l + w, b + d], [l + w, b]].map(v => [...v, l + w + r, b + d + f]);
    tri(g, P[0], P[1], P[2], o, [q[0], q[1], q[2]]); tri(g, P[0], P[2], P[3], o, [q[0], q[2], q[3]]);
  };
  const u = G.UPPER;
  for (const r of [
    [g0, 0.46, 24.71, 1, 22.54, K.STONE, 'e'], [g0, 24.71, 30.37, 1, 15.87, K.STONE, 'ws'], [g0, 24.71, 43.89, 15.87, 22.54, K.STONE, 'nswe'], [g0, 43.89, 55, 15.87, 22, K.STONE, 'w'], [g0, 24.71, 38.72, 22.54, 45.2, K.STONE, 'ns'], [g0, 39, 47.6, 22.54, 30.54, K.STONE, 'n'],
    [g0, 16.66, 24.25, 42.5, 51.33, K.STONE, 'e'], [g0, 24.25, 27.71, 45.2, 51.33, K.STONE, 'wn'], [g0, 44.37, 47.87, 10.58, 15.87, K.STONE, 'ns'], [g0, 38.91, 49.46, 1, 10.13, K.TILE], [g0, 49.77, 55.6, 1, 7.17, K.SLAB], [g0, 50.76, 55, 7.45, 10.13, K.SLAB], [g0, 48.17, 55, 10.58, 15.58, K.TILE], [g0, 38.91, 43.92, 10.58, 15.58, K.SLAB], [g0, 30.84, 38.46, 1, 15.6, K.SLAB],
    [g0, 55.29, 79, 1, 22.3, K.SLAB], [g0, 39, 53, 31, 39.18, K.TILE], [g0, 39, 53, 39.62, 51.33, K.PLAIN], [g0, 28.01, 38.61, 45.25, 51.33, K.PLAIN], [g0, 11.05, 24.25, 23, 42.04, K.DECK],
    [u, -0.54, 11.21, 0.46, 9.62, K.TILE], [u, 11.5, 18.04, 0.46, 9.94, K.WOOD], [u, -0.54, 17.6, 10.37, 22.54, K.WOOD, 'e'], [u, 17.6, 63.04, 18.46, 22.54, K.WOOD, 'we'], [u, 30.84, 43.91, 15.86, 18.46, K.WOOD, 's'], [u, 18.5, 30.37, 0.46, 18, K.WOOD], [u, 38.9, 43.91, 10.59, 15.57, K.SLAB],
    [u, 38.77, 50.29, 0.46, 10.3, K.TILE], [u, 44.37, 50.29, 8.72, 18, K.TILE], [u, 50.58, 62.58, 0.46, 18, K.WOOD], [u, 63.04, 68.04, 0.46, 7.46, K.SLAB], [u, 68.33, 80.54, 0.46, 7.46, K.TILE], [u, 63.04, 80.54, 7.94, 22.54, K.WOOD, 'w']]) lay(...r);

  const up = L2 / 20, st = { line: 1, noBase: 1, tint: TINT.wood };
  for (let i = 0; i < 9; i++) { fbox(G.SITE, 30.9, 34.45, -0.03, up * (i + 1), 13.7 - i, 14.7 - i, st); fbox(G.SITE, 34.85, 38.4, up * (9 + i), up * (11 + i), 4.75 + i, 5.75 + i, st); }
  fbox(G.SITE, 30.9, 38.4, up * 9, up * 10, 1.02, 5.7, st);
  const arrow = (g, x, y, a, b) => { const s = Math.sign(b - a); fline(g, [x, y, a], [x, y, b], 2, 0.8); for (const d of [-0.45, 0.45]) fline(g, [x, y, b], [x + d, y, b - s], 2, 0.8); };
  arrow(G.SITE, 32.65, L2, 14.3, 7);

  const bed = (g, x0, x1, z0, z1, head, y) => {
    prism(g, round(x0, x1, z0, z1, 0.08), y, y + 0.5, { ...F, tint: TINT.linen });
    const w = x1 - x0, d = z1 - z0, t = y + 0.51;
    const pil = (a, b, c, e) => prism(g, round(a, b, c, e, 0.09), y + 0.5, y + 0.62, { ...F, noBase: 1, tint: TINT.linen });
    if (head[0] === 'z') { const s = head[1] === '+', a = s ? z1 - 0.5 : z0 + 0.1; pil(x0 + 0.1, x0 + w / 2 - 0.06, a, a + 0.4); pil(x0 + w / 2 + 0.06, x1 - 0.1, a, a + 0.4); const f = s ? z1 - 0.75 : z0 + 0.75; line(g, [x0, t, f], [x1, t, f], 1, 0.8); }
    else { const s = head[1] === '+', a = s ? x1 - 0.5 : x0 + 0.1; pil(a, a + 0.4, z0 + 0.1, z0 + d / 2 - 0.06); pil(a, a + 0.4, z0 + d / 2 + 0.06, z1 - 0.1); const f = s ? x1 - 0.75 : x0 + 0.75; line(g, [f, t, z0], [f, t, z1], 1, 0.8); }
  };
  const chair = (g, x, z, y, r = 0) => { const s = 0.23; prism(g, round(x - s, x + s, z - s, z + s, 0.07), y, y + 0.45, F); const b = [[x - s, x + s, z + s - 0.06, z + s], [x - s, x + s, z - s, z - s + 0.06], [x - s, x - s + 0.06, z - s, z + s], [x + s - 0.06, x + s, z - s, z + s]][r]; box(g, b[0], b[1], y + 0.45, y + 0.82, b[2], b[3], F); };
  const wc = (g, x, z, y, r = 0) => {
    const d = [[0, 1], [0, -1], [1, 0], [-1, 0]][r], q = (a, b) => d[0] ? [x + d[0] * a, z + b] : [x + b, z + d[1] * a];
    const P = [q(0, -0.2), q(0, 0.2), q(0.18, 0.2), q(0.18, -0.2)]; prism(g, P, y, y + 0.75, F); const c = q(0.44, 0); prism(g, disc(c[0], c[1], d[0] ? 0.27 : 0.18, d[0] ? 0.18 : 0.27), y, y + 0.42, F);
  };

  const put = (g, x0, z0, x1, z1, a, b, r = 0, o = F) => { const y = at(g); r ? prism(g, round(X(z1), X(z0), Z(x0), Z(x1), r), Y(y + a), Y(y + b), o) : fbox(g, x0, x1, y + a, y + b, z0, z1, o); };
  const sink = (g, x0, z0, x1, z1, y) => path(g, round(X(z1), X(z0), Z(x0), Z(x1), 0.07).map(q => [q[0], Y(at(g) + y + 0.03), q[1]]), 1, 0.8, 1);
  const turn = (g, x, z, deg, s = 1.18, h = 1.4) => { const a = deg * Math.PI / 180, m = P => P.map(([p, q]) => [X(z + p * Math.sin(a) + q * Math.cos(a)), Z(x + p * Math.cos(a) - q * Math.sin(a))]), y = at(g); prism(g, m(round(-s, s, -s, s, 0.3)), Y(y), Y(y + h), F); prism(g, m(round(s - 0.55, s + 0.1, -s, s, 0.2)), Y(y + h - 0.05), Y(y + h + 1.1), F); };
  const mat = (g, x0, z0, x1, z1) => { const y = at(g); fbox(g, x0, x1, y, y + 0.06, z0, z1, { line: 1, noBase: 1, lw: 0.8, tint: TINT.rug }); frect(g, x0 + 0.4, x1 - 0.4, z0 + 0.4, z1 - 0.4, y + 0.08, 1, 0.5); };
  const rods = (g, x0, z0, x1, z1) => { const y = at(g) + 3.63, deep = z1 - z0 > x1 - x0, n = Math.round((deep ? z1 - z0 : x1 - x0) / 0.8); for (let i = 1; i < n; i++) deep ? fline(g, [x0 + 0.25, y, z0 + (z1 - z0) * i / n], [x1 - 0.25, y, z0 + (z1 - z0) * i / n + 0.12], 1, 0.6) : fline(g, [x0 + (x1 - x0) * i / n, y, z0 + 0.25], [x0 + (x1 - x0) * i / n + 0.12, y, z1 - 0.25], 1, 0.6); };
  const cross = (g, x0, z0, x1, z1, y) => { fline(g, [x0, y, z0], [x1, y, z1], 1, 0.6); fline(g, [x0, y, z1], [x1, y, z0], 1, 0.6); };
  const seat = { 0: 3, 180: 2, '-90': 1, 90: 0 }, tank = { 0: 3, 180: 2, 90: 1, '-90': 0 };

  mat(g0, 1.75, 5.07, 15.02, 19.57); put(g0, 0.5, 1.02, 19.4, 2.1, 0, 3.6); put(g0, 2.01, 6.66, 5.56, 19.32, 0.06, 1.35, 0.1); put(g0, 5.56, 16.13, 9.31, 19.32, 0.06, 1.35, 0.1); put(g0, 2.01, 6.66, 2.83, 19.32, 1.3, 2.5, 0.08); put(g0, 2.83, 18.49, 9.31, 19.32, 1.3, 2.5, 0.08); fline(g0, [2.83, 1.38, 12.6], [5.5, 1.38, 12.6], 1, 0.8); put(g0, 7.46, 6.97, 9.52, 14.43, 0.06, 1.3); turn(g0, 13, 7.95, 22); turn(g0, 13, 13.5, -22); prism(g0, disc(X(10.73), Z(13.5), 0.2), Y(0), Y(1.55), F);
  { const h = [[17.4, 5.5, 19.45, 5.5 + 0.55], [17.4, 5.5, 17.85, 7.5], [19, 5.5, 19.45, 7.5]], m = z => 23 - z; for (const f of [0, 1]) for (const [a, b, c, d] of h) fbox(g0, a, c, 0, CEIL, f ? m(d) : b, f ? m(b) : d, brick); }
  sliced(g0, [[[17.4, 5.5, 19.45, 5.5, 19.45, 7.5, 19, 7.5, 19, 6.05, 17.85, 6.05, 17.85, 7.5, 17.4, 7.5]], [[17.4, 17.5, 19.45, 17.5, 19.45, 15.5, 19, 15.5, 19, 16.95, 17.85, 16.95, 17.85, 15.5, 17.4, 15.5]]], CEIL);
  fbox(g0, 17.4, 19.45, 0, 1.2, 7.5, 15.5, { kind: K.GRAVEL, line: 1 }); fbox(g0, 17.4, 19.45, 4, CEIL, 7.5, 15.5, brick); for (const z of [7.6, 14.1]) put(g0, 17.9, z - (z > 9 ? 0 : 1.4), 18.95, z + (z > 9 ? 2.7 : 1.9), 1.2, 3.4);

  put(g0, 22.69, 6.3, 26.08, 15.41, 2.25, 2.5, 0.05); fbox(g0, 23.97, 24.79, 0, 2.25, 8.1, 13.61, {}); put(g0, 28.76, 1.16, 30.35, 15.66, 0.5, 2.4);
  for (const [x, z, a] of [[24.49, 6.15, 0], [24.49, 15.56, 180], [22.22, 8, -90], [22.22, 10.83, -90], [22.22, 13.66, -90], [26.54, 8, 90], [26.54, 10.83, 90], [26.54, 13.66, 90], [29.27, 34.34, -90], [29.27, 37.27, -90], [33.18, 34.34, 90], [33.18, 37.27, 90]]) chair(g0, X(z), Z(x), F0, seat[a]);

  put(g0, 29.78, 22.56, 32.72, 32.54, 0, 3); sink(g0, 31.17, 27.49, 32.61, 29.1, 3); put(g0, 29.78, 32.54, 32.72, 39.27, 2.3, 2.5); for (const z of [23.64, 25.33, 27.13, 28.99, 30.84]) prism(g0, disc(X(z), Z(29.1), 0.19, 0.19, 16), F0, Y(2.15), F);
  put(g0, 36.68, 25.49, 38.68, 36.29, 0, 3); for (const x of [37.1, 38.1]) for (const z of [31.3, 32.7]) path(g0, disc(X(z), Z(x), 0.11, 0.11, 16).map(q => [q[0], Y(3.03), q[1]]), 1, 0.8, 1); for (const [a, b] of [[22.56, 24.2], [24.2, 25.49], [36.29, 38.2], [38.2, 39.27]]) put(g0, 36.68, a, 38.68, b, 0, 3.6);
  put(g0, 28.03, 42.88, 32, 44.83, 0, 3.6); put(g0, 32, 42.88, 36.8, 44.83, 0, 3.6); put(g0, 36.8, 42.88, 38.6, 44.83, 0, 3.6); cross(g0, 28.03, 42.88, 32, 44.83, 3.63);

  put(g0, 44.6, 1.05, 47.63, 3.47, 0, 3); sink(g0, 45.16, 1.41, 47.22, 3.1, 3); for (const x of [38.95, 41.72]) { put(g0, x, 7.23, x + 2.7, 10.06, 0, 3.2); path(g0, disc(X(8.65), Z(x + 1.35), 0.27, 0.27, 24).map(q => [q[0], Y(3.23), q[1]]), 1, 0.8, 1); } put(g0, 47.99, 3.47, 49.45, 7.3, 0, 3.6); put(g0, 48.3, 7.59, 50.41, 10.06, 0, 3.6); frect(g0, 39, 41.87, 1.05, 3.47, 0.05, 5, 0.8);
  put(g0, 48.2, 13.5, 52.01, 15.51, 0.6, 2.8); path(g0, disc(X(14.48), Z(50.1), 0.19, 0.19, 20).map(q => [q[0], Y(2.83), q[1]]), 1, 0.8, 1); wc(g0, X(15.56), Z(53.45), F0, 2);
  put(g0, 43.92, 19.93, 48.35, 21.96, 0, 3.6); rods(g0, 43.92, 19.93, 48.35, 21.96); put(g0, 48.35, 19.93, 54.96, 21.96, 0, 3); for (const [g, y] of [[g0, 0.05], [u, L2 + 0.05]]) { frect(g, 39.7, 43.2, 11.2, 15, y); cross(g, 39.7, 11.2, 43.2, 15, y); }

  bed(g0, X(50.8), X(44.21), Z(42.75), Z(49.23), 'x-', F0); for (const x of [39.7, 50.2]) put(g0, x, 49.4, x + 2.1, 51.2, 0, 1.8); put(g0, 42.75, 39.69, 49.85, 40.61, 0.8, 1.8);
  prism(g0, disc(X(32.54), Z(49.9), 0.35, 0.79, 36), F0, Y(1.8), F); path(g0, disc(X(32.54), Z(49.9), 0.26, 0.7, 36).map(q => [q[0], Y(1.83), q[1]]), 1, 0.8, 1); wc(g0, X(31.02), Z(40.48), F0, 3); frect(g0, 42.32, 47, 31.02, 34.3, 0.06); cross(g0, 42.32, 31.02, 47, 34.3, 0.06); put(g0, 42.64, 37.27, 49.85, 39.16, 0.6, 2.8); sink(g0, 43, 37.58, 44.96, 38.76, 2.8);
  for (const [a, b] of [[45.29, 46.84], [49.72, 51.26]]) { put(g0, 28.05, a, 38.53, b, 0, 3.6); rods(g0, 28.05, a, 38.53, b); }

  put(g0, 16.7, 45.14, 18.57, 51.1, 2.3, 2.5); put(g0, 19.39, 42.98, 24.13, 44.32, 0, 2.6); turn(g0, 20.1, 47.1, 14, 0.85, 1.5);

  put(g0, 12.81, 25.85, 22.17, 29.19, 0.2, 1.35, 0.12); put(g0, 12.81, 25.85, 22.17, 26.77, 1.3, 2.5, 0.08); for (const x of [15.93, 19.05]) fline(g0, [x, 1.38, 26.8], [x, 1.38, 29.1], 1, 0.8); put(g0, 13.73, 30.53, 21.3, 32.54, 0.2, 1.25); turn(g0, 14.76, 36, 115); turn(g0, 20.1, 36, 65); prism(g0, disc(X(37), Z(17.4), 0.3, 0.3, 24), F0, Y(1.5), F); put(g0, 15.7, 39.45, 24.2, 42, 0, 2.9); put(g0, 16.3, 39.6, 19.7, 41.8, 2.9, 3.3);

  put(g0, 76.9, 1.1, 78.95, 5, 0, 3); for (const z of [5, 7.95, 10.9]) put(g0, 76.9, z, 78.95, z + 2.95, 0, 3.6);
  const car = (cx, cz, w, l) => {
    const z = Z(cx), x = X(cz) - l * FT / 2, n = l * FT / 4.7, h = w * FT / 2, y = F0, c = { line: 1, tint: TINT.metal, real: REAL.metal };
    for (const a of [0.75, 3.35]) for (const s of [-1, 1]) box(G.SITE, x + a * n, x + (a + 0.62) * n, y, y + 0.5, z + s * (h - 0.1) - 0.09, z + s * (h - 0.1) + 0.09, { tint: rgb(0x9a9a9a), real: REAL.dark });
    prism(G.SITE, round(x, x + 4.7 * n, z - h, z + h, 0.34, 6), y + 0.22, y + 0.82, c); prism(G.SITE, round(x + 0.75 * n, x + 3.35 * n, z - h + 0.16, z + h - 0.16, 0.25, 5), y + 0.8, y + 1.32, { ...c, tint: TINT.white });
    path(G.SITE, round(x + 1.15 * n, x + 2.65 * n, z - h + 0.28, z + h - 0.28, 0.12, 4).map(q => [q[0], y + 1.33, q[1]]), 1, 0.8, 1); for (const s of [-1, 1]) line(G.SITE, [x + 3.7 * n, y + 0.83, z + s * (h - 0.3)], [x + 4.5 * n, y + 0.83, z + s * (h - 0.4)], 1, 0.8);
  };
  car(62.19, 13.3, 6.2, 14.6); car(72.22, 13.3, 6.2, 15.4);
  for (const d of [[55.66, 0.95, 55.66, 3.88, 58.64, 0.95], [55.35, 7.54, 57.77, 7.54, 55.35, 10.01], [55.04, 16.08, 52.06, 16.08, 55.04, 19.06], [39.04, 39.89, 41.98, 39.89, 39.04, 42.82], [48.15, 13.35, 50.67, 13.35, 48.15, 10.83], [27.6, 45.4, 27.6, 48.3, 24.75, 45.4]]) swing(g0, ...d);

  const slat = { real: REAL.siding, kind: K.SLAT }, face = ([x, z], [a, b]) => near(x, 81) && near(a, 81) ? slat : near(z, 23) && near(b, 23) || near(z, 0) && near(b, 0) || Math.abs(x + 1) < 0.15 && Math.abs(a + 1) < 0.15 ? sid : null, floorT = L2 - 0.035;
  mass(u, [[[47.6, 0, 81, 0, 81, 23, 47.6, 23]]], SOFFIT, floorT, face, false); mass(u, [[[-1, 0, 47.6, 0, 47.6, 23, -1, 23], [30.84, 0.46, 38.46, 0.46, 38.46, 15.85, 30.84, 15.85]]], CEIL, floorT, face, false);
  mass(u, UPPER_SOLID, L2 - 0.02, under, face); sliced(u, UPPER_WALLS, under);
  const front = { ...slat, cls: 0 }, b2 = L2 - 0.02;
  win(u, 80.54, 81, 8.17, 16.21, SLATS[2] / FT - F0 / FT, 'roof', b2, under, front); win(u, 80.54, 81, 16.5, 22.54, SLATS[2] / FT - F0 / FT, 'roof', b2, under, front);
  win(u, -1, -0.54, 6.48, 9.54, 14, 19.08, b2, under, sid); win(u, -1, -0.54, 10.49, 16.21, 14, 19.08, b2, under, sid); win(u, -1, -0.54, 16.5, 22.54, 14, 19.08, b2, under, sid); win(u, -0.54, 9.54, 22.54, 23, 14, 19.08, b2, under, { ...sid, cls: 0 }, [6.47]);
  win(u, 25.15, 28.07, 0, 0.46, 14.9, 18.6, b2, under, sid); win(u, 30.83, 34.79, 0, 0.46, 11.3, 18.6, CEIL, under, sid); win(u, 39.21, 41.24, 0, 0.46, 17, 18.6, b2, under, sid); win(u, 50.93, 53.98, 0, 0.46, 14.9, 18.6, b2, under, sid);
  for (const [x, z] of [[81, 23], [81, 0], [-1, 23], [-1, 0]]) fline(u, [x, x > 0 ? SOFFIT : CEIL, z], [x, under(z), z], 0, 1.4);
  fpath(u, [[47.6, SOFFIT, 0], [81, SOFFIT, 0], [81, SOFFIT, 23], [47.6, SOFFIT, 23]], 0, 1.4); fpath(u, [[47.6, CEIL, 23], [-1, CEIL, 23], [-1, CEIL, 0], [47.6, CEIL, 0]], 0, 1.4);
  for (const z of [22.54, 8.17]) fline(u, [81, SOFFIT, z], [81, SLATS[2] / FT - F0 / FT, z], 0); fline(u, [81, 14.9, RZ], [81, under(RZ), RZ], 0, 1.6);

  { const [a, c, s, h] = [30.86, 43.45, 17.33, 19.11]; fbox(u, a, c, s, h, 22.9, 23.03, { real: REAL.glass, tint: TINT.glass, kind: K.GLASS }); fpath(u, [[a, s, 23.04], [c, s, 23.04], [c, h, 23.04], [a, h, 23.04]], 0, 1, 1); fline(u, [37.2, s, 23.04], [37.2, h, 23.04], 0); }

  fbox(u, 30.84, 38.46, L2 - 0.8, L2 - 0.6, 0.46, 15.85, { tint: TINT.wood }); for (let i = 0; i < 10; i++) { fline(u, [30.9, L2 - 0.55, 5.7 + i], [34.5, L2 - 0.55, 5.7 + i], 1, 0.8); fline(u, [34.8, L2 - 0.55, 4.75 + i], [38.4, L2 - 0.55, 4.75 + i], 1, 0.8); }
  fbox(u, 34.5, 34.8, L2 - 0.6, L2 + 3, 4.7, 14.9, { line: 1 }); fbox(u, 30.84, 34.5, L2 - 0.02, L2 + 3, 14.85, 14.95, { line: 1, tint: TINT.glass }); fpath(u, [[36.6, L2 - 0.5, 14.4], [36.6, L2 - 0.5, 3], [32.65, L2 - 0.5, 3]], 2, 0.8); arrow(u, 32.65, L2 - 0.5, 3, 14.2);

  put(u, 2.71, 10.4, 12.76, 10.55, 0, 3.4); bed(u, X(17.14), X(10.6), Z(4.45), Z(10.92), 'x+', F1); for (const x of [2.71, 11.07]) put(u, x, 10.6, x + 1.65, 12.11, 0, 1.8); put(u, 4.49, 17.46, 10.92, 18.92, 0, 1.5);
  put(u, 2.57, 7.65, 11.16, 9.6, 0.6, 2.8); for (const x of [3.41, 7.92]) sink(u, x, 7.93, x + 2, 9.15, 2.8); wc(u, X(1.92), Z(4.94), F1, 1); frect(u, 5.44, 11.2, 0.48, 3.44, L2 + 0.05); cross(u, 5.44, 0.48, 11.2, 3.44, L2 + 0.05);
  for (const [a, b] of [[11.54, 12.9], [16.6, 18]]) { put(u, a, 0.5, b, 9.9, 0, 3.6); rods(u, a, 0.5, b, 9.9); }
  put(u, 18.53, 0.5, 28.2, 2.11, 2.3, 2.5); turn(u, 26.1, 3.3, 76, 0.85, 1.5); for (const [a, b] of [[0.5, 9], [9, 14.6], [14.6, 17.97]]) put(u, 28.25, a, 30.34, b, 0, 3.6); rods(u, 28.25, 0.5, 30.34, 9); rods(u, 28.25, 14.6, 30.34, 17.97); frect(u, 22.85, 28.2, 9.3, 14.32, L2 + 0.06, 5, 0.9);
  put(u, 41.68, 0.5, 50.25, 2.44, 0, 2.8); put(u, 44.4, 6.34, 50.25, 8.24, 0, 2.8); sink(u, 46.18, 6.6, 48.25, 7.84, 2.8); wc(u, X(0.68), Z(40.13), F1, 3); frect(u, 38.95, 43.88, 6.3, 10.26, L2 + 0.05); cross(u, 38.95, 6.3, 43.88, 10.26, L2 + 0.05);
  put(u, 44.55, 8.8, 50.2, 11.5, 0, 1.8); sink(u, 44.85, 9.1, 49.9, 11.2, 1.8); wc(u, X(13.1), Z(44.56), F1, 0); put(u, 44.45, 14.93, 46.37, 17.95, 0, 2.8); sink(u, 44.8, 15.5, 46.1, 17.4, 2.8);
  put(u, 54.02, 0.61, 62.52, 2.35, 2.3, 2.5); turn(u, 56.65, 2.9, 80, 0.85, 1.5); bed(u, X(12.49), X(5.96), Z(55.71), Z(62.43), 'z+', F1); for (const z of [4.1, 12.7]) put(u, 60.69, z, 62.45, z + 1.6, 0, 1.8); put(u, 54.26, 15.95, 62.52, 17.95, 0, 2.4); fline(u, [54.26, L2 + 2.43, 17], [62.52, L2 + 2.43, 17], 1, 0.6);
  put(u, 68.38, 0.5, 80.45, 3.1, 0, 2.8); sink(u, 75.48, 0.95, 77.45, 2.3, 2.8); for (const x of [68.45, 71.2]) frect(u, x, x + 2.6, 0.6, 3, L2 + 2.84, 5, 0.8); put(u, 68.38, 6.5, 77.4, 7.44, 0, 3.6); put(u, 63.08, 7.98, 77.4, 9.44, 0, 3.6);
  for (const d of [[50.27, 2.75, 47.78, 2.75, 50.27, 5.21], [50.88, 17.98, 50.88, 15.02, 53.79, 17.98], [49.95, 17.98, 49.95, 15.02, 47.03, 17.98], [68.36, 6.24, 71.25, 6.24, 68.36, 3.29]]) swing(u, ...d);

  for (const [a, b] of [[RS, RZ], [RZ, RN]]) {
    const q = (z, x, d) => pt(x, roofTop(z) - d, z), o = opt({ real: REAL.dark, kind: K.SEAM }), s = opt({ real: REAL.soffit, kind: K.PLAIN }), quad = (m, n, c, d, k) => { tri(G.ROOF, m, n, c, k); tri(G.ROOF, m, c, d, k); };
    quad(q(a, RX1, 0), q(b, RX1, 0), q(b, RX0, 0), q(a, RX0, 0), o); quad(q(a, RX1, RT), q(a, RX0, RT), q(b, RX0, RT), q(b, RX1, RT), s);
    quad(q(a, RX1, RT), q(b, RX1, RT), q(b, RX1, 0), q(a, RX1, 0), o); quad(q(b, RX0, RT), q(a, RX0, RT), q(a, RX0, 0), q(b, RX0, 0), o);
    quad(q(a, RX0, RT), q(a, RX1, RT), q(a, RX1, 0), q(a, RX0, 0), o); quad(q(b, RX1, RT), q(b, RX0, RT), q(b, RX0, 0), q(b, RX1, 0), o);
    for (const d of [0, RT]) for (const x of [RX0, RX1]) line(G.ROOF, q(a, x, d), q(b, x, d), 0, 1.4);
    const e = a === RS ? a : b; for (const d of [0, RT]) line(G.ROOF, q(e, RX1, d), q(e, RX0, d), 0, 1.4); for (const x of [RX0, RX1]) line(G.ROOF, q(e, x, 0), q(e, x, RT), 0, 1.4);
  }
  fline(G.ROOF, [RX1, RY, RZ], [RX0, RY, RZ], 0, 1.4);

  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tree = (x, z, h, spread, depth, trunk = 0.28) => {
    const grow = (p, dir, len, d, w) => {
      const q = p.map((k, i) => k + dir[i] * len); line(G.SITE, p, q, 3, w); if (!d) return;
      const n = d > 2 ? 3 : 2 + (rnd() > 0.6);
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, t = spread * (0.55 + rnd() * 0.6); let e = [dir[0] + Math.cos(a) * t, dir[1] * 0.75 + 0.12, dir[2] + Math.sin(a) * t]; const l = Math.hypot(...e); e = e.map(k => k / l);
        const s = 0.45 + rnd() * 0.55; grow(p.map((k, j) => k + dir[j] * len * (d === depth ? 0.75 + s * 0.25 : s)), e, len * (0.62 + rnd() * 0.2), d - 1, Math.max(0.5, w * 0.72));
      }
    };
    const from = N.b.length; grow([x, grade(z), z], [0, 1, 0], h * trunk, depth, 1.8);
    let r = 0, m = [1e9, -1e9, 1e9, -1e9]; for (let i = from; i < N.b.length; i += 3) m = [Math.min(m[0], N.b[i]), Math.max(m[1], N.b[i]), Math.min(m[2], N.b[i + 2]), Math.max(m[3], N.b[i + 2])];
    const cx = (m[0] + m[1]) / 2, cz = (m[2] + m[3]) / 2; for (let i = from; i < N.b.length; i += 3) r = Math.max(r, Math.hypot(N.b[i] - cx, N.b[i + 2] - cz));
    path(G.SITE, disc(cx, cz, r, r, 56).map(q => [q[0], grade(q[1]) + 0.05, q[1]]), 2, 0.6, 1);
  };
  tree(-11.8, 5.6, 5.2, 0.75, 5); tree(-11.0, -0.4, 4.4, 0.75, 5); tree(-5.4, 5.65, 4.9, 0.7, 5); tree(1.8, 1.95, 2.7, 0.7, 4); tree(7.3, 7.2, 11.5, 0.95, 6, 0.24);
  const tuft = (x, z, r, n) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd() * 0.4, k = r * (0.7 + rnd() * 0.4); line(G.SITE, [x, grade(z) + 0.02, z], [x + Math.cos(a) * k, grade(z) + 0.3 + rnd() * 0.25, z + Math.sin(a) * k], 3, 0.8); } };
  for (const [x, z, r] of [[-9.72, 7.12, 0.7], [-7.87, 7.52, 0.7], [-7, 8.34, 0.4], [-4.81, 7.6, 0.4], [-5.69, 7.94, 0.4], [-4.91, 8.67, 0.4], [-10.79, 7.87, 0.4], [-6.11, 6.75, 0.32], [-8.3, -7.5, 0.24], [-7.3, -7.5, 0.24], [-6.3, -7.5, 0.24], [-5.3, -7.5, 0.24], [-4.35, -7.5, 0.24], [-3.4, -7.5, 0.24], [3.64, 1.07, 0.28], [5.32, 1.39, 0.28], [2.25, 5.98, 0.32], [3.75, 7.24, 0.32]]) tuft(x, z, r, 11);

  frect(u, -4, 84, -4, 27, L2 + 0.07, 5, 0.9); fline(u, [-4, L2 + 3.75, RZ], [84, L2 + 3.75, RZ], 5, 0.7);
  frect(G.SITE, 57.1, 76.4, 14.3, 22, 5.2, 5, 0.7); frect(G.SITE, 48.1, 53.05, 23.1, 30, 0, 5, 0.8);
  fpath(G.SITE, [[0, 5.2, -0.02], [-1, 5.2, -0.02], [-1, 5.2, 23], [0, 5.2, 23]], 5, 0.8); fpath(G.SITE, [[80, 5.2, -0.02], [81, 5.2, -0.02], [81, 5.2, 23], [80, 5.2, 23]], 5, 0.8);
  frect(G.SITE, 49.5, 52.5, 33.1, 36.1, 5.2, 5, 0.7); frect(G.SITE, 28.85, 31.15, 47.05, 49.35, 5.2, 5, 0.7);
  return { S, N };
}
