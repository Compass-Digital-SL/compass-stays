// Kite Lane: tilt-shift miniature village, built from primitives (no downloaded models).
// Bundled with esbuild into assets/js/scene.min.js (see README).
import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Color, Vector3, Vector2,
  HemisphereLight, DirectionalLight, PointLight, AmbientLight, Group, Mesh, InstancedMesh, Object3D,
  BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, IcosahedronGeometry, DodecahedronGeometry,
  PlaneGeometry, BufferGeometry, BufferAttribute, Float32BufferAttribute, TubeGeometry, ExtrudeGeometry, Shape,
  CatmullRomCurve3, MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, PointsMaterial, Points,
  CanvasTexture, SRGBColorSpace, PCFSoftShadowMap, WebGLRenderTarget, HalfFloatType, LinearFilter,
  DoubleSide, MathUtils, Sprite, SpriteMaterial, Fog
} from 'three';

const DAY_BG = new Color('#BFD9EA');
const NIGHT_BG = new Color('#0A2B33');
const INK = '#0E4A55';
const STAMP = '#D2261C';

// Pin order = story order: bus stop, gate, your room, garden, kitchen, paddy walk, night sky.
export const PINS = [
  new Vector3(-15.5, 0, 9.2),
  new Vector3(-2.2, 0, 3.4),
  new Vector3(2.8, 0, -0.2),
  new Vector3(-6.4, 0, -4.6),
  new Vector3(6.6, 0, -5.0),
  new Vector3(12.6, 0, 3.6),
  new Vector3(-13.0, 1.3, -8.4)
];

// Waypoints the hopper walks through between pins (index i: from pin i-1 to pin i).
const LEGS = [
  null,
  [[-15.5, 9.2], [-12.4, 7.6], [-8.6, 5.6], [-5.0, 4.4], [-2.2, 3.4]],
  [[-2.2, 3.4], [-0.6, 2.6], [1.6, 1.4], [2.8, -0.2]],
  [[2.8, -0.2], [0.4, -1.8], [-3.0, -3.2], [-6.4, -4.6]],
  [[-6.4, -4.6], [-2.6, -5.8], [2.4, -6.2], [6.6, -5.0]],
  [[6.6, -5.0], [8.8, -2.6], [10.6, 0.4], [12.6, 3.6]],
  [[12.6, 3.6], [6.0, 1.0], [-2.0, -3.0], [-8.0, -6.6], [-13.0, -8.4]]
];

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function grassTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#7FB069';
  g.fillRect(0, 0, 512, 512);
  const r = rand(7);
  for (let i = 0; i < 2600; i++) {
    const x = r() * 512, y = r() * 512, s = 1 + r() * 3;
    const l = 40 + r() * 18;
    g.fillStyle = `hsla(${92 + r() * 22}, ${38 + r() * 16}%, ${l}%, ${0.35 + r() * 0.4})`;
    g.fillRect(x, y, s, s);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = 1000; // RepeatWrapping
  t.repeat.set(5, 4);
  return t;
}

function labelTexture(text, fill, ink) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = fill;
  g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#FFFFFF'; g.stroke();
  g.fillStyle = ink;
  g.font = '72px Caprasimo, Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 64, 70);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// A flat strip that follows a curve, for the road, the canal and the dashed path.
function ribbon(points, width, y = 0.02) {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, y, z)));
  const n = 160, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), d = curve.getTangentAt(t);
    const nx = -d.z, nz = d.x, l = Math.hypot(nx, nz) || 1;
    pos.push(p.x + (nx / l) * width / 2, y, p.z + (nz / l) * width / 2);
    pos.push(p.x - (nx / l) * width / 2, y, p.z - (nz / l) * width / 2);
    uv.push(t * curve.getLength() / 2, 0, t * curve.getLength() / 2, 1);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, curve };
}

