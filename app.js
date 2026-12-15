/* ============================================================================
 *  LumiTree 3D — A Little Christmas Magic
 *  A 3D particle Christmas tree you can conduct with your hands.
 *  Three.js + UnrealBloom + MediaPipe Hands (fully self-hosted, no CDN needed)
 *
 *  Two editions share this file. The entry page decides which one runs:
 *    index.html          -> const IS_PAID_EDITION = false   (Free Edition)
 *    studio-k7m9p2.html  -> const IS_PAID_EDITION = true    (Full Edition)
 * ========================================================================== */
import * as THREE from 'three';
import { OrbitControls } from './vendor/jsm/controls/OrbitControls.js';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from './vendor/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from './vendor/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

/* ---------------------------------------------------------------- Edition switch */
const IS_PAID = !!window.IS_PAID_EDITION;
const EDITION = {
  paid: IS_PAID,
  brand: 'LumiTree 3D',
  tagline: 'A Little Christmas Magic',
  maxPhotos: IS_PAID ? 100 : 6,
  cardSlots: IS_PAID ? 100 : 6,
  watermark: !IS_PAID,
  customAudio: IS_PAID,
  allSongs: IS_PAID,
  lockedParams: IS_PAID ? [] : ['palette', 'particles', 'bloom', 'ambient', 'dream', 'twinkle'],
};
const FULL_EDITION_URL = 'studio-k7m9p2.html';
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rnd = Math.random;
function gauss() { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); }
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const smooth = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/* ---------------------------------------------------------------- Shape definitions */
const SHAPES = [
  { id: 'tree',   name: 'Tree',    en: 'The Christmas Tree',   cn: 'Let the good things gather',      icon: 'M12 3l4 6h-2.5l3.5 5h-3l4 6H6l4-6H7l3.5-5H8z' },
  { id: 'galaxy', name: 'Starlight', en: 'A Sky of Memories',  cn: 'Every star keeps a story',        icon: 'M12 3l2.2 6.3L20.5 12l-6.3 2.7L12 21l-2.2-6.3L3.5 12l6.3-2.7z' },
  { id: 'wreath', name: 'Wreath',  en: 'The Christmas Wreath', cn: 'Woven from every wish',           icon: 'M12 4a8 8 0 100 16 8 8 0 000-16zm0 4.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7z' },
  { id: 'heart',  name: 'Heart',   en: 'A Heart of Light',     cn: 'May the world be gentle with you', icon: 'M12 20s-7-4.5-7-9.5A4 4 0 0112 7a4 4 0 017 3.5C19 15.5 12 20 12 20z' },
  { id: 'gift',   name: 'Gift',    en: 'A Box of Wishes',      cn: 'Unwrap a year of good luck',      icon: 'M4 10h16v10H4zM4 7h16v3H4zM12 7v13M12 7c-2-3-5-2-4 0M12 7c2-3 5-2 4 0' },
  { id: 'spiral', name: 'Galaxy',  en: 'The Milky Way',        cn: 'A galaxy between you and me',     icon: 'M12 12m0-2a2 2 0 102 2 4 4 0 10-4-4 6 6 0 106 6' },
  { id: 'ring',   name: 'Ring',    en: 'The Ring of Stars',    cn: 'Year after year, hand in hand',   icon: 'M12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0M3 14c3 3 15 3 18 0' },
];
const NS = SHAPES.length;
const BASE_Y = -2.5, TREE_H = 5.5, TREE_R = 2.15;

const PALETTES = {
  warm:    { name: 'Warm Gold',      gold: '#ffc860', green: '#2f9d5f', red: '#d8453a', pink: '#ff9ec4', blue: '#7fa8ff', ice: '#ffffff', accent: '#ffb84d' },
  classic: { name: 'Classic Red',    gold: '#ffd27a', green: '#1f8a4c', red: '#e02b2b', pink: '#ff7b9c', blue: '#3d7bff', ice: '#f4f7ff', accent: '#f2c94c' },
  ice:     { name: 'Frost Blue',     gold: '#dff1ff', green: '#4fb8c9', red: '#7aa2ff', pink: '#c7b6ff', blue: '#3d7bff', ice: '#ffffff', accent: '#9be8ff' },
  candy:   { name: 'Candy Pink',     gold: '#ffe0ec', green: '#ff8fb1', red: '#ff4f7b', pink: '#ffb3d1', blue: '#9aa8ff', ice: '#fff5f9', accent: '#ffd166' },
  aurora:  { name: 'Aurora Violet',  gold: '#e6d4ff', green: '#35d0a5', red: '#b05cff', pink: '#ff7ad9', blue: '#4de1ff', ice: '#f5f0ff', accent: '#7cffb2' },
};
const SHAPE_COLORS = { // [primary, secondary] colour per shape
  tree: ['green', 'ice'], galaxy: ['pink', 'blue'], wreath: ['green', 'red'], heart: ['red', 'pink'],
  gift: ['red', 'accent'], spiral: ['blue', 'pink'], ring: ['accent', 'ice'],
};

/* ---------------------------------------------------------------- Point generation */
function treePoint() {
  const r = rnd();
  if (r < 0.055) { const a = rnd() * TAU, rr = 2.52 + gauss() * 0.15; return [Math.cos(a) * rr, BASE_Y - 0.02 + gauss() * 0.03, Math.sin(a) * rr]; }
  if (r < 0.085) { const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 3.6; return [Math.cos(a) * rr, BASE_Y - 0.06 + gauss() * 0.04, Math.sin(a) * rr]; }
  const t = 1 - Math.pow(rnd(), 0.46);
  const y = BASE_Y + t * TREE_H + gauss() * 0.03;
  if (rnd() < 0.15) { // spiral light string
    const a = t * TAU * 6.5 + (rnd() < 0.5 ? 0 : Math.PI), rr = TREE_R * Math.pow(1 - t, 0.92) * (0.99 + 0.05 * rnd());
    return [Math.cos(a) * rr, y, Math.sin(a) * rr];
  }
  const layer = 1 - ((t * 7) % 1);
  const rad = TREE_R * Math.pow(1 - t, 0.92) * (0.76 + 0.32 * layer) * (0.72 + 0.32 * rnd());
  const a = rnd() * TAU;
  return [Math.cos(a) * rad, y, Math.sin(a) * rad];
}
function galaxyPoint() {
  if (rnd() < 0.1) { const a = rnd() * TAU, b = Math.acos(2 * rnd() - 1), rr = Math.pow(rnd(), 0.5) * 2.4; return [rr * Math.sin(b) * Math.cos(a), rr * Math.cos(b) * 0.8, rr * Math.sin(b) * Math.sin(a)]; }
  const a = rnd() * TAU, b = Math.acos(2 * rnd() - 1), rr = 3 + Math.pow(rnd(), 0.72) * 15;
  return [rr * Math.sin(b) * Math.cos(a), rr * Math.cos(b) * 0.58, rr * Math.sin(b) * Math.sin(a)];
}
function wreathPoint() {
  const R0 = 1.85, r0 = 0.42, y0 = 0.2, u = rnd() * TAU, v = rnd() * TAU, rr = r0 * (0.5 + 0.55 * Math.sqrt(rnd()));
  const R1 = R0 + rr * Math.cos(v);
  return [R1 * Math.cos(u), y0 + R1 * Math.sin(u), rr * Math.sin(v) * 1.1];
}
function heartPoint() {
  const t = rnd() * TAU, s = Math.sqrt(rnd()), k = 0.155;
  const x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [x * s * k, y * s * k + 0.35, (rnd() * 2 - 1) * Math.sqrt(Math.max(0, 1 - s * s)) * 0.8];
}
function giftPoint() {
  const s = 1.75, cy = -0.4;
  if (rnd() < 0.14) {
    const t = rnd(), side = rnd() < 0.5 ? -1 : 1;
    return [side * (0.12 + t * 0.8), cy + s + 0.2 + Math.sin(t * Math.PI) * 0.6 + gauss() * 0.04, gauss() * 0.12 + Math.sin(t * TAU) * 0.1];
  }
  const face = Math.floor(rnd() * 6);
  let u = 2 * rnd() - 1, v = 2 * rnd() - 1;
  if (rnd() < 0.22) { if (rnd() < 0.5) u = (rnd() - 0.5) * 0.2; else v = (rnd() - 0.5) * 0.2; }
  let p;
  switch (face) {
    case 0: p = [u * s, s, v * s]; break;
    case 1: p = [u * s, -s, v * s]; break;
    case 2: p = [s, u * s, v * s]; break;
    case 3: p = [-s, u * s, v * s]; break;
    case 4: p = [u * s, v * s, s]; break;
    default: p = [u * s, v * s, -s];
  }
  return [p[0] + gauss() * 0.015, p[1] + cy + gauss() * 0.015, p[2] + gauss() * 0.015];
}
function spiralPoint() {
  const tilt = 0.82, c = Math.cos(tilt), sn = Math.sin(tilt);
  let p;
  if (rnd() < 0.16) { const a = rnd() * TAU, b = Math.acos(2 * rnd() - 1), rr = Math.pow(rnd(), 0.6) * 1.1; p = [rr * Math.sin(b) * Math.cos(a), rr * Math.cos(b) * 0.7, rr * Math.sin(b) * Math.sin(a)]; }
  else { const arm = Math.floor(rnd() * 4), t = Math.pow(rnd(), 0.8), rad = 1.0 + t * 6.4, a = arm * (TAU / 4) + t * 5.4 + gauss() * 0.22; p = [Math.cos(a) * rad, gauss() * 0.2 * (1.2 - t * 0.6), Math.sin(a) * rad]; }
  return [p[0], p[1] * c - p[2] * sn + 0.15, p[1] * sn + p[2] * c];
}
function ringPoint() {
  const tilt = 0.42; let p;
  if (rnd() < 0.3) { const a = rnd() * TAU, b = Math.acos(2 * rnd() - 1), rr = Math.pow(rnd(), 0.4) * 1.7; p = [rr * Math.sin(b) * Math.cos(a), rr * Math.cos(b), rr * Math.sin(b) * Math.sin(a)]; }
  else { const a = rnd() * TAU, band = Math.floor(rnd() * 3), r2 = 2.6 + band * 1.4 + rnd() * 1.0; p = [Math.cos(a) * r2, gauss() * 0.03, Math.sin(a) * r2]; }
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return [p[0], p[1] * c - p[2] * s + 0.2, p[1] * s + p[2] * c];
}
const POINT_FN = { tree: treePoint, galaxy: galaxyPoint, wreath: wreathPoint, heart: heartPoint, gift: giftPoint, spiral: spiralPoint, ring: ringPoint };

