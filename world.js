// The neighbourhood. Everything is grown from one number (the seed): lots, yards, houses, rooms, furniture and hiding places.
// Every shape is both a mesh (what you see) and a distance function (what the fly walks on). 1 unit = 1 mm at fly scale.
//
// To add something new: write a prop in YARD or an item in ROOM_ITEMS using the kit (box, blocks, cyl, ball, tube, water, spot).
import * as THREE from 'three';
import { paint, ROOMS, HOUSES, TEX } from './materials.js';
export { paint };
const { hypot, abs, max, min, round, floor, sin, cos, PI, sqrt } = Math;

const sdBox = (x, y, z, a, b, c) => { const p = abs(x) - a, q = abs(y) - b, r = abs(z) - c, i = max(p, 0), j = max(q, 0), k = max(r, 0); return sqrt(i * i + j * j + k * k) + min(max(p, q, r), 0); };
const sdCyl = (x, y, z, r, h) => { const a = hypot(x, z) - r, b = abs(y) - h, i = max(a, 0), j = max(b, 0); return sqrt(i * i + j * j) + min(max(a, b), 0); };

// ---------- asking about distances ----------
export const shapes = [], movable = [];              // fixed things, and things that can be moved or eaten
export const opt = { glass: true };                  // set false to look straight through the window panes
export const clear = fn => { opt.glass = false; const r = fn(); opt.glass = true; return r; };
const CELL = 240, FAR = 170, cells = new Map(), NONE = [], key = (i, j) => i * 4096 + j, LAWN = { name: 'lawn', grip: 1.1 };
let near = null; // the shape closest to the last point asked about
function sortIntoCells() {
  cells.clear();
  for (const s of shapes) for (let i = floor((s.x - s.hx - FAR) / CELL); i <= floor((s.x + s.hx + FAR) / CELL); i++) for (let j = floor((s.z - s.hz - FAR) / CELL); j <= floor((s.z + s.hz + FAR) / CELL); j++) { const k = key(i, j); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(s); }
}
// k > 0 rounds inner corners by about k, which is what makes floor-to-wall crawling smooth. Never answers more than FAR.
export function dist(p, k = 0) {
  let d = p.y, best = p.y; near = LAWN;
  const list = cells.get(key(floor(p.x / CELL), floor(p.z / CELL))) ?? NONE;
  for (let pass = 0; pass < 2; pass++) for (const s of pass ? movable : list) {
    if (s.off || (s.glass && !opt.glass)) continue;
    let x = p.x - s.x, y = p.y - s.y, z = p.z - s.z;
    const u = max(abs(x) - s.hx, 0), v = max(abs(y) - s.hy, 0), w = max(abs(z) - s.hz, 0), lim = max(d + k, 0);
    if (u * u + v * v + w * w > lim * lim) continue;  // its bounding box is already too far away
    if (s.m) { const m = s.m, a = x, b = y, c = z; x = m[0] * a + m[1] * b + m[2] * c; y = m[3] * a + m[4] * b + m[5] * c; z = m[6] * a + m[7] * b + m[8] * c; }
    const e = s.f(x, y, z);
    if (e < best) { best = e; near = s; }
    if (k > 0 && abs(d - e) < k) { const h = (k - abs(d - e)) / k; d = min(d, e) - h * h * k * .25; } else d = min(d, e);
  }
  return min(d, FAR);
}
export const nearest = () => near;
const T = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], q = new THREE.Vector3();
export function normal(p, k = 0, out = new THREE.Vector3(), e = .25) {
  let x = 0, y = 0, z = 0;
  for (const t of T) { const d = dist(q.set(p.x + t[0] * e, p.y + t[1] * e, p.z + t[2] * e), k); x += t[0] * d; y += t[1] * d; z += t[2] * d; }
  out.set(x, y, z); return out.lengthSq() < 1e-12 ? out.set(0, 1, 0) : out.normalize();
}
const m0 = new THREE.Vector3();
export function trace(from, dir, far, r = 0) { // distance along a ray before something is within r
  let t = 0;
  for (let i = 0; i < 280 && t < far; i++) { const d = dist(m0.copy(from).addScaledVector(dir, t)) - r; if (d < .05) return t; t += max(d, .3); }
  return min(t, far);
}


// ---------- repeatable luck ----------
export function luck(seed) {
  let a = seed >>> 0; const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.a = (lo, hi) => lo + (hi - lo) * r(); r.i = (lo, hi) => floor(r.a(lo, hi + 1)); r.p = l => l[floor(r() * l.length)]; r.yes = c => r() < c;
  r.mix = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }; return r;
}

