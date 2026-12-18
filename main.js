// Dendrite landing page v2. One pinned WebGL stage scrubbed by scroll: Mote flies between slides, the props around it
// (orbiting tabs, notebooks, the concept map) live in the same scene, and the HTML of each slide fades through with blur.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const lerp = (a, b, k) => a + (b - a) * k;

/* ====================================================================== deck */
const layers = $$('.layer');
const N = layers.length;
const track = $('#track');
for (let i = 0; i < N; i++) track.appendChild(document.createElement('div'));
const segs = $('#segs');
layers.forEach((l, i) => { const s = document.createElement('i'); s.title = l.dataset.label; s.appendChild(document.createElement('b')); s.onclick = () => go(i); segs.appendChild(s); });
$('#ptotal').textContent = String(N).padStart(2, '0');
const reveal = layers.map((l) => $$('.r', l));

const slideH = () => track.firstElementChild.getBoundingClientRect().height || innerHeight;
let pS = scrollY / slideH();                  // smoothed scroll position, in slides
const playAt = new Array(N).fill(-1);
let current = -1;
const typers = new Map();
const now = () => performance.now() / 1000;

function go(i) { scrollTo({ top: clamp(i, 0, N - 1) * slideH(), behavior: REDUCED ? 'auto' : 'smooth' }); }
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(Number(a.dataset.go)); }));
$('#prev').onclick = () => go(Math.round(pS) - 1);
$('#next').onclick = () => go(Math.round(pS) + 1);
addEventListener('keydown', (e) => {
  if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(Math.round(pS) + 1); }
  if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(Math.round(pS) - 1); }
  if (e.key === 'Home') { e.preventDefault(); go(0); }
  if (e.key === 'End') { e.preventDefault(); go(N - 1); }
});

// Typing effect for .type elements, started when their slide plays.
function startTyping(i) {
  const layer = layers[i];
  const list = $$('.type', layer);
  const token = {}; typers.set(i, token);
  list.forEach((el) => {
    const text = el.dataset.text; const delay = Number(el.dataset.delay || 0) * 1000;
    el.textContent = '';
    setTimeout(() => {
      if (typers.get(i) !== token) return;
      el.classList.add('typing');
      let n = 0;
      const step = () => {
        if (typers.get(i) !== token) return;
        n += 1 + (Math.random() < 0.3 ? 1 : 0);
        el.textContent = text.slice(0, n);
        if (n < text.length) setTimeout(step, 22 + Math.random() * 26);
        else { el.classList.remove('typing'); el.dispatchEvent(new Event('typed')); }
      };
      step();
    }, delay);
  });
}
function stopTyping(i) { typers.delete(i); $$('.type', layers[i]).forEach((el) => { el.textContent = ''; el.classList.remove('typing'); }); }
$('.ask .a').addEventListener('typed', () => layers[10].classList.add('answered'));

function play(i) {
  playAt[i] = now();
  const l = layers[i];
  l.classList.add('play');
  startTyping(i);
  if (l.classList.contains('start-slide')) {
    l._t1 = setTimeout(() => l.classList.add('pressing'), 1650);
    l._t2 = setTimeout(() => { l.classList.remove('pressing'); l.classList.add('started'); }, 1800);
  }
}
function unplay(i) {
  playAt[i] = -1;
  const l = layers[i];
  l.classList.remove('play', 'started', 'pressing', 'answered');
  clearTimeout(l._t1); clearTimeout(l._t2);
  stopTyping(i);
}

function updateDeck(dt) {
  const target = clamp(scrollY / slideH(), 0, N - 1);
  pS = REDUCED ? target : lerp(pS, target, 1 - Math.pow(0.0008, dt));   // frame-rate independent smoothing
  if (Math.abs(pS - target) < 0.0005) pS = target;
  for (let i = 0; i < N; i++) {
    const t = pS - i, a = Math.abs(t), l = layers[i];
    const live = a < 1.02;
    l.classList.toggle('live', live);
    l.classList.toggle('active', a < 0.5);
    if (live) {
      reveal[i].forEach((el, k) => {
        const tk = clamp(t * (1 + k * 0.16), -1.2, 1.2), ak = Math.abs(tk);
        const o = 1 - smooth(0.06, 0.6, ak);
        el.style.opacity = o.toFixed(3);
        el.style.transform = `translate3d(0, ${(-tk * 110).toFixed(1)}px, 0) scale(${(1 - Math.min(ak, 1) * 0.05).toFixed(4)})`;
        el.style.filter = ak > 0.01 ? `blur(${(smooth(0.04, 0.7, ak) * 14).toFixed(1)}px)` : 'none';
      });
    }
    if (a < 0.3 && playAt[i] < 0) play(i);
    if (a > 0.95 && playAt[i] >= 0) unplay(i);
  }
  // sessions slide: the three cards drift apart once it plays
  const sAge = playAt[2] < 0 ? 0 : now() - playAt[2];
  $('.sessions .week').style.setProperty('--spread', ease((sAge - 0.7) / 1.8).toFixed(3));

  const c = clamp(Math.round(pS), 0, N - 1);
  if (c !== current) {
    current = c;
    $('#pnum').textContent = String(c + 1).padStart(2, '0');
    $('#chapter').textContent = layers[c].dataset.label;
    $('#prev').disabled = c === 0; $('#next').disabled = c === N - 1;
    $$('.top-nav a').forEach((a) => { const [lo, hi] = a.dataset.range.split('-').map(Number); a.classList.toggle('on', c >= lo && c <= hi); });
  }
  $$('i', segs).forEach((s, i) => s.style.setProperty('--f', clamp(pS - i + 1).toFixed(3)));
}

