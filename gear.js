// Silly things a serious fly can wear.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const { sin, cos, PI, random } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .55, ...o });
const add = (g, geo, m, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.scale.set(...s); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const rbox = (x, y, z, r) => new RoundedBoxGeometry(x, y, z, 5, r), canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// a webbing strap round an ellipse in the XY plane
function strap(a, b, wide, thick, from = 0, to = 2 * PI) {
  const pos = [], idx = [], n = 72; for (let i = 0; i <= n; i++) { const t = from + (to - from) * i / n, c = sin(t), s = cos(t); for (const [k, z] of [[0, -1], [1, -1], [1, 1], [0, 1]]) pos.push(c * (a + k * thick), s * (b + k * thick), z * wide / 2); if (i < n) for (let j = 0; j < 4; j++) { const p = i * 4 + j, q = i * 4 + (j + 1) % 4; idx.push(p, q, p + 4, q, q + 4, p + 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}

export function hydrationPack(level = .94) {
  const g = new THREE.Group(), shell = M(0xff6a13, { roughness: .7 }), dark = M(0x20242b, { roughness: .8, side: THREE.DoubleSide }), grey = M(0xc9ced3, { roughness: .35 });
  for (const z of [.62, -.5]) { const k = Math.sqrt(1 - (z / 1.5) ** 2); add(g, strap(1.27 * k + .02, 1.17 * k + .02, .24, .06), dark, [0, 0, z]); }
  const p = new THREE.Group(); p.position.set(0, .98, .02); p.rotation.x = -.04; g.add(p);
  add(p, rbox(1.5, .62, 1.95, .24), shell, [0, .22, 0]); add(p, rbox(1.2, .3, .72, .13), M(0x2b3038, { roughness: .75 }), [0, .6, -.52]);
  add(p, rbox(.98, .05, .06, .02), grey, [0, .765, -.24]); add(p, rbox(.1, .05, .26, .02), M(0xffe14a), [.42, .77, -.38], [0, .3, 0]);
  // clear bladder with real water in it
  add(p, new THREE.CapsuleGeometry(.42, .52, 8, 24), M(0xe8f8ff, { transparent: true, opacity: .3, roughness: .05, clearcoat: 1, depthWrite: false }), [0, .78, .38], [0, 0, PI / 2]).castShadow = false;
  const water = add(p, new THREE.CapsuleGeometry(.375, .52, 8, 24), M(0x1fa2f2, { roughness: .05, clearcoat: 1, emissive: 0x0a4a80, emissiveIntensity: .5 }), [0, .78, .38], [0, 0, PI / 2]);
  g.userData.level = u => { const k = Math.max(.04, u); water.scale.set(k, .55 + .45 * k, .97); water.position.y = .78 - .37 * (1 - k); }; g.userData.level(level);
  for (const [x, y, z, r] of [[-.2, .98, .52, .05], [.12, .92, .62, .035], [.28, 1, .45, .045]]) add(p, new THREE.SphereGeometry(r, 12, 8), M(0xffffff, { transparent: true, opacity: .75, roughness: .05 }), [x, y, z]);
  for (const x of [-.36, .36]) add(p, strap(.43, .44, .13, .035), dark, [x, .78, .38], [0, PI / 2, 0]);
  add(p, new THREE.CylinderGeometry(.15, .17, .16, 20), M(0x1b6fd0, { roughness: .3 }), [-.62, .84, .38], [0, 0, PI / 2]);
  // the tube goes over the shoulder, round the eye and into the mouth
  const path = new THREE.CatmullRomCurve3([V(.6, 1.78, .42), V(1.02, 1.92, .85), V(1.5, 1.55, 1.7), V(1.72, .3, 2.45), V(1.35, -.95, 2.85), V(.62, -1.5, 2.85), V(.2, -1.42, 2.62)]);
  add(g, new THREE.TubeGeometry(path, 80, .085, 12), M(0xbfeaff, { transparent: true, opacity: .5, roughness: .1, clearcoat: 1 })); add(g, new THREE.TubeGeometry(path, 80, .05, 8), M(0x1fa2f2, { emissive: 0x0a4a80, emissiveIntensity: .5 }));
  const end = path.getPoint(1), dir = path.getTangent(1), valve = add(g, new THREE.CylinderGeometry(.12, .15, .34, 16), M(0xffe14a, { roughness: .35, clearcoat: .6 }), end.toArray()); valve.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
  const ring = path.getPoint(.2); add(g, new THREE.TorusGeometry(.12, .035, 8, 18), dark, ring.toArray(), [.6, .5, 0]);
  return g; // goes on the thorax (body)
}

export function fannyPack() {
  const g = new THREE.Group(), teal = 0x00d2c6, pink = 0xff1f8f, yellow = 0xffe600, purple = 0x6a22d9;
  const nineties = canvas(1024, 512, (c, w, h) => { c.fillStyle = '#ff1f8f'; c.fillRect(0, 0, w, h); c.fillStyle = '#00d2c6'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * .62); c.lineTo(w, h * .3); c.lineTo(w, h); c.fill(); c.lineJoin = c.lineCap = 'round';
    let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647; c.lineWidth = 20;
    for (let i = 0; i < 9; i++) { const x = 40 + i * 112, y = 60 + r() * 370; c.save(); c.translate(x, y); c.rotate(r() * 6); c.strokeStyle = c.fillStyle = ['#ffe600', '#6a22d9', '#ffffff'][i % 3]; c.beginPath(); if (i % 3 === 0) { c.moveTo(-85, 0); for (let k = 1; k < 6; k++) c.lineTo(-85 + k * 34, k % 2 ? -36 : 0); c.stroke(); } else if (i % 3 === 1) { c.moveTo(0, -46); c.lineTo(42, 34); c.lineTo(-42, 34); c.closePath(); c.fill(); } else { c.arc(0, 0, 32, 0, 7); c.stroke(); } c.restore(); }
    c.fillStyle = '#6a22d9'; for (let i = 0; i < 70; i++) { c.beginPath(); c.arc(r() * w, r() * h, 6, 0, 7); c.fill(); } });
  const A = 1.3, B = 1.12; add(g, strap(A, B, .4, .07), M(yellow, { roughness: .7, side: THREE.DoubleSide })); add(g, strap(A + .02, B + .02, .14, .07), M(purple, { roughness: .7, side: THREE.DoubleSide }));
  // giant buckle, up where everyone can see it
  const bk = new THREE.Group(), at = -.62; bk.position.set(sin(at) * (A + .16), cos(at) * (B + .16), 0); bk.rotation.z = -at; g.add(bk); add(bk, rbox(.78, .16, .62, .07), M(0x15161a, { roughness: .3, clearcoat: .8 })); add(bk, rbox(.2, .1, .82, .05), M(teal, { roughness: .3, clearcoat: .8 }), [0, .05, 0]);
  // the bag, on the hip
  const bag = new THREE.Group(); bag.position.set(A + .42, -.12, -.12); bag.rotation.set(0, PI / 2, 0); bag.rotation.z = .06; g.add(bag);
  const s = new THREE.Shape(); s.moveTo(-1.12, .42); s.lineTo(1.12, .42); s.bezierCurveTo(1.32, .42, 1.3, .1, 1.18, -.12); s.bezierCurveTo(.95, -.62, .55, -.72, 0, -.72); s.bezierCurveTo(-.55, -.72, -.95, -.62, -1.18, -.12); s.bezierCurveTo(-1.3, .1, -1.32, .42, -1.12, .42);
  const body = new THREE.ExtrudeGeometry(s, { depth: .5, bevelEnabled: true, bevelSize: .13, bevelThickness: .15, bevelSegments: 6, curveSegments: 24 }); { const p = body.attributes.position, u = body.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + 1.45) / 2.9, (p.getY(i) + .9) / 1.5); }
  add(bag, body, M(0xffffff, { map: nineties, roughness: .42, clearcoat: .5, clearcoatRoughness: .3 }), [0, 0, -.25]);
  const pipe = new THREE.CatmullRomCurve3(s.getPoints(16).map(p => V(p.x * 1.09, p.y * 1.13 - .0, .33)), true); add(bag, new THREE.TubeGeometry(pipe, 120, .055, 8, true), M(yellow, { roughness: .35 }));
  // gaping zip, full of sugar
  add(bag, new THREE.CapsuleGeometry(.23, 1.35, 6, 18), M(0x2a0b3a, { roughness: .9 }), [0, .5, .02], [0, 0, PI / 2], [.35, 1, .95]);
  const tooth = rbox(.07, .07, .09, .02), metal = M(0xf4c542, { metalness: .9, roughness: .25 }); for (let i = 0; i < 17; i++) for (const k of [-1, 1]) { const u = i / 16 * 2 - 1; add(bag, tooth, metal, [u * .92, .575, .02 + k * (.24 * Math.sqrt(1 - u * u * .92) + .02)]); }
  const sugar = M(0xffffff, { roughness: .4, sheen: 1 }); for (const [x, y, z, a, b, k] of [[-.52, .68, .02, .4, .3, .34], [-.08, .74, .04, -.3, .7, .38], [.36, .68, -.02, .5, -.4, .33], [.12, 1.0, 0, .2, .2, .27]]) add(bag, rbox(k, k, k, .035), sugar, [x, y, z], [a, b, a]);
  const pull = new THREE.Group(); pull.position.set(.95, .56, .1); pull.rotation.set(.2, 0, -.5); bag.add(pull); add(pull, rbox(.16, .1, .2, .03), metal); add(pull, new THREE.TorusGeometry(.11, .03, 8, 18), metal, [.12, -.14, .1]); add(pull, rbox(.17, .42, .06, .03), M(0x7dff2a, { roughness: .3, clearcoat: 1 }), [.15, -.42, .12]);
  g.userData.swing = a => { pull.rotation.z = -.5 + a; };
  return g; // goes round the front of the abdomen
}

export function taserHat() {
  const g = new THREE.Group(), yellow = M(0xffd900, { roughness: .28, clearcoat: .9 }), metal = M(0xd5dade, { metalness: 1, roughness: .22 }), black = M(0x16171a, { roughness: .6 }), painted = [yellow];
  const dome = new THREE.SphereGeometry(.98, 32, 16, 0, 2 * PI, 0, PI / 2); add(g, dome, yellow, [0, 0, 0], [0, 0, 0], [1, .82, .95]);
  add(g, new THREE.CylinderGeometry(1.2, 1.24, .09, 36), yellow, [0, .02, .06], [0, 0, 0], [.98, 1, 1.02]); add(g, rbox(.3, .14, 1.75, .06), yellow, [0, .78, 0]); for (const x of [-.45, .45]) add(g, rbox(.14, .1, 1.4, .04), yellow, [x, .68, 0], [0, 0, -x * .6]);
  const sign = canvas(128, 128, c => { c.fillStyle = '#ffd900'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#111'; c.beginPath(); c.moveTo(64, 8); c.lineTo(122, 112); c.lineTo(6, 112); c.fill(); c.fillStyle = '#ffd900'; c.beginPath(); c.moveTo(72, 34); c.lineTo(46, 76); c.lineTo(62, 76); c.lineTo(54, 104); c.lineTo(84, 62); c.lineTo(67, 62); c.fill(); });
  add(g, new THREE.PlaneGeometry(.52, .52), M(0xffffff, { map: sign, roughness: .4 }), [0, .36, .93], [-.42, 0, 0]);
  const tips = [], prongs = new THREE.Group(); prongs.position.set(0, .8, 0); g.add(prongs);
  for (const s of [-1, 1]) { const p = new THREE.Group(); p.rotation.z = -s * .3; p.position.x = s * .2; prongs.add(p); add(p, new THREE.CylinderGeometry(.09, .13, .2, 12), black, [0, .08, 0]); add(p, new THREE.CylinderGeometry(.045, .06, .85, 10), metal, [0, .55, 0]); add(p, new THREE.SphereGeometry(.11, 14, 10), metal, [0, 1, 0]); const t = new THREE.Object3D(); t.position.y = 1; p.add(t); tips.push(t); }
  const N = 9, spark = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)), new THREE.LineBasicMaterial({ color: 0x8fe0ff })); spark.frustumCulled = false; prongs.add(spark);
  let spent = false;
  g.userData.tick = t => { spark.visible = !spent && sin(t * 7) + sin(t * 23) > -.3; if (!spark.visible) return; const a = spark.geometry.attributes.position; for (let i = 0; i < N; i++) { const u = i / (N - 1), e = sin(u * PI); a.setXYZ(i, -.5 + u, .95 + e * .1 + (random() - .5) * .22 * e, (random() - .5) * .22 * e); } a.needsUpdate = true; };
  g.userData.spend = v => { spent = v; spark.visible = !v; for (const m of painted) { m.color.set(v ? 0x1d1a16 : 0xffd900); m.roughness = v ? .95 : .28; m.clearcoat = v ? 0 : .9; } prongs.children.forEach((p, i) => { if (p.isGroup) p.rotation.x = v ? (i ? .9 : -.6) : 0; }); };
  g.userData.tip = o => tips[0].getWorldPosition(o); return g; // goes on the head
}