// ---------- the kit ----------
// a box with slightly rounded edges, so that they catch the light
function bevel(a, b, d) {
  const e = min(3, .22 * min(a, b, d)); if (e < .35) return new THREE.BoxGeometry(2 * a, 2 * b, 2 * d); const H = [a, b, d], P = [], N = [], tri = (...q) => { const [p0, p1, p2] = q.map(t => t[0]), ux = p1.map((v, i) => v - p0[i]), vx = p2.map((v, i) => v - p0[i]), n = [ux[1] * vx[2] - ux[2] * vx[1], ux[2] * vx[0] - ux[0] * vx[2], ux[0] * vx[1] - ux[1] * vx[0]], m = q[0][1].map((v, i) => v + q[1][1][i] + q[2][1][i]); for (const t of n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0 ? q : [q[0], q[2], q[1]]) { P.push(...t[0]); N.push(...t[1]); } }, quad = (A, B, C, D) => { tri(A, B, C); tri(A, C, D); };
  const v = (s, ax) => [[0, 1, 2].map(i => s[i] * (i === ax ? H[i] : H[i] - e)), [0, 1, 2].map(i => i === ax ? s[i] : 0)];
  for (let x = 0; x < 3; x++) { const y = (x + 1) % 3, z = (x + 2) % 3, sg = (p, q, t) => { const o = []; o[x] = p; o[y] = q; o[z] = t; return o; }; for (const p of [-1, 1]) quad(v(sg(p, -1, -1), x), v(sg(p, 1, -1), x), v(sg(p, 1, 1), x), v(sg(p, -1, 1), x)); for (const q of [-1, 1]) for (const t of [-1, 1]) quad(v(sg(-1, q, t), y), v(sg(1, q, t), y), v(sg(1, q, t), z), v(sg(-1, q, t), z)); }
  for (const p of [-1, 1]) for (const q of [-1, 1]) for (const t of [-1, 1]) tri(v([p, q, t], 0), v([p, q, t], 1), v([p, q, t], 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
const guess = (c, o) => o.tex ?? (WOOD.includes(c) ? 'wood' : c === STEEL ? 'metal' : o.grip === 1.3 ? 'fabric' : 'paint'), GRAIN = ['wood', 'boards', 'fabric', 'metal'];

function makeKit(world) {
  let B = new THREE.Matrix4(), chunk = 'all'; const E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), batch = {}, col = new THREE.Color(), v = new THREE.Vector3();
  const local = (x, y, z, rot) => new THREE.Matrix4().compose(v.set(x, y, z).clone(), new THREE.Quaternion().setFromEuler(E.set(...(rot ?? [0, 0, 0]))), one);
  const mesh = (geo, c, M, o = {}) => { // everything of one finish in one part of the world ends up in a single mesh
    const { rough = .85, double = false, glow = false, wrap, size } = o, b = batch[[chunk, rough, double, glow]] ??= { chunk, o: { rough, double, glow }, p: [], n: [], c: [], u: [], l: [] }, g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, m = v.clone(), q = [m.clone(), m.clone(), m.clone()], long = size ? size.indexOf(max(...size)) : 1, shift = (P.count * 37 + b.p.length) % 997;
    for (let i = 0; i < P.count; i += 3) {
      m.set(0, 0, 0); for (const k of [0, 1, 2]) m.add(q[k].fromBufferAttribute(P, i + k)); if (typeof c === 'function') col.set(c(m.x / 3, m.y / 3, m.z / 3)); else if (!i) col.set(c);
      const nx = N.getX(i) + N.getX(i + 1) + N.getX(i + 2), ny = N.getY(i) + N.getY(i + 1) + N.getY(i + 2), nz = N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2), t = typeof o.tex === 'function' ? o.tex(nx / 3, ny / 3, nz / 3) : guess(c, o), L = TEX[t] ?? 0, ax = abs(ny) >= max(abs(nx), abs(nz)) * .999 ? 1 : abs(nx) > abs(nz) ? 0 : 2; let U = ax === 0 ? 2 : 0, W = ax === 1 ? 2 : 1; if (GRAIN.includes(t) && U === long) [U, W] = [W, U];
      for (const k of [0, 1, 2]) { v.copy(q[k]).applyMatrix4(M); b.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i + k).transformDirection(M); b.n.push(v.x, v.y, v.z); b.c.push(col.r, col.g, col.b); b.l.push(L); const w = [q[k].x, q[k].y, q[k].z]; if (wrap && (wrap[1] || ax !== 1)) b.u.push(T.getX(i + k) * wrap[0] + shift, wrap[1] ? T.getY(i + k) * wrap[1] : w[1]); else b.u.push(w[U] + shift, w[W]); }
    }
  };
  const put = (f, geo, c, x, y, z, half, rot, extra = {}) => { // half: half-size of the bounding box, before rotation
    const M = B.clone().multiply(local(x, y, z, rot)), e = M.elements, s = { f, x: e[12], y: e[13], z: e[14], grip: .8, ...extra };
    if (abs(e[0] - 1) + abs(e[5] - 1) + abs(e[10] - 1) > 1e-6) s.m = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]];   // inverse rotation, by rows
    [s.hx, s.hy, s.hz] = [0, 1, 2].map(i => abs(e[i]) * half[0] + abs(e[4 + i]) * half[1] + abs(e[8 + i]) * half[2]);
    shapes.push(s); if (geo) mesh(geo, c, M, extra); return s;
  };
  const K = {
    at(x, y, z, turn, fn) { const o = B; B = o.clone().multiply(local(x, y, z, [0, turn, 0])); const r = fn(K); B = o; return r; },
    part: name => { chunk = name; }, mark: (type, x, y, z, data) => world.marks.push({ type, p: K.world(x, y, z), turn: Math.atan2(B.elements[8], B.elements[10]), ...data }), has: t => world.marks.some(m => m.type === t),
    world: (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(B), put, mesh: (g, c, x, y, z, rot, o) => mesh(g, c, B.clone().multiply(local(x, y, z, rot)), o),
    box: (c, x, y, z, a, b, d, rot, extra) => put((i, j, k) => sdBox(i, j, k, a, b, d), bevel(a, b, d), c, x, y, z, [a, b, d], rot, { size: [a, b, d], ...extra }),
    ball: (c, x, y, z, r, extra) => put((i, j, k) => hypot(i, j, k) - r, new THREE.SphereGeometry(r, 42, 26), c, x, y, z, [r, r, r], null, { wrap: [2 * PI * r, PI * r], ...extra }),
    cyl: (c, x, y, z, r, h, rot, extra) => put((i, j, k) => sdCyl(i, j, k, r, h), new THREE.CylinderGeometry(r, r, 2 * h, r > 60 ? 48 : 24), c, x, y, z, [r, h, r], rot, { wrap: [2 * PI * r], ...extra }),
    // an open tube standing up: wall thickness 2t, half height h
    tube: (c, x, y, z, R, t, h, rot, extra) => { const g = new THREE.LatheGeometry([[R - t, -h], [R + t, -h], [R + t, h], [R - t, h], [R - t, -h]].map(p => new THREE.Vector2(...p)), 48).toNonIndexed(); g.computeVertexNormals(); return put((i, j, k) => { const a = abs(hypot(i, k) - R) - t, b = abs(j) - h; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0); }, g, c, x, y, z, [R + t, h, R + t], rot, { wrap: [2 * PI * R], double: true, ...extra }); },
    // one thing made of several blocks, each given by its corners: x0,x1, y0,y1, z0,z1 (and a colour, if it differs)
    blocks(c, list, extra) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of list) for (const i of [0, 1, 2]) { lo[i] = min(lo[i], q[i * 2]); hi[i] = max(hi[i], q[i * 2 + 1]); }
      const m = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2), b = list.map(q => [(q[0] + q[1]) / 2 - m[0], (q[2] + q[3]) / 2 - m[1], (q[4] + q[5]) / 2 - m[2], (q[1] - q[0]) / 2, (q[3] - q[2]) / 2, (q[5] - q[4]) / 2, q[6] ?? c]);
      for (const q of b) K.mesh(extra?.sharp ? new THREE.BoxGeometry(2 * q[3], 2 * q[4], 2 * q[5]) : bevel(q[3], q[4], q[5]), q[6], q[0] + m[0], q[1] + m[1], q[2] + m[2], null, { size: [q[3], q[4], q[5]], ...extra });
      return put((x, y, z) => { let d = 1e9; for (const q of b) d = min(d, sdBox(x - q[0], y - q[1], z - q[2], q[3], q[4], q[5])); return d; }, null, null, ...m, [0, 1, 2].map(i => (hi[i] - lo[i]) / 2), null, extra);
    },
    water: (x, y, z, a, b) => (b ? K.box(0x3fa9dc, x, y, z, a, 2, b, null, { ...WET }) : K.cyl(0x3fa9dc, x, y, z, a, 2, null, { ...WET })),
    spot: (x, y, z, kinds, sure) => world.spots.push({ p: K.world(x, y, z), kinds, sure }),
    finish(group) { for (const b of Object.values(batch)) { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', b.p, 3], ['normal', b.n, 3], ['color', b.c, 3], ['mm', b.u, 2], ['lay', b.l, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, finishes[JSON.stringify(b.o)] ??= paint(0xffffff, { ...b.o, tint: true })); m.castShadow = m.receiveShadow = true; m.userData.chunk = b.chunk; group.add(m); } },
  };
  return K;
}
const finishes = {}, WET = { kind: 'water', grip: .3, rough: .06 }, SLICK = { grip: .4 }, SOFT = { grip: 1.3 }, STEEL = 0xb9c4c8, WOOD = [0xa86d3c, 0x8a5a35, 0xc98a4b, 0x9c6a3a], BRIGHT = [0xd9482b, 0x2f7fc4, 0xf3b91f, 0x35a79c, 0x7a57b8, 0xc23b8a, 0xf07d22];