/* ====================================================================== scene */
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
scene.add(camera);
const stage = new THREE.Group(); camera.add(stage);      // everything on the slides lives in camera space
const HALF_H = Math.tan(THREE.MathUtils.degToRad(17.5)) * 10;   // visible half-height at z = -10
let halfW = HALF_H * 16 / 9, sx = 1;                    // slide x positions are authored for 16:9 and scaled to the screen

const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-3, 4, 3); camera.add(key);
const rim = new THREE.DirectionalLight(0xd8ff9a, 2.4); rim.position.set(4, 2, -6); camera.add(rim);
camera.add(new THREE.HemisphereLight(0xf3ffe0, 0x1a2010, 0.6));

const pointer = new THREE.Vector2(), pointerS = new THREE.Vector2();
addEventListener('pointermove', (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));

function glowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const GLOW = glowTexture();
const sprite = (color, opacity, size) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); return s;
};

/* ---- background: drifting motes of light and faint dendrite branches, in world space for parallax ---- */
(function background() {
  const n = 1600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const c1 = new THREE.Color('#e9ecdf'), c2 = new THREE.Color('#b5e266'), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 90;
    pos[i * 3 + 1] = 20 - Math.random() * (N * 0.8 + 40);
    pos[i * 3 + 2] = -16 - Math.random() * 60;
    c.copy(c1).lerp(c2, Math.random() < 0.25 ? 0.9 : 0.1).toArray(col, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, map: GLOW, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));

  // a few branching "dendrites" far behind the slides
  const seg = [], tips = [];
  const grow = (p, dir, len, depth) => {
    const q = p.clone().addScaledVector(dir, len);
    seg.push(p.x, p.y, p.z, q.x, q.y, q.z);
    if (depth === 0) { tips.push(q.x, q.y, q.z); return; }
    const k = depth > 2 ? 2 : 1 + (Math.random() < 0.6 ? 1 : 0);
    for (let j = 0; j < k; j++) {
      const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), (Math.random() - 0.5) * 1.3).applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.8).normalize();
      grow(q, d, len * (0.62 + Math.random() * 0.2), depth - 1);
    }
  };
  for (let k = 0; k < 7; k++) {
    const root = new THREE.Vector3((k % 2 ? 1 : -1) * (14 + Math.random() * 12), 4 - k * 2.2 - Math.random() * 3, -40 - Math.random() * 15);
    for (let a = 0; a < 4; a++) grow(root, new THREE.Vector3(Math.cos(a * 1.6 + k), Math.sin(a * 1.6 + k), 0).normalize(), 4 + Math.random() * 2, 4);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xb5e266, transparent: true, opacity: 0.09, toneMapped: false })));
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tips, 3));
  scene.add(new THREE.Points(tg, new THREE.PointsMaterial({ size: 0.9, map: GLOW, color: 0xb5e266, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
})();

/* ---- Mote ---- */
const SURFACE = (x, y, z, t, out) => {
  const d = 1 + 0.042 * Math.sin(2.2 * x + t * 1.25) + 0.036 * Math.sin(2.6 * y + t * 1.05 + 1.3) + 0.03 * Math.sin(3.1 * z + t * 0.85 + 2.1);
  const widen = 1 + 0.08 * Math.max(0, -y);       // a soft pear: wider at the bottom
  return out.set(x * d * widen, y * d * 0.92, z * d * widen);
};
const moteRoot = new THREE.Group(); stage.add(moteRoot);
const moteGlow = sprite(0xb5e266, 0.3, 4.2); moteGlow.position.z = -1.2; moteRoot.add(moteGlow);
const moteBody = new THREE.Group(); moteRoot.add(moteBody);
const mgeo = new THREE.SphereGeometry(1, 144, 108);
const mpos = mgeo.attributes.position; const mbase = Float32Array.from(mpos.array);
{
  const colors = new Float32Array(mpos.count * 3);
  const top = new THREE.Color('#ecfda8'), mid = new THREE.Color('#b8e468'), low = new THREE.Color('#7ea824'), c = new THREE.Color();
  for (let i = 0; i < mpos.count; i++) {
    const y = mbase[i * 3 + 1];
    (y > 0 ? c.copy(mid).lerp(top, Math.pow(y, 1.5)) : c.copy(mid).lerp(low, Math.pow(-y, 1.15))).toArray(colors, i * 3);
  }
  mgeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
const moteMesh = new THREE.Mesh(mgeo, new THREE.MeshPhysicalMaterial({
  vertexColors: true, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.22, sheen: 1, sheenRoughness: 0.4,
  sheenColor: new THREE.Color('#f6ffd6'), emissive: new THREE.Color('#4d7012'), emissiveIntensity: 0.22,
}));
moteBody.add(moteMesh);

// Eyes: glossy dark ovals sitting ON the surface (they follow the morphing skin), each with a glint. They glide across the
// face toward what Mote is looking at, blink, and close.
const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x111814, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
const eyes = [-1, 1].map((side) => {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), eyeMat);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glintMat);
  const glint2 = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), glintMat);
  g.add(ball, glint, glint2); moteBody.add(g);
  return { side, g, ball, glint, glint2 };
});
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
function placeEyes(t, gx, gy, open) {
  eyes.forEach((e) => {
    _n.set(e.side * 0.29 + gx * 0.2, 0.17 + gy * 0.13, 0.94).normalize();
    SURFACE(_n.x, _n.y, _n.z, t, _v);
    e.g.position.copy(_v).multiplyScalar(0.985);
    _q.setFromUnitVectors(Z, _n); e.g.quaternion.copy(_q);
    const h = Math.max(0.012, 0.16 * open);
    e.ball.scale.set(0.088, h, 0.05);
    e.glint.visible = e.glint2.visible = open > 0.35;
    e.glint.scale.setScalar(0.03); e.glint.position.set(-0.028, h * 0.42, 0.04);
    e.glint2.scale.setScalar(0.013); e.glint2.position.set(0.03, -h * 0.35, 0.042);
  });
}
function morphMote(t) {
  for (let i = 0; i < mpos.count; i++) {
    SURFACE(mbase[i * 3], mbase[i * 3 + 1], mbase[i * 3 + 2], REDUCED ? 0 : t, _v);
    mpos.array[i * 3] = _v.x; mpos.array[i * 3 + 1] = _v.y; mpos.array[i * 3 + 2] = _v.z;
  }
  mpos.needsUpdate = true; mgeo.computeVertexNormals();
}

