// Movement test. Two modes: 'ground' (crawling on any surface) and 'air'.
import * as THREE from 'three';
import { createFly } from './fly.js';
import { buildWorld, dropWorld, dist, normal, trace, nearest, paint, clear, movable, inHouse } from './world.js';
import { makeSky, makeGrass, OPEN } from './materials.js';
import { createHazards } from './hazards.js';
import { createBrood } from './brood.js';
import { createLife } from './life.js';
import { createItems } from './items.js';
import { createAnts } from './ants.js';
import { createGeckos } from './gecko.js';
import { createSmell } from './smell.js';

const { exp, min, max, abs, sin, cos, PI, hypot, atan2, acos, sqrt, random } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), Q = () => new THREE.Quaternion();
const clamp = (x, a = 0, b = 1) => max(a, min(b, x)), ease = (rate, dt) => 1 - exp(-rate * dt), mix = (a, b, t) => a + (b - a) * t;

// ---------- tuning ----------
export const T = { crawl: 110, fly: 750, turn: 5.5, momentum: .25, coast: .8, drift: 1, skid: 1, zone: 11, hold: .2, swing: 8.5, lens: 1, mouse: 1, sound: .5, wind: 1, range: 2850, thirst: 120, hunger: 180 };
const K = {
  h: 2.35,          // body centre above the surface
  fillet: 5,        // roundness of inner corners when crawling
  groundAcc: 18, airAcc: [11, 4],  // [no momentum, full momentum]
  brake: [10.5, 3],                                // how fast you slow when you let go: [no coast, full coast]
  slideKeep: .62, friction: 1500,                  // landing speed kept as a skid, and how hard a grippy surface stops it
  boost: 2, boostTime: 2, refill: 3, unlock: 1 / 3,
  kick: 420, noLand: .22,
  idleAfter: .22, glassLand: .5,                   // below this share of flight speed you can settle on glass
};