// ---------- things for yards: [clear radius, how to make it] ----------
const YARD = {
  picnic: [470, (k, r) => { const c = r.p([0xd9583f, 0xd9a01f, 0x4f93a8, 0x9a6a3c, 0x7f9a55]), d = r.p(WOOD), L = [-2, -1, 0, 1, 2].map(i => [-330, 330, 348, 372, i * 84 - 40.5, i * 84 + 40.5, c]); for (const i of [-1, 1]) for (const j of [-1, 1]) L.push([i * 290 - 16, i * 290 + 16, 0, 348, j * 170 - 16, j * 170 + 16, d]); k.blocks(c, L, { tex: 'wood' }); for (const s of [-1, 1]) { k.blocks(c, [[-300, 300, 181, 199, s * 350 - 65, s * 350 + 65], [-242, -218, 0, 181, s * 350 - 50, s * 350 + 50, d], [218, 242, 0, 181, s * 350 - 50, s * 350 + 50, d]], { tex: 'wood' }); } k.spot(180, 199, 350, 's'); k.spot(-160, 199, -350, 's'); k.spot(60, 0, 0, 'ps'); }],
  ball: [150, (k, r) => { const R = r.a(90, 135), a = r.p(BRIGHT), b = r.p(BRIGHT); k.ball((x, y, z) => [a, 0xfff8ea, b, 0xfff8ea][floor((Math.atan2(z, x) / PI + 1) * 4) % 4], 0, R, 0, R, { rough: .4, grip: .5 }); }],
  pole: [90, (k, r) => { const h = r.a(330, 460); k.cyl(r.p(BRIGHT), 0, h, 0, 20, h); k.ball(r.p(BRIGHT), 0, 2 * h + 28, 0, 46, { rough: .4 }); }],
  ramp: [420, (k, r) => { const a = r.a(.35, .6); k.box(r.p(BRIGHT), 0, 380 * sin(a) + 8, 0, 140, 10, 380, [a, 0, 0]); k.spot(0, 0, 190, 'ps'); }],
  arch: [350, (k, r) => { const R = r.a(220, 300), t = 36; k.put((x, y, z) => hypot(hypot(x, y) - R, z) - t, new THREE.TorusGeometry(R, t, 22, 72), r.p(BRIGHT), 0, 0, 0, [R + t, R + t, t], null, { grid: 0, grip: .6, rough: .6 }); }],
  tunnel: [320, (k, r) => { k.tube(r.p(BRIGHT), 0, 102, 0, 96, 6, r.a(200, 300), [PI / 2, 0, 0], { grip: .5 }); }],
  net: [650, (k, r) => net(k, r.p([22, 24, 26]), r.p([6, 7, 8]))],
  tree: [270, (k, r) => { const h = r.a(200, 300), g = r.p([0x4c8a34, 0x5c9a3a, 0x437d30, 0x6aa843, 0xb8862b]); const L = { tex: 'leaf', grip: 1.2 }, tuft = (x, y, z, R) => { k.ball(g, x, y, z, R, L); k.mark('crown', x, y, z, { R, color: g }); }; k.cyl(0x8d7359, 0, h, 0, r.a(42, 58), h, null, { tex: 'bark' }); for (let i = 0; i < 5; i++) { const a = i * 1.26 + r(); k.cyl(0x8d7359, 48 * cos(a), 14, 48 * sin(a), 20, 60, [sin(a) * 1.15, 0, -cos(a) * 1.15], { tex: 'bark' }); } tuft(0, 2 * h + 170, 0, r.a(210, 260)); for (let i = 0; i < 3; i++) { const a = r.a(0, 6.3), q = r.a(140, 180); tuft(190 * cos(a), 2 * h + r.a(60, 330), 190 * sin(a), q); } k.spot(130, 0, 60, 'ps'); }],
  cubes: [330, (k, r) => { const c = r.mix(BRIGHT); k.box(c[0], 0, 130, 0, 130, 130, 130, [0, r.a(0, 1.5), 0]); k.box(c[1], 10, 340, 0, 80, 80, 80, [0, r.a(0, 1.5), 0]); k.box(c[2], 215, 60, 90, 60, 60, 60, [0, r.a(0, 1.5), 0]); k.spot(10, 420, 0, 's'); k.spot(215, 120, 90, 's'); }],
  sandbox: [330, (k, r) => { const c = r.p(BRIGHT); k.blocks(c, [[-240, 240, 0, 60, -240, -215], [-240, 240, 0, 60, 215, 240], [-240, -215, 0, 60, -215, 215], [215, 240, 0, 60, -215, 215]]); k.box(0xe2c98d, 0, 15, 0, 215, 15, 215, null, { grip: 1.4, tex: 'sand' }); k.mark('bare', 0, 0, 0, { R: 250, square: 1 }); k.spot(-90, 30, 80, 'p'); k.spot(100, 30, -70, 'ps'); }],
  logs: [250, (k, r) => { const c = r.p(WOOD); for (const [y, z] of [[52, -54], [52, 54], [143, 0]]) k.cyl(0x9a7d60, 0, y, z, 52, 190, [0, 0, PI / 2], { tex: 'bark' }); k.spot(0, 0, 170, 'ps'); }],
  kennel: [270, (k, r) => { const c = r.p(BRIGHT); k.blocks(0xd9cdb0, [[-150, -138, 0, 190, -170, 170], [138, 150, 0, 190, -170, 170], [-138, 138, 0, 190, -170, -158], [-138, -70, 0, 190, 158, 170], [70, 138, 0, 190, 158, 170]], { tex: 'wood' }); for (const s of [-1, 1]) k.box(c, s * 82, 250, 0, 118, 8, 195, [0, 0, -s * .62], { tex: 'roof' }); k.spot(0, 0, -30, 'ps', true); k.spot(-215, 0, 120, 'p'); }],
  pots: [190, (k, r) => { for (const [x, z, s] of [[-70, 0, 1], [85, 40, .7]]) { k.tube(0xc2653a, x, 60 * s, z, 55 * s, 5, 60 * s); k.cyl(0x6a5340, x, 50 * s, z, 51 * s, 50 * s, null, { tex: 'soil' }); const q = r.p([0x4c8a34, 0xc23b8a, 0xd9a01f]); k.ball(q, x, 160 * s, z, 62 * s, { tex: 'leaf' }); k.mark('crown', x, 160 * s, z, { R: 62 * s, color: q }); } }],
  birdbath: [170, (k, r) => { const c = r.p([0xd8d4c8, 0xc9b9a0]), t = { tex: 'road' }; k.cyl(c, 0, 110, 0, 24, 110, null, t); k.cyl(c, 0, 8, 0, 70, 8, null, t); k.cyl(c, 0, 226, 0, 118, 7, null, t); k.tube(c, 0, 246, 0, 113, 5, 22, null, t); k.water(0, 244, 0, 107); }],
  puddle: [220, (k, r) => { const R = r.a(110, 160), x = r.a(60, 120), z = r.a(60, 100), q = r.a(60, 90); k.water(0, 0, 0, R); k.water(x, -.6, z, q); k.mark('bare', 0, 0, 0, { R: R + 14 }); k.mark('bare', x, 0, z, { R: q + 12 }); }],
  dogbowl: [130, (k, r) => { k.tube(r.p(BRIGHT), 0, 26, 0, 74, 6, 26); k.cyl(STEEL, 0, 4, 0, 70, 4); k.water(0, 32, 0, 68); k.spot(150, 0, 90, 'p'); }],
};
function net(k, nx, ny) { // cords 45 apart, each one crawlable
  const S = 45, r = 1.3, W = nx * S / 2, H = ny * S, y0 = 40;
  const s = k.put((x, y, z) => { const cx = max(-W, min(W, round((x + W) / S) * S - W)), cy = max(0, min(H, round(y / S) * S)); s.dv = hypot(x - cx, max(abs(y - H / 2) - H / 2, 0), z); s.dh = hypot(y - cy, max(abs(x) - W, 0), z); return min(s.dv, s.dh) - r; }, null, null, 0, y0, 0, [W + r, H + r, r], null, { cord: true, r });
  for (let i = 0; i <= nx; i++) k.mesh(new THREE.CylinderGeometry(r, r, H, 6), 0x20302a, i * S - W, y0 + H / 2, 0, null, { grid: 0 });
  for (let i = 0; i <= ny; i++) k.mesh(new THREE.CylinderGeometry(r, r, 2 * W, 6), 0x20302a, 0, y0 + i * S, 0, [0, 0, PI / 2], { grid: 0 });
  k.box(0xffffff, 0, y0 + H + 14, 0, W + 6, 14, 3.5); for (const i of [-1, 1]) k.cyl(0x3a4a44, i * (W + 18), (y0 + H + 45) / 2, 0, 12, (y0 + H + 45) / 2); return s;
}
const WATERS = ['birdbath', 'puddle', 'dogbowl'], EXTRAS = ['ball', 'pole', 'ramp', 'arch', 'tunnel', 'net', 'tree', 'cubes', 'sandbox', 'logs', 'kennel', 'pots', 'ball', 'tree'];

