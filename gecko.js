// Geckos. They live on walls and ceilings, freeze when you look busy flying, and creep up on anything that sits still.
import * as THREE from 'three';
import { dist, normal, trace, nearest, clear, lotAt, YARDZ } from './world.js';
const { sin, cos, max, min, abs, hypot, PI, random, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x)), ease = (r, dt) => 1 - exp(-r * dt), mix = (a, b, t) => a + (b - a) * t, UP = V(0, 1, 0);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const HUNT = { see: 430, dash: 270, burst: [.14, .3], freeze: [.3, 1], stroll: 210, reach: 66, warn: .62, bite: 24, sulk: 5, stunned: 14 }; // distances, speeds, and the warning you get before it strikes
const LONG = 118, STEP = 3, RINGS = 34, SEGS = 14, SHAPE = [[0, .6], [.025, 4.6], [.07, 7.6], [.13, 8.7], [.18, 7], [.215, 6], [.28, 8], [.38, 10.4], [.48, 10], [.56, 7.6], [.62, 5.4], [.7, 5.6], [.82, 4], [.93, 1.9], [1, .3]];
const fat = u => { let i = 1; while (i < SHAPE.length - 1 && SHAPE[i][0] < u) i++; const [a, p] = SHAPE[i - 1], [b, q] = SHAPE[i]; return mix(p, q, smooth(a, b, u)); };

