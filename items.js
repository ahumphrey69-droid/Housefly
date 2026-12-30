// Things lying about: gear to wear, small leaves and cigarette butts to carry, and big leaves to bash.
import * as THREE from 'three';
import { movable, dist, normal, inHouse, LOT, YARDZ, lotAt, lotOf } from './world.js';
import { hydrationPack, fannyPack, taserHat, briefcase } from './gear.js';
const { sin, cos, max, min, abs, hypot, PI, random, exp } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x)), ease = (r, dt) => 1 - exp(-r * dt), UP = V(0, 1, 0), Q = () => new THREE.Quaternion();
const SMALL = 26, BUTTS = 14, BIG = 20, AUTUMN = [0xc9541f, 0xe08a1e, 0xb8321f, 0xd9b02c, 0x8a5a2b, 0x9c7a2f];
export const GEAR = { water: ['Hydration pack. Double water', hydrationPack], food: ['Fanny pack. Double food', fannyPack], hat: ['Taser hat. One shot', taserHat], case: ['Briefcase. Nobody looks twice at a professional', briefcase] };
const NAMES = { water: 'hydration pack', food: 'fanny pack', hat: 'taser hat', case: 'briefcase' };
export const SPAWN = { first: [18, 32], every: [35, 70], stay: 15, blink: 3, near: 450, far: 2500, cover: 120 }; // seconds, distances, and how long the briefcase works

