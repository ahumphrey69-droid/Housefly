// Housefly model. 1 unit = 1 mm. +Z is forward, +Y up, feet rest on y = 0.
import * as THREE from 'three';

const { sin, cos, abs, exp, PI, max, min, floor, hypot, sign, pow } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// repeatable randomness, so every fly built from one seed looks the same
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function noise(x, y, z) {
  const X = floor(x), Y = floor(y), Z = floor(z);
  let a = x - X, b = y - Y, c = z - Z;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const h = (i, j, k) => hash(X + i, Y + j, Z + k);
  return mix(mix(mix(h(0,0,0), h(1,0,0), a), mix(h(0,1,0), h(1,1,0), a), b), mix(mix(h(0,0,1), h(1,0,1), a), mix(h(0,1,1), h(1,1,1), a), b), c);
}

// ---------- body parts: a sphere pushed into shape, painted texel by texel ----------
const dirOf = (u, v) => { const p = (u - .5) * 2 * PI, t = v * PI; return [sin(t) * sin(p), sin(t) * cos(p), cos(t)]; };

function blob(shape, paint, { nu = 96, nv = 64, tw = 768, th = 384, mat = {} } = {}) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv;
    pos.push(...shape(...dirOf(u, v))); uv.push(u, v);
    if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal, t = V();
  for (let j = 0; j <= nv; j++) { // close the seam under the belly
    const a = j * (nu + 1), b = a + nu;
    t.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, t.x, t.y, t.z); n.setXYZ(b, t.x, t.y, t.z);
  }
  const col = new Uint8Array(tw * th * 4), bump = new Uint8Array(tw * th * 4);
  for (let y = 0, k = 0; y < th; y++) for (let x = 0; x < tw; x++, k += 4) {
    const d = dirOf(x / tw, (y + .5) / th), p = shape(...d), c = paint(d, p);
    for (let q = 0; q < 3; q++) col[k + q] = clamp(c[q]) * 255;
    bump[k] = 128; bump[k + 1] = clamp(c[4]) * 255; bump[k + 2] = 0; // g: roughness
    bump[k] = clamp(c[3]) * 255;                                       // r: height
    col[k + 3] = bump[k + 3] = 255;
  }
  const tex = (data, srgb) => {
    const m = new THREE.DataTexture(data, tw, th);
    m.wrapS = THREE.RepeatWrapping; m.magFilter = THREE.LinearFilter; m.minFilter = THREE.LinearMipmapLinearFilter;
    m.generateMipmaps = true; m.anisotropy = 8; if (srgb) m.colorSpace = THREE.SRGBColorSpace; m.needsUpdate = true; return m;
  };
  const hb = tex(bump);
  const mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: tex(col, true), bumpMap: hb, bumpScale: 1.6, roughnessMap: hb, roughness: 1, metalness: 0, ...mat }));
  mesh.castShadow = mesh.receiveShadow = true; mesh.userData.shape = shape;
  return mesh;
}

