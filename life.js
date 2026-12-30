// Thirst, hunger, the left mouse button, death, and being born again.
import * as THREE from 'three';
import { dist, normal, trace, nearest, clear } from './world.js';
const { sin, cos, max, min, abs, exp, PI, random, hypot } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => max(a, min(b, x)), ease = (r, dt) => 1 - exp(-r * dt), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, UP = V(0, 1, 0);
export const N = { drink: 4, eat: 5, meals: 2, eggsPerMeal: 18, eggsMost: 24, beat: .42, start: .8 }; // seconds to fill up; meals in a sugar pile; eggs grown per full meal

export function createLife(g) {
  const { S, C, T, K, keys, fly, rig, pose, camera, smell, brood, fx, api, scene } = g, st = fly.state, corpses = [];
  const D = { phase: null, t: 0, v: V(), axis: V(1, 0, 0), spin: 0, n: V(0, 1, 0), f: V(0, 0, 1), eye: V(), at: V(), from: V(), fromAt: V(), sputter: 0 };
  const face = (F, Nn) => { const x = V().crossVectors(Nn, F).normalize(), z = V().crossVectors(x, Nn); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, Nn, z)); };
  let beat = 0, warned = { water: false, food: false };

  function fresh(strength = 0) { S.water = S.food = N.start + (1 - N.start) * strength; S.eggs = 0; S.weak = 0; S.act = null; warned = { water: false, food: false }; Object.assign(st, { stuck: -1, limp: 0, dead: -1, buzz: 0, lay: 0, pale: 0, tuck: 0, wing: 1, balloon: 0, feed: 0 }); D.phase = null; if (D.shape) { D.shape.off = false; D.shape = null; } brood.cap.visible = false; rig.visible = true; g.items?.strip(); }

  // ---------- every frame while alive ----------
  function living(dt) {
    if (S.water > S.waterMax) S.water = S.waterMax; if (S.food > S.foodMax) S.food = S.foodMax; S.water -= dt / T.thirst; S.food -= dt / T.hunger; S.act = null; S.on = null;
    if (S.mode === 'ground') {
      const gap = dist(S.p), bit = g.items.crumb(S.p), s = bit ? { kind: 'crumb', bit } : nearest(); S.on = s?.kind ?? null;
      if (['hot', 'coffee', 'pudding', 'flypaper'].includes(s?.kind)) return fatal(s.kind);
      if (gap > K.h + 4) { g.launch(); return; }                       // whatever it stood on has been eaten
      if (keys.LMB && !S.carry && abs(S.speed) < 8 && abs(S.turn) < .5 && S.slide.lengthSq() === 0 && !S.daze) act(s, dt);
    }
    for (const [k, word] of [['water', 'Thirsty'], ['food', 'Hungry']]) { if (S[k] < .25 && !warned[k]) { warned[k] = true; api.say?.(word, 2500); } if (S[k] > .4) warned[k] = false; }
    S.weak = 1 - smooth(0, .28, min(S.water, S.food));
    if (S.water <= 0 || S.food <= 0) die(S.water <= 0 ? 'thirst' : 'hunger');
  }
  function act(s, dt) {
    if (s?.kind === 'water') { S.act = 'drink'; S.water = min(S.waterMax, S.water + dt / N.drink); }
    else if (s?.kind === 'crumb') { const got = min(dt / N.eat, S.foodMax - S.food); S.act = 'eat'; if (got > 0) { S.food += got; S.eggs = min(N.eggsMost, S.eggs + got * N.eggsPerMeal); g.items.nibble(s.bit, got / .4); } }
    else if (s?.kind === 'sugar' || (s?.kind === 'fruit' && s.left > 0)) {
      S.act = 'eat'; const got = min(dt / N.eat, S.foodMax - S.food); if (got <= 0) return; S.food += got; S.eggs = min(N.eggsMost, S.eggs + got * N.eggsPerMeal);
      if (s.kind === 'sugar') { S.water = max(.02, S.water - got * .12); smell.eat(s.source, got / N.meals); } else { S.water = min(S.waterMax, S.water + got * 1.2); s.left -= got; } // dry sugar costs water, fruit gives it
    } else if (s?.kind === 'poop') {
      if (S.eggs < 1) { S.act = 'rub'; if (!beat) { beat = 4; api.say?.('No eggs to lay yet. Eat first', 2500); } return; }
      S.act = 'lay'; if (st.lay > .85 && (beat -= dt) <= 0) { beat = N.beat; fly.root.updateWorldMatrix(true, true); if (brood.lay(s.source, fly.tail(V()), S.n)) { S.eggs--; fx.egg = 1; S.laid = (S.laid ?? 0) + 1; } else { S.act = 'rub'; } }
    } else S.act = 'rub';
  }
  function show(dt) { // blend the poses that go with it
    if (S.act !== 'lay' && beat > 0) beat = max(0, beat - dt);
    st.feed += (+(S.act === 'eat' || S.act === 'drink') - st.feed) * ease(9, dt); st.lay += (+(S.act === 'lay') - st.lay) * ease(S.act === 'lay' ? 4.5 : 7, dt); st.push = S.act === 'lay' ? 1 - clamp(beat / N.beat) : 0; st.full += ((S.eggs ?? 0) / N.eggsMost - st.full) * ease(2, dt); st.pale = max(0, st.pale - dt / 9);
  }

  // ---------- death ----------
  function die(cause) {
    if (S.mode === 'dead') return; g.items.release(); const hang = S.mode === 'ground' && S.n.y < -.2;
    D.cause = cause; D.t = 0; D.phase = hang ? 'peel' : 'fall'; D.v.copy(S.mode === 'air' ? S.v : S.n).multiplyScalar(S.mode === 'air' ? .5 : 150); if (S.mode === 'ground') D.v.addScaledVector(V(random() - .5, .3, random() - .5), 60);
    if (S.idle) D.v.set(30 * (random() - .5), 40, 30 * (random() - .5)); D.v.clampLength(0, 380); D.axis.set(random() - .5, (random() - .5) * .4, random() - .5).normalize(); D.spin = 7 + random() * 5; D.sputter = .75;
    D.eye.copy(camera.position); D.at.copy(S.p).addScaledVector(V(0, 0, -1).applyQuaternion(camera.quaternion), 5); S.mode = 'dead'; S.act = null; S.idle = false; S.boosting = false; S.dartV.set(0, 0, 0); st.mode = 'stand'; st.dead = -1; st.lay = st.feed = 0; S.reach = st.reach = st.brace = 0; D.q = rig.quaternion.clone(); D.clutch = null; fly.root.scale.set(1, 1, 1); st.glow = 0;
  }
  function falling(dt) {
    D.v.y -= 900 * dt; D.v.multiplyScalar(exp(-.5 * dt)); let left = D.v.length() * dt, n = 0; const r = 1.7;
    while (left > 1e-4 && n++ < 30) { const v = D.v.length(), s = min(left, max(dist(S.p) - r, .5)); left -= s; S.p.addScaledVector(D.v, s / max(v, .01));
      if (dist(S.p) < r) { const m = normal(S.p, 0, V()), hit = -D.v.dot(m); S.p.addScaledVector(m, r - dist(S.p) + .02); if (hit > 0) { D.v.addScaledVector(m, hit * 1.36); D.v.multiplyScalar(.74); D.spin *= .7; if (hit > 45) fx.thud = clamp(hit / 500, .15); if (m.y > .35 && D.v.length() < 75) return lieDown(m); } } }
    D.q.premultiply(new THREE.Quaternion().setFromAxisAngle(D.axis, D.spin * dt)); if (D.t > 9) lieDown(normal(S.p, 0, V()));
  }
  function lieDown(n) { D.phase = 'rest'; D.t = 0; D.n.copy(n); D.f.set(0, 0, 1).applyQuaternion(D.q); D.f.addScaledVector(n, -D.f.dot(n)); if (D.f.lengthSq() < .02) D.f.set(1, 0, .2).addScaledVector(n, -n.x); D.f.normalize(); }
  function leaveBody() { // it stays where it fell
    const c = rig.clone(true), seen = new Map(), drop = []; c.traverse(o => { if (!o.visible || o.isLine) drop.push(o); else if (o.isInstancedMesh && o.count > 250) o.count = o.count * .4 | 0; }); drop.forEach(o => o.removeFromParent()); // bodies get by with less hair
     c.traverse(o => { if (o.material) { if (!seen.has(o.material)) { const m = seen.set(o.material, o.material.clone()).get(o.material); if (m.emissive) m.emissiveIntensity = 0; m.onBeforeCompile = o.material.onBeforeCompile; } o.material = seen.get(o.material); } }); scene.add(c); if (D.phase === 'stuck' && D.where === 'pudding') c.userData.goo = S.p.clone(); corpses.push(c); if (corpses.length > 7) corpses.shift().removeFromParent();
  }
  const REST = 8.3;

  // ---------- birth ----------
  function eaten(G) { // one gulp, no body. Whatever you were wearing does not agree with it
    if (S.mode === 'dead') return; const kinds = ['food', 'hat', 'case', 'water'].filter(k => S.gear[k]), kind = kinds[random() * kinds.length | 0]; die('gecko'); D.phase = 'gulp'; D.t = 0; D.G = G; D.spit = kind; D.sputter = 0; rig.visible = false; corpses.done = true;
  }
  // ---------- places you should not have landed ----------
  function fatal(kind) {
    if (kind === 'hot') { fx.sizzle = 1; g.hazards.smoke(S.p); die('burnt'); return; }
    if (kind === 'coffee') { fx.plop = 1; die('coffee'); D.t = 0; S.p.addScaledVector(S.n, -.6); lieDown(V(0, 1, 0)); return; }
    die('stuck'); D.phase = 'stuck'; D.t = 0; D.sputter = 0; D.where = kind; D.q = face(S.f, S.n); st.goo = kind === 'pudding' ? 0xb8650f : 0xd9a441; st.stuck = 0; fx.plop = 1; D.to = kind === 'flypaper' ? g.hazards.stick(S.p, S.n) : null; if (D.to) { dist(S.p); D.shape = nearest(); if (D.shape?.kind === 'flypaper') D.shape.off = true; else D.shape = null; }
  }
  const STUCK = 11.5, GULP = 3.4;
  function toMaggots() {
    if (!corpses.done) { leaveBody(); corpses.done = true; } rig.visible = false;
    const c = brood.nearest(S.p); D.t = 0; if (!c) { D.phase = 'end'; api.onEnd?.({ cause: D.cause, generation: S.gen, eggs: brood.waiting(), bodies: S.gen }); return; }
    D.phase = 'pan'; D.clutch = c; D.from.copy(D.eye); D.fromAt.copy(D.at); const top = V(c.source.shape.x, c.source.shape.y, c.source.shape.z);
    // the capsule lies on an open, upward-facing bit of the poop, as near the eggs as it can
    const n = V(), p = V(), home = V(), best = { score: -1e9 }; for (let i = 0; i < 60; i++) { const e = c.list[i % c.list.length]; p.copy(e.p); if (i >= c.list.length) p.add(V(random() - .5, random() * .8, random() - .5).multiplyScalar(26)); for (let k = 0; k < 5; k++) { const d = dist(p); normal(p, 1, n); p.addScaledVector(n, -d); if (nearest() !== c.source.shape) break; } if (dist(V().copy(p).addScaledVector(n, 7)) < 6.4 || abs(dist(p)) > .2) continue; const q = n.y * 8 - p.distanceTo(e.p) * .4; if (q > best.score) { best.score = q; home.copy(p); best.n = n.clone(); } }
    if (best.n) { p.copy(home); n.copy(best.n); } else { p.copy(top).setY(top.y + 67); n.set(0, 1, 0); }
    let f = V().crossVectors(UP, n); if (f.lengthSq() < .05) f.set(1, 0, 0); f.addScaledVector(n, -f.dot(n)).normalize(); D.home = p; D.up = n.clone(); D.ahead = f; brood.cap.visible = true; brood.cap.position.copy(p).addScaledVector(n, 1.5); brood.cap.quaternion.copy(face(f, n)); brood.lid.position.set(0, 0, 0); brood.lid.rotation.set(0, 0, 0); D.lidV = V(0, 9, 26);
    // stand the camera where it has a clear view, on the side the new fly will face
    let far = -1; const side = V().crossVectors(f, n), mid = V().copy(p).addScaledVector(n, 5).addScaledVector(UP, 3); D.view = V(); for (const lift of [.35, .7, 1.3]) for (let i = 0; i < 20; i++) { const a = i / 20 * 2 * PI, d = V(cos(a), lift, sin(a)).normalize(), room = clear(() => trace(mid, d, 26, 1.2)), score = min(room, 21) + 4 * d.dot(f) + 3 * abs(d.dot(side)) - lift * 2; if (score > far) { far = score; D.view.copy(mid).addScaledVector(d, min(room, 21)); } }
    D.time = clamp(D.from.distanceTo(D.view) / 1100, 2.4, 5.5); D.arch = min(420, D.from.distanceTo(D.view) * .22);
  }
  function being(dt) { // the capsule rocks, the balloon in its forehead pushes the lid off, and out it comes
    const t = D.t, rock = smooth(0, .4, t) * (1 - smooth(1.5, 2, t)); brood.cap.quaternion.copy(face(D.ahead, D.up)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, .07 * rock * sin(t * 19), .16 * rock * sin(t * 13))));
    if (t > 1.7) { if (!D.popped) { D.popped = true; fx.pop = 1; } if (D.popped !== 'down') { D.lidV.addScaledVector(V(0, -34, 0).applyQuaternion(brood.cap.quaternion.clone().invert()), dt); brood.lid.position.addScaledVector(D.lidV, dt); brood.lid.rotation.x += 7 * dt; brood.cap.updateMatrixWorld(true); if (dist(V(0, 0, 3).applyMatrix4(brood.lid.matrixWorld)) < 1.4) D.popped = 'down'; } }
    st.balloon = smooth(1.5, 1.8, t) * (1 - smooth(4, 4.6, t)) * (.72 + .28 * sin(t * 8)); st.tuck = 1 - smooth(3, 4.2, t); st.wing = smooth(4.4, 6.3, t); st.pale = 1; st.mode = t > 3.1 && t < 4.7 ? 'walk' : (t > 5.2 ? 'rub' : 'stand'); st.speed = 9; st.stride = .8;
    const heave = smooth(1.7, 2.3, t) * .28 + smooth(2.6, 3.1, t) * .3 + smooth(3.4, 4.6, t) * .42; rig.visible = t > 1.65; if (!D.out) { S.n.copy(D.up); S.f.copy(D.ahead); S.p.copy(D.home).addScaledVector(D.up, K.h); D.out = 0; S.slide.set(0, 0, 0); }
    const want = heave * 13; while (D.out < want) { const s = min(.6, want - D.out); D.out += s; S.p.addScaledVector(S.f, s); g.settle(); if (want - D.out < 1e-6) break; }
    if (!D.out) D.out = 1e-6; D.q = face(S.f, S.n); rig.quaternion.slerp(D.q, ease(14, dt)); rig.position.copy(S.p).addScaledVector(D.up, -.75 * (1 - smooth(.3, .8, heave)));
    if (t > 6.6) wake();
  }
  function wake() {
    if (!D.out) { S.n.copy(D.up); S.f.copy(D.ahead); S.p.copy(D.home).addScaledVector(D.up, K.h); for (let i = 0; i < 22; i++) { S.p.addScaledVector(S.f, .6); g.settle(); } }
    const strength = clamp(D.clutch.list.length / 15), pale = st.pale; brood.use(D.clutch); S.gen++; fresh(strength); st.pale = pale || 1; D.out = 0; D.popped = false; corpses.done = false; brood.cap.visible = true; g.resume(D.eye, camera.quaternion); api.onBorn?.(S.gen);
  }
  function skip() { if (D.phase === 'fall' || D.phase === 'peel') return; if (D.phase === 'gulp') { D.t = max(D.t, GULP); return; } if (D.phase === 'stuck') { if (D.t > .6) { st.stuck = 9.5; fly.update(.05); D.t = STUCK; } return; } if (D.phase === 'rest' && D.t > .6) { st.dead = 9; fly.update(.4); D.t = REST; } else if (D.phase === 'pan') D.t = D.time; else if (D.phase === 'birth') { D.t = max(D.t, 6.7); } }

  // ---------- every frame while dead ----------
  function dead(dt) {
    D.t += dt; D.sputter = max(0, D.sputter - dt); const t = D.t; st.limp += (+(D.phase !== 'birth') - st.limp) * ease(8, dt); if (D.phase === 'birth' || D.phase === 'stuck') st.limp = 0;
    if (D.phase === 'gulp') { rig.visible = false; if (D.G.nose) S.p.copy(D.G.nose); if (D.spit && t > 1.7) { g.items.toss(D.spit, V().copy(D.G.nose).addScaledVector(D.G.top, 4), V().copy(D.G.f).multiplyScalar(110).addScaledVector(D.G.top, 150), 12); D.spit = null; fx.pop = 1; } if (t > GULP) toMaggots(); return; }
    if (D.phase === 'stuck') { if (D.to) S.p.lerp(D.to, ease(14, dt)); st.stuck = t; st.buzz = t < 7.3 ? .55 * max(0, sin(t * 6.9 - 2.6)) ** 2 * (1 - t / 9) : t > 8.9 && t < 9.2 ? .35 : 0; rig.position.copy(S.p).add(g.hazards.sway(S.p, V())); rig.quaternion.slerp(D.q, ease(14, dt)); if (g.hazards) g.hazards.tug(t < 7.3 ? .5 + .5 * sin(t * 7) : 0); if (random() < dt * (t < 7 ? 2.2 : 0)) fx.squelch = 1; if (t > STUCK) toMaggots(); }
    else if (D.phase === 'peel') { rig.position.copy(S.p).addScaledVector(S.n, .9 * t * t); rig.quaternion.copy(D.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.5 * t * t, 0, .25 * sin(t * 9) * t))); if (t > 1.1) { D.phase = 'fall'; D.t = 0; D.q.copy(rig.quaternion); D.v.set(0, -20, 0); S.p.copy(rig.position); } }
    else if (D.phase === 'fall') { falling(dt); rig.position.copy(S.p); rig.quaternion.copy(D.q); }
    else if (D.phase === 'rest') {
      st.dead = t; const buzz = smooth(2.5, 2.6, t) * (1 - smooth(3.05, 3.3, t)) + .6 * smooth(5.2, 5.25, t) * (1 - smooth(5.4, 5.5, t)); st.buzz = buzz; D.f.applyAxisAngle(D.n, dt * buzz * 5.5);
      D.q.slerp(face(D.f, V().copy(D.n).negate()), ease(11, dt)); rig.quaternion.copy(D.q); const hop = t < .5 ? 2.2 * sin(t / .5 * PI) : .12 * abs(sin(t * 31)) * buzz, d = dist(S.p); S.p.addScaledVector(D.n, 1.45 - d); rig.position.copy(S.p).addScaledVector(D.n, hop);
      if (t > REST) toMaggots();
    } else if (D.phase === 'pan') { if (t > D.time) { D.phase = 'birth'; D.t = 0; D.out = 0; D.popped = false; st.limp = 0; st.dead = -1; } }
    else if (D.phase === 'birth') being(dt);
    if (D.phase) fly.update(dt);
  }
  function eye(dt) { // the camera
    const t = D.t;
    if (D.phase === 'gulp') { const G = D.G, out = V().copy(G.top).multiplyScalar(.8).addScaledVector(G.side, .5).addScaledVector(G.f, .55).normalize(), room = clear(() => trace(V().copy(G.nose).addScaledVector(G.top, 8), out, 95, 2)); D.eye.lerp(V().copy(G.nose).addScaledVector(G.top, 8).addScaledVector(out, max(20, room)), ease(3, dt)); D.at.lerp(V().copy(G.nose).addScaledVector(G.f, -14), ease(5, dt)); }
    else if (D.phase === 'pan') { const u = clamp(t / D.time), e = u * u * u * (u * (6 * u - 15) + 10); D.eye.lerpVectors(D.from, D.view, e).addScaledVector(UP, D.arch * sin(e * PI)); D.at.lerpVectors(D.fromAt, V().copy(D.home).addScaledVector(D.up, 2), smooth(0, .75, u)); }
    else if (D.phase === 'birth') { D.eye.lerp(D.view, ease(3, dt)); D.at.lerp(t > 1.8 ? S.p : V().copy(D.home).addScaledVector(D.up, 2), ease(3, dt)); }
    else if (D.phase !== 'end') {
      const rest = D.phase === 'rest' ? t : 0, far = D.phase === 'stuck' ? 15 + max(0, t - 8) * max(0, t - 8) * 9 : 17 + rest * 1.9, flat = V().subVectors(D.eye, S.p); if (flat.lengthSq() < 1) flat.set(1, 1, 1); flat.normalize(); const up = mix(.35, .82, smooth(0, 7, rest)), h = V(flat.x, 0, flat.z); if (h.lengthSq() < .01) h.set(.3, 0, 1); h.normalize().multiplyScalar(Math.sqrt(1 - up * up)); h.y = up;
      h.applyAxisAngle(UP, .06 * dt); const room = clear(() => trace(V().copy(S.p).addScaledVector(UP, 2), h, far, 1.4)); D.eye.lerp(V().copy(S.p).addScaledVector(h, max(5, room)), ease(D.phase === 'rest' ? 1.8 : 7, dt)); D.at.lerp(S.p, ease(18, dt));
    } else D.eye.y += 3 * dt;
    camera.position.copy(D.eye); camera.up.set(0, 1, 0); const q = camera.quaternion.clone(); camera.lookAt(D.at); q.slerp(camera.quaternion, ease(D.phase === 'fall' || D.phase === 'peel' ? 14 : 18, dt)); camera.quaternion.copy(q); C.q.copy(q);
  }
  const tidy = () => { for (const c of corpses) { c.visible = c.position.distanceTo(camera.position) < 900; if (c.userData.goo && c.visible) c.position.copy(c.userData.goo).add(g.hazards.sway(c.userData.goo, V())); } };
  const clean = () => { corpses.forEach(c => c.removeFromParent()); corpses.length = 0; corpses.done = false; };
  return { D, living, show, die, eaten, dead, eye, skip, fresh, clean, tidy, corpses };
}