// Where Mote is on each slide: [x, y, scale, look ([-1..1] or null = follow the pointer), mood]
const K = [
  [2.75, -0.15, 1.35, null], [0, -0.3, 0.82, null, 'dizzy'], [-4.6, -1.95, 0.4, [0.9, 0.35]],
  [2.9, -0.25, 1.2, null, 'sleep'], [0.15, -2.3, 0.42, [0.9, 0.55]], [-0.1, -2.35, 0.42, [-0.9, 0.45]],
  [4.95, 2.05, 0.36, [-0.8, -0.45]], [-4.75, -1.9, 0.38, [0.9, 0.3]], [-3.7, -0.4, 0.62, [0.9, -0.15]],
  [4.95, 2.1, 0.3, [-0.9, -0.55]], [0.1, -2.25, 0.42, [0.9, 0.55]], [3.05, -1.75, 0.82, null, 'shut'],
  [-4.75, -1.9, 0.38, [0.9, 0.25]], [0, 1.6, 0.74, null],
];
// Portrait screens: [x as a fraction of the half-width, y as a fraction of the half-height, scale, look, mood]
const KP = [
  [0, 0.5, 0.78, null], [0, -0.06, 0.44, null, 'dizzy'], [0.8, 0.47, 0.17, [-0.8, -0.3]],
  [0, -0.6, 0.46, null, 'sleep'], [0.8, -0.74, 0.22, [-0.6, 0.6]], [0.8, -0.74, 0.22, [-0.6, 0.6]],
  [0.82, -0.5, 0.2, [-0.6, 0.6]], [0.82, -0.56, 0.2, [-0.6, 0.6]], [0, 0.2, 0.36, [0.3, -0.6]],
  [0.8, -0.76, 0.2, [-0.6, 0.6]], [-0.8, -0.76, 0.22, [0.6, 0.6]], [0.62, -0.64, 0.34, null, 'shut'],
  [0.84, -0.6, 0.2, [-0.6, 0.6]], [0, 0.6, 0.46, null],
];
let portrait = false;
const keyAt = (i) => portrait ? [KP[i][0] * halfW, KP[i][1] * HALF_H, KP[i][2], KP[i][3], KP[i][4]] : [K[i][0] * sx, K[i][1], K[i][2], K[i][3], K[i][4]];
const gaze = new THREE.Vector2();
let open = 1, nextBlink = 2, blinkAt = -1, wakeBounce = 0;
function updateMote(t, dt) {
  const i0 = clamp(Math.floor(pS), 0, N - 1), i1 = clamp(i0 + 1, 0, N - 1), f = clamp(pS - i0), e = smooth(0, 1, f);
  const a = keyAt(i0), b = keyAt(i1), arc = Math.sin(f * Math.PI) * (portrait ? 0.6 : 1);
  const x = lerp(a[0], b[0], e), y = lerp(a[1], b[1], e), s = lerp(a[2], b[2], e);
  const bob = REDUCED ? 0 : Math.sin(t * 1.6) * 0.06 * s;
  moteRoot.position.set(x, y + bob + arc * 0.5, -10 + arc * 2.2);
  const breathe = 1 + (REDUCED ? 0 : Math.sin(t * 2.1) * 0.012);
  wakeBounce = Math.max(0, wakeBounce - dt * 2.2);
  const pop = 1 + Math.sin(wakeBounce * Math.PI) * 0.08 * (wakeBounce > 0 ? 1 : 0);
  moteRoot.scale.set(s * breathe * pop, s * (2 - breathe) * pop, s * breathe * pop);
  const dir = Math.sign(b[0] - a[0]) || 1;
  moteBody.rotation.set(0, 0, 0);

  // where to look
  const c = clamp(Math.round(pS), 0, N - 1), kc = keyAt(c), mood = kc[4], age = playAt[c] < 0 ? 0 : now() - playAt[c];
  let lx, ly;
  if (mood === 'dizzy') { lx = Math.cos(t * 2.3) * 0.9; ly = Math.sin(t * 2.3) * 0.55; }
  else if (Array.isArray(kc[3])) { [lx, ly] = kc[3]; }
  else { lx = pointerS.x; ly = pointerS.y; }
  gaze.x = lerp(gaze.x, lx, 1 - Math.pow(0.02, dt)); gaze.y = lerp(gaze.y, ly, 1 - Math.pow(0.02, dt));
  moteBody.rotation.y = gaze.x * 0.32 + arc * 1.3 * dir;
  moteBody.rotation.x = -gaze.y * 0.2 + arc * 0.2;
  moteBody.rotation.z = (REDUCED ? 0 : Math.sin(t * 0.9) * 0.04) - arc * 0.25 * dir;

  // eyes: blink, sleep, close
  let target = 1;
  if (mood === 'sleep') target = layers[3].classList.contains('started') ? 1 : 0.06;
  if (mood === 'shut') target = age > 0.9 ? 0.06 : 1;
  if (target === 1 && open < 0.5 && mood === 'sleep') wakeBounce = 1;
  if (t > nextBlink && blinkAt < 0 && target === 1) blinkAt = t;
  let blink = 1;
  if (blinkAt >= 0) {
    const k = (t - blinkAt) / 0.09;
    blink = k < 1 ? 1 - k : k < 2 ? k - 1 : 1;
    if (k >= 2) { blinkAt = -1; nextBlink = t + 2.4 + Math.random() * 3.5; }
  }
  open = lerp(open, target, 1 - Math.pow(0.001, dt));
  morphMote(t);
  placeEyes(t, gaze.x, gaze.y, Math.min(open, blink) * (mood === 'sleep' && target === 1 && wakeBounce > 0 ? 1.15 : 1));
  moteGlow.material.opacity = 0.22 + 0.1 * Math.sin(t * 1.3) + (mood === 'shut' && target < 1 ? -0.12 : 0);
  return moteRoot.position;
}

