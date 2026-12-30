// Surfaces, sky and grass. Every texture is made here in code: colour, bumps, shine and shade for each kind of material,
// packed into two texture arrays (colour; normal xy + roughness + occlusion). Sizes are in millimetres.
import * as THREE from 'three';
const { sin, cos, abs, min, max, floor, PI, sqrt, hypot, random } = Math;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const S = 512, W = S - 1;

// ---------- repeating noise ----------
const table = {};
function noise(f, seed = 1) { // smooth random bumps, f of them across the tile
  const k = f + ':' + seed; if (table[k]) return table[k]; let s = seed * 7919 + f; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, g = Float32Array.from({ length: f * f }, r), out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) { const v = y / S * f, j = floor(v), b = v - j, B = b * b * (3 - 2 * b), j1 = (j + 1) % f; for (let x = 0; x < S; x++) { const u = x / S * f, i = floor(u), a = u - i, A = a * a * (3 - 2 * a), i1 = (i + 1) % f; out[y * S + x] = mix(mix(g[j * f + i], g[j * f + i1], A), mix(g[j1 * f + i], g[j1 * f + i1], A), B); } } return table[k] = out;
}
const at = (n, x, y) => n[((y & W) * S) + (x & W)];
const rough = (x, y, s = 1) => .5 * at(noise(16, s), x, y) + .27 * at(noise(48, s), x, y) + .15 * at(noise(120, s), x, y) + .08 * at(noise(250, s), x, y);

