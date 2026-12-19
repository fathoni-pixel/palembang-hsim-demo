// PalembangHSIM v0.1 - Heritage-SIM tepian Sungai Musi
// Three.js r180. Data dari scripts/hsim_01_prep_data.py (UTM 48S, relatif terhadap x0,y0 di meta.json).
import * as THREE from 'three';
import { MapControls } from './lib/MapControls.js';
import { GLTFLoader } from './lib/GLTFLoader.js';

const $ = (id) => document.getElementById(id);
const fmt = (v, d = 1) => v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- muat data ----------
// biner dikemas base64 dalam JSON agar bisa dilayani sebagai artifact
async function loadBin(url) {
  const j = await fetch(url).then((r) => r.json());
  const bin = atob(j.b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
const [meta, her, lines, gridBuf, bldBuf, FOTO] = await Promise.all([
  fetch('data/meta.json').then((r) => r.json()),
  fetch('data/heritage.json').then((r) => r.json()),
  fetch('data/lines.json').then((r) => r.json()),
  loadBin('data/grid.b64.json'),
  loadBin('data/bld.b64.json'),
  fetch('data/foto.json').then((r) => r.json()).catch(() => ({})),
]);
const B14 = await fetch('data/bld1914.json').then((r) => r.json()).catch(() => ({ b: [] }));
const { W, H, res: RES } = meta;
const N = W * H;
const Z0 = new Int16Array(gridBuf, 0, N), V0 = new Int16Array(gridBuf, N * 2, N), CLS = new Uint8Array(gridBuf, N * 4, N);
const z0 = new Float32Array(N), vel = new Float32Array(N);
for (let i = 0; i < N; i++) { z0[i] = Z0[i] / 100; vel[i] = V0[i] / 10; }
const CX = W * RES / 2, CY = H * RES / 2;
const toW = (x, y) => [x - CX, -(y - CY)];           // koordinat model -> dunia (X, Z)
const toM = (X, Zw) => [X + CX, CY - Zw];             // dunia -> model
const cellOf = (x, y) => { const c = Math.floor(x / RES), r = H - 1 - Math.floor(y / RES); return (c < 0 || r < 0 || c >= W || r >= H) ? -1 : r * W + c; };

const S = { wl: 0.5, year: 2025, ex: 3, sub: false };
const zt = new Float32Array(N);
function updZt() { const dt = S.year - 2025; for (let i = 0; i < N; i++) zt[i] = z0[i] + vel[i] / 1000 * dt; }
updZt();
const groundAt = (x, y) => { const i = cellOf(x, y); return i < 0 ? 0 : Math.max(zt[i], CLS[i] & 1 ? 0 : -2); };

// ---------- three ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb7d3e0);
scene.fog = new THREE.Fog(0xb7d3e0, 9000, 30000);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 5, 60000);
const controls = new MapControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 80; controls.maxDistance = 30000;
scene.add(new THREE.HemisphereLight(0xeef6ff, 0x4a5a3a, 1.6));
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2); sun.position.set(-4000, 6000, 3000); scene.add(sun);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- medan ----------
const STEP = 2, TW = Math.floor((W - 1) / STEP) + 1, TH = Math.floor((H - 1) / STEP) + 1;
const tGeo = new THREE.BufferGeometry();
const tPos = new Float32Array(TW * TH * 3), tCol = new Float32Array(TW * TH * 3);
{
  const idx = [];
  for (let i = 0; i < TH - 1; i++) for (let j = 0; j < TW - 1; j++) { const a = i * TW + j, b = a + 1, c = a + TW, d = c + 1; idx.push(a, c, b, b, c, d); }
  tGeo.setIndex(idx);
}
tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
const terrain = new THREE.Mesh(tGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
scene.add(terrain);
const cA = new THREE.Color(), cB = new THREE.Color();
const ELEV = [[-1, 0x5b5140], [0.6, 0x6f6b46], [1.8, 0x7d9150], [3, 0x8fa860], [5, 0xa9b874], [9, 0xc9c08a], [20, 0xd9cba0]];
const SUBC = [[-25, 0x8e1b10], [-15, 0xd7301f], [-8, 0xf08a3e], [-4, 0xf7d26b], [-1.5, 0xdfe6c4], [2, 0x9fc59a]];
function ramp(tab, v, out) {
  if (v <= tab[0][0]) return out.setHex(tab[0][1]);
  for (let k = 1; k < tab.length; k++) if (v <= tab[k][0]) { const t = (v - tab[k - 1][0]) / (tab[k][0] - tab[k - 1][0]); return out.setHex(tab[k - 1][1]).lerp(cB.setHex(tab[k][1]), t); }
  return out.setHex(tab[tab.length - 1][1]);
}
function buildTerrain() {
  for (let i = 0; i < TH; i++) for (let j = 0; j < TW; j++) {
    const r = Math.min(i * STEP, H - 1), c = Math.min(j * STEP, W - 1), g = r * W + c, k = (i * TW + j) * 3;
    const [X, Zw] = toW((c + 0.5) * RES, (H - r - 0.5) * RES);
    tPos[k] = X; tPos[k + 1] = zt[g] * S.ex; tPos[k + 2] = Zw;
    const inCity = CLS[g] & 2, inCor = CLS[g] & 4;
    if (S.sub && !(CLS[g] & 1)) ramp(SUBC, vel[g], cA); else ramp(ELEV, zt[g], cA);
    if (!inCity) cA.multiplyScalar(0.72); else if (!inCor) cA.multiplyScalar(0.9);
    tCol[k] = cA.r; tCol[k + 1] = cA.g; tCol[k + 2] = cA.b;
  }
  tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true;
  tGeo.computeVertexNormals(); tGeo.computeBoundingSphere(); tGeo.computeBoundingBox();
}

// ---------- air (bathtub terhubung dari alur sungai) ----------
const flooded = new Uint8Array(N), alpha = new Uint8Array(N * 4);
const waterTex = new THREE.DataTexture(alpha, W, H, THREE.RGBAFormat);
waterTex.magFilter = THREE.LinearFilter; waterTex.minFilter = THREE.LinearFilter;
const water = new THREE.Mesh(new THREE.PlaneGeometry(W * RES, H * RES),
  new THREE.MeshPhongMaterial({ color: 0x3d7f9a, specular: 0xbfe6ff, shininess: 80, transparent: true, opacity: 0.9, alphaMap: waterTex, depthWrite: false }));
water.rotation.x = -Math.PI / 2; scene.add(water);
const Q = new Int32Array(N);
function flood() {
  flooded.fill(0); let h = 0, t = 0;
  for (let i = 0; i < N; i++) if (CLS[i] & 1) { flooded[i] = 1; Q[t++] = i; }
  while (h < t) {
    const i = Q[h++], r = (i / W) | 0, c = i - r * W;
    const nb = [c > 0 ? i - 1 : -1, c < W - 1 ? i + 1 : -1, r > 0 ? i - W : -1, r < H - 1 ? i + W : -1];
    for (const n of nb) if (n >= 0 && !flooded[n] && zt[n] < S.wl) { flooded[n] = 1; Q[t++] = n; }
  }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const a = flooded[r * W + c] ? 255 : 0, k = ((H - 1 - r) * W + c) * 4; alpha[k] = alpha[k + 1] = alpha[k + 2] = alpha[k + 3] = a; }
  waterTex.needsUpdate = true; water.position.y = S.wl * S.ex;
}