/* Where each ornament lands in every shape */
function decoTarget(shape, seed) {
  const r = mulberry32(seed * 131 + 7);
  switch (shape) {
    case 'tree': {
      const t = 0.06 + r() * 0.76, a = r() * TAU, rad = TREE_R * Math.pow(1 - t, 0.92) * 0.95;
      return { p: [Math.cos(a) * rad, BASE_Y + t * TREE_H, Math.sin(a) * rad], ry: Math.PI / 2 - a, s: 1 };
    }
    case 'galaxy': {
      const a = r() * TAU, b = Math.acos(2 * r() - 1), rad = 4 + r() * 10;
      return { p: [rad * Math.sin(b) * Math.cos(a), rad * Math.cos(b) * 0.55, rad * Math.sin(b) * Math.sin(a)], ry: r() * TAU, s: 1.9 };
    }
    case 'wreath': {
      const R0 = 1.85, u = r() * TAU, v = (r() - 0.5) * 2.2, rr = 0.5;
      const R1 = R0 + rr * Math.cos(v);
      return { p: [R1 * Math.cos(u), 0.2 + R1 * Math.sin(u), rr * Math.sin(v) * 1.1], ry: (r() - 0.5) * 0.5, s: 0.9 };
    }
    case 'heart': {
      const t = r() * TAU, s = 0.45 + 0.55 * r(), k = 0.155;
      const x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      return { p: [x * s * k, y * s * k + 0.35, (r() * 2 - 1) * 0.5], ry: Math.atan2(x, 1) , s: 1.2 };
    }
    case 'gift': {
      const s = 1.75, cy = -0.4, face = Math.floor(r() * 4);
      const u = (r() * 2 - 1) * s, v = (r() * 2 - 1) * s;
      const p = face === 0 ? [u, cy + (r() * 2 - 1) * s, s + 0.1] : face === 1 ? [u, cy + (r() * 2 - 1) * s, -s - 0.1] : face === 2 ? [s + 0.1, cy + (r() * 2 - 1) * s, u] : [-s - 0.1, cy + (r() * 2 - 1) * s, u];
      return { p, ry: face === 0 ? 0 : face === 1 ? Math.PI : face === 2 ? Math.PI / 2 : -Math.PI / 2, s: 1.15 };
    }
    case 'spiral': {
      const arm = Math.floor(r() * 4), t = 0.12 + r() * 0.8, rad = 1.0 + t * 6.4, a = arm * (TAU / 4) + t * 5.4;
      const tilt = 0.82, c = Math.cos(tilt), sn = Math.sin(tilt), q = [Math.cos(a) * rad, (r() - 0.5) * 0.8, Math.sin(a) * rad];
      return { p: [q[0], q[1] * c - q[2] * sn + 0.15, q[1] * sn + q[2] * c], ry: r() * TAU, s: 1.25 };
    }
    default: {
      const tilt = 0.42, a = r() * TAU, band = Math.floor(r() * 3), r2 = 2.6 + band * 1.4 + 0.5;
      const p = [Math.cos(a) * r2, 0, Math.sin(a) * r2], c = Math.cos(tilt), s2 = Math.sin(tilt);
      return { p: [p[0], p[1] * c - p[2] * s2 + 0.2, p[1] * s2 + p[2] * c], ry: Math.PI / 2 - a, s: 1.6 };
    }
  }
}
const STAR_POS = { tree: [0, BASE_Y + TREE_H + 0.45, 0], galaxy: [0, 0.2, 0], wreath: [0, 2.55, 0], heart: [0, 2.75, 0], gift: [0, 2.0, 0], spiral: [0, 0.45, 0], ring: [0, 0.25, 0] };
const STAR_SCALE = { tree: 1, galaxy: 0.55, wreath: 0.8, heart: 0.8, gift: 0.9, spiral: 0.7, ring: 0.75 };

/* ---------------------------------------------------------------- Global state */
/* Mobile detection: phones/tablets start with a lighter scene so the tree stays
   smooth and gesture inference has headroom. Desktop keeps the full quality. */
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const IS_PHONE = IS_TOUCH && Math.min(window.innerWidth, window.innerHeight) < 820;
const DEFAULT_PARTICLES = IS_PHONE ? 20000 : (IS_TOUCH ? 50000 : 90000);
const MAX_DPR = IS_TOUCH ? 1.5 : 2;

const S = {
  shape: 0, weights: new Array(NS).fill(0), wTarget: new Array(NS).fill(0),
  spread: 0, spreadTarget: 0, burst: 0,
  rot: 0, rotVel: 0,
  time: 0,
  params: {
    camSize: 110, exposure: 100, cursorSpeed: 35, photoCount: IS_PAID ? 14 : 6, rotSpeed: 21, palette: 'warm',
    bloom: 126, ambient: 141, dream: 113, twinkle: 99, photoSize: 40,
    showTree: true, showDeco: true, showGift: true, showPhoto: true, showStar: true, showSnow: true, showWish: true, showHalo: true,
    particles: DEFAULT_PARTICLES, autoQuality: true, mouseCtl: true, touchCtl: true,
  },
  memory: false, memoryTimer: 0, uiHidden: false,
  focused: null,
  quality: 2,
};
S.weights[0] = 1; S.wTarget[0] = 1;

/* ---------------------------------------------------------------- Renderer */
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 300);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.06; controls.enablePan = false;
controls.minDistance = 4; controls.maxDistance = 30; controls.target.set(0, 0.25, 0);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.6, 0.6, 0.86);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const world = new THREE.Group(); scene.add(world);

function fitCamera() {
  const aspect = window.innerWidth / window.innerHeight;
  const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
  const hHalf = Math.atan(Math.tan(vHalf) * aspect);
  const need = 3.75 / Math.tan(hHalf);
  const dist = Math.max(12.4, need * 1.02);
  const dir = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
  if (dir.lengthSq() < 0.0001) dir.set(0, 0.04, 1).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, dist);
}
camera.position.set(0, 0.6, 12.4); fitCamera();

/* ---------------------------------------------------------------- Background */
{
  const g = new THREE.SphereGeometry(120, 32, 24);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTop: { value: new THREE.Color('#0b1430') }, uMid: { value: new THREE.Color('#070b18') }, uBot: { value: new THREE.Color('#020308') } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 uTop,uMid,uBot;
      void main(){ float h = vDir.y; vec3 c = mix(uMid, uTop, smoothstep(-0.1,0.75,h)); c = mix(c, uBot, smoothstep(0.05,-0.8,h));
      gl_FragColor = vec4(c,1.0); }`,
  });
  scene.add(new THREE.Mesh(g, m));

  const N = 2600, pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = rnd() * TAU, b = Math.acos(2 * rnd() - 1), r = 55 + rnd() * 40; pos[i * 3] = r * Math.sin(b) * Math.cos(a); pos[i * 3 + 1] = r * Math.cos(b); pos[i * 3 + 2] = r * Math.sin(b) * Math.sin(a); seed[i] = rnd(); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const sm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float aSeed; uniform float uTime,uPR; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        vA = 0.35 + 0.65*abs(sin(uTime*(0.4+aSeed*1.6)+aSeed*60.0)); gl_PointSize = (0.8+aSeed*1.8)*uPR; }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord-0.5); if(r>0.5) discard; float a = smoothstep(0.5,0.0,r); gl_FragColor = vec4(vec3(0.85,0.9,1.0)*a*vA*0.9, a*vA); }`,
  });
  const stars = new THREE.Points(sg, sm); stars.frustumCulled = false; scene.add(stars);
  S.starMat = sm;
}

/* ---------------------------------------------------------------- Particle body */
const MAX_P = 140000;
const P_UNIFORMS = {
  uW: { value: new Array(NS).fill(0) },
  uTime: { value: 0 }, uSpread: { value: 0 }, uBurst: { value: 0 }, uTwinkle: { value: 1 },
  uSize: { value: 0.03 }, uProj: { value: 1000 }, uDim: { value: 1 }, uAmb: { value: 1 },
  uGold: { value: new THREE.Color('#ffc860') },
  uColB: { value: Array.from({ length: NS }, () => new THREE.Color()) },
  uColC: { value: Array.from({ length: NS }, () => new THREE.Color()) },
  uMix: { value: [0.42, 0.3, 0.55, 0.72, 0.5, 0.34, 0.3] },
  uGain: { value: [1.0, 1.0, 1.05, 1.0, 0.62, 1.0, 1.0] },
};
let points, pGeo;
function buildParticles() {
  pGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX_P * 3), seed = new Float32Array(MAX_P);
  for (let i = 0; i < MAX_P; i++) {
    const p = treePoint(); pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; seed[i] = rnd();
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  for (let s = 1; s < NS; s++) {
    const arr = new Float32Array(MAX_P * 3), fn = POINT_FN[SHAPES[s].id];
    for (let i = 0; i < MAX_P; i++) { const p = fn(); arr[i * 3] = p[0]; arr[i * 3 + 1] = p[1]; arr[i * 3 + 2] = p[2]; }
    pGeo.setAttribute('aP' + s, new THREE.BufferAttribute(arr, 3));
  }
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: P_UNIFORMS,
    vertexShader: `
      attribute vec3 aP1; attribute vec3 aP2; attribute vec3 aP3; attribute vec3 aP4; attribute vec3 aP5; attribute vec3 aP6;
      attribute float aSeed;
      uniform float uW[7]; uniform float uTime,uSpread,uBurst,uTwinkle,uSize,uProj,uDim,uAmb;
      uniform vec3 uGold; uniform vec3 uColB[7]; uniform vec3 uColC[7]; uniform float uMix[7]; uniform float uGain[7];
      varying vec3 vColor;
      void main(){
        vec3 p = position*uW[0] + aP1*uW[1] + aP2*uW[2] + aP3*uW[3] + aP4*uW[4] + aP5*uW[5] + aP6*uW[6];
        float sq = uW[0]*uW[0]+uW[1]*uW[1]+uW[2]*uW[2]+uW[3]*uW[3]+uW[4]*uW[4]+uW[5]*uW[5]+uW[6]*uW[6];
        float trans = clamp(1.0 - sq, 0.0, 1.0);
        float ang = trans * (1.6 + aSeed*3.4);
        float cs = cos(ang), sn = sin(ang);
        p.xz = vec2(p.x*cs - p.z*sn, p.x*sn + p.z*cs);
        p += vec3(sin(p.y*1.7+uTime*1.3+aSeed*6.28), cos(p.x*1.3-uTime*1.1+aSeed*3.1), sin(p.z*1.5+uTime*0.9+aSeed*4.7)) * trans * 1.5;
        vec3 dir = normalize(p + vec3(0.0001));
        p += dir * uSpread * (4.5 + 10.0*fract(aSeed*5.3));
        p += dir * uBurst * (3.0 + 9.0*fract(aSeed*2.7));
        p += dir * sin(uTime*1.4 + aSeed*40.0) * 0.028 * (1.0 + uSpread*2.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 1.0 + uTwinkle * (0.55*sin(uTime*(1.6+aSeed*4.5) + aSeed*100.0) + 0.3*sin(uTime*9.0 + aSeed*50.0));
        vec3 w = vec3(0.0); vec3 cB = vec3(0.0); vec3 cC = vec3(0.0); float gain = 0.0;
        for (int i=0;i<7;i++){ float wi = uW[i]; gain += uGain[i]*wi; w += vec3(1.0-uMix[i], uMix[i]*0.72, uMix[i]*0.28)*wi; cB += uColB[i]*wi; cC += uColC[i]*wi; }
        float pick = fract(aSeed*13.7);
        vec3 cA = mix(uGold, vec3(1.0,0.97,0.9), fract(aSeed*3.3)*0.55);
        vec3 col = pick < w.x ? cA : (pick < w.x+w.y ? cB : cC);
        vColor = col * max(tw, 0.15) * uDim * uAmb * 0.3 * gain;
        gl_PointSize = uSize * (0.45 + fract(aSeed*9.1)*1.15) * (1.0 + uSpread*1.1 + uBurst*0.8) * uProj / max(-mv.z, 0.1);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      void main(){ float r = length(gl_PointCoord-0.5); if(r>0.5) discard;
        float core = smoothstep(0.5, 0.0, r); float g = pow(core, 2.4) + pow(core, 9.0)*1.5;
        gl_FragColor = vec4(vColor*g, g); }`,
  });
  points = new THREE.Points(pGeo, mat);
  points.frustumCulled = false;
  world.add(points);
}
buildParticles();

/* ---------------------------------------------------------------- Ornaments */
const DECO = { baubles: 84, gifts: 20, bows: 16, bells: 14, cards: EDITION.cardSlots };
const decos = []; // {kind, index, targets:[{p:Vector3, ry, s}], seed}
function makeDeco(kind, count, seedBase) {
  for (let i = 0; i < count; i++) {
    const targets = SHAPES.map((sh) => { const t = decoTarget(sh.id, seedBase + i * 17 + 3); return { p: new THREE.Vector3(...t.p), ry: t.ry, s: t.s }; });
    decos.push({ kind, index: i, targets, seed: rnd() });
  }
}
makeDeco('bauble', DECO.baubles, 100); makeDeco('gift', DECO.gifts, 500); makeDeco('bow', DECO.bows, 900); makeDeco('bell', DECO.bells, 1300); makeDeco('card', DECO.cards, 1700);

