// Breeze, scent and the two hidden sources. Scent is made of strands that really are carried by the wind,
// so a trail bends when the breeze shifts and slides around whatever is in its way.
import * as THREE from 'three';
import { movable, dist, normal, trace, inHouse, draught, atWindow, LOT } from './world.js';
const { sin, cos, max, min, hypot, abs, exp, PI, random } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- wind: a plain function of place and time, so the past can be replayed ----------
export const windAngle = t => .9 + t * .012 + .9 * sin(t * .045) + .35 * sin(t * .11 + 1.3);
export function wind(p, t, out) {
  const a = windAngle(t), c = cos(a), s = sin(a), tau = t - (p.x * c + p.z * s) / 300;       // gusts sweep across the yard
  const gust = max(0, sin(tau * .21) * sin(tau * .37 + .8)) ** 1.5, sp = 82 + 20 * sin(tau * .5) + 125 * gust, side = 13 * sin(p.z * .006 + p.x * .004 + t * .7);
  return out.set(c * sp - s * side, 7 * sin(p.x * .005 + t * .9), s * sp + c * side);
}

// ---------- weather: calm, light, moderate or heavy, each for one to four minutes ----------
export const WEATHER = [['none', 0], ['light', .7], ['moderate', 1.5], ['heavy', 2.6]];
export function createWeather() {
  const w = { i: 1 + (random() * 2 | 0), level: 0, left: 0, next(i) { if (i === undefined) do i = random() * 4 | 0; while (i === w.i); w.i = i; w.left = 60 + random() * 180; },
    update(dt) { if ((w.left -= dt) <= 0) w.next(); const d = WEATHER[w.i][1] - w.level; w.level += max(-.13 * dt, min(.13 * dt, d)); }, get name() { return WEATHER[w.i][0]; } };
  w.next(w.i); w.level = WEATHER[w.i][1]; return w;
}