/* ---- slide 2: the seven tabs orbiting a dizzy Mote ---- */
function cardTexture(kind, title, light = true) {
  const W = 640, H = 420, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = light ? '#F5F4EE' : '#1E211B'; g.beginPath(); g.roundRect(0, 0, W, H, 34); g.fill();
  g.fillStyle = light ? '#E6E4DA' : '#272B23'; g.beginPath(); g.roundRect(0, 0, W, 64, [34, 34, 0, 0]); g.fill();
  ['#cfccc0', '#cfccc0', '#cfccc0'].forEach((cl, i) => { g.fillStyle = cl; g.beginPath(); g.arc(34 + i * 26, 32, 8, 0, 7); g.fill(); });
  g.fillStyle = light ? '#5d6056' : '#A4A69C'; g.font = '500 24px -apple-system, Segoe UI, sans-serif'; g.fillText(title, 120, 41);
  const line = (x, y, w, c = '#dcdad0') => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, 14, 7); g.fill(); };
  g.fillStyle = '#1d1f1a'; g.font = '700 30px -apple-system, Segoe UI, sans-serif';
  if (kind === 'pdf') { g.fillText('12.4 Aldol condensation', 40, 120); g.fillStyle = '#ebe9df'; g.beginPath(); g.roundRect(40, 150, 560, 64, 12); g.fill(); g.fillStyle = '#1d1f1a'; g.font = '28px Menlo, monospace'; g.fillText('2 CH₃CHO → CH₃CH(OH)CH₂CHO', 62, 192); line(40, 250, 540); line(40, 284, 500); line(40, 318, 380); }
  if (kind === 'video') { const gr = g.createLinearGradient(0, 64, W, H); gr.addColorStop(0, '#1b2433'); gr.addColorStop(1, '#2c4260'); g.fillStyle = gr; g.fillRect(0, 64, W, H - 64); g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.arc(W / 2, 230, 46, 0, 7); g.fill(); g.fillStyle = '#1b2433'; g.beginPath(); g.moveTo(W / 2 - 12, 206); g.lineTo(W / 2 + 22, 230); g.lineTo(W / 2 - 12, 254); g.fill(); g.strokeStyle = 'rgba(124,196,250,.7)'; g.lineWidth = 4; g.beginPath(); for (let x = 30; x < W - 30; x += 4) g.lineTo(x, 345 + Math.sin(x / 18) * 18 * Math.sin(x / 90)); g.stroke(); }
  if (kind === 'slides') { g.fillStyle = '#202a1d'; g.fillRect(0, 64, W, H - 64); g.fillStyle = '#eef5df'; g.fillText('Named reactions', 40, 128); g.font = '600 26px -apple-system, sans-serif'; ['Aldol', 'Cannizzaro', 'Perkin', 'Claisen-Schmidt'].forEach((r, i) => { g.fillStyle = '#B5E266'; g.beginPath(); g.arc(56, 186 + i * 52, 7, 0, 7); g.fill(); g.fillStyle = '#eef5df'; g.fillText(r, 80, 195 + i * 52); }); }
  if (kind === 'book') { g.fillText('Reactions of carbonyl compounds', 40, 120); for (let i = 0; i < 6; i++) line(40, 160 + i * 36, i === 5 ? 300 : 540); }
  if (kind === 'wiki') { g.fillText('Aldol reaction', 40, 120); line(40, 150, 300, '#c9d6e8'); for (let i = 0; i < 5; i++) line(40, 190 + i * 36, i % 2 ? 470 : 540); }
  if (kind === 'pset') { g.fillText('Problem set 4', 40, 120); g.font = '600 26px -apple-system, sans-serif'; g.fillText('Q4.  Which of these gives Cannizzaro?', 40, 180); line(40, 220, 540); line(40, 254, 420); }
  if (kind === 'doc') { g.fillText('my notes (3)', 40, 120); line(40, 160, 300); line(40, 196, 520); line(40, 232, 200); g.fillStyle = '#d9534f'; g.font = 'italic 26px -apple-system, sans-serif'; g.fillText('??? ask in class', 40, 300); }
  if (kind === 'note') { g.fillStyle = 'rgba(181,226,102,.16)'; g.beginPath(); g.roundRect(40, 96, 130, 36, 18); g.fill(); g.fillStyle = '#B5E266'; g.font = '600 20px -apple-system, sans-serif'; g.fillText(title, 58, 121); g.fillStyle = '#F0EEE5'; g.font = '700 32px -apple-system, sans-serif'; g.fillText('New note', 40, 190); for (let i = 0; i < 3; i++) line(40, 228 + i * 40, i === 2 ? 300 : 520, '#3a3f35'); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
}
const TABS = [['pdf', 'Organic Chemistry · Ch. 12.pdf'], ['video', 'Aldol mechanism · lecture'], ['slides', 'Class slides · Named reactions'],
  ['book', 'Reference book · Carbonyls'], ['wiki', 'encyclopedia · Aldol reaction'], ['pset', 'Problem set 4 · Aldehydes.pdf'], ['doc', 'my notes (3).docx']];