// each kind: size of one tile in mm, bump strength, fine layer for close-ups, and x,y -> [height, brightness, roughness, warmth]
export const TEX = { paint: 0, wood: 1, brick: 2, plaster: 3, tile: 4, fabric: 5, metal: 6, boards: 7, road: 8, bark: 9, leaf: 10, roof: 11, soil: 12, sand: 13 };
const KINDS = [
  [220, .5, 0, (x, y) => { const n = rough(x, y, 2), s = at(noise(90, 5), x, y); return [.6 + .1 * n + .04 * s, .97 + .06 * n, .42 + .22 * n]; }],
  [260, 1.5, 1, (x, y) => { const w = (at(noise(5, 3), x, y >> 3) - .5) * 26, g = sin((x + w) * PI * 2 * 11 / S + .9 * sin(y * PI * 2 / S)) * .5 + .5, fib = at(noise(250, 4), x, y >> 4) * .6 + at(noise(120, 6), x, y >> 5) * .4, kn = 0; return [.45 + .3 * fib + .2 * g - kn, .8 + .34 * fib + .11 * g, .5 + .3 * fib, .06 * (1 - g)]; }],
  [330, 2.6, 8, (x, y) => { const h = S / 8, row = floor(y / h), w = S / 4, X = (x + (row & 1 ? w / 2 : 0)) % S, bx = X % w, by = y % h, e = min(bx, w - bx, by, h - by), id = at(noise(64, 9), floor(X / w) * 97 + 13, row * 61 + 7), n = rough(x, y, 7), m = smooth(2.5, 6.5, e + (n - .5) * 5); return [m * (.72 + .22 * n + .08 * id), mix(1.12 + .1 * n, .6 + .42 * id + .22 * n, m), mix(.95, .82, m), m * (.1 + .12 * id)]; }],
  [420, 1.1, 3, (x, y) => { const n = rough(x, y, 11), l = at(noise(60, 12), x, y), s = smooth(.52, .8, l); return [.4 + .35 * n + .22 * s, .9 + .16 * n, .86 + .1 * n]; }],
  [220, 1.6, 0, (x, y) => { const w = S / 2, bx = x % w, by = y % w, e = min(bx, w - bx, by, w - by), n = rough(x, y, 14), id = at(noise(16, 15), floor(x / w) * 99 + 5, floor(y / w) * 77 + 9), m = smooth(3, 8, e); return [m * (.86 + .03 * n), mix(.62 + .1 * n, .95 + .1 * id + .04 * n, m), mix(.92, .16 + .12 * n, m)]; }],
  [46, 1.7, 5, (x, y) => { const f = 16, u = x / S * f, v = y / S * f, o = (floor(u) + floor(v)) & 1, a = abs(sin(u * PI)), b = abs(sin(v * PI)), fz = at(noise(250, 17), x, y); return [(o ? .35 + .6 * a * (.6 + .4 * b) : .35 + .6 * b * (.6 + .4 * a)) * .9 + .1 * fz, .74 + .3 * (o ? a : b) + .1 * fz, .95]; }],
  [150, .55, 6, (x, y) => { const l = at(noise(250, 19), x >> 5, y) * .6 + at(noise(250, 20), x >> 4, y) * .4, n = at(noise(16, 21), x, y); return [.5 + .3 * l, .9 + .16 * l, .22 + .22 * l + .1 * n]; }],
  [460, 1.7, 1, (x, y) => { const w = S / 5, c = floor(x / w), Y = (y + c * 187) % S, e = min(x % w, w - x % w), ey = min(Y, S - Y), id = at(noise(32, 23), c * 83 + 11, 40 + c * 31), fib = at(noise(250, 24), x + c * 71, y >> 4), g = sin((x + (at(noise(8, 25), x, y >> 2) - .5) * 50) * .23 + c * 9) * .5 + .5, m = smooth(.8, 2.6, min(e, ey)); return [m * (.72 + .16 * fib + .06 * g), mix(.34, .72 + .28 * id + .16 * fib + .1 * g, m), mix(.95, .3 + .22 * fib, m), .05 * id * m]; }],
  [300, 1.9, 8, (x, y) => { const s = at(noise(120, 27), x, y), t = at(noise(250, 28), x, y), n = rough(x, y, 29); return [.35 + .4 * smooth(.3, .7, s) + .2 * t, .62 + .3 * t + .22 * n + .12 * smooth(.7, .9, s), .9]; }],
  [260, 3, 1, (x, y) => { const w = (at(noise(12, 31), x, y) - .5) * 70, r = abs(sin((x + w) * PI * 2 * 7 / S)), c = at(noise(48, 32), x, y >> 1), n = rough(x, y, 33); return [clamp(r * .8 * (.5 + c)) * .8 + .2 * n, .5 + .55 * r * (.5 + .6 * c) + .1 * n, .95]; }],
  [210, 2.6, 10, (x, y) => { let h = 0, id = 0; for (let k = 0; k < 2; k++) { const f = 8 + k * 5, u = x / S * f + k * .37, v = y / S * f + k * .61; for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const i = floor(u) + di, j = floor(v) + dj, I = ((i % f) + f) % f, J = ((j % f) + f) % f, n = noise(64, 35 + k), r1 = at(n, I * 53 + k * 17, J * 47 + 5), r2 = at(n, I * 31 + 211, J * 59 + 77), r3 = at(n, I * 67 + 99, J * 29 + 301), a = u - i - .5 - (r2 - .5) * .9, b = v - j - .5 - (r3 - .5) * .9, q = r1 * 19, X = a * cos(q) + b * sin(q), Y = -a * sin(q) + b * cos(q), d = 1 - hypot(X * 1.35, Y * 2.6 / max(.3, 1.1 - abs(X))); if (d > 0) { const z = .2 + .15 * k + r2 * .35 + min(d, .5) * .4 - .1 * smooth(.05, 0, abs(Y)); if (z > h) { h = z; id = r3; } } } } return [h, .3 + .75 * h + .2 * id, .7]; }],
  [380, 2.6, 8, (x, y) => { const h = S / 6, row = floor(y / h), w = S / 5, X = (x + (row & 1 ? w / 2 : 0)) % S, bx = X % w / w, by = y % h / h, n = rough(x, y, 39), id = at(noise(64, 40), floor(X / w) * 91 + 3, row * 67 + 5), lip = smooth(0, .1, bx) * smooth(1, .9, bx), edge = smooth(1, .92, by + .1 * (1 - sin(bx * PI))); return [(.25 + .65 * by) * lip * edge + .1 * n, (.62 + .3 * id + .2 * n) * mix(.55, 1, lip * edge), .85]; }],
  [340, 2.2, 13, (x, y) => { const n = rough(x, y, 42), b = at(noise(250, 43), x, y >> 2), c = at(noise(250, 44), x >> 2, y), g = max(b, c); return [.3 + .5 * g + .2 * n, .5 + .5 * g + .3 * n, .95]; }],
  [120, 1.5, 13, (x, y) => { const t = at(noise(250, 46), x, y), u = at(noise(120, 47), x, y), n = at(noise(12, 48), x, y); return [.3 + .45 * t + .2 * u + .2 * n, .78 + .28 * t + .1 * n, .95]; }],
];
let arrays = null;
function build() {
  if (arrays) return arrays; const n = KINDS.length, A = new Uint8Array(S * S * 4 * n), B = new Uint8Array(S * S * 4 * n), H = new Float32Array(S * S);
  KINDS.forEach(([size, bump, , f], L) => { const o = L * S * S * 4; for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) { const [h, b, r, w = 0] = f(x, y); H[k] = h; A[o + k * 4] = clamp(b * (1 + w) * .5) * 255; A[o + k * 4 + 1] = clamp(b * .5) * 255; A[o + k * 4 + 2] = clamp(b * (1 - w) * .5) * 255; A[o + k * 4 + 3] = 255; B[o + k * 4 + 2] = clamp(r) * 255; }
    const s = bump * 3.2; for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) { const dx = (at(H, x - 1, y) - at(H, x + 1, y)) * s, dy = (at(H, x, y - 1) - at(H, x, y + 1)) * s, l = 1 / sqrt(dx * dx + dy * dy + 1), wide = (at(H, x - 6, y) + at(H, x + 6, y) + at(H, x, y - 6) + at(H, x, y + 6)) / 4; B[o + k * 4] = (dx * l * .5 + .5) * 255; B[o + k * 4 + 1] = (dy * l * .5 + .5) * 255; B[o + k * 4 + 3] = clamp(1 - max(0, wide - H[k]) * 1.7) * 255; } void size; });
  const tex = d => { const t = new THREE.DataArrayTexture(d, S, S, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 6; t.needsUpdate = true; return t; };
  return arrays = { a: { value: tex(A) }, b: { value: tex(B) }, size: { value: KINDS.map(k => k[0]) }, fine: { value: KINDS.map(k => k[2]) } };
}

