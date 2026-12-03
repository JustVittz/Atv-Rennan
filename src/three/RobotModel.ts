import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createRobotMaterials } from './RobotMaterials';
import type { ArmRig, RobotRig } from './RobotMotion';

type TrackResource = <T extends { dispose(): void }>(resource: T) => T;
const SIDES = [-1, 1] as const;
const HALF_PI = Math.PI / 2;
const SKULL_RADIUS = new THREE.Vector3(0.285, 0.2793, 0.27075);
const TORSO_PROFILE: [number, number][] = [
  [0.269, -0.116], [0.278, -0.111], [0.285, -0.07], [0.292, 0.02],
  [0.286, 0.11], [0.268, 0.185], [0.235, 0.245], [0.185, 0.295], [0.12, 0.33], [0.045, 0.35],
];

function mesh<M extends THREE.Material>(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: M,
  x: number,
  y: number,
  z: number,
) {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function solid<M extends THREE.Material>(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: M,
  x: number,
  y: number,
  z: number,
) {
  const part = mesh(parent, geometry, material, x, y, z);
  part.castShadow = true;
  part.receiveShadow = true;
  return part;
}

function opticSurface(width: number, height: number, offset: number) {
  // Project an oval onto the skull ellipsoid so the gasket and lens share its curvature.
  const geometry = new THREE.SphereGeometry(1, 48, 12, 0, Math.PI * 2, 0, HALF_PI);
  geometry.rotateX(HALF_PI);
  const positions = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  const radius = SKULL_RADIUS.clone().addScalar(offset);
  const normal = new THREE.Vector3();
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i) * width;
    const y = positions.getY(i) * height;
    const z = Math.sqrt(1 - x * x - y * y);
    positions.setXYZ(i, radius.x * x, radius.y * y, radius.z * z);
    normal.set(x / radius.x, y / radius.y, z / radius.z).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return geometry;
}

function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D indisponível para os emissores do robô.');
  const falloff = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  falloff.addColorStop(0, 'rgba(255,255,255,0.96)');
  falloff.addColorStop(0.30, 'rgba(255,255,255,0.62)');
  falloff.addColorStop(0.63, 'rgba(255,255,255,0.15)');
  falloff.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = falloff;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function fasteners(radius: number, height: number, count: number) {
  const parts = Array.from({ length: count }, (_, index) => {
    const angle = (index + 0.5) * Math.PI * 2 / count;
    return new THREE.CylinderGeometry(0.0052, 0.0052, 0.004, 6)
      .rotateX(HALF_PI)
      .translate(radius * Math.cos(angle), radius * Math.sin(angle), height);
  });
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

function chestVents(width: number, height: number, inset: number) {
  const slots: THREE.BufferGeometry[] = [];
  for (const side of SIDES) {
    for (let row = 0; row < 3; row += 1) {
      const geometry = new RoundedBoxGeometry(width - row * 0.004, height, 0.004, 1, 0.002)
        .rotateZ(side * 0.13)
        .translate(side * (0.151 - row * 0.004), 0.128 + row * 0.021, 0);
      const positions = geometry.attributes.position;
      for (let i = 0; i < positions.count; i += 1) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const next = TORSO_PROFILE.findIndex(([, pointHeight]) => pointHeight >= y);
        const [lowerRadius, lowerHeight] = TORSO_PROFILE[next - 1];
        const [upperRadius, upperHeight] = TORSO_PROFILE[next];
        const radius = THREE.MathUtils.lerp(lowerRadius, upperRadius, (y - lowerHeight) / (upperHeight - lowerHeight));
        positions.setZ(i, Math.sqrt(radius * radius - x * x) + positions.getZ(i) + inset);
      }
      geometry.computeVertexNormals();
      slots.push(geometry);
    }
  }
  const geometry = mergeGeometries(slots);
  slots.forEach((slot) => slot.dispose());
  return geometry;
}