// ---------- things for rooms. Local space: the wall is behind at z = 0, x runs along it. [width, depth, tall?, how to make it] ----------
const F = 6, fruit = (k, x, y, z, c, R) => k.ball(c, x, y + R, z, R, { rough: .4, grip: .5, kind: 'fruit', left: 1 });
function mug(k, r, x, y, z, odds) { const c = r.p(BRIGHT), full = !k.has('steam') || r.yes(odds); k.tube(c, x, y + 42, z, 42, 3.5, 42, null, SLICK); k.cyl(c, x, y + 4, z, 40, 3, null, SLICK); k.mesh(new THREE.TorusGeometry(24, 6, 10, 20, PI), c, x + 44, y + 42, z, [0, 0, -PI / 2], { rough: .4 }); if (full) { k.cyl(0x2a1206, x, y + 62, z, 38.6, 2, null, { kind: 'coffee', grip: .3, rough: .05 }); k.mark('steam', x, y + 66, z); } }
function pudding(k, x, y, z) { k.tube(0xf4efe2, x, y + 15, z, 66, 4, 15, null, SLICK); k.put((a, b, c) => hypot(a, b, c) - 66, null, null, x, y - 14, z, [66, 66, 66], null, { kind: 'pudding', grip: 1.5 }); k.mark('pudding', x, y - 14, z, { R: 66 }); }
const ROOM_ITEMS = {
  sink: [1040, 275, 0, (k, r, h) => { const w = 520, s = r.p([-1, 1]), x = s * r.a(120, 200), A = x - 130, D = x + 130; k.blocks(h.cab, [[-w, w, F, 250, 0, 262]]); k.blocks(h.top, [[-w, A, 250, 340, 0, 270], [D, w, 250, 340, 0, 270], [A, D, 250, 340, 0, 54], [A, D, 250, 340, 218, 270]], SLICK); k.box(STEEL, x, 253, 136, 130, 3, 82, null, SLICK); k.water(x, 276, 136, 129, 81); k.cyl(STEEL, x, 400, 27, 8, 60, null, SLICK); k.cyl(STEEL, x, 456, 70, 7, 46, [PI / 2, 0, 0], SLICK); k.cyl(STEEL, x, 440, 110, 7, 18, null, SLICK); mug(k, r, -s * 170, 340, 95, .45); if (!h.windowed) k.blocks(h.cab, [[-w, w, 640, 900, 0, 150]]); k.spot(-s * 400, 340, 150, 's'); k.spot(-s * 290, 340, 165, 's'); }],
  stove: [420, 275, 0, (k, r, h) => { k.blocks(h.cab, [[-210, 210, F, 250, 0, 262]]); k.blocks(h.top, [[-210, 210, 250, 340, 0, 270]], SLICK); const hot = !k.has('heat') || r.yes(.45) ? r.i(0, 3) : -1; let n = 0; for (const x of [-95, 95]) for (const z of [75, 195]) { const on = n++ === hot; k.cyl(0x24272a, x, 344, z, 48, 5, null, SLICK); for (const R of [14, 26, 38]) k.mesh(new THREE.TorusGeometry(R, 3.6, 8, 36), on ? 0xff3a0c : 0x3a3d40, x, 350, z, [PI / 2, 0, 0], { glow: on, rough: .5 }); k.put((a, b, c) => sdCyl(a, b, c, 42, 2.5), null, null, x, 351, z, [42, 2.5, 42], null, { grip: .5, ...(on ? { kind: 'hot' } : {}) }); if (on) k.mark('heat', x, 354, z); } }],
  fridge: [290, 270, 1, (k, r) => { const c = r.p([0xe9eef0, 0xd9482b, 0x9fb8bd]); k.blocks(c, [[-135, 135, F, 830, 0, 255], [80, 92, 480, 640, 255, 266, STEEL], [80, 92, 250, 430, 255, 266, STEEL]], SLICK); k.spot(0, 830, 130, 's'); }],
  bin: [200, 200, 0, (k) => { k.tube(0x6b7378, 0, 126, 100, 78, 4, 120, null, SLICK); k.cyl(0x6b7378, 0, 10, 100, 74, 4); }],
  sofa: [940, 300, 0, (k, r) => { const c = r.p([0x3f6fa5, 0x8a4f7d, 0x5a8f5c, 0xb9843f]), q = new THREE.Color(c).multiplyScalar(1.5).getHex(); k.blocks(c, [[-380, 380, 30, 170, 0, 270], [-380, 380, 170, 380, 0, 80], [-460, -380, 30, 270, 0, 280], [380, 460, 30, 270, 0, 280], [-374, -5, 170, 205, 86, 270, q], [5, 374, 170, 205, 86, 270, q]], SOFT); k.spot(-190, 205, 180, 's'); }],
  tv: [760, 180, 1, (k, r) => { k.blocks(r.p(WOOD), [[-370, 370, F, 180, 0, 170]]); k.blocks(0x22262a, [[-330, 330, 330, 690, 0, 28]], SLICK); k.spot(-250, 180, 90, 's'); }],
  shelf: [530, 140, 1, (k, r) => { const c = r.p(WOOD), L = [[-255, 255, F, 800, 0, 16], [-255, -237, F, 800, 0, 128], [237, 255, F, 800, 0, 128]]; for (const y of [60, 240, 420, 600, 790]) L.push([-237, 237, y, y + 14, 16, 124]); k.blocks(c, L); for (const y of [74, 254, 434, 614]) { const b = []; let x = -232; while (x < r.a(-40, 200)) { const w = r.a(18, 38); b.push([x, x + w - 1, y, y + r.a(90, 135), 20, r.a(92, 108), r.p(BRIGHT)]); x += w; } k.blocks(0, b); } }],
  lamp: [190, 190, 1, (k, r) => { k.cyl(0x3a3f42, 0, F + 4, 95, 58, 4); k.cyl(0x3a3f42, 0, 260, 95, 7, 250); k.tube(r.p([0xf6e3b0, 0xf0b9a0]), 0, 560, 95, 85, 3, 65); }],
  tub: [720, 350, 0, (k) => { const c = 0xf6f7f5; k.blocks(c, [[-355, 355, F, 60, 0, 340], [-355, 355, 60, 230, 0, 25], [-355, 355, 60, 230, 315, 340], [-355, -330, 60, 230, 25, 315], [330, 355, 60, 230, 25, 315]], SLICK); k.water(0, 118, 170, 329, 144); }],
  toilet: [240, 350, 0, (k) => { const c = 0xf6f7f5; k.cyl(c, 0, 50, 145, 80, 44, null, SLICK); k.tube(c, 0, 142, 145, 98, 8, 50, null, SLICK); k.water(0, 99, 145, 90); k.blocks(c, [[-100, 100, 100, 380, 0, 34]], SLICK); k.spot(0, 101, 145, 'p', true); }],
  basin: [240, 200, 0, (k, r) => { const c = 0xf6f7f5; k.cyl(c, 0, 130, 100, 26, 124, null, SLICK); k.blocks(c, [[-110, 110, 250, 262, 0, 186], [-110, 110, 262, 310, 0, 12], [-110, 110, 262, 310, 174, 186], [-110, -98, 262, 310, 12, 174], [98, 110, 262, 310, 12, 174]], SLICK); if (r.yes(.5)) k.water(0, 276, 93, 98, 81); }],
  bed: [620, 890, 0, (k, r) => { k.blocks(r.p(WOOD), [[-280, 280, F, 110, 20, 870], [-300, 300, F, 420, 0, 20]]); k.blocks(0xf4efe2, [[-274, 274, 110, 210, 24, 864], [-240, -20, 210, 250, 34, 160, 0xffffff], [20, 240, 210, 250, 34, 160, 0xffffff], [-282, 282, 205, 222, 230, 872, r.p(BRIGHT)]], SOFT); k.spot(120, 222, 520, 's'); k.spot(-430, F, 600, 'p'); }],
  night: [200, 190, 0, (k, r) => { k.blocks(r.p(WOOD), [[-95, 95, F, 210, 0, 180]]); k.ball(0xffe9ad, -30, 262, 70, 52); k.spot(50, 210, 140, 's'); }],
  wardrobe: [660, 245, 1, (k, r) => { k.blocks(r.p(WOOD), [[-325, 325, F, 860, 0, 234], [-20, -12, 400, 480, 234, 241, STEEL], [12, 20, 400, 480, 234, 241, STEEL]]); }],
  desk: [640, 290, 0, (k, r) => { const c = r.p(WOOD); k.blocks(c, [[-310, 310, 300, 318, 0, 280], [-310, -290, F, 300, 10, 270], [100, 300, F, 300, 10, 270]]); k.blocks(0x22262a, [[-190, 90, 372, 540, 60, 76], [-70, -30, 318, 372, 64, 74], [-110, 10, 318, 324, 40, 110]], SLICK); k.box(0xdfe3e4, -50, 322, 200, 130, 4, 42, null, SLICK); mug(k, r, 250, 318, 80, .4); k.spot(170, 318, 200, 's'); }],
  fan: [240, 240, 1, (k, r) => { const c = r.p([0xf0efe8, 0x35a79c, 0xd9482b]); k.cyl(c, 0, F + 7, 120, 92, 7); k.cyl(STEEL, 0, 250, 120, 9, 240); k.cyl(c, 0, 420, 120, 16, 40); k.put((x, y, z) => hypot(x, y, z) - 98, null, null, 0, 545, 120, [98, 98, 98], null, { name: 'fan', grip: .5 }); k.mark('fan', 0, 545, 120, { color: c, phase: r() * 6 }); }],
  plant: [190, 190, 1, (k, r) => { k.tube(r.p([0xc2653a, 0xf6f7f5]), 0, 66, 95, 62, 5, 60); k.cyl(0x4a3322, 0, 56, 95, 58, 48); k.cyl(0x4c7a34, 0, 190, 95, 7, 90); k.ball(0x4c8a34, 0, 320, 95, 85); }],
};
// things that stand in the middle: [radius, how to make it]
const MIDDLE = {
  table: [370, (k, r) => { const c = r.p(WOOD); k.cyl(c, 0, 320, 0, 230, 10); k.cyl(c, 0, 158, 0, 22, 152); k.cyl(c, 0, 12, 0, 110, 6); const a = r.a(0, 6); for (const q of [0, 2.4]) { const x = 300 * cos(a + q), z = 300 * sin(a + q); k.cyl(r.p(BRIGHT), x, 190, z, 75, 9); k.cyl(STEEL, x, 93, z, 10, 88); k.cyl(STEEL, x, 10, z, 60, 4); } k.cyl(0x7fb7c9, -60, 333, 0, 100, 3, null, SLICK); fruit(k, -95, 336, -20, 0xd23a2a, 34); fruit(k, -26, 336, -22, 0xf0a22a, 34); fruit(k, -62, 336, 40, 0x7fae3a, 32); if (!k.has('pudding') || r.yes(.3)) pudding(k, 112, 330, 60); else k.spot(140, 330, 40, 's'); }],
  coffee: [400, (k, r) => { k.box(r.p(BRIGHT), 0, F + 2, 0, 380, 3, 260, null, SOFT); const c = r.p(WOOD), L = [[-210, 210, 150, 166, -100, 100]]; for (const x of [-190, 190]) for (const z of [-80, 80]) L.push([x - 10, x + 10, 11, 150, z - 10, z + 10]); k.blocks(c, L); mug(k, r, 130, 166, 40, .5); k.spot(-40, 166, 0, 's'); k.spot(280, 11, 170, 'p'); }],
  mat: [190, (k, r) => { k.box(r.p(BRIGHT), 0, F + 3, 0, 170, 3, 110, null, SOFT); k.spot(0, F + 6, 0, 'p'); }],
};
const NEEDS = { kitchen: [['sink', 'stove', 'fridge', 'bin'], ['table']], living: [['sofa', 'tv', 'shelf', 'lamp', 'plant'], ['coffee']], bath: [['tub', 'toilet', 'basin'], ['mat']], bed: [['bed', 'wardrobe', 'night', 'plant'], ['mat']], study: [['desk', 'shelf', 'plant', 'lamp'], ['mat']] };
const FLOORS = { kitchen: [0xd9dcd2, 0xcfd8c6, 0xe0d2bd], living: [0xcf9f63, 0xb98552], bath: [0xa9cfd6, 0xbfd8c9], bed: [0xc7a6b4, 0xb7b3cf, 0xcf9f63], study: [0xb98552, 0xa9b894] };

