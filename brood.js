// Eggs, maggots and the brown capsule the next fly breaks out of. A clutch belongs to one poop.
import * as THREE from 'three';
import { dist, normal } from './world.js';
const { sin, cos, max, min, PI, random } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x));
export const HATCH = 30, GROW = 45, MOST = 30;     // seconds as an egg, seconds to full size, eggs per clutch

export function createBrood(scene) {
  const EGGS = 180, BODY = 9, clutches = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = V(0, 1, 0), Z = V(0, 0, 1), a = V(), b = V(), n = V(), side = V(), C = new THREE.Color();
  const pool = (geo, mat, count) => { const m = new THREE.InstancedMesh(geo, mat, count); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; };
  const eggs = pool(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshPhysicalMaterial({ color: 0xfbf6e6, roughness: .35, clearcoat: .5 }), EGGS), skin = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .3, clearcoat: .8, clearcoatRoughness: .3 });
  const worms = pool(new THREE.SphereGeometry(1, 12, 9), skin, EGGS * BODY), mouths = pool(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1a0f0a, roughness: .3 }), EGGS);
  // the capsule: a ridged brown barrel lying along +Z with a cap that pops off
  const cap = new THREE.Group(), lid = new THREE.Group(), shell = new THREE.MeshPhysicalMaterial({ color: 0x6b2f12, roughness: .4, clearcoat: .5, side: THREE.DoubleSide });
  const lathe = (from, to) => { const p = []; for (let i = 0; i <= 22; i++) { const u = from + (to - from) * i / 22, r = 2.05 * Math.pow(max(0, 1 - Math.pow(Math.abs(u), 3)), .5) * (1 + .035 * sin(u * 34)); p.push(new THREE.Vector2(max(.001, r), u * 4.6)); } const g = new THREE.LatheGeometry(p, 24); g.rotateX(PI / 2); return g; };
  cap.add(new THREE.Mesh(lathe(-1, .55), shell)); lid.add(new THREE.Mesh(lathe(.55, 1), shell)); cap.add(lid); cap.visible = false; scene.add(cap);

  function lay(source, at, up) {
    let c = clutches.get(source); if (!c) clutches.set(source, c = { source, list: [] }); if (c.list.length >= MOST) return false;
    const p = at.clone().add(a.set(random() - .5, random() - .5, random() - .5).multiplyScalar(1.5)); for (let i = 0; i < 3; i++) { const d = dist(p); normal(p, 0, n); p.addScaledVector(n, -d + .15); }
    const dir = V(random() - .5, random() - .5, random() - .5); dir.addScaledVector(n, -dir.dot(n)).normalize(); c.list.push({ p, n: n.clone(), dir, age: 0, s: random() * 90, k: .85 + random() * .3 }); return true;
  }
  const ready = c => c.list.some(e => e.age > HATCH);
  const nearest = p => { let best = null, far = 1e9; for (const c of clutches.values()) if (ready(c)) { const d = c.list[0].p.distanceTo(p); if (d < far) { far = d; best = c; } } return best; };
  const waiting = () => [...clutches.values()].reduce((s, c) => s + c.list.length, 0);
  const lives = () => [...clutches.values()].filter(c => c.list.length).map(ready).sort((i, j) => j - i);
  let clock = 0;
  function update(dt, eye) {
    clock += dt; let ne = 0, nw = 0, nm = 0;
    for (const c of clutches.values()) { const close = c.list.length && c.list[0].p.distanceTo(eye) < 1200;
      for (const e of c.list) {
        e.age += dt; if (!close) continue;
        if (e.age < HATCH) { const w = e.age > HATCH - 4 ? .12 * sin(clock * 22 + e.s) : 0; q.setFromUnitVectors(UP, e.dir); eggs.setMatrixAt(ne++, M.compose(a.copy(e.p).addScaledVector(e.n, .05 + max(0, w)), q, b.set(.17, .56 * min(1, .3 + e.age * 3), .17))); continue; }
        const len = 1.2 + 4.2 * e.k * clamp((e.age - HATCH) / GROW), r = len * .105;
        for (const o of c.list) if (o !== e) { a.copy(e.p).sub(o.p); const l = a.length(); if (l < len * .62 && l > .01) e.p.addScaledVector(a, dt * .9 * (len * .62 - l) / l); } // elbow room
        // squirm about, staying on the surface
        e.dir.applyAxisAngle(e.n, (sin(clock * .7 + e.s) + sin(clock * 1.9 + e.s * 2)) * .9 * dt); e.p.addScaledVector(e.dir, dt * len * .16 * (1 + sin(clock * 4 + e.s)));
        const d = dist(e.p); normal(e.p, 1, n); e.p.addScaledVector(n, -(d - r * .35)); e.n.lerp(n, .3).normalize(); e.dir.addScaledVector(e.n, -e.dir.dot(e.n)).normalize(); side.crossVectors(e.n, e.dir);
        for (let j = 0; j < BODY; j++) { const u = j / (BODY - 1), beat = sin(clock * 5 + e.s - j * 1.1), R = r * [.85, 1.02, 1.1, 1.12, 1.08, .98, .84, .66, .42][j] * (1 + .07 * beat);
          a.copy(e.p).addScaledVector(e.dir, (u - .5) * len * (.86 + .07 * sin(clock * 5 + e.s))).addScaledVector(side, len * .1 * sin(clock * 3.3 + e.s + j * .68)).addScaledVector(e.n, r * .3 * max(0, beat) + (j === 8 ? r * .5 * max(0, sin(clock * 1.7 + e.s)) : 0));
          q.setFromUnitVectors(Z, e.dir); worms.setMatrixAt(nw, M.compose(a, q, b.set(R, R, len * .145))); worms.setColorAt(nw++, C.setRGB(.84 - .05 * u, .74 - .16 * (j === 3 || j === 4), .52 - .2 * (j === 3 || j === 4)));
          if (j === 8) mouths.setMatrixAt(nm++, M.compose(a.addScaledVector(e.dir, len * .07), q, b.set(R * .3, R * .3, R * .5))); }
      } }
    eggs.count = ne; worms.count = nw; mouths.count = nm; for (const m of [eggs, worms, mouths]) m.instanceMatrix.needsUpdate = true; if (worms.instanceColor) worms.instanceColor.needsUpdate = true;
  }
  return { lay, lives, nearest, ready, waiting, update, clutches, cap, lid, use: c => clutches.delete(c.source), clear: () => { clutches.clear(); cap.visible = false; } };
}