export function createSmell(scene, T, { paint, refreshShadows }) {
  const api = {}, weather = createWeather(), level = () => weather.level * T.wind;
  // moving air anywhere: outdoors the breeze, indoors a slow draught that leaves by the open window
  const flow = (p, t, out, least = 0) => {
    const h = inHouse(p); if (h) { draught(h, p, out); api.blow?.(p, out); return out; } wind(p, t, out).multiplyScalar(max(level(), least));
const win = atWindow(p); if (win) { out.multiplyScalar(.45); out.z += 110 * win.open.out * win.flip; out.y += 30; } return out;
  };

  // ---------- sugar and poop. Each has a fixed number of places in the world at a time; eaten sugar turns up somewhere else ----------
  const SUGAR = 5, POOP = 2, FARTHER = 1.8, BAIT = 1, GRIT = 90, RESPAWN = 20; // bait: a pudding that smells just like sugar
  const sd = (x, y, z, a, b, c) => { const p = abs(x) - a, q = abs(y) - b, r = abs(z) - c; return hypot(max(p, 0), max(q, 0), max(r, 0)) + min(max(p, q, r), 0); };
  const cubes = [[-9, 8, 0, .3], [10, 8, -4, -.5], [1, 8, 17, 1.1], [0, 24, 3, .8]], coils = [[24, 15, 13, 0, 0], [14, 12.5, 33, 2, -1], [5, 10, 50, -1, 1]];
  const white = paint(0xffffff, { grid: 0, rough: .35 }), brown = paint(0x5a3517, { grid: 0, rough: .5 }), M = new THREE.Matrix4(), E = new THREE.Euler();
  const mesh = (g, geo, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const src = [];
  for (let n = 0; n < SUGAR + POOP + BAIT; n++) {
    const kind = n < SUGAR ? 'sugar' : n < SUGAR + POOP ? 'poop' : 'bait', group = new THREE.Group(), s = { n, kind, name: kind, group, amount: 1, gone: 0, top: kind === 'poop' ? 72 : kind === 'bait' ? 66 : 34, color: kind !== 'poop' ? [.03, .22, 1] : [.17, .062, .012], shape: { name: kind, kind, x: 0, y: 0, z: 0, hx: 46, hy: 75, hz: 46, grip: .8 }, parts: [] };
    if (kind === 'sugar') {
      for (const [x, y, z, a] of cubes) s.parts.push(mesh(group, new THREE.BoxGeometry(16, 16, 16), white, x, y, z, a));
      const grit = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), white, GRIT); for (let i = 0; i < GRIT; i++) { const a = random() * 7, q = 14 + random() ** 2 * 28; grit.setMatrixAt(i, M.makeRotationFromEuler(E.set(random() * 3, random() * 3, 0)).setPosition(cos(a) * q, .5, 5 + sin(a) * q)); } grit.frustumCulled = false; group.add(grit);
      s.shape.f = (x, y, z) => { let d = 1e9; for (let i = 0; i < s.left; i++) { const [a, b, c, r] = cubes[i], p = x - a, q = z - c, k = cos(r), l = sin(r); d = min(d, sd(p * k - q * l, y - b, p * l + q * k, 8, 8, 8)); } return d; };
    } else if (kind === 'bait') s.shape.f = () => 1e9; else {
      for (const [R, q, y, x, z] of coils) { const g = new THREE.TorusGeometry(R, q, 20, 40); g.rotateX(PI / 2); mesh(group, g, brown, x, y, z); }
      mesh(group, new THREE.SphereGeometry(17, 20, 14), brown, 0, 17, 0); mesh(group, new THREE.ConeGeometry(7.5, 15, 20), brown, 0, 63, 1);
      s.shape.f = (x, y, z) => { let d = hypot(x, y - 17, z) - 17; for (const [R, q, b, a, c] of coils) d = min(d, hypot(hypot(x - a, z - c) - R, y - b) - q); return min(d, hypot(x, y - 62, z - 1) - 5); };
    }
    s.shape.source = s; movable.push(s.shape); scene.add(group); src.push(s);
  }
  const show = s => { s.left = s.kind === 'sugar' ? Math.ceil(s.amount * 4 - .001) : 1; s.parts.forEach((p, i) => { p.visible = i < s.left; }); s.group.visible = !s.gone; s.shape.off = !!s.gone || s.kind === 'bait'; };
  const settleAt = (s, spot) => { s.spot = spot; const p = spot.p; Object.assign(s.shape, { x: p.x, y: p.y, z: p.z }); s.group.position.copy(p); s.amount = 1; s.gone = 0; show(s); };
  let world = null;
  function pick(kind, lot, apart = 700) { // a free place of the right kind, not on top of another
    const list = world.spots.filter(q => q.kinds.includes(kind[0]) && !(kind === 'poop' && q.inside) && (lot === undefined || q.lot === lot)); let best = null, far = -1;
    for (let i = 0; i < 40 && list.length; i++) { const q = list[random() * list.length | 0]; let d = 1e9; for (const s of src) if (s.spot && !s.gone) d = min(d, s.spot.p.distanceTo(q.p)); if (d > apart) return q; if (d > far) { far = d; best = q; } } return best;
  }
  function eat(s, amount) { s.amount = max(0, s.amount - amount); const was = s.left; if (!s.amount) { s.gone = RESPAWN; } show(s); if (s.left !== was || s.gone) refreshShadows(); }

  // ---------- strands ----------
  const N = 44, P = 14, LIFE = 32, GAP = .1, total = N * src.length, verts = total * P * 2, geo = new THREE.BufferGeometry();
  const pos = new Float32Array(verts * 3), tan = new Float32Array(verts * 3), info = new Float32Array(verts * 3), col = new Float32Array(verts * 3), idx = [];
  const strands = [];
  for (let k = 0; k < src.length; k++) for (let i = 0; i < N; i++) {
    const n = strands.length; strands.push({ k, age: 0, wait: 0, pts: Array.from({ length: P }, () => V()), hold: 0, ph: random() * 50, dx: 0, dz: 0, dy: 0, w: 1 });
    for (let j = 0; j < P; j++) { const v = (n * P + j) * 2; for (const o of [0, 1]) { info[(v + o) * 3 + 1] = o * 2 - 1; col.set(src[k].color, (v + o) * 3); } if (j < P - 1) idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); }
  }
  const A = { position: pos, tan, info, col }; for (const k in A) geo.setAttribute(k, new THREE.BufferAttribute(A[k], 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { range: { value: 2850 } },
    vertexShader: `attribute vec3 tan, info, col; uniform float range; varying float a, s; varying vec3 c;
      void main(){ vec4 m = modelViewMatrix*vec4(position,1.); float d = length(m.xyz); vec3 t = mat3(modelViewMatrix)*tan, o = cross(t, m.xyz/max(d,.01)); float l = length(o); o = l > .001 ? o/l : vec3(0,1,0);
        m.xyz += o*info.y*max(info.z, d*.0022); c = col; s = info.y; a = info.x*smoothstep(4.,26.,d)*(1.-smoothstep(range*.35, range, d / (col.r > col.b ? ${FARTHER.toFixed(1)} : 1.))); gl_Position = projectionMatrix*m; }`,
    fragmentShader: 'varying float a, s; varying vec3 c; void main(){ float e = 1.-s*s; gl_FragColor = vec4(c*(.8+.5*e), a*e*e); }' });
  const ribbons = new THREE.Mesh(geo, mat); ribbons.frustumCulled = false; ribbons.renderOrder = 3; scene.add(ribbons);

  const w = V(), n = V(), h = V();
  function birth(s) { const q = src[s.k].shape, r = random() * 7; s.age = 0; s.free = 0; h.set(q.x + cos(r) * 9, q.y + src[s.k].top + random() * 5, q.z + sin(r) * 9); s.pts.forEach(p => p.copy(h)); s.hold = 0; s.dx = (random() - .5) * 26; s.dz = (random() - .5) * 26; s.dy = random() * 8 - 1; s.w = .7 + random() * .9; }
  function move(dt, t) {
    for (const s of strands) {
      if (src[s.k].remote) continue; if (src[s.k].gone && (s.wait > 0 || s.age > LIFE - dt)) { s.wait = 1 + random() * LIFE; s.age = 0; s.quiet = true; continue; } s.quiet = false;
      if (s.wait > 0) { if ((s.wait -= dt) > 0) continue; birth(s); }
      s.age += dt; if (s.age > LIFE) birth(s);
      if ((s.hold += dt) >= GAP) { s.hold = 0; const last = s.pts.pop(); last.copy(s.pts[0]); s.pts.unshift(last); }
      const p = s.pts[0], a = s.ph + s.age, calm = inHouse(p) ? .4 : 1, curl = min(1, s.age / 3) * 26 * calm; let left = dt, n0 = 0;
      while (left > 1e-4 && n0++ < 9) {
        flow(p, t, w, .32); w.x += s.dx * calm + curl * sin(a * 1.7 + p.z * .01); w.z += s.dz * calm + curl * cos(a * 1.3 + p.x * .01); w.y += s.dy * calm + curl * .45 * sin(a * 2.1);
        const v = w.length(); if (s.free > 26 + v * left) { p.addScaledVector(w, left); s.free -= v * left; break; }   // nothing near enough to matter
        const d = dist(p); s.free = d;
        if (d < 26) { normal(p, 8, n, 1); const into = w.dot(n); if (into < 0) { w.addScaledVector(n, -into * (1 - smooth(6, 26, d) * .6)); if (abs(n.y) < .6 && (calm === 1 || p.y < 480)) w.y += .75 * v * clamp(-into / (v + 1)); } if (d < 7) w.addScaledVector(n, (7 - d) * 5); } // slide round and over obstacles
        const st = min(left, max(d * .8, 5) / max(w.length(), 1)); p.addScaledVector(w, st); left -= st;
      }
    }
  }
  function write() {
    strands.forEach((s, i) => { const f = s.wait > 0 || s.quiet || src[s.k].remote ? 0 : smooth(0, .6, s.age) * (1 - smooth(LIFE * .6, LIFE, s.age)) * .62 / (1 + s.age * .025);
      for (let j = 0; j < P; j++) { const p = s.pts[j], a = s.pts[max(0, j - 1)], b = s.pts[min(P - 1, j + 1)], v = (i * P + j) * 6, al = f * sin(PI * (j + .4) / P), wd = s.w * (1 + min(s.age, 14) * .34);
        for (const o of [0, 3]) { pos[v + o] = p.x; pos[v + o + 1] = p.y; pos[v + o + 2] = p.z; tan[v + o] = a.x - b.x; tan[v + o + 1] = a.y - b.y; tan[v + o + 2] = a.z - b.z; info[v + o] = al; info[v + o + 2] = wd; } } });
    for (const k of ['position', 'tan', 'info']) geo.attributes[k].needsUpdate = true; mat.uniforms.range.value = T.range;
  }

  // ---------- pollen, so that the breeze shows when there is nothing to smell ----------
  const DN = 110, B = 190, dp = new Float32Array(DN * 3).map(() => (random() - .5) * 2 * B), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3).setUsage(THREE.DynamicDrawUsage));
  const pollen = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xfffbe0, size: 1.1, transparent: true, opacity: .55, depthWrite: false })); pollen.frustumCulled = false; scene.add(pollen);
  const wrap = (x, c) => x - c > B ? x - 2 * B : x - c < -B ? x + 2 * B : x;
  function drift(dt, t, at) { for (let i = 0; i < DN; i++) { const j = i * 3; h.set(dp[j], dp[j + 1], dp[j + 2]); if (abs(h.x - at.x) > 3 * B || abs(h.y - at.y) > 3 * B || abs(h.z - at.z) > 3 * B) h.set(at.x + (random() - .5) * 2 * B, at.y + (random() - .5) * 2 * B, at.z + (random() - .5) * 2 * B); flow(h, t, w); if (inHouse(h)) w.multiplyScalar(.12); dp[j] = wrap(h.x + (w.x + 9 * sin(t * 2 + i)) * dt, at.x); dp[j + 1] = wrap(h.y + (w.y + 9 * cos(t * 1.7 + i * 2)) * dt, at.y); dp[j + 2] = wrap(h.z + w.z * dt, at.z); } dg.attributes.position.needsUpdate = true; }

  // ---------- hiding and finding ----------
  const S = { smell: [0, 0], shelter: 1, wind: V(), force: 0 };
  function begin(w, t) { // scatter everything over a new neighbourhood
    world = w; for (const s of src) s.spot = null;
    // one poop on your side of the street, one across it
    const lure = w.marks.find(m => m.type === 'pudding'); src.forEach((s, i) => { s.remote = false; if (s.kind === 'bait') { if (lure) settleAt(s, { p: lure.p.clone() }); else s.gone = 1e9; } else settleAt(s, s.kind === 'poop' ? pick('poop', (random() * 2 | 0) + 2 * (i - SUGAR), 2500) : pick(s.kind, i % w.lots)); }); prime(t);
  }
  function prime(t) {
    strands.forEach((s, i) => { s.wait = (i % N) / N * LIFE + .001; });
    for (let q = LIFE; q > 0;) { const st = q > 2 ? .25 : GAP; move(st, t - q); q -= st; }   // play the last half minute so that the trails are already there
    refreshShadows(); write();
  }
  const back = V();
  function update(dt, t, fly) {
    weather.update(dt); for (const s of src) if (s.gone && s.kind !== 'bait' && (s.gone -= dt) <= 0) { settleAt(s, pick(s.kind)); refreshShadows(); }
    for (const s of src) if (s.spot) s.remote = s.spot.p.distanceTo(fly) > (s.kind === 'poop' ? 9500 : 6200); move(dt, t); write(); drift(dt, t, fly);
    const indoors = inHouse(fly); wind(fly, t, S.wind).multiplyScalar(indoors ? 0 : level()); const sp = S.wind.length(); // calm air behind walls and close to surfaces
    if (sp > 1) { const cover = trace(fly, back.copy(S.wind).multiplyScalar(-1 / sp), 220, 1); S.shelter += ((.3 + .7 * smooth(20, 220, cover)) * (.45 + .55 * smooth(3, 70, dist(fly))) - S.shelter) * (1 - exp(-6 * dt)); }
    S.wind.multiplyScalar(S.shelter); S.force = indoors ? 0 : level() * S.shelter; if (indoors) { const v = api.blow?.(fly, S.wind, true) ?? 0; S.force = v / 95; }
    const best = [1e9, 1e9]; for (const s of strands) if (!(s.wait > 0)) for (let j = 0; j < P; j += 3) best[src[s.k].kind === 'poop' ? 1 : 0] = min(best[src[s.k].kind === 'poop' ? 1 : 0], s.pts[j].distanceToSquared(fly));
    for (const k of [0, 1]) S.smell[k] += (1 - smooth(15, 110, Math.sqrt(best[k])) - S.smell[k]) * (1 - exp(-6 * dt));
  }
  return Object.assign(api, { S, src, strands, begin, prime, eat, settleAt, update, weather });
}