const tabGroup = new THREE.Group(); stage.add(tabGroup);
const tabGeo = new THREE.PlaneGeometry(2.3, 1.51);
const tabs = TABS.map(([k, title], i) => {
  const m = new THREE.Mesh(tabGeo, new THREE.MeshBasicMaterial({ map: cardTexture(k, title), transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  m.userData.phase = (i / TABS.length) * Math.PI * 2; m.userData.lift = [0.55, -0.6, 0.15, -0.35, 0.7, -0.15, 0.4][i];
  tabGroup.add(m); return m;
});
function updateTabs(t, mote) {
  const w = ease(clamp(1 - Math.abs(pS - 1) * 1.25));
  tabGroup.visible = w > 0.005;
  if (!tabGroup.visible) return;
  tabs.forEach((m, i) => {
    const a = m.userData.phase + t * (REDUCED ? 0 : 0.32);
    const rx = portrait ? halfW * (0.35 + 0.4 * w) : (2.2 + 1.6 * w) * Math.max(0.75, sx) * 1.35;
    const ry = portrait ? 1.45 : 1.6;
    m.position.set(mote.x + Math.cos(a) * rx, mote.y + 0.25 + m.userData.lift * ry + Math.sin(a * 2 + i) * 0.18, mote.z + Math.sin(a) * rx * 0.55);
    m.rotation.set(Math.sin(a + i) * 0.12, -Math.cos(a) * 0.55, Math.sin(a * 0.7 + i) * 0.1);
    m.scale.setScalar((portrait ? Math.min(0.5, halfW * 0.27) : 0.62) * w + 0.001);
    m.material.opacity = w * (0.55 + 0.45 * (Math.sin(a) * 0.5 + 0.5));
  });
}

/* ---- slide 9: notebooks catching the notes Mote tosses ---- */
const BOOKS = [['Maths', '#B5E266'], ['Physics', '#7CC4FA'], ['Chemistry', '#F2A65A']];
const bookGroup = new THREE.Group(); stage.add(bookGroup);
function coverTexture(name, color) {
  const cv = document.createElement('canvas'); cv.width = 400; cv.height = 540; const g = cv.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 400, 540);
  const gr = g.createLinearGradient(0, 0, 400, 540); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = gr; g.fillRect(0, 0, 400, 540);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, 26, 540);
  g.fillStyle = '#12150f'; g.font = '700 54px -apple-system, Segoe UI, sans-serif'; g.fillText(name, 52, 110);
  g.fillStyle = 'rgba(18,21,15,.35)'; [170, 206, 242].forEach((y, i) => { g.beginPath(); g.roundRect(52, y, i === 2 ? 150 : 250, 14, 7); g.fill(); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
const books = BOOKS.map(([name, color], i) => {
  const g = new THREE.Group();
  const cover = new THREE.Mesh(new RoundedBoxGeometry(1.3, 1.75, 0.34, 4, 0.06), new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, clearcoat: 0.4 }));
  const pages = new THREE.Mesh(new RoundedBoxGeometry(1.2, 1.64, 0.28, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0xefeee4, roughness: 0.9 }));
  pages.position.set(0.07, 0, 0);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.7), new THREE.MeshStandardMaterial({ map: coverTexture(name, color), roughness: 0.6 }));
  front.position.z = 0.172;
  g.add(pages, cover, front); bookGroup.add(g);
  return { g, bump: 0 };
});
const cardTex = BOOKS.map(([name]) => cardTexture('note', name, false));
const flyers = Array.from({ length: 6 }, (_, k) => {
  const target = [2, 0, 1, 2, 1, 0][k];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.59), new THREE.MeshBasicMaterial({ map: cardTex[target], transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  bookGroup.add(m); return { m, target };
});
function updateBooks(t, dt, mote) {
  const w = ease(clamp(1 - Math.abs(pS - 8) * 1.3));
  bookGroup.visible = w > 0.005;
  if (!bookGroup.visible) return;
  const age = playAt[8] < 0 ? -1 : now() - playAt[8];
  books.forEach((b, i) => {
    const wi = ease(clamp(w * 1.6 - i * 0.25));
    b.bump = Math.max(0, b.bump - dt * 3);
    const bx = portrait ? (i - 1) * halfW * 0.6 : (-0.6 + i * 1.95) * sx, by = portrait ? -0.32 * HALF_H : -0.5;
    b.g.position.set(bx, by - (1 - wi) * 4 + Math.sin(t * 1.2 + i) * 0.05, -10);
    b.g.rotation.set(0.08, -0.32 + Math.sin(t * 0.6 + i) * 0.04, 0);
    const s = (portrait ? Math.min(0.6, halfW * 0.4) : 1) * (1 + Math.sin(b.bump * Math.PI) * 0.07);
    b.g.scale.set(s, s, s);
  });
  flyers.forEach((f, k) => {
    const cycle = 5.4, local = age < 0 ? -1 : ((age - 0.6 - k * 0.75) % cycle + cycle) % cycle;
    const started = age >= 0.6 + k * 0.75;
    const u = local / 0.95;
    if (!started || u > 1 || w < 0.5) { f.m.visible = false; return; }
    f.m.visible = true;
    const from = new THREE.Vector3(mote.x + 0.4, mote.y + 0.5, mote.z + 0.3);
    const bk = books[f.target].g.position;
    const to = new THREE.Vector3(bk.x, bk.y + 0.75, bk.z);
    const ctrl = new THREE.Vector3((from.x + to.x) / 2, Math.max(from.y, to.y) + 1.9, -9.6);
    const k1 = ease(u);
    f.m.position.set(
      (1 - k1) * (1 - k1) * from.x + 2 * (1 - k1) * k1 * ctrl.x + k1 * k1 * to.x,
      (1 - k1) * (1 - k1) * from.y + 2 * (1 - k1) * k1 * ctrl.y + k1 * k1 * to.y,
      (1 - k1) * (1 - k1) * from.z + 2 * (1 - k1) * k1 * ctrl.z + k1 * k1 * to.z);
    f.m.rotation.set(-0.3 + k1 * 0.3, (1 - k1) * 1.2, (1 - k1) * 0.6);
    f.m.scale.setScalar(lerp(0.4, 1, Math.sin(k1 * Math.PI)) * (1 - smooth(0.85, 1, u)) + 0.001);
    if (u > 0.93 && !f.landed) { books[f.target].bump = 1; f.landed = true; }
    if (u < 0.5) f.landed = false;
  });
}

/* ---- slide 10: the concept map ---- */
const SUBJ = { calc: '#B5E266', phys: '#7CC4FA', chem: '#F2A65A' };
const NODES = [
  ['calc', 'Derivative', 1, [-2.5, 1.0, 0.3]], ['calc', 'Limit', 0, [-3.7, 2.3, -0.6]], ['calc', 'Chain rule', 0, [-3.9, -0.1, 0.9]],
  ['calc', 'Integral', 1, [-1.9, -0.9, -0.6]], ['calc', 'Rate of change', 0, [-1.6, 2.5, 1.0]],
  ['phys', 'Velocity', 1, [2.3, 1.3, -0.3]], ['phys', 'Acceleration', 0, [3.5, 2.5, 0.5]], ['phys', 'Momentum', 0, [4.0, 0.3, -1.1]],
  ['phys', 'Work', 0, [1.3, -0.4, -1.5]], ['phys', 'Simple harmonic motion', 1, [2.8, -1.4, 0.7]],
  ['chem', 'Aldol condensation', 1, [-0.5, -2.5, 1.0]], ['chem', 'α-Hydrogen', 0, [0.9, -3.4, 0.2]], ['chem', 'Cannizzaro', 0, [2.4, -3.3, 1.0]],
  ['chem', 'Perkin', 0, [-1.9, -3.4, 0.0]], ['chem', 'Rate of reaction', 0, [-3.0, -2.3, -0.8]],
];
const LINKS = [['Limit', 'Derivative'], ['Derivative', 'Chain rule'], ['Derivative', 'Rate of change'], ['Integral', 'Derivative'],
  ['Velocity', 'Acceleration'], ['Momentum', 'Velocity'], ['Simple harmonic motion', 'Acceleration'], ['Work', 'Momentum'],
  ['α-Hydrogen', 'Aldol condensation'], ['Cannizzaro', 'α-Hydrogen'], ['Perkin', 'Aldol condensation']];
const CROSS = [['Derivative', 'Velocity'], ['Rate of change', 'Acceleration'], ['Integral', 'Work'], ['Rate of change', 'Rate of reaction']];
const mapGroup = new THREE.Group(); stage.add(mapGroup);
const mapInner = new THREE.Group(); mapGroup.add(mapInner);
const labelsEl = $('#labels');
const byName = {};
const mapNodes = NODES.map(([sub, name, hub, at], i) => {
  const col = new THREE.Color(SUBJ[sub]);
  const g = new THREE.Group(); g.position.set(...at);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(hub ? 0.2 : 0.12, 28, 20), new THREE.MeshPhysicalMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, roughness: 0.3, clearcoat: 1 }));
  g.add(ball, sprite(col, 0.35, hub ? 1.4 : 0.85)); mapInner.add(g);
  const label = document.createElement('span'); label.className = 'gl-label' + (hub ? ' hub' : ''); label.textContent = name; labelsEl.appendChild(label);
  return (byName[name] = { name, g, label, delay: 0.25 + i * 0.07 });
});
const lineGeo = (pairs) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pairs.flatMap(([a, b]) => [...byName[a].g.position.toArray(), ...byName[b].g.position.toArray()]), 3)); return g; };
const innerLines = new THREE.LineSegments(lineGeo(LINKS), new THREE.LineBasicMaterial({ color: 0x9aa190, transparent: true, opacity: 0, toneMapped: false }));
const crossLines = new THREE.LineSegments(lineGeo(CROSS), new THREE.LineBasicMaterial({ color: 0xc8f07a, transparent: true, opacity: 0, toneMapped: false }));
mapInner.add(innerLines, crossLines);
const pulses = CROSS.map(([a, b], i) => { const s = sprite(0xe6ffa8, 0, 0.6); mapInner.add(s); return { s, a: byName[a], b: byName[b], off: i / CROSS.length }; });
const drag = { on: false, x: 0, y: 0, rx: 0, ry: 0, vx: 0 };
addEventListener('pointerdown', (e) => { if (Math.round(pS) === 9 && !e.target.closest('a,button')) { drag.on = true; drag.x = e.clientX; drag.y = e.clientY; } });
addEventListener('pointerup', () => { drag.on = false; });
addEventListener('pointercancel', () => { drag.on = false; });
addEventListener('pointermove', (e) => {
  if (!drag.on) return;
  drag.vx = (e.clientX - drag.x) * 0.006; drag.ry += drag.vx; drag.rx = clamp(drag.rx + (e.clientY - drag.y) * 0.004, -0.6, 0.6);
  drag.x = e.clientX; drag.y = e.clientY;
});
const _p = new THREE.Vector3();
function updateMap(t, dt) {
  const w = ease(clamp(1 - Math.abs(pS - 9) * 1.3));
  mapGroup.visible = w > 0.005;
  labelsEl.style.display = mapGroup.visible ? '' : 'none';
  if (!mapGroup.visible) return;
  const age = playAt[9] < 0 ? 0 : now() - playAt[9];
  if (portrait) mapGroup.position.set(0, -0.3 * HALF_H - (1 - w) * 1.5, -10.5 - (1 - w) * 6);
  else mapGroup.position.set(2.35 * sx, -0.2 - (1 - w) * 1.5, -10.5 - (1 - w) * 6);
  mapGroup.scale.setScalar(portrait ? Math.min(0.5, halfW * 0.8 / 4.3) : 0.56 * Math.min(1.1, sx));
  if (!drag.on) { drag.ry += (REDUCED ? 0 : 0.12) * dt + drag.vx; drag.vx *= 0.92; }
  mapInner.rotation.set(0.15 + drag.rx, drag.ry, 0);
  mapNodes.forEach((n) => n.g.scale.setScalar(Math.max(0.001, ease((age - n.delay) / 0.7))));
  innerLines.material.opacity = 0.5 * ease((age - 0.9) / 1) * w;
  crossLines.material.opacity = 0.95 * ease((age - 1.7) / 1) * w;
  const lit = new Set();
  pulses.forEach((p) => {
    const u = (t * 0.3 + p.off) % 1;
    p.s.position.lerpVectors(p.a.g.position, p.b.g.position, u);
    p.s.material.opacity = age > 2.4 ? Math.sin(u * Math.PI) * w : 0;
    if (age > 2.4) { if (u > 0.85) lit.add(p.b.name); if (u < 0.15) lit.add(p.a.name); }
  });
  camera.updateMatrixWorld();
  mapNodes.forEach((n) => {
    n.g.getWorldPosition(_p);
    const camZ = _p.clone().applyMatrix4(camera.matrixWorldInverse).z;
    _p.project(camera);
    const x = (_p.x + 1) / 2 * innerWidth, y = (1 - _p.y) / 2 * innerHeight;
    n.label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, calc(-100% - 14px))`;
    const depth = clamp(1.3 - (-camZ - 9) / 3.5, 0.3, 1);
    n.label.style.opacity = age < n.delay + 0.4 ? 0 : (depth * w).toFixed(2);
    n.label.classList.toggle('lit', lit.has(n.name));
  });
}

/* ---- loop ---- */
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  halfW = HALF_H * camera.aspect; sx = halfW / (HALF_H * 16 / 9);
  portrait = camera.aspect < 1;
  fitLayers();
}
// If a slide's content is taller (or wider) than the screen, lay it out on a bigger virtual page and scale it down to fit.
function fitLayers() {
  const W = innerWidth, H = innerHeight;
  layers.forEach((l) => {
    const typed = $$('.type', l).map((el) => [el, el.textContent]);
    typed.forEach(([el]) => { el.textContent = el.dataset.text; });
    const rs = $$('.r', l).map((el) => [el, el.style.transform]);
    rs.forEach(([el]) => { el.style.transform = 'none'; });
    let s = 1;
    for (let k = 0; k < 4; k++) {
      Object.assign(l.style, { width: W / s + 'px', height: H / s + 'px', right: 'auto', bottom: 'auto', transformOrigin: '0 0', transform: s < 1 ? `scale(${s})` : '' });
      const need = Math.max(l.scrollHeight / l.clientHeight, l.scrollWidth / l.clientWidth);
      if (need <= 1.005) break;
      s = Math.max(0.5, s / need * 0.98);
    }
    typed.forEach(([el, txt]) => { el.textContent = txt; });
    rs.forEach(([el, tr]) => { el.style.transform = tr; });
  });
}
addEventListener('resize', resize); resize();
document.fonts?.ready.then(fitLayers);
const stageEl = $('#stage');
let last = performance.now();
const _s = new THREE.Vector3();
function frame(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
  const t = ms / 1000;
  updateDeck(dt);
  pointerS.lerp(pointer, 1 - Math.pow(0.03, dt));
  camera.position.set(pointerS.x * 0.25, -pS * 0.9 + pointerS.y * 0.12, 0);
  camera.rotation.set(pointerS.y * 0.015, -pointerS.x * 0.025, 0);
  camera.updateMatrixWorld();
  const mote = updateMote(t, dt);
  updateTabs(t, mote);
  updateBooks(t, dt, mote);
  updateMap(t, dt);
  // the soft background light follows Mote
  moteRoot.getWorldPosition(_s).project(camera);
  stageEl.style.setProperty('--gx', ((_s.x + 1) * 50).toFixed(1) + '%');
  stageEl.style.setProperty('--gy', ((1 - _s.y) * 50).toFixed(1) + '%');
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