// ---------- a house. Local space: the front wall is at z = 0 facing +z (the yard), rooms run back to z = -D ----------
const TOP = 1044;
function buildHouse(k, r, cx, cz, turn, world) {
  const W = round(r.a(2500, 3300)), D = round(r.a(2300, 3000)), h = { cx, cz, flip: turn ? -1 : 1, W, D, rooms: [], cab: r.p([0x5d8f86, 0x7a8fb5, 0xb0764f, 0x8f9a5a]), top: r.p([0xf3efe4, 0xd8d2c4, 0x5a5f63]) }, w = W / 2;
  const mid = -round(D * r.a(.44, .56)), a = round(W * r.a(-.12, .12)), three = W > 2900 && r.yes(.6), b = three ? [round(-w + W * r.a(.3, .36)), round(-w + W * r.a(.62, .68))] : [round(W * r.a(-.17, .17))];
  const add = (type, x0, x1, z0, z1, row) => h.rooms.push({ type, x0, x1, z0, z1, row, holes: [], busy: [], win: [] }), front = r.mix(['kitchen', 'living']), rear = r.mix(three ? ['bath', 'bed', 'study'] : ['bath', 'bed']);
  add(front[0], -w, a, mid, 0, 0); add(front[1], a, w, mid, 0, 0); [-w, ...b].forEach((x, i, l) => add(rear[i], x, l[i + 1] ?? w, -D, mid, 1));
  const [A, B] = h.rooms, rears = h.rooms.slice(2), brick = r.yes(.5), skin = brick ? r.p([0xb5674a, 0xa8573f, 0xc08a68]) : r.p([0xf0dcb4, 0xc9dbe2, 0xe8c3b0, 0xd5e0bd]), inner = r.p([0xf0e6d2, 0xe2e8dc, 0xe9dcd6]), paper = r.p([0xe4ead2, 0xf1e4d6, 0xdfe6ee]), walls = { front: [], back: [], mid: [], split: [] };
  // doorways: the two front rooms join, and every back room opens onto a front one
  const zd = round(r.a(mid + 330, -480)); walls.split.push([zd - 150, zd + 150, 0, 760]); const link = [[A, B, { along: 'x', c: a, m: zd, half: 150, dir: 1 }]];
  for (const q of rears) { const s = r.mix([A, B]).map(f => ({ f, lo: max(q.x0, f.x0) + 190, hi: min(q.x1, f.x1) - 190 })).sort((i, j) => (j.hi - j.lo > 60) - (i.hi - i.lo > 60))[0], x = round(r.a(s.lo, s.hi)); walls.mid.push([x - 130, x + 130, 0, 760]); link.push([q, s.f, { along: 'z', c: mid, m: x, half: 130, dir: 1 }]); }
  // windows and the front door
  const wins = [], window = (room, z, out) => { const x = round(room.type === 'living' ? r.p([room.x0 + 320, room.x1 - 320]) : r.a(room.x0 + 320, room.x1 - 320)); wins.push({ room, x, z, out }); (z ? walls.back : walls.front).push([x - 250, x + 250, 370, 750]); room.win.push([z ? 'back' : 'front', x - 260, x + 260]); };
  window(A, 0, 1); window(B, 0, 1); for (const q of rears) if (q.x1 - q.x0 > 700 && r.yes(.7)) window(q, -D, -1);
  h.wins = wins; const live = A.type === 'living' ? A : B, lw = wins.find(q => q.room === live).x, dx = lw - live.x0 > live.x1 - lw ? live.x0 + 190 : live.x1 - 190;
  const open = r.yes(.7) ? wins[r.i(0, 1)] : r.p(wins), side = r.p([-1, 1]); h.open = { x: open.x + side * 122, y: 560, z: open.z, out: open.out };
  // which way the air leaves: walk outwards from the room with the open window
  open.room.exit = { along: 'z', c: open.z, m: h.open.x, half: 116, dir: open.out, y: 560 };
  for (let n = 0; n < 5; n++) for (const [p, q, e] of link) { if (p.exit && !q.exit) q.exit = { ...e, dir: -e.dir }; else if (q.exit && !p.exit) p.exit = { ...e }; }

  k.at(cx, 0, cz, turn, () => {
    const wall = (along, from, to, c, t, holes, col, tex = 'paint') => { const L = [], piece = (u, v, y0, y1) => v - u > .1 && y1 - y0 > .1 && L.push(along === 'x' ? [u, v, y0, y1, c - t, c + t] : [c - t, c + t, y0, y1, u, v]); let u = from; for (const [p, q, lo, hi] of holes.sort((i, j) => i[0] - j[0])) { piece(u, p, 0, TOP); piece(p, q, 0, lo); piece(p, q, hi, TOP); u = q; } piece(u, to, 0, TOP); k.blocks(col, L, { grip: .9, sharp: true, tex }); };
    const out = brick ? 'brick' : 'plaster', shell = (along, a, b, c, t, holes, s) => { k.part('out' + world.n); wall(along, a, b, c + s * t / 2, t / 2, holes, skin, out); k.part('in' + world.n); wall(along, a, b, c - s * t / 2, t / 2, holes.map(q => [...q]), inner, 'paint'); }; // outside skin, inside skin
    shell('x', -w, w, -15, 15, walls.front, 1); shell('x', -w, w, -D + 15, 15, walls.back, -1); shell('z', -D + 30, -30, -w + 15, 15, [], -1); shell('z', -D + 30, -30, w - 15, 15, [], 1);
    wall('x', -w + 30, w - 30, mid, 12, walls.mid, paper); wall('z', mid + 12, -30, a, 12, walls.split, paper); for (const x of b) wall('z', -D + 30, mid - 12, x, 12, [], paper);
    const eave = r.a(130, 280); k.part('out' + world.n); k.box(r.p([0xb5492f, 0x66808f, 0x7f7f6c, 0x8a5a4e]), 0, 1066, -D / 2, w + 110, 22, D / 2 + eave, null, { tex: (x, y) => y > .5 ? 'roof' : 'wood' }); k.box(r.p(WOOD), r.a(-w * .5, w * .5), 1180, -D * r.a(.3, .7), 95, 115, 95, null, { tex: 'brick' }); k.part('in' + world.n); k.box(0xfbf7ec, 0, 1037, -D / 2, w - 30, 7, D / 2 - 30, null, { tex: 'plaster', sharp: true });
    for (const wet of [true, false]) k.blocks(0, h.rooms.filter(q => ['kitchen', 'bath'].includes(q.type) === wet).map(q => [q.x0 + (q.x0 === -w ? 16 : 0), q.x1 - (q.x1 === w ? 16 : 0), -10, F, q.z0 + (q.z0 === -D ? 16 : 0), q.z1 - (q.z1 === 0 ? 16 : 0), r.p(FLOORS[q.type])]), { grip: wet ? .45 : .6, sharp: true, tex: wet ? 'tile' : 'boards' }); k.part('out' + world.n);
    for (const q of wins) { const x = q.x, c = q.z ? -D + 15 : -15, o = q.out, z0 = c - 11, z1 = c + 11; // white frame, and glass that nobody can see
      k.blocks(0xfaf6ea, [[x - 250, x + 250, 370, 382, z0, z1], [x - 250, x + 250, 738, 750, z0, z1], [x - 250, x - 238, 382, 738, z0, z1], [x + 238, x + 250, 382, 738, z0, z1], [x - 7, x + 7, 382, 738, z0, z1]]); k.box(0xfaf6ea, x, 376, c + o * 45, 260, 12, 34); k.spot(x + r.p([-1, 1]) * 180, 388, c + o * 48, 's', true);
      for (const s of [-1, 1]) if (q !== open || s !== side) k.put((i, j, l) => sdBox(i, j, l, 116, 178, 2), null, null, x + s * 122.5, 560, c, [116, 178, 2], null, { glass: true, grip: .5 }); }
    k.box(r.p(BRIGHT), dx, 330, -15, 130, 330, 30, null, { tex: 'wood' }); for (const z of [30, -60]) k.ball(0xe8c04a, dx + 95, 330, z, 16, { rough: .3, grip: .4 });
    live.busy.push([dx - 170, dx + 170, -330, 0]);
    for (let i = 0; i < 40; i++) { const x = r.a(-w + 220, w - 220); if (walls.back.some(q => x + 170 > q[0] && x - 170 < q[1])) continue; k.box(r.p(BRIGHT), x, 330, -D + 15, 130, 330, 30, null, { tex: 'wood' }); k.ball(0xe8c04a, x + 95, 330, -D - 30, 16, { rough: .3, grip: .4 }); k.box(0xb8b2a4, x, 8, -D - 90, 190, 8, 90, null, { tex: 'road' }); h.step = x; break; } // the door on the street side
    k.part('in' + world.n); // keep doorways clear, then furnish
    for (const [p, q, e] of link) for (const g of [p, q]) g.busy.push(e.along === 'z' ? [e.m - 160, e.m + 160, e.c - 300, e.c + 300] : [e.c - 300, e.c + 300, e.m - 180, e.m + 180]);
    for (const q of h.rooms) furnish(k, r, h, q);
  });
  return h;
}
const hits = (a, b, g = 0) => a[0] < b[1] + g && a[1] > b[0] - g && a[2] < b[3] + g && a[3] > b[2] - g;
function furnish(k, r, h, q) {
  const X0 = q.x0 + (q.x0 === -h.W / 2 ? 30 : 12), X1 = q.x1 - (q.x1 === h.W / 2 ? 30 : 12), Z0 = q.z0 + (q.z0 === -h.D ? 30 : 12), Z1 = q.z1 - (q.z1 === 0 ? 30 : 12), [items, middle] = NEEDS[q.type];
  for (const name of ['living', 'bed', 'study'].includes(q.type) && (!k.has('fan') || r.yes(.35)) ? [items[0], 'fan', ...items.slice(1)] : items) { const [w, d, tall, make] = ROOM_ITEMS[name];
    for (let n = 0; n < 60; n++) { const side = r.p(['back', 'front', 'left', 'right']), flat = side === 'back' || side === 'front', lo = (flat ? X0 : Z0) + w / 2 + 4, hi = (flat ? X1 : Z1) - w / 2 - 4; if (hi < lo) continue;
      const u = n < 25 ? r.p([lo, hi]) : r.a(lo, hi), R = side === 'back' ? [u - w / 2, u + w / 2, Z0, Z0 + d] : side === 'front' ? [u - w / 2, u + w / 2, Z1 - d, Z1] : side === 'left' ? [X0, X0 + d, u - w / 2, u + w / 2] : [X1 - d, X1, u - w / 2, u + w / 2];
      const windowed = q.win.some(([s, a, b]) => s === side && u + w / 2 > a && u - w / 2 < b); if (R[0] < X0 || R[1] > X1 || R[2] < Z0 || R[3] > Z1 || (tall && windowed) || q.busy.some(b => hits(R, b, 14))) continue;
      q.busy.push(R); const [x, z, t] = side === 'back' ? [u, Z0, 0] : side === 'front' ? [u, Z1, PI] : side === 'left' ? [X0, u, PI / 2] : [X1, u, -PI / 2]; k.at(x, 0, z, t, () => make(k, r, { ...h, windowed })); break; } }
  for (const name of middle) { const [R, make] = MIDDLE[name]; for (let n = 0; n < 60; n++) { const x = r.a(X0 + R, X1 - R), z = r.a(Z0 + R, Z1 - R); if (X1 - X0 < 2 * R || Z1 - Z0 < 2 * R || q.busy.some(b => hits([x - R * .8, x + R * .8, z - R * .8, z + R * .8], b))) continue; q.busy.push([x - R, x + R, z - R, z + R]); k.at(x, 0, z, name === 'table' ? 0 : r.p([0, PI / 2]), () => make(k, r)); break; } }
  if (['kitchen', 'living'].includes(q.type) && (!k.has('paper') || r.yes(.3))) for (let n = 0; n < 40; n++) { const x = r.a(X0 + 260, X1 - 260), z = r.a(Z0 + 260, Z1 - 260); if (q.busy.some(b => hits([x - 60, x + 60, z - 60, z + 60], b))) continue; k.put((a, b, c) => sdCyl(a, b, c, 22, 205), null, null, x, 795, z, [22, 205, 22], null, { kind: 'flypaper', grip: 2 }); k.mark('paper', x, 1030, z); break; } // sticky paper hanging from the ceiling
  for (let i = 0; i < 2; i++) k.spot(r.a(X0 + 70, X1 - 70), F, r.a(Z0 + 70, Z1 - 70), 'ps');
}