// ---------- bangunan ----------
const bv = new DataView(bldBuf);
const NB = bv.getUint32(0, true), NC = bv.getUint32(4, true);
const bCnt = new Uint8Array(bldBuf, 8, NB), bHid = new Uint8Array(bldBuf, 8 + NB, NB);
const bH = new Uint16Array(bldBuf, 8 + 2 * NB, NB), bXY = new Uint16Array(bldBuf, 8 + 5 * NB, NC * 2);
const LANDMARK = new Set([1, 4, 19, 23]); // diganti bentuk prosedural
const HOVR = { 2: 8, 3: 12, 5: 7, 6: 7, 7: 9, 8: 9, 9: 9, 12: 6, 18: 8, 17: 20 };
let nV = 0, off = 0;
const bStart = new Uint32Array(NB + 1), bCell = new Int32Array(NB), bZ = new Float32Array(NB), bHeight = new Float32Array(NB);
const roofs = [];
for (let b = 0; b < NB; b++) {
  const n = bCnt[b]; bStart[b] = nV;
  let sx = 0, sy = 0; const pts = [];
  for (let k = 0; k < n; k++) { const x = bXY[(off + k) * 2] / 2, y = bXY[(off + k) * 2 + 1] / 2; pts.push(new THREE.Vector2(x, y)); sx += x; sy += y; }
  off += n;
  const skip = bHid[b] && LANDMARK.has(bHid[b]);
  let tri = [];
  if (!skip && n >= 3) { try { tri = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { tri = []; } }
  roofs.push(skip ? null : { pts, tri });
  bCell[b] = cellOf(sx / n, sy / n);
  bHeight[b] = (bHid[b] && HOVR[bHid[b]]) || bH[b] / 10;
  if (!skip) nV += n * 6 + tri.length * 3;
}
bStart[NB] = nV;
const bPos = new Float32Array(nV * 3), bCol = new Float32Array(nV * 3), bTop = new Uint8Array(nV);
{
  let v = 0;
  for (let b = 0; b < NB; b++) {
    const R = roofs[b]; if (!R) continue;
    const { pts, tri } = R, n = pts.length;
    const put = (p, top) => { const [X, Zw] = toW(p.x, p.y); bPos[v * 3] = X; bPos[v * 3 + 2] = Zw; bTop[v] = top; v++; };
    for (let k = 0; k < n; k++) { const a = pts[k], c = pts[(k + 1) % n]; put(a, 0); put(c, 0); put(a, 1); put(a, 1); put(c, 0); put(c, 1); }
    for (const t of tri) { put(pts[t[0]], 1); put(pts[t[2]], 1); put(pts[t[1]], 1); }
  }
}
const bGeo = new THREE.BufferGeometry();
bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
const bldMesh = new THREE.Mesh(bGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
scene.add(bldMesh);
function placeBuildings() {
  for (let b = 0; b < NB; b++) {
    const i = bCell[b]; bZ[b] = i < 0 ? 2 : (CLS[i] & 1 ? 1 : zt[i]);
    const hid_ = GLB_HIDE.has(bHid[b]), y0 = bZ[b] * S.ex - (hid_ ? 0.4 : 0), y1 = hid_ ? y0 : y0 + bHeight[b];
    for (let v = bStart[b]; v < bStart[b + 1]; v++) bPos[v * 3 + 1] = bTop[v] ? y1 : y0;
  }
  bGeo.attributes.position.needsUpdate = true; bGeo.computeVertexNormals(); bGeo.computeBoundingSphere();
}
const C_BLD = new THREE.Color(0xd8d0c2), C_HER = new THREE.Color(0xe9b949), C_WET = new THREE.Color(0x2f6f8f);
function colorBuildings() {
  for (let b = 0; b < NB; b++) {
    const i = bCell[b];
    const wet = i >= 0 && flooded[i] && S.wl > bZ[b] ? Math.min(1, (S.wl - bZ[b]) / 1.0) : 0;
    const h = (b * 2654435761 >>> 0) % 1000 / 1000;
    if (bHid[b]) cA.copy(C_HER); else cA.copy(C_BLD).multiplyScalar(0.88 + 0.14 * h);
    if (wet) cA.lerp(C_WET, 0.35 + 0.5 * wet);
    for (let v = bStart[b]; v < bStart[b + 1]; v++) { bCol[v * 3] = cA.r; bCol[v * 3 + 1] = cA.g; bCol[v * 3 + 2] = cA.b; }
  }
  bGeo.attributes.color.needsUpdate = true;
}

// ---------- bangunan tahun 1914 (dari peta 1914) ----------
// t: 0 toko/bangunan batu 2 lantai (atap datar), 1 blok batu rapat (datar), 2 rumah limas/panggung (limas), 3 bangunan memanjang (pelana)
const C14 = [[0xeee6d4, 0xcdc3ae], [0xe4dac6, 0xbfb59f], [0x8a5a33, 0xa4512c], [0x9b7a4e, 0x7b4a2a]].map(([w, r]) => [new THREE.Color(w), new THREE.Color(r)]);
const b14Geo = new THREE.BufferGeometry();
const b14Mesh = new THREE.Mesh(b14Geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0 }));
b14Mesh.visible = false; scene.add(b14Mesh);
function build1914() {
  const P = [], C = [];
  const tri = (a, b, c, col) => { for (const q of [a, b, c]) { const [X, Zw] = toW(q[0], q[1]); P.push(X, q[2], Zw); C.push(col.r, col.g, col.b); } };
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
  for (const o of B14.b) {
    const p = o.p, n = p.length; if (n < 3) continue;
    let sx = 0, sy = 0; for (const q of p) { sx += q[0]; sy += q[1]; } sx /= n; sy /= n;
    const i = cellOf(sx, sy), y0 = (i < 0 ? 2 : (CLS[i] & 1 ? 1 : zt[i])) * S.ex, ye = y0 + o.e, yt = y0 + o.h;
    const [cw, cr] = C14[o.t], h = (o.i.charCodeAt(o.i.length - 1) % 7) / 7, wc = cw.clone().multiplyScalar(0.9 + 0.12 * h);
    for (let k = 0; k < n; k++) { const a = p[k], b = p[(k + 1) % n]; quad([a[0], a[1], y0], [b[0], b[1], y0], [b[0], b[1], ye], [a[0], a[1], ye], wc); }
    if (o.t <= 1) {
      let tr = []; try { tr = THREE.ShapeUtils.triangulateShape(p.map((q) => new THREE.Vector2(q[0], q[1])), []); } catch (e) { tr = []; }
      for (const t of tr) tri([...p[t[0]], ye], [...p[t[1]], ye], [...p[t[2]], ye], cr);
      continue;
    }
    // persegi panjang: cari sisi panjang
    let [A, B, Cc, D] = p; const L1 = Math.hypot(B[0] - A[0], B[1] - A[1]), L2 = Math.hypot(Cc[0] - B[0], Cc[1] - B[1]);
    if (L2 > L1) [A, B, Cc, D] = [B, Cc, D, A];
    const L = Math.max(L1, L2), Wd = Math.min(L1, L2), ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
    const m0 = [(A[0] + D[0]) / 2, (A[1] + D[1]) / 2], m1 = [(B[0] + Cc[0]) / 2, (B[1] + Cc[1]) / 2];
    const ins = o.t === 2 ? Math.min(Wd / 2, L / 2) : 0;
    const r0 = [m0[0] + ux * ins, m0[1] + uy * ins, yt], r1 = [m1[0] - ux * ins, m1[1] - uy * ins, yt];
    const a = [...A, ye], b = [...B, ye], c = [...Cc, ye], d = [...D, ye];
    quad(a, b, r1, r0, cr); quad(c, d, r0, r1, cr);              // dua sisi panjang atap
    const ce = o.t === 2 ? cr : wc;                              // limas: atap; pelana: dinding segitiga
    tri(b, c, r1, ce); tri(d, a, r0, ce);
  }
  b14Geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  b14Geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  b14Geo.computeVertexNormals(); b14Geo.computeBoundingSphere();
}

