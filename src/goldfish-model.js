import * as THREE from 'three';

const FORWARD = new THREE.Vector3(0, 0, 1);
const REAR_JOINT = -0.12;
const TAIL_ROOT = -0.55;
let geometry;
let scales;

function paintedScales() {
  if (scales) return scales;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2ebe0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.lineWidth = 1.1;
  for (let row = -1; row < 19; row++) {
    const y = row * (256 / 18);
    // Fade the pattern near the face. Wrap the staggered columns at the belly seam.
    const intensity = Math.min(1, Math.max(0, row / 5));
    for (let col = -1; col <= 16; col++) {
      const x = col * 16 + (row % 2 ? 8 : 0);
      ctx.beginPath();
      ctx.moveTo(x - 8, y);
      ctx.quadraticCurveTo(x, y + 12, x + 8, y);
      ctx.strokeStyle = `rgba(124,72,41,${0.28 * intensity})`;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 5, y - 1.5);
      ctx.quadraticCurveTo(x, y + 4, x + 5, y - 1.5);
      ctx.strokeStyle = `rgba(255,255,243,${0.92 * intensity})`;
      ctx.stroke();
    }
  }
  scales = new THREE.CanvasTexture(canvas);
  scales.colorSpace = THREE.SRGBColorSpace;
  scales.wrapS = THREE.RepeatWrapping;
  scales.anisotropy = 4;
  return scales;
}