function house(w, d, h, wall, roof) {
  const g = new Group();
  const body = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color: wall, roughness: 0.9 }));
  body.position.y = h / 2; body.castShadow = body.receiveShadow = true;
  const s = new Shape();
  s.moveTo(-w / 2 - 0.25, 0); s.lineTo(0, h * 0.62); s.lineTo(w / 2 + 0.25, 0); s.lineTo(-w / 2 - 0.25, 0);
  const rg = new ExtrudeGeometry(s, { depth: d + 0.5, bevelEnabled: false });
  rg.translate(0, 0, -(d + 0.5) / 2);
  const r = new Mesh(rg, new MeshStandardMaterial({ color: roof, roughness: 0.8 }));
  r.position.y = h; r.castShadow = true;
  g.add(body, r);
  return g;
}

function palm(r) {
  const g = new Group();
  const lean = (r() - 0.5) * 0.9, h = 2.6 + r() * 1.4;
  const pts = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new Vector3(lean * t * t * 1.6, t * h, 0)); }
  const trunk = new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), 12, 0.09, 6), new MeshStandardMaterial({ color: '#8A6A4A', roughness: 1 }));
  trunk.castShadow = true;
  g.add(trunk);
  const top = pts[pts.length - 1];
  const frondMat = new MeshStandardMaterial({ color: '#3E7D3A', roughness: 0.8, side: DoubleSide });
  for (let i = 0; i < 8; i++) {
    const f = new Mesh(new ConeGeometry(0.22, 1.7, 4, 1, true), frondMat);
    f.scale.set(1, 1, 0.25);
    f.position.copy(top);
    const a = (i / 8) * Math.PI * 2;
    f.rotation.set(0, a, 0);
    f.rotateZ(-Math.PI / 2 - 0.35);
    f.translateY(0.8);
    f.castShadow = true;
    g.add(f);
  }
  return g;
}