// ---------- hair ----------
const hairGeo = (() => { // unit-long tapered bristle, curving toward +Z
  const S = 3, R = 3, pos = [], idx = [];
  for (let i = 0; i <= S; i++) { const t = i / S, r = (1 - t) * .96 + .04;
    for (let j = 0; j < R; j++) { const a = j / R * 2 * PI; pos.push(cos(a) * r, t, sin(a) * r); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
})();
const hairMat = new THREE.MeshStandardMaterial({ color: 0x0d0b0a, roughness: .38 });
hairMat.onBeforeCompile = s => { // bend after the instance scale, so thickness doesn't affect the curve
  s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
    transformed = (instanceMatrix * vec4(transformed,1.)).xyz;
    transformed += normalize(instanceMatrix[2].xyz) * length(instanceMatrix[1].xyz) * position.y * position.y * .38;
    vec4 mvPosition = modelViewMatrix * vec4(transformed,1.); gl_Position = projectionMatrix * mvPosition;`);
};
function hairs(list, mat = hairMat) { // list: {p, n, back, len, r, lean}
  const m = new THREE.InstancedMesh(hairGeo, mat, list.length), M = new THREE.Matrix4();
  list.forEach((h, i) => {
    const back = h.back.clone().addScaledVector(h.n, -h.back.dot(h.n)).normalize();
    const y = h.n.clone().addScaledVector(back, h.lean ?? .8).normalize();
    const x = y.clone().cross(back).normalize(), z = x.clone().cross(y);
    M.makeBasis(x.multiplyScalar(h.r), y.multiplyScalar(h.len), z.multiplyScalar(h.r)).setPosition(h.p); m.setMatrixAt(i, M);
  });
  m.frustumCulled = false; return m;
}
function onSurface(shape, d) { // point and outward normal at a direction
  const l = hypot(...d); d = d.map(q => q / l);
  const a = abs(d[1]) < .9 ? V(0, 1, 0) : V(1, 0, 0), D = V(...d), t1 = a.cross(D).normalize(), t2 = D.clone().cross(t1), e = .01;
  const at = q => { q.normalize(); return V(...shape(q.x, q.y, q.z)); };
  const p = at(D.clone()), n = at(D.clone().addScaledVector(t1, e)).sub(p).cross(at(D.clone().addScaledVector(t2, e)).sub(p)).normalize();
  if (n.dot(D) < 0) n.negate();
  return { p, n };
}
const BACK = V(0, 0, -1);
function fuzz(shape, count, len, r, keep = () => true, lean = 1.1) {
  const out = [];
  while (out.length < count) {
    const z = rnd() * 2 - 1, a = rnd() * 2 * PI, s = Math.sqrt(1 - z * z), d = [s * sin(a), s * cos(a), z];
    if (!keep(d)) continue;
    out.push({ ...onSurface(shape, d), back: V((rnd() - .5) * .5, -.15, -1), len: len * (.6 + rnd() * .8), r: r * (.7 + rnd() * .6), lean: lean * (.7 + rnd() * .6) });
  }
  return out;
}

// ---------- shapes and paint ----------
const thoraxShape = (x, y, z) => {
  const q = (v, e) => sign(v) * pow(abs(v), e);
  let k = 1 - .035 * exp(-pow((z + .02) / .05, 2)) * smooth(.1, .5, y) - .03 * exp(-pow((abs(x) - .86) / .05, 2)) * smooth(.2, .5, y);
  return [q(x, .92) * 1.24 * k, (y > 0 ? q(y, .9) * 1.14 : y * 1.12) * k, q(z, .94) * 1.5];
};
const thoraxPaint = ([x, y, z], [px, py, pz]) => {
  const n = noise(px * 9, py * 9, pz * 9), f = noise(px * 46, py * 46, pz * 46), w = (noise(px * 5, 3, pz * 5) - .5) * .09;
  let c = mix3([.36, .355, .335], [.56, .55, .515], n * .75 + f * .25);              // ash-grey dusting
  const top = smooth(.25, .5, y), ax = abs(px) + w;
  const st = max(1 - smooth(.06, .115, abs(ax - .2)), (1 - smooth(.085, .15, abs(ax - .6))) * (1 - .55 * exp(-pow(pz / .12, 2))));
  c = mix3(c, [.045, .042, .042], st * top * .94);                                   // the four stripes
  const side = 1 - smooth(-.1, .3, y), plate = noise(px * 2.6 + 9, py * 3.4, pz * 3.4);
  c = mix3(c, mix3([.13, .12, .11], [.42, .41, .38], smooth(.35, .62, plate)), side * .85);
  return [...c, .45 + .35 * f + .2 * n - .3 * exp(-pow((plate - .48) / .03, 2)) * side, mix(.62, .34, st * top) + f * .12];
};
const SEG = [-.62, -.12, .34, .72];
const abdomenShape = (x, y, z) => {
  const s = -z, tail = smooth(.1, 1, s); let k = 1 - .2 * tail;
  for (const b of SEG) k += .028 * exp(-pow((s - b + .07) / .1, 2)) - .035 * exp(-pow((s - b) / .025, 2));
  if (y < 0) k *= 1 - .05 * exp(-pow(x / .3, 2));
  return [x * 1.3 * k, y * 1.1 * k - .3 * tail * tail, z * 1.95];
};
const abdomenPaint = ([x, y, z], [px, py, pz]) => {
  const s = -z, n = noise(px * 7, py * 7, pz * 7), f = noise(px * 44, py * 44, pz * 44);
  let edge = 0, band = 0; SEG.forEach((b, i) => { edge = max(edge, exp(-pow((s - b + .02) / .045, 2))); if (s > b) band = i + 1; });
  const buff = smooth(.12, .62, abs(x)) * (1 - smooth(.15, .75, s)) , a = Math.atan2(px, py);
  let c = mix3([.27, .255, .225], [.5, .48, .42], n * .6 + f * .3);
  const chk = smooth(-.25, .25, sin(a * 5.2 + band * PI) + (n - .5) * 1.1);            // shifting chequer pattern
  c = mix3(c, [.1, .092, .085], chk * .62 * smooth(-.2, .15, y));
  c = mix3(c, mix3([.46, .33, .17], [.68, .55, .34], n), buff * .8);                  // yellow flanks
  c = mix3(c, [.04, .036, .034], (1 - smooth(.07, .17, abs(px) + (n - .5) * .08)) * smooth(.1, .4, y) * .95);
  c = mix3(c, [.06, .05, .045], edge * .7);
  if (y < -.3) c = mix3(c, [.62, .5, .3], smooth(-.3, -.8, y) * .6);
  return [...c, .4 + .4 * f + .2 * n - edge * .3, .42 + f * .16];
};
const headShape = (x, y, z) => [x * 1.06, y * (y > 0 ? .88 : .95) , (z > 0 ? z * .62 * (1 - .12 * exp(-pow(x / .3, 2)) * smooth(.3, -.2, y)) : z * .46)];
const headPaint = ([x, y, z], [px, py, pz]) => {
  const f = noise(px * 40, py * 40, pz * 40), n = noise(px * 8, py * 8, pz * 8);
  let c = mix3([.5, .47, .4], [.8, .77, .68], n * .6 + f * .4);                       // silvery face
  c = mix3(c, [.2, .19, .18], smooth(.1, -.25, z));
  c = mix3(c, [.05, .035, .03], (1 - smooth(.13, .19, abs(px))) * smooth(.12, .3, y) * smooth(-.3, 0, z));
  c = mix3(c, [.3, .22, .15], (1 - smooth(.12, .3, abs(px))) * smooth(-.35, -.75, y) * .7);
  return [...c, .5 + .3 * f, .5 + f * .2];
};
const scutShape = (x, y, z) => [x * .68 * (1 - .22 * smooth(0, 1, -z)), y * .3, z * .56];
const scutPaint = ([x, y, z], [px, py, pz]) => { const n = noise(px * 12, py * 12, pz * 12), f = noise(px * 46, py * 46, pz * 46);
  return [...mix3(mix3([.36, .355, .33], [.56, .55, .5], n), [.09, .08, .075], (1 - smooth(.1, .24, abs(px))) * .75), .45 + .4 * f, .55]; };

// ---------- wing ----------
const WL = 5.7, WC = 2.45, V0 = .36;
function wingTexture() {
  const W = 1024, H = 480, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const m = 8, X = u => m + u * (W - 2 * m), Y = v => m + v * (H - 2 * m);
  const path = (g, a) => { g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); for (let i = 2; i < a.length; i += 6) g.bezierCurveTo(X(a[i]), Y(a[i+1]), X(a[i+2]), Y(a[i+3]), X(a[i+4]), Y(a[i+5])); };
  const outline = [0,.3, .05,.16,.2,.06,.45,.05, .75,.04,.97,.14,.995,.4, 1,.62,.85,.86,.62,.95, .45,1,.3,.97,.245,.83, .21,.93,.1,.9,.07,.7, .05,.55,.01,.45,0,.3];
  const veins = [
    [5.5, [.02,.32, .15,.2,.28,.13,.38,.055]], [7, [.03,.33, .2,.24,.42,.16,.56,.05]],
    [5.5, [.1,.31, .3,.28,.62,.24,.89,.17]], [6, [.12,.33, .35,.41,.7,.4,.985,.34]],
    [6, [.05,.38, .25,.5,.45,.57,.72,.585, .8,.59,.83,.44,.978,.37]],
    [4.5, [.46,.387, .46,.44,.465,.5,.47,.553]], [4.5, [.665,.583, .64,.65,.66,.7,.62,.785]],
    [5, [.06,.42, .2,.62,.4,.75,.62,.785, .67,.8,.7,.83,.73,.9]], [4, [.06,.46, .15,.66,.25,.78,.4,.88]]];
  const c = mk(), g = c.getContext('2d');
  path(g, outline); g.save(); g.clip();
  const film = g.createLinearGradient(0, 0, W, H); // membrane, amber at the root with faint oil-film colour
  [[0,'rgba(170,120,50,.62)'],[.16,'rgba(180,160,120,.34)'],[.38,'rgba(170,190,190,.25)'],[.55,'rgba(190,170,200,.25)'],[.72,'rgba(170,200,185,.25)'],[1,'rgba(195,180,170,.27)']].forEach(s => film.addColorStop(...s));
  g.fillStyle = film; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(50,35,25,${.05 + rnd() * .12})`; g.fillRect(rnd() * W, rnd() * H, 2.4, 1.1); }
  g.lineCap = 'round';
  for (const [w, a] of veins) { path(g, a); g.strokeStyle = 'rgba(95,60,30,.25)'; g.lineWidth = w * 2.6; g.stroke(); path(g, a); g.strokeStyle = 'rgba(46,28,16,.96)'; g.lineWidth = w; g.stroke(); }
  g.restore();
  path(g, outline); g.strokeStyle = 'rgba(70,48,30,.75)'; g.lineWidth = 2.5; g.stroke();
  path(g, outline.slice(0, 14)); g.strokeStyle = 'rgba(28,18,12,1)'; g.lineWidth = 9; g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function wingGeo() {
  const g = new THREE.PlaneGeometry(1, 1, 44, 18), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i);
    const fold = .05 * sin(v * 17) * (1 - u * .8) * smooth(0, .12, u);
    p.setXYZ(i, u * WL, .32 * sin(u * PI * .9) * (1 - v * .5) - .2 * v * v * u + fold + .035 * sin(u * 9 + v * 6) * v, (V0 - v) * WC);
  }
  g.computeVertexNormals(); return g;
}