function bodyGeometry() {
  // Width and length describe a round head tapering continuously to the tail.
  const profile = [
    [0, -0.59], [0.072, -0.56], [0.087, -0.49], [0.117, -0.37],
    [0.196, -0.24], [0.260, -0.07], [0.268, 0.09], [0.237, 0.23],
    [0.191, 0.34], [0.137, 0.42], [0.071, 0.47], [0, 0.49],
  ];
  const curve = new THREE.CatmullRomCurve3(profile.map(([r, z]) => new THREE.Vector3(r, z, 0)));
  const samples = curve.getPoints(32).map(({ x, y }) => new THREE.Vector2(Math.max(0, x), y));
  const geo = new THREE.LatheGeometry(samples, 32).rotateX(Math.PI / 2).scale(1, 1.19, 1);
  const vertices = geo.attributes.position;
  const colors = [];
  const indices = [];
  const weights = [];
  const orange = new THREE.Color(0xf88924);
  const back = new THREE.Color(0xce4d12);
  const belly = new THREE.Color(0xffd889);
  const shade = new THREE.Color();
  for (let i = 0; i < vertices.count; i++) {
    const height = vertices.getY(i);
    const z = vertices.getZ(i);
    shade.copy(orange);
    if (height < 0) shade.lerp(belly, THREE.MathUtils.smoothstep(-height, 0.04, 0.28));
    else shade.lerp(back, THREE.MathUtils.smoothstep(height, 0.05, 0.32));
    colors.push(shade.r, shade.g, shade.b);
    const bend = THREE.MathUtils.smoothstep(-z, -REAR_JOINT, 0.55);
    indices.push(0, 1, 0, 0);
    weights.push(1 - bend, bend, 0, 0);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  return geo;
}

// A thin fan with a rippled trailing edge and painted rays along the fold.
function finGeometry(outline, base, spread) {
  const edge = new THREE.CatmullRomCurve3(outline.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const positions = [];
  const colors = [];
  const indices = [];
  const tip = new THREE.Color(0xffedbe);
  const root = new THREE.Color(0xf77f24);
  const shade = new THREE.Color();
  const span = 20;
  const rows = 7;
  for (let i = 0; i <= rows; i++) {
    const along = i / rows;
    for (let j = 0; j <= span; j++) {
      const across = j / span;
      const point = edge.getPoint(across);
      const ray = Math.cos(across * Math.PI * 22);
      positions.push(
        point.x * along + spread * Math.sin(along * Math.PI) + 0.027 * ray * along,
        base * (across - 0.5) * (1 - along) + point.y * along,
        point.z * along,
      );
      shade.copy(root).lerp(tip, Math.pow(along, 0.78))
        .multiplyScalar(0.90 + 0.10 * Math.abs(ray));
      colors.push(shade.r, shade.g, shade.b);
      if (i < rows && j < span) {
        const a = i * (span + 1) + j;
        indices.push(a, a + 1, a + span + 1, a + 1, a + span + 2, a + span + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function shapes() {
  return (geometry ??= {
    body: bodyGeometry(),
    eye: new THREE.SphereGeometry(1, 18, 12),
    mouth: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.052, -0.072, 0.467),
      new THREE.Vector3(0, -0.092, 0.479),
      new THREE.Vector3(0.052, -0.072, 0.467),
    ]), 12, 0.011, 6, false),
    tail: finGeometry([[0.05, 0.36, -0.39], [0.27, 0.23, -0.74], [0.34, 0.02, -0.61], [0.30, -0.25, -0.70], [0.08, -0.33, -0.41]], 0.13, 0.10),
    dorsal: finGeometry([[0, 0.08, 0.23], [0.025, 0.24, 0.07], [0.05, 0.224, -0.17], [0.045, 0.11, -0.35], [0.02, 0.026, -0.42]], 0.055, 0.005),
    pec: finGeometry([[0.11, 0.06, -0.02], [0.25, 0.025, -0.14], [0.22, -0.086, -0.30], [0.095, -0.13, -0.265], [0.03, -0.055, -0.11]], 0.055, 0.045),
  });
}

export function buildStorybookGoldfish() {
  const geo = shapes();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const front = new THREE.Bone();
  const rear = new THREE.Bone();
  rear.position.z = REAR_JOINT;
  front.add(rear);
  const coat = new THREE.MeshStandardMaterial({
    map: paintedScales(), vertexColors: true, roughness: 0.53, metalness: 0.02,
  });
  const mesh = new THREE.SkinnedMesh(geo.body, coat);
  mesh.add(front);
  mesh.bind(new THREE.Skeleton([front, rear]));
  mesh.frustumCulled = false;
  body.add(mesh);

  const finMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.62, side: THREE.DoubleSide,
    transparent: true, opacity: 0.86, depthWrite: false, forceSinglePass: true,
  });
  function addFin(shape, parent, x, y, z, mirror = false) {
    const fin = new THREE.Mesh(shape, finMat);
    fin.position.set(x, y, z);
    if (mirror) fin.scale.x = -1;
    fin.userData.skipShadow = true;
    parent.add(fin);
  }
  const tail = new THREE.Group();
  tail.position.z = TAIL_ROOT - REAR_JOINT;
  rear.add(tail);
  addFin(geo.tail, tail, 0, 0, 0);
  addFin(geo.tail, tail, 0, 0, 0, true);
  addFin(geo.dorsal, body, 0, 0.23, -0.01);
  const pecs = [-1, 1].map((side) => {
    const hinge = new THREE.Group();
    hinge.position.set(side * 0.19, -0.112, 0.17);
    body.add(hinge);
    addFin(geo.pec, hinge, 0, 0, 0, side < 0);
    return hinge;
  });

  const head = new THREE.Object3D();
  head.position.set(0, 0.213, 0.32);
  body.add(head);
  const cream = new THREE.MeshStandardMaterial({ color: 0xffedc2, roughness: 0.6 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x864511, roughness: 0.42 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x22140d, roughness: 0.32 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xfffcf0 });
  function eyePart(parent, material, x, y, z, w, h, depth) {
    const detail = new THREE.Mesh(geo.eye, material);
    detail.position.set(x, y, z);
    detail.scale.set(w, h, depth);
    detail.userData.skipShadow = true;
    parent.add(detail);
  }
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.183, 0.067, 0.31);
    eye.quaternion.setFromUnitVectors(FORWARD, new THREE.Vector3(side * 0.85, 0.12, 0.52).normalize());
    body.add(eye);
    eyePart(eye, cream, 0, 0, 0, 0.093, 0.117, 0.045);
    eyePart(eye, iris, -side * 0.018, 0.005, 0.034, 0.057, 0.074, 0.024);
    eyePart(eye, pupil, -side * 0.021, 0.008, 0.053, 0.041, 0.056, 0.014);
    eyePart(eye, shine, -0.023, 0.036, 0.065, 0.017, 0.019, 0.007);
    eyePart(eye, shine, 0.012, -0.015, 0.065, 0.008, 0.008, 0.005);
  }
  const smile = new THREE.Mesh(geo.mouth, new THREE.MeshStandardMaterial({ color: 0xa4491b, roughness: 0.8 }));
  smile.userData.skipShadow = true;
  body.add(smile);
  return { kind: 'fish', root, body, head, rear, tail, pecs, phase: Math.random() * 6 };
}