export function createItems(scene, g) {
  const { S, C, fly, fx, api, smell } = g, M = new THREE.Matrix4(), E = new THREE.Euler(), a = V(), b = V(), n = V(), q = Q(), one = V(1, 1, 1), col = new THREE.Color();
  const turnShape = (s, r) => { const e = M.makeRotationFromQuaternion(r).elements, h = s.half; s.m = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]; [s.hx, s.hy, s.hz] = [0, 1, 2].map(i => abs(e[i]) * h[0] + abs(e[4 + i]) * h[1] + abs(e[8 + i]) * h[2]); };
  const disc = (R, h) => (x, y, z) => { const p = hypot(x, z) - R, t = abs(y) - h, i = max(p, 0), j = max(t, 0); return Math.sqrt(i * i + j * j) + min(max(p, t), 0); };

  // ---------- shapes ----------
  const leafGeo = (curl, seg, rings) => { // unit maple-ish leaf, lying in XZ; the tips droop by `curl`
    const g = new THREE.RingGeometry(.001, 1, seg, rings), p = g.attributes.position, c = new Float32Array(p.count * 3); g.rotateX(-PI / 2);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = hypot(x, z), t = Math.atan2(x, z), L = abs(cos(t * 2.5)), lobes = .5 + .5 * L ** .75 + .1 * L ** 14 + .035 * L * (abs((t * 25 / PI) % 2) - 1), stem = exp(-(((abs(t) - PI) / .035) ** 2)) * .75, R = r * (lobes + stem * r * r), rib = abs(sin(t * 2.5)), vein = exp(-(((1 - L) / .012) ** 2)) * (1 - r * .5) + .35 * exp(-(((abs((r * 7 + (1 - L) * 5) % 1 - .5) - .5) / .09) ** 2)) * r; void rib;
      p.setXYZ(i, sin(t) * R, -curl * min(1.2, R) ** 2.4 + .035 * (1 - vein) * r * sin(r * 9 + t) - .012 * vein, cos(t) * R); const k = .92 + .4 * vein - .16 * r * r + .1 * sin(t * 9 + r * 13); c.set([k, k, k * .95], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; };
  const buttGeo = () => { const L = 26, pts = [[0, -13], [3.9, -13], [4, -12.4], [4, -2.6], [4.12, -2.5], [4.05, 9], [3.7, 10.4], [3.2, 12], [2.1, 12.8], [0, 13]], g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 18).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3); g.computeVertexNormals();
    for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3; col.set(y < -12.7 ? 0xe9dcc0 : y < -2.5 ? 0xd98a3a : y < 9 ? 0xf3f0e8 : y < 11 ? 0x3a322c : 0x8f8a84); for (const k of [0, 1, 2]) c.set([col.r, col.g, col.b], (i + k) * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); void L; return g; };
  const mat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide }), pool = (geo, m, count) => { const o = new THREE.InstancedMesh(geo, m, count); o.frustumCulled = false; o.receiveShadow = true; scene.add(o); return o; };
  const bigMesh = pool(leafGeo(.085, 120, 8), mat(), BIG), leafMesh = pool(leafGeo(.12, 60, 4), mat(), SMALL), buttMesh = pool(buttGeo(), mat(), BUTTS);
  const soft = document.createElement('canvas'); soft.width = soft.height = 64; { const c = soft.getContext('2d'), r = c.createRadialGradient(32, 32, 12, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }
  const flat = new THREE.PlaneGeometry(2, 2); flat.rotateX(-PI / 2); const shades = pool(flat, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(soft), color: 0x101608, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), BIG + SMALL + BUTTS); shades.renderOrder = 1; shades.receiveShadow = false;

  const things = [], big = [];
  const thing = (type, i, R, mesh, half, f, extra) => { const t = { type, i, R, mesh, p: V(), q: Q(), v: V(), w: V(), n: V(0, 1, 0), awake: false, size: 1, power: 180, ...extra }; if (f) { t.shape = { name: type, kind: type, f, half, x: 0, y: -999, z: 0, hx: 1, hy: 1, hz: 1, grip: .9, item: t }; movable.push(t.shape); } return t; };
  for (let i = 0; i < SMALL; i++) things.push(thing('leaf', i, 11, leafMesh));
  for (let i = 0; i < BUTTS; i++) things.push(thing('butt', i, 4, buttMesh, [4, 13, 4], disc(4, 13)));
  for (let i = 0; i < BIG; i++) { const t = thing('bigleaf', i, 80, bigMesh, [1, 1, 1], (x, y, z) => t.f(x, y, z), { flip: 0, turn: 0, spin: 0, axis: V(1, 0, 0) }); t.shape.grip = 1.1; big.push(t); }

  function sync(t) { // put the solid shape and the drawing where the thing is
    if (t.shape) { t.shape.x = t.p.x; t.shape.y = t.p.y; t.shape.z = t.p.z; turnShape(t.shape, t.q); }
    const s = t.type === 'butt' ? 1 : t.R; t.mesh.setMatrixAt(t.i, M.compose(t.p, t.q, b.setScalar(s))); t.mesh.instanceMatrix.needsUpdate = true;
    const k = (t.type === 'bigleaf' ? 0 : t.type === 'leaf' ? BIG : BIG + SMALL) + t.i, up = clamp(1 - (t.p.y - (t.floor ?? t.p.y)) / 60), z = t === S.carry ? .001 : (t.type === 'butt' ? 10 : t.R * 1.08) * up; a.copy(t.p).addScaledVector(t.n, -((t.type === 'bigleaf' ? 6.8 : t.type === 'butt' ? 3.9 : 1.1) + max(0, t.p.y - (t.floor ?? t.p.y)))); shades.setMatrixAt(k, M.compose(a.addScaledVector(t.n, .12), q.setFromUnitVectors(UP, t.n), b.set(z, z, z))); shades.instanceMatrix.needsUpdate = true;
  }
  function hide(t, on) { if (t.shape) t.shape.off = on; }
  function rest(t, m) { // lie flat on a surface
    t.awake = false; t.v.set(0, 0, 0); t.n.copy(m); t.floor = t.p.y;
    if (t.type === 'leaf') t.q.copy(q.setFromUnitVectors(a.set(0, 1, 0).applyQuaternion(t.q).dot(m) < 0 ? a.set(0, -1, 0) : a.set(0, 1, 0), m)).multiply(Q().setFromAxisAngle(UP, t.yaw ?? 0));
    else { a.set(0, 1, 0).applyQuaternion(t.q); a.addScaledVector(m, -a.dot(m)); if (a.lengthSq() < .01) a.set(1, 0, 0); t.q.setFromUnitVectors(UP, a.normalize()); }
    hide(t, false); sync(t);
  }
  const sit = t => t.type === 'butt' ? 4 : 1.3;
  function drop(t, v) { t.awake = true; t.v.copy(v); t.w.set(random() - .5, random() - .5, random() - .5).multiplyScalar(5); t.yaw = random() * 6; hide(t, true); }
  function fall(t, dt) { // simple physics: gravity, air, bounce, slide
    hide(t, true); const leaf = t.type === 'leaf', r = sit(t); t.v.y -= (leaf ? 330 : 950) * dt; if (leaf) { t.v.multiplyScalar(exp(-2.6 * dt)); t.v.addScaledVector(smell.S.wind, dt * 1.6); t.v.x += 90 * sin(S.time * 5 + t.i) * dt; t.v.z += 90 * cos(S.time * 4.2 + t.i) * dt; }
    let left = t.v.length() * dt, k = 0, hit = false; while (left > 1e-4 && k++ < 12) { const l = t.v.length(), s = min(left, max(dist(t.p) - r, .8)); left -= s; t.p.addScaledVector(t.v, s / max(l, .01)); const d = dist(t.p); if (d < r) { normal(t.p, 0, n); t.p.addScaledVector(n, r - d + .01); const into = -t.v.dot(n); if (into > 0) { t.v.addScaledVector(n, into * (leaf ? 1.02 : 1.35)); t.v.multiplyScalar(leaf ? .75 : .8); if (into > 70 && !leaf) fx.tap = clamp(into / 600, .1); } hit = true; } }
    if (hit) t.w.multiplyScalar(exp(-9 * dt)); if (t.w.lengthSq() > 1e-4) t.q.premultiply(q.setFromAxisAngle(a.copy(t.w).normalize(), t.w.length() * dt)).normalize();
    if (hit && t.v.length() < 26 && n.y > .3) return rest(t, n.clone()); if (t.p.y < -20) { t.p.y = r; return rest(t, V(0, 1, 0)); } t.floor = t.p.y - max(0, dist(t.p) - r); sync(t);
  }

  // ---------- big leaves: too heavy to lift, light enough to shove ----------
  const HIGH = 7;
  function bash(t, v, at) { const sp = v.length(), hard = clamp(sp / 750, 0, 2); t.awake = true; t.v.x += v.x * .3; t.v.z += v.z * .3; t.v.y = max(t.v.y, 60 + 90 * hard); a.copy(at).sub(t.p); t.spin += clamp((a.z * v.x - a.x * v.z) / (t.R * 420), -3, 3); if (sp > 900) { t.turn = (random() < .5 ? 1 : -1) * (5 + random() * 3); t.v.y += 90; } else t.turn += (random() - .5) * 2.2; t.axis.set(-v.z, 0, v.x); if (t.axis.lengthSq() < 1) t.axis.set(1, 0, 0); t.axis.normalize(); fx.rustle = .4 + .4 * hard; }
  function pose(t) { t.q.setFromAxisAngle(t.axis, t.flip).multiply(q.setFromAxisAngle(UP, t.yaw)); }
  function slide(t, dt) {
    const held = S.mode === 'ground' && S.under === t; if (held) { t.awake = false; t.v.set(0, 0, 0); return; }                       // your weight pins it down
    t.shape.off = true; t.v.y -= 420 * dt; t.v.multiplyScalar(exp(-1.5 * dt)); const step = t.v.length() * dt, parts = 1 + (step / 10 | 0); let low = false;
    for (let i = 0; i < parts; i++) { t.p.addScaledVector(t.v, dt / parts); const d = dist(t.p); normal(t.p, 0, n); if (n.y > .6 && d < HIGH) { t.p.addScaledVector(n, HIGH - d); if (t.v.y < 0) t.v.y *= -.12; low = true; } else if (n.y <= .6 && d < t.R * .55) { t.p.addScaledVector(n, min(6, t.R * .55 - d)); const into = t.v.dot(n); if (into < 0) t.v.addScaledVector(n, -into * 1.2); } }
    if (low) { t.v.x *= exp(-4.5 * dt); t.v.z *= exp(-4.5 * dt); t.spin *= exp(-4 * dt); } t.yaw += t.spin * dt; t.flip += t.turn * dt; const flat = Math.round(t.flip / PI) * PI, lift = t.p.y - dist(t.p); void lift; if (low || abs(t.turn) < .5) { t.turn *= exp(-6 * dt); t.flip += (flat - t.flip) * ease(low ? 9 : 2, dt); }
    t.shape.off = false; t.floor = t.p.y; pose(t); if (low && hypot(t.v.x, t.v.z) < 5 && abs(t.flip - flat) < .03) { t.awake = false; t.flip = flat; t.spin = t.turn = 0; pose(t); } sync(t);
  }

  // ---------- gear: one thing at a time turns up near you, and does not wait long ----------
  const worn = { water: hydrationPack(1), food: fannyPack(), hat: taserHat(), case: briefcase() }; worn.food.position.z = .62; worn.hat.position.set(0, .7, .34); worn.hat.rotation.x = -.1; fly.parts.body.add(worn.water); fly.parts.abd.add(worn.food); fly.parts.head.add(worn.hat); fly.root.add(worn.case); for (const k in worn) { worn[k].visible = false; worn[k].traverse(o => { o.castShadow = false; }); }
  const paint2 = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); };
  const starTex = paint2(64, 64, c => { c.translate(32, 32); for (const [w, l] of [[3, 31], [2, 18]]) { c.rotate(w === 2 ? PI / 4 : 0); c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { c.rotate(PI / 2); c.beginPath(); c.moveTo(0, -w); c.lineTo(l, 0); c.lineTo(0, w); c.fill(); } } });
  const beamTex = paint2(32, 128, c => { for (let x = 0; x < 32; x++) for (let y = 0; y < 128; y += 2) { c.fillStyle = `rgba(255,255,255,${(1 - ((x - 15.5) / 16) ** 2) ** 3 * (y / 128) ** 1.4})`; c.fillRect(x, y, 1, 2); } });
  const prize = { o: new THREE.Group(), models: {}, kind: null, left: 0, wait: 25, star: new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, color: 0xfff6c0 })), beam: new THREE.Sprite(new THREE.SpriteMaterial({ map: beamTex, transparent: true, depthWrite: false, color: 0xfff0a0, opacity: .55 })) };
  for (const k in GEAR) { const m = GEAR[k][1](); m.scale.setScalar(2.4); m.position.y = { water: 2.6, food: 2.6, hat: .3, case: 5.9 }[k]; m.traverse(x => { x.castShadow = false; }); m.visible = false; prize.o.add(prize.models[k] = m); } prize.beam.center.set(.5, 0); prize.beam.scale.set(16, 190, 1); prize.star.position.y = 10; prize.o.add(prize.star, prize.beam); prize.o.visible = false; scene.add(prize.o);
  const wants = k => k === 'hat' ? S.gear.hat !== 'ready' : !S.gear[k], span = r => r[0] + random() * (r[1] - r[0]);
  function offer(kind) { // put a prize on some surface a few seconds away, on the same side of the walls as the fly
    const l = Object.keys(GEAR).filter(wants); kind ??= l[random() * l.length | 0]; if (!kind) { prize.wait = 20; return; }
    const home = inHouse(S.p), ok = world.spots.filter(s => { const d = s.p.distanceTo(S.p); return s.kinds.includes('s') && d > SPAWN.near && d < (home ? 9999 : SPAWN.far) && inHouse(a.copy(s.p).setY(s.p.y + 20)) === home && !smell.src.some(o => o.spot === s && !o.gone); }).sort((p, q) => p.p.distanceTo(S.p) - q.p.distanceTo(S.p));
    let p = ok.length ? ok[random() * min(ok.length, 9) | 0].p : null; if (!p) { const l = lotOf(S.p); for (let i = 0; i < 12 && !p; i++) { const q = yardPoint(l, 20); if (q && q.distanceTo(S.p) < SPAWN.far) p = q; } } if (!p) { prize.wait = 5; return; }
    prize.kind = kind; prize.left = SPAWN.stay; prize.o.position.copy(p); prize.o.visible = true; for (const k in prize.models) prize.models[k].visible = k === kind; if (kind === 'hat') prize.models.hat.userData.spend(false); fx.chime = p.clone(); api.say?.(`A ${NAMES[kind]} appeared nearby`, 2500);
  }
  function showcase(dt) {
    if (S.mode === 'dead') return; const o = prize.o; if (!o.visible) { if ((prize.wait -= dt) <= 0) offer(); return; }
    prize.left -= dt; const t = prize.left, far = o.position.distanceTo(g.camera.position), on = t > SPAWN.blink || sin((SPAWN.blink - t) ** 1.6 * 9) > -.15, tw = .55 + .45 * sin(S.time * 7); prize.models[prize.kind].visible = on; prize.models[prize.kind].rotation.y += dt * 1.6; prize.models[prize.kind].userData.tick?.(S.time);
    prize.beam.visible = prize.star.visible = on; prize.star.scale.setScalar((4 + far * .035) * tw); prize.beam.scale.set(8 + far * .012, 190 + far * .05, 1); prize.beam.material.opacity = .5 * clamp(far / 90); if (on !== prize.was && t < SPAWN.blink) fx.blip = 1; prize.was = on;
    if (o.position.distanceTo(S.p) < 18 && wants(prize.kind)) { o.visible = false; prize.wait = span(SPAWN.every); wear(prize.kind); } else if (t <= 0) { o.visible = false; prize.wait = span(SPAWN.every); }
  }

  // ---------- things that get dropped for good: they fall, lie there a moment, blink and go ----------
  const litter = [], PAPERS = 16, paper = pool(new THREE.PlaneGeometry(1.5, 2.1), new THREE.MeshStandardMaterial({ color: 0xfbfaf4, side: THREE.DoubleSide, roughness: .8 }), PAPERS), sheets = Array.from({ length: PAPERS }, () => ({ t: 0, p: V(), v: V(), q: Q(), w: V() })); paper.count = 0;
  function toss(kind, p, v, after) { const o = GEAR[kind][1](); if (kind === 'hat' && S.gear.hat === 'spent') o.userData.spend(true); const h = new THREE.Group(); o.position.y = kind === 'case' ? 1.3 : 0; h.add(o); h.position.copy(p); h.traverse(x => { x.castShadow = false; }); scene.add(h); litter.push({ h, o, v: v.clone(), w: V(random() - .5, random() - .5, random() - .5).multiplyScalar(14), t: after ?? 9, kind, open: 0 }); }
  function rubbish(dt) {
    for (const l of [...litter]) { l.t -= dt; const p = l.h.position; if (!l.still) { l.v.y -= 900 * dt; p.addScaledVector(l.v, dt); if (l.w.lengthSq() > .01) l.h.quaternion.premultiply(q.setFromAxisAngle(a.copy(l.w).normalize(), l.w.length() * dt)); const d = dist(p); if (d < 1.4) { normal(p, 0, n); p.addScaledVector(n, 1.4 - d); const into = -l.v.dot(n); if (into > 0) { l.v.addScaledVector(n, into * 1.35).multiplyScalar(.6); l.w.multiplyScalar(.5); if (into > 60) fx.tap = .4; } if (l.v.length() < 25 && n.y > .3) l.still = true; } }
      if (l.kind === 'case') { l.open = min(1.9, l.open + dt * 9); l.o.userData.open(l.open); } l.h.visible = l.t > 3 || sin((3 - l.t) ** 1.6 * 9) > -.15; if (l.t <= 0) { l.h.removeFromParent(); litter.splice(litter.indexOf(l), 1); } }
    let live = 0; for (let i = 0; i < PAPERS; i++) { const s = sheets[i]; if (s.t > 0) { s.t -= dt; live++; s.v.y -= 120 * dt; s.v.multiplyScalar(exp(-2.2 * dt)).addScaledVector(smell.S.wind, dt * 2); s.v.x += 70 * sin(S.time * 6 + i * 2) * dt; s.v.z += 70 * cos(S.time * 5 + i) * dt; if (dist(s.p) > .5) { s.p.addScaledVector(s.v, dt); s.q.premultiply(q.setFromAxisAngle(a.copy(s.w).normalize(), s.w.length() * dt)); } } const k = s.t > 0 ? min(1, s.t) : 0; paper.setMatrixAt(i, M.compose(s.p, s.q, b.set(k, k, k))); } paper.count = live ? PAPERS : 0; paper.instanceMatrix.needsUpdate = true;
  }
  function dropCase() { if (!S.gear.case) return; S.gear.case = 0; worn.case.visible = false; const p = worn.case.getWorldPosition(V()), v = V().copy(S.v).multiplyScalar(.6).add(V(0, 50, 0)); toss('case', p, v, 8); for (const s of sheets) { s.t = 3.5 + random() * 3; s.p.copy(p); s.v.set(random() - .5, .5 + random() * .7, random() - .5).multiplyScalar(170); s.w.set(random() - .5, random() - .5, random() - .5).multiplyScalar(16); s.q.set(random(), random(), random(), random()).normalize(); } fx.unlatch = 1; }
  function luggage(dt) { // the case hangs from one middle foot and swings
    if (!S.gear.case) return; if (S.mode !== 'dead') S.gear.case -= dt; const t = S.gear.case, L = fly.parts.legs.find(l => l.i === 1 && l.s > 0), c = worn.case; c.position.copy(a.set(0, L.c * .97, 0).applyQuaternion(L.tar.quaternion).add(L.tar.position)); const air = S.mode === 'air', sp = clamp(S.v.length() / 900), rattle = t < 10 ? sin(S.time * 70) * .09 * (sin(S.time * 5) > .1) : 0;
    c.rotation.set(air ? .15 + sp * 1.05 + .1 * sin(S.time * 9) : .09 * sin(S.time * 8) * clamp(abs(S.speed) / 60), PI / 2 + rattle, (air ? .12 * sin(S.time * 7) : 0) + rattle); if (rattle && random() < dt * 9) fx.blip = 1; if (t <= 0) { S.gear.case = .001; dropCase(); api.say?.('The briefcase is gone. You are a fly again', 3000); }
  }

  // ---------- crumbs under some of the big leaves ----------
  const CRUMBS = 6, BITS = 7, bits = pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .35 }), CRUMBS * BITS), crumbs = Array.from({ length: CRUMBS }, (_, i) => ({ i, p: V(), left: 0, wait: 0 }));
  function scatter(c) { const free = big.filter(t => !t.awake && !crumbs.some(o => o !== c && o.left > 0 && o.p.distanceTo(t.p) < t.R)); if (!free.length) { c.wait = 20; return; } const t = free[random() * free.length | 0]; c.p.copy(t.p).setY(t.p.y - HIGH); c.left = 1; c.wait = 0; c.lay = Array.from({ length: BITS }, () => [(random() - .5) * 17, (random() - .5) * 17, 1.4 + random() * 2.2, random() * 6]); draw(c); }
  function draw(c) { for (let k = 0; k < BITS; k++) { const [x, z, s, y] = c.lay?.[k] ?? [0, 0, 0, 0], on = k < Math.ceil(c.left * BITS) ? s : 0; bits.setMatrixAt(c.i * BITS + k, M.compose(a.set(c.p.x + x, c.p.y + on / 2, c.p.z + z), q.setFromAxisAngle(UP, y), b.set(on, on, on))); } bits.instanceMatrix.needsUpdate = true; }
  const crumb = p => crumbs.find(c => c.left > 0 && abs(p.y - c.p.y - 2.3) < 5 && hypot(p.x - c.p.x, p.z - c.p.z) < 15), nibble = (c, n) => { c.left = max(0, c.left - n); draw(c); if (!c.left) c.wait = 90; };
  let world = null;
  const yardPoint = (lot, room, tries = 60) => { for (let i = 0; i < tries; i++) { const c = lotAt(lot); a.set(c.x + (random() - .5) * (LOT - 200), 0, c.z + (random() - .5) * (2 * YARDZ - 200)); if (inHouse(b.copy(a).setY(30))) continue; if (dist(b.copy(a).setY(room + 6)) > room && dist(b.copy(a).setY(12)) > 10) return a.clone(); } return null; };
  function strip() { S.gear = { water: false, food: false, hat: null, case: 0 }; S.waterMax = S.foodMax = 1; for (const k in worn) worn[k].visible = false; }
  function wear(kind) { S.gear[kind] = kind === 'hat' ? 'ready' : kind === 'case' ? SPAWN.cover : true; worn[kind].visible = true; if (kind === 'hat') worn.hat.userData.spend(false); if (kind === 'case') worn.case.userData.open(0); if (kind === 'water') { S.waterMax = 2; S.water = min(2, S.water + 1); } if (kind === 'food') { S.foodMax = 2; S.food = min(2, S.food + 1); } fx.wear = 1; api.say?.(GEAR[kind][0], 3500); }

  // ---------- picking up and putting down ----------
  const reach = () => { if (S.mode !== 'ground' || S.carry) return null; if (S.under?.type === 'butt') return S.under; let best = null, far = 1e9; for (const t of things) if (t.type === 'leaf' && !t.awake) { const d = t.p.distanceTo(S.p); if (d < 13 && d < far) { far = d; best = t; } } return best; };
  const hang = V(), hangV = V(), last = V();
  function pick(t) { const old = S.p.clone(); S.carry = t; t.awake = false; hide(t, true); if (S.mode === 'ground') { for (let i = 0; i < 6; i++) g.settle(); C.shift.add(old).sub(S.p); } hang.copy(t.p); last.copy(S.p); hangV.set(0, 0, 0); fx.grab = 1; }
  function release() { const t = S.carry; if (!t) return; S.carry = null; t.p.copy(hang); hide(t, true); const d = dist(t.p); if (d < sit(t) + .5) { normal(t.p, 0, n); t.p.addScaledVector(n, sit(t) + .5 - d); } drop(t, S.mode === 'air' ? V().copy(S.v).multiplyScalar(.85).addScaledVector(hangV, .3) : V().copy(S.n).multiplyScalar(20)); fx.grab = 1; }
  function hold(dt) { const t = S.carry; if (!t) return; const G = S.mode === 'ground'; hang.addScaledVector(b.copy(S.p).sub(last), .9); last.copy(S.p); // travels with the fly, swinging a little behind
    if (G) { b.copy(S.p).addScaledVector(S.f, t.type === 'butt' ? 8 : 9).addScaledVector(S.n, t.type === 'butt' ? 3 : 1.5); hang.lerp(b, ease(26, dt)); hangV.set(0, 0, 0); } else { b.copy(S.p).addScaledVector(UP, -6.2); a.copy(hang); hang.lerp(b, ease(t.type === 'butt' ? 26 : 20, dt)); if (hang.distanceTo(b) > 7) hang.sub(b).setLength(7).add(b); hangV.copy(hang).sub(a).divideScalar(max(dt, .001)); }
    t.p.copy(hang); const lean = clamp((S.p.x - hang.x) / 9, -.7, .7), leanZ = clamp((S.p.z - hang.z) / 9, -.7, .7); if (t.type === 'butt') t.q.copy(g.rig.quaternion).multiply(q.setFromEuler(E.set(0, 0, PI / 2 + .12 * sin(S.time * 6)))); else t.q.setFromEuler(E.set(leanZ + .15 * sin(S.time * 17), S.yaw ?? 0, -lean + .15 * cos(S.time * 14))); t.floor = t.p.y; sync(t); }

  // ---------- each neighbourhood ----------
  function begin(w) {
    world = w; S.carry = null; S.under = null; strip(); for (const t of [...things, ...big]) if (t.shape) t.shape.off = true;
    big.forEach((t, i) => { t.lot = i % w.lots; t.R = 62 + random() * 34; t.f = disc(t.R * .8, .8); t.shape.half = [t.R * .8, .8, t.R * .8]; const p = yardPoint(t.lot, t.R * .8) ?? V(lotAt(t.lot).x, 0, lotAt(t.lot).z); t.p.copy(p).setY(HIGH); t.yaw = random() * 7; t.flip = t.turn = t.spin = 0; t.awake = false; t.v.set(0, 0, 0); t.n.set(0, 1, 0); t.floor = HIGH; pose(t); sync(t); bigMesh.setColorAt(i, col.set(AUTUMN[random() * AUTUMN.length | 0])); });
    things.forEach((t, i) => { const lot = i % w.lots, p = yardPoint(lot, 14) ?? V(lotAt(lot).x, 0, lotAt(lot).z); t.p.copy(p).setY(sit(t)); t.power = 180; if (t.type === 'leaf') { t.R = 9 + random() * 5; leafMesh.setColorAt(t.i, col.set(AUTUMN[random() * AUTUMN.length | 0])); } t.yaw = random() * 6; t.q.setFromEuler(E.set(0, t.yaw, t.type === 'butt' ? PI / 2 : 0)); rest(t, V(0, 1, 0)); });
    for (const t of big) t.shape.off = false; bigMesh.instanceColor.needsUpdate = leafMesh.instanceColor.needsUpdate = true; prize.o.visible = false; prize.wait = span(SPAWN.first); for (const l of litter.splice(0)) l.h.removeFromParent(); for (const s of sheets) s.t = 0; for (const c of crumbs) { c.left = 0; } for (const c of crumbs) scatter(c);
  }
  function update(dt) {
    dist(S.p); S.under = S.mode === 'ground' ? (g.nearest()?.item ?? null) : null;
    for (const t of things) if (t.awake) fall(t, dt);
    const storm = smell.weather.level * g.T.wind > 2; for (const t of big) { if (storm && !t.awake && S.under !== t && random() < dt * .05) { a.copy(smell.S.wind); if (a.lengthSq() > 900) { t.awake = true; t.v.x += a.x * .8; t.v.z += a.z * .8; t.v.y = 70; t.spin += (random() - .5) * 3; } } if (t.awake) slide(t, dt); }
    showcase(dt); rubbish(dt); for (const c of crumbs) if (!c.left && (c.wait -= dt) <= 0) scatter(c);
    if (S.gear.water) worn.water.userData.level(clamp(S.water / 2)); if (S.gear.food) worn.food.userData.swing(.5 * sin(S.time * 9) * clamp(S.v.length() / 700 + abs(S.speed ?? 0) / 200)); if (S.gear.hat) worn.hat.userData.tick(S.time);
  }
  const spend = () => { S.gear.hat = 'spent'; worn.hat.userData.spend(true); };
  const guards = p => things.find(t => t.type === 'butt' && t !== S.carry && t.power > 0 && t.p.distanceTo(p) < 85); // a butt near enough to keep ants off
  return { begin, update, hold, strip, wear, spend, reach, pick, release, bash, guards, things, big, prize, offer, worn, luggage, dropCase, toss, crumb, nibble, crumbs, tip: o => worn.hat.userData.tip(o) };
}
