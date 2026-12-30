// Ants. They come only when more than one extra life is waiting, take their time, and always leave the last one alone.
import * as THREE from 'three';
import { dist, normal, trace } from './world.js';
const { sin, cos, max, min, PI, random } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x));
export const RAID = { pace: 17, clear: 160, first: [15, 40], again: [50, 110], scared: 150 }; // walking speed, seconds to empty a clutch, seconds before coming, before coming back, after a fright

export function createAnts(scene, g) {
  const { S, brood, items, api } = g, COUNT = 46, GAP = 13, M = new THREE.Matrix4(), one = V(1, 1, 1), time = { value: 0 }, a = V(), b = V(), n = V(), x = V(), q = new THREE.Quaternion();
  const geo = (() => { // one ant, about 4.6 long, facing +Z
    const P = [], N = [], L = [], put = (m, sx, sy, sz, px, py, pz, rot, leg = 0) => { const h = m.toNonIndexed(); h.applyMatrix4(new THREE.Matrix4().compose(V(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), V(sx, sy, sz))); P.push(...h.attributes.position.array); N.push(...h.attributes.normal.array); for (let i = 0; i < h.attributes.position.count; i++) L.push(leg); };
    const s = new THREE.SphereGeometry(1, 10, 7), c = new THREE.CylinderGeometry(.05, .035, 1, 4); put(s, .52, .46, .52, 0, 1.05, 1.75); put(s, .36, .36, .7, 0, 1.05, .75); put(s, .2, .24, .2, 0, 1, -.05); put(s, .62, .58, .95, 0, 1.1, -1.05);
    for (const k of [-1, 1]) { for (const [z, w] of [[1.2, .5], [.75, 0], [.3, -.55]]) { const p = (z === .75 ? 1 : 0) ^ (k > 0 ? 1 : 0) ? 1 : -1; put(c, 1, 1.1, 1, k * .72, 1.2, z + w * .35, [0, 0, k * 1.15], p); put(c, 1, 1.35, 1, k * 1.45, .62, z + w * .9, [w * .5, 0, -k * .32], p); } put(c, .8, 1, .8, k * .35, 1.45, 2.35, [1.05, 0, -k * .5]); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('leg', new THREE.Float32BufferAttribute(L, 1)); return o; })();
  const skin = new THREE.MeshStandardMaterial({ color: 0x2a120a, roughness: .32 }); skin.onBeforeCompile = s => { s.uniforms.antT = time; s.vertexShader = 'attribute float leg; uniform float antT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float out1 = smoothstep(.3, 1.6, abs(position.x)); transformed.z += leg * out1 * .55 * sin(antT * 21. + float(gl_InstanceID) * 1.7); transformed.y += abs(leg) * out1 * .22 * max(0., leg * cos(antT * 21. + float(gl_InstanceID) * 1.7));'); };
  const mesh = new THREE.InstancedMesh(geo, skin, COUNT), load = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.55, 2.6, 4, 8).rotateX(PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xe9d9ab, roughness: .3, clearcoat: .8 }), COUNT), crack = new THREE.Mesh(new THREE.CircleGeometry(5, 14), new THREE.MeshBasicMaterial({ color: 0x0b0705 }));
  for (const m of [mesh, load]) { m.frustumCulled = false; m.count = 0; scene.add(m); } crack.visible = false; scene.add(crack);
  let raid = null, wait = 0;
  const ready = () => [...brood.clutches.values()].filter(c => brood.ready(c)), span = r => r[0] + random() * (r[1] - r[0]);

  function walk(start, c) { // the route from a crack to the clutch, over whatever is in between; null if it gets nowhere
    const goal = c.list[0].p, path = [], p = start.clone(); for (let i = 0; i < 12; i++) { const d = dist(p); if (d < 1.4) break; p.y -= min(8, d); }
    let near = 1e9, at = 0; for (let i = 0; i < 1100; i++) { for (let k = 0; k < 3; k++) { const d = dist(p, 3); normal(p, 3, n); p.addScaledVector(n, clamp(.35 - d, -4, 4)); } path.push({ p: p.clone(), n: n.clone() }); a.copy(goal).sub(p); const l = a.length(); if (l < near - .5) { near = l; at = path.length; } if (l < 5 || path.length - at > 70) break; a.addScaledVector(n, -a.dot(n)); if (a.lengthSq() < .5) a.set(0, 1, 0).addScaledVector(n, -n.y); if (a.lengthSq() < .01) break; p.addScaledVector(a.normalize(), 2.5); }
    path.length = at; return near < 34 && path.length > 24 ? path : null;
  }
  function begin(c) { // find a crack to come out of, then walk the route once to learn it
    const s = c.source.shape, from = V(s.x, s.y + 34, s.z); const doors = [];
    for (let i = 0; i < 28; i++) { const t = i / 28 * 2 * PI + random() * .2, d = V(cos(t), 0, sin(t)); a.copy(from).addScaledVector(d, 50); if (dist(a) < 3) continue; const l = trace(a, d, 1500, 3.2); if (l < 1499 && l > 60) doors.push([Math.abs(l - 700) + random() * 80, a.clone().addScaledVector(d, l)]); }
    doors.sort((p, q) => p[0] - q[0]); let path = null; for (const [, d] of doors.slice(0, 9)) { path = walk(d, c); if (path) break; } if (!path) return false;
    crack.visible = true; crack.position.copy(path[0].p).addScaledVector(path[0].n, .1); crack.quaternion.setFromUnitVectors(V(0, 0, 1), path[0].n);
    raid = { c, path, len: (path.length - 1) * 2.5, leaving: false, bite: 3, every: RAID.clear / max(1, c.list.length), ants: Array.from({ length: COUNT }, (_, i) => ({ s: -i * GAP - random() * 5, dir: 1, side: (random() - .5) * 5, pace: .85 + random() * .3, load: false, flee: 0 })) }; api.say?.('Ants are coming for your maggots', 4000); return true;
  }
  function leave(scare) { if (!raid || raid.leaving) return; raid.leaving = true; wait = scare ? RAID.scared : span(RAID.again); for (const t of raid.ants) { t.dir = -1; if (scare) t.flee = 1; } }
  function update(dt) {
    time.value += dt; const live = ready();
    if (!raid) { if (live.length > 1) { if (!wait) wait = span(RAID.first); if ((wait -= dt) <= 0) { wait = 0; const open = live.filter(c => !items.guards(c.list[0].p)).sort((i, j) => j.list.length - i.list.length); if (!open.some(begin)) wait = 12; } } else wait = max(wait - dt, 0); mesh.count = load.count = 0; crack.visible = false; return; }
    const r = raid, butt = !r.leaving && r.c.list.length ? items.guards(r.c.list[0].p) : null; if (butt) { butt.power -= dt; if (r.ants[0].s > r.len - 150) leave(false); }
    if (!r.leaving && (live.length <= 1 || !brood.clutches.has(r.c.source) || !r.c.list.length)) leave(false);
    r.bite -= dt; let out = 0, nl = 0; const seen = r.path[r.path.length >> 1].p.distanceTo(g.camera.position) < 2600;
    r.ants.forEach((t, i) => {
      t.s += t.dir * dt * RAID.pace * t.pace * (t.flee ? 5 : t.load ? .8 : 1) * (1 + .25 * sin(time.value * 2 + i));
      if (t.dir > 0 && t.s >= r.len - 3) { if (r.leaving) t.dir = -1; else if (r.bite <= 0) { r.bite = r.every; t.load = true; t.dir = -1; const l = r.c.list; l.splice(l.length - 1, 1); if (!l.length) { brood.use(r.c); api.say?.('The ants took a whole clutch', 3500); } } else if (t.s > r.len + 4) t.dir = -1; }
      if (t.dir < 0 && t.s < 0) { t.load = false; if (r.leaving) t.s = -9; else { t.dir = 1; t.s = -2; } }
      if (t.s < 0 && (t.dir < 0 || r.leaving)) out++; if (!seen || t.s < 0) { mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); return; }
      const u = clamp(t.s / 2.5, 0, r.path.length - 1.001), k = u | 0, A = r.path[k], B = r.path[min(k + 1, r.path.length - 1)]; a.copy(A.p).lerp(B.p, u - k); n.copy(A.n).lerp(B.n, u - k).normalize(); b.copy(B.p).sub(A.p); if (b.lengthSq() < 1e-4) b.set(1, 0, 0); b.normalize().multiplyScalar(t.dir); x.crossVectors(n, b).normalize(); b.crossVectors(x, n);
      a.addScaledVector(x, (t.side + 1.3 * sin(t.s * .12 + i)) * (t.flee ? 3 : 1) + t.dir * 1.6).addScaledVector(n, -.25); q.setFromRotationMatrix(M.makeBasis(x, n, b)); mesh.setMatrixAt(i, M.compose(a, q, one)); if (t.load) load.setMatrixAt(nl++, M.compose(a.addScaledVector(n, 2.4).addScaledVector(b, 1.4), q, one));
    });
    mesh.count = COUNT; load.count = nl; mesh.instanceMatrix.needsUpdate = load.instanceMatrix.needsUpdate = true;
    if (r.leaving && out === COUNT) { raid = null; crack.visible = false; }
  }
  const near = (p, far) => { if (!raid || raid.leaving) return null; let best = null, d = far; for (const t of raid.ants) if (t.s > 0) { const w = raid.path[clamp(t.s / 2.5 | 0, 0, raid.path.length - 1)].p, l = w.distanceTo(p); if (l < d) { d = l; best = w; } } return best; };
  return { update, near, scare: () => leave(true), soon: () => { wait = .01; }, clear: () => { raid = null; wait = 0; mesh.count = load.count = 0; crack.visible = false; }, get raid() { return raid; } };
}