// ---------- the fly ----------
export function createFly({ game = false } = {}) {
  const HQ = game ? .4 : 1, EYE = game ? 9 : 15, thick = game ? 1.45 : 1; // the game copy has fewer hairs and lenses
  seed = 7;
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), sway = new THREE.Group();
  root.add(body);
  const C = V(0, 2.35, .6); body.position.copy(C); // body pivots about the thorax
  const put = (o, x, y, z, parent = body) => { o.position.set(x, y, z); parent.add(o); return o; };
  const std = (color, roughness = .45, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, ...extra });
  const add = (parent, geo, mat, p, s, r) => { const m = new THREE.Mesh(geo, mat); if (p) m.position.set(...p); if (s) m.scale.set(...s); if (r) m.rotation.set(...r); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const ball = new THREE.SphereGeometry(1, 24, 16);

  // thorax and scutellum
  const thorax = put(blob(thoraxShape, thoraxPaint, { mat: { bumpScale: 2 } }), 0, 0, 0);
  thorax.add(hairs(fuzz(thoraxShape, 1500 * HQ, .17, .0075 * thick, d => d[2] > -.93 && (d[1] > -.1 || rnd() < .35))));
  const big = (shape, d, len, r = .02, lean = .9, back = BACK) => ({ ...onSurface(shape, d), back, len, r, lean });
  const tb = [];
  for (const s of [-1, 1]) {
    for (const z of [.72, .45, .15, -.2, -.5, -.78]) tb.push(big(thoraxShape, [s * .34, .8, z], .5 + (.72 - z) * .22));
    for (const z of [.55, .1, -.35, -.65]) tb.push(big(thoraxShape, [s * .78, .62, z], .62, .021));
    for (const [y, z] of [[.3, .72], [.36, .3], [.28, -.05], [.05, -.45], [.1, .5], [-.05, -.2]]) tb.push(big(thoraxShape, [s, y, z], .55, .019, .8));
  }
  thorax.add(hairs(tb));
  const scut = put(blob(scutShape, scutPaint, { nu: 48, nv: 32, tw: 256, th: 128 }), 0, .72, -1.42); scut.rotation.x = -.16;
  scut.add(hairs([...fuzz(scutShape, 160, .15, .0075, d => d[1] > 0), ...[-1, 1].flatMap(s => [[.9, .25, .1, .7], [.75, .25, -.6, .95], [.24, .25, -1, .95]].map(([x, y, z, l]) => big(scutShape, [s * x, y, z], l, .022, 1.5)))]));

  // abdomen
  put(sway, 0, -.1, -1.15);
  const abd = put(blob(abdomenShape, abdomenPaint, { mat: { clearcoat: .25, clearcoatRoughness: .45 } }), 0, -.12, -1.5, sway);
  const ab = fuzz(abdomenShape, 1500 * HQ, .2, .0075 * thick, d => d[2] < .8 && (d[1] > -.4 || rnd() < .3), 1.5);
  for (const b of SEG.slice(1)) for (let i = 0; i < 26; i++) { const a = (i / 25 - .5) * 4.2, s = Math.sqrt(1 - b * b); ab.push(big(abdomenShape, [s * sin(a), s * cos(a), -b + .03], .34 + b * .3, .014, 1.3)); }
  for (let i = 0; i < 22; i++) { const a = i / 22 * 2 * PI; ab.push(big(abdomenShape, [.4 * sin(a), .4 * cos(a), -.92], .6, .015, .8)); }
  abd.add(hairs(ab));

  // egg-laying tube: three sleeves that slide out of the tip of the abdomen
  const ovi = new THREE.Group(), sleeves = [], tip = new THREE.Object3D(); ovi.position.set(0, -.34, -1.8); abd.add(ovi); let sleeveIn = ovi;
  for (const [r, l] of [[.26, .62], [.2, .6], [.14, .55]]) { const s = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(r * .9, r, l, 14), std(0xd9b98f, .4, { clearcoat: .5 })); m.rotation.x = -PI / 2; m.position.z = -l / 2; s.add(m); sleeveIn.add(s); sleeves.push([s, l]); sleeveIn = s; }
  tip.position.z = -.55; sleeveIn.add(tip);

  // head
  put(head, 0, -.02, 1.42);
  add(body, ball, std(0x4a453c, .7), [0, -.02, 1.45], [.42, .42, .35]);
  const hs = put(blob(headShape, headPaint, { nu: 64, nv: 48, tw: 512, th: 256 }), 0, 0, .52, head);
  hs.add(hairs(fuzz(headShape, 260, .13, .007, d => d[1] < -.1 || d[2] < -.1, .5)));
  const hb = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) { const t = i / 6; hb.push(big(headShape, [s * .24, .95 - t * .72, .2 + t * .8], .34 + .1 * sin(i * 2), .013, .4, V(-s * .9, .35, .1))); }
    hb.push(big(headShape, [s * .3, 1, -.1], .62, .018, .3, V(s * .3, 0, -1)), big(headShape, [s * .5, .95, -.2], .5, .016, .3, V(s, 0, -.6)), big(headShape, [s * .1, 1, .05], .42, .014, .3, V(s * .5, 0, 1)));
    hb.push(big(headShape, [s * .3, -.62, .78], .55, .017, .3, V(-s * .6, -.6, .2)));
    for (let i = 0; i < 5; i++) hb.push(big(headShape, [s * (.34 + i * .05), -.68 - i * .05, .7 - i * .12], .3, .012, .3, V(0, -1, .1)));
  }
  hs.add(hairs(hb));
  for (const [x, z] of [[0, .16], [-.075, .03], [.075, .03]]) add(hs, ball, std(0x7a2410, .08, { clearcoat: 1 }), [x, .872, z], [.045, .04, .045]);

  const balloon = add(head, ball, std(0xe9dcc0, .25, { transparent: true, opacity: .82, clearcoat: 1 }), [0, .3, 1.02], [.01, .01, .01]); // pushes the lid off at birth

  // compound eyes: about two thousand real lenses each, hexagonally packed
  const seen = new Set(), dirs = [], ico = new THREE.IcosahedronGeometry(1, EYE).attributes.position;
  for (let i = 0; i < ico.count; i++) { const k = [ico.getX(i), ico.getY(i), ico.getZ(i)].map(q => q.toFixed(3) * 1 + 0).join(); if (!seen.has(k)) { seen.add(k); dirs.push(V(ico.getX(i), ico.getY(i), ico.getZ(i))); } }
  const lens = new THREE.SphereGeometry(1, 6, 2, 0, 2 * PI, 0, PI / 2);
  const eyeMat = std(0xffffff, .2, { clearcoat: .7, clearcoatRoughness: .18, iridescence: .55, iridescenceIOR: 1.5, iridescenceThicknessRange: [180, 420], envMapIntensity: .9 });
  const R = V(.5, .8, .56), ew = std(0x2a0705, .6);
  for (const s of [-1, 1]) {
    const eye = put(new THREE.Group(), s * .7, .06, .5, head); eye.rotation.set(-.08, s * .22, s * .13);
    add(eye, ball, ew, null, [R.x * .985, R.y * .985, R.z * .985]);
    const use = dirs.filter(d => d.x * s > -.62), im = new THREE.InstancedMesh(lens, eyeMat, use.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    use.forEach((d, i) => {
      const p = d.clone().multiply(R), n = V(d.x / R.x, d.y / R.y, d.z / R.z).normalize();
      const w = .066 * 16 / (EYE + 1) * pow(R.x * R.y * R.z, 1 / 3) / .6;
      M.compose(p.addScaledVector(n, -.012), q.setFromUnitVectors(UP, n), V(w * .72, .034, w * .72)); im.setMatrixAt(i, M);
      c.setRGB(.1 + .04 * d.y + rnd() * .035, .012 + .008 * d.y + rnd() * .006, .007 + rnd() * .004); im.setColorAt(i, c);
    });
    im.castShadow = true; im.frustumCulled = false; eye.add(im);
    // silver rim around the eye
    const rim = []; for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * PI, d = V(-s * .55, .83 * cos(a), .83 * sin(a)); rim.push({ p: d.clone().multiply(R).multiplyScalar(1.02), n: d.clone(), back: V(0, 0, -1), len: .1, r: .006, lean: .3 }); }
    eye.add(hairs(rim));
  }

  // antennae with their feathered bristle
  const antennae = [];
  for (const s of [-1, 1]) {
    const a = put(new THREE.Group(), s * .12, .2, 1.05, head), brown = std(0x3a2517, .55), grey = std(0x5c5348, .7); antennae.push(a);
    a.rotation.set(-.25, 0, s * .1);
    add(a, ball, brown, [0, .03, 0], [.065, .06, .07]); add(a, ball, brown, [0, -.06, .05], [.075, .09, .075]); add(a, ball, grey, [0, -.28, .06], [.08, .19, .075]);
    const from = V(s * .05, -.16, .1), dir = V(s * .72, .22, .66).normalize(), ar = [];
    ar.push({ p: from, n: dir, back: UP, len: .62, r: .013, lean: .05 });
    for (let i = 1; i < 13; i++) for (const k of [-1, 1]) { const t = i / 13; ar.push({ p: from.clone().addScaledVector(dir, t * .6).add(V(0, .22 * t * t, 0)), n: V(-dir.z * k * s * .4, k, dir.x * k * .4).normalize(), back: dir, len: .19 * (1 - t * .55), r: .005, lean: .6 }); }
    a.add(hairs(ar));
  }

  // sponging mouthparts
  const prob = put(new THREE.Group(), 0, -.72, .72, head), hau = new THREE.Group();
  const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
  add(prob, lathe([[.12, -.5], [.19, -.35], [.27, -.1], [.3, .1]]), std(0x6b5a44, .6));
  put(hau, 0, -.46, 0, prob);
  add(hau, lathe([[.1, -.5], [.13, -.3], [.14, -.1], [.1, .04]]), std(0x2b1c12, .3, { clearcoat: .5 }));
  const pad = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#b08a5c'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#54371f'; for (let i = 0; i < 16; i++) g.fillRect(i * 8, 0, 3, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  for (const s of [-1, 1]) { add(hau, ball, std(0xffffff, .35, { map: pad, bumpMap: pad, bumpScale: 2, clearcoat: .6 }), [s * .11, -.56, .02], [.15, .1, .24], [0, 0, s * .25]); add(prob, ball, std(0x2b1c12, .5), [s * .2, -.32, .2], [.035, .17, .04], [-.5, 0, s * .2]); }

  // wings, balancers and the pale scales under the wing root
  const wt = wingTexture(), wg = wingGeo(), GH = 7, wings = [], halteres = [];
  const wingMat = o => new THREE.MeshPhysicalMaterial({ map: wt, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, roughness: .22, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [250, 250], clearcoat: 1, clearcoatRoughness: .15, envMapIntensity: 1.5 });
  const solidMat = wingMat(1), ghostMat = wingMat(.2);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = q => { // veins cast full shadow, the clear membrane about a third
    q.uniforms.wingTex = { value: wt };
    q.vertexShader = 'varying vec2 wuv;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwuv = uv;');
    q.fragmentShader = 'varying vec2 wuv; uniform sampler2D wingTex;\n' + q.fragmentShader.replace('#include <map_fragment>', 'float wa = texture2D(wingTex, wuv).a; if (wa < .08 || (wa < .6 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.99, 78.23))) * 43758.5) > .34)) discard;');
  };
  for (const s of [-1, 1]) {
    const side = new THREE.Group(); side.scale.x = s; body.add(side);
    const set = [];
    for (let i = 0; i <= GH; i++) { const m = new THREE.Mesh(wg, i ? ghostMat : solidMat); m.position.set(.98, .62, -.28); m.rotation.order = 'YZX'; m.renderOrder = 2; m.customDepthMaterial = depth; m.castShadow = !i; side.add(m); set.push(m); }
    wings.push(set);
    add(side, ball, std(0x3c332a, .5), [1.0, .6, -.25], [.17, .13, .24]);
    const cal = std(0xe9dfc4, .5, { transparent: true, opacity: .9, side: THREE.DoubleSide });
    add(side, new THREE.SphereGeometry(1, 20, 8, 0, 2 * PI, 0, 1.1), cal, [.98, .2, -.95], [.42, .14, .5], [0, .3, -.35]);
    add(side, new THREE.SphereGeometry(1, 20, 8, 0, 2 * PI, 0, 1.1), cal, [1.0, .36, -.72], [.32, .12, .36], [0, .3, -.3]);
    const h = new THREE.Group(); h.position.set(.86, -.02, -.98); side.add(h); halteres.push(h);
    add(h, lathe([[.03, 0], [.018, .2], [.02, .34]], 8), std(0xcdb88a, .5)).rotation.z = -PI / 2;
    add(h, ball, std(0xeadba8, .4), [.4, 0, 0], [.1, .075, .075]);
  }

  // legs: hip, thigh, shin, five-part foot with claws and sticky pads
  const legMat = std(0x17120f, .36, { clearcoat: .35, clearcoatRoughness: .4 }), padMat = std(0xd9c9a0, .55), clawMat = std(0x0a0706, .2);
  const SPEC = [ // hip (in body space), femur, tibia, foot length, resting foot
    { hip: V(.5, -.78, .95), a: 1.6, b: 1.5, c: 1.35, foot: V(1.95, 0, 3.75), out: V(.45, 0, 1), fly: V(.75, 1.15, 3.1), fout: V(-.2, -.7, .5) },
    { hip: V(.62, -.92, .05), a: 1.85, b: 1.9, c: 1.6, foot: V(3.75, 0, .75), out: V(1, 0, .12), fly: V(2.1, -.35, -.35), fout: V(.3, -.9, -.5) },
    { hip: V(.56, -.86, -.72), a: 2.0, b: 2.15, c: 1.75, foot: V(2.75, 0, -3.3), out: V(.55, 0, -1), fly: V(1.25, -.5, -3.7), fout: V(.1, -.5, -1) }];
  const legs = [];
  const seg = (len, prof, n, hl, hr) => {
    const g = new THREE.Group(), m = add(g, lathe(prof.map(([r, t]) => [r, t * len]), 12), legMat), hs = [];
    const rad = t => { let i = 1; while (i < prof.length - 1 && prof[i][1] < t) i++; const [r0, t0] = prof[i - 1], [r1, t1] = prof[i]; return mix(r0, r1, clamp((t - t0) / (t1 - t0))); };
    for (let i = 0; i < n; i++) { const t = .05 + .92 * rnd(), a = rnd() * 2 * PI, N = V(cos(a), 0, sin(a)), b = rnd() < .13 ? 1.9 : 1; hs.push({ p: N.clone().multiplyScalar(rad(t) * .95).setY(t * len), n: N, back: UP, len: hl * b * (.6 + rnd() * .7), r: hr * b, lean: 1.1 }); }
    g.add(hairs(hs)); root.add(g); return g;
  };
  SPEC.forEach((S, i) => { for (const s of [-1, 1]) {
    const L = { ...S, s, i, phase: ((i + (s > 0)) % 2) * .5 };
    L.coxa = add(root, ball, legMat);
    L.fem = seg(S.a, [[.02, -.03], [.12, .02], [.185, .22], [.18, .5], [.12, .85], [.09, .97], [.02, 1.03]], 90, .16, .009);
    L.tib = seg(S.b, [[.02, -.03], [.085, .02], [.075, .2], [.085, .6], [.1, .93], [.03, 1.02]], 85, .16, .009);
    const tp = [[.02, 0]]; let t = 0; [.42, .2, .14, .1, .14].forEach((k, j) => { tp.push([.04, t + .012], [.062 - j * .004, t + k * .75], [.058 - j * .003, t + k - .012]); t += k; }); tp.push([.02, 1]);
    L.tar = seg(S.c, tp, 75, .1, .007);
    for (const k of [-1, 1]) {
      const claw = add(L.tar, new THREE.TorusGeometry(.09, .016, 6, 10, 1.9), clawMat, [k * .045, S.c + .01, -.05], [1, 1, 1], [0, PI / 2 + k * .35, 0]); claw.castShadow = false;
      add(L.tar, ball, padMat, [k * .06, S.c + .045, -.035], [.045, .075, .022], [.5, 0, -k * .35]);
    }
    legs.push(L);
  } });

  // strings of whatever it has stepped in, one per foot
  const gooMat = std(0xffffff, .12, { clearcoat: 1, transparent: true, opacity: .92 }), goo = legs.map(() => { const s = new THREE.Mesh(new THREE.CylinderGeometry(.1, .3, 1, 10), gooMat), b = new THREE.Mesh(ball, gooMat); b.scale.set(.42, .13, .42); s.visible = b.visible = false; root.add(s, b); return { s, b }; });
  const PULLS = [[.5, .7, 0, 1.7], [1.35, .7, 3, 1.6], [2.25, .8, 1, 1.5], [3.3, .95, 4, 1.25], [4.55, 1.15, 0, 1], [6, 1.25, 5, .65]]; // start, length, which leg, how high: getting weaker
  const pullOf = (id, d) => { let h = 0; for (const [a, l, k, up] of PULLS) if (k === id && d > a && d < a + l) { const u = (d - a) / l; h = up * (u < .72 ? smooth(0, .72, u) * (1 + .05 * sin(d * 70)) : 1 - smooth(.72, .9, u)); } return h; };

  // ---------- pose ----------
  const orient = (g, a, b, tw) => { // Y axis along a->b, local -Z facing the ground so claws point down
    const y = b.clone().sub(a).normalize(), z = UP.clone().addScaledVector(y, -y.y); if (z.lengthSq() < 1e-4) z.set(0, 0, 1); z.normalize();
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); g.position.copy(a);
  };
  function poseLeg(L, foot, out) {
    const hip = L.hip.clone().setX(L.hip.x * L.s).applyMatrix4(body.matrix);
    const ank = foot.clone().addScaledVector(out, -L.c), d = ank.clone().sub(hip); let D = d.length();
    const m = (L.a + L.b) * .995; if (D > m) { d.multiplyScalar(m / D); D = m; ank.copy(hip).add(d); }
    d.divideScalar(D);
    const x = (L.a * L.a - L.b * L.b + D * D) / (2 * D), h = Math.sqrt(max(0, L.a * L.a - x * x));
    const pole = V(L.s * .45, 1, 0).addScaledVector(d, -V(L.s * .45, 1, 0).dot(d)).normalize();
    const knee = hip.clone().addScaledVector(d, x).addScaledVector(pole, h);
    L.coxa.position.copy(hip).add(V(0, .08, 0)); L.coxa.scale.set(.2, .26, .2);
    orient(L.fem, hip, knee); orient(L.tib, knee, ank); orient(L.tar, ank, ank.clone().add(out)); return ank.add(out);
  }

  const skins = [thorax.material, abd.material, hs.material, scut.material, legMat], LAST = [4, 1, 5, 0, 2, 3]; // the order the legs give up in
  const gust = (d, a, b) => smooth(a, a + .1, d) * (1 - smooth(b - .15, b, d)), pedal = d => max(1 - smooth(1.4, 1.8, d), .75 * gust(d, 2.25, 2.85), .5 * gust(d, 3.4, 3.75), .3 * gust(d, 4.6, 4.85), .2 * gust(d, 5.2, 5.5));
  const S = { t: 0, air: 0, walk: 0, rub: 0, flap: 0, gait: 0, look: 0, lookTo: 0, next: 1, tilt: 0 };
  const state = { mode: 'stand', time: 1, speed: 6, stride: 1.5, reach: 0, lookX: 0, lookY: 0, glow: 0, feed: 0, sniff: 0, brace: 0, limp: 0, dead: -1, buzz: 0, lay: 0, push: 0, full: 0, hold: 0, stuck: -1, goo: 0x000000, pale: 0, tuck: 0, wing: 1, balloon: 0 }; // mode: stand | walk | rub | fly ; time: 1 = real, .02 = slow motion
  const wingPose = (m, th, el, ro) => m.rotation.set(ro, th, el);

  function update(dt) {
    const sdt = dt * state.time, ease = (k, v) => S[k] += (v - S[k]) * (1 - exp(-dt * (game ? 15 : 7) * max(.35, state.time)));
    S.t += sdt; const t = S.t, mode = state.mode;
    ease('air', +(mode === 'fly')); ease('walk', +(mode === 'walk')); ease('rub', +(mode === 'rub'));
    const { air, walk, rub } = S;
    if (S.t > S.next) { S.lookTo = (rnd() - .5) * .5; S.tilt = (rnd() - .5) * .25; S.next = S.t + .5 + rnd() * 2.2; }
    S.look += (S.lookTo - S.look) * (1 - exp(-sdt * 22));
    S.gait += sdt * state.speed * .55;

    if (!game) root.position.y = air * (2.6 + .22 * sin(t * 2.1) + .1 * sin(t * 5.3));
    body.position.set(0, C.y + walk * .05 * sin(S.gait * 4 * PI) - rub * .1 - state.brace * .55, C.z - state.brace * .35);
    body.rotation.set(-air * .3 + rub * .1, walk * .03 * sin(S.gait * 2 * PI), air * .08 * sin(t * 1.7));
    if (state.stuck >= 0) { const d = state.stuck, face = smooth(7.5, 8.3, d), all = legs.reduce((q, L) => q + pullOf(L.i * 2 + (L.s > 0 ? 1 : 0), d), 0); gooMat.color.set(state.goo); body.position.y += .16 * all - .72 * face; body.position.z += .55 * face; body.rotation.x += .07 * all + .6 * face; body.rotation.z += .06 * all * sin(d * 9) * (1 - face); }
    body.updateMatrix();
    const alive = 1 - state.limp, lay = state.lay, pump = lay * sin(state.push * PI);
    sway.rotation.x = -.05 + .018 * sin(t * 4) * alive - air * .16 - lay * (.36 + .05 * pump); sway.position.y = -.1 + .1 * lay; const plump = 1 + .13 * state.full; abd.scale.set(plump * (1 + .04 * pump), plump * (1 - .03 * pump), 1);
    ovi.visible = lay > .03; ovi.rotation.x = -.25 - .45 * lay + .05 * sin(t * 3.1) * lay; sleeves.forEach(([s, l], i) => { s.position.z = i ? -sleeves[i - 1][1] * lay * .92 : .55 * (1 - lay); s.rotation.x = -.13 * lay; });
    for (const m of skins) m.emissive.setRGB(.5 * state.pale, .45 * state.pale, .35 * state.pale); balloon.visible = state.balloon > .02; const bl = max(.01, state.balloon); balloon.scale.set(.5 * bl, .46 * bl, .42 * bl);
    head.rotation.set(air * .22 + rub * .16 + S.tilt * .3 - state.lookY, S.look * (1 - rub * .5) * (game ? .6 : 1) + state.lookX, S.tilt);
    if (state.stuck >= 0) { const k = smooth(7.5, 8.3, state.stuck); head.rotation.x = .42 * k - .12 * (1 - k) * sin(state.stuck * 5); head.rotation.y *= 1 - k; }
    solidMat.emissive.setRGB(.25, .7, 1); ghostMat.emissive.setRGB(.25, .7, 1); solidMat.emissiveIntensity = ghostMat.emissiveIntensity = state.glow;
    antennae.forEach((a, i) => a.rotation.x = -.25 - .22 * state.sniff + (.07 + .1 * state.sniff) * sin(t * 13 + i * 2) * sin(t * 1.9 + i));
    const dab = max(state.limp * .9, max(state.feed * (.85 + .15 * sin(t * 9)), .25 * max(0, sin(t * 1.1)) * (1 - lay))) * (1 - air) * (1 - rub) * (1 - walk);
    prob.rotation.x = mix(.75, .05, dab); prob.scale.y = mix(.7, 1.05, dab); hau.rotation.x = mix(-1.5, .05, dab); // fold away, or reach down

    for (const L of legs) {
      const F = L.foot.clone(), O = L.out.clone().normalize().multiplyScalar(cos(.32)).setY(-sin(.32));
      const p = (((S.gait + L.phase + L.i * .06) % 1) + 1) % 1, sw = p < .4, q = sw ? p / .4 : (p - .4) / .6, stride = state.stride;
      F.z += walk * stride * (sw ? -cos(q * PI) * .5 : .5 - q); F.y += walk * (sw ? .6 * sin(q * PI) : 0);
      F.x += state.brace * .5; F.z += state.brace * (L.i === 0 ? .55 : L.i === 1 ? .9 : .5); // digging in
      if (L.i === 0 && rub > .001) {
        const w = sin(t * 26) * smooth(-.35, .1, sin(t * 1.6));
        F.lerp(V(.07, 1.05 + L.s * .04 * w, 4.35 + L.s * .3 * w), rub); O.lerp(V(-.3, -.12, .95).normalize(), rub).normalize();
      }
      F.lerp(L.fly.clone().add(V(0, .05 * sin(t * 6 + L.i + L.s), 0)), air * (1 - state.reach)); O.lerp(L.fout.clone().normalize(), air * (1 - state.reach)).normalize();
      if (L.i === 1 && L.s > 0 && state.hold > .01) { const h = state.hold * (1 - state.limp) * (1 - air); F.lerp(V(3.1, 2.75 + .12 * abs(sin(S.gait * 2 * PI)) * walk, .9), h); O.lerp(V(.75, .1, .2).normalize(), h).normalize(); } // a hand free for luggage
      const lay3 = L.i === 2 ? lay : 0; F.x += .5 * lay3; F.z += .35 * lay3;       // back legs brace while laying
      const id = L.i * 2 + (L.s > 0 ? 1 : 0), curl = state.tuck > 0 ? state.tuck : state.dead < 0 ? 0 : smooth(3.3 + LAST[id] * .42, 4.1 + LAST[id] * .42, state.dead) * (1 - .55 * (id === 3 ? sin(clamp((state.dead - 7.1) / .5) * PI) : 0));
      if (state.limp > .001 || curl) { // on its back: pedal, falter, then fold in one leg at a time
        const e = state.tuck > 0 ? 0 : state.dead < 0 ? .45 : pedal(state.dead), w = t * (14 + id * 1.9) + id * 2.1, G = V(L.foot.x * .6 + e * .4 * sin(w * .7), -.35 + e * .75 * cos(w), L.foot.z * .7 + .2 + e * 1.25 * sin(w)), P = V(.3, -.8, L.i === 2 ? -.5 : .35);
        G.lerp(V(.32 + .14 * L.i, 1.05, 1.15 - L.i * .95), curl); P.lerp(V(-.8, .3, .15), curl).normalize(); const k = max(state.limp, state.tuck); F.lerp(G, k); O.lerp(P, k).normalize();
      }
      if (state.stuck >= 0) { const h = pullOf(id, state.stuck); F.y += h; F.x -= h * .22; O.y -= h * .1; O.normalize(); }
      F.x *= L.s; O.x *= L.s; const toe = poseLeg(L, F, O.multiplyScalar(L.c)), k = goo[legs.indexOf(L)];
      if (state.stuck >= 0) { if (!k.at || state.stuck < .12) k.at = toe.clone().setY(.02); const gap = toe.distanceTo(k.at); k.b.visible = true; k.b.position.copy(k.at); k.s.visible = gap > .05; if (k.s.visible) { k.s.position.copy(toe).add(k.at).multiplyScalar(.5); k.s.scale.set(max(.5, 1.5 - gap * .5), gap, max(.5, 1.5 - gap * .5)); k.s.quaternion.setFromUnitVectors(V(0, 1, 0), toe.clone().sub(k.at).normalize()); } } else if (k.b.visible) { k.s.visible = k.b.visible = false; k.at = null; }
    }

    // wings: folded, or beating 200 times a second (drawn as a blur unless time is slowed)
    S.flap += sdt * 200 * 2 * PI; const beatW = max(air, state.buzz), blur = smooth(.1, .4, state.time) * beatW;
    solidMat.opacity = 1 - blur * .85; ghostMat.opacity = .24 * blur;
    wings.forEach(set => set.forEach((m, i) => {
      m.visible = i === 0 || blur > .02;
      const ph = i ? (i - .5) / GH * PI + (S.flap % .6) : S.flap;
      const th = -.05 + 1.12 * cos(ph), el = .16 + .13 * cos(ph * 2), ro = -.95 * sin(i ? ph * (i % 2 ? 1 : -1) : ph);
      wingPose(m, mix(mix(1.2, .75, state.limp), th, beatW), mix(.015, el, beatW), mix(.3, ro, beatW)); m.scale.set(mix(.28, 1, state.wing), 1, mix(.4, 1, state.wing));
    }));
    halteres.forEach(h => h.rotation.z = -.35 + air * .6 * -cos(S.flap));
  }
  if (game) root.traverse(o => { o.castShadow = false; });
  update(0);
  return { root, state, update, stats: S, parts: { body, head, sway, abd, legs }, tail: o => tip.getWorldPosition(o) };
}