// ---------- garis (pita yang mengikuti medan) ----------
const inRiver = (x, y) => { const i = cellOf(x, y); return i >= 0 && (CLS[i] & 1); };
function ribbonGeo(polylines, widthFn, colorFn, lift, clipRiver = false) {
  const P = [], C = [];
  polylines.forEach((pl, li) => {
    const w = widthFn(li) / 2, col = colorFn(li);
    for (let k = 0; k < pl.length - 1; k++) {
      const [x1, y1] = pl[k], [x2, y2] = pl[k + 1];
      if (clipRiver && inRiver(x1, y1) && inRiver(x2, y2)) continue;
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w, ny = dx / L * w;
      const g1 = groundAt(x1, y1) * S.ex + lift, g2 = groundAt(x2, y2) * S.ex + lift;
      const q = [[x1 + nx, y1 + ny, g1], [x1 - nx, y1 - ny, g1], [x2 + nx, y2 + ny, g2], [x2 - nx, y2 - ny, g2]];
      for (const id of [0, 1, 2, 2, 1, 3]) { const [X, Zw] = toW(q[id][0], q[id][1]); P.push(X, Math.max(q[id][2], S.wl * S.ex + 0.6), Zw); C.push(col.r, col.g, col.b); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}
const TUOC = [0x5ec8ea, 0xf2a541, 0xe4572e, 0xb392f0].map((h) => new THREE.Color(h));
const ribbonMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
const tuoMesh = new THREE.Mesh(undefined, ribbonMat), m1914 = new THREE.Mesh(undefined, ribbonMat), corMesh = new THREE.Mesh(undefined, ribbonMat);
scene.add(tuoMesh, m1914, corMesh);
function buildLines() {
  const T = lines.sungai_tuo;
  tuoMesh.geometry?.dispose(); tuoMesh.geometry = ribbonGeo(T.map((t) => t.c), (i) => 5 + 3 * Math.min(T[i].o, 4), (i) => TUOC[T[i].s], 1.2, true);
  m1914.geometry?.dispose(); m1914.geometry = ribbonGeo(lines.sungai_1914, () => 7, () => new THREE.Color(0xff8a3d), 1.0);
  const segLines = meta.cut.filter((_, i) => i !== 1).map((x) => [[x - meta.x0, 0], [x - meta.x0, H * RES]]);
  corMesh.geometry?.dispose(); corMesh.geometry = ribbonGeo([...lines.koridor, ...segLines], () => 6, () => new THREE.Color(0xffffff), 1.5);
}

// ---------- landmark prosedural (bentuk sederhana, bisa diganti GLB) ----------
const lmGroup = new THREE.Group(); scene.add(lmGroup);
const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
const HER = Object.fromEntries(her.map((h) => [h.id, h]));
function nearestRiverDir(x, y) {
  let best = 1e18, ang = 0;
  for (const pl of lines.sungai_kini) for (let k = 0; k < pl.length - 1; k++) {
    const [ax, ay] = pl[k], [bx, by] = pl[k + 1]; const mx = (ax + bx) / 2 - x, my = (ay + by) / 2 - y, d = mx * mx + my * my;
    if (d < best) { best = d; ang = Math.atan2(by - ay, bx - ax); }
  }
  return ang;
}
function addAt(mesh, x, y, baseY, rotY = 0) { const [X, Zw] = toW(x, y); mesh.position.set(X, baseY, Zw); mesh.rotation.y = rotY; lmGroup.add(mesh); return mesh; }
// model GLB (hasil foto/pemodelan) per cagar budaya; footprint balok yang digantikan disembunyikan
const GLB_READY = {}, GLB_HIDE = new Set();
async function getGlb(file) {   // GLB langsung; bila host tidak melayani .glb, pakai salinan base64 (.glb.json)
  try { const r = await fetch(file); if (r.ok) { const b = await r.arrayBuffer(); if (new Uint8Array(b, 0, 4).join() === '103,108,84,70') return b; } } catch (e) { /* lanjut */ }
  const j = await fetch(file + '.json').then((r) => r.json()), bin = atob(j.b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
function loadGlbs() {
  const ld = new GLTFLoader();
  her.filter((h) => h.glb).forEach((h) => getGlb(h.glb.file).then((buf) => ld.parse(buf, '', (g) => {
    GLB_READY[h.id] = g.scene; GLB_HIDE.add(h.id); placeBuildings(); buildLandmarks();
  }, (e) => console.warn('GLB gagal', h.glb.file, e))).catch((e) => console.warn('GLB tidak ditemukan', h.glb.file, e)));
}
function buildLandmarks() {
  lmGroup.clear();
  const ex = S.ex;
  // Masjid Agung: badan, atap limas tumpang tiga, menara
  { const h = HER[1], g = groundAt(h.x, h.y) * ex, grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(46, 10, 46), mat(0xf1ead8)); body.position.y = 5; grp.add(body);
    [[40, 7, 13], [28, 6, 19], [16, 6, 24.5]].forEach(([w, hh, y]) => { const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.72, hh, 4, 1), mat(0x2f7a52)); roof.rotation.y = Math.PI / 4; roof.position.y = y; grp.add(roof); });
    const mn = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 45, 12), mat(0xf4f1e8)); mn.position.set(30, 22.5, -18); grp.add(mn);
    addAt(grp, h.x, h.y, g); }
  // Gedung Ledeng: model GLB (dari foto referensi) bila sudah dimuat; selama itu bentuk prosedural sederhana
  { const h = HER[23], gl = h.glb, g = groundAt(gl ? gl.x : h.x, gl ? gl.y : h.y) * ex;
    if (gl && GLB_READY[h.id]) { const grp = GLB_READY[h.id].clone(true); addAt(grp, gl.x, gl.y, g, gl.rot_deg * Math.PI / 180).userData.baru = 1931; }
    else { const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(34, 14, 26), mat(0xf6f3ec)); body.position.y = 7; grp.add(body);
      const tw = new THREE.Mesh(new THREE.BoxGeometry(14, 35, 14), mat(0xffffff)); tw.position.y = 17.5; grp.add(tw);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(16, 2, 16), mat(0xc9c2b4)); cap.position.y = 35.5; grp.add(cap);
      addAt(grp, h.x, h.y, g).userData.baru = 1931; } }
  // Benteng Kuto Besak: dinding persegi ±289 x 184 m sejajar sungai
  { const h = HER[2], ang = nearestRiverDir(h.x, h.y), g = groundAt(h.x, h.y) * ex, grp = new THREE.Group(), L = 289, Wd = 184, t = 4, hh = 9, m = mat(0xe8dcc0);
    [[0, Wd / 2, L, t], [0, -Wd / 2, L, t], [L / 2, 0, t, Wd], [-L / 2, 0, t, Wd]].forEach(([px, pz, sx, sz]) => { const w = new THREE.Mesh(new THREE.BoxGeometry(sx, hh, sz), m); w.position.set(px, hh / 2, pz); grp.add(w); });
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => { const bs = new THREE.Mesh(new THREE.BoxGeometry(14, hh + 2, 14), m); bs.position.set(a * L / 2, (hh + 2) / 2, b * Wd / 2); grp.add(bs); });
    // titik inventaris berada dekat tepi sungai; geser pusat benteng menjauhi sungai
    const [X, Zw] = toW(h.x, h.y); grp.position.set(X, g, Zw); grp.rotation.y = ang;
    grp.translateZ(-Wd / 2 + 10); lmGroup.add(grp); }
  // Jembatan Ampera (dibuka 1965): sumbu mengikuti ruas jembatan OpenStreetMap (way 43106892/43106894), ±770 m,
  // melintang Musi dari kaki utara (16 Ilir) ke kaki selatan (Seberang Ulu); dua menara 63 m berjarak ±75 m di tengah alur
  { const A = [15228.6, 8304.1], B = [15657.3, 7667.0];
    const [ax, az] = toW(...A), [bx, bz] = toW(...B), len = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bx - ax, bz - az);
    const deckY = 3 * ex + 9, grp = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(22, 2.5, len), mat(0xb23a2e)); deck.position.y = deckY; grp.add(deck);
    [-37, 37].forEach((dz) => [-9, 9].forEach((dx) => { const tw = new THREE.Mesh(new THREE.BoxGeometry(4, 63, 6), mat(0xc0392b)); tw.position.set(dx, 31.5, dz); grp.add(tw); }));
    [-37, 37].forEach((dz) => { const cb = new THREE.Mesh(new THREE.BoxGeometry(22, 3, 6), mat(0xc0392b)); cb.position.set(0, 61.5, dz); grp.add(cb); });
    [-9, 9].forEach((dx) => { const top = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 80), mat(0xc0392b)); top.position.set(dx, 63, 0); grp.add(top); });
    grp.position.set((ax + bx) / 2, 0, (az + bz) / 2); grp.rotation.y = rot; grp.userData.baru = 1965; lmGroup.add(grp); }
  // Pagoda Pulau Kemaro: sembilan tingkat
  { const h = HER[19], g = Math.max(groundAt(h.x, h.y), 1) * ex, grp = new THREE.Group(); let y = 0;
    for (let k = 0; k < 9; k++) { const w = 14 - k * 1.1, hh = 4.2; const f = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.6, w * 0.62, hh, 8), mat(0xc8402e)); f.position.y = y + hh / 2; grp.add(f);
      const ro = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.45, w * 0.8, 1.2, 8), mat(0xe9b949)); ro.position.y = y + hh + 0.6; grp.add(ro); y += hh + 1.2; }
    addAt(grp, h.x, h.y, g).userData.baru = 2006; }
  // model GLB cagar budaya lain (mis. Museum SMB II); tampil sejak glb.baru bila diisi
  her.filter((h) => h.glb && h.id !== 23 && GLB_READY[h.id]).forEach((h) => { const gl = h.glb;
    addAt(GLB_READY[h.id].clone(true), gl.x, gl.y, groundAt(gl.x, gl.y) * ex, gl.rot_deg * Math.PI / 180).userData.baru = gl.baru || 0; });
  // penanda (pin) semua cagar budaya
  her.filter((h) => h.dalam_model).forEach((h) => {
    const g = groundAt(h.x, h.y) * ex;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 40, 6), mat(0xe9b949)); pin.position.y = 20;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd36b })); ball.position.y = 44;
    const grp = new THREE.Group(); grp.add(pin, ball); grp.userData.pin = h.id; addAt(grp, h.x, h.y, g);
  });
  applyEra();
}