// ---------- where the rooms are, so that lamps and shade work indoors ----------
export const HOUSES = { value: Array.from({ length: 4 }, () => new THREE.Vector4(1, -1, 1, -1)) }, ROOMS = { value: Array.from({ length: 20 }, () => new THREE.Vector4(1, -1, 1, -1)) };

// tint: colours come with the geometry. layer: one texture everywhere, laid flat on the ground. glow: shines by itself
export function paint(color, { rough: ro = .85, tint = false, double = false, layer = -1, glow = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: ro, vertexColors: tint, side: double ? THREE.DoubleSide : THREE.FrontSide }), T = build(), mode = tint ? 2 : layer >= 0 ? 1 : 0; if (glow) { m.emissive.set(0xffffff); }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uRooms: ROOMS, uHouses: HOUSES, tA: T.a, tB: T.b, tSize: T.size, tFine: T.fine });
    s.vertexShader = `varying vec3 wP; varying vec3 wN; varying vec2 vMM; varying float vL;\n${mode === 2 ? 'attribute vec2 mm; attribute float lay;\n' : ''}` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 w0 = vec4(transformed,1.); vec3 n0 = objectNormal;
      #ifdef USE_INSTANCING
        w0 = instanceMatrix * w0; n0 = mat3(instanceMatrix) * n0;
      #endif
      wP = (modelMatrix * w0).xyz; wN = normalize(mat3(modelMatrix) * n0); ${mode === 2 ? 'vMM = mm; vL = lay;' : `vMM = wP.xz; vL = ${max(layer, 0).toFixed(1)};`}`);
    s.fragmentShader = `precision highp sampler2DArray; varying vec3 wP; varying vec3 wN; varying vec2 vMM; varying float vL; uniform vec4 uHouses[4]; uniform vec4 uRooms[20]; uniform sampler2DArray tA, tB; uniform float tSize[${KINDS.length}]; uniform float tFine[${KINDS.length}];
      float room = -1.; vec4 tb = vec4(.5,.5,.5,1.), tb2 = vec4(.5,.5,.5,1.); float nearby = 0.;
      ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { for (int h = 0; h < 4; h++) { vec4 H = uHouses[h]; if (wP.x > H.x && wP.x < H.y && wP.z > H.z && wP.z < H.w && wP.y < 1040.) { for (int i = h*5; i < h*5+5; i++) { vec4 r = uRooms[i]; if (wP.x > r.x && wP.x < r.y && wP.z > r.z && wP.z < r.w) { room = float(i); break; } } break; } }
        ${mode ? `int L = int(vL + .5); vec2 u = vMM / tSize[L]; float px = length(fwidth(vMM)); nearby = 1. - smoothstep(.12, 1.1, px); vec3 fineAt = vec3(u * 6.7, tFine[L]);
        vec4 ta = texture(tA, vec3(u, float(L))), ta2 = texture(tA, fineAt); tb = texture(tB, vec3(u, float(L))); tb2 = texture(tB, fineAt);
        float far = texture(tA, vec3(vMM / 2600., 3.)).g; diffuseColor.rgb *= ta.rgb * 2. * mix(vec3(1.), .35 + ta2.rgb * 1.35, .55 * nearby) * (.8 + .42 * far);` : ''} }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${mode ? 'roughnessFactor = clamp(tb.z * mix(1., .75 + tb2.z * .4, nearby) * (roughnessFactor / .85), .05, 1.);' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${mode ? `{ vec3 mN = vec3((tb.xy * 2. - 1.) + nearby * .75 * (tb2.xy * 2. - 1.), 1.); mN.z = sqrt(max(.05, 1. - dot(mN.xy, mN.xy) * .8));
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMM), s1 = dFdy(vMM); vec3 p1 = cross(q1, normal), p0 = cross(normal, q0), tT = p1*s0.x + p0*s1.x, tB2 = p1*s0.y + p0*s1.y; float dt = max(dot(tT,tT), dot(tB2,tB2)), sc = dt == 0. ? 0. : inversesqrt(dt); normal = normalize(tT*(mN.x*sc) + tB2*(mN.y*sc) + normal*mN.z); }` : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float ao = tb.w; vec3 N = normalize(wN);
        if (room >= 0.) { vec4 r = uRooms[int(room)]; // darker toward the corners of a room
          vec3 e = vec3(min(wP.x - r.x, r.y - wP.x), min(wP.y, 1040. - wP.y), min(wP.z - r.z, r.w - wP.z)); vec3 k = mix(vec3(.55), vec3(1.), smoothstep(vec3(0.), vec3(190.), e)); ao *= mix(k.x, 1., abs(N.x)) * mix(k.y, 1., abs(N.y)) * mix(k.z, 1., abs(N.z)) * .62; }
        else ao *= mix(mix(.5, 1., smoothstep(0., 110., wP.y)), 1., abs(N.y)) * (N.y < -.4 ? .72 : 1.);
        if (room >= 0.) reflectedLight.indirectDiffuse = diffuseColor.rgb * vec3(.62,.56,.47) * (.86 + .14 * N.y);
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${glow ? 'totalEmissiveRadiance = diffuseColor.rgb * 2.6;' : `if (room >= 0.) { vec4 r = uRooms[int(room)]; vec3 L0 = vec3((r.x + r.y)*.5, 930., (r.z + r.w)*.5), dl = L0 - wP; float q = length(dl); // one soft lamp per room
        totalEmissiveRadiance += diffuseColor.rgb * tb.w * vec3(1.,.82,.58) * (.03 + .42*max(dot(normalize(wN), dl/q), 0.)*smoothstep(2300.,120.,q)); }`}`);
  };
  m.customProgramCacheKey = () => 'yard2:' + mode + layer + glow; return m;
}

// ---------- sky ----------
export function makeSky(sun) {
  const w = 2048, h = 1024, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, n1 = noise(8, 61), n2 = noise(20, 62), n3 = noise(48, 63), n4 = noise(120, 64), top = [38, 104, 196], mid = [120, 176, 226], low = [236, 226, 206], sunC = [255, 236, 200];
  const cloud = (x, z) => { const X = x * 190 + 900, Z = z * 190 + 400, s = (n, k) => { const a = X * k, b = Z * k, i = floor(a), j = floor(b); return mix(mix(at(n, i, j), at(n, i + 1, j), a - i), mix(at(n, i, j + 1), at(n, i + 1, j + 1), a - i), b - j); }; return .5 * s(n1, .55) + .27 * s(n2, .7) + .15 * s(n3, .8) + .08 * s(n4, 1); };
  for (let y = 0, k = 0; y < h; y++) { const el = (.5 - (y + .5) / h) * PI, Y = sin(el), C = cos(el); for (let x = 0; x < w; x++, k += 4) { const az = ((x + .5) / w - .5) * 2 * PI, X = cos(az) * C, Z = sin(az) * C, glow = max(0, X * sun.x + Y * sun.y + Z * sun.z); let r;
      if (Y > 0) { const t = Math.pow(Y, .45); r = [0, 1, 2].map(i => t < .5 ? mix(low[i], mid[i], t * 2) : mix(mid[i], top[i], t * 2 - 1)); if (Y > .035) { const q = 1 / (Y + .13), a = cloud(X * q, Z * q), b = cloud(X * q + sun.x * .12, Z * q + sun.z * .12), m = smooth(.5, .68, a) * smooth(.035, .2, Y), lit = clamp(.8 + (a - b) * 5.5); r = r.map((v, i) => mix(v, mix([148, 160, 184][i], [255, 250, 240][i], lit), m * .93)); } const f = Math.pow(glow, 9) * .42 + Math.pow(glow, 900) * 3; r = r.map((v, i) => v + (sunC[i] - v * .4) * f); }
      else { const t = clamp((-Y - .13) * 4); r = [0, 1, 2].map(i => mix(low[i], [96, 116, 62][i], t)); } d[k] = r[0]; d[k + 1] = r[1]; d[k + 2] = r[2]; d[k + 3] = 255; } }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- grass: a square of blades that travels with the camera ----------
export const OPEN = 22; // how many spots are kept clear at a time
export function makeGrass(scene) {
  const SIDE = 760, MOST = 30000, blade = new THREE.BufferGeometry(), v = [], ix = []; for (let i = 0; i < 4; i++) { const t = i / 3; if (i < 3) v.push(-.5 * (1 - t * .55), t, 0, .5 * (1 - t * .55), t, 0); else v.push(0, 1, 0); } for (let i = 0; i < 2; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } ix.push(4, 5, 6);
  blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); blade.setIndex(ix);
  const g = new THREE.InstancedBufferGeometry(); g.index = blade.index; g.attributes.position = blade.attributes.position; g.attributes.normal = blade.attributes.normal; const seed = new Float32Array(MOST * 4); for (let i = 0; i < MOST; i++) { const a = random() * 6.283, r = random() ** .5 * 7; if (i % 5) { seed[i * 4] = seed[(i - i % 5) * 4] + cos(a) * r; seed[i * 4 + 1] = seed[(i - i % 5) * 4 + 1] + sin(a) * r; } else { seed[i * 4] = random() * SIDE; seed[i * 4 + 1] = random() * SIDE; } seed[i * 4 + 2] = random(); seed[i * 4 + 3] = random(); } g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = MOST;
  const U = { eye: { value: new THREE.Vector3() }, fly: { value: new THREE.Vector3() }, wind: { value: new THREE.Vector2() }, time: { value: 0 }, mask: { value: null }, area: { value: new THREE.Vector4(0, 0, 1, 1) }, open: { value: Array.from({ length: OPEN }, () => new THREE.Vector3(0, 0, 0)) } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .75, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, Object.fromEntries(Object.entries(U).map(([k, q]) => ['g_' + k, q])));
    s.vertexShader = `attribute vec4 seed; uniform vec3 g_eye, g_fly; uniform vec2 g_wind; uniform float g_time; uniform sampler2D g_mask; uniform vec4 g_area; uniform vec3 g_open[${OPEN}]; varying vec3 vG; varying float vT;\n` + s.vertexShader.replace('#include <begin_vertex>', `
      float SIDE = ${SIDE.toFixed(1)}; vec2 b = seed.xy + floor((g_eye.xz - seed.xy)/SIDE + .5)*SIDE; float far = length(b - g_eye.xz), a = seed.z*6.283;
      float keep = texture2D(g_mask, (b - g_area.xy)/g_area.zw).r * (1. - smoothstep(SIDE*.34, SIDE*.49, far)); for (int i = 0; i < ${OPEN}; i++) if (g_open[i].z > 0.) keep *= smoothstep(g_open[i].z*.72, g_open[i].z, distance(b, g_open[i].xy));
      vec2 ab = g_fly.xz - g_eye.xz; float q = clamp(dot(b - g_eye.xz, ab)/max(dot(ab,ab), 1.), 0., 1.); if (g_eye.y < 70.) keep *= mix(.12, 1., smoothstep(5., 17., distance(b, g_eye.xz + ab*q))); // never between you and the fly
      float tall = (8. + 11.*seed.w*seed.w + 4.*sin(b.x*.011)*cos(b.y*.013)) * keep, t = position.y; vec2 dir = vec2(cos(a), sin(a)), w = g_wind*.0042;
      float gust = sin(g_time*2.1 + b.x*.018 + b.y*.013)*.5 + .5, sh = sin(g_time*(5. + 4.*seed.w) + seed.z*40.)*.05; vec2 lean = dir*(.18 + .5*seed.w) + w*(.45 + .75*gust) + sh*(length(w) + .25);
      vec3 transformed = vec3(b.x, 0., b.y) + vec3(-dir.y, 0., dir.x)*position.x*(1.25 + .8*seed.z)*step(.02, keep); transformed.xz += lean*t*t*tall; transformed.y += t*tall*(1. - .22*t*dot(lean,lean)); vT = t; vG = mix(vec3(.05,.105,.018), mix(vec3(.17,.31,.045), vec3(.32,.37,.09), seed.w*.75), t) * (.8 + .35*seed.z);`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(cos(seed.z*6.283)*.45, 1., sin(seed.z*6.283)*.45));');
    s.fragmentShader = 'varying vec3 vG; varying float vT;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = vG;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= .4 + .6*vT; reflectedLight.directDiffuse *= .55 + .45*vT;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh); mesh.userData = { U, set: k => { g.instanceCount = floor(MOST * k); mesh.visible = k > 0; } }; return mesh;
}