// ---------- the whole neighbourhood ----------
export const LOT = 3600, YARDZ = 1500;
let here = null, grass = null;                       // the neighbourhood in use
function fence(k, r, x, z, turn, n, sides) {
  const P = 100, half = (n - 1) / 2, salt = r() * 100, ph = i => 590 + 60 * abs(sin((i + salt) * 12.9898) * 43758.5453 % 1), gone = new Set(r.yes(.6) ? [r.i(3, n - 4)] : []), tone = r.p([[0xf4efe2, 0xe9e2d0], [0xc99a63, 0xbd8d57], [0xb9c7b0, 0xaebda4]]);
  k.at(x, 0, z, turn, () => {
    k.put((u, y, w) => { let d = 1e9; const c = max(0, min(n - 1, round(u / P + half))); for (let i = max(0, c - 1); i <= min(n - 1, c + 1); i++) if (!gone.has(i)) { const h = ph(i) / 2; d = min(d, sdBox(u - (i - half) * P, y - h, w, 48.5, h, 7)); } return d; }, null, null, 0, 0, 0, [n * P / 2, 680, 7]);
    for (let i = 0; i < n; i++) if (!gone.has(i)) k.mesh(bevel(48.5, ph(i) / 2, 7), tone[i % 2], (i - half) * P, ph(i) / 2, 0, null, { tex: 'wood', size: [1, 9, 1] });
    for (const s of sides) for (const y of [150, 450]) { let a = -n * P / 2; for (const g of [...gone].map(i => (i - half) * P).concat(1e9)) { const b = min(g - 50, n * P / 2); if (b - a > 20) k.box(tone[1], (a + b) / 2, y, s * 14, (b - a) / 2, 20, 8, null, { tex: 'wood' }); a = g + 50; if (a > n * P / 2) break; } }
  });
}
export const HOUSEZ = 3800;                          // how far the garden side of each house is from the middle of the street
export const lotAt = n => ({ x: (n % 2) * LOT, z: (n < 2 ? 1 : -1) * (HOUSEZ + YARDZ), face: n < 2 ? 1 : -1 }), lotOf = p => (p.x > LOT / 2 ? 1 : 0) + (p.z > 0 ? 0 : 2); // the middle of a back garden, and whose land this is
const STREET = {
  car: (k, r) => { const c = r.p([0xb3261e, 0x24507a, 0xe8e6df, 0x2f3437, 0xd9a01f, 0x3f6b4a]), g = { rough: .12, grip: .35 }, dark = 0x14181b; k.blocks(c, [[-720, 720, 90, 300, -290, 290], [-690, 690, 60, 90, -270, 270, dark], [-735, -715, 80, 150, -280, 280, 0xb9c4c8], [715, 735, 80, 150, -280, 280, 0xb9c4c8]], g); k.blocks(dark, [[-430, 350, 300, 480, -240, 240]], { rough: .05, grip: .25 }); k.blocks(c, [[-410, 330, 480, 498, -245, 245], [-440, -410, 300, 490, -248, -225], [-440, -410, 300, 490, 225, 248], [330, 360, 300, 490, -248, -225], [330, 360, 300, 490, 225, 248], [-50, -25, 300, 490, -248, 248]], g);
    k.box(dark, -505, 385, 0, 115, 5, 225, [0, 0, .86], { rough: .05, grip: .25 }); k.box(dark, 420, 390, 0, 115, 5, 225, [0, 0, -.95], { rough: .05, grip: .25 }); for (const x of [-440, 430]) for (const z of [-262, 262]) { k.cyl(0x1b1c1e, x, 95, z, 95, 34, [PI / 2, 0, 0], { grip: 1 }); k.cyl(STEEL, x, 95, z + Math.sign(z) * 4, 52, 34, [PI / 2, 0, 0]); } for (const z of [-200, 200]) { k.box(0xfff6d8, 722, 215, z, 6, 34, 50, null, { rough: .08 }); k.box(0xb3261e, -722, 215, z, 6, 30, 50, null, { rough: .15 }); } k.spot(80, 498, 0, 's'); k.spot(0, 1, 0, 'ps'); },
  mailbox: (k, r) => { const c = r.p(BRIGHT); k.box(0x8a5a35, 0, 150, 0, 14, 150, 14); k.box(c, 0, 330, 0, 45, 34, 88, null, { tex: 'metal' }); k.cyl(c, 0, 364, 0, 45, 88, [PI / 2, 0, 0], { tex: 'metal' }); k.box(0xd9482b, 48, 390, 30, 3, 36, 8); },
  bin: (k, r) => { const c = r.p([0x3f6b4a, 0x35506b, 0x4a4d50]); k.tube(c, 0, 150, 0, 98, 5, 145, null, { grip: .5 }); k.cyl(c, 0, 10, 0, 95, 6); if (r.yes(.5)) { k.cyl(c, 0, 303, 0, 108, 8); k.spot(0, 311, 0, 's'); } else k.cyl(c, 150, 12, 40, 108, 8); k.spot(150, 1, -60, 'ps'); },
  lamp: (k) => { k.cyl(0x2c3236, 0, 600, 0, 17, 600); k.cyl(0x2c3236, 0, 22, 0, 46, 22); k.box(0x2c3236, 0, 1190, -110, 13, 11, 130); k.box(0xfff0c8, 0, 1176, -205, 34, 7, 60, null, { rough: .2 }); },
  hydrant: (k) => { const c = 0xc4311f; k.cyl(c, 0, 90, 0, 40, 90); k.ball(c, 0, 180, 0, 42); k.cyl(c, 0, 12, 0, 56, 12); k.cyl(c, 0, 125, 0, 20, 66, [0, 0, PI / 2]); k.cyl(0xd9b84a, 0, 232, 0, 12, 12); },
  hedge: (k, r) => { const n = r.i(3, 5), g = r.p([0x4c8a34, 0x437d30, 0x5c8f3a]); for (let i = 0; i < n; i++) { const R = r.a(85, 125), x = (i - n / 2) * 150; k.ball(g, x, R * .7, r.a(-15, 15), R, { tex: 'leaf', grip: 1.2 }); k.mark('crown', x, R * .7, 0, { R, color: g }); } },
};
export function buildWorld(scene, seed, lots = 4) {
  const r = luck(seed), world = { seed, spots: [], houses: [], marks: [], lots, group: new THREE.Group(), x0: -LOT / 2, x1: 1.5 * LOT, z0: -HOUSEZ - 2 * YARDZ, z1: HOUSEZ + 2 * YARDZ, n: 0 }, k = makeKit(world); shapes.length = 0;
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(34000, 34000, 1, 1), grass ??= paint(0x6f9440, { layer: TEX.soil })); lawn.rotation.x = -PI / 2; lawn.position.x = LOT / 2; lawn.receiveShadow = true; world.group.add(lawn);
  let bag = [];
  // the street down the middle
  k.part('street'); const x0 = world.x0 - 900, x1 = world.x1 + 900, mx = (x0 + x1) / 2, hx = (x1 - x0) / 2; k.box(0x6d6f72, mx, -4, 0, hx, 5, 520, null, { name: 'road', grip: .9, tex: 'road', sharp: true });
  for (const s of [-1, 1]) { k.box(0xc2bcae, mx, 2, s * 620, hx, 10, 100, null, { name: 'road', grip: .8, tex: 'road' }); k.box(0xa8a294, mx, 3, s * 528, hx, 12, 10, null, { name: 'road', tex: 'road' }); } for (let x = x0 + 200; x < x1; x += 520) k.box(0xf2ead0, x, -2.8, 0, 120, 5, 9, null, { name: 'road', tex: 'road' });
  const taken = []; for (let i = 0, n = r.i(3, 4); i < n; i++) for (let t = 0; t < 30; t++) { const s = r.p([-1, 1]), x = r.a(world.x0 + 500, world.x1 - 800); if (taken.some(q => q[1] === s && abs(q[0] - x) < 1750)) continue; taken.push([x, s]); k.at(x, 0, s * 215, s > 0 ? 0 : PI, () => STREET.car(k, r)); break; }
  for (const [n, x, s] of [['lamp', LOT * .5, 1], ['lamp', -LOT * .3, -1], ['lamp', LOT * 1.3, -1], ['hydrant', r.a(0, LOT), r.p([-1, 1])]]) k.at(x, 12, s * 600, s > 0 ? 0 : PI, () => STREET[n](k, r)); for (let i = 0; i < 8; i++) k.at(0, 0, 0, 0, () => k.spot(r.a(world.x0 + 100, world.x1 - 100), 1, r.p([-1, 1]) * r.a(60, 480), 'ps'));
  for (let n = 0; n < lots; n++) {
    const { x: X, z: Z, face } = lotAt(n), start = -face * YARDZ + Z; world.n = n; const h = buildHouse(k, r, X, start, face > 0 ? 0 : PI, world); h.n = n; world.houses.push(h); k.part('yard' + n);
    if (n % 2 === 0) fence(k, r, X - LOT / 2, Z, PI / 2, 30, [1]); fence(k, r, X + LOT / 2, Z, PI / 2, 30, n % 2 ? [-1] : [1, -1]); fence(k, r, X, Z + face * YARDZ, 0, 36, [-face]);
    const busy = [], put = (name, tries = 80) => { const [R, make] = YARD[name], q = R * .9, m = min(q, 330);
      for (let i = 0; i < tries; i++) { const x = r.a(X - LOT / 2 + m + 40, X + LOT / 2 - m - 40), z = Z + face * r.a(-YARDZ + m + 170, YARDZ - m - 40); if (busy.some(b => hypot(b[0] - x, b[1] - z) < b[2] + q)) continue; busy.push([x, z, q]); const t = r.a(0, 2 * PI); k.at(x, 0, z, t, () => make(k, r)); return { x, z, t }; } return null; };
    if (n === 0) { const t = put('picnic', 400); world.start = new THREE.Vector3(t.x, 372, t.z); world.startDir = new THREE.Vector3(X - t.x, 0, start - t.z).normalize(); }
    put(r.p(WATERS)); put('tree'); if (bag.length < 7) bag = bag.concat(r.mix(EXTRAS)); for (const name of bag.splice(0, 8)) put(name, 50); if (r.yes(.4)) put(r.p(WATERS), 40);
    for (let i = 0; i < 12; i++) k.at(0, 0, 0, 0, () => k.spot(r.a(X - LOT / 2 + 90, X + LOT / 2 - 90), 0, Z + face * r.a(-YARDZ + 120, YARDZ - 90), 'ps'));
    // the front garden, on the street side
    const back = start - face * h.D, gap = abs(back) - 720; k.part('street'); const px = X + h.flip * (h.step ?? 0); k.box(0xc2bcae, px, 1, (back + face * 720) / 2, 120, 4, gap / 2, null, { tex: 'road', name: 'road' }); world.marks.push({ type: 'path', p: new THREE.Vector3(px, 0, (back + face * 720) / 2), w: 124, d: gap / 2 });
    k.at(px + r.p([-1, 1]) * 230, 0, face * 770, face > 0 ? PI : 0, () => STREET.mailbox(k, r)); k.at(px + r.p([-1, 1]) * r.a(480, 760), 12, face * 625, r.a(0, 6), () => STREET.bin(k, r)); if (gap > 420) { for (const s of [-1, 1]) if (r.yes(.8)) k.at(px + s * r.a(620, 900), 0, back - face * 170, 0, () => STREET.hedge(k, r)); if (gap > 900 && r.yes(.6)) k.at(px + r.p([-1, 1]) * 900, 0, face * (720 + gap * .45), 0, () => YARD.tree[1](k, r)); }
    for (let i = 0; i < 3; i++) k.at(0, 0, 0, 0, () => k.spot(r.a(X - 1400, X + 1400), 0, face * r.a(760, max(800, abs(back) - 90)), 'ps'));
  }
  k.finish(world.group); scene.add(world.group); sortIntoCells(); here = world;
  // keep only hiding places with room around them, and note whose land each is on
  const kept = movable.map(m => m.off); movable.forEach(m => { m.off = true; }); const q = new THREE.Vector3();
  world.spots = world.spots.filter(s => { s.lot = lotOf(s.p); s.inside = !!inHouse(q.copy(s.p).setY(s.p.y + 20)); return s.sure || [22, 48].every(y => dist(q.copy(s.p).setY(s.p.y + y)) > min(y, 40) - 2); });
  movable.forEach((m, i) => { m.off = kept[i]; });
  // tell the lamps where the houses and rooms are
  for (const v of [...ROOMS.value, ...HOUSES.value]) v.set(1, -1, 1, -1);
  for (const h of world.houses) { HOUSES.value[h.n].set(h.cx - h.W / 2 + 8, h.cx + h.W / 2 - 8, min(h.cz, h.cz - h.flip * h.D) + 8, max(h.cz, h.cz - h.flip * h.D) - 8); h.rooms.forEach((m, i) => { const xs = [h.cx + h.flip * m.x0, h.cx + h.flip * m.x1].sort((a, b) => a - b), zs = [h.cz + h.flip * m.z0, h.cz + h.flip * m.z1].sort((a, b) => a - b); ROOMS.value[h.n * 5 + i].set(xs[0], xs[1], zs[0], zs[1]); }); }
  world.mask = lawnMask(world); return world;
}
function lawnMask(w) { // white where grass grows
  if (typeof document === 'undefined') return null; const N = 1024, X = w.x0 - 900, Z = w.z0 - 500, sx = w.x1 - w.x0 + 1800, sz = w.z1 - w.z0 + 1000, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), box = (a, b, c2, d) => g.fillRect((a - X) / sx * N, (c2 - Z) / sz * N, (b - a) / sx * N, (d - c2) / sz * N); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.fillStyle = '#000'; box(-1e5, 1e5, -732, 732);
  for (const h of w.houses) { const [a, b] = [h.cz, h.cz - h.flip * h.D].sort((p, q) => p - q); box(h.cx - h.W / 2 - 14, h.cx + h.W / 2 + 14, a - 14, b + 14); const px = h.cx + h.flip * (h.step ?? 0), bz = h.cz - h.flip * h.D; box(px - 200, px + 200, min(bz, bz - h.flip * 190), max(bz, bz - h.flip * 190)); }
  for (const m of w.marks) { if (m.type === 'path') box(m.p.x - m.w, m.p.x + m.w, m.p.z - m.d, m.p.z + m.d); if (m.type === 'bare') { g.save(); g.translate((m.p.x - X) / sx * N, (m.p.z - Z) / sz * N); g.scale(1 / sx * N, 1 / sz * N); g.rotate(-m.turn); g.beginPath(); if (m.square) g.rect(-m.R, -m.R, 2 * m.R, 2 * m.R); else g.arc(0, 0, m.R, 0, 7); g.fill(); g.restore(); } }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return { t, area: new THREE.Vector4(X, Z, sx, sz) };
}
export function dropWorld(world) { world.group.removeFromParent(); world.group.traverse(o => o.geometry?.dispose()); world.mask?.t.dispose(); }