// ---------- label HTML ----------
const labelsEl = $('labels');
const LBL = her.filter((h) => h.dalam_model).map((h) => {
  const el = document.createElement('div'); el.className = 'lbl'; el.textContent = h.nama.replace(/\s*\(.*\)$/, '').replace('Kompleks Makam Kesultanan', 'Kawah Tekurep').replace('Taman Purbakala Kerajaan Sriwijaya', 'Taman Purbakala Sriwijaya');
  el.addEventListener('click', (e) => { e.stopPropagation(); select(h.id, true); });
  labelsEl.appendChild(el); return { h, el };
});
const SEGL = [['Hulu', (meta.cut[0] - meta.x0) / 2 + 1500], ['Tengah', ((meta.cut[0] + meta.cut[2]) / 2 - meta.x0)], ['Hilir', (meta.cut[2] - meta.x0) + 1500]].map(([t, x]) => {
  const el = document.createElement('div'); el.className = 'seglbl'; el.textContent = t; labelsEl.appendChild(el); return { x, el };
});
const pv = new THREE.Vector3();
function placeLabels() {
  const showH = $('lHer').checked, showS = $('lSeg').checked, d = camera.position.distanceTo(controls.target), cand = [];
  for (const L of LBL) {
    const { h, el } = L, [X, Zw] = toW(h.x, h.y); pv.set(X, groundAt(h.x, h.y) * S.ex + 52, Zw);
    const dist = camera.position.distanceTo(pv); pv.project(camera);
    const vis = showH && pv.z < 1 && dist < Math.max(4500, d * 1.6) && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05;
    if (vis) cand.push({ el, id: h.id, dist, sx: (pv.x + 1) / 2 * innerWidth, sy: (1 - pv.y) / 2 * innerHeight }); else el.style.display = 'none';
  }
  // utamakan penanda terpilih lalu yang terdekat; sembunyikan yang bertumpuk
  cand.sort((p, q) => ((q.id === selId) - (p.id === selId)) || p.dist - q.dist);
  const boxes = [];
  for (const c of cand) {
    if (!c.el._w) { c.el.style.display = ''; c.el._w = c.el.offsetWidth || 120; }
    const w = c.el._w, x0 = c.sx - w / 2, y0 = c.sy - 28, hit = boxes.some((b) => x0 < b[2] && x0 + w > b[0] && y0 < b[3] && y0 + 28 > b[1]);
    if (hit && c.id !== selId) { c.el.style.display = 'none'; continue; }
    boxes.push([x0, y0, x0 + w, y0 + 28]); c.el.style.display = ''; c.el.style.left = c.sx + 'px'; c.el.style.top = c.sy + 'px';
  }
  for (const { x, el } of SEGL) {
    const [X, Zw] = toW(x, 5200); pv.set(X, 60, Zw).project(camera);
    const vis = showS && pv.z < 1 && Math.abs(pv.x) < 1; el.style.display = vis ? '' : 'none';
    if (vis) { el.style.left = ((pv.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - pv.y) / 2 * innerHeight) + 'px'; }
  }
}

