import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Gabungkan mesh statis dalam satu grup berdasarkan material, supaya jumlah
// draw call turun drastis (penting untuk HP). Objek bergerak (roda gigi, bendera)
// dibiarkan terpisah.
function isAnimated(o) {
  for (let p = o; p; p = p.parent) if (p.userData && (p.userData.gear || p.userData.flag || p.userData.keep)) return true;
  return false;
}
// Keranjang gabungan lintas seluruh dunia: satu mesh per (material, cast, receive).
let STATIC_BUCKETS = new Map();

function bakeStatic(group) {
  group.updateMatrixWorld(true);
  const meshes = [];
  group.traverse((o) => {
    if (o.isMesh && !isAnimated(o)) meshes.push(o);
  });
  for (const o of meshes) {
    const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}`;
    if (!STATIC_BUCKETS.has(key)) {
      STATIC_BUCKETS.set(key, { material: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    }
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    STATIC_BUCKETS.get(key).geos.push(g);
    o.parent.remove(o);
    o.geometry.dispose();
  }
}

function flushStatic(scene) {
  for (const b of STATIC_BUCKETS.values()) {
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.material);
    m.castShadow = b.cast;
    m.receiveShadow = b.receive;
    scene.add(m);
  }
  STATIC_BUCKETS = new Map();
}

// ---------------------------------------------------------------------------
// Definisi zona. (ix, iz) = titik berdiri/interaksi di depan bangunan.
// (lx, lz) = pusat bangunan, dipakai agar karakter dan kamera menghadap ke sana.
// ---------------------------------------------------------------------------
export const ZONE_DEFS = [
  { id: 'yard', ix: 0, iz: 20, lx: 0, lz: 12, r: 4 },
  { id: 'about', ix: -20, iz: 13.5, lx: -20, lz: 8, r: 4 },
  { id: 'work', ix: 20, iz: 8.5, lx: 20, lz: 2, r: 4 },
  { id: 'education', ix: -24, iz: -8, lx: -24, lz: -14, r: 4 },
  { id: 'research', ix: 0, iz: -5, lx: 0, lz: -14, r: 4.5 },
  { id: 'skills', ix: 24, iz: -9, lx: 24, lz: -16, r: 4 },
  { id: 'contact', ix: 0, iz: -26.5, lx: 0, lz: -31, r: 4 },
];

export const WORLD_RADIUS = 37;
export const SPAWN = { x: 0, z: 25 };

const COL = {
  grass: 0x93d89a,
  grassFar: 0x74c585,
  path: 0xf3dcae,
  wood: 0xc08a58,
  woodDark: 0x8d5d3b,
  roofRed: 0xe9705c,
  roofBlue: 0x5f8fe0,
  roofTeal: 0x3fae9c,
  roofPlum: 0x9a6bd1,
  wall: 0xfff6e6,
  wallWarm: 0xffe7c4,
  stone: 0xdcd7cd,
  water: 0x72cbe8,
  leafA: 0x4fb06c,
  leafB: 0x7ccf80,
  leafC: 0x95dd8a,
  trunk: 0x8f6040,
  gold: 0xffc94d,
  glass: 0xbfe8f5,
};

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(key);
}

function add(parent, geo, color, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(geo, mat(color, opts.mat));
  m.position.set(x, y, z);
  m.castShadow = opts.cast !== false;
  m.receiveShadow = opts.receive !== false;
  parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 20) => new THREE.CylinderGeometry(rt, rb, h, s);
const cone = (r, h, s = 20) => new THREE.ConeGeometry(r, h, s);
const sph = (r, ws = 20, hs = 14) => new THREE.SphereGeometry(r, ws, hs);

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Pseudo-random yang konsisten antar muat ulang
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Label teks di dunia 3D (sprite dari canvas)
function labelSprite(text, sub = '', scale = 1) {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = sub ? 220 : 140;
  const g = c.getContext('2d');
  const r = 40;
  g.fillStyle = 'rgba(255,252,244,0.94)';
  g.beginPath();
  g.roundRect(8, 8, c.width - 16, c.height - 16, r);
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(60,80,70,0.18)';
  g.stroke();
  g.textAlign = 'center';
  g.fillStyle = '#2c3a33';
  let fs = 54;
  g.font = `800 ${fs}px Nunito, ui-rounded, system-ui, sans-serif`;
  while (g.measureText(text).width > c.width - 70 && fs > 30) {
    fs -= 2;
    g.font = `800 ${fs}px Nunito, ui-rounded, system-ui, sans-serif`;
  }
  g.fillText(text, c.width / 2, sub ? 92 : 90);
  if (sub) {
    g.fillStyle = '#5f7a6d';
    let fs2 = 38;
    g.font = `700 ${fs2}px Nunito, ui-rounded, system-ui, sans-serif`;
    while (g.measureText(sub).width > c.width - 70 && fs2 > 24) {
      fs2 -= 2;
      g.font = `700 ${fs2}px Nunito, ui-rounded, system-ui, sans-serif`;
    }
    g.fillText(sub, c.width / 2, 160);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(6.4 * scale, (c.height / c.width) * 6.4 * scale, 1);
  return sp;
}

// ---------------------------------------------------------------------------
// Bangunan-bangunan
// ---------------------------------------------------------------------------
function buildPavilion() {
  const g = new THREE.Group();
  add(g, cyl(4.2, 4.4, 0.4, 28), COL.stone, 0, 0.2, 0);
  add(g, cyl(3.6, 3.6, 0.12, 28), COL.wallWarm, 0, 0.46, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    add(g, cyl(0.22, 0.26, 3.6, 12), COL.wall, Math.cos(a) * 3.3, 2.2, Math.sin(a) * 3.3);
  }
  add(g, cyl(4.0, 4.0, 0.3, 28), COL.roofTeal, 0, 4.15, 0);
  add(g, cone(4.6, 2.6, 28), COL.roofTeal, 0, 5.6, 0);
  add(g, sph(0.3), COL.gold, 0, 7.0, 0);
  // bangku & meja
  add(g, box(1.6, 0.12, 0.8), COL.wood, 0, 0.9, 0);
  add(g, cyl(0.1, 0.1, 0.5, 8), COL.woodDark, 0, 0.65, 0);
  add(g, box(2.4, 0.14, 0.7), COL.wood, 0, 0.75, 2.0);
  add(g, box(2.4, 0.14, 0.7), COL.wood, 0, 0.75, -2.0);
  return g;
}

function buildLibrary() {
  const g = new THREE.Group();
  add(g, box(10, 5, 7), COL.wallWarm, 0, 2.5, 0);
  add(g, box(10.6, 0.3, 7.6), COL.woodDark, 0, 5.05, 0);
  // atap pelana
  const roof = add(g, cone(6.4, 3.2, 4), COL.roofBlue, 0, 6.8, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.05, 1, 0.78);
  // pintu & jendela (sisi depan = +z)
  add(g, box(1.8, 3, 0.2), COL.woodDark, 0, 1.5, 3.55);
  add(g, box(1.8, 0.15, 0.3), COL.gold, 0, 3.1, 3.6);
  for (const x of [-3.2, 3.2]) {
    add(g, box(2, 1.8, 0.15), COL.glass, x, 2.8, 3.55);
    add(g, box(2.2, 0.15, 0.25), COL.woodDark, x, 3.75, 3.58);
    add(g, box(2.2, 0.15, 0.25), COL.woodDark, x, 1.85, 3.58);
  }
  // rak buku di samping (di luar)
  const colors = [0xe9705c, 0x5f8fe0, 0xffc94d, 0x3fae9c, 0x9a6bd1, 0xff9ab8];
  add(g, box(0.5, 3.2, 3), COL.woodDark, 5.3, 1.6, 0.5);
  for (let i = 0; i < 6; i++) {
    for (let r = 0; r < 3; r++) {
      add(g, box(0.4, 0.8, 0.35), colors[(i + r) % colors.length], 5.55, 0.7 + r * 1.0, -0.6 + i * 0.42, { cast: false });
    }
  }
  return g;
}

function buildTower() {
  const g = new THREE.Group();
  add(g, cyl(3.0, 3.3, 1.2, 24), COL.stone, 0, 0.6, 0);
  add(g, cyl(2.3, 2.5, 7, 24), COL.wall, 0, 4.7, 0);
  add(g, cyl(2.9, 2.9, 0.5, 24), COL.woodDark, 0, 8.4, 0);
  add(g, cone(3.2, 3.4, 24), COL.roofPlum, 0, 10.4, 0);
  add(g, cyl(0.06, 0.06, 2.4, 6), COL.woodDark, 0, 13.1, 0);
  const flag = add(g, box(1.3, 0.8, 0.05), COL.roofRed, 0.65, 13.7, 0);
  flag.userData.flag = true;
  // pintu dan jendela bulat
  add(g, box(1.4, 2.4, 0.2), COL.woodDark, 0, 2.4, 2.45);
  for (const y of [5.2, 7.0]) {
    const w = add(g, cyl(0.5, 0.5, 0.2, 16), COL.glass, 0, y, 2.2);
    w.rotation.x = Math.PI / 2;
  }
  return g;
}

function buildHouse() {
  const g = new THREE.Group();
  add(g, box(22, 8, 12), COL.wall, 0, 4, 0);
  add(g, box(23, 0.5, 13), COL.woodDark, 0, 8.2, 0);
  const roof = add(g, cone(15.5, 5.2, 4), COL.roofRed, 0, 11.1, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.0, 1, 0.62);
  add(g, box(2.4, 4.6, 0.3), COL.woodDark, 0, 2.3, 6.05);
  add(g, sph(0.15), COL.gold, 0.8, 2.3, 6.25);
  // teras kecil
  add(g, box(6, 0.3, 2.6), COL.stone, 0, 0.15, 7.3);
  // cerobong
  add(g, box(1.6, 4, 1.6), COL.stone, 6.5, 11.5, -1);
  // bingkai karya (4 buah) di dinding depan
  const frames = [0xe9705c, 0x5f8fe0, 0x3fae9c, 0xffc94d];
  const xs = [-8.2, -4.2, 4.2, 8.2];
  xs.forEach((x, i) => {
    add(g, box(2.9, 2.9, 0.18), COL.woodDark, x, 4.6, 6.1);
    add(g, box(2.4, 2.4, 0.2), frames[i], x, 4.6, 6.16, { cast: false });
    add(g, cyl(0.45, 0.45, 0.22, 20), 0xffffff, x - 0.3, 4.9, 6.26, { cast: false }).rotation.x = Math.PI / 2;
    add(g, box(1.2, 0.35, 0.22), 0xffffff, x + 0.1, 4.0, 6.26, { cast: false });
  });
  // jendela atas
  for (const x of [-7, 0, 7]) add(g, box(1.8, 1.6, 0.15), COL.glass, x, 7.0, 6.05, { cast: false });
  return g;
}

function buildWorkshop() {
  const g = new THREE.Group();
  add(g, box(10, 4.4, 8), 0xf7e3c9, 0, 2.2, 0);
  add(g, box(10.8, 0.4, 8.8), COL.woodDark, 0, 4.5, 0);
  const roof = add(g, cone(6.9, 2.8, 4), COL.roofTeal, 0, 6.1, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.04, 1, 0.8);
  add(g, box(1.4, 3.6, 1.4), COL.stone, -3, 6.2, -1.5);
  add(g, box(2.6, 2.8, 0.2), COL.woodDark, 0, 1.4, 4.05);
  add(g, box(2.2, 1.6, 0.15), COL.glass, 3.2, 2.8, 4.05);
  // roda gigi berputar
  const gear = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.28, 10, 28), mat(COL.gold));
  gear.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const t = new THREE.Mesh(box(0.4, 0.55, 0.5), mat(COL.gold));
    t.position.set(Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0);
    t.rotation.z = a;
    gear.add(t);
  }
  gear.position.set(-2.6, 3.0, 4.2);
  gear.userData.gear = true;
  g.add(gear);
  // tumpukan kayu / peti
  add(g, box(1.4, 1.4, 1.4), COL.wood, 6.2, 0.7, 2.2);
  add(g, box(1.1, 1.1, 1.1), COL.wood, 6.0, 2.0, 2.2);
  add(g, box(1.4, 1.4, 1.4), COL.wood, 6.3, 0.7, 0.6);
  return g;
}

function buildTerrace() {
  const g = new THREE.Group();
  add(g, box(14, 0.35, 8), COL.wood, 0, 0.175, 0);
  for (let i = 0; i < 7; i++) add(g, box(0.06, 0.02, 8), COL.woodDark, -6 + i * 2, 0.36, 0, { cast: false });
  // meja bundar + payung
  add(g, cyl(1.5, 1.5, 0.14, 24), COL.wall, -3, 1.4, -0.5);
  add(g, cyl(0.12, 0.12, 1.2, 10), COL.woodDark, -3, 0.9, -0.5);
  add(g, cyl(0.08, 0.08, 3.6, 10), COL.woodDark, -3, 2.2, -0.5);
  add(g, cone(2.6, 0.9, 20), COL.roofRed, -3, 4.2, -0.5);
  for (const [x, z] of [[-4.6, -0.5], [-1.4, -0.5], [-3, 1.1], [-3, -2.1]]) add(g, cyl(0.45, 0.4, 0.5, 14), COL.wood, x, 0.7, z);
  // kotak surat
  add(g, cyl(0.12, 0.12, 1.6, 8), COL.woodDark, 4.5, 1.2, 1.2);
  add(g, box(1.3, 0.9, 0.9), COL.roofBlue, 4.5, 2.35, 1.2);
  add(g, box(0.9, 0.1, 0.5), COL.roofRed, 4.5, 2.88, 1.2);
  // lampion
  for (const x of [-6.6, 6.6]) {
    add(g, cyl(0.12, 0.12, 3, 8), COL.woodDark, x, 1.8, -3.6);
    add(g, sph(0.45), COL.gold, x, 3.5, -3.6, { mat: { emissive: 0xffb84a, emissiveIntensity: 0.9 } });
  }
  return g;
}

function buildGate() {
  const g = new THREE.Group();
  for (const x of [-3.2, 3.2]) {
    add(g, box(0.9, 3.6, 0.9), COL.stone, x, 1.8, 0);
    add(g, sph(0.55), COL.gold, x, 4.0, 0);
  }
  // Tanpa balok lengkung: kamera orbit sering lewat di tinggi itu dan menutupi layar.
  return g;
}

// ---------------------------------------------------------------------------
// Dunia
// ---------------------------------------------------------------------------
export function createWorld(scene, t) {
  STATIC_BUCKETS = new Map();
  const colliders = []; // { type:'c', x,z,r } | { type:'b', x0,x1,z0,z1 }
  const animated = { gears: [], flags: [], clouds: [], fish: [], markers: [], bobbers: [] };
  const R = rng(20261104);

  // Langit & kabut
  scene.background = new THREE.Color(0xbfe7f2);
  scene.fog = new THREE.Fog(0xcdeef0, 55, 140);

  // Cahaya
  scene.add(new THREE.HemisphereLight(0xffffff, 0xa6dca8, 1.5));
  const sun = new THREE.DirectionalLight(0xfff0d2, 2.4);
  sun.position.set(26, 40, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -48;
  sc.right = 48;
  sc.top = 48;
  sc.bottom = -48;
  sc.near = 5;
  sc.far = 120;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);

  // Tanah
  const far = new THREE.Mesh(new THREE.CircleGeometry(160, 48), mat(COL.grassFar));
  far.rotation.x = -Math.PI / 2;
  far.position.y = -0.05;
  far.receiveShadow = true;
  scene.add(far);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(42, 64), mat(COL.grass));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Bukit di kejauhan
  const hillGroup = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + R() * 0.3;
    const d = 70 + R() * 25;
    const h = new THREE.Mesh(sph(1, 20, 12), mat(i % 2 ? 0x84cf92 : 0x6fbf84));
    const s = 14 + R() * 14;
    h.scale.set(s, s * (0.5 + R() * 0.3), s);
    h.position.set(Math.cos(a) * d, -2, Math.sin(a) * d);
    hillGroup.add(h);
  }
  bakeStatic(hillGroup, scene);

  // Jalan setapak
  const pathGroup = new THREE.Group();
  const pathSegs = [];
  function pathBetween(ax, az, bx, bz, w = 3) {
    pathSegs.push([ax, az, bx, bz]);
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(box(w, 0.06, len), mat(COL.path));
    m.position.set((ax + bx) / 2, 0.03, (az + bz) / 2);
    m.rotation.y = Math.atan2(dx, dz);
    m.receiveShadow = true;
    pathGroup.add(m);
  }
  const plaza = new THREE.Mesh(cyl(4.2, 4.2, 0.08, 36), mat(COL.path));
  plaza.position.set(0, 0.04, 12);
  plaza.receiveShadow = true;
  pathGroup.add(plaza);
  pathBetween(0, 27, 0, 12, 3.4);
  pathBetween(0, 12, 0, -4.4, 3.4);
  pathBetween(0, 12, -20, 13.5, 2.4);
  pathBetween(0, 12, 20, 8.5, 2.4);
  pathBetween(-14, 12, -14, -27, 2.4);
  pathBetween(-14, -8, -24, -8, 2.4);
  pathBetween(-14, -27, 0, -26.5, 2.4);
  pathBetween(11, -6, 24, -9, 2.4);
  pathBetween(0, -4.4, 11, -6, 2.4);
  bakeStatic(pathGroup, scene);

  // Gerbang
  const gate = buildGate();
  gate.position.set(0, 0, 27.5);
  scene.add(gate);
  colliders.push({ type: 'c', x: -3.2, z: 27.5, r: 0.7, h: 4.5 }, { type: 'c', x: 3.2, z: 27.5, r: 0.7, h: 4.5 });

  // Pagar (instanced)
  {
    const posts = [];
    for (let x = -30; x <= 30; x += 2) if (Math.abs(x) > 4.4) posts.push(x);
    const im = new THREE.InstancedMesh(box(0.25, 1.4, 0.25), mat(COL.wood), posts.length);
    const d = new THREE.Object3D();
    posts.forEach((x, i) => {
      d.position.set(x, 0.7, 27.5);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    });
    im.castShadow = true;
    scene.add(im);
    for (const [x0, x1] of [[-30, -4.4], [4.4, 30]]) {
      const rail = new THREE.Mesh(box(x1 - x0, 0.14, 0.12), mat(COL.woodDark));
      rail.position.set((x0 + x1) / 2, 1.0, 27.5);
      scene.add(rail);
      const rail2 = rail.clone();
      rail2.position.y = 0.55;
      scene.add(rail2);
      colliders.push({ type: 'b', x0, x1, z0: 27.1, z1: 27.9, h: 1.6 });
    }
  }

  // Bangunan
  const pavilion = buildPavilion();
  pavilion.position.set(-20, 0, 8);
  scene.add(pavilion);

  const library = buildLibrary();
  library.position.set(20, 0, 2);
  scene.add(library);
  colliders.push({ type: 'b', x0: 14.8, x1: 25.8, z0: -1.6, z1: 5.6, h: 9.5 });

  const tower = buildTower();
  tower.position.set(-24, 0, -14);
  scene.add(tower);
  colliders.push({ type: 'c', x: -24, z: -14, r: 3.3, h: 14 });

  const house = buildHouse();
  house.position.set(0, 0, -14);
  scene.add(house);
  colliders.push({ type: 'b', x0: -11, x1: 11, z0: -20.2, z1: -7.9, h: 14 });

  const workshop = buildWorkshop();
  workshop.position.set(24, 0, -16);
  scene.add(workshop);
  colliders.push({ type: 'b', x0: 18.8, x1: 29.4, z0: -20.4, z1: -11.6, h: 9 });

  const terrace = buildTerrace();
  terrace.position.set(0, 0, -30);
  scene.add(terrace);

  [pavilion, library, tower, house, workshop, terrace].forEach((grp) =>
    grp.traverse((o) => {
      if (o.userData.gear) animated.gears.push(o);
      if (o.userData.flag) animated.flags.push(o);
    })
  );
  // Gabungkan bagian statis (setelah posisi & daftar animasi siap)
  [gate, pavilion, library, tower, house, workshop, terrace].forEach((grp) => bakeStatic(grp, scene));

  // Kolam
  const pond = new THREE.Group();
  const water = new THREE.Mesh(cyl(5, 5, 0.12, 40), mat(COL.water, { transparent: true, opacity: 0.92 }));
  water.position.y = 0.06;
  water.receiveShadow = true;
  pond.add(water);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.4, 10, 40), mat(COL.stone));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.2;
  rim.castShadow = true;
  rim.receiveShadow = true;
  pond.add(rim);
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(cyl(0.55, 0.55, 0.04, 14), mat(0x56b86d));
    const a = R() * Math.PI * 2;
    const d = 1 + R() * 3;
    p.position.set(Math.cos(a) * d, 0.14, Math.sin(a) * d);
    pond.add(p);
  }
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Group();
    add(f, box(0.5, 0.22, 0.22), i % 2 ? 0xff9a3c : 0xffffff, 0, 0, 0, { cast: false });
    add(f, cone(0.16, 0.3, 4), i % 2 ? 0xff9a3c : 0xffffff, -0.38, 0, 0, { cast: false }).rotation.z = Math.PI / 2;
    f.userData = { r: 1.4 + (i % 3) * 1.0, s: 0.5 + R() * 0.5, o: R() * 6, keep: true };
    f.position.y = 0.05;
    pond.add(f);
    animated.fish.push(f);
  }
  pond.position.set(-9, 0, 15);
  scene.add(pond);
  bakeStatic(pond, scene);
  colliders.push({ type: 'c', x: -9, z: 15, r: 5.4, h: 0.6 });
  const pondLabel = labelSprite(t.decor.pond, t.decor.pondSub, 0.7);
  pondLabel.position.set(-9, 3.2, 15);
  scene.add(pondLabel);

  // Kebun mini
  {
    const farm = new THREE.Group();
    add(farm, box(9, 0.2, 5.6), 0x6d4a34, 0, 0.1, 0, { cast: false });
    for (let r = 0; r < 3; r++) {
      add(farm, box(8.2, 0.35, 0.9), 0x8a5f40, 0, 0.3, -1.8 + r * 1.8, { cast: false });
      for (let i = 0; i < 8; i++) {
        const c = r === 1 ? 0xff7a8a : r === 2 ? 0xffc94d : 0x56b86d;
        add(farm, sph(0.38, 10, 8), c, -3.6 + i * 1.03, 0.75, -1.8 + r * 1.8);
      }
    }
    farm.position.set(11, 0, 17);
    scene.add(farm);
    bakeStatic(farm, scene);
    const lbl = labelSprite(t.decor.farm, t.decor.farmSub, 0.7);
    lbl.position.set(11, 3, 17);
    scene.add(lbl);
  }

  // Jarak titik ke ruas jalan terdekat
  function nearPath(x, z, margin) {
    for (const [ax, az, bx, bz] of pathSegs) {
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const u = clamp01(((x - ax) * dx + (z - az) * dz) / l2);
      if (Math.hypot(x - (ax + u * dx), z - (az + u * dz)) < margin) return true;
    }
    return false;
  }

  // Pohon (instanced)
  const zonePts = ZONE_DEFS.map((z) => [z.ix, z.iz, z.lx, z.lz]);
  const treePts = [];
  const farPts = [[0, 12], [-9, 15], [11, 17], [0, -14], [-20, 8], [20, 2], [-24, -14], [24, -16], [0, -30]];
  let guard = 0;
  while (treePts.length < 70 && guard++ < 4000) {
    const a = R() * Math.PI * 2;
    const d = 8 + R() * 29;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (Math.hypot(x, z) > 36.5) continue;
    if (z > 26) continue; // area di luar gerbang dibiarkan lapang agar kamera awal tidak tertutup
    const near = farPts.some(([px, pz]) => Math.hypot(x - px, z - pz) < 11) || zonePts.some(([ax, az]) => Math.hypot(x - ax, z - az) < 5.5);
    if (near) continue;
    if (nearPath(x, z, 3.4)) continue; // jangan menghalangi jalan setapak
    if (x > -26 && x < 26 && z > -22 && z < -6) continue;
    if (z < -24 && Math.abs(x) < 9) continue;
    if (treePts.some(([px, pz]) => Math.hypot(x - px, z - pz) < 3.4)) continue;
    treePts.push([x, z, 0.8 + R() * 0.7, R()]);
  }
  {
    const trunks = new THREE.InstancedMesh(cyl(0.28, 0.4, 2.2, 8), mat(COL.trunk), treePts.length);
    const crowns = new THREE.InstancedMesh(sph(1.9, 12, 9), mat(COL.leafA), treePts.length);
    const tops = new THREE.InstancedMesh(sph(1.3, 12, 9), mat(COL.leafB), treePts.length);
    const d = new THREE.Object3D();
    treePts.forEach(([x, z, s], i) => {
      d.rotation.set(0, 0, 0);
      d.scale.setScalar(s);
      d.position.set(x, 1.1 * s, z);
      d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix);
      d.position.set(x, 3.4 * s, z);
      d.updateMatrix();
      crowns.setMatrixAt(i, d.matrix);
      d.position.set(x + 0.2 * s, 5.0 * s, z);
      d.updateMatrix();
      tops.setMatrixAt(i, d.matrix);
      colliders.push({ type: 'c', x, z, r: 0.75 * s, h: 7.2 * s });
    });
    [trunks, crowns, tops].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    });
  }

  // Bunga (instanced, tanpa tabrakan)
  {
    const N = 160;
    const im = new THREE.InstancedMesh(sph(0.22, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), N);
    const d = new THREE.Object3D();
    const palette = [0xff7a8a, 0xffc94d, 0xffffff, 0xc59bff, 0xff9ab8].map((c) => new THREE.Color(c));
    let n = 0;
    guard = 0;
    while (n < N && guard++ < 5000) {
      const a = R() * Math.PI * 2;
      const dist = 4 + R() * 33;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      if (Math.abs(x) < 3.4 && z > -6 && z < 28) continue;
      if (x > -12 && x < 12 && z > -21 && z < -7) continue;
      if (Math.hypot(x + 9, z - 15) < 6.5) continue;
      d.position.set(x, 0.22, z);
      d.updateMatrix();
      im.setMatrixAt(n, d.matrix);
      im.setColorAt(n, palette[n % palette.length]);
      n++;
    }
    im.count = n;
    scene.add(im);
  }

  // Awan
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
  for (let i = 0; i < 9; i++) {
    // Satu awan = satu mesh gabungan (1 draw call)
    const parts = [];
    for (let k = 0; k < 4; k++) {
      const g = sph(2 + R() * 1.4, 10, 8);
      g.applyMatrix4(new THREE.Matrix4().makeScale(1, 0.62, 1));
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(k * 2.4 - 3, R() * 0.8, R() * 1.4));
      parts.push(g);
    }
    const c = new THREE.Mesh(mergeGeometries(parts, false), cloudMat);
    parts.forEach((g) => g.dispose());
    c.position.set(-90 + R() * 180, 26 + R() * 14, -70 + R() * 130);
    c.userData.v = 0.6 + R() * 0.8;
    scene.add(c);
    animated.clouds.push(c);
  }

  // Penanda zona (cincin di tanah + berlian melayang) dan label
  const zones = ZONE_DEFS.map((def, idx) => {
    const tx = t.zones[def.id];
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.7, 0.14, 10, 40),
      new THREE.MeshLambertMaterial({ color: 0xffc94d, emissive: 0xffb12e, emissiveIntensity: 0.7 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.16;
    grp.add(ring);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.6, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.45 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.1;
    grp.add(disc);
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42),
      new THREE.MeshLambertMaterial({ color: 0xffc94d, emissive: 0xffb12e, emissiveIntensity: 0.9 })
    );
    gem.position.y = 2.7;
    grp.add(gem);
    grp.position.set(def.ix, 0, def.iz);
    scene.add(grp);
    animated.markers.push({ grp, ring, gem, def });

    const label = labelSprite(tx.label, tx.sub || '', 1);
    const h = { yard: 4.6, about: 8.6, work: 9.8, education: 15.4, research: 15.6, skills: 8.2, contact: 6 }[def.id];
    label.position.set(def.lx, h, def.lz);
    if (def.id === 'yard') label.position.set(0, 6.4, 27.5);
    scene.add(label);

    return { ...def, index: idx, pos: new THREE.Vector3(def.ix, 0, def.iz) };
  });

  // Koordinat peta: untuk menggambar penanda di overlay
  const mapBounds = { min: -WORLD_RADIUS, max: WORLD_RADIUS };

  // Gabungkan semua bagian statis menjadi sedikit mesh (draw call minimal)
  flushStatic(scene);

  function update(time, dt, activeId) {
    for (const g of animated.gears) g.rotation.z += dt * 0.9;
    for (const f of animated.flags) f.rotation.y = Math.sin(time * 2.2) * 0.35;
    for (const c of animated.clouds) {
      c.position.x += c.userData.v * dt;
      if (c.position.x > 100) c.position.x = -100;
    }
    for (const f of animated.fish) {
      const { r, s, o } = f.userData;
      const a = time * s + o;
      f.position.x = Math.cos(a) * r;
      f.position.z = Math.sin(a) * r;
      f.rotation.y = -a;
    }
    for (const m of animated.markers) {
      const active = m.def.id === activeId;
      m.gem.position.y = 2.7 + Math.sin(time * 2 + m.def.ix) * 0.25;
      m.gem.rotation.y = time * 1.4;
      const pulse = 1 + Math.sin(time * 3) * (active ? 0.12 : 0.05);
      m.ring.scale.setScalar(active ? 1.15 * pulse : pulse);
      m.ring.material.emissiveIntensity = active ? 1.4 : 0.7;
    }
  }

  return { zones, colliders, sun, update, mapBounds };
}