export function createGeckos(scene, g) {
  const { S, fx, api } = g, all = [], a = V(), b = V(), c = V(), n = V(), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  const std = (color, roughness = .6, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, ...o }), iris = std(0xe8b83a, .12, { clearcoat: 1 }), slit = std(0x050403, .1, { clearcoat: 1 }), pink = std(0xf08a90, .25, { clearcoat: 1 });
  const rod = new THREE.CylinderGeometry(1, 1, 1, 10), ball = new THREE.SphereGeometry(1, 18, 12);
  function make() {
    const G = { grp: new THREE.Group(), p: V(), f: V(0, 1, 0), n: V(1, 0, 0), trail: [], state: 'rest', t: 0, wait: random() * 8, gait: 0, speed: 0, lunge: 0, look: V(), tail: 0, lick: 0, feet: [], body: null, down: 0 };
    const geo = new THREE.BufferGeometry(), N = (RINGS + 1) * (SEGS + 1), idx = [], col = new Float32Array(N * 3), tone = [[.3, .17, .075], [.36, .23, .11], [.22, .19, .1]][random() * 3 | 0]; for (const k of ['position', 'normal']) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEGS; j++) { const u = i / RINGS, y = sin(j / SEGS * 2 * PI), k = i * (SEGS + 1) + j, band = smooth(.1, .7, sin(u * 44 + 1.2 * cos(j / SEGS * 4 * PI))) * smooth(-.1, .4, y), spot = (abs(sin(i * 12.99 + j * 78.2) * 43758.5) % 1) * .05, belly = smooth(.05, -.5, y); for (let m = 0; m < 3; m++) col[k * 3 + m] = mix(tone[m] * (1 - .55 * band) + spot, [.6, .47, .32][m], belly); if (i < RINGS && j < SEGS) { const A = k, B = k + SEGS + 1; idx.push(A, A + 1, B, A + 1, B + 1, B); } }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); const skin = std(0xffffff, .62, { vertexColors: true, clearcoat: .15, side: THREE.DoubleSide }), limb = std(new THREE.Color(...tone).multiplyScalar(.9), .65); G.body = new THREE.Mesh(geo, skin); G.body.frustumCulled = false; G.grp.add(G.body);
    G.eyes = [-1, 1].map(s => { const e = new THREE.Group(); e.add(new THREE.Mesh(ball, iris)); const p = new THREE.Mesh(ball, slit); p.scale.set(.5, .9, .24); p.position.x = s * .62; e.add(p); e.scale.setScalar(2.9); G.grp.add(e); return { e, s }; });
    G.tongue = new THREE.Mesh(rod, pink); G.grp.add(G.tongue);
    for (const [u, k, ahead] of [[.27, 1, 10], [.27, -1, 10], [.55, 1, -8], [.55, -1, -8]]) { const L = { u, k, ahead, at: V(), from: V(), to: V(), t: 1, up: new THREE.Mesh(rod, limb), low: new THREE.Mesh(rod, limb), foot: new THREE.Group() }; for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(rod, limb), w = (i - 2) * .52, x = sin(w) * 3, z = cos(w) * 3; t.scale.set(.5, 4.4, .5); t.position.set(x * .75, .5, z * .75); t.quaternion.setFromUnitVectors(UP, V(sin(w), 0, cos(w))); L.foot.add(t); const d = new THREE.Mesh(ball, limb); d.scale.set(1.15, .4, 1.15); d.position.set(x * 1.55, .35, z * 1.55); L.foot.add(d); } G.grp.add(L.up, L.low, L.foot); G.feet.push(L); }
    scene.add(G.grp); all.push(G); return G;
  }
  for (let i = 0; i < 5; i++) make();

  // ---------- walking on anything ----------
  const barred = (s, lawn) => (s?.name === 'lawn' && !lawn) || s?.cord || ['bigleaf', 'butt', 'sugar', 'poop', 'water', 'fruit'].includes(s?.kind);
  function stick(p, m) { for (let i = 0; i < 3; i++) { const d = dist(p, 8); normal(p, 8, m, .6); p.addScaledVector(m, clamp(.4 - d, -5, 5)); } }
  function advance(G, far, lawn) { // move along the surface; false if the way is no good for a gecko
    while (far > 0) { const s = min(1.5, far); far -= s; a.copy(G.p).addScaledVector(G.f, s); stick(a, b); dist(a); if (barred(nearest(), lawn) || a.y > 1300) return false; q.setFromUnitVectors(G.n, b); G.f.applyQuaternion(q).addScaledVector(b, -c.copy(G.f).dot(b)).normalize(); G.n.copy(b); G.p.copy(a); G.gone = (G.gone ?? 0) + s; if (G.gone >= STEP) { G.gone = 0; G.trail.unshift({ p: G.p.clone(), n: G.n.clone() }); if (G.trail.length > LONG / STEP + 4) G.trail.pop(); } } return true;
  }
  function steer(G, goal, rate, dt) { a.copy(goal).sub(G.p); a.addScaledVector(G.n, -a.dot(G.n)); if (a.lengthSq() < 1) return; a.normalize(); const ang = Math.atan2(b.crossVectors(G.f, a).dot(G.n), G.f.dot(a)); G.f.applyAxisAngle(G.n, clamp(ang, -rate * dt, rate * dt)); }
  function settle(G, p) { G.p.copy(p); stick(G.p, G.n); G.f.set(random() - .5, random() - .5, random() - .5); G.f.addScaledVector(G.n, -G.f.dot(G.n)).normalize(); G.trail = [{ p: G.p.clone(), n: G.n.clone() }]; G.gone = 0; let tries = 0; while (G.trail.length < LONG / STEP + 3 && tries++ < 60) if (!advance(G, STEP * 2, G.lawnOK)) G.f.applyAxisAngle(G.n, 1.9); while (G.trail.length < LONG / STEP + 3) G.trail.push(G.trail[G.trail.length - 1]); for (const L of G.feet) L.t = 9; Object.assign(G, { state: 'rest', t: 0, wait: 3 + random() * 9, lunge: 0, speed: 0 }); G.grp.position.set(0, 0, 0); G.grp.quaternion.identity(); G.home = G.p.clone(); }
  function begin(w) { // one inside each house, one out in the open
    all.forEach((G, i) => { G.lawnOK = false; for (let t = 0; t < 40; t++) { const h = w.houses[i % w.houses.length], from = V(), d = V(random() - .5, i < 4 ? (random() - .4) * .8 : 0, random() - .5).normalize(); if (i < 4) { const r = h.rooms[random() * h.rooms.length | 0]; from.set(h.cx + h.flip * (r.x0 + r.x1) / 2, 650, h.cz + h.flip * (r.z0 + r.z1) / 2); } else { const c = lotAt(random() * w.lots | 0); from.set(c.x, 420, c.z + (random() - .5) * YARDZ); } if (dist(from) < 40) continue; const l = trace(from, d, 2600, 2); if (l > 2590) continue; a.copy(from).addScaledVector(d, l); dist(a); if (barred(nearest()) || a.y < 90 || a.y > 1020) continue; settle(G, a.clone()); break; } if (!G.trail.length) settle(G, V(lotAt(0).x, 500, lotAt(0).z - YARDZ)); });
  }

  // ---------- minds ----------
  const head = G => c.copy(G.p).addScaledVector(G.n, 6), sees = G => { const h = head(G).clone(), d = V().copy(S.p).sub(h), l = d.length(); return l < HUNT.see && clear(() => trace(h, d.divideScalar(l), l - 3, 1.2)) >= l - 3.1; };
  function think(G, dt) {
    G.t += dt; const far = G.p.distanceTo(S.p), perched = S.mode === 'ground', alive = S.mode !== 'dead', masked = S.gear.case > 0; G.look.copy(S.p);
    if (G.state === 'down') return tumble(G, dt);
    if (['stalk', 'coil'].includes(G.state) && (!alive || masked)) { G.state = 'rest'; G.t = 0; G.wait = 6; G.nod = masked ? 1.6 : 0; G.lunge = 0; }                                 // "good afternoon"
    let speed = 0;
    if (G.state === 'rest') { if ((G.wait -= dt) <= 0) { G.state = 'stroll'; G.t = 0; G.wait = 1.5 + random() * 4; G.turn = (random() - .5) * 1.4; }
      if (alive && !masked && perched && far < HUNT.see && !(G.sulk > 0) && (G.peek = (G.peek ?? 0) - dt) <= 0) { G.peek = .4; if (sees(G)) { G.state = 'stalk'; G.t = 0; G.lost = 0; fx.chirp = G.p.clone(); } } }
    // like the real thing: a blur of legs, then stone still
    else if (G.state === 'stroll') { if ((G.beat = (G.beat ?? 0) - dt) <= 0) { G.go = !G.go; G.beat = G.go ? .15 + random() * .3 : .5 + random() * 1.8; if (G.go) G.f.applyAxisAngle(G.n, G.turn * (random() - .3)); } speed = G.go ? HUNT.stroll : 0; if ((G.wait -= dt) <= 0) { G.state = 'rest'; G.wait = 3 + random() * 9; } if (alive && !masked && perched && far < HUNT.see * .8 && !(G.sulk > 0)) G.state = 'rest'; }
    else if (G.state === 'stalk') { if (G.t < dt * 1.5) { G.go = false; G.beat = .5; }
      if ((G.beat -= dt) <= 0) { G.go = !G.go; G.beat = G.go ? HUNT.burst[0] + random() * (HUNT.burst[1] - HUNT.burst[0]) : HUNT.freeze[0] + random() * (HUNT.freeze[1] - HUNT.freeze[0]); } if (G.go && far < HUNT.reach * .8) { G.go = false; G.beat = .3; }
      speed = perched && G.go ? HUNT.dash : 0; steer(G, S.p, G.go ? 9 : 0, dt);
      G.lost = perched && far < HUNT.see * 1.25 ? max(0, G.lost - dt) : G.lost + dt; if (G.lost > 2.5 || G.t > 30) { G.state = 'rest'; G.wait = 4 + random() * 6; }
      if (!G.go && far < HUNT.reach && perched && sees(G)) { G.state = 'coil'; G.t = 0; fx.hiss = G.p.clone(); } }
    else if (G.state === 'coil') { steer(G, S.p, 5, dt); if (G.t < HUNT.warn * .72) G.aim = S.p.clone(); if (G.t > HUNT.warn) { G.state = 'strike'; G.t = 0; G.hit = false; fx.snap = 1; } }
    else if (G.state === 'strike') { G.lunge = G.t < .09 ? G.t / .09 : max(0, 1 - (G.t - .09) / .3); if (!G.hit && G.t < .13 && alive && S.p.distanceTo(G.aim) < HUNT.bite && G.p.distanceTo(G.aim) < HUNT.reach + 30) { G.hit = true; g.life.eaten(G); } if (G.t > .45) { G.state = 'after'; G.t = 0; G.lunge = 0; } }
    else if (G.state === 'after') { const T = G.t - (G.hit ? 0 : .8); G.lick = T > .7 && T < 1.9 ? sin((T - .7) / 1.2 * PI) : 0; if (T > 2.2) { G.state = 'rest'; G.wait = 3 + random() * 4; G.sulk = G.hit ? 25 : HUNT.sulk; G.lick = 0; } }
    else if (G.state === 'flee') { speed = 190; steer(G, G.home, 4, dt); if (G.p.distanceTo(G.home) < 60 || G.t > 14) { G.state = 'rest'; G.wait = 12; G.lawnOK = false; G.sulk = 20; if (nearest()?.name === 'lawn' || G.t > 14) settle(G, G.home.clone()); } }
    G.sulk = max(0, (G.sulk ?? 0) - dt); G.nod = max(0, (G.nod ?? 0) - dt); G.speed += (speed - G.speed) * ease(speed ? 40 : 55, dt); if (G.speed > 1 && !advance(G, G.speed * dt, G.lawnOK)) { G.f.applyAxisAngle(G.n, (G.turn > 0 ? 1 : -1) * (.5 + random())); if (G.state === 'stalk') G.lost += .35; } G.gait += G.speed * dt;
    G.tail += (+(G.state === 'coil') - G.tail) * ease(10, dt);
  }

  // ---------- zapped: stiff as a board, off the wall, on its back ----------
  function stun(G) { if (G.state === 'down') return; G.state = 'down'; G.t = 0; G.lunge = G.lick = 0; G.speed = 0; G.mid = G.trail[(LONG / STEP * .4) | 0].p.clone(); G.at = G.mid.clone(); G.v = G.n.clone().multiplyScalar(130).add(V(0, 60, 0)); G.w = V(random() - .5, random() - .5, random() - .5).normalize(); G.spin = 5; G.q = new THREE.Quaternion(); G.belly = G.n.clone(); shape(G, 0); }
  function tumble(G, dt) { if (!G.flat) { G.v.y -= 850 * dt; G.at.addScaledVector(G.v, dt); G.q.premultiply(q.setFromAxisAngle(G.w, G.spin * dt)); const d = dist(G.at); if (d < 9) { normal(G.at, 0, n); G.at.addScaledVector(n, 9 - d); const into = -G.v.dot(n); if (into > 0) { G.v.addScaledVector(n, into * 1.25).multiplyScalar(.55); if (into > 90) fx.thud = .7; G.spin *= .4; } if (n.y > .4 && G.v.length() < 60) { G.flat = true; G.rest = n.clone(); } } }
    else { b.copy(G.belly).applyQuaternion(G.q); q.setFromUnitVectors(b, c.copy(G.rest).negate()); const k = ease(6, dt); G.q.premultiply(new THREE.Quaternion().slerp(q, k)); }
    const jolt = G.t < 1.4 ? .035 * sin(G.t * 90) : G.t > HUNT.stunned - 1.5 ? .05 * sin(G.t * 40) : 0; G.grp.quaternion.copy(G.q).multiply(q.setFromAxisAngle(UP, jolt)); G.grp.position.copy(a.copy(G.mid).applyQuaternion(G.grp.quaternion).negate()).add(G.at);
    if (G.t > HUNT.stunned) { const at = G.at.clone(), home = G.home; G.flat = false; G.lawnOK = true; settle(G, at); G.home = home; G.state = 'flee'; G.t = 0; } }

  // ---------- the look of it ----------
  function spine(G, u, o) { const s = u * LONG / STEP, i = min(s | 0, G.trail.length - 2), t = s - i, A = i ? G.trail[i - 1] : { p: G.p, n: G.n }, B = G.trail[i]; o.p.copy(A.p).lerp(B.p, t); o.n.copy(A.n).lerp(B.n, t).normalize(); return o; }
  const o1 = { p: V(), n: V() }, fw = V(), sd = V(), pt = V(), prev = V(), rings = [];
  function shape(G, dt) {
    const P = G.body.geometry.attributes.position, Nn = G.body.geometry.attributes.normal, time = S.time, breath = 1 + .03 * sin(time * 3.4); rings.length = 0;
    for (let i = 0; i <= RINGS; i++) { const u = i / RINGS; spine(G, u, o1); rings.push({ p: o1.p.clone(), n: o1.n.clone() }); }
    for (let k = 0; k < 2; k++) for (let i = 1; i < RINGS; i++) rings[i].n.add(rings[i - 1].n).add(rings[i + 1].n).normalize();
    for (let i = 0; i <= RINGS; i++) { const u = i / RINGS, R = rings[i], r = fat(u) * (u > .25 && u < .55 ? breath : 1); fw.copy(rings[max(0, i - 1)].p).sub(rings[min(RINGS, i + 1)].p); if (fw.lengthSq() < .01) fw.copy(G.f); fw.normalize(); if (u < .1) fw.lerp(G.f, .6).normalize(); sd.crossVectors(R.n, fw).normalize();
      const sway = 1.8 * sin(u * 9 - G.gait * .11) * clamp(G.speed / 60) * smooth(.15, .5, u) + (smooth(.62, 1, u) * (G.tail * 9 * sin(time * 22 - u * 9) + 5 * sin(time * .8 + u * 4 + G.home.x))); pt.copy(R.p).addScaledVector(R.n, r * .7 - .3 - G.tail * 1.5 * smooth(.6, .2, u)).addScaledVector(sd, sway); if (u < .3) { const k = (1 - u / .3) ** 1.3; if (G.lunge && G.aim) pt.addScaledVector(a.copy(G.aim).sub(G.p), G.lunge * k * .93); pt.addScaledVector(R.n, (G.nod ? -3 * abs(sin(G.nod * 4)) : 0) * k + (G.state === 'stalk' ? 2 * k : 0)); }
      R.c = pt.clone(); R.s = sd.clone(); R.f = fw.clone(); R.r = r; for (let j = 0; j <= SEGS; j++) { const t = j / SEGS * 2 * PI, x = cos(t), y = sin(t), m = (i * (SEGS + 1) + j) * 3; a.copy(sd).multiplyScalar(x).addScaledVector(R.n, y); P.array[m] = pt.x + sd.x * x * r + R.n.x * y * r * .72; P.array[m + 1] = pt.y + sd.y * x * r + R.n.y * y * r * .72; P.array[m + 2] = pt.z + sd.z * x * r + R.n.z * y * r * .72; Nn.array[m] = a.x; Nn.array[m + 1] = a.y; Nn.array[m + 2] = a.z; } }
    P.needsUpdate = Nn.needsUpdate = true; const H = rings[4], T = rings[0];
    for (const { e, s } of G.eyes) { e.position.copy(H.c).addScaledVector(H.s, s * 6.4).addScaledVector(H.n, 3.6); e.quaternion.setFromRotationMatrix(M.makeBasis(H.s, H.n, H.f)); }
    if (G.lick > .02 || G.lunge > .02) { const to = G.lunge > .02 ? a.copy(T.c).lerp(G.aim, G.lunge * .8) : a.copy(T.c).lerp(b.copy(G.eyes[1].e.position).addScaledVector(H.s, 2.5).addScaledVector(H.n, 1.5), G.lick); bar(G.tongue, T.c, to, 1.3); G.tongue.visible = true; } else G.tongue.visible = false;
    for (const L of G.feet) { const R = rings[Math.round(L.u * RINGS)], hip = b.copy(R.c).addScaledVector(R.s, L.k * R.r * .72).clone(), want = V().copy(R.p).addScaledVector(R.s, L.k * 21).addScaledVector(R.f, L.ahead); if (dt) { if (L.t > 5) { stick(want, n); L.at.copy(want); L.t = 1; } if (L.t >= 1 && L.at.distanceTo(want) > 15) { L.from.copy(L.at); L.to.copy(want).addScaledVector(R.f, 9 * clamp(G.speed / 50)); stick(L.to, n); L.t = 0; } if (L.t < 1) { L.t = min(1, L.t + dt * max(6, G.speed / 7)); L.at.lerpVectors(L.from, L.to, smooth(0, 1, L.t)).addScaledVector(R.n, 4 * sin(L.t * PI)); } }
      const knee = V().copy(hip).lerp(L.at, .5).addScaledVector(R.n, 5.5).addScaledVector(R.s, L.k * 2).addScaledVector(R.f, L.ahead > 0 ? -4 : 4); bar(L.up, hip, knee, 2.7); bar(L.low, knee, L.at, 1.9); L.foot.position.copy(L.at); L.foot.quaternion.setFromRotationMatrix(M.makeBasis(c.crossVectors(R.n, a.copy(R.s).multiplyScalar(L.k).addScaledVector(R.f, L.ahead > 0 ? .7 : -.4).normalize()).normalize(), R.n, V().crossVectors(c, R.n))); }
    G.nose = T.c.clone(); G.top = H.n.clone(); G.side = H.s.clone();
  }
  function bar(m, p, t, r) { const d = pt.copy(t).sub(p), l = max(.01, d.length()); m.position.copy(p).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); m.scale.set(r, l + r * .6, r); }

  function update(dt) { for (const G of all) { const far = G.p.distanceTo(g.camera.position); G.grp.visible = far < 4200; if (far > 3000 && G.state !== 'down') continue; think(G, dt); if (G.state !== 'down' && G.grp.visible) shape(G, dt); } }
  const near = (p, d) => { let best = null; for (const G of all) if (G.state !== 'down') { const l = G.p.distanceTo(p); if (l < d) { d = l; best = G; } } return best; };
  function visit() { // for testing: put one on the surface you are standing on, a little way off
    const G = all[all.length - 1]; G.lawnOK = true; for (let t = 0; t < 14; t++) { G.p.copy(S.p); stick(G.p, G.n); G.f.copy(S.f).applyAxisAngle(G.n, random() * 6); for (let i = 0; i < 90; i++) if (!advance(G, 3, true)) G.f.applyAxisAngle(G.n, .6); const p = G.p.clone(); settle(G, p); if (sees(G)) break; } G.wait = .5; G.sulk = 0; }
  return { all, begin, update, near, stun, visit, HUNT };
}