export function createRobotModel(track: TrackResource) {
  const materials = createRobotMaterials(track);
  const { paint, secondaryPaint, trimPaint, anodized, steel, frame, rubber, visor, eye, brow, core, indicator } = materials;
  const emitters: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  const occluders: THREE.Mesh[] = [];

  const root = new THREE.Group();
  root.name = 'Prof. Byte';
  root.position.z = -0.06;
  const body = new THREE.Group();
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = 0.7;
  body.add(hips);
  const torso = new THREE.Group();
  hips.add(torso);

  const lathe = (profile: [number, number][]) => track(new THREE.LatheGeometry(
    profile.map(([radius, height]) => new THREE.Vector2(radius, height)), 48,
  ));
  const shell = solid(torso, lathe(TORSO_PROFILE), paint, 0, 0, 0);
  const base = solid(torso, lathe([
    [0.015, -0.3], [0.09, -0.295], [0.16, -0.272], [0.222, -0.228],
    [0.263, -0.16], [0.274, -0.125], [0.266, -0.119],
  ]), trimPaint, 0, 0, 0);
  mesh(torso, lathe([[0.269, -0.13], [0.272, -0.111]]), rubber, 0, 0, 0);
  occluders.push(shell, base);
  mesh(torso, track(chestVents(0.057, 0.012, 0.002)), trimPaint, 0, 0, 0);
  mesh(torso, track(chestVents(0.051, 0.007, 0.0032)), rubber, 0, 0, 0);

  solid(torso, track(new THREE.CylinderGeometry(0.081, 0.104, 0.095, 24)), frame, 0, 0.36, 0);
  mesh(torso, track(new THREE.CylinderGeometry(0.09, 0.09, 0.018, 24)), anodized, 0, 0.382, 0);
  mesh(torso, track(new THREE.CylinderGeometry(0.046, 0.057, 0.074, 20)), steel, 0, 0.404, 0);

  const glowMap = track(haloTexture());
  const haloGeometry = track(new THREE.PlaneGeometry(1, 1));
  const halo = (color: number, opacity: number) => track(new THREE.MeshBasicMaterial({
    color, map: glowMap, opacity, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  const eyeHaloMaterial = halo(0x55dfff, 0.12);
  const coreHaloMaterial = halo(0x41e7bc, 0.15);

  const chest = new THREE.Group();
  chest.name = 'Módulo de energia';
  chest.position.set(0, 0.149, 0.273);
  chest.rotation.x = -0.19;
  torso.add(chest);
  const chestBase = track(new THREE.CylinderGeometry(0.072, 0.083, 0.027, 30).rotateX(HALF_PI));
  const chestRim = track(new THREE.TorusGeometry(0.061, 0.008, 6, 30));
  const chestCenter = track(new THREE.CylinderGeometry(0.054, 0.054, 0.008, 28).rotateX(HALF_PI));
  const socket = mesh(chest, chestBase, frame, 0, 0, 0);
  mesh(chest, chestRim, anodized, 0, 0, 0.016);
  mesh(chest, chestCenter, visor, 0, 0, 0.017);
  const coreRing = mesh(chest, track(new THREE.TorusGeometry(0.041, 0.0045, 6, 28)), core, 0, 0, 0.023);
  emitters.push(coreRing);
  const chestGlow = mesh(chest, haloGeometry, coreHaloMaterial, 0, 0, 0.027);
  chestGlow.scale.set(0.21, 0.21, 1);
  occluders.push(socket);
  mesh(chest, track(fasteners(0.067, 0.018, 4)), steel, 0, 0, 0);

  const head = new THREE.Group();
  head.position.y = 0.58;
  torso.add(head);
  const skullGeometry = track(new THREE.SphereGeometry(1, 44, 28).scale(
    SKULL_RADIUS.x, SKULL_RADIUS.y, SKULL_RADIUS.z,
  ));
  const skull = solid(head, skullGeometry, paint, 0, 0.02, 0);
  const visorSeat = mesh(head, track(opticSurface(0.82, 0.75, 0.0035)), rubber, 0, 0.02, 0);
  mesh(head, track(opticSurface(0.79, 0.72, 0.007)), anodized, 0, 0.02, 0);
  const lens = mesh(head, track(opticSurface(0.765, 0.695, 0.0105)), visor, 0, 0.02, 0);
  occluders.push(skull, visorSeat, lens);

  const crownSeam = new THREE.CatmullRomCurve3([
    [-0.615, 0.68], [-0.53, 0.76], [-0.38, 0.811], [-0.19, 0.822], [0.07, 0.831], [0.22, 0.81],
  ].map(([x, y]) => new THREE.Vector3(x, y, Math.sqrt(1 - x * x - y * y)).multiply(SKULL_RADIUS)));
  mesh(head, track(new THREE.TubeGeometry(crownSeam, 24, 0.0022, 5, false)), frame, 0, 0.02, 0);

  const earSeat = track(new THREE.CylinderGeometry(0.074, 0.081, 0.038, 24).rotateX(HALF_PI));
  const earHub = track(new THREE.CylinderGeometry(0.056, 0.065, 0.025, 24).rotateX(HALF_PI));
  const earInset = track(new THREE.CylinderGeometry(0.039, 0.043, 0.013, 20).rotateX(HALF_PI));
  const earRing = track(new THREE.TorusGeometry(0.0465, 0.004, 6, 24));
  const earBolts = track(fasteners(0.058, 0.028, 4));
  const grilleParts = [-0.017, 0, 0.017].map((y) => new RoundedBoxGeometry(0.04, 0.005, 0.004, 1, 0.002)
    .translate(0.002, y, 0.044));
  const earGrille = track(mergeGeometries(grilleParts));
  grilleParts.forEach((part) => part.dispose());
  for (const side of SIDES) {
    const ear = new THREE.Group();
    ear.position.set(side * 0.267, 0.02, 0);
    ear.rotation.y = side * HALF_PI;
    head.add(ear);
    solid(ear, earSeat, frame, 0, 0, 0);
    mesh(ear, earHub, steel, 0, 0, 0.018);
    mesh(ear, earInset, anodized, 0, 0, 0.033);
    mesh(ear, earRing, trimPaint, 0, 0, 0.035);
    mesh(ear, earBolts, rubber, 0, 0, 0.003);
    mesh(ear, earGrille, rubber, 0, 0, 0);
  }

  const eyeGeometry = track(new THREE.SphereGeometry(0.052, 24, 14).scale(1, 1, 0.19));
  const eyeFor = (side: -1 | 1) => {
    const pupil = new THREE.Group();
    pupil.position.set(side * 0.082, 0.045, 0.278);
    pupil.rotation.y = side * 0.285;
    head.add(pupil);
    emitters.push(mesh(pupil, eyeGeometry, eye, 0, 0, 0));
    const glow = mesh(pupil, haloGeometry, eyeHaloMaterial, 0, 0, 0.008);
    glow.scale.set(0.188, 0.16, 1);
    return pupil;
  };
  const eyeL = eyeFor(-1);
  const eyeR = eyeFor(1);
  const browGeometry = track(new RoundedBoxGeometry(0.077, 0.011, 0.008, 2, 0.004));
  const browL = mesh(head, browGeometry, brow, -0.082, 0.135, 0.253);
  const browR = mesh(head, browGeometry, brow, 0.082, 0.135, 0.253);
  browL.rotation.y = -0.28;
  browR.rotation.y = 0.28;

  const crown = solid(head, track(new RoundedBoxGeometry(0.106, 0.039, 0.095, 3, 0.017)),
    trimPaint, -0.074, 0.282, -0.033);
  crown.rotation.z = 0.19;
  const antenna = new THREE.Group();
  antenna.position.set(-0.077, 0.299, -0.034);
  head.add(antenna);
  const mast = new THREE.Group();
  mast.rotation.set(-0.16, 0, 0.22);
  antenna.add(mast);
  mesh(mast, track(new THREE.CylinderGeometry(0.022, 0.027, 0.033, 16)), rubber, 0, 0.012, 0);
  mesh(mast, track(new THREE.CylinderGeometry(0.007, 0.011, 0.091, 12)), steel, 0, 0.063, 0);
  const antennaCollar = mesh(mast, track(new THREE.CylinderGeometry(0.014, 0.013, 0.01, 14)), anodized, 0, 0.105, 0);
  occluders.push(antennaCollar);
  emitters.push(mesh(mast, track(new THREE.SphereGeometry(0.014, 16, 10).scale(1, 0.8, 1)), indicator, 0, 0.114, 0));

  // Mirror the same machined components around the two IK chains.
  const shoulderJoint = track(new THREE.SphereGeometry(0.071, 24, 16));
  const shoulderCollar = track(new THREE.CylinderGeometry(0.057, 0.061, 0.025, 22).rotateZ(HALF_PI));
  const upperArmor = track(new THREE.CapsuleGeometry(0.055, 0.143, 4, 16));
  const elbowJoint = track(new THREE.SphereGeometry(0.05, 20, 14));
  const buckle = track(new THREE.CylinderGeometry(0.036, 0.043, 0.027, 18).rotateZ(HALF_PI));
  const lowerArmor = track(new THREE.CapsuleGeometry(0.051, 0.115, 4, 16));
  const armSpine = track(new THREE.CylinderGeometry(0.023, 0.024, 0.28, 12));
  const pistonRod = track(new THREE.CylinderGeometry(0.0105, 0.0105, 0.154, 12));
  const pistonBody = track(new THREE.CylinderGeometry(0.016, 0.019, 0.076, 12));
  const cuff = track(new THREE.CylinderGeometry(0.046, 0.044, 0.023, 20));
  const hand = track(new THREE.SphereGeometry(0.061, 20, 14).scale(1, 1.05, 0.85));
  const handPad = track(new THREE.SphereGeometry(0.044, 16, 10).scale(1, 0.94, 0.42));
  const fingersParts = [-1, 0, 1].map((index) => new THREE.CapsuleGeometry(0.014, 0.024, 3, 8)
    .rotateZ(index * 0.19).translate(index * 0.028, -0.104, 0.031));
  const fingers = track(mergeGeometries(fingersParts));
  fingersParts.forEach((part) => part.dispose());
  const cable = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.022, -0.133, 0.004), new THREE.Vector3(0.058, -0.176, 0.009),
    new THREE.Vector3(0.059, -0.241, 0.008), new THREE.Vector3(0.044, -0.284, 0.004),
    new THREE.Vector3(0.026, -0.3, 0.002),
  ]), 12, 0.008, 6, false));
  const armFor = (side: -1 | 1): ArmRig => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3, 0.24, 0.02);
    torso.add(shoulder);
    solid(shoulder, shoulderJoint, frame, 0, 0, 0);
    mesh(shoulder, shoulderCollar, anodized, side * 0.062, 0, 0);
    const upper = solid(shoulder, upperArmor, paint, 0, -0.132, 0.006);
    mesh(shoulder, armSpine, frame, 0, -0.166, -0.015);
    mesh(shoulder, pistonRod, steel, side * 0.039, -0.231, -0.022);
    const wire = mesh(shoulder, cable, rubber, 0, 0, 0);
    wire.rotation.y = side === 1 ? 0 : Math.PI;

    const elbow = new THREE.Group();
    elbow.position.y = -0.32;
    shoulder.add(elbow);
    solid(elbow, elbowJoint, frame, 0, 0, 0);
    mesh(elbow, buckle, anodized, side * 0.043, 0, 0);
    const lower = solid(elbow, lowerArmor, secondaryPaint, 0, -0.158, 0.01);
    mesh(elbow, armSpine, trimPaint, 0, -0.166, -0.011);
    mesh(elbow, pistonBody, frame, side * 0.038, -0.175, -0.009);
    mesh(elbow, pistonRod, steel, side * 0.038, -0.241, -0.009);

    const wrist = new THREE.Group();
    wrist.position.y = -0.32;
    wrist.rotation.x = 0.32;
    elbow.add(wrist);
    mesh(wrist, cuff, anodized, 0, 0, 0);
    const palm = solid(wrist, hand, paint, 0, -0.055, 0.01);
    mesh(wrist, handPad, rubber, 0, -0.062, -0.031);
    mesh(wrist, fingers, secondaryPaint, 0, 0, 0);
    occluders.push(upper, lower, palm);
    return {
      side, shoulder, elbow, hand: wrist,
      target: new THREE.Vector3(side * 0.155, 0.895, 0.5),
      upperLength: 0.32, lowerLength: 0.32,
    };
  };

  const left = armFor(-1);
  const right = armFor(1);
  const thigh = track(new THREE.CapsuleGeometry(0.082, 0.2, 4, 16).rotateX(HALF_PI));
  const knee = track(new THREE.SphereGeometry(0.07, 16, 12));
  const shin = track(new THREE.CapsuleGeometry(0.062, 0.34, 4, 16));
  const foot = track(new RoundedBoxGeometry(0.15, 0.075, 0.25, 2, 0.028));
  const sole = track(new RoundedBoxGeometry(0.146, 0.026, 0.245, 2, 0.012));
  for (const side of SIDES) {
    const x = side * 0.12;
    solid(hips, thigh, paint, x, -0.05, 0.2);
    solid(hips, knee, frame, x, -0.06, 0.39);
    solid(hips, shin, secondaryPaint, x, -0.32, 0.39);
    solid(hips, foot, paint, x, -0.58, 0.45);
    mesh(hips, sole, rubber, x, -0.611, 0.45);
  }

  const rig: RobotRig = {
    body, torso, head, arms: { left, right }, eyeL, eyeR, browL, browR, antenna,
  };
  return { root, rig, emitters, occluders, materials, eyeHaloMaterial, coreHaloMaterial };
}