export function briefcase() { // hangs from its handle at the origin
  const g = new THREE.Group(), leather = canvas(256, 256, (c, w, h) => { c.fillStyle = '#7a4320'; c.fillRect(0, 0, w, h); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 2600; i++) { c.fillStyle = r() < .5 ? 'rgba(40,18,6,.16)' : 'rgba(190,120,70,.13)'; c.beginPath(); c.ellipse(r() * w, r() * h, 1 + r() * 5, 1 + r() * 2, r() * 3, 0, 7); c.fill(); } });
  const hide = M(0xffffff, { map: leather, bumpMap: leather, bumpScale: 1.5, roughness: .45, clearcoat: .35 }), edge = M(0x4a2511, { roughness: .5 }), brass = M(0xe0b040, { metalness: 1, roughness: .22 }), stitch = M(0xe9c58a, { roughness: .7 });
  const bottom = new THREE.Group(), lid = new THREE.Group(); g.add(bottom, lid); bottom.position.y = lid.position.y = -2.35;
  add(bottom, rbox(3, 1.95, .42, .12), hide, [0, .98, -.2]); add(lid, rbox(3, 1.95, .36, .12), hide, [0, .98, .19]); add(bottom, rbox(3.06, 2.01, .1, .05), edge, [0, .98, .0]);
  for (const x of [-1.42, 1.42]) for (const y of [.12, 1.84]) add(lid, rbox(.3, .3, .44, .06), brass, [x, y, .19]);
  for (const y of [.24, 1.72]) for (let i = 0; i < 15; i++) add(lid, rbox(.11, .025, .02, .01), stitch, [-1.12 + i * .16, y, .375]);
  for (const x of [-.85, .85]) { add(lid, rbox(.36, .3, .1, .04), brass, [x, 1.62, .4]); add(lid, rbox(.14, .2, .08, .03), brass, [x, 1.78, .46]); }
  add(g, new THREE.TorusGeometry(.42, .085, 10, 24, PI), edge, [0, -.4, 0]); for (const x of [-.42, .42]) add(g, new THREE.CylinderGeometry(.1, .1, .12, 12), brass, [x, -.38, 0]);
  add(lid, new THREE.PlaneGeometry(.62, .2), M(0xffffff, { map: canvas(192, 64, c => { c.fillStyle = '#e0b040'; c.fillRect(0, 0, 192, 64); c.fillStyle = '#3a2408'; c.font = 'bold 44px serif'; c.textAlign = 'center'; c.fillText('M.D.', 96, 48); }), metalness: .6, roughness: .35 }), [0, 1.35, .379]); // Musca domestica
  g.userData.open = a => { lid.rotation.x = a; }; return g;
}