// ---------- indoors, and the slow draught that leaves each house by its open window ----------
const lp = { x: 0, y: 0, z: 0 }, toLocal = (h, p) => { lp.x = h.flip * (p.x - h.cx); lp.y = p.y; lp.z = h.flip * (p.z - h.cz); return lp; };
export function inHouse(p) { if (!here || p.y > 1040) return null; for (const h of here.houses) { const q = toLocal(h, p); if (q.z < -8 && q.z > 8 - h.D && abs(q.x) < h.W / 2 - 8) return h; } return null; }
export const roomAt = (h, p) => { const q = toLocal(h, p); return h.rooms.find(m => q.x >= m.x0 && q.x <= m.x1 && q.z >= m.z0 && q.z <= m.z1) ?? h.rooms[0]; };
export function draught(h, p, out) {
  const e = roomAt(h, p).exit, q = toLocal(h, p), other = e.along === 'z' ? 'x' : 'z', y = e.y ?? max(120, min(600, p.y)), lined = abs(q[other] - e.m) < e.half - 42 && (!e.y || abs(p.y - e.y) < 120);
  out.set(0, y, 0); out[other] = e.m; out[e.along] = e.c + e.dir * (lined ? 200 : -110); out.x -= q.x; out.y -= q.y; out.z -= q.z; out.x *= h.flip; out.z *= h.flip;
  return out.multiplyScalar(120 / max(out.length(), 40));
}
// just outside an open window: which house, if any
export function atWindow(p) { if (!here) return null; for (const h of here.houses) { const q = toLocal(h, p), o = h.open, d = (q.z - o.z) * o.out; if (d > -12 && d < 270 && abs(q.x - o.x) < 220 && abs(q.y - o.y) < 260) return h; } return null; }