// ---------- kartu informasi ----------
const card = $('card');
const STN = ['masih ada (terpetakan)', 'sebagian masih ada', 'hilang, kini terbangun', 'tak terpeta, lahan masih terbuka'];
const tuoStats = [0, 0, 0, 0]; lines.sungai_tuo.forEach((t) => { tuoStats[t.s] += t.L; });
const KIND = { bangunan: 'Bangunan', struktur: 'Struktur', makam: 'Makam', kawasan: 'Kawasan', situs: 'Situs' };
const kindOf = (h) => KIND[h.kategori] || h.kategori;
const X_BTN = '<button class="x" id="cX" aria-label="Tutup dan kembali ke pengantar">×</button>';
const wireClose = () => { card.dataset.mode = ''; const b = $('cX'); if (b) b.onclick = () => { selId = null; markSel(); introCard(); }; };
function introCard() {
  card.dataset.mode = 'intro';
  const tot = tuoStats.reduce((a, b) => a + b, 0) / 1000;
  card.innerHTML = `<h3>Tepian Musi, ingatan kota</h3>
  <div class="story">Selama berabad-abad, Palembang hidup menghadap Sungai Musi. Keraton, masjid, klenteng, dan kampung-kampung tua berdiri di tepiannya, dan anak-anak sungai (sungai tuo) menjadi jalan perahu ke pedalaman kota. Banyak dari jejak itu kini tertimbun, menyempit, atau terlupakan.</div>
  <ul class="welcome">
    <li><b>Pilih tempat</b>Klik penanda di peta, atau cari di daftar sebelah kiri.</li>
    <li><b>Ikuti ceritanya</b>Tombol Mulai jelajah membawa Anda menyusuri Musi dari hulu ke hilir.</li>
    <li><b>Geser waktu</b>Seret penggeser di bawah ke kiri untuk melihat tepian dan bangunan Palembang tahun 1914 (rumah limas dan toko dua lantai) menggantikan bangunan masa kini. Landmark muncul sesuai tahun dibangunnya, misalnya Jembatan Ampera mulai 1965.</li>
  </ul>
  <dl class="facts">
   <dt>Cagar budaya di peta</dt><dd>${LISTED_N} tempat</dd>
   <dt>Sungai tuo yang dipetakan</dt><dd>${fmt(tot, 0)} km</dd>
   <dt><span class="sw" style="background:#e4572e"></span> hilang, kini terbangun</dt><dd>${fmt(tuoStats[2] / 1000, 0)} km</dd>
   <dt><span class="sw" style="background:#f2a541"></span> sebagian masih ada</dt><dd>${fmt(tuoStats[1] / 1000, 0)} km</dd>
  </dl>
  <p class="note">Prototipe. Kisah masih draf dan sebagian perlu diverifikasi. Rincian sumber ada di tab Tentang.</p>`;
}
const LISTED_N = her.filter((h) => h.dalam_model).length;
// galeri foto/peta lama (koleksi KITLV, Leiden)
function gallery(key) {
  const G = FOTO[key]; if (!G || !G.length) return '';
  return `<figure class="gal" data-key="${esc(key)}" data-i="0">
    <img src="${esc(G[0].f)}" alt="${esc(G[0].c)}">
    <figcaption><b class="gy">${esc(G[0].t)}</b> <span class="gc">${esc(G[0].c)}</span>, koleksi KITLV, Leiden</figcaption>
    ${G.length > 1 ? `<div class="years" role="group" aria-label="Pilih tahun foto">${G.map((g, i) => `<button data-gi="${i}" class="${i ? '' : 'on'}">${esc(g.t)}</button>`).join('')}</div>` : ''}
  </figure>`;
}
function wireGallery() {
  card.querySelectorAll('.gal').forEach((fg) => {
    const G = FOTO[fg.dataset.key], img = fg.querySelector('img');
    const show = (i) => { fg.dataset.i = i; img.src = G[i].f; img.alt = G[i].c; fg.querySelector('.gy').textContent = G[i].t; fg.querySelector('.gc').textContent = G[i].c; fg.querySelectorAll('[data-gi]').forEach((b) => b.classList.toggle('on', +b.dataset.gi === i)); };
    fg.querySelectorAll('[data-gi]').forEach((b) => b.onclick = () => show(+b.dataset.gi));
    img.onclick = () => { const lb = $('lb'); lb.querySelector('img').src = img.src; lb.querySelector('div').textContent = fg.querySelector('figcaption').textContent; lb.style.display = 'flex'; };
  });
  card.scrollTop = 0;
}
let selId = null;
function heritageCard(h) {
  const k = h.kisah || {}, i = cellOf(h.x, h.y);
  const z = i >= 0 ? zt[i] : NaN;
  const ver = (k.status || '').includes('perlu');
  const src = k.sumber || [];
  card.innerHTML = `<div class="cardtop"><span class="kind"><i></i>${esc(kindOf(h))}</span>${X_BTN}</div>
  <h3>${esc(k.judul || h.nama)}</h3>
  <div class="meta"><span class="badge">${esc(k.periode || (h.tahun ? 'sekitar ' + h.tahun : 'periode belum dihimpun'))}</span><span class="badge ${ver ? 'warn' : ''}">${esc(k.status || 'belum ada kisah')}</span></div>
  ${gallery(String(h.id))}
  <div class="story">${esc(k.kisah || 'Kisah belum dihimpun.')}</div>
  <dl class="facts">
   <dt>Bagian tepian</dt><dd>${esc(h.segmen4 || '-')}</dd>
   <dt>Jarak ke tepi sungai besar</dt><dd>${h.jarak_m != null ? fmt(h.jarak_m, 0) + ' m' : '-'}</dd>
   <dt>Tinggi tanah (FABDEM)</dt><dd>${i >= 0 && (CLS[i] & 1) ? 'di atas alur sungai' : isFinite(z) ? fmt(z, 1) + ' m' : '-'}</dd>
  </dl>
  ${src.length ? `<details class="srcs"><summary>Sumber (${src.length})</summary>${src.map((s) => `<div class="src"><a href="${esc(s)}" target="_blank" rel="noopener">${esc(s)}</a></div>`).join('')}</details>` : ''}`;
  wireClose(); wireGallery();
}
function tuoCard(t) {
  const c = '#' + TUOC[t.s].getHexString();
  card.innerHTML = `<div class="cardtop"><span class="kind"><i style="background:${c}"></i>Sungai tuo${t.k ? ', Kec. ' + esc(t.k) : ''}</span>${X_BTN}</div>
  <h3>${esc(t.n || 'Anak sungai tanpa nama')}</h3>
  <div class="meta"><span class="badge" style="border-color:${c};color:var(--tinta)">${STN[t.s]}</span></div>
  <dl class="facts">
   <dt>Panjang ruas</dt><dd>${fmt(t.L, 0)} m</dd>
   <dt>Bangunan di atas alur</dt><dd>${t.b}</dd>
   <dt>Prioritas cek lapangan</dt><dd>${esc(t.p || '-')}</dd>
   <dt>Ordo alur (Strahler)</dt><dd>${t.o}</dd>
  </dl>
  <div class="story sub">Alur ditelusuri dari peta Palembang 1913–1914 lalu dibandingkan dengan peta RBI 2019, OSM, dan bangunan masa kini. Ruas merah berarti alur lama kini tertutup bangunan.</div>`;
  wireClose();
}
function markSel() { LBL.forEach(({ h, el }) => el.classList.toggle('on', h.id === selId)); [...$('list').children].forEach((d) => { const on = +d.dataset.id === selId; d.classList.toggle('on', on); if (on && !d.hidden) d.scrollIntoView({ block: 'nearest' }); }); }