export function createGame(canvas) {
  // ---------- scene ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 1, 14000);
  const SUN = V(.56, .6, .44).normalize(), eq = makeSky(SUN); // a low, warm morning sun
  scene.background = eq; scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(eq).texture; scene.environmentIntensity = .5; scene.add(new THREE.HemisphereLight(0xcfe2ff, 0x8f9a5c, .5)); scene.fog = new THREE.Fog(0xece2ce, 3600, 13500);
  const phone = window.PHONE, DETAIL = { low: { cap: phone ? 1.3 : 1, blades: .22, shadow: 2048 }, medium: { cap: phone ? 1.7 : 1.35, blades: .6, shadow: 4096 }, high: { cap: phone ? 2.2 : 1.8, blades: 1, shadow: 4096 } }; let detail = DETAIL.medium;
  const sun = new THREE.DirectionalLight(0xffdfae, 4.1); sun.position.copy(SUN).multiplyScalar(4800); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 2.2; sun.shadow.bias = -.0003;
  Object.assign(sun.shadow.camera, { left: -3400, right: 3400, top: 3400, bottom: -3400, near: 300, far: 9000 }); scene.add(sun, sun.target);
  const sunSide = V().crossVectors(UP, SUN).normalize(), sunTop = V().crossVectors(SUN, sunSide), sunSpot = V(1e9, 0, 0);
  function moveSun(p, force) { // shadows are only redrawn when you have gone some way
    if (!force && hypot(p.x - sunSpot.x, p.z - sunSpot.z) < 1100) return; sunSpot.set(p.x, 0, p.z); const tx = 6800 / detail.shadow, u = Math.round(sunSpot.dot(sunSide) / tx) * tx, v = Math.round(sunSpot.dot(sunTop) / tx) * tx;
    sun.target.position.copy(sunSide).multiplyScalar(u).addScaledVector(sunTop, v).addScaledVector(SUN, sunSpot.dot(SUN)); sun.position.copy(sun.target.position).addScaledVector(SUN, 4800); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
  }

  const fly = createFly({ game: true }), rig = new THREE.Group(); rig.add(fly.root); fly.root.position.y = -K.h; scene.add(rig); // rig origin = body centre
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // the yard doesn't move, so its shadows are drawn once

  const grass = makeGrass(scene), air2 = createSmell(scene, T, { paint, refreshShadows: () => { renderer.shadowMap.needsUpdate = true; } }), W = air2.S;

  // the fly's own shadow: a silhouette thrown by the sun, plus a soft spot on whatever surface is closest
  const decal = draw => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, color: 0x10160a, toneMapped: false, fog: false })); m.renderOrder = 1; scene.add(m); return m; };
  const shade = decal(g => { g.filter = 'blur(1.5px)'; g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 2.5; const e = (x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); }; e(64, 36, 13, 8); e(64, 56, 12, 15); e(64, 84, 12, 19); g.globalAlpha = .35; e(44, 90, 10, 28, .4); e(84, 90, 10, 28, -.4); g.globalAlpha = .9; for (const s of [-1, 1]) for (const [y, x2, y2] of [[48, 20, 18], [56, 36, 54], [64, 26, 100]]) { g.beginPath(); g.moveTo(64, y); g.lineTo(64 + s * x2, y2); g.stroke(); } });
  const spot = decal(g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

  // lens: draw wide, then bend
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const lens = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, k: { value: 0 }, half0: { value: 1 }, asp: { value: 1 }, vig: { value: 0 }, dim: { value: 0 }, flash: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float k, half0, asp, vig, dim, flash;
      void main(){ vec2 p = u*vec2(asp,1.); float R = length(vec2(asp,1.)), r = length(p)/R, s = mix(r, tan(r*half0)/tan(half0), k);
        vec2 q = u * (r > 1e-4 ? s/r : 1.); vec3 c = texture2D(t, q*.5+.5).rgb; c = mix(c, vec3(dot(c, vec3(.3,.6,.1)))*.82, clamp(dim*(.15+1.25*r), 0., 1.)); gl_FragColor = vec4(c * (1. - (vig + .5*dim)*r*r*r) + flash*vec3(.2,.36,.6), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens), postScene = new THREE.Scene(), postCam = new THREE.Camera(); post.frustumCulled = false; postScene.add(post);
  let quality = 1;
  const resize = () => { const w = innerWidth, h = innerHeight, d = min(devicePixelRatio, detail.cap) * quality; renderer.setPixelRatio(d); renderer.setSize(w, h, false); rt.setSize(max(2, w * d | 0), max(2, h * d | 0)); camera.aspect = lens.uniforms.asp.value = w / h; };
  addEventListener('resize', resize); resize();

  function setDetail(name) { detail = DETAIL[name] ?? DETAIL.medium; quality = 1; grass.userData.set(detail.blades); if (sun.shadow.mapSize.x !== detail.shadow) { sun.shadow.mapSize.set(detail.shadow, detail.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } renderer.shadowMap.needsUpdate = true; resize(); }
  grass.userData.set(detail.blades);

  // ---------- state ----------
  const keys = {}, S = {
    mode: 'ground', gen: 1, water: .8, food: .8, waterMax: 1, foodMax: 1, gear: { water: false, food: false, hat: null }, carry: null, under: null, eggs: 0, weak: 0, act: null, p: V(0, 372 + K.h, 210), v: V(), n: V(0, 1, 0), f: V(0, 0, -1), speed: 0, turn: 0,
    yaw: PI, pitch: 0, noLand: 0, stun: 0, idle: false, still: 0, center: V(), off: V(), dart: { from: V(), to: V(), t: 1, dur: .1, wait: .2 }, dartV: V(),
    charge: 1, locked: false, boosting: false, reach: 0, rest: 0, lands: 0, bounces: 0, time: window.TEST ? 50 : random() * 3000, on: null, slide: V(), daze: 0, tumble: 0, strain: 0, drift: V(), bonks: 0, skids: 0,
  };
  const C = { n: V(0, 1, 0), f: V(0, 0, -1), pitch: -.36, q: Q(), res: Q(), shift: V(), dist: 20, up: 2.5, mouse: 9, holding: false, held: 0, calm: 0, ramp: 0, fov: 64, k: .2, lag: V(), lastN: V(0, 1, 0) };
  const g4 = V(), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, a1 = V(), a2 = V(), a3 = V(), m4 = new THREE.Matrix4(), q1 = Q(), q2 = Q(), ID = Q(), g1 = V(), g2 = V(), g3 = V();

  const look = (out, D, U) => { const x = a1.crossVectors(D, U).normalize(), y = a2.crossVectors(x, D); return out.setFromRotationMatrix(m4.makeBasis(x, y, a3.copy(D).negate())); };   // camera: -Z ahead
  const face = (out, F, N) => { const x = a1.crossVectors(N, F).normalize(), z = a2.crossVectors(x, N); return out.setFromRotationMatrix(m4.makeBasis(x, N, z)); };                    // fly: +Z ahead
  const aim = (o = V()) => o.set(sin(S.yaw) * cos(S.pitch), sin(S.pitch), cos(S.yaw) * cos(S.pitch));
  const down = (...c) => c.some(k => keys[k]), amt = (...c) => max(...c.map(k => +keys[k] || 0)); // a thumb stick can push part of the way
  const place = () => S.mode === 'air' && S.idle ? S.center : S.p; // what the camera follows

  // ---------- switching ----------
  const camTarget = o => S.mode === 'air' ? look(o, aim(g1), UP) : look(o, g1.copy(C.f).multiplyScalar(cos(C.pitch)).addScaledVector(C.n, sin(C.pitch)), C.n);
  function keepView(change) { const old = place().clone(); change(); C.shift.add(old).sub(place()); C.res.copy(camTarget(q2).invert()).multiply(C.q); }

  function launch() { // skidded off an edge: tumble, but you can fly straight away
    const D = V(0, 0, -1).applyQuaternion(C.q);
    keepView(() => { S.mode = 'air'; S.v.copy(S.slide).addScaledVector(S.n, 60); S.slide.set(0, 0, 0); S.yaw = atan2(D.x, D.z); S.pitch = clamp(Math.asin(clamp(D.y, -1, 1)), -1.5, 1.5) * .5; S.noLand = .18; S.idle = false; S.still = 0; S.tumble = 1; S.speed = 0; keys.lift = false; });
    fx.kick = 1;
  }
  function takeoff() {
    if (S.mode !== 'ground' || S.daze > 0) return;
    const D = V(0, 0, -1).applyQuaternion(C.q), into = D.dot(S.n);
    if (into < .12) D.addScaledVector(S.n, .12 - into);        // looking into the surface: aim along it instead
    if (D.lengthSq() < .05) D.copy(S.f); D.normalize();
    keepView(() => {
      S.mode = 'air'; S.v.copy(S.n).multiplyScalar(K.kick).addScaledVector(S.f, S.speed).add(S.slide); S.slide.set(0, 0, 0);
      S.yaw = atan2(D.x, D.z); S.pitch = clamp(Math.asin(clamp(D.y, -1, 1)), -1.5, 1.5);
      S.noLand = K.noLand; S.idle = false; S.still = 0; keys.lift = S.n.y < -.3; // off a ceiling, the button must be let go before it means "up"
    });
    fx.kick = 1;
  }
  function land(n, s) {
    const D = aim(), sp = S.v.length(), into = -S.v.dot(n), skim = S.v.clone().addScaledVector(n, into), sk = skim.length();
    const U = V(0, 1, 0).applyQuaternion(C.q), F = V(0, 0, -1).applyQuaternion(C.q);
    keepView(() => {
      S.mode = 'ground'; S.n.copy(n); S.idle = false;
      const t = D.clone().addScaledVector(n, -D.dot(n)); t.addScaledVector(V(0, 1, 0).addScaledVector(n, -n.y), .3 * abs(D.dot(n)));
      if (t.lengthSq() < .01) t.set(sin(S.yaw), 0, cos(S.yaw)).addScaledVector(n, -t.dot(n));
      if (t.lengthSq() < .01) t.crossVectors(n, V(1, 0, 0)); S.f.copy(t).normalize();
      S.speed = down('KeyW', 'ArrowUp') ? min(T.crawl, sp * .3) : 0; S.v.set(0, 0, 0);
      S.slide.set(0, 0, 0); if (T.skid > 0 && !s.cord && sk > 160) { S.slide.copy(skim).multiplyScalar(min(1, 1150 / sk) * K.slideKeep); S.speed = 0; S.skids++; }
      S.daze = into > T.fly * 1.15 ? .2 : 0; pose.squash = clamp(into / (T.fly * 1.6)); // a full-boost splat takes a moment to shake off S.rest = 0; S.turn = 0;
      C.n.copy(U); C.f.copy(F); C.pitch = 0; C.holding = true; C.held = 0; C.calm = 0; C.ramp = 0;
    });
    settle(); S.lands++; fx.land = 1;
  }

  // ---------- crawling ----------
  function settle() { // stand at the right height on the nearest surface and carry the heading round with it
    for (let i = 0; i < 4; i++) { const d = dist(S.p, K.fillet) - K.h; normal(S.p, K.fillet, g2); S.p.addScaledVector(g2, -clamp(d, -3, 3)); if (abs(d) < .01) break; }
    normal(S.p, K.fillet, g2);
    if (g2.dot(S.n) > -.999) { q1.setFromUnitVectors(S.n, g2); S.f.applyQuaternion(q1); S.slide.applyQuaternion(q1); }
    S.n.copy(g2); S.f.addScaledVector(g2, -S.f.dot(g2)).normalize(); const l = S.slide.length(); if (l) { S.slide.addScaledVector(g2, -S.slide.dot(g2)); S.slide.setLength(l); }
  }
  function ground(dt) {
    dist(S.p); const grip = nearest()?.grip ?? .8, sl = S.slide.length(), hold = clamp(1 - sl / 280, .1); S.daze = max(0, S.daze - dt); const free = S.daze ? 0 : 1;
    if (sl) S.slide.setLength(max(0, sl - K.friction * grip / max(T.skid, .05) * dt)); if (S.slide.lengthSq() < 1) S.slide.set(0, 0, 0);
    const go = free * hold * (amt('KeyW', 'ArrowUp') - .75 * amt('KeyS', 'ArrowDown')), turn = free * (amt('KeyA', 'ArrowLeft') - amt('KeyD', 'ArrowRight'));
    S.speed += (go * T.crawl * boost(dt, go !== 0) - S.speed) * ease(K.groundAcc * mix(1, clamp(.3 + grip, .35, 1), min(1, T.skid)), dt);
    S.turn += (turn * T.turn - S.turn) * ease(30, dt); S.f.applyAxisAngle(S.n, S.turn * dt);
    let left = V().copy(S.f).multiplyScalar(S.speed).add(S.slide).length() * dt; const sgn = Math.sign(S.speed);
    while (left > 1e-4) {
      const st = min(left, .7); left -= st; dist(S.p); const s = nearest(); g1.copy(S.f);
      if (s && s.cord) { // on a net cord: follow it, and take whichever cord you are facing at a crossing
        s.f(S.p.x - s.x, S.p.y - s.y, S.p.z - s.z); const R = K.h + s.r + 2.5, v = s.dv < R ? abs(S.f.y) : -1, h = s.dh < R ? abs(S.f.x) : -1;
        if (max(v, h) >= 0) { v > h ? g1.set(0, S.f.y < 0 ? -1 : 1, 0) : g1.set(S.f.x < 0 ? -1 : 1, 0, 0); g1.addScaledVector(S.n, -g1.dot(S.n)); if (!turn) S.f.lerp(g1, .12).normalize(); }
      }
      if (S.slide.lengthSq() > 0) {
        const v = S.slide.length(); if (v > 150 && dist(g4.copy(S.p).addScaledVector(S.slide, 5 / v)) - K.h > 3) return launch();
        g1.multiplyScalar(S.speed).add(S.slide).normalize(); S.p.addScaledVector(g1, st);
      } else S.p.addScaledVector(g1, st * sgn);
      bounds(S.p); settle();
    }
    S.rest = go || turn || sl ? 0 : S.rest + dt;
  }
  const bounds = p => { const x = clamp(p.x, world.x0 - 500, world.x1 + 500), y = min(p.y, 1700), z = clamp(p.z, world.z0 - 500, world.z1 + 500), hit = x !== p.x || y !== p.y || z !== p.z; p.set(x, y, z); return hit; };

  // ---------- boost ----------
  function boost(dt, moving) {
    const want = down('ShiftLeft', 'ShiftRight') && moving; if (S.locked && S.charge >= K.unlock) S.locked = false;
    S.boosting = want && !S.locked && S.charge > 0;
    if (S.boosting) { S.charge = max(0, S.charge - dt / K.boostTime); if (!S.charge) { S.locked = true; S.boosting = false; } } else S.charge = min(1, S.charge + dt / K.refill * (1 - .65 * S.weak));
    return S.boosting ? K.boost : 1;
  }

  // ---------- flying ----------
  function air(dt) {
    if (!down('Space', 'RMB')) keys.lift = false; S.tumble = max(0, S.tumble - dt / .5);
    const D = aim(V()), R = V().crossVectors(D, UP).normalize(), w = V();
    w.addScaledVector(D, amt('KeyW', 'ArrowUp') - amt('KeyS', 'ArrowDown')).addScaledVector(R, amt('KeyD', 'ArrowRight') - amt('KeyA', 'ArrowLeft'));
    w.y += (down('Space', 'RMB') && !keys.lift ? 1 : 0) - (down('KeyC') ? 1 : 0);
    const steering = w.lengthSq() > .01; w.clampLength(0, 1);
    const b = boost(dt, steering);
    S.noLand = max(0, S.noLand - dt); S.stun = max(0, S.stun - dt);

    if (steering) { S.still = 0; if (S.idle) { C.shift.add(S.center).sub(S.p); S.idle = false; S.v.copy(S.dartV).multiplyScalar(.5).add(S.drift); } }   // lock in from right here
    else if (!S.idle && (S.still += dt) > K.idleAfter && S.v.distanceTo(W.wind) < 110) { S.drift.copy(S.v); S.idle = true; S.center.copy(S.p); S.off.set(0, 0, 0); S.v.set(0, 0, 0); S.dart.t = 1; S.dart.wait = .03; S.dart.to.set(0, 0, 0); }

    if (S.idle) return darting(dt);
    S.dartV.set(0, 0, 0);
    const fast = clamp(S.v.length() / T.fly - 1), m = clamp(T.momentum), rate = (steering ? mix(...K.airAcc, m) : K.brake[0] * (K.brake[1] / K.brake[0]) ** clamp(T.coast)) * (1 - fast * mix(.1, .62, min(1, m * 2))); // at boost speed the fly runs wide
    const load = S.carry?.type === 'butt' ? .6 : S.carry ? .85 : 1; if (S.carry?.type === 'butt' && w.y > 0) w.y *= .7; // a butt is heavy, a leaf is a sail
    // everything happens relative to the moving air; the wind lets go a little just before touchdown so that landing stays fair
    const air0 = V().copy(W.wind).multiplyScalar((S.carry?.type === 'leaf' ? 2.4 : 1) * (1 - .7 * S.reach)), pull = rate * (load < .7 ? .6 : 1);
    if (!S.stun) {
      S.v.sub(air0);
      if (steering) { const push = w.length(); w.divideScalar(push); const along = S.v.dot(w), wide = S.v.clone().addScaledVector(w, -along).multiplyScalar(exp(-pull * mix(1, .5, clamp(T.coast)) * dt)); S.v.copy(wide).addScaledVector(w, along + (T.fly * b * load * push - along) * ease(pull, dt)); }   // old sideways speed fades more slowly, so turns swing wide
      else S.v.multiplyScalar(exp(-pull * dt));
      S.v.add(air0);
    }

    let left = S.v.length() * dt, guard = 0; const r = 3;
    while (left > 1e-4 && guard++ < 60) {
      const sp = S.v.length(); if (sp < 1e-3) break;
      const d = dist(S.p) - r, st = min(left, max(d, .6)); left -= st; S.p.addScaledVector(S.v, st / sp);
      if (dist(S.p) < r) {
        const s = nearest(), n = normal(S.p, 0, g3), hit = -S.v.dot(n) / sp;
        if (s.kind === 'bigleaf' && sp > T.fly * .45 && !S.stun && hit > 0) { items.bash(s.item, S.v, S.p, n); S.v.multiplyScalar(.5).addScaledVector(n, sp * hit * .7); S.stun = .06; S.p.addScaledVector(n, r - dist(S.p) + .5); continue; }
        if (steering && !S.noLand && !S.stun && !(s.glass && sp > T.fly * K.glassLand) && hit > (s.cord ? .72 : .2)) return land(n.clone(), s);
        S.p.addScaledVector(n, r - dist(S.p) + .02);
        if (hit > .12 && s.glass && sp > T.fly * K.glassLand) { S.v.addScaledVector(n, sp * hit * 1.6).multiplyScalar(.72); S.stun = .13; S.bonks++; fx.glass = clamp(sp * hit / 900, .15); pose.squash = .6 * fx.glass; if (S.bonks === 1) api.onBonk?.(); }
        else if (hit > 0) { if (s.cord) { S.v.addScaledVector(n, sp * hit * 1.7).multiplyScalar(.6); S.stun = .11; S.bounces++; fx.bump = 1; } else S.v.addScaledVector(n, sp * hit); }
      }
    }
    if (bounds(S.p)) S.v.multiplyScalar(.8);
    // legs come out just before contact
    const sp = S.v.length(), far = sp * .13 + 4; let want = 0;
    if (steering && !S.noLand && sp > 20) clear(() => { const t = trace(S.p, g1.copy(S.v).divideScalar(sp), far, 3); if (t < far) { normal(g2.copy(S.p).addScaledVector(g1, t), 0, touch); if (-g1.dot(touch) > .2) want = 1 - t / far; } });
    S.reach += (want - S.reach) * ease(30, dt);
  }
  const touch = V(0, 1, 0);

  function darting(dt) {
    // Idle drift 1: any breeze carries the fly along. At 0 it holds its ground until the wind is heavy, straining as the limit gets close
    const F = W.force * (S.carry?.type === 'leaf' ? 1.5 : 1), carry = max(smooth(2, 2.9, F), clamp(T.drift)) * (S.carry?.type === 'leaf' ? 1.3 : 1); S.strain = smooth(1.4, 2.1, F) * (1 - clamp(T.drift)); S.drift.lerp(g1.copy(W.wind).multiplyScalar(carry), ease(2.5, dt));
    const d = S.dart, z = T.zone * (1 - .45 * S.strain); let c = dist(S.center);
    if (S.drift.lengthSq() > 1) { if (c < z + 14) { normal(S.center, 0, g3); const i = S.drift.dot(g3); if (i < 0) S.drift.addScaledVector(g3, -i); } S.center.addScaledVector(S.drift, dt); bounds(S.center); c = dist(S.center); }
    if (c < z + 7) { normal(S.center, 0, g3); S.center.addScaledVector(g3, (z + 7 - c) * ease(5, dt)); }   // drift the zone off the wall
    if (d.t >= 1 && (d.wait -= dt) <= 0) {
      const room = min(z, max(0, dist(S.center) - 5));
      d.from.copy(S.off); let n = 0; do { d.to.set(random() * 2 - 1, (random() * 2 - 1) * .7, random() * 2 - 1).multiplyScalar(room); } while (n++ < 12 && (d.to.length() > room || d.to.distanceTo(d.from) < room * .45));
      d.t = 0; d.dur = (.075 + random() * .06) * (1 + 1.6 * S.weak); d.wait = random() < .3 ? .02 + random() * .05 : (.1 + random() * random() * .75) * (1 - .7 * S.strain);
    }
    g3.copy(S.off);
    if (d.t < 1) { d.t = min(1, d.t + dt / d.dur); const e = 1 - (1 - d.t) ** 3; S.off.lerpVectors(d.from, d.to, e); }
    S.dartV.copy(S.off).sub(g3).divideScalar(max(dt, .001));
    S.p.copy(S.center).add(S.off); S.p.x += .12 * sin(S.time * 61); S.p.y += .12 * sin(S.time * 73);
    S.reach += -S.reach * ease(20, dt);
  }

  // ---------- fly pose ----------
  const pose = { q: face(Q(), S.f, S.n), p: S.p.clone(), lean: V(), spin: 0, squash: 0 }, fx = { land: 0, kick: 0, bump: 0, glass: 0 };
  function posing(dt) {
    const st = fly.state, D = V(0, 0, -1).applyQuaternion(C.q);
    if (S.mode === 'ground') {
      pose.q.slerp(face(q1, S.f, S.n), ease(24, dt)); S.reach = 0;
      const mv = abs(S.speed) / T.crawl + abs(S.turn) * .06; S.strain = 0; S.tumble = 0; st.mode = mv > .06 ? 'walk' : (S.act === 'rub' || (S.rest > 1.6 && !S.act && S.on !== 'poop' && S.rest % 6 < 2.4) ? 'rub' : 'stand');
      st.speed = (S.speed < -4 ? -1 : 1) * min(13, 4 + mv * 7.5) / .55; st.stride = mix(1.2, 2.3, clamp(mv));
      pose.lean.multiplyScalar(1 - ease(20, dt));
    } else {
      const A = aim(V()), R = V().crossVectors(A, UP).normalize(), mvv = V().copy(S.v).divideScalar(T.fly).addScaledVector(S.dartV, 1 / 190), flat = S.pitch * .8;
      const F = V(sin(S.yaw) * cos(flat), sin(flat), cos(S.yaw) * cos(flat)), U = V().crossVectors(R, F).normalize();
      face(q1, F, U); const L = V(clamp(mvv.addScaledVector(W.wind, (S.idle ? (-1.2 - .8 * S.strain) * (1 - clamp(T.drift)) : -1) / T.fly).dot(F), -1.2, 1.2) * .38, 0, clamp(mvv.dot(R), -1.2, 1.2) * (S.idle ? .75 : .22)); // steering sideways: a small lean, about 13 to 15 degrees at most. Darting on the spot keeps its big ones
     
      if (S.reach > .01) { const t = F.clone().addScaledVector(touch, -F.dot(touch)).addScaledVector(V(0, 1, 0).addScaledVector(touch, -touch.y), .3); if (t.lengthSq() > .02) q1.slerp(face(q2, t.normalize(), touch), S.reach * S.reach * .8); }
      pose.q.slerp(q1, ease(26, dt)); pose.lean.lerp(L, ease(22, dt)); st.mode = 'fly';
    }
    st.reach = S.reach; life.show(dt); st.hold += (+(S.gear.case > 0) - st.hold) * ease(8, dt); st.sniff = max(...W.smell); st.brace += (clamp(S.slide.length() / 260) - st.brace) * ease(22, dt); pose.squash *= exp(-9 * dt); fly.root.scale.set(1 + .18 * pose.squash, 1 - .42 * pose.squash, 1 + .12 * pose.squash); pose.spin += ((S.stun ? 1.1 : 0) - pose.spin) * ease(18, dt);
    rig.position.copy(S.p); rig.quaternion.copy(pose.q).multiply(q1.setFromEuler(new THREE.Euler(pose.lean.x + 2 * PI * S.tumble * S.tumble, 0, pose.lean.z + pose.spin)));
    // the head leads: it looks where the camera looks
    const l = D.applyQuaternion(q2.copy(rig.quaternion).invert()), yaw = atan2(l.x, l.z), back = clamp((2.6 - abs(yaw)) / .8);
    st.lookX += (clamp(yaw, -.75, .75) * back * .85 - st.lookX) * ease(16, dt); st.lookY += (clamp(Math.asin(clamp(l.y, -1, 1)) + (S.mode === 'ground' ? .36 : 0), -.35, .4) * back * .8 - st.lookY) * ease(16, dt);
    st.glow = S.locked ? 0 : .5 * S.charge * S.charge * (S.boosting ? 2 : 1);
    fly.update(dt);

    // shadows (window glass is left out, so nothing gives it away)
    clear(shadows);
  }
  function shadows() {
    if (!rig.visible) { spot.visible = shade.visible = false; return; }
    const lay = (m, at, n, size, op) => { m.visible = op > .01; if (!m.visible) return; m.position.copy(at).addScaledVector(n, .12); const F = V(0, 0, 1).applyQuaternion(rig.quaternion); F.addScaledVector(n, -F.dot(n)); if (F.lengthSq() < .01) F.set(1, 0, 0).addScaledVector(n, -n.x); F.normalize(); m.quaternion.setFromRotationMatrix(m4.makeBasis(a1.crossVectors(F, n), F, n)); m.scale.setScalar(size); m.material.opacity = op; };
    const n = normal(S.p, 0, V()), d = dist(S.p), thin = nearest()?.cord; lay(spot, V().copy(S.p).addScaledVector(n, -d), n, 11 + d * .5, thin ? 0 : .5 * clamp(1 - d / 60));
    const sd = V().copy(SUN).negate(), t = trace(S.p, sd, 900, 0), h = V().copy(S.p).addScaledVector(sd, t), hn = normal(h, 0, V()), onCord = (dist(h), nearest()?.cord), lit = trace(g1.copy(S.p).addScaledVector(SUN, 6), SUN, 3000) >= 2999;
    lay(shade, h, hn, 14.5 + t * .02, t < 900 && !onCord && lit && hn.dot(SUN) > .15 ? .55 * clamp(1.05 - t / 900) : 0);
  }

  // ---------- camera ----------
  const roll = (axis, ang) => { q1.setFromAxisAngle(axis, ang); C.n.applyQuaternion(q1).normalize(); C.f.applyQuaternion(q1); C.f.addScaledVector(C.n, -C.f.dot(C.n)).normalize(); };
  function cam(dt) {
    C.mouse += dt; let free = 0;
    if (S.mode === 'ground') {
      const ang = acos(clamp(C.n.dot(S.n), -1, 1)), rate = acos(clamp(S.n.dot(C.lastN), -1, 1)) / max(dt, .001); C.lastN.copy(S.n);
      if (!C.holding && ang > .5) { C.holding = true; C.held = 0; C.calm = 0; C.ramp = 0; }
      if (C.holding) { // watch the fly tip over first, and move only once it has settled on the new surface
        C.held += dt; C.calm = rate < 3 ? C.calm + dt : 0;
        const hidden = trace(g1.copy(S.p).addScaledVector(S.n, 1.5), g2.set(0, 0, 1).applyQuaternion(C.q), 12, .3) < 11.5;
        if (C.calm > T.hold || C.held > T.hold + .5 || (hidden && C.held > .07) || C.ramp) C.ramp = min(1, C.ramp + dt / .16);
        if (ang < .03) C.holding = false;
      } else C.ramp = .6;
      if (ang > 1e-4) { const ax = a1.crossVectors(C.n, S.n); if (ax.lengthSq() < .001) ax.copy(C.f); roll(ax.normalize().clone(), ang * ease(T.swing * C.ramp, dt)); }
      // drift back behind while walking, once the mouse has been left alone
      if (C.mouse > .7 && (abs(S.speed) > 15 || abs(S.turn) > 1)) free = 1;
      if (free && (!C.holding || C.ramp > .5)) { g1.copy(S.f).addScaledVector(C.n, -S.f.dot(C.n)); if (g1.lengthSq() > .05) { g1.normalize(); const y = atan2(a1.crossVectors(C.f, g1).dot(C.n), C.f.dot(g1)); C.f.applyAxisAngle(C.n, y * ease(3.6, dt)); } }
      if (free || (C.holding && C.ramp)) C.pitch += (-.36 - C.pitch) * ease(C.mouse > .7 ? 4 : 1.5, dt);
    }
    camTarget(q1); C.res.slerp(ID, ease(6.5, dt)); C.q.copy(q1).multiply(C.res);
    C.shift.multiplyScalar(exp(-8 * dt)); C.lag.lerp(g1.copy(S.v).multiplyScalar(-.011), ease(9, dt));
    const inAir = S.mode === 'air', sp = clamp(S.v.length() / T.fly, 0, 2), b = max(0, sp - 1), gb = !inAir && S.boosting ? 1 : 0, e = ease(6, dt);
    C.fov += ((inAir ? 68 + 10 * min(sp, 1) + 16 * b : 62 + gb * 8) - C.fov) * e; C.k += ((inAir ? .3 + .35 * min(sp, 1) + .35 * b : .14 + gb * .2) - C.k) * e; C.up += ((inAir ? 5.2 : 2.2) - C.up) * e;
    const at = g2.copy(place()).add(C.shift).addScaledVector(C.lag, 1), up = g3.set(0, 1, 0).applyQuaternion(C.q), back = V(0, 0, 1).applyQuaternion(C.q);
    const want = inAir ? 23 : 20; let from = V().copy(S.mode === 'ground' ? S.p : place());
    if (S.mode === 'ground') from.addScaledVector(S.n, 1.5);
    const lift = min(C.up, max(0, trace(at, up, C.up + 1.5) - 1.5)); at.addScaledVector(up, lift);
    let room = trace(at, back, want + 2, 1.3); if (dist(at) < 1.3) room = 2;
    room = clamp(room, 1.5, want); C.dist += (room - C.dist) * ease(room < C.dist ? 22 : 4, dt);
    camera.position.copy(at).addScaledVector(back, C.dist); if (C.dist > room && dist(camera.position) < 1) { C.dist = room; camera.position.copy(at).addScaledVector(back, room); } camera.quaternion.copy(C.q);
    optics(b);
  }
  function optics(b) {
    const kk = clamp(C.k * T.lens, 0, 1.15); camera.fov = C.fov + 13 * kk; if (camera.aspect < 1.25) camera.fov = min(100, 2 * Math.atan(Math.tan(camera.fov * PI / 360) * min(1.7, 1.25 / camera.aspect)) * 180 / PI); // tall screens still see to the sides
    camera.near = .8; camera.updateProjectionMatrix();
    lens.uniforms.k.value = kk; lens.uniforms.half0.value = Math.atan(Math.tan(camera.fov * PI / 360) * hypot(camera.aspect, 1)); lens.uniforms.vig.value = .12 + .22 * b;
  }

  // ---------- sound ----------
  let snd = null;
  function startSound() {
    if (snd) { snd.x.resume(); return; }
    try {
      const x = new (window.AudioContext || window.webkitAudioContext)(), out = x.createGain(), lp = x.createBiquadFilter(), o1 = x.createOscillator(), o2 = x.createOscillator(), wob = x.createOscillator(), wg = x.createGain();
      out.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 900; o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = 190; o2.frequency.value = 382; wob.frequency.value = 23; wg.gain.value = 5;
      const g2 = x.createGain(); g2.gain.value = .3; wob.connect(wg); wg.connect(o1.frequency); o1.connect(lp); o2.connect(g2).connect(lp); lp.connect(out).connect(x.destination); [o1, o2, wob].forEach(o => o.start()); 
      const buf = x.createBuffer(1, x.sampleRate * 3, x.sampleRate), ch = buf.getChannelData(0); let b = 0; for (let i = 0; i < ch.length; i++) { b = b * .97 + (random() * 2 - 1) * .03; ch[i] = b * 4; } // breeze: soft filtered noise
      const ns = x.createBufferSource(), nf = x.createBiquadFilter(), ng = x.createGain(); ns.buffer = buf; ns.loop = true; nf.type = 'bandpass'; nf.Q.value = .6; ng.gain.value = 0; ns.connect(nf).connect(ng).connect(x.destination); ns.start(); 
      const sf = x.createBiquadFilter(), sk = x.createGain(); sf.type = 'highpass'; sf.frequency.value = 1500; sk.gain.value = 0; ns.connect(sf).connect(sk); const sg = x.createGain(); sg.gain.value = 5; sk.connect(sg).connect(x.destination); snd = { x, out, lp, o1, o2, nf, ng, sk };
    } catch { snd = null; }
  }
  const SKID_SOUND = false; // off for now, to hear how it plays without
  const side = p => { const d = V().copy(p).sub(camera.position), l = d.length(); return [clamp(d.dot(V(1, 0, 0).applyQuaternion(camera.quaternion)) / max(l, 1), -1, 1), clamp(1.15 - l / 2600, .25)]; }; // which ear, and how loud
  const tick = (freq, vol, len, pan = 0) => { if (!snd || !T.sound) return; const o = snd.x.createOscillator(), g = snd.x.createGain(), t = snd.x.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * .4, t + len); g.gain.setValueAtTime(vol * T.sound, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); if (pan && snd.x.createStereoPanner) { const P = snd.x.createStereoPanner(); P.pan.value = pan * .9; o.connect(g).connect(P).connect(snd.x.destination); } else o.connect(g).connect(snd.x.destination); o.start(); o.stop(t + len); };
  function sound(live) {
    if (snd) { const t = snd.x.currentTime, on = live && S.mode === 'air', sp = S.v.length() / T.fly + S.dartV.length() / 400, cough = life.D.sputter, f = (176 + 46 * min(1, sp) + 75 * max(0, sp - 1)) * (1 - .12 * S.weak - (cough ? .35 * (1 - cough) : 0)) + S.weak * 26 * (random() - .5), dying = S.mode === 'dead' && live, buzz = dying ? (cough ? +(random() < cough * .9) : fly.state.buzz * .7) : 0;
      snd.out.gain.setTargetAtTime(on ? T.sound * (.075 + .05 * min(1.5, sp)) * (S.weak > .3 && random() < S.weak * .12 ? .2 : 1) : T.sound * .09 * buzz, t, dying ? .012 : .025); snd.o1.frequency.setTargetAtTime(f, t, .035); snd.o2.frequency.setTargetAtTime(f * 2.01, t, .035); snd.lp.frequency.setTargetAtTime(650 + 900 * sp, t, .05); }
    if (snd) { const t = snd.x.currentTime, s = W.wind.length(); snd.ng.gain.setTargetAtTime(live ? T.sound * min(.5, s / 420) : 0, t, .3); snd.nf.frequency.setTargetAtTime(260 + s * 2.2, t, .3); }
    if (fx.rustle) for (let i = 0; i < 5; i++) setTimeout(() => tick(1500 + random() * 1800, .1 * fxr, .05), i * 28 + random() * 20); const fxr = fx.rustle || 0; if (fx.grab) tick(340, .2, .05); if (fx.tap) tick(190, .5 * fx.tap, .05); if (fx.wear) [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tick(f, .3, .22), i * 85)); if (fx.zap) for (let i = 0; i < 16; i++) setTimeout(() => tick(300 + random() * 2600, .5, .05), i * 26); fx.rustle = fx.grab = fx.tap = fx.wear = fx.zap = 0;
    if (fx.chime) { const [p, v] = side(fx.chime); [988, 1319, 1568, 1976].forEach((f, i) => setTimeout(() => { tick(f, .5 * v, .5, p || .01); }, i * 95)); fx.chime = null; }
    if (fx.chirp) { const [p, v] = side(fx.chirp); for (let i = 0; i < 5; i++) setTimeout(() => tick(1500 - i * 60, .55 * v, .045, p || .01), i * 110); fx.chirp = null; }
    if (fx.hiss) { const [p, v] = side(fx.hiss); for (let i = 0; i < 9; i++) setTimeout(() => tick(2600 + random() * 1500, .16 * v, .06, p || .01), i * 45); fx.hiss = null; }
    if (fx.blip) tick(1250, .1, .03); if (fx.snap) { tick(170, .8, .09); tick(900, .4, .04); } if (fx.unlatch) { tick(1700, .3, .04); setTimeout(() => tick(1400, .3, .04), 70); } fx.blip = fx.snap = fx.unlatch = 0;
    if (fx.thud) tick(150, .7 * fx.thud, .08); if (fx.egg) tick(520 + random() * 120, .14, .07); if (fx.pop) { tick(240, .5, .06); tick(900, .2, .05); } fx.thud = fx.egg = fx.pop = 0;
    if (live && S.act && S.act !== 'rub' && S.act !== 'lay' && random() < .16) tick(300 + random() * 160, .05, .04);
    if (snd) snd.sk.gain.setTargetAtTime(SKID_SOUND && live && S.mode === 'ground' ? T.sound * min(.35, S.slide.length() / 1500) : 0, snd.x.currentTime, .02);
    if (fx.sizzle) { for (let i = 0; i < 34; i++) setTimeout(() => tick(2200 + random() * 3000, .22 * (1 - i / 40), .05), i * 32 + random() * 20); } if (fx.plop) { tick(300, .5, .12); setTimeout(() => tick(520, .25, .09), 60); } if (fx.squelch) { tick(150 + random() * 90, .3, .12); tick(420 + random() * 200, .1, .07); } fx.sizzle = fx.plop = fx.squelch = 0;
    if (live && snd) { let v = 0, pan = 0; for (const f of hazards.fans) { const d = f.p.distanceTo(S.p); if (d < 1700 && inHouse(S.p) === f.house) { const q = (1 - d / 1700) ** 2; if (q > v) { v = q; pan = side(f.p)[0]; } } } if (v && (hum -= 1) <= 0) { hum = 6; tick(96, .2 * v, .16, pan || .01); } }
    if (fx.glass) { tick(1750, .3 + .4 * fx.glass, .09); tick(2630, .2, .16); tick(300, .5 * fx.glass, .06); } fx.glass = 0;
    if (fx.land) tick(210, .5, .07); if (fx.kick) tick(420, .25, .05); if (fx.bump) tick(120, .6, .12); fx.land = fx.kick = fx.bump = 0;
  }

  // ---------- loop ----------
  function mouse(dx, dy) {
    if (S.mode === 'dead') return;
    const s = .0022 * T.mouse; dx = clamp(dx, -300, 300); dy = clamp(dy, -300, 300);
    if (S.mode === 'air') { S.yaw -= dx * s; S.pitch = clamp(S.pitch - dy * s, -1.5, 1.5); }
    else { C.f.applyAxisAngle(C.n, -dx * s); C.pitch = clamp(C.pitch - dy * s, -1.45, .9); }
    C.mouse = 0;
  }
  let world = null;
  const api = {}, brood = createBrood(scene), g = { S, C, T, K, keys, fly, rig, pose, camera, scene, smell: air2, brood, fx, api, settle, launch, resume, nearest }, items = g.items = createItems(scene, g), life = createLife(g), ants = createAnts(scene, g), geckos = createGeckos(scene, g); g.life = life; const hazards = g.hazards = createHazards(scene, g, SUN); air2.blow = hazards.blow;

  // ---------- left click: put down, pick up, zap, or (held) eat, drink, lay, rub ----------
  const near = () => { const up = S.mode === 'air', G = geckos.near(S.p, up ? 260 : 130); if (G) return { at: G.nose ?? G.p, G }; const p = ants.near(S.p, up ? 260 : 90); return p && { at: p }; }, FEED = ['sugar', 'poop', 'water', 'fruit', 'crumb'];
  function press() {
    if (S.mode === 'dead') return; if (S.carry) return items.release();
    const t = FEED.includes(S.on) ? null : items.reach(); if (t) return items.pick(t);
    if (S.gear.hat === 'ready') { const p = near(); if (p) return zap(p); if (S.mode === 'air') return api.say?.('Nothing in range to zap', 1500); }
    if (S.mode === 'ground') keys.LMB = true;
  }
  const can = () => S.carry ? 'drop' : S.gear.hat === 'ready' && near() ? 'zap' : !FEED.includes(S.on) && items.reach() ? 'pick up' : '', hint = () => can() && 'Click to ' + can();
  const bolts = Array.from({ length: 9 }, () => { const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xbfeaff, transparent: true })); l.frustumCulled = false; l.visible = false; scene.add(l); return l; });
  let shock = 0; const shockAt = V();
  function zap({ at: p, G }) { shock = .55; shockAt.copy(p); fx.zap = 1; items.spend(); if (ants.near(S.p, 300)) ants.scare(); if (G) geckos.stun(G); items.dropCase(); S.v.multiplyScalar(.2).addScaledVector(V().copy(S.p).sub(p).normalize(), 160); api.say?.('ZAP', 1200); }
  function sparks(dt) { if (shock > 0) { shock -= dt; const from = items.tip(V()); bolts.forEach((l, k) => { l.visible = shock > 0; const a = l.geometry.attributes.position, to = V().copy(shockAt).add(V(random() - .5, random() * .3, random() - .5).multiplyScalar(k ? 60 : 6)), wob = from.distanceTo(to) * .09; for (let i = 0; i < 14; i++) { const u = i / 13, e = sin(u * PI) * wob; a.setXYZ(i, mix(from.x, to.x, u) + (random() - .5) * e, mix(from.y, to.y, u) + (random() - .5) * e, mix(from.z, to.z, u) + (random() - .5) * e); } a.needsUpdate = true; l.material.opacity = clamp(shock * 3); }); }
    lens.uniforms.flash.value = shock > 0 ? clamp(shock * 1.4) * (.4 + .6 * random()) : 0; smoke(dt); }
  const puffs = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot.material.map, color: 0x55524e, transparent: true, depthWrite: false, opacity: 0 })); m.userData = { t: i / 7 * 1.8, p: V() }; scene.add(m); return m; });
  function smoke(dt) { for (const m of puffs) { const d = m.userData; d.t += dt; if (d.t > 1.8) { d.t = 0; d.on = S.gear.hat === 'spent' && S.mode !== 'dead'; if (d.on) items.tip(d.p); } m.visible = !!d.on; m.position.copy(d.p).add(V(sin(d.t * 3) * .4, d.t * 4.5, 0)).addScaledVector(W.wind, d.t * .04); m.scale.setScalar(.7 + d.t * 1.7); m.material.opacity = .4 * sin(clamp(d.t / 1.8) * PI); } }

  function resume(eye, look) { // carry on from wherever the camera is
    S.mode = 'ground'; S.v.set(0, 0, 0); S.slide.set(0, 0, 0); S.speed = S.turn = S.daze = S.tumble = S.stun = S.rest = S.strain = 0; S.idle = false; S.dartV.set(0, 0, 0); S.charge = 1; S.locked = false; pose.q.copy(rig.quaternion); pose.lean.set(0, 0, 0);
    C.n.copy(S.n); C.lastN.copy(S.n); C.f.copy(S.f); C.pitch = -.36; C.holding = false; C.mouse = 9; C.lag.set(0, 0, 0); C.dist = 20; C.up = 2.2; C.q.copy(look); C.res.copy(camTarget(q1).invert()).multiply(look);
    C.shift.copy(eye).sub(S.p).addScaledVector(V(0, 1, 0).applyQuaternion(look), -C.up).addScaledVector(V(0, 0, 1).applyQuaternion(look), -C.dist);
  }
  function newWorld(seed = 1 + random() * 99999 | 0) { // a new line in a new neighbourhood
    if (world) dropWorld(world); world = buildWorld(scene, seed); api.world = world; brood.clear(); life.clean(); ants.clear(); air2.begin(world, S.time); items.begin(world); geckos.begin(world); hazards.begin(world); setScene(); S.gen = 1; S.laid = 0; life.fresh(); keys.LMB = keys.RMB = false;
    S.p.copy(world.start); S.p.y += K.h; S.n.set(0, 1, 0); S.f.copy(world.startDir); settle(); C.q.copy(look(q1, V().copy(S.f).multiplyScalar(cos(.36)).addScaledVector(UP, -sin(.36)), UP)); const at = V().copy(S.p).addScaledVector(V(0, 1, 0).applyQuaternion(C.q), 2.2).addScaledVector(V(0, 0, 1).applyQuaternion(C.q), 20); rig.quaternion.copy(face(q2, S.f, S.n)); resume(at, C.q.clone()); moveSun(S.p, true);
  }
  // ---------- grass, and rooms that are only drawn when you could see into them ----------
  let hum = 0, combed = 0; const soil = new THREE.Vector4();
  function setScene() { const U = grass.userData.U; U.mask.value = world.mask.t; U.area.value.copy(world.mask.area); combed = 0; }
  function comb(dt) {
    const U = grass.userData.U, e = camera.position; U.eye.value.copy(e); U.fly.value.copy(S.p); U.time.value = S.time; U.wind.value.set(air2.S.wind.x, air2.S.wind.z); if (inHouse(S.p)) U.wind.value.set(0, 0); grass.visible = detail.blades > 0 && e.y < 700;
    if ((combed -= dt) <= 0) { combed = .25; const open = movable.filter(s => !s.off && s.y < 60 && hypot(s.x - e.x, s.z - e.z) < 480).sort((a, b) => hypot(a.x - e.x, a.z - e.z) - hypot(b.x - e.x, b.z - e.z)).map(s => [s.x, s.z, (s.r ?? max(s.hx, s.hz)) + 16]); const z = items.prize?.o; if (z?.visible) open.unshift([z.position.x, z.position.z, 34]); for (const c of items.crumbs ?? []) if (c.left && hypot(c.p.x - e.x, c.p.z - e.z) < 480) open.push([c.p.x, c.p.z, 18]); U.open.value.forEach((v, i) => open[i] ? v.set(...open[i]) : v.set(0, 0, 0)); }
    for (const m of world.group.children) { const c = m.userData.chunk; if (!c?.startsWith('in')) continue; const h = world.houses[+c.slice(2)], on = hypot(max(0, abs(e.x - h.cx) - h.W / 2), max(0, abs(e.z - (h.cz - h.flip * h.D / 2)) - h.D / 2)) < 2600; if (on !== m.visible) { m.visible = on; renderer.shadowMap.needsUpdate = true; } }
  }
  let stop = -1; function tour() { // testing: hover near the next thing that can kill you, or the next fan
    if (S.mode === 'dead') return; const M = world.marks.filter(m => ['heat', 'steam', 'pudding', 'paper', 'fan'].includes(m.type)), kinds = ['pudding', 'paper', 'heat', 'steam', 'fan'], order = kinds.map(k => M.find(m => m.type === k)).filter(Boolean); if (!order.length) return; const m = order[stop = (stop + 1) % order.length], at = m.p.clone(); if (m.type === 'paper') at.y -= 250; let best = null, far = 0; const d = V();
    for (let i = 0; i < 16; i++) { d.set(sin(i / 8 * PI), .35, cos(i / 8 * PI)).normalize(); const from = at.clone().addScaledVector(UP, m.type === 'paper' ? 0 : 75).addScaledVector(d, { paper: 40, fan: 130 }[m.type] ?? 0), q = clear(() => trace(from, d, 260, 3)); if (q > far + 5) { far = q; best = from.addScaledVector(d, max(0, q - 25)); } } if (!best) return;
    if (S.mode === 'ground') takeoff(); S.p.copy(best); S.v.set(0, 0, 0); d.copy(at).sub(best).normalize(); S.yaw = atan2(d.x, d.z); S.pitch = Math.asin(d.y); C.shift.set(0, 0, 0); C.lag.set(0, 0, 0); C.res.identity(); S.idle = false; S.dartV.set(0, 0, 0); S.noLand = .3; api.say?.({ pudding: 'Pudding', paper: 'Fly paper', heat: 'Hot stove', steam: 'Hot coffee', fan: 'Fan' }[m.type], 2000);
  }
  function sim(dt) {
    S.time += dt; air2.update(dt, S.time, S.p); brood.update(dt, camera.position); items.update(dt); ants.update(dt); geckos.update(dt); sparks(dt); life.tidy(); hazards.update(dt, camera.position);
    if (S.mode !== 'dead') { life.living(dt); if (S.mode === 'ground') ground(dt); else if (S.mode === 'air') air(dt); }
    items.hold(dt);
    if (S.mode === 'dead') { life.dead(dt); if (S.mode === 'dead') { life.eye(dt); C.k += (.1 - C.k) * ease(3, dt); C.fov += (52 - C.fov) * ease(3, dt); optics(0); clear(shadows); } }
    if (S.mode !== 'dead') { clear(() => cam(dt)); posing(dt); } items.luggage(dt);
    lens.uniforms.dim.value += ((S.mode === 'dead' ? (life.D.phase === 'pan' || life.D.phase === 'birth' ? 0 : 1.1) : S.weak * .8) - lens.uniforms.dim.value) * ease(2, dt); moveSun(camera.position); comb(dt);
  }
  renderer.info.autoReset = false; let slow = 16;
  const stats = () => ({ fps: Math.round(1000 / slow), sharp: Math.round(quality * 100), draws: renderer.info.render.calls, tris: renderer.info.render.triangles });
  api.testAnts = () => { const poops = air2.src.filter(s => s.kind === 'poop' && !s.gone); for (const s of poops) { if (brood.lives().filter(Boolean).length > 1) break; if (brood.clutches.has(s)) { for (const e of brood.clutches.get(s).list) e.age = max(e.age, 75); continue; } for (let i = 0; i < 12; i++) brood.lay(s, V(s.shape.x + 24 * cos(i), s.shape.y + 30, s.shape.z + 24 * sin(i)), UP); for (const e of brood.clutches.get(s).list) e.age = 75; } ants.soon(); };
  function render() { renderer.info.reset(); renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(postScene, postCam); }
  let slowFor = 0, avg = 16;
  function frame(ms, live) {
    const dt = min(.05, ms / 1000); if (live) sim(dt); sound(live); render();
    slow += (min(ms, 200) - slow) * .06; avg += (min(ms, 100) - avg) * .05; if (live && avg > 21) { if ((slowFor += ms) > 1500 && quality > .55) { quality *= .85; slowFor = 0; avg = 16; resize(); } } else slowFor = 0;
  }
  newWorld(window.TEST ? 3 : undefined); sim(.016);
  api.look = () => { life.tidy(); hazards.update(.016, camera.position); combed = 0; comb(0); moveSun(camera.position, true); scene.updateMatrixWorld(); };
  return Object.assign(api, { trace, normal, S, C, K, T, keys, smell: air2, brood, life, items, ants, geckos, hazards, setDetail, tour, grass, movable, press, hint, can, stats, newWorld, settle, launch, sim, render, frame, mouse, takeoff, startSound, renderer, camera, fly, rig, dist, nearest, get fps() { return 1000 / avg; } });
}