const metal = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.82, roughness: 0.2, envMapIntensity: 0.95, ...o });
const mats = {
  bauble: metal('#ffffff', { roughness: 0.14 }),
  gift: metal('#ffffff', { roughness: 0.35, metalness: 0.35 }),
  ribbon: metal('#f4d48a', { roughness: 0.25 }),
  bow: metal('#ffffff', { roughness: 0.3, metalness: 0.45 }),
  bell: metal('#f6d58e', { roughness: 0.18 }),
};
const meshes = {};
{
  const sg = new THREE.SphereGeometry(0.115, 24, 16);
  meshes.bauble = new THREE.InstancedMesh(sg, mats.bauble, DECO.baubles);

  const box = new THREE.BoxGeometry(0.36, 0.26, 0.36);
  meshes.gift = new THREE.InstancedMesh(box, mats.gift, DECO.gifts);
  const r1 = new THREE.BoxGeometry(0.375, 0.275, 0.07), r2 = new THREE.BoxGeometry(0.07, 0.275, 0.375);
  const b1 = new THREE.SphereGeometry(0.075, 12, 10); b1.translate(-0.07, 0.19, 0); b1.scale(1.25, 0.8, 0.8);
  const b2 = new THREE.SphereGeometry(0.075, 12, 10); b2.translate(0.07, 0.19, 0); b2.scale(1.25, 0.8, 0.8);
  const b3 = new THREE.SphereGeometry(0.04, 10, 8); b3.translate(0, 0.16, 0);
  meshes.ribbon = new THREE.InstancedMesh(mergeGeometries([r1, r2, b1, b2, b3]), mats.ribbon, DECO.gifts);

  const c1 = new THREE.SphereGeometry(0.1, 14, 10); c1.scale(1.25, 0.85, 0.42); c1.translate(-0.14, 0.02, 0);
  const c2 = new THREE.SphereGeometry(0.1, 14, 10); c2.scale(1.25, 0.85, 0.42); c2.translate(0.14, 0.02, 0);
  const kn = new THREE.SphereGeometry(0.05, 12, 10);
  const t1 = new THREE.BoxGeometry(0.05, 0.2, 0.02); t1.rotateZ(0.35); t1.translate(-0.06, -0.12, 0);
  const t2 = new THREE.BoxGeometry(0.05, 0.2, 0.02); t2.rotateZ(-0.35); t2.translate(0.06, -0.12, 0);
  meshes.bow = new THREE.InstancedMesh(mergeGeometries([c1, c2, kn, t1, t2]), mats.bow, DECO.bows);

  const prof = [[0.001, 0.13], [0.045, 0.125], [0.085, 0.08], [0.105, 0.0], [0.135, -0.08], [0.175, -0.125], [0.18, -0.14]].map((p) => new THREE.Vector2(p[0], p[1]));
  const lathe = new THREE.LatheGeometry(prof, 24);
  const clap = new THREE.SphereGeometry(0.04, 10, 8); clap.translate(0, -0.15, 0);
  const top = new THREE.TorusGeometry(0.03, 0.01, 8, 16); top.translate(0, 0.16, 0);
  meshes.bell = new THREE.InstancedMesh(mergeGeometries([lathe.toNonIndexed(), clap.toNonIndexed(), top.toNonIndexed()]), mats.bell, DECO.bells);

  for (const k of Object.keys(meshes)) { meshes[k].frustumCulled = false; meshes[k].instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.add(meshes[k]); }
}