// ---------- kamera & tur ----------
let fly = null;
function flyTo(x, y, dist = 900, az = 0.6) {
  const g = groundAt(x, y) * S.ex, [X, Zw] = toW(x, y);
  const tgt = new THREE.Vector3(X, g, Zw);
  const pos = new THREE.Vector3(X + Math.sin(az) * dist * 0.75, g + dist * 0.62, Zw + Math.cos(az) * dist * 0.75);
  fly = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt };
}
function select(id, move) {
  const h = HER[id]; if (!h) return; selId = id; markSel(); heritageCard(h);
  if (move && h.dalam_model) flyTo(h.x, h.y, 750);
}
const TOUR = [
  { t: 'Musi dari hulu ke hilir', g: 'musi', x: 470500 - meta.x0, y: 9667800 - meta.y0, d: 9000, txt: 'Sungai Musi membelah Palembang menjadi Seberang Ilir di utara dan Seberang Ulu di selatan. Di dalam batas kota, Musi menerima Sungai Ogan di Kertapati dan Sungai Komering di Plaju. Tiga muara ini membagi koridor menjadi segmen hulu, tengah, dan hilir.' },
  { id: 15 }, { id: 8 }, { id: 9 }, { id: 23 }, { id: 1 },
  { t: 'Sungai Tengkuruk yang ditimbun', g: 'tengkuruk', tuo: 'Tengkuruk', d: 1500, txt: 'Sungai Tengkuruk dulu mengalir di sisi timur Masjid Agung menuju Musi, lengkap dengan jalan dan deretan rumah di tepiannya seperti pada kartu pos sekitar 1910. Alur ini kemudian ditimbun dan kini menjadi jalan raya di pusat kota. Penelusuran peta lama menandainya sebagai alur yang hilang (garis merah). (Tahun penimbunan perlu diverifikasi.)' },
  { t: 'Pasar 16 Ilir', g: 'pasar', near: 1, dy: -250, dx: 250, d: 1200, txt: 'Di antara Masjid Agung dan tepi Musi berdiri Pasar 16 Ilir, pusat dagang yang menurut satu kajian sudah ada sejak abad ke-17 dan tumbuh pesat pada masa ledakan karet awal abad ke-20. Barang datang dan pergi lewat sungai.' },
  { id: 2 },
  { t: 'Perang di Sungai Musi, 1819–1821', g: 'perang', near: 2, dy: -200, d: 2600, txt: 'Musi juga medan perang. Pasukan Sultan Mahmud Badaruddin II memukul mundur armada Belanda pada 1819, tetapi pada 1821 Palembang jatuh dan sultan diasingkan ke Ternate. Peta-peta militer Belanda dari masa itu merekam posisi kapal dan benteng di sepanjang sungai.' },
  { id: 3 }, { id: 4 }, { id: 5 }, { id: 18 }, { id: 6 },
  { t: 'Sekanak dan sungai tuo yang hilang', g: 'sekanak', near: 23, dy: 700, d: 2400, txt: 'Dahulu kota ini dianyam oleh puluhan anak sungai yang menjadi jalan perahu, saluran air, dan batas kampung. Penelusuran peta 1913–1914 menemukan ratusan ruas alur lama; sebagian kini tertimbun dan di atasnya berdiri bangunan (garis merah).' },
  { id: 7 }, { id: 12 }, { id: 13 }, { id: 14 }, { id: 19 },
  { t: 'Tepian yang bergeser', x: 471600 - meta.x0, y: 9665600 - meta.y0, d: 2400, l1914: true, txt: 'Garis jingga adalah tepian sungai pada peta 1914. Di sebagian besar inti kota, tepian Musi relatif stabil, tetapi di sekitar muara Ogan dan seberang Benteng Kuto Besak sebagian alur lama kini telah menjadi daratan.' },
];
let tourI = -1, playing = false, tourTimer = 0;
function tourGo(i) {
  tourI = (i + TOUR.length) % TOUR.length; const s = TOUR[tourI];
  $('tPos').textContent = `Pemberhentian ${tourI + 1} dari ${TOUR.length}`; $('tfill').style.width = ((tourI + 1) / TOUR.length * 100) + '%';
  if (s.id) { select(s.id, true); return; }
  selId = null; markSel();
  if (s.l1914) $('l1914').checked = true, m1914.visible = true;
  let x = s.x, y = s.y;
  if (s.near) { x = HER[s.near].x + (s.dx || 0); y = HER[s.near].y + s.dy; $('lTuo').checked = true; tuoMesh.visible = true; }
  if (s.tuo) { const pts = lines.sungai_tuo.filter((t) => (t.n || '').includes(s.tuo)).flatMap((t) => t.c); x = pts.reduce((a, p) => a + p[0], 0) / pts.length; y = pts.reduce((a, p) => a + p[1], 0) / pts.length; $('lTuo').checked = true; tuoMesh.visible = true; }
  flyTo(x, y, s.d, 0.3);
  card.innerHTML = `<div class="cardtop"><span class="kind"><i></i>Jelajah cerita, ${tourI + 1} dari ${TOUR.length}</span>${X_BTN}</div><h3>${esc(s.t)}</h3>${s.g ? gallery(s.g) : ''}<div class="story">${esc(s.txt)}</div>`;
  wireClose(); wireGallery();
}
$('tNext').onclick = () => { tourGo(tourI + 1); tourTimer = 0; };
$('tPrev').onclick = () => { tourGo(tourI - 1); tourTimer = 0; };
$('tPlay').onclick = () => { playing = !playing; $('tPlay').textContent = playing ? 'Jeda' : (tourI < 0 ? 'Mulai jelajah' : 'Lanjutkan'); if (playing) { if (tourI < 0) tourGo(0); tourTimer = 0; } };