export function createScene(canvas, opts = {}) {
  const small = Math.min(innerWidth, innerHeight) < 700;
  const renderer = new WebGLRenderer({ canvas, antialias: !small, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  scene.background = DAY_BG.clone();
  scene.fog = new Fog(DAY_BG.clone(), 60, 140);
  const camera = new PerspectiveCamera(24, 1, 1, 300);

  const hemi = new HemisphereLight('#E6F2FA', '#5C7A4A', 1.3);
  const sun = new DirectionalLight('#FFF4E0', 2.6);
  sun.position.set(-18, 30, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 1, far: 90 });
  sun.shadow.bias = -0.0005;
  const amb = new AmbientLight('#BFD9EA', 0.25);
  scene.add(hemi, sun, amb);

  const world = new Group();
  scene.add(world);

  // The board: a slab of earth with a grass top, like a model-railway tile.
  const BW = 42, BD = 30;
  const earth = new Mesh(new BoxGeometry(BW, 2.4, BD), [
    new MeshStandardMaterial({ color: '#8C5E3C', roughness: 1 }), new MeshStandardMaterial({ color: '#8C5E3C', roughness: 1 }),
    new MeshStandardMaterial({ map: grassTexture(), roughness: 1 }), new MeshStandardMaterial({ color: '#6B4429' }),
    new MeshStandardMaterial({ color: '#9A6B47', roughness: 1 }), new MeshStandardMaterial({ color: '#9A6B47', roughness: 1 })
  ]);
  earth.position.y = -1.2; earth.receiveShadow = true;
  world.add(earth);

  // Road from the bus stop to the gate, then a lane past the house.
  const road = ribbon([[-21, 11], [-15.5, 9.6], [-10, 6.6], [-5, 4.8], [-1, 4.2], [4, 4.6], [10, 7.4], [16, 10.4], [21, 12]], 1.7, 0.02);
  const roadMesh = new Mesh(road.geo, new MeshStandardMaterial({ color: '#D9C9A3', roughness: 1 }));
  roadMesh.receiveShadow = true;
  world.add(roadMesh);

  // Irrigation canal along the paddy.
  const canal = ribbon([[7.5, -14.9], [8.2, -8], [9.4, -2], [9.0, 4], [8.0, 9], [7.0, 14.9]], 0.9, 0.03);
  const canalMesh = new Mesh(canal.geo, new MeshStandardMaterial({ color: '#5EA9C4', roughness: 0.25, metalness: 0.1 }));
  world.add(canalMesh);

  // Paddy: instanced plots east of the canal, two greens and a gold, with bunds between.
  const plots = [];
  for (let x = 10.4; x < 20.5; x += 2.1) for (let z = -13.5; z < 14; z += 2.1) {
    if (Math.abs(z - (9.4 + (x - 10) * 0.25)) < 1.2) continue; // leave the road clear
    plots.push([x, z]);
  }
  const plotGeo = new BoxGeometry(1.86, 0.22, 1.86);
  const plotMesh = new InstancedMesh(plotGeo, new MeshStandardMaterial({ roughness: 0.9 }), plots.length);
  const dummy = new Object3D();
  const pr = rand(21);
  const plotColours = ['#8CC63F', '#6FAF3A', '#B9CF57', '#D9C35A'].map((c) => new Color(c));
  plots.forEach(([x, z], i) => {
    dummy.position.set(x, 0.08, z);
    dummy.scale.set(1, 0.6 + pr() * 0.8, 1);
    dummy.updateMatrix();
    plotMesh.setMatrixAt(i, dummy.matrix);
    plotMesh.setColorAt(i, plotColours[Math.floor(pr() * (pr() < 0.8 ? 2 : 4))]);
  });
  plotMesh.receiveShadow = true;
  world.add(plotMesh);

  // Village houses scattered along the road.
  const vr = rand(4);
  const walls = ['#F2EFE6', '#E9D8B5', '#D7E6EC', '#F1D5C6', '#E2E6C9'];
  [[-18, 4.5], [-13, 13], [-9, 10], [-17, -2], [-11, 2.6], [-4, 10.4], [2.4, 9.6], [-19, -10]].forEach(([x, z]) => {
    const h = house(1.6 + vr() * 0.8, 1.4 + vr() * 0.6, 0.9 + vr() * 0.3, walls[Math.floor(vr() * walls.length)], '#B5532F');
    h.position.set(x, 0, z); h.rotation.y = (vr() - 0.5) * 0.8;
    world.add(h);
  });

  // The host house: wider, with a verandah, lit windows at night.
  const host = new Group();
  const main = house(5.2, 3.0, 1.5, '#F4F1EA', '#A8462A');
  host.add(main);
  const verandah = new Mesh(new BoxGeometry(5.4, 0.12, 1.4), new MeshStandardMaterial({ color: '#C9B48E' }));
  verandah.position.set(0, 0.06, 2.1); verandah.receiveShadow = true;
  host.add(verandah);
  const roofV = new Mesh(new BoxGeometry(5.6, 0.1, 1.6), new MeshStandardMaterial({ color: '#A8462A' }));
  roofV.position.set(0, 1.35, 2.15); roofV.rotation.x = 0.18; roofV.castShadow = true;
  host.add(roofV);
  const pillarMat = new MeshStandardMaterial({ color: '#FFFFFF' });
  for (let i = 0; i < 4; i++) {
    const p = new Mesh(new CylinderGeometry(0.07, 0.07, 1.3, 8), pillarMat);
    p.position.set(-2.4 + i * 1.6, 0.65, 2.75); p.castShadow = true; host.add(p);
  }
  const windowMat = new MeshStandardMaterial({ color: '#2C5560', emissive: new Color('#FFC46B'), emissiveIntensity: 0 });
  [[-1.6, 1.51], [0.0, 1.51], [1.6, 1.51]].forEach(([x, z]) => {
    const w = new Mesh(new PlaneGeometry(0.6, 0.55), windowMat);
    w.position.set(x, 0.78, z); host.add(w);
  });
  const sideWin = new Mesh(new PlaneGeometry(0.6, 0.55), windowMat);
  sideWin.position.set(2.61, 0.78, 0); sideWin.rotation.y = Math.PI / 2; host.add(sideWin);
  host.position.set(1.2, 0, -0.6);
  world.add(host);
  const houseLamp = new PointLight('#FFC46B', 0, 9, 2);
  houseLamp.position.set(1.2, 1.2, 2.4);
  world.add(houseLamp);

  // Gate posts and a low wall where the lane meets the road.
  const gateMat = new MeshStandardMaterial({ color: '#E7E2D6' });
  [[-2.9, 3.0], [-1.5, 3.0]].forEach(([x, z]) => {
    const post = new Mesh(new BoxGeometry(0.28, 0.7, 0.28), gateMat);
    post.position.set(x, 0.35, z); post.castShadow = true; world.add(post);
  });
  const wall = new Mesh(new BoxGeometry(6.4, 0.32, 0.18), gateMat);
  wall.position.set(-6.2, 0.16, 3.0); wall.castShadow = true; world.add(wall);
  const wall2 = new Mesh(new BoxGeometry(6.0, 0.32, 0.18), gateMat);
  wall2.position.set(1.6, 0.16, 3.0); wall2.castShadow = true; world.add(wall2);

  // Kitchen hut with a thatched roof and smoke.
  const hut = new Group();
  const hutBody = new Mesh(new BoxGeometry(2.0, 0.9, 1.6), new MeshStandardMaterial({ color: '#D8B98C', roughness: 1 }));
  hutBody.position.y = 0.45; hutBody.castShadow = hutBody.receiveShadow = true;
  const thatch = new Mesh(new ConeGeometry(1.75, 1.1, 4), new MeshStandardMaterial({ color: '#B8924C', roughness: 1 }));
  thatch.position.y = 1.45; thatch.rotation.y = Math.PI / 4; thatch.scale.set(1.15, 1, 0.95); thatch.castShadow = true;
  hut.add(hutBody, thatch);
  hut.position.set(6.6, 0, -6.6);
  world.add(hut);
  const smokeMat = new MeshStandardMaterial({ color: '#F4F6F7', transparent: true, opacity: 0.7, roughness: 1 });
  const smoke = [];
  for (let i = 0; i < 7; i++) {
    const s = new Mesh(new IcosahedronGeometry(0.22, 1), smokeMat.clone());
    s.userData.o = i / 7; world.add(s); smoke.push(s);
  }

  // Garden: coconut palms, a jak tree, a well, a hammock.
  const gr = rand(9);
  [[-8, -3.2], [-5.2, -6.6], [-9.6, -6.0], [-3.8, -2.6], [-12, 4.8], [-16, 6.8], [4.8, 7.2], [-20, 0], [5.4, -10.6], [-1.0, -10.2], [-7.0, 7.6]].forEach(([x, z]) => {
    const p = palm(gr); p.position.set(x, 0, z); world.add(p);
  });
  const leaf = new MeshStandardMaterial({ color: '#2F6B34', roughness: 0.9, flatShading: true });
  const trunkMat = new MeshStandardMaterial({ color: '#6E5038' });
  const treeSpots = [];
  const tr = rand(33);
  for (let i = 0; i < 46; i++) {
    const x = -20 + tr() * 27, z = -14 + tr() * 28;
    if (Math.abs(z - 4.6) < 2 || (x > -4 && x < 8 && z > -3 && z < 3)) continue;
    if (Math.hypot(x + 6.4, z + 4.6) < 2 || Math.hypot(x + 13, z + 8.4) < 2.2) continue;
    treeSpots.push([x, z, 0.6 + tr() * 0.7]);
  }
  treeSpots.push([-6.6, -2.4, 1.2]);
  const canopy = new InstancedMesh(new IcosahedronGeometry(1, 0), leaf, treeSpots.length);
  const stems = new InstancedMesh(new CylinderGeometry(0.08, 0.12, 1, 6), trunkMat, treeSpots.length);
  treeSpots.forEach(([x, z, s], i) => {
    dummy.position.set(x, 0.5 * s, z); dummy.scale.set(s, s, s); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 1.25 * s, z); dummy.scale.set(s, s * 0.9, s); dummy.rotation.set(tr(), tr(), 0); dummy.updateMatrix();
    canopy.setMatrixAt(i, dummy.matrix);
  });
  canopy.castShadow = stems.castShadow = true;
  world.add(canopy, stems);
  const well = new Mesh(new CylinderGeometry(0.45, 0.45, 0.45, 16, 1, true), new MeshStandardMaterial({ color: '#CFC8BA', side: DoubleSide }));
  well.position.set(-4.6, 0.22, -5.4); well.castShadow = true; world.add(well);

  // Bus stop shelter and the bus.
  const shelter = new Group();
  const sRoof = new Mesh(new BoxGeometry(1.6, 0.08, 0.9), new MeshStandardMaterial({ color: INK }));
  sRoof.position.y = 1.05;
  const sBack = new Mesh(new BoxGeometry(1.6, 1.0, 0.08), new MeshStandardMaterial({ color: '#E8E4DA' }));
  sBack.position.set(0, 0.5, -0.4);
  shelter.add(sRoof, sBack);
  shelter.traverse((o) => { o.castShadow = true; });
  shelter.position.set(-16.6, 0, 8.0); shelter.rotation.y = 0.28;
  world.add(shelter);
  const bus = new Group();
  const busBody = new Mesh(new BoxGeometry(3.6, 1.15, 1.1), new MeshStandardMaterial({ color: '#4E9CC4', roughness: 0.5 }));
  busBody.position.y = 0.78;
  const busWin = new Mesh(new BoxGeometry(3.62, 0.34, 1.12), new MeshStandardMaterial({ color: '#173A45', roughness: 0.2 }));
  busWin.position.y = 1.0;
  const busStripe = new Mesh(new BoxGeometry(3.62, 0.1, 1.12), new MeshStandardMaterial({ color: '#F2F2F2' }));
  busStripe.position.y = 0.62;
  bus.add(busBody, busWin, busStripe);
  const wheelGeo = new CylinderGeometry(0.22, 0.22, 0.14, 12);
  const wheelMat = new MeshStandardMaterial({ color: '#222' });
  [[-1.1, 0.5], [1.1, 0.5], [-1.1, -0.5], [1.1, -0.5]].forEach(([x, z]) => {
    const w = new Mesh(wheelGeo, wheelMat); w.rotation.x = Math.PI / 2; w.position.set(x, 0.22, z); bus.add(w);
  });
  bus.traverse((o) => { o.castShadow = true; });
  world.add(bus);
  const busStart = road.curve.getPointAt(0.0), busEnd = road.curve.getPointAt(0.115);

  // The rock behind the house, where we watch the stars.
  const rock = new Mesh(new DodecahedronGeometry(2.2, 0), new MeshStandardMaterial({ color: '#8E9590', roughness: 1, flatShading: true }));
  rock.scale.set(1.3, 0.6, 1.0); rock.position.set(-13, 0.2, -8.6); rock.castShadow = rock.receiveShadow = true;
  world.add(rock);

  // A red kite over the paddy, the brand's namesake.
  const kiteShape = new Shape();
  kiteShape.moveTo(0, 0.7); kiteShape.lineTo(0.45, 0); kiteShape.lineTo(0, -0.9); kiteShape.lineTo(-0.45, 0); kiteShape.lineTo(0, 0.7);
  const kite = new Mesh(new ExtrudeGeometry(kiteShape, { depth: 0.02, bevelEnabled: false }), new MeshStandardMaterial({ color: STAMP, side: DoubleSide }));
  kite.castShadow = true;
  world.add(kite);
  const stringGeo = new BufferGeometry();
  const stringPos = new Float32Array(24 * 3);
  stringGeo.setAttribute('position', new BufferAttribute(stringPos, 3));
  const kiteString = new Points(stringGeo, new PointsMaterial({ color: '#FFFFFF', size: 0.07 }));
  world.add(kiteString);

  // Dashed walking route and the pins.
  const dashMat = new MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.85 });
  const dashGeo = new BoxGeometry(0.34, 0.03, 0.12);
  const routePts = [];
  for (let i = 1; i < LEGS.length; i++) {
    const c = new CatmullRomCurve3(LEGS[i].map(([x, z]) => new Vector3(x, 0.07, z)));
    const len = c.getLength(), n = Math.floor(len / 0.7);
    for (let k = 0; k < n; k++) {
      const t = k / n, p = c.getPointAt(t), d = c.getTangentAt(t);
      routePts.push({ p, a: Math.atan2(-d.z, d.x), leg: i, t });
    }
  }
  const dashes = new InstancedMesh(dashGeo, dashMat, routePts.length);
  routePts.forEach(({ p, a }, i) => {
    dummy.position.copy(p); dummy.rotation.set(0, a, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  });
  world.add(dashes);

  const legCurves = LEGS.map((leg) => leg && new CatmullRomCurve3(leg.map(([x, z]) => new Vector3(x, 0, z))));

  const pinGroup = new Group();
  world.add(pinGroup);
  const pins = PINS.map((pos, i) => {
    const g = new Group();
    const headMat = new MeshStandardMaterial({ color: INK, roughness: 0.35, metalness: 0.1 });
    const head = new Mesh(new SphereGeometry(0.36, 24, 16), headMat);
    head.position.y = 1.5;
    const needle = new Mesh(new ConeGeometry(0.14, 1.3, 12), new MeshStandardMaterial({ color: '#E8EEF0', metalness: 0.6, roughness: 0.3 }));
    needle.rotation.x = Math.PI; needle.position.y = 0.65;
    const label = new Sprite(new SpriteMaterial({ map: labelTexture(String(i + 1), '#FFFFFF', INK), depthTest: false }));
    label.scale.set(0.9, 0.9, 0.9); label.position.y = 2.35;
    head.castShadow = needle.castShadow = true;
    g.add(head, needle, label);
    g.position.copy(pos);
    g.userData = { head, headMat, label, i };
    pinGroup.add(g);
    return g;
  });

  // The hopper: you, a small walker in deep teal with a red cap.
  const hopper = new Group();
  const hBody = new Mesh(new CylinderGeometry(0.16, 0.22, 0.55, 12), new MeshStandardMaterial({ color: INK }));
  hBody.position.y = 0.3;
  const hHead = new Mesh(new SphereGeometry(0.15, 16, 12), new MeshStandardMaterial({ color: '#C98E64' }));
  hHead.position.y = 0.7;
  const hCap = new Mesh(new SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new MeshStandardMaterial({ color: STAMP }));
  hCap.position.y = 0.74;
  hopper.add(hBody, hHead, hCap);
  hopper.traverse((o) => { o.castShadow = true; });
  world.add(hopper);

  // Night: stars above the board and fireflies over the paddy.
  const starGeo = new BufferGeometry();
  const sp = new Float32Array(900 * 3), sr = rand(55);
  for (let i = 0; i < 900; i++) {
    const th = sr() * Math.PI * 2, ph = sr() * 1.2;
    const r = 120;
    sp.set([Math.cos(th) * Math.sin(ph) * r, Math.cos(ph) * r * 0.6 + 10, Math.sin(th) * Math.sin(ph) * r], i * 3);
  }
  starGeo.setAttribute('position', new BufferAttribute(sp, 3));
  const starMat = new PointsMaterial({ color: '#FFFFFF', size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new Points(starGeo, starMat);
  scene.add(stars);
  const flyGeo = new BufferGeometry();
  const fp = new Float32Array(80 * 3), fr = rand(77);
  const flyBase = [];
  for (let i = 0; i < 80; i++) { const b = [10 + fr() * 10, 0.4 + fr() * 1.2, -12 + fr() * 24, fr() * 6.28]; flyBase.push(b); }
  flyGeo.setAttribute('position', new BufferAttribute(fp, 3));
  const flyMat = new PointsMaterial({ color: '#FFE38A', size: 0.16, transparent: true, opacity: 0, depthWrite: false });
  const flies = new Points(flyGeo, flyMat);
  world.add(flies);

  // Tilt-shift: render to a target, then blur away from a horizontal focus band.
  const rt = new WebGLRenderTarget(2, 2, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples: small ? 0 : 4 });
  const post = new Scene();
  const postCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postMat = new ShaderMaterial({
    uniforms: {
      tDiffuse: { value: rt.texture }, uRes: { value: new Vector2(1, 1) },
      uFocus: { value: 0.48 }, uBand: { value: 0.16 }, uAmount: { value: 1 }, uSat: { value: 1.12 }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uFocus, uBand, uAmount, uSat;
      varying vec2 vUv;
      void main(){
        float d = max(abs(vUv.y - uFocus) - uBand, 0.0);
        float r = clamp(d * 2.4, 0.0, 1.0) * 9.0 * uAmount;
        vec4 c = vec4(0.0); float w = 0.0;
        for (int i = 0; i < 16; i++) {
          float a = float(i) * 2.39996;
          float rr = sqrt(float(i) / 16.0) * r;
          vec2 o = vec2(cos(a), sin(a)) * rr / uRes;
          c += texture2D(tDiffuse, vUv + o); w += 1.0;
        }
        c /= w;
        vec3 col = c.rgb;
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uSat);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  });
  post.add(new Mesh(new PlaneGeometry(2, 2), postMat));
  rt.texture.colorSpace = SRGBColorSpace;

  // Camera stops: an overview, then one framing per pin.
  const OVER = { target: new Vector3(0, 0, 0.5), dist: 62, theta: -0.18, phi: 0.92 };
  const STOPS = PINS.map((p, i) => ({
    target: p.clone().add(new Vector3(0, 0.8, 0)),
    dist: [26, 22, 20, 22, 21, 26, 32][i],
    theta: [-0.55, -0.25, 0.35, -0.6, 0.55, 0.75, -0.2][i],
    phi: [0.78, 0.72, 0.7, 0.8, 0.74, 0.8, 0.5][i]
  }));

  const state = { chapter: 0, travel: 0, night: 0, pointer: new Vector2(), drag: 0 };
  let w = 1, h = 1;

  function camAt(a, b, t, out) {
    const tt = t * t * (3 - 2 * t);
    const target = a.target.clone().lerp(b.target, tt);
    const dist = MathUtils.lerp(a.dist, b.dist, tt) + Math.sin(tt * Math.PI) * 10;
    const theta = MathUtils.lerp(a.theta, b.theta, tt) + state.pointer.x * 0.08 + state.drag;
    const phi = MathUtils.lerp(a.phi, b.phi, tt) - state.pointer.y * 0.04;
    out.position.set(
      target.x + dist * Math.sin(phi) * Math.sin(theta),
      target.y + dist * Math.cos(phi),
      target.z + dist * Math.sin(phi) * Math.cos(theta)
    );
    out.lookAt(target);
  }

  function hopperAt(chapter, travel) {
    if (chapter === 0) return { p: PINS[0].clone().add(new Vector3(-1.2, 0, 1)), hop: 0 };
    const c = legCurves[chapter];
    const t = MathUtils.clamp(travel, 0, 1);
    const p = c.getPointAt(t);
    const steps = Math.max(4, Math.round(c.getLength() / 1.4));
    const hop = Math.abs(Math.sin(t * steps * Math.PI)) * 0.5 * (t < 1 ? 1 : 0);
    return { p, hop, dir: c.getTangentAt(Math.min(t, 0.999)) };
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    const pr = renderer.getPixelRatio();
    rt.setSize(Math.floor(w * pr), Math.floor(h * pr));
    postMat.uniforms.uRes.value.set(w * pr, h * pr);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 34 : 24;
    camera.updateProjectionMatrix();
  }

  const clock = { t0: performance.now(), last: performance.now() };
  function render() {
    const now = performance.now();
    const time = (now - clock.t0) / 1000;
    const { chapter, travel, night } = state;

    // Camera between the previous stop and this one.
    const from = chapter <= 1 ? OVER : STOPS[chapter - 2];
    const to = chapter === 0 ? OVER : STOPS[chapter - 1];
    if (chapter === 0) {
      const o = { ...OVER, theta: OVER.theta + Math.sin(time * 0.12) * 0.12 };
      camAt(o, o, 0, camera);
    } else {
      camAt(from, to, MathUtils.clamp(travel, 0, 1), camera);
    }

    // Pins: active one red and lifted.
    pins.forEach((g, i) => {
      const active = chapter > 0 && i === chapter - 1;
      const done = chapter > 0 && i < chapter - 1;
      g.userData.headMat.color.set(active ? STAMP : done ? '#5E8C95' : INK);
      g.userData.head.position.y = 1.5 + (active ? 0.25 + Math.sin(time * 3) * 0.08 : 0);
      g.userData.label.position.y = g.userData.head.position.y + 0.85;
    });

    // Hopper along the route.
    const hp = hopperAt(chapter, travel);
    hopper.position.set(hp.p.x, (hp.p.y || 0) + hp.hop, hp.p.z);
    if (hp.dir) hopper.rotation.y = Math.atan2(hp.dir.x, hp.dir.z);
    if (chapter === 7) hopper.position.y += 1.3 * MathUtils.clamp(travel * 1.4 - 0.4, 0, 1);

    // Bus pulls in during the hero and first chapter.
    const busT = chapter === 0 ? 0.35 + Math.sin(time * 0.3) * 0.05 : 1;
    const bp = busStart.clone().lerp(busEnd, busT);
    bus.position.set(bp.x, 0, bp.z);
    const bd = road.curve.getTangentAt(0.06);
    bus.rotation.y = Math.atan2(-bd.z, bd.x);

    // Smoke rises from the kitchen.
    smoke.forEach((s) => {
      const k = (time * 0.18 + s.userData.o) % 1;
      s.position.set(7.2 + Math.sin(k * 6 + s.userData.o * 9) * 0.25 + k * 0.8, 1.7 + k * 3.2, -6.8 - k * 0.6);
      s.scale.setScalar(0.6 + k * 1.6);
      s.material.opacity = 0.65 * (1 - k) * (1 - night * 0.6);
    });

    // Kite bobs on the wind.
    const kp = new Vector3(14 + Math.sin(time * 0.5) * 0.8, 7.5 + Math.sin(time * 0.9) * 0.5, -2 + Math.cos(time * 0.4) * 0.6);
    kite.position.copy(kp);
    kite.rotation.set(-0.5 + Math.sin(time * 1.3) * 0.12, 0.6, Math.sin(time * 0.9) * 0.2);
    const anchor = new Vector3(12.6, 0.2, 5.2);
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      const sag = Math.sin(t * Math.PI) * 1.2;
      stringPos.set([MathUtils.lerp(anchor.x, kp.x, t), MathUtils.lerp(anchor.y, kp.y - 0.8, t) - sag, MathUtils.lerp(anchor.z, kp.z, t)], i * 3);
    }
    stringGeo.attributes.position.needsUpdate = true;
    kite.visible = kiteString.visible = night < 0.7;

    // Day to night.
    scene.background.copy(DAY_BG).lerp(NIGHT_BG, night);
    scene.fog.color.copy(scene.background);
    hemi.intensity = MathUtils.lerp(1.3, 0.22, night);
    sun.intensity = MathUtils.lerp(2.6, 0.18, night);
    sun.color.set('#FFF4E0').lerp(new Color('#9DB8FF'), night);
    amb.intensity = MathUtils.lerp(0.25, 0.12, night);
    windowMat.emissiveIntensity = night * 2.2;
    houseLamp.intensity = night * 14;
    starMat.opacity = MathUtils.clamp(night * 1.4 - 0.3, 0, 1);
    flyMat.opacity = MathUtils.clamp(night * 1.6 - 0.5, 0, 1);
    flyBase.forEach(([x, y, z, o], i) => {
      fp.set([x + Math.sin(time * 0.7 + o) * 0.6, y + Math.sin(time * 1.3 + o * 2) * 0.3, z + Math.cos(time * 0.6 + o) * 0.6], i * 3);
    });
    flyGeo.attributes.position.needsUpdate = true;
    postMat.uniforms.uSat.value = MathUtils.lerp(1.12, 0.95, night);
    postMat.uniforms.uFocus.value = chapter === 0 ? 0.5 : 0.46;

    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(post, postCam);
  }

  let running = false, raf = 0;
  function loop() { if (!running) return; render(); raf = requestAnimationFrame(loop); }
  function start() { if (running) return; running = true; raf = requestAnimationFrame(loop); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  const v = new Vector3();
  function projectPin(i) {
    v.copy(PINS[i]).add(new Vector3(0, 1.5, 0)).project(camera);
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 };
  }

  function setState(s) { Object.assign(state, s); }
  function dispose() {
    stop();
    renderer.dispose(); rt.dispose();
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  resize();
  render();
  return { start, stop, resize, setState, projectPin, render, dispose, canvas, pinCount: PINS.length, camera, scene };
}