/* ---------------------------------------------------------------- Photo cards */
const CARD_W = 600, CARD_H = 760;      // logical drawing size of a photo card
const CARD_TEX_SCALE = IS_PAID ? 0.64 : 1; // smaller textures when 100 cards are on the tree
const CAPTIONS = ['Silent Night', 'First Snow', 'By the Fire', 'The Gift', 'Embrace', 'An Old Photo', 'Fireworks', 'Homeward', 'Hot Cocoa', 'The Tree', 'Your Smile', 'That Winter', 'Together', 'Under the Lights', 'A Wish', 'Far Away', 'Goodnight', 'Bells', 'Scarf', 'Countdown', 'Tomorrow'];
const ART = [['#1b2a5c', '#f3a6b8', '#ffe9a8'], ['#0f3b3a', '#f6d365', '#ffffff'], ['#3b1d5e', '#ff8fb1', '#ffe3a3'], ['#12355b', '#7fd8ff', '#fff6d8'], ['#5b1d2e', '#ffb36b', '#fff0d0'], ['#0e2a47', '#8be9c7', '#ffffff']];
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawBow(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const g = ctx.createLinearGradient(-40, -20, 40, 30); g.addColorStop(0, '#ff5b6e'); g.addColorStop(1, '#c81f3a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-34, -34, -58, -8, -42, 14); ctx.bezierCurveTo(-30, 28, -12, 12, 0, 0); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(34, -34, 58, -8, 42, 14); ctx.bezierCurveTo(30, 28, 12, 12, 0, 0); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(-22, 46); ctx.lineTo(-9, 41); ctx.lineTo(0, 10); ctx.fill();
  ctx.beginPath(); ctx.moveTo(4, 4); ctx.lineTo(22, 46); ctx.lineTo(9, 41); ctx.lineTo(0, 10); ctx.fill();
  ctx.fillStyle = '#e93550'; ctx.beginPath(); ctx.arc(0, 2, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(-3, -1, 3, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawSnowflake(ctx, x, y, r) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) { ctx.rotate(TAU / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.moveTo(0, -r * 0.62); ctx.lineTo(-r * 0.24, -r * 0.82); ctx.moveTo(0, -r * 0.62); ctx.lineTo(r * 0.24, -r * 0.82); ctx.stroke(); }
  ctx.restore();
}
function drawArt(ctx, x, y, w, h, seed) {
  const p = ART[seed % ART.length], r = mulberry32(seed * 977 + 11);
  const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, p[0]); g.addColorStop(1, p[1]);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 14; i++) { ctx.globalAlpha = 0.05 + r() * 0.14; ctx.fillStyle = p[2]; ctx.beginPath(); ctx.arc(x + r() * w, y + r() * h * 0.8, 10 + r() * 48, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  const kind = seed % 5, cx = x + w / 2;
  ctx.fillStyle = p[2];
  if (kind === 0) {
    for (let k = 0; k < 3; k++) { const ty = y + h * (0.36 + k * 0.14), tw = w * (0.15 + k * 0.085); ctx.beginPath(); ctx.moveTo(cx, ty - h * 0.13); ctx.lineTo(cx + tw, ty + h * 0.11); ctx.lineTo(cx - tw, ty + h * 0.11); ctx.closePath(); ctx.fill(); }
    ctx.fillRect(cx - w * 0.025, y + h * 0.78, w * 0.05, h * 0.09);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, y + h * 0.2, w * 0.035, 0, TAU); ctx.fill();
  } else if (kind === 1) {
    const mx = cx + w * 0.12, my = y + h * 0.32, mr = w * 0.15;
    ctx.save(); ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.clip();
    ctx.fillStyle = p[2]; ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    ctx.fillStyle = p[0]; ctx.globalAlpha = 0.92; ctx.beginPath(); ctx.arc(mx + mr * 0.5, my - mr * 0.22, mr * 0.98, 0, TAU); ctx.fill(); ctx.restore();
    ctx.globalAlpha = 1; ctx.fillStyle = p[2];
    for (let i = 0; i < 9; i++) { const sx = x + r() * w, sy = y + r() * h * 0.6, ss = 3 + r() * 6; ctx.beginPath(); ctx.moveTo(sx, sy - ss); ctx.lineTo(sx + ss * 0.3, sy - ss * 0.3); ctx.lineTo(sx + ss, sy); ctx.lineTo(sx + ss * 0.3, sy + ss * 0.3); ctx.lineTo(sx, sy + ss); ctx.lineTo(sx - ss * 0.3, sy + ss * 0.3); ctx.lineTo(sx - ss, sy); ctx.lineTo(sx - ss * 0.3, sy - ss * 0.3); ctx.closePath(); ctx.fill(); }
  } else if (kind === 2) {
    const bw = w * 0.46, bh = h * 0.3, bx = cx - bw / 2, by = y + h * 0.46;
    ctx.fillRect(bx, by, bw, bh); ctx.fillRect(bx - w * 0.03, by - h * 0.06, bw + w * 0.06, h * 0.07);
    ctx.fillStyle = p[0]; ctx.globalAlpha = 0.55; ctx.fillRect(cx - w * 0.035, by - h * 0.06, w * 0.07, bh + h * 0.06); ctx.globalAlpha = 1;
    ctx.fillStyle = p[2]; drawBow(ctx, cx, by - h * 0.07, 0.9);
  } else if (kind === 3) {
    ctx.save(); ctx.translate(cx, y + h * 0.5); ctx.scale(w / 380, w / 380);
    ctx.beginPath(); ctx.moveTo(0, 90); ctx.bezierCurveTo(-150, -20, -70, -130, 0, -50); ctx.bezierCurveTo(70, -130, 150, -20, 0, 90); ctx.fill(); ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(10,20,40,.55)';
    ctx.beginPath(); ctx.moveTo(x, y + h * 0.72); ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.52, x + w * 0.62, y + h * 0.72); ctx.quadraticCurveTo(x + w * 0.85, y + h * 0.84, x + w, y + h * 0.66); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = p[2]; ctx.fillRect(cx - w * 0.09, y + h * 0.56, w * 0.18, h * 0.13);
    ctx.beginPath(); ctx.moveTo(cx - w * 0.12, y + h * 0.56); ctx.lineTo(cx, y + h * 0.44); ctx.lineTo(cx + w * 0.12, y + h * 0.56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffcf6b'; ctx.fillRect(cx - w * 0.025, y + h * 0.61, w * 0.05, h * 0.05);
  }
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 46; i++) { ctx.globalAlpha = 0.35 + r() * 0.55; ctx.beginPath(); ctx.arc(x + r() * w, y + r() * h, 1 + r() * 2.6, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  const vg = ctx.createRadialGradient(cx, y + h / 2, h * 0.3, cx, y + h / 2, h * 0.8); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.38)');
  ctx.fillStyle = vg; ctx.fillRect(x, y, w, h);
}
const cards = [];
const cardGeo = new THREE.PlaneGeometry(1, CARD_H / CARD_W);
function buildCard(i) {
  const cv = document.createElement('canvas'); cv.width = Math.round(CARD_W * CARD_TEX_SCALE); cv.height = Math.round(CARD_H * CARD_TEX_SCALE);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false, color: '#9a9a9a' });
  const mesh = new THREE.Mesh(cardGeo, mat);
  mesh.userData = { cv, tex, img: null, caption: `Dec ${String((i % 28) + 1).padStart(2, '0')}, 2026 · ${CAPTIONS[i % CAPTIONS.length]}` };
  paintCard(mesh);
  return mesh;
}
function paintCard(mesh) {
  const { cv, tex, img, caption } = mesh.userData, ctx = cv.getContext('2d');
  ctx.setTransform(CARD_TEX_SCALE, 0, 0, CARD_TEX_SCALE, 0, 0);
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  ctx.save(); roundRect(ctx, 2, 2, CARD_W - 4, CARD_H - 4, 28); ctx.clip();
  const fg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  fg.addColorStop(0, '#fff0c2'); fg.addColorStop(0.28, '#d7ab52'); fg.addColorStop(0.5, '#ffe7a6'); fg.addColorStop(0.74, '#c8973f'); fg.addColorStop(1, '#f6dc98');
  ctx.fillStyle = fg; ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = 'rgba(255,255,255,.14)'; for (let i = 0; i < 90; i++) ctx.fillRect(0, Math.random() * CARD_H, CARD_W, 1);
  ctx.restore();
  ctx.fillStyle = '#fbf5e6'; roundRect(ctx, 18, 18, CARD_W - 36, CARD_H - 36, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(190,145,60,.55)'; ctx.lineWidth = 2; roundRect(ctx, 18, 18, CARD_W - 36, CARD_H - 36, 18); ctx.stroke();
  const px = 44, py = 52, pw = CARD_W - 88, ph = 566;
  ctx.save(); roundRect(ctx, px, py, pw, ph, 8); ctx.clip();
  if (img) { const s = Math.max(pw / img.width, ph / img.height), dw = img.width * s, dh = img.height * s; ctx.drawImage(img, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh); }
  else drawArt(ctx, px, py, pw, ph, mesh.userData.seed ?? 0);
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,90,30,.45)'; ctx.lineWidth = 1.5; roundRect(ctx, px, py, pw, ph, 8); ctx.stroke();
  ctx.fillStyle = '#6b5326'; ctx.font = '500 28px Georgia, "Times New Roman", serif'; ctx.textAlign = 'center';
  ctx.fillText(caption, CARD_W / 2, 676, CARD_W - 60);
  ctx.fillStyle = 'rgba(107,83,38,.55)'; ctx.font = '400 14px -apple-system, "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('LUMITREE 3D  ·  A LITTLE CHRISTMAS MAGIC', CARD_W / 2, 708, CARD_W - 60);
  drawBow(ctx, 50, 44, 1.05);
  ctx.fillStyle = '#16233c'; ctx.beginPath(); ctx.arc(CARD_W - 52, 46, 26, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#f4d48a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(CARD_W - 52, 46, 26, 0, TAU); ctx.stroke();
  drawSnowflake(ctx, CARD_W - 52, 46, 15);
  tex.needsUpdate = true;
}
for (let i = 0; i < DECO.cards; i++) {
  const m = buildCard(i); m.userData.seed = i; paintCard(m);
  m.userData.deco = decos.find((d) => d.kind === 'card' && d.index === i);
  m.userData.photoIndex = i;
  world.add(m); cards.push(m);
}

/* ---------------------------------------------------------------- Top star / halo / snow / wish ring */
function glowTexture(inner = 'rgba(255,235,180,1)', mid = 'rgba(255,200,110,.35)') {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, inner); g.addColorStop(0.25, mid); g.addColorStop(1, 'rgba(255,180,80,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const starGroup = new THREE.Group(); world.add(starGroup);
let starMesh, starGlow, flareH, flareV;
{
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.125 : 0.31; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  g.translate(0, 0, -0.05);
  starMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffcf6b', emissiveIntensity: 0.85, metalness: 0.4, roughness: 0.25 }));
  starGroup.add(starMesh);
  const gt = glowTexture();
  starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
  starGlow.scale.set(1.7, 1.7, 1); starGroup.add(starGlow);
  const fc = document.createElement('canvas'); fc.width = 512; fc.height = 32; const fx = fc.getContext('2d');
  const lg = fx.createLinearGradient(0, 0, 512, 0); lg.addColorStop(0, 'rgba(255,220,150,0)'); lg.addColorStop(0.5, 'rgba(255,240,200,1)'); lg.addColorStop(1, 'rgba(255,220,150,0)');
  fx.fillStyle = lg; fx.fillRect(0, 10, 512, 12);
  const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
  flareH = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.28 }));
  flareH.scale.set(2.8, 0.2, 1); starGroup.add(flareH);
  flareV = flareH.clone(); flareV.material = flareH.material.clone(); flareV.scale.set(0.2, 1.8, 1); starGroup.add(flareV);
}
const halo = new THREE.Group(); world.add(halo);
{
  const r1 = new THREE.Mesh(new THREE.RingGeometry(2.42, 2.56, 160), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const r2 = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.05, 160), new THREE.MeshBasicMaterial({ color: '#ffb84d', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  r1.rotation.x = r2.rotation.x = -Math.PI / 2; r1.position.y = r2.position.y = BASE_Y - 0.03;
  halo.add(r1, r2); S.haloRings = [r1, r2];
}
const snow = (() => {
  const N = 1500, pos = new Float32Array(N * 3), sd = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (rnd() - 0.5) * 26; pos[i * 3 + 1] = rnd() * 16 - 7; pos[i * 3 + 2] = (rnd() - 0.5) * 26; sd[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uDim: { value: 1 } },
    vertexShader: `attribute float aSeed; uniform float uTime,uPR; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y - uTime*(0.5+aSeed*0.9), 16.0) - 7.0;
        p.x += sin(uTime*0.6 + aSeed*30.0)*0.4; p.z += cos(uTime*0.5 + aSeed*20.0)*0.4;
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; vA = 0.35+0.55*aSeed;
        gl_PointSize = (1.2+aSeed*2.6)*uPR*(14.0/max(-mv.z,1.0)); }`,
    fragmentShader: `varying float vA; uniform float uDim; void main(){ float r=length(gl_PointCoord-0.5); if(r>0.5) discard; float a=smoothstep(0.5,0.05,r); gl_FragColor=vec4(vec3(1.0)*a*vA*uDim*0.45, a*vA); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); S.snowMat = m; return p;
})();
const wishCanvas = document.createElement('canvas'); wishCanvas.width = 2048; wishCanvas.height = 128;
const wishTex = new THREE.CanvasTexture(wishCanvas); wishTex.colorSpace = THREE.SRGBColorSpace; wishTex.wrapS = THREE.RepeatWrapping; wishTex.repeat.set(2, 1); wishTex.anisotropy = 4;
const wishMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 0.62, 96, 1, true), new THREE.MeshBasicMaterial({ map: wishTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, toneMapped: false, opacity: 0.95 }));
wishMesh.position.y = BASE_Y - 0.25; world.add(wishMesh);
function setWish(text) {
  const c = wishCanvas.getContext('2d'); c.clearRect(0, 0, 2048, 128);
  c.font = '500 58px Georgia, "Times New Roman", serif'; c.textBaseline = 'middle'; c.fillStyle = '#ffe6ac';
  c.shadowColor = 'rgba(255,200,100,.9)'; c.shadowBlur = 18;
  const unit = '✦  ' + text + '  ✦  ';
  const w = c.measureText(unit).width; const n = Math.max(1, Math.floor(2048 / w));
  for (let i = 0; i < n; i++) c.fillText(unit, (2048 / n) * i + (2048 / n - w) / 2, 66);
  wishTex.needsUpdate = true;
}
setWish('Merry Christmas · May the world be gentle with you');

/* ---------------------------------------------------------------- Palette */
function applyPalette(key) {
  const p = PALETTES[key] || PALETTES.warm; S.params.palette = key;
  P_UNIFORMS.uGold.value.set(p.gold);
  SHAPES.forEach((sh, i) => { const [b, c] = SHAPE_COLORS[sh.id]; P_UNIFORMS.uColB.value[i].set(p[b]); P_UNIFORMS.uColC.value[i].set(p[c]); });
  const cols = [p.gold, p.red, p.green, p.blue, p.pink, p.ice].map((c) => new THREE.Color(c));
  const r = mulberry32(42);
  decos.filter((d) => d.kind === 'bauble').forEach((d, i) => meshes.bauble.setColorAt(i, cols[Math.floor(r() * cols.length)]));
  meshes.bauble.instanceColor.needsUpdate = true;
  const gc = [p.red, p.green, p.blue, p.accent, p.pink].map((c) => new THREE.Color(c));
  decos.filter((d) => d.kind === 'gift').forEach((d, i) => meshes.gift.setColorAt(i, gc[i % gc.length]));
  meshes.gift.instanceColor.needsUpdate = true;
  const bc = [p.red, p.gold, p.pink, p.green].map((c) => new THREE.Color(c));
  decos.filter((d) => d.kind === 'bow').forEach((d, i) => meshes.bow.setColorAt(i, bc[i % bc.length]));
  meshes.bow.instanceColor.needsUpdate = true;
  mats.ribbon.color.set(p.gold); mats.bell.color.set(p.gold);
  mats.bow.color.set('#ffffff'); mats.gift.color.set('#ffffff');
}
applyPalette('warm');

/* ---------------------------------------------------------------- Shape switching */
function setShape(i, silent) {
  i = ((i % NS) + NS) % NS;
  S.shape = i; for (let k = 0; k < NS; k++) S.wTarget[k] = k === i ? 1 : 0;
  document.querySelectorAll('#nav button').forEach((b, k) => b.classList.toggle('on', k === i));
  $('#tag-en').textContent = SHAPES[i].en; $('#tag-cn').textContent = SHAPES[i].cn;
  $('#hero').classList.toggle('fade', i === 1 || i === 5);
  if (!silent) toast(SHAPES[i].name);
}
function scatter(on) { S.spreadTarget = on ? 1 : 0; }
function toast(msg, ms = 1700) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }

/* ---------------------------------------------------------------- Photo focus */
const focusGroup = new THREE.Group(); scene.add(focusGroup);
const FS = { card: null, phase: 'none', t: 0, from: null, orig: null };
function cardTarget() {
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const d = 3.3;
  const pos = camera.position.clone().addScaledVector(dir, d);
  const vH = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
  return { pos, quat: camera.quaternion.clone(), scale: (vH * 0.66) / (CARD_H / CARD_W) };
}
function origWorld(card) {
  const p = card.userData.orig.p.clone(); world.localToWorld(p);
  const q = world.quaternion.clone().multiply(card.userData.orig.q);
  return { pos: p, quat: q, scale: card.userData.orig.s };
}
function openCard(card) {
  if (FS.card) return;
  card.userData.orig = { p: card.position.clone(), q: card.quaternion.clone(), s: card.scale.x };
  world.updateMatrixWorld(true);
  focusGroup.attach(card);
  card.matrixAutoUpdate = true;
  FS.card = card; FS.phase = 'in'; FS.t = 0;
  FS.from = { pos: card.position.clone(), quat: card.quaternion.clone(), scale: card.scale.x };
  $('#fc-t').textContent = card.userData.caption; $('#focuscap').classList.add('show');
  S.spreadTarget = Math.max(S.spreadTarget, 0.35);
}
function closeCard() {
  if (!FS.card || FS.phase === 'out') return;
  FS.phase = 'out'; FS.t = 0;
  FS.from = { pos: FS.card.position.clone(), quat: FS.card.quaternion.clone(), scale: FS.card.scale.x };
  $('#focuscap').classList.remove('show');
  if (!S.memory) S.spreadTarget = 0;
}
function updateFocus(dt) {
  if (!FS.card) return;
  const c = FS.card; FS.t = Math.min(1, FS.t + dt / (FS.phase === 'out' ? 0.55 : 0.7));
  const e = ease(FS.t);
  const to = FS.phase === 'out' ? origWorld(c) : cardTarget();
  c.position.lerpVectors(FS.from.pos, to.pos, e);
  c.quaternion.slerpQuaternions(FS.from.quat, to.quat, e);
  c.scale.setScalar(lerp(FS.from.scale, to.scale, e));
  if (FS.phase === 'in' && FS.t >= 1) FS.phase = 'hold';
  if (FS.phase === 'out' && FS.t >= 1) {
    world.add(c); c.position.copy(c.userData.orig.p); c.quaternion.copy(c.userData.orig.q); c.scale.setScalar(c.userData.orig.s);
    c.matrixAutoUpdate = false; c.updateMatrix();
    FS.card = null; FS.phase = 'none';
  }
}

/* ---------------------------------------------------------------- Camera preview + gestures */
/* Uses the modern MediaPipe Tasks Vision HandLandmarker instead of the legacy
   @mediapipe/hands solution. The legacy engine preloaded ~24MB into blob URLs and
   used a worker, which fails on many mobile browsers. All assets here are local
   and the CPU delegate keeps it working on iOS Safari and Android Chrome. */
const video = $('#cam-video'), overlay = $('#cam-overlay'), octx = overlay.getContext('2d');
const CAM_OFF_HTML = $('#cam-off').innerHTML;
let handLandmarker = null, camOn = false, handsBusy = false, latMs = 0, lastTs = 0, visionReady = null, preloadPromise = null;

function showCamStatus(text) {
  const off = $('#cam-off');
  off.textContent = text;
  $('#cam').classList.remove('error');
  $('#cam').classList.add('loading');
}
function clearCamStatus() { $('#cam').classList.remove('loading'); }

function showCamError(msg, ms = 3500) {
  const off = $('#cam-off');
  off.textContent = '';
  const wrap = document.createElement('div');
  const icon = document.createElement('b'); icon.textContent = '⚠️';
  wrap.appendChild(icon);
  wrap.appendChild(document.createTextNode(msg + ' · Tap to retry'));
  off.appendChild(wrap);
  $('#cam').classList.add('error');
  toast(msg, ms);
}
const G = { gesture: 'none', buf: [], cooldown: 0, pinch0: 0, zoom0: 1, handX: 0, lastDiscrete: '', stable: 0 };
const GESTURE_NAME = { none: '—', open: 'Open · Scatter', fist: 'Fist · Gather', victory: 'Peace · Next shape', three: 'Three · Previous shape', point: 'Point · Zoom in', pinch: 'Pinch · Zoom', thumb: '—', six: 'Shaka · Music', rock: 'Rock · Open a photo' };

async function loadVision() {
  const base = document.baseURI;
  const url = new URL('vendor/mediapipe/vision_bundle.mjs', base).href;
  const mod = await import(url);
  const vision = await mod.FilesetResolver.forVisionTasks(new URL('vendor/mediapipe/wasm/', base).href);
  const model = new URL('vendor/mediapipe/hand_landmarker.task', base).href;
  return { HandLandmarker: mod.HandLandmarker, vision, model };
}
async function createHandLandmarker() {
  if (!visionReady) visionReady = loadVision();
  let v;
  try { v = await visionReady; }
  catch (e) { visionReady = null; throw e; }
  const make = (delegate) => v.HandLandmarker.createFromOptions(v.vision, {
    baseOptions: { modelAssetPath: v.model, delegate },
    runningMode: 'VIDEO', numHands: 2,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { return await make('CPU'); }
  catch (e1) {
    try { return await make('GPU'); }
    catch (e2) { throw e1; }
  }
}
/* Download and compile the ~17MB wasm + model while the visitor is still
   looking at the tree, so tapping Gesture does not start a cold 25s load. */
function preloadGestureEngine() {
  if (handLandmarker) return Promise.resolve(handLandmarker);
  if (preloadPromise) return preloadPromise;
  preloadPromise = createHandLandmarker()
    .then((h) => { handLandmarker = h; clearCamStatus(); return h; })
    .catch((e) => { preloadPromise = null; visionReady = null; console.warn('[gesture] preload failed', e); throw e; });
  return preloadPromise;
}
function scheduleGesturePreload() {
  const go = () => setTimeout(() => { preloadGestureEngine().catch(() => {}); }, 0);
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 5000 });
  else setTimeout(go, 2500);
}
async function startGesture() {
  if (camOn) return;
  try {
    // Instagram / Facebook / WeChat in-app browsers on iOS block getUserMedia.
    // Tell the user to open the page in a real browser instead of failing silently.
    const ua = navigator.userAgent || '';
    if (/Instagram|FBAV|FB_IAB|Messenger|MicroMessenger|WeChat|LINE|Twitter|Telegram/i.test(ua)) {
      showCamError('Camera is blocked in this in-app browser. Open in Safari or Chrome to use gestures.', 6000);
      return;
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera access needs https or localhost. Open this page over https.');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false,
    });
    video.srcObject = stream;
    video.muted = true; video.playsInline = true;
    video.setAttribute('playsinline', '');
    try { await video.play(); }
    catch (e) { if (e && e.name === 'AbortError') { /* stream attached; wait for frames below */ } else throw e; }
    if (video.readyState < 2) {
      await new Promise((resolve, reject) => {
        const to = setTimeout(() => reject(new Error('Camera stream did not become ready')), 8000);
        const ok = () => { clearTimeout(to); resolve(); };
        video.addEventListener('loadeddata', ok, { once: true });
        video.addEventListener('canplay', ok, { once: true });
      });
    }
    if (!handLandmarker) {
      showCamStatus('Loading gesture engine…');
      let to, seconds = 0;
      const timeout = new Promise((_, reject) => { to = setTimeout(() => reject(new Error('model-timeout')), 90000); });
      const ticker = setInterval(() => { seconds += 5; if (!handLandmarker) showCamStatus('Loading gesture engine… ' + seconds + 's'); }, 5000);
      try { handLandmarker = await Promise.race([preloadGestureEngine(), timeout]); }
      catch (e) {
        if (e && e.message === 'model-timeout') { preloadPromise = null; visionReady = null; }
        throw e;
      }
      finally { clearTimeout(to); clearInterval(ticker); clearCamStatus(); }
    }
    camOn = true; sendErr = 0;
    $('#cam').classList.remove('error');
    $('#cam-off').innerHTML = CAM_OFF_HTML;
    $('#cam-off').style.display = 'none'; $('#cam-gest').style.display = ''; $('#b-gesture').classList.add('on'); $('#b-gesture').textContent = 'Stop Gestures';
    $('#legend').classList.remove('hide');
    toast('Gesture control is live');
  } catch (e) {
    const msg = (e && e.message === 'model-timeout') ? 'Gesture engine is loading slowly. Tap to retry — mobile data may need a minute.'
      : (e && e.name === 'NotAllowedError') ? 'Camera permission denied. Allow camera access in your browser settings.'
      : (e && e.name === 'NotFoundError') ? 'No camera found on this device.'
      : (e && e.name === 'NotReadableError') ? 'Camera is in use by another app. Close it and try again.'
      : 'Gesture setup failed: ' + (e && e.message ? e.message : e);
    console.error('[gesture]', e);
    stopGesture();
    showCamError(msg);
    $('#cam-off').style.display = 'grid';
  }
}
function stopGesture() {
  camOn = false;
  if (video.srcObject) { video.srcObject.getTracks().forEach((t) => t.stop()); video.srcObject = null; }
  $('#cam-off').style.display = 'grid'; $('#cam-gest').style.display = 'none'; $('#b-gesture').classList.remove('on'); $('#b-gesture').textContent = 'Gesture Control';
  octx.clearRect(0, 0, overlay.width, overlay.height);
  scatter(false);
}
let sendErr = 0;
function detect() {
  if (!camOn || handsBusy || !handLandmarker || video.readyState < 2) return;
  handsBusy = true; const t0 = performance.now();
  try {
    lastTs = Math.max(Math.round(t0), lastTs + 1);
    onHands(handLandmarker.detectForVideo(video, lastTs));
    latMs = performance.now() - t0; sendErr = 0;
  } catch (e) {
    if (++sendErr === 3) { console.error('[gesture] detect failed', e); toast('Gesture tracking hit an error. Please refresh the page.'); }
  }
  handsBusy = false;
}
function classify(lm) {
  const d = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
  const ext = (tip, pip) => d(tip, 0) > d(pip, 0) * 1.12;
  const f = { thumb: d(4, 17) > d(3, 17) * 1.08, index: ext(8, 6), middle: ext(12, 10), ring: ext(16, 14), pinky: ext(20, 18) };
  const n = f.index + f.middle + f.ring + f.pinky;
  const pinchD = d(4, 8);
  let g = 'none';
  if (pinchD < 0.055 && n <= 1) g = 'pinch';
  else if (n === 0 && f.thumb) g = 'thumb';
  else if (n === 0) g = 'fist';
  else if (n === 1 && f.index) g = 'point';
  else if (n === 2 && f.index && f.middle) g = 'victory';
  else if (n === 2 && f.index && f.pinky) g = 'rock';
  else if (n === 3 && f.index && f.middle && f.ring) g = 'three';
  else if (n === 1 && f.pinky) g = 'six';
  else if (n >= 4) g = 'open';
  return { g, cx: lm[9].x, cy: lm[9].y, pinchD };
}
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function onHands(res) {
  const W = overlay.width = video.videoWidth || 640, H = overlay.height = video.videoHeight || 480;
  octx.clearRect(0, 0, W, H);
  const list = res.landmarks || res.multiHandLandmarks || [];
  const info = list.map(classify);
  octx.lineWidth = 3; octx.strokeStyle = 'rgba(255,220,150,.85)'; octx.fillStyle = '#fff';
  list.forEach((lm) => {
    octx.beginPath(); BONES.forEach(([a, b]) => { octx.moveTo(lm[a].x * W, lm[a].y * H); octx.lineTo(lm[b].x * W, lm[b].y * H); }); octx.stroke();
    lm.forEach((p, i) => { octx.beginPath(); octx.arc(p.x * W, p.y * H, i % 4 === 0 ? 4 : 3, 0, TAU); octx.fill(); });
  });
  if (!info.length) { G.gesture = 'none'; G.buf.length = 0; $('#cam-gest').textContent = 'No hand detected'; return; }
  const main = info[0];
  G.buf.push(main.g); if (G.buf.length > 5) G.buf.shift();
  const counts = {}; G.buf.forEach((g) => (counts[g] = (counts[g] || 0) + 1));
  const stable = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const g = stable[1] >= 3 ? stable[0] : G.gesture;
  $('#cam-gest').textContent = GESTURE_NAME[g] || g;
  const now = performance.now();
  const fire = (name, fn) => { if (g === name && (G.lastDiscrete !== name || now - G.cooldown > 1100)) { G.lastDiscrete = name; G.cooldown = now; fn(); } };
  if (g !== G.gesture) G.gesture = g;
  // continuous actions
  if (g === 'open') scatter(true);
  else if (g === 'fist') scatter(false);
  if (info.length >= 2 && info.every((i) => i.g === 'open')) { if (S.burst < 0.2) { S.burst = 1; toast('Both hands open · Starburst'); } }
  if (g === 'point') camera.zoom = clamp(camera.zoom * (1 + 0.012 * (0.4 + S.params.cursorSpeed / 60)), 0.5, 2.6);
  if (g === 'pinch') { if (G.pinch0 === 0) { G.pinch0 = main.pinchD; G.zoom0 = camera.zoom; } camera.zoom = clamp(G.zoom0 * (G.pinch0 / Math.max(main.pinchD, 0.02)), 0.5, 2.6); }
  else G.pinch0 = 0;
  G.handX = 0.5 - main.cx;
  // discrete actions
  fire('victory', () => { if (FS.card) closeCard(); else setShape(S.shape + 1); });
  fire('three', () => setShape(S.shape - 1));
  fire('six', () => toggleMusic());
  fire('rock', () => { if (FS.card) closeCard(); else { const vis = cards.filter((c, i) => i < S.params.photoCount); if (vis.length) openCard(vis[Math.floor(rnd() * vis.length)]); } });
}

/* ---------------------------------------------------------------- Music box */
const SONGS = {
  jingle: { name: 'Jingle Bells', bpm: 150, notes: 'E5 E5 E5 - E5 E5 E5 - E5 G5 C5 D5 E5 - - - F5 F5 F5 F5 F5 E5 E5 E5 E5 E5 D5 D5 E5 D5 - G5 - E5 E5 E5 - E5 E5 E5 - E5 G5 C5 D5 E5 - - - F5 F5 F5 F5 F5 E5 E5 E5 E5 G5 G5 F5 D5 C5 - - -' },
  wish: { name: 'We Wish You a Merry Christmas', bpm: 132, notes: 'G4 C5 C5 D5 C5 B4 A4 - A4 A4 D5 D5 E5 D5 C5 B4 - G4 G4 E5 E5 F5 E5 D5 C5 - A4 G4 G4 F5 E5 D5 C5 - - - G4 C5 C5 D5 C5 B4 A4 - A4 A4 D5 D5 E5 D5 C5 B4 - G4 G4 E5 E5 F5 E5 D5 C5 - A4 G4 G4 F5 E5 D5 C5 - - -' },
  silent: { name: 'Silent Night', bpm: 96, notes: 'G4 - A4 G4 E4 - - - G4 - A4 G4 E4 - - - D5 - D5 B4 - - - C5 - C5 G4 - - - A4 - A4 C5 B4 A4 - G4 - A4 G4 E4 - - - D5 - D5 F5 D5 B4 - C5 - E5 - - - C5 G4 E4 G4 - F4 - D4 - - - C4 - - -' },
};
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freq = (n) => { const m = /^([A-G]#?)(\d)$/.exec(n); if (!m) return 0; return 440 * Math.pow(2, (NOTE[m[1]] + (parseInt(m[2]) - 4) * 12 - 9) / 12); };
let actx = null, master = null, musicOn = false, songIdx = 0, noteIdx = 0, nextNoteAt = 0, musicTimer = null, audioDest = null;
let customBuf = null, customSrc = null, customName = '';
const SONG_KEYS = Object.keys(SONGS);
function stopCustomAudio() { if (customSrc) { try { customSrc.stop(); } catch (e) {} try { customSrc.disconnect(); } catch (e) {} customSrc = null; } }
function startCustomAudio() {
  if (!customBuf) return false;
  stopCustomAudio();
  customSrc = actx.createBufferSource(); customSrc.buffer = customBuf; customSrc.loop = true;
  customSrc.connect(master); customSrc.start();
  return true;
}
function loadCustomAudio(file) {
  if (!EDITION.customAudio) { showUpgrade('music'); return; }
  ensureAudio();
  const fr = new FileReader();
  fr.onload = async () => {
    try {
      customBuf = await actx.decodeAudioData(fr.result);
      customName = file.name.replace(/\.[^.]+$/, '').slice(0, 28) || 'Your music';
      clearTimeout(musicTimer);
      musicOn = true; actx.resume(); master.gain.setTargetAtTime(0.9, actx.currentTime, 0.3);
      startCustomAudio();
      $('#b-music').classList.add('on');
      toast('♪ ' + customName);
    } catch (e) { toast('That audio file could not be played.'); }
  };
  fr.readAsArrayBuffer(file);
}
function ensureAudio() {
  if (actx) return;
  actx = new (window.AudioContext || window.webkitAudioContext)();
  master = actx.createGain(); master.gain.value = 0.0;
  const delay = actx.createDelay(1); delay.delayTime.value = 0.28;
  const fb = actx.createGain(); fb.gain.value = 0.32;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  master.connect(actx.destination); master.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(actx.destination);
  audioDest = actx.createMediaStreamDestination(); master.connect(audioDest);
}
function playNote(f, t, dur) {
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.9);
  const o1 = actx.createOscillator(); o1.type = 'sine'; o1.frequency.value = f;
  const o2 = actx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2.001;
  const g2 = actx.createGain(); g2.gain.value = 0.28;
  const o3 = actx.createOscillator(); o3.type = 'sine'; o3.frequency.value = f * 3.01;
  const g3 = actx.createGain(); g3.gain.value = 0.1;
  o1.connect(g); o2.connect(g2); g2.connect(g); o3.connect(g3); g3.connect(g); g.connect(master);
  [o1, o2, o3].forEach((o) => { o.start(t); o.stop(t + dur * 2.1); });
}
function schedule() {
  if (!musicOn) return;
  const song = SONGS[SONG_KEYS[songIdx]], beat = 60 / song.bpm / 2;
  while (nextNoteAt < actx.currentTime + 0.25) {
    const tok = song.notes.split(/\s+/)[noteIdx % song.notes.split(/\s+/).length];
    if (tok === '-') nextNoteAt += beat; else { const f = freq(tok); if (f) playNote(f, nextNoteAt, beat * 1.6); nextNoteAt += beat; }
    noteIdx++;
  }
  musicTimer = setTimeout(schedule, 60);
}
function toggleMusic(force) {
  ensureAudio();
  musicOn = force === undefined ? !musicOn : force;
  if (musicOn) {
    actx.resume(); master.gain.setTargetAtTime(0.9, actx.currentTime, 0.3);
    if (customBuf) startCustomAudio(); else { nextNoteAt = actx.currentTime + 0.08; schedule(); }
  } else {
    master.gain.setTargetAtTime(0.0001, actx.currentTime, 0.15);
    clearTimeout(musicTimer); stopCustomAudio();
  }
  $('#b-music').classList.toggle('on', musicOn);
  return musicOn;
}
function nextSong() {
  if (!EDITION.allSongs) { showUpgrade('music'); return; }
  if (customBuf) { stopCustomAudio(); customBuf = null; customName = ''; songIdx = 0; noteIdx = 0; }
  else { songIdx = (songIdx + 1) % SONG_KEYS.length; noteIdx = 0; }
  toast('♪ ' + SONGS[SONG_KEYS[songIdx]].name);
  if (musicOn) { clearTimeout(musicTimer); nextNoteAt = actx.currentTime + 0.1; schedule(); }
}

/* ---------------------------------------------------------------- Export */
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
let rec = null, recChunks = [], recording = false, recCanvas = null, recCtx = null;
function ensureRecCanvas() {
  if (!recCanvas) { recCanvas = document.createElement('canvas'); recCtx = recCanvas.getContext('2d'); }
  if (recCanvas.width !== canvas.width || recCanvas.height !== canvas.height) { recCanvas.width = canvas.width; recCanvas.height = canvas.height; }
  return recCanvas;
}
/* Free Edition watermark — drawn into the exported frames so it stays on the gift file */
function drawWatermarkOn(ctx, w, h) {
  const k = Math.max(1, w / 1440);
  ctx.save();
  ctx.font = `500 ${Math.round(14 * k)}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 8 * k;
  ctx.fillStyle = 'rgba(247,227,176,.62)';
  ctx.fillText(EDITION.brand + '  ·  Free Edition', w - 28 * k, h - 24 * k);
  ctx.restore();
}
function toggleRecord() {
  if (rec) { rec.stop(); return; }
  const src = EDITION.watermark ? ensureRecCanvas() : canvas;
  const stream = src.captureStream(30);
  if (audioDest && musicOn) stream.addTrack(audioDest.stream.getAudioTracks()[0]);
  recChunks = [];
  rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm', videoBitsPerSecond: 12e6 });
  rec.ondataavailable = (e) => e.data.size && recChunks.push(e.data);
  rec.onstop = () => {
    recording = false;
    download(new Blob(recChunks, { type: 'video/webm' }), `LumiTree_Gift_${Date.now()}.webm`);
    toast('Gift video saved');
    $('#b-record').textContent = 'Record'; rec = null;
  };
  rec.start(); recording = true;
  $('#b-record').textContent = 'Stop Recording'; toast('Recording…');
}

/* ---------------------------------------------------------------- Photo upload */
function prettyName(name) {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 26);
  return base ? base.replace(/\b\w/g, (c) => c.toUpperCase()) : '';
}
function loadPhotos(files) {
  const arr = [...files].filter((f) => f.type.startsWith('image/')); if (!arr.length) return;
  const used = S.uploadBase === undefined ? 0 : S.uploadBase + 1;
  const room = EDITION.maxPhotos - used;
  if (room <= 0) { showUpgrade('photos'); return; }
  const take = arr.slice(0, room), dropped = arr.length - take.length;
  let done = 0;
  take.forEach((f) => {
    const img = new Image(); img.onload = () => {
      const idx = (S.uploadBase = ((S.uploadBase ?? -1) + 1)) % DECO.cards;
      const c = cards[idx]; c.userData.img = img;
      c.userData.caption = prettyName(f.name) || CAPTIONS[idx % CAPTIONS.length];
      paintCard(c); done++;
      if (done === take.length) {
        S.params.photoCount = clamp(Math.max(S.params.photoCount, S.uploadBase + 1), 4, EDITION.maxPhotos);
        syncPanel(); updateMeta();
        toast(take.length === 1 ? '1 photo added to your tree' : take.length + ' photos added to your tree');
        if (dropped > 0) showUpgrade('photos');
      }
    }; img.onerror = () => { done++; };
    img.src = URL.createObjectURL(f);
  });
}
function updateMeta() {
  const n = S.params.photoCount;
  $('#meta-line').textContent = n + (n === 1 ? ' memory' : ' memories') + ' on the tree · '
    + (IS_PAID ? 'Full Edition · up to 100 photos' : 'Free Edition · up to ' + EDITION.maxPhotos + ' photos');
}

/* ---------------------------------------------------------------- UI construction */
const NAV = $('#nav');
SHAPES.forEach((s, i) => { const b = document.createElement('button'); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${s.icon}"/></svg><span>${s.name}</span>`; b.onclick = () => { setShape(i); }; NAV.appendChild(b); });

const AVATARS = [['🎄', 'warm'], ['❄️', 'ice'], ['🎁', 'classic'], ['🦌', 'warm'], ['⭐', 'aurora'], ['🕯️', 'candy'], ['🧣', 'classic'], ['🔔', 'ice']];
const avWrap = $('#avatars');
AVATARS.forEach(([emo, pal], i) => {
  const d = document.createElement('div'); d.className = 'av' + (i === 0 ? ' sel' : ''); d.textContent = emo;
  d.style.background = `radial-gradient(circle at 30% 25%, ${['#3b5b8c', '#5a3f7a', '#2f6b58', '#7a4a3a'][i % 4]}, #101826)`;
  d.title = PALETTES[pal].name;
  d.onclick = () => {
    if (!IS_PAID) { showUpgrade('theme'); return; }
    document.querySelectorAll('#avatars .av').forEach((x) => x.classList.remove('sel')); d.classList.add('sel');
    applyPalette(pal); syncPanel(); toast('Theme · ' + PALETTES[pal].name);
  };
  avWrap.appendChild(d);
});
{ const m = document.createElement('span'); m.className = 'more'; m.textContent = IS_PAID ? '+100' : '+6'; avWrap.appendChild(m); }

/* Settings panel */
const LOCK_SVG = '<svg class="lk" viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0110 0v3M5 11h14v10H5z"/></svg>';
const isLocked = (id) => EDITION.lockedParams.includes(id);
const PANEL = [
  { t: 'title', label: 'Live Camera' },
  { id: 'exposure', label: 'Exposure', min: 40, max: 160, step: 1, fmt: (v) => v + '%' },
  { id: 'camSize', label: 'Camera Size', min: 40, max: 220, step: 1, fmt: (v) => v + '%' },
  { id: 'cursorSpeed', label: 'Cursor Speed', min: 0, max: 100, step: 1, fmt: (v) => v },
  { t: 'title', label: 'Photos & Rotation' },
  { id: 'photoCount', label: 'Photos on Tree', min: 4, max: EDITION.maxPhotos, step: 1, fmt: (v) => v + (v === 1 ? ' photo' : ' photos') },
  { id: 'rotSpeed', label: 'Rotation Speed', min: 0, max: 100, step: 1, fmt: (v) => v },
  { t: 'title', label: 'Decoration Colours' },
  { id: 'palette', type: 'select', label: 'Colour Theme', options: Object.entries(PALETTES).map(([k, v]) => [k, v.name]) },
  { t: 'title', label: 'Tree Appearance' },
  { id: 'bloom', label: 'Overall Glow', min: 0, max: 250, step: 1, fmt: (v) => v + '%' },
  { id: 'ambient', label: 'Christmas Mood', min: 0, max: 220, step: 1, fmt: (v) => v + '%' },
  { id: 'dream', label: 'Dreamy Bloom', min: 0, max: 200, step: 1, fmt: (v) => v + '%' },
  { id: 'twinkle', label: 'Starlight Twinkle', min: 0, max: 200, step: 1, fmt: (v) => v + '%' },
  { id: 'photoSize', label: 'Photo Size', min: 20, max: 120, step: 1, fmt: (v) => v + '%' },
  { t: 'title', label: 'Visible Details' },
  { type: 'checks', items: [['showTree', 'Tree'], ['showDeco', 'Ornaments'], ['showGift', 'Gift Boxes'], ['showPhoto', 'Photo Cards'], ['showStar', 'Top Star'], ['showSnow', 'Snowfall'], ['showWish', 'Wish Ring'], ['showHalo', 'Base Halo']] },
  { t: 'title', label: 'Display & Performance' },
  { id: 'particles', type: 'select', label: 'Particle Count', options: [[20000, '20k · Smooth'], [50000, '50k · Balanced'], [90000, '90k · Detailed'], [140000, '140k · Ultra']] },
  { type: 'checks', items: [['autoQuality', 'Auto-reduce to hold frame rate']] },
  { t: 'title', label: 'Mouse & Touch' },
  { type: 'checks', items: [['mouseCtl', 'Mouse Control'], ['touchCtl', 'Touch Control']] },
  { t: 'title', label: 'Wishes & Export' },
  { type: 'buttons', items: [
    { label: 'Write a Wish', fn: () => { const w = $('#wishbar'); w.classList.toggle('show'); if (w.classList.contains('show')) $('#wish-input').focus(); } },
    { label: 'Upload Photos', fn: () => $('#file').click() },
    { label: 'Upload Music', fn: () => $('#audio-file').click(), locked: !EDITION.customAudio, why: 'music' },
    { label: 'Next Song', fn: () => nextSong(), locked: !EDITION.allSongs, why: 'music' },
  ] },
  { type: 'buttons', items: [
    { label: 'Record Gift Video', fn: () => toggleRecord() },
    { label: 'Reset Defaults', fn: () => resetParams() },
    { label: 'Random Theme', fn: () => { if (!IS_PAID) { showUpgrade('theme'); return; } const ks = Object.keys(PALETTES); applyPalette(ks[Math.floor(rnd() * ks.length)]); syncPanel(); toast('Theme · ' + PALETTES[S.params.palette].name); }, locked: !IS_PAID, why: 'theme' },
  ] },
];
const panel = $('#panel');
function buildPanel() {
  panel.innerHTML = '';
  PANEL.forEach((it) => {
    if (it.t === 'title') { const h = document.createElement('div'); h.className = 'p-title'; h.textContent = it.label; panel.appendChild(h); return; }
    if (it.type === 'checks') {
      const g = document.createElement('div'); g.className = 'p-checks';
      it.items.forEach(([k, label]) => { const l = document.createElement('div'); l.className = 'p-check'; l.dataset.k = k; l.innerHTML = `<i></i><span>${label}</span>`; l.onclick = () => { S.params[k] = !S.params[k]; syncPanel(); applyParams(); }; g.appendChild(l); });
      panel.appendChild(g); return;
    }
    if (it.type === 'buttons') {
      const g = document.createElement('div'); g.className = 'p-btns';
      it.items.forEach((b0) => {
        const b = document.createElement('button'); b.className = 'p-btn';
        if (b0.locked) { b.classList.add('locked'); b.innerHTML = LOCK_SVG + '<span>' + b0.label + '</span>'; b.onclick = () => showUpgrade(b0.why || 'default'); }
        else { b.textContent = b0.label; b.onclick = b0.fn; }
        g.appendChild(b);
      });
      panel.appendChild(g); return;
    }
    const row = document.createElement('div'); row.className = 'p-row';
    const locked = isLocked(it.id);
    const labelHtml = locked ? `<span>${it.label}${LOCK_SVG}</span>` : `<span>${it.label}</span>`;
    if (it.type === 'select') {
      row.innerHTML = `<div class="lab">${labelHtml}</div><select class="p-sel" data-k="${it.id}">${it.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
      row.querySelector('select').onchange = (e) => { S.params[it.id] = isNaN(+e.target.value) ? e.target.value : +e.target.value; if (it.id === 'palette') applyPalette(S.params.palette); applyParams(); syncPanel(); };
    } else {
      row.innerHTML = `<div class="lab">${labelHtml}<span class="v" data-v="${it.id}"></span></div><input type="range" data-k="${it.id}" min="${it.min}" max="${it.max}" step="${it.step}">`;
      row.querySelector('input').oninput = (e) => { S.params[it.id] = +e.target.value; applyParams(); syncPanel(); };
    }
    if (locked) { row.classList.add('locked'); row.querySelector('select,input').style.pointerEvents = 'none'; row.onclick = () => showUpgrade('param'); }
    panel.appendChild(row);
  });
  const note = document.createElement('div'); note.className = 'p-note';
  note.innerHTML = 'Shortcuts: 1–7 shapes · Space scatter/gather · M music · N next song · H hide UI · G gestures · ←/→ rotate';
  panel.appendChild(note);
}
function syncPanel() {
  PANEL.forEach((it) => {
    if (it.t) return;
    if (it.type === 'checks') { it.items.forEach(([k]) => { const el = panel.querySelector(`.p-check[data-k="${k}"]`); if (el) { el.classList.toggle('on', !!S.params[k]); el.firstChild.textContent = S.params[k] ? '✓' : ''; } }); return; }
    if (it.type === 'buttons') return;
    const el = panel.querySelector(`[data-k="${it.id}"]`); if (!el) return;
    if (it.type === 'select') el.value = String(S.params[it.id]);
    else { el.value = S.params[it.id]; const v = panel.querySelector(`[data-v="${it.id}"]`); if (v) v.textContent = it.fmt(S.params[it.id]); }
  });
}
const DEFAULTS = { ...S.params };
function resetParams() { Object.assign(S.params, DEFAULTS); applyPalette(S.params.palette); applyParams(); syncPanel(); toast('Defaults restored'); }
buildPanel();

/* ---------------------------------------------------------------- Applying parameters */
function applyParams() {
  const p = S.params;
  bloom.strength = (p.bloom / 100) * 0.34;
  bloom.radius = clamp((p.dream / 100) * 0.55, 0, 1);
  P_UNIFORMS.uTwinkle.value = p.twinkle / 100;
  P_UNIFORMS.uAmb.value = 0.34 + (p.ambient / 100) * 0.24;
  for (const k of ['bauble', 'gift', 'ribbon', 'bow', 'bell']) mats[k].envMapIntensity = 0.18 + (p.ambient / 100) * 0.32;
  renderer.toneMappingExposure = (p.exposure / 100) * 0.8;
  camera.zoom = p.camSize / 100; camera.updateProjectionMatrix();
  controls.rotateSpeed = 0.4 + (p.cursorSpeed / 100) * 1.2;
  controls.enableRotate = p.mouseCtl || p.touchCtl;
  points.visible = p.showTree;
  meshes.bauble.visible = meshes.bow.visible = meshes.bell.visible = p.showDeco;
  meshes.gift.visible = meshes.ribbon.visible = p.showGift;
  starGroup.visible = p.showStar;
  snow.visible = p.showSnow;
  wishMesh.visible = p.showWish;
  halo.visible = p.showHalo;
  updateMeta();
  if (p.particles < pGeo.drawRange.count) pGeo.setDrawRange(0, p.particles);
}

/* ---------------------------------------------------------------- Edition UI (watermark + upgrade) */
const UPGRADE_WHY = {
  photos: 'You have reached the ' + EDITION.maxPhotos + '-photo limit of the Free Edition.',
  param: 'This control is part of the Full Edition.',
  music: 'Custom music is part of the Full Edition.',
  theme: 'All colour themes are part of the Full Edition.',
  default: 'Get everything LumiTree 3D can do — and make it truly yours.',
};
function showUpgrade(why) {
  const m = $('#modal'); if (!m) return;
  const w = $('#modal-why'); if (w) w.textContent = UPGRADE_WHY[why] || UPGRADE_WHY.default;
  m.classList.add('show');
}
function hideUpgrade() { const m = $('#modal'); if (m) m.classList.remove('show'); }
function injectEditionUI() {
  if (EDITION.watermark) {
    const w = document.createElement('div'); w.id = 'wm';
    w.textContent = EDITION.brand + '  ·  Free Edition';
    document.body.appendChild(w);
  }
  const up = $('#b-upgrade');
  if (up) up.onclick = () => showUpgrade('default');
  const m = $('#modal');
  if (m) {
    m.addEventListener('click', (e) => { if (e.target === m) hideUpgrade(); });
    const go = m.querySelector('.go'), later = m.querySelector('.later');
    if (go) go.onclick = () => { if (typeof window.openPaddleCheckout === 'function') window.openPaddleCheckout(); else toast('Checkout is not configured yet'); };
    if (later) later.onclick = hideUpgrade;
  }
  const badge = $('#edition-badge');
  if (badge) badge.textContent = IS_PAID ? 'Full Edition Unlocked' : 'Free Edition';
}

/* ---------------------------------------------------------------- Events */
const mMenu = $('#b-mobile-menu');
if (mMenu) {
  const setMenu = (open) => {
    $('#topbtns').classList.toggle('open', open);
    mMenu.setAttribute('aria-expanded', open ? 'true' : 'false');
    mMenu.textContent = open ? '✕' : '☰';
  };
  mMenu.addEventListener('click', (e) => { e.stopPropagation(); setMenu(!$('#topbtns').classList.contains('open')); });
  $('#topbtns').addEventListener('click', (e) => { if (e.target.closest('button')) setMenu(false); });
  document.addEventListener('click', (e) => { if (!$('#topbtns').contains(e.target) && e.target !== mMenu) setMenu(false); });
}
$('#b-panel').onclick = () => { const c = panel.classList.toggle('closed'); $('#b-panel').classList.toggle('on', !c); };
$('#b-gesture').onclick = () => (camOn ? stopGesture() : startGesture());
$('#cam-off').onclick = () => startGesture();
$('#b-music').onclick = () => toggleMusic();
$('#b-hide').onclick = () => toggleUI();
$('#b-record').onclick = () => toggleRecord();
$('#b-upload').onclick = () => $('#file').click();
$('#file').onchange = (e) => { loadPhotos(e.target.files); e.target.value = ''; };
$('#wish-input').addEventListener('input', (e) => setWish(e.target.value || 'Merry Christmas'));
$('#wish-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('#wishbar').classList.remove('show'); toast('Your wish is on the tree'); } e.stopPropagation(); });
$('#audio-file').onchange = (e) => { const f = e.target.files && e.target.files[0]; if (f) loadCustomAudio(f); e.target.value = ''; };
$('#b-memory').onclick = () => toggleMemory();
function toggleMemory(on) {
  S.memory = on === undefined ? !S.memory : on;
  $('#b-memory').textContent = S.memory ? '✦ Leave My Memories' : '✦ Step Into My Memories';
  if (S.memory) { S.params.camSize = 135; applyParams(); syncPanel(); if (!musicOn) toggleMusic(true); S.memoryTimer = 0.6; toast('Memory mode · autoplay'); $('#hero').classList.add('fade'); }
  else { closeCard(); S.params.camSize = 110; applyParams(); syncPanel(); if (S.shape === 0) $('#hero').classList.remove('fade'); }
}
function toggleUI() { S.uiHidden = !S.uiHidden; $('#ui').classList.toggle('hidden', S.uiHidden); }

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k >= '1' && k <= '7') setShape(+k - 1);
  else if (k === ' ') { e.preventDefault(); scatter(S.spreadTarget < 0.5); }
  else if (k === 'm') toggleMusic();
  else if (k === 'n') nextSong();
  else if (k === 'h') toggleUI();
  else if (k === 'g') camOn ? stopGesture() : startGesture();
  else if (k === 'escape') { if (FS.card) closeCard(); else if (S.memory) toggleMemory(false); }
  else if (k === 'arrowleft') S.rotVel -= 1.4;
  else if (k === 'arrowright') S.rotVel += 1.4;
});
function onViewportResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  bloom.setSize(w, h); fitCamera();
}
window.addEventListener('resize', onViewportResize);
window.addEventListener('orientationchange', () => setTimeout(onViewportResize, 250));
if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportResize);
// drag & drop upload
window.addEventListener('dragover', (e) => { e.preventDefault(); $('#drop').classList.add('on'); });
window.addEventListener('dragleave', (e) => { if (e.target === document.documentElement || e.target === document.body) $('#drop').classList.remove('on'); });
window.addEventListener('drop', (e) => { e.preventDefault(); $('#drop').classList.remove('on'); if (e.dataTransfer.files.length) loadPhotos(e.dataTransfer.files); });

// click a photo card
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let downPos = null;
canvas.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!downPos || Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
  if (FS.card) { closeCard(); return; }
  ptr.x = (e.clientX / window.innerWidth) * 2 - 1; ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
  ray.setFromCamera(ptr, camera);
  const vis = cards.filter((c, i) => i < S.params.photoCount && c.visible);
  const hit = ray.intersectObjects(vis, false)[0];
  if (hit) openCard(hit.object);
});
canvas.addEventListener('dblclick', () => { S.params.camSize = 110; applyParams(); syncPanel(); fitCamera(); });

/* ---------------------------------------------------------------- Main loop */
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpE = new THREE.Euler();
const vTmp = new THREE.Vector3();
let last = performance.now(), fpsAcc = 0, fpsN = 0, cpuAcc = 0, frameAcc = 0, lowFpsTime = 0;
const hud = { fps: $('#h-fps'), gpu: $('#h-gpu'), cpu: $('#h-cpu'), lat: $('#h-lat') };

function updateDecos(dt) {
  const w = S.weights, showPhoto = S.params.showPhoto, psize = (S.params.photoSize / 100) * 1.2;
  const trans = clamp(1 - w.reduce((a, b) => a + b * b, 0), 0, 1);
  let iB = 0, iG = 0, iW = 0, iL = 0;
  for (const d of decos) {
    tmpP.set(0, 0, 0); let ry = 0, sc = 0;
    for (let s = 0; s < NS; s++) { const ws = w[s]; if (ws < 0.0005) continue; const t = d.targets[s]; tmpP.addScaledVector(t.p, ws); ry += t.ry * ws; sc += t.s * ws; }
    const ang = trans * (1.6 + d.seed * 3.4), cs = Math.cos(ang), sn = Math.sin(ang);
    const x = tmpP.x * cs - tmpP.z * sn, z = tmpP.x * sn + tmpP.z * cs; tmpP.x = x; tmpP.z = z;
    vTmp.copy(tmpP).normalize();
    tmpP.addScaledVector(vTmp, S.spread * (4.5 + 10 * ((d.seed * 5.3) % 1)) + S.burst * (3 + 9 * ((d.seed * 2.7) % 1)));
    tmpP.y += Math.sin(S.time * 1.3 + d.seed * 30) * 0.05 * (1 + S.spread * 2);
    tmpE.set(0, ry + S.time * 0.25 * (d.kind === 'card' ? 0 : 1), 0);
    tmpQ.setFromEuler(tmpE);
    if (d.kind === 'card') {
      const card = cards[d.index];
      const vis = showPhoto && d.index < S.params.photoCount;
      card.visible = vis || card === FS.card;
      if (card === FS.card) continue;
      if (!vis) continue;
      tmpS.setScalar(sc * psize * 0.8);
      tmpM.compose(tmpP, tmpQ, tmpS); card.matrixAutoUpdate = false; card.matrix.copy(tmpM); card.matrixWorldNeedsUpdate = true;
      continue;
    }
    const k = d.kind === 'bauble' ? iB++ : d.kind === 'gift' ? iG++ : d.kind === 'bow' ? iW++ : iL++;
    tmpS.setScalar(sc);
    tmpM.compose(tmpP, tmpQ, tmpS);
    if (d.kind === 'bauble') meshes.bauble.setMatrixAt(k, tmpM);
    else if (d.kind === 'gift') { meshes.gift.setMatrixAt(k, tmpM); meshes.ribbon.setMatrixAt(k, tmpM); }
    else if (d.kind === 'bow') meshes.bow.setMatrixAt(k, tmpM);
    else meshes.bell.setMatrixAt(k, tmpM);
  }
  meshes.bauble.instanceMatrix.needsUpdate = meshes.gift.instanceMatrix.needsUpdate = meshes.ribbon.instanceMatrix.needsUpdate = meshes.bow.instanceMatrix.needsUpdate = meshes.bell.instanceMatrix.needsUpdate = true;
}

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t0 = performance.now();
  S.time += dt;

  // shape weight transition
  let sum = 0;
  for (let k = 0; k < NS; k++) { S.weights[k] = smooth(S.weights[k], S.wTarget[k], 3.4, dt); sum += S.weights[k]; }
  for (let k = 0; k < NS; k++) { S.weights[k] /= sum; P_UNIFORMS.uW.value[k] = S.weights[k]; }
  S.spread = smooth(S.spread, S.spreadTarget, 2.6, dt);
  S.burst = S.burst > 0.001 ? S.burst * Math.exp(-dt * 2.2) : 0;

  // rotation
  const auto = (S.params.rotSpeed / 100) * 0.55;
  S.rotVel = smooth(S.rotVel, 0, 1.6, dt);
  world.rotation.y += (auto + S.rotVel + (camOn ? G.handX * 2.2 * (S.params.cursorSpeed / 35) : 0)) * dt;

  // uniforms
  P_UNIFORMS.uTime.value = S.time; P_UNIFORMS.uSpread.value = S.spread; P_UNIFORMS.uBurst.value = S.burst;
  P_UNIFORMS.uProj.value = (renderer.domElement.height * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  P_UNIFORMS.uDim.value = smooth(P_UNIFORMS.uDim.value, FS.card ? 0.55 : 1, 5, dt);
  S.starMat.uniforms.uTime.value = S.time; S.snowMat.uniforms.uTime.value = S.time;
  S.snowMat.uniforms.uDim.value = P_UNIFORMS.uDim.value;

  updateDecos(dt);

  // top star
  tmpP.set(0, 0, 0); let ss = 0;
  for (let s = 0; s < NS; s++) { const ws = S.weights[s]; if (ws < 0.0005) continue; const sp = STAR_POS[SHAPES[s].id]; tmpP.x += sp[0] * ws; tmpP.y += sp[1] * ws; tmpP.z += sp[2] * ws; ss += STAR_SCALE[SHAPES[s].id] * ws; }
  tmpP.y += S.spread * 2.2;
  starGroup.position.copy(tmpP); starGroup.scale.setScalar(ss * (1 + S.spread * 0.6) * (1 + Math.sin(S.time * 2.2) * 0.05));
  starMesh.rotation.y = S.time * 0.6; starGlow.material.opacity = 0.26 + Math.sin(S.time * 3.1) * 0.08;

  // halo / wish ring
  const treeW = S.weights[0] + S.weights[4] * 0.9;
  const haloK = treeW * (1 - S.spread * 0.85);
  S.haloRings[0].material.opacity = 0.42 * haloK; S.haloRings[1].material.opacity = 0.06 * haloK;
  wishMesh.rotation.y = -S.time * 0.22;
  wishMesh.material.opacity = 0.6 * (1 - S.spread * 0.6) * (0.18 + 0.82 * treeW);

  updateFocus(dt);
  if (S.memory) {
    S.memoryTimer -= dt;
    if (S.memoryTimer <= 0) {
      if (!FS.card) { const vis = cards.filter((c, i) => i < S.params.photoCount); if (vis.length) { S.memIdx = ((S.memIdx ?? -1) + 1) % vis.length; openCard(vis[S.memIdx]); S.memoryTimer = 3.4; } }
      else { closeCard(); S.memoryTimer = 1.3; }
    }
  }
  controls.update();
  composer.render();
  if (recording && EDITION.watermark) {
    const rc = ensureRecCanvas();
    rc.drawImage(canvas, 0, 0);
    drawWatermarkOn(recCtx, rc.width, rc.height);
  }
  detect();

  // HUD
  const cpuMs = performance.now() - t0;
  fpsAcc += dt; fpsN++; cpuAcc += cpuMs; frameAcc += dt * 1000;
  if (fpsAcc >= 0.5) {
    const fps = fpsN / fpsAcc, avgCpu = cpuAcc / fpsN, avgFrame = frameAcc / fpsN;
    hud.fps.textContent = fps.toFixed(0);
    hud.cpu.textContent = clamp((avgCpu / 16.7) * 100, 0, 100).toFixed(0) + '%';
    hud.gpu.textContent = clamp(((avgFrame - avgCpu) / 16.7) * 100, 1, 99).toFixed(0) + '%';
    hud.lat.textContent = camOn ? latMs.toFixed(0) + 'ms' : 'N/A';
    if (S.params.autoQuality && fps < 30) { lowFpsTime += fpsAcc; if (lowFpsTime > 4) { const opts = [20000, 50000, 90000, 140000]; const i = opts.indexOf(S.params.particles); if (i > 0) { S.params.particles = opts[i - 1]; pGeo.setDrawRange(0, S.params.particles); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, i > 1 ? MAX_DPR : 1)); composer.setPixelRatio(renderer.getPixelRatio()); syncPanel(); toast('Particles reduced automatically to stay smooth'); } lowFpsTime = 0; } }
    else lowFpsTime = 0;
    fpsAcc = 0; fpsN = 0; cpuAcc = 0; frameAcc = 0;
  }
}

/* ---------------------------------------------------------------- Boot */
function boot() {
  const bar = $('#loader-bar'); bar.style.width = '35%';
  const hp = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (hp.has('shape')) setShape(+hp.get('shape'), true);
  if (hp.has('spread')) S.spread = S.spreadTarget = +hp.get('spread');
  if (hp.has('snap')) { for (let k = 0; k < NS; k++) S.weights[k] = S.wTarget[k]; }
  if (hp.has('palette')) applyPalette(hp.get('palette'));
  if (hp.has('cam')) S.params.camSize = +hp.get('cam');
  if (hp.has('ui') && hp.get('ui') === '0') toggleUI();
  if (hp.has('gesture')) setTimeout(() => startGesture(), 300);
  setShape(S.shape, true);
  if (window.innerWidth < 900) { panel.classList.add('closed'); $('#b-panel').classList.remove('on'); } applyParams(); syncPanel(); pGeo.setDrawRange(0, S.params.particles);
  bar.style.width = '80%';
  requestAnimationFrame((t) => {
    last = t; tick(t); bar.style.width = '100%';
    if (hp.has('card')) { openCard(cards[+hp.get('card')]); FS.t = 1; }
    setTimeout(() => { $('#loader').classList.add('done'); scheduleGesturePreload(); }, 350);
  });
}
injectEditionUI();
window.__app = { S, setShape, scatter, openCard, closeCard, toggleMusic, applyPalette, camera, controls, world, cards, EDITION, showUpgrade };
boot();
