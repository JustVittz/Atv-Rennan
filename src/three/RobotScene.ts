import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createRobotModel } from './RobotModel';
import { RobotMotion, type RobotMode } from './RobotMotion';
import { RobotStudio } from './RobotStudio';

export type { RobotMode } from './RobotMotion';

export interface Anchor {
  x: number;
  y: number;
  visible: boolean;
}

interface RobotSceneOptions {
  container: HTMLElement;
  onAnchor?: (anchor: Anchor) => void;
  onError?: (message: string) => void;
}

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const { damp } = THREE.MathUtils;
const ANCHOR_INTERVAL = 1 / 30;
const STACKED_PANEL_WIDTH = 860;

function glowTexture(color: string) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.35, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function paperTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 340;
  canvas.height = 440;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f7fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#2fe08a';
  ctx.fillRect(0, 0, canvas.width, 34);

  ctx.fillStyle = '#0b1a2e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('CURRÍCULO', 26, 76);
  ctx.fillStyle = '#5b7186';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('nome.sobrenome@email.com · (11) 99999-0000', 26, 98);

  ctx.fillStyle = '#2fe08a';
  ctx.fillRect(26, 118, 90, 4);

  let y = 146;
  const section = (title: string, lines: number[]) => {
    ctx.fillStyle = '#1b3a52';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(title, 26, y);
    y += 16;
    for (const width of lines) {
      ctx.fillStyle = '#b9c8d6';
      ctx.fillRect(26, y, width, 7);
      y += 14;
    }
    y += 12;
  };

  section('EXPERIÊNCIA', [268, 240, 196]);
  section('FORMAÇÃO', [214, 172]);
  section('HABILIDADES', [250, 210, 160]);
  section('IDIOMAS', [130]);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function screenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 400);
  gradient.addColorStop(0, '#07253f');
  gradient.addColorStop(1, '#04121f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 640, 400);

  ctx.fillStyle = '#0c3a4f';
  ctx.fillRect(0, 0, 640, 46);
  ctx.fillStyle = '#2fe08a';
  ctx.beginPath();
  ctx.arc(28, 23, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fd9ff';
  ctx.font = 'bold 17px ui-monospace, monospace';
  ctx.fillText('avaliador.cv  —  sessão 04', 48, 30);

  ctx.fillStyle = '#123a52';
  ctx.fillRect(28, 72, 240, 290);
  const rows = [1, 2, 3, 4, 5, 6, 7, 8];
  rows.forEach((row) => {
    ctx.fillStyle = row === 3 ? '#2fe08a' : '#1d5470';
    ctx.fillRect(46, 96 + row * 26, row % 3 === 0 ? 150 : 196, 8);
  });

  ctx.fillStyle = '#2fe08a';
  ctx.font = 'bold 44px ui-monospace, monospace';
  ctx.fillText('87.5', 308, 122);
  ctx.fillStyle = '#7ea9c4';
  ctx.font = '15px ui-monospace, monospace';
  ctx.fillText('score do candidato', 308, 146);

  ctx.strokeStyle = '#1c6b58';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(308, 300);
  [40, 30, 55, 45, 70, 58, 84].forEach((value, index) => {
    ctx.lineTo(308 + index * 46, 300 - value * 1.6);
  });
  ctx.stroke();

  ctx.fillStyle = '#37c9ff';
  ctx.fillRect(308, 320, 280, 8);
  ctx.fillStyle = '#1d5470';
  ctx.fillRect(308, 340, 200, 8);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function keyboardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#132c44';
  ctx.fillRect(0, 0, 512, 160);
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 14; col += 1) {
      ctx.fillStyle = '#0a1b2c';
      ctx.fillRect(14 + col * 35, 16 + row * 27, 29, 21);
      ctx.fillStyle = '#20455f';
      ctx.fillRect(14 + col * 35, 16 + row * 27, 29, 3);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function diplomaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4f8fc';
  ctx.fillRect(0, 0, 320, 240);
  ctx.strokeStyle = '#c7d6e3';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 296, 216);
  ctx.fillStyle = '#0b1a2e';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('DIPLOMA', 118, 56);
  ctx.fillStyle = '#6b8199';
  ctx.font = '11px Georgia, serif';
  ctx.fillText('avaliador de currículos', 108, 74);
  ['—', '—', '—'].forEach((_, index) => {
    ctx.fillStyle = '#c3d2de';
    ctx.fillRect(60, 98 + index * 22, 200, 5);
  });
  ctx.fillStyle = '#2fe08a';
  ctx.beginPath();
  ctx.arc(252, 190, 18, 0, Math.PI * 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class RobotScene {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
  private readonly clock = new THREE.Clock();
  private readonly motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly disposables = new Set<{ dispose(): void }>();
  private readonly onAnchor?: (anchor: Anchor) => void;
  private studio!: RobotStudio;
  private model!: ReturnType<typeof createRobotModel>;
  private motion!: RobotMotion;
  private paper!: THREE.Group;
  private printerStatus!: THREE.MeshStandardMaterial;
  private frame = 0;
  private disposed = false;
  private mode: RobotMode = 'typing';
  private modeTime = 0;
  private composed = false;
  private width = 1;
  private height = 1;
  private resizeObserver?: ResizeObserver;
  private anchorElapsed = ANCHOR_INTERVAL;

  private paperVisible = 0;
  private paperScale = 0.02;
  private readonly paperTargetPosition = new THREE.Vector3();
  private readonly paperTargetRotation = new THREE.Vector3();

  private readonly baseCamera = new THREE.Vector3(-1.18, 1.92, 2.62);
  private readonly baseQuaternion = new THREE.Quaternion();
  private readonly inverseBaseQuaternion = new THREE.Quaternion();
  private readonly yawQuaternion = new THREE.Quaternion();
  private readonly pitchQuaternion = new THREE.Quaternion();
  private readonly headPosition = new THREE.Vector3();
  private readonly localHead = new THREE.Vector3();
  private readonly anchorPosition = new THREE.Vector3();
  private readonly tanHalfFov = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
  private aimYaw = 0;
  private aimPitch = 0;
  private cameraInitialized = false;
  private mobileAnchorBlend = 0;

  constructor(options: RobotSceneOptions) {
    this.container = options.container;
    this.onAnchor = options.onAnchor;

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      options.onError?.('Seu navegador não conseguiu abrir o WebGL.');
      throw new Error('WebGL indisponível');
    }

    try {
      this.studio = new RobotStudio(this.renderer, this.scene, this.camera);
      this.scene.fog = new THREE.FogExp2(0x071426, 0.085);
      this.buildRoom();
      this.buildDesk();
      this.buildProps();

      this.model = createRobotModel(this.track);
      this.scene.add(this.model.root);
      this.model.emitters.forEach((mesh) => this.studio.addEmitter(mesh));
      this.model.occluders.forEach((mesh) => this.studio.addOccluder(mesh));
      this.motion = new RobotMotion(this.model.rig);

      this.baseQuaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(
        this.baseCamera, new THREE.Vector3(0.05, 1.2, 0.22), UP,
      ));
      this.inverseBaseQuaternion.copy(this.baseQuaternion).invert();

      const canvas = this.renderer.domElement;
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.addEventListener('pointermove', this.trackPointer, { passive: true });
      canvas.addEventListener('pointerleave', this.clearPointer);
      canvas.addEventListener('pointercancel', this.clearPointer);
      this.container.appendChild(canvas);

      this.resize();
      this.resizeObserver = new ResizeObserver(this.resize);
      this.resizeObserver.observe(this.container);
      this.animate();
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  private track = <T extends { dispose(): void }>(item: T): T => {
    this.disposables.add(item);
    return item;
  };

  private material(color: number, roughness = 0.5, metalness = 0.05) {
    return this.track(
      new THREE.MeshStandardMaterial({ color, roughness, metalness }),
    );
  }

  private buildRoom() {
    const floor = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(18, 18)),
      this.material(0x0a1729, 0.92, 0.02),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const rug = new THREE.Mesh(
      this.track(new THREE.CircleGeometry(1.9, 64)),
      this.material(0x102a44, 1, 0),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.1, 0.005, 0.05);
    rug.receiveShadow = true;
    this.scene.add(rug);

    const rugRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(1.86, 0.012, 8, 96)),
      this.track(
        new THREE.MeshStandardMaterial({
          color: 0x1d6b58,
          emissive: 0x2fe08a,
          emissiveIntensity: 0.45,
          roughness: 0.4,
        }),
      ),
    );
    rugRing.rotation.x = -Math.PI / 2;
    rugRing.position.set(0.1, 0.008, 0.05);
    this.scene.add(rugRing);

    const wall = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(12, 6)),
      this.material(0x0b1b31, 0.95, 0.01),
    );
    wall.position.set(0, 3, -1.75);
    wall.receiveShadow = true;
    this.scene.add(wall);

    const wallSeamGeometry = this.track(new THREE.BoxGeometry(0.012, 6, 0.012));
    const wallSeamMaterial = this.material(0x081426, 0.8, 0);
    for (let i = -2; i <= 2; i += 1) {
      const seam = new THREE.Mesh(wallSeamGeometry, wallSeamMaterial);
      seam.position.set(i * 1.5, 3, -1.74);
      this.scene.add(seam);
    }

    const baseboard = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(12, 0.12, 0.06)),
      this.material(0x132a44, 0.7, 0.1),
    );
    baseboard.position.set(0, 0.06, -1.72);
    this.scene.add(baseboard);

    // Quadro / diploma na parede
    const frame = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.72, 0.56, 0.045, 3, 0.012)),
      this.material(0x18334d, 0.55, 0.2),
    );
    frame.position.set(-1.18, 1.72, -1.69);
    frame.castShadow = true;
    this.scene.add(frame);

    const diploma = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(0.62, 0.46)),
      this.track(new THREE.MeshStandardMaterial({ map: this.track(diplomaTexture()), roughness: 0.85 })),
    );
    diploma.position.set(-1.18, 1.72, -1.66);
    this.scene.add(diploma);

    // Prateleira com livros
    const shelf = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(1.5, 0.05, 0.26, 3, 0.01)),
      this.material(0x173049, 0.6, 0.2),
    );
    shelf.position.set(1.35, 1.34, -1.62);
    shelf.castShadow = true;
    this.scene.add(shelf);

    const bookColors = [0x1f4d63, 0x2b6b58, 0x24405c, 0x3a5f7a, 0x1b5545, 0x2f4f6d];
    let cursor = 0.72;
    bookColors.forEach((color, index) => {
      const height = 0.22 + ((index * 7) % 4) * 0.035;
      const book = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.055 + (index % 2) * 0.012, height, 0.18)),
        this.material(color, 0.75, 0.05),
      );
      book.position.set(cursor, 1.36 + height / 2, -1.62);
      book.rotation.z = index === 4 ? 0.12 : 0;
      book.castShadow = true;
      this.scene.add(book);
      cursor += 0.075;
    });

    // Planta
    const pot = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.14, 0.11, 0.2, 24)),
      this.material(0x20455c, 0.7, 0.05),
    );
    pot.position.set(-1.62, 0.1, -1.2);
    pot.castShadow = true;
    pot.receiveShadow = true;
    this.scene.add(pot);

    const leafMaterial = this.material(0x1d6b52, 0.65, 0.02);
    const leafGeometry = this.track(new THREE.SphereGeometry(0.13, 12, 10));
    for (let i = 0; i < 7; i += 1) {
      const leaf = new THREE.Mesh(leafGeometry, leafMaterial);
      const angle = (i / 7) * Math.PI * 2;
      leaf.position.set(
        -1.62 + Math.cos(angle) * 0.12,
        0.3 + (i % 3) * 0.09,
        -1.2 + Math.sin(angle) * 0.12,
      );
      leaf.scale.set(0.55, 1.5, 0.55);
      leaf.rotation.z = Math.cos(angle) * 0.4;
      leaf.castShadow = true;
      this.scene.add(leaf);
    }
  }

  private buildDesk() {
    const wood = this.material(0x1c3a52, 0.55, 0.12);
    const top = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(1.72, 0.07, 0.6, 4, 0.022)),
      wood,
    );
    top.position.set(0.1, 0.695, 0.72);
    top.castShadow = true;
    top.receiveShadow = true;
    this.scene.add(top);
    this.studio.addOccluder(top);

    const legMaterial = this.material(0x102a40, 0.55, 0.25);
    const legGeometry = this.track(new RoundedBoxGeometry(0.06, 0.66, 0.06, 3, 0.012));
    for (const x of [-0.66, 0.86]) {
      const leg = new THREE.Mesh(legGeometry, legMaterial);
      leg.position.set(x, 0.33, 0.94);
      leg.castShadow = true;
      this.scene.add(leg);

      const legBack = new THREE.Mesh(legGeometry, legMaterial);
      legBack.position.set(x, 0.33, 0.5);
      legBack.castShadow = true;
      this.scene.add(legBack);
    }

    const crossbar = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(1.56, 0.04, 0.04)),
      legMaterial,
    );
    crossbar.position.set(0.1, 0.2, 0.5);
    this.scene.add(crossbar);

    // Monitor (visto por trás)
    const monitor = new THREE.Group();
    monitor.position.set(0.37, 0.73, 0.9);
    this.scene.add(monitor);

    const shell = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.84, 0.5, 0.045, 4, 0.016)),
      this.material(0x11283e, 0.42, 0.35),
    );
    shell.position.set(0, 0.46, 0);
    shell.castShadow = true;
    monitor.add(shell);
    this.studio.addOccluder(shell);

    const lip = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.8, 0.02, 0.055, 2, 0.008)),
      this.material(0x1a3b57, 0.35, 0.5),
    );
    lip.position.set(0, 0.2, 0);
    monitor.add(lip);

    const stand = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.035, 0.055, 0.17, 20)),
      this.material(0x17344d, 0.35, 0.5),
    );
    stand.position.set(0, 0.1, -0.02);
    stand.castShadow = true;
    monitor.add(stand);

    const base = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.34, 0.022, 0.2, 3, 0.01)),
      this.material(0x12293f, 0.4, 0.45),
    );
    base.position.set(0, 0.015, 0.02);
    base.castShadow = true;
    base.receiveShadow = true;
    monitor.add(base);

    const logo = new THREE.Mesh(
      this.track(new THREE.CircleGeometry(0.028, 24)),
      this.track(
        new THREE.MeshStandardMaterial({
          color: 0x0a2a25,
          emissive: 0x2fe08a,
          emissiveIntensity: 1.6,
          roughness: 0.3,
        }),
      ),
    );
    logo.position.set(0, 0.48, 0.024);
    monitor.add(logo);

    const ventGeometry = this.track(new THREE.PlaneGeometry(0.26, 0.004));
    const ventMaterial = this.material(0x081622, 0.88, 0.05);
    for (let i = 0; i < 6; i += 1) {
      const vent = new THREE.Mesh(ventGeometry, ventMaterial);
      vent.position.set(0, 0.352 - i * 0.016, 0.023);
      monitor.add(vent);
    }

    const screen = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(0.79, 0.45)),
      this.track(
        new THREE.MeshBasicMaterial({ map: this.track(screenTexture()), toneMapped: false }),
      ),
    );
    screen.position.set(0, 0.46, -0.0235);
    screen.rotation.y = Math.PI;
    monitor.add(screen);

    const screenGlow = new THREE.PointLight(0x5fd8ff, 0.65, 2.2, 2);
    screenGlow.position.set(monitor.position.x, 1.14, 0.74);
    this.scene.add(screenGlow);

    // Teclado e mouse
    const keyboard = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.46, 0.022, 0.16, 3, 0.008)),
      this.track(
        new THREE.MeshStandardMaterial({ map: this.track(keyboardTexture()), roughness: 0.6, metalness: 0.15 }),
      ),
    );
    keyboard.position.set(-0.02, 0.742, 0.52);
    keyboard.rotation.y = 0.02;
    keyboard.castShadow = true;
    this.scene.add(keyboard);

    const mouse = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.075, 0.035, 0.12, 3, 0.016)),
      this.material(0xe8f1fb, 0.5, 0.05),
    );
    mouse.position.set(0.34, 0.75, 0.53);
    mouse.rotation.y = -0.15;
    mouse.castShadow = true;
    this.scene.add(mouse);

    // Caneca
    const mug = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.055, 0.048, 0.1, 24, 1, true)),
      this.material(0xf1f7ff, 0.45, 0.05),
    );
    mug.position.set(-0.36, 0.785, 0.48);
    mug.castShadow = true;
    this.scene.add(mug);

    const coffee = new THREE.Mesh(
      this.track(new THREE.CircleGeometry(0.05, 24)),
      this.track(
        new THREE.MeshStandardMaterial({ color: 0x2a1608, roughness: 0.35 }),
      ),
    );
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.set(-0.36, 0.826, 0.48);
    this.scene.add(coffee);

    const mugHandle = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.035, 0.011, 8, 20, Math.PI * 1.4)),
      this.material(0xf1f7ff, 0.45, 0.05),
    );
    mugHandle.position.set(-0.305, 0.785, 0.48);
    mugHandle.rotation.y = Math.PI / 2;
    mugHandle.rotation.z = 0.4;
    this.scene.add(mugHandle);

    // Pilha de papéis
    const stackedSheetGeometry = this.track(new THREE.PlaneGeometry(0.22, 0.3));
    const stackedSheetMaterial = this.material(0xe7eef7, 0.9, 0);
    for (let i = 0; i < 3; i += 1) {
      const sheet = new THREE.Mesh(stackedSheetGeometry, stackedSheetMaterial);
      sheet.rotation.x = -Math.PI / 2;
      sheet.rotation.z = 0.15 + i * 0.08;
      sheet.position.set(0.62, 0.733 + i * 0.004, 0.6);
      this.scene.add(sheet);
    }

    // Impressora
    const printer = new THREE.Group();
    printer.position.set(0.78, 0.73, 0.72);
    this.scene.add(printer);

    const printerBody = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.38, 0.22, 0.32, 4, 0.02)),
      this.material(0x14304a, 0.45, 0.3),
    );
    printerBody.position.set(0, 0.11, 0);
    printerBody.castShadow = true;
    printerBody.receiveShadow = true;
    printer.add(printerBody);

    const slot = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.26, 0.02, 0.02)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x05101d, roughness: 0.9 })),
    );
    slot.position.set(0, 0.17, 0.161);
    printer.add(slot);

    const ledMaterial = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x0b3a2a,
        emissive: 0x2fe08a,
        emissiveIntensity: 1.2,
        roughness: 0.3,
      }),
    );
    const led = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.012, 12, 12)),
      ledMaterial,
    );
    led.position.set(0.14, 0.05, 0.161);
    printer.add(led);
    this.printerStatus = ledMaterial;

    // Luminária
    const lamp = new THREE.Group();
    lamp.position.set(-0.72, 0.73, 0.55);
    this.scene.add(lamp);

    const lampBase = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 24)),
      this.material(0x17344d, 0.4, 0.4),
    );
    lampBase.position.y = 0.015;
    lampBase.castShadow = true;
    lamp.add(lampBase);

    const lampArm = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 12)),
      this.material(0x1d3f5c, 0.35, 0.5),
    );
    lampArm.position.set(0.02, 0.27, -0.02);
    lampArm.rotation.z = -0.12;
    lampArm.rotation.x = -0.1;
    lamp.add(lampArm);

    const shade = new THREE.Mesh(
      this.track(new THREE.ConeGeometry(0.13, 0.15, 24, 1, true)),
      this.track(
        new THREE.MeshStandardMaterial({
          color: 0x1c4a5c,
          roughness: 0.35,
          metalness: 0.4,
          side: THREE.DoubleSide,
        }),
      ),
    );
    shade.position.set(0.06, 0.51, -0.12);
    shade.rotation.x = Math.PI * 0.92;
    shade.rotation.z = 0.1;
    lamp.add(shade);

    const bulb = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.04, 16, 16)),
      this.track(
        new THREE.MeshStandardMaterial({
          color: 0xfff3d6,
          emissive: 0xffd79a,
          emissiveIntensity: 1.8,
        }),
      ),
    );
    bulb.position.set(0.06, 0.47, -0.12);
    lamp.add(bulb);

    const lampLight = new THREE.SpotLight(0xffd9a0, 4.2, 2.6, 0.75, 0.6, 1.6);
    lampLight.position.set(-0.66, 1.22, 0.42);
    lampLight.target.position.set(0.05, 0.72, 0.6);
    this.scene.add(lampLight);
    this.scene.add(lampLight.target);

    const bgGlow = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(4.4, 2.6)),
      this.track(
        new THREE.MeshBasicMaterial({
          map: this.track(glowTexture('rgba(37, 99, 150, 0.55)')),
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        }),
      ),
    );
    bgGlow.position.set(0.1, 1.1, -1.7);
    this.scene.add(bgGlow);
  }

  private buildProps() {
    // Cadeira
    const chair = new THREE.Group();
    chair.position.set(0, 0, -0.2);
    this.scene.add(chair);

    const seat = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.52, 0.07, 0.5, 4, 0.03)),
      this.material(0x1b3a52, 0.55, 0.15),
    );
    seat.position.set(0, 0.47, 0);
    seat.castShadow = true;
    seat.receiveShadow = true;
    chair.add(seat);

    const back = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.5, 0.58, 0.08, 4, 0.035)),
      this.material(0x1b3a52, 0.55, 0.15),
    );
    back.position.set(0, 0.8, -0.31);
    back.rotation.x = -0.08;
    back.castShadow = true;
    chair.add(back);

    const backGlow = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.34, 0.012, 0.01)),
      this.track(
        new THREE.MeshStandardMaterial({
          color: 0x1d6b58,
          emissive: 0x2fe08a,
          emissiveIntensity: 0.7,
        }),
      ),
    );
    backGlow.position.set(0, 0.98, -0.27);
    chair.add(backGlow);

    const post = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.045, 0.06, 0.4, 16)),
      this.material(0x25455c, 0.4, 0.45),
    );
    post.position.set(0, 0.24, 0);
    post.castShadow = true;
    chair.add(post);

    const spokeGeometry = this.track(new THREE.BoxGeometry(0.28, 0.025, 0.05));
    const spokeMaterial = this.material(0x25455c, 0.4, 0.45);
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeometry, spokeMaterial);
      spoke.position.set(Math.cos(angle) * 0.14, 0.055, Math.sin(angle) * 0.14);
      spoke.rotation.y = -angle;
      spoke.castShadow = true;
      chair.add(spoke);
    }

    // Folha de currículo
    const paper = new THREE.Group();
    paper.position.set(0.8, 0.885, 0.7);
    paper.visible = false;
    this.scene.add(paper);

    const texture = this.track(paperTexture());
    const paperMaterial = this.track(
      new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.85,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
    );
    const sheetGeometry = this.track(new THREE.PlaneGeometry(0.2, 0.27));
    const sheet = new THREE.Mesh(sheetGeometry, paperMaterial);
    sheet.castShadow = true;
    paper.add(sheet);
    this.studio.addOccluder(sheet);
    const sheetBack = new THREE.Mesh(sheetGeometry, paperMaterial);
    sheetBack.rotation.y = Math.PI;
    sheetBack.position.z = -0.001;
    paper.add(sheetBack);

    this.paper = paper;
  }

  setMode(mode: RobotMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.modeTime = 0;

    if (mode === 'printing' && !this.paper.visible) {
      this.paper.position.set(0.78, 0.885, 0.9);
      this.paper.rotation.set(-0.1, 0, 0);
      this.paperScale = 0.12;
    }
  }

  setComposed(composed: boolean) {
    this.composed = composed;
  }

  private trackPointer = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || this.motionPreference.matches) return;
    this.motion.setPointer(
      (event.offsetX / this.width) * 2 - 1,
      1 - (event.offsetY / this.height) * 2,
      true,
    );
  };

  private clearPointer = () => this.motion.setPointer(0, 0, false);

  private resize = () => {
    if (this.disposed) return;

    this.width = Math.max(this.container.clientWidth, 1);
    this.height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    const mobile = this.width < 900;
    const aspect = this.camera.aspect;
    const distanceScale = mobile
      ? THREE.MathUtils.clamp(1.35 - (aspect - 0.5) * 0.45, 1.1, 1.5)
      : THREE.MathUtils.clamp(1.14 - (aspect - 1.2) * 0.08, 1, 1.16);

    this.camera.position.set(
      this.baseCamera.x,
      this.baseCamera.y + (mobile ? 0.1 : 0),
      this.baseCamera.z * distanceScale,
    );
    this.studio.resize(this.width, this.height);
  };

  private updateCamera(dt: number) {
    const mobile = this.width < 900;
    const stacked = this.composed && this.width <= STACKED_PANEL_WIDTH;
    const shortViewport = THREE.MathUtils.clamp((800 - this.height) / 320, 0, 1);
    const frameX = this.composed ? (stacked ? -0.04 : -0.5) : (mobile ? -0.02 : 0.14);
    const frameY = this.composed ? (stacked ? 0.7 + shortViewport * 0.055 : 0.2) : (mobile ? 0.16 : 0.12);
    this.mobileAnchorBlend = damp(this.mobileAnchorBlend, stacked ? 1 : 0, 6, dt);
    const rayX = frameX * this.tanHalfFov * this.camera.aspect;
    const rayY = frameY * this.tanHalfFov;

    this.model.rig.head.getWorldPosition(this.headPosition);
    const local = this.localHead.copy(this.headPosition);
    local.y += 0.24;
    local.sub(this.camera.position).applyQuaternion(this.inverseBaseQuaternion).normalize();

    // Match the framing ray with pitch first (which preserves X), then yaw (which preserves Y).
    const rayLength = Math.hypot(rayX, rayY, 1);
    const pitch = THREE.MathUtils.clamp(
      Math.asin(THREE.MathUtils.clamp((local.y * rayLength) / Math.hypot(rayY, 1), -1, 1))
        - Math.atan(rayY),
      -0.55,
      0.55,
    );
    const pitchedRayZ = rayY * Math.sin(pitch) - Math.cos(pitch);
    const yaw = Math.atan2(rayX, -pitchedRayZ) - Math.atan2(local.x, -local.z);
    this.aimYaw = this.cameraInitialized ? damp(this.aimYaw, yaw, 4.2, dt) : yaw;
    this.aimPitch = this.cameraInitialized ? damp(this.aimPitch, pitch, 4.2, dt) : pitch;
    this.cameraInitialized = true;

    this.yawQuaternion.setFromAxisAngle(UP, this.aimYaw);
    this.pitchQuaternion.setFromAxisAngle(RIGHT, this.aimPitch);
    this.camera.quaternion.copy(this.baseQuaternion).multiply(this.yawQuaternion).multiply(this.pitchQuaternion);
  }

  private updateProps(dt: number, reducedMotion: boolean) {
    const t = this.modeTime;
    const printing = this.mode === 'printing';
    const reading = this.mode === 'reading';
    const showingPaper = printing || reading;
    const stowingPaper = this.mode === 'analyzing' || this.mode === 'typing';
    const position = this.paperTargetPosition;
    const rotation = this.paperTargetRotation;
    let scale = 1;
    let speed = 3.4;

    if (printing) {
      const progress = 1 - (1 - Math.min(t / 1.1, 1)) ** 3;
      position.set(0.78, 0.885 + progress * 0.005, 0.9 + progress * 0.11);
      rotation.set(-0.1, 0, reducedMotion ? 0 : Math.sin(t * 3) * 0.01);
      scale = 0.12 + progress * 0.88;
      speed = 12;
    } else if (reading) {
      position.set(-0.02, 1.06, 0.47);
      rotation.set(-0.28, 0.04, 0.02);
    } else if (stowingPaper) {
      position.set(0.4, 0.3, 0.5);
      rotation.set(-0.18, 0.04, 0.02);
      scale = 0.4;
      speed = 4;
    }

    const paper = this.paper;
    if (showingPaper || stowingPaper) {
      paper.position.lerp(position, 1 - Math.exp(-speed * dt));
      paper.rotation.set(
        damp(paper.rotation.x, rotation.x, speed, dt),
        damp(paper.rotation.y, rotation.y, speed, dt),
        damp(paper.rotation.z, rotation.z, speed, dt),
      );
      this.paperScale = damp(this.paperScale, scale, speed, dt);
    }
    this.paperVisible = damp(this.paperVisible, showingPaper ? 1 : 0, 5, dt);
    paper.visible = this.paperVisible > 0.02;
    const breathe = reducedMotion ? 1 : 1 + Math.sin(this.clock.elapsedTime * 2) * 0.004;
    paper.scale.setScalar(this.paperScale * this.paperVisible * breathe);

    const led = this.printerStatus;
    const ledTarget = printing && !reducedMotion ? 1.2 + Math.sin(t * 12) * 0.58 : 1.1;
    led.emissiveIntensity = damp(led.emissiveIntensity, ledTarget, 10, dt);
  }

  private updateIndicators() {
    const { materials, eyeHaloMaterial, coreHaloMaterial } = this.model;
    const { blinkOpenness, eyeIntensity, coreIntensity } = this.motion;
    materials.eye.emissiveIntensity = 1.65 * eyeIntensity;
    materials.brow.emissiveIntensity = 0.9 * (0.8 + 0.2 * eyeIntensity);
    materials.core.emissiveIntensity = 1.23 * coreIntensity;
    eyeHaloMaterial.opacity = 0.16 * blinkOpenness * Math.min(eyeIntensity, 1.2);
    coreHaloMaterial.opacity = 0.14 * coreIntensity;
  }

  private animate = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const reducedMotion = this.motionPreference.matches;
    this.modeTime += dt;
    this.motion.update(this.mode, this.modeTime, dt, reducedMotion);
    this.updateProps(dt, reducedMotion);
    this.updateIndicators();
    this.updateCamera(dt);
    this.studio.render(dt);

    this.anchorElapsed += dt;
    if (this.onAnchor && this.anchorElapsed >= ANCHOR_INTERVAL) {
      this.anchorElapsed %= ANCHOR_INTERVAL;
      const pos = this.anchorPosition.copy(this.headPosition);
      pos.y += 0.46;
      pos.project(this.camera);
      const anchorY = (-pos.y * 0.5 + 0.5) * this.height;
      const minimumAnchorY = Math.min(this.height * 0.21, 170);
      this.onAnchor({
        x: (pos.x * 0.5 + 0.5) * this.width,
        y: THREE.MathUtils.lerp(anchorY, Math.max(anchorY, minimumAnchorY), this.mobileAnchorBlend),
        visible: pos.z >= -1 && pos.z <= 1,
      });
    }

    if (!this.disposed) this.frame = requestAnimationFrame(this.animate);
  };

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.clock.stop();
    this.resizeObserver?.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.trackPointer);
    canvas.removeEventListener('pointerleave', this.clearPointer);
    canvas.removeEventListener('pointercancel', this.clearPointer);
    this.studio?.dispose();
    this.disposables.forEach((item) => item.dispose());
    this.disposables.clear();
    this.scene.clear();
    this.renderer.dispose();
    canvas.remove();
  }
}