$('lb').addEventListener('click', () => { $('lb').style.display = 'none'; });
// ---------- daftar, pencarian, saringan ----------
const listEl = $('list');
const CHIPS = [['semua', 'Semua', null], ['bangunan', 'Bangunan', ['bangunan']], ['makam', 'Makam', ['makam']], ['struktur', 'Struktur', ['struktur']], ['kawasan', 'Kawasan dan situs', ['kawasan', 'situs']]];
let chipSel = 'semua';
const closeMenu = () => { $('ctl').classList.remove('open'); $('ctlBtn').setAttribute('aria-expanded', 'false'); $('ctlBtn').textContent = 'Jelajahi tempat'; };
her.filter((h) => h.dalam_model).forEach((h) => {
  const b = document.createElement('button'), t = (h.kisah?.judul || h.nama).replace(/\s*\(.*\)$/, '');
  b.dataset.id = h.id; b.dataset.kind = h.kategori; b.dataset.q = (t + ' ' + h.nama + ' ' + kindOf(h)).toLowerCase();
  b.innerHTML = `<i></i><div><b>${esc(t)}</b><span>${esc(h.kisah?.periode && h.kisah.periode !== '-' ? h.kisah.periode : 'periode belum dihimpun')}</span></div>`;
  b.onclick = () => { select(h.id, true); if (matchMedia('(max-width:900px)').matches) closeMenu(); };
  listEl.appendChild(b);
});
function applyFilter() {
  const q = $('q').value.trim().toLowerCase(), cats = CHIPS.find((c) => c[0] === chipSel)[2]; let n = 0;
  [...listEl.children].forEach((b) => { const ok = (!cats || cats.includes(b.dataset.kind)) && (!q || b.dataset.q.includes(q)); b.hidden = !ok; if (ok) n++; });
  $('empty').hidden = n > 0;
}
CHIPS.forEach(([id, label]) => {
  const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-pressed', id === chipSel);
  b.onclick = () => { chipSel = id; [...$('chips').children].forEach((c, i) => c.setAttribute('aria-pressed', CHIPS[i][0] === id)); applyFilter(); };
  $('chips').appendChild(b);
});
$('q').oninput = applyFilter;
// tab dan menu
['tb1', 'tb2', 'tb3'].forEach((id, i, all) => { $(id).onclick = () => all.forEach((t, j) => { $(t).setAttribute('aria-selected', i === j); $(t).tabIndex = i === j ? 0 : -1; $('p' + (j + 1)).hidden = i !== j; }); });
$('ctlBtn').onclick = () => { const o = $('ctl').classList.toggle('open'); $('ctlBtn').setAttribute('aria-expanded', o); $('ctlBtn').textContent = o ? 'Tutup menu' : 'Jelajahi tempat'; };
$('aboutData').textContent = `Peta kolonial 1913–1914 (koleksi KITLV, Universitas Leiden, digeoreferensi), Peta Rupa Bumi Indonesia 2019 (BIG), FABDEM (Universitas Bristol), Google Open Buildings v3 (${NB.toLocaleString('id-ID')} bangunan di koridor) dengan tinggi dari Global Building Atlas (TUM) bila ada, serta inventaris cagar budaya dari Satu Data Palembang dan Wikidata. Foto lama dari koleksi KITLV, Leiden.`;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('lb').style.display = 'none'; });

// ---------- klik ----------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let downXY = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downXY = [e.clientX, e.clientY]; playing && ($('tPlay').click()); });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downXY || Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]) > 5) return;
  mouse.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1); ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects([terrain, lmGroup], true)[0]; if (!hit) return;
  let o = hit.object; while (o && !o.userData.pin) o = o.parent; if (o) return select(o.userData.pin, false);
  const [x, y] = toM(hit.point.x, hit.point.z);
  let bh = null, bd = 90 ** 2;
  for (const h of her) { const d = (h.x - x) ** 2 + (h.y - y) ** 2; if (d < bd) { bd = d; bh = h; } }
  if (bh && $('lHer').checked) return select(bh.id, false);
  if ($('lTuo').checked) {
    let bt = null, best = 30 ** 2;
    for (const t of lines.sungai_tuo) for (let k = 0; k < t.c.length - 1; k++) {
      const [ax, ay] = t.c[k], [bx, by] = t.c[k + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), d = (ax + u * dx - x) ** 2 + (ay + u * dy - y) ** 2;
      if (d < best) { best = d; bt = t; }
    }
    if (bt) { selId = null; markSel(); return tuoCard(bt); }
  }
});

// ---------- kontrol ----------
const rebuildAll = () => { buildTerrain(); flood(); placeBuildings(); colorBuildings(); build1914(); buildLines(); buildLandmarks(); };
let pend = 0; const later = (fn) => { clearTimeout(pend); pend = setTimeout(fn, 60); };
$('wl').oninput = (e) => { S.wl = +e.target.value; $('wlv').textContent = fmt(S.wl) + ' m'; later(() => { flood(); colorBuildings(); buildLines(); }); };
$('ex').oninput = (e) => { S.ex = +e.target.value; $('exv').textContent = S.ex + '×'; later(rebuildAll); };
$('lTuo').onchange = (e) => { tuoMesh.visible = e.target.checked; };
// geser waktu: bangunan masa kini memudar, tepian 1914 tampil
function applyEra() {
  const v = +$('eraR').value / 100, m = bldMesh.material;
  m.transparent = v < 1; m.opacity = v; m.depthWrite = v > 0.5; m.needsUpdate = true;
  bldMesh.visible = $('lBld').checked && v > 0.02;
  m1914.visible = $('l1914').checked || v < 1;
  const m14 = b14Mesh.material, o14 = Math.min(1, (1 - v) * 1.6);
  m14.opacity = o14; m14.transparent = o14 < 1; m14.depthWrite = o14 > 0.5; m14.needsUpdate = true;
  b14Mesh.visible = $('lB14').checked && o14 > 0.02;
  // garis waktu: penggeser 0..100 = tahun 1914..2025; landmark tampil sejak tahun dibangun (Gedung Ledeng 1931, Ampera 1965, Pagoda 2006)
  const year = Math.round(1914 + v * (2025 - 1914));
  lmGroup.children.forEach((g) => { if (g.userData.baru) g.visible = year >= g.userData.baru; });
  $('eraTxt').textContent = v >= 0.995 ? 'Masa kini' : v <= 0.005 ? 'Palembang tahun 1914' : `Sekitar tahun ${year}` + (year >= 1965 && year < 1970 ? ', Ampera dibuka' : '');
}
$('eraR').oninput = applyEra; $('l1914').onchange = applyEra; $('lBld').onchange = applyEra; $('lB14').onchange = applyEra;
$('lSeg').onchange = (e) => { corMesh.visible = e.target.checked; };
$('lHer').onchange = (e) => { lmGroup.children.forEach((g) => { if (g.userData.pin) g.visible = e.target.checked; }); };
corMesh.visible = false;

// ---------- mulai ----------
rebuildAll(); introCard(); loadGlbs();
{ const h = HER[2]; const [X, Zw] = toW(h.x, h.y); controls.target.set(X, 8, Zw); camera.position.set(X + 1800, 2600, Zw + 3200); }
$('load').remove();
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 1.8); const e = fly.t < 0.5 ? 2 * fly.t * fly.t : 1 - (-2 * fly.t + 2) ** 2 / 2;
    camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (fly.t >= 1) fly = null;
  }
  if (playing && !fly) { tourTimer += dt; if (tourTimer > 10) { tourTimer = 0; tourGo(tourI + 1); } }
  controls.update(); renderer.render(scene, camera); placeLabels();
});
window.__hsim = { S, meta, NB, nV, N14: B14.b.length, select, tourGo, TOUR, flyTo, applyEra };
