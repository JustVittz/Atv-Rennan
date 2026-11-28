import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp } from '../lib/util';

export type RobotMode =
  | 'typing'
  | 'notice'
  | 'greet'
  | 'attentive'
  | 'printing'
  | 'reading'
  | 'analyzing'
  | 'sad'
  | 'goodbye';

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

interface ArmRig {
  side: -1 | 1;
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
  target: THREE.Vector3;
  upperLength: number;
  lowerLength: number;
}

interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  shoulderR: THREE.Group;
  arms: { left: ArmRig; right: ArmRig };
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  antenna: THREE.Group;
  chestGlow: THREE.Mesh;
  faceLights: THREE.Mesh[];
}

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();

const damp = (current: number, target: number, speed: number, dt: number) =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-speed * dt));

const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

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
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private rig!: Rig;
  private paper!: THREE.Group;
  private printerLed!: THREE.Mesh;
  private monitorScreen!: THREE.Mesh;
  private frame = 0;
  private tick = 0;
  private disposed = false;
  private mode: RobotMode = 'typing';
  private modeTime = 0;
  private composed = false;
  private paperVisible = 0;
  private paperPosition = new THREE.Vector3(0.8, 0.885, 0.7);
  private paperRotation = new THREE.Euler(0, 0, 0);
  private paperScale = 0.02;
  private resizeObserver?: ResizeObserver;
  private onAnchor?: (anchor: Anchor) => void;
  private disposables: Array<{ dispose: () => void }> = [];
  private pose = {
    headYaw: 0.1,
    headPitch: 0.28,
    headRoll: 0,
    torsoYaw: 0,
    torsoPitch: 0.05,
    bodyY: 0,
    bodyTilt: 0,
    eyeWide: 1,
    eyeLift: 0,
    browRaise: 0,
    browTilt: 0,
    antennaSway: 0,
  };
  private target = { ...this.pose };
  private baseQuat = new THREE.Quaternion();
  private aimYaw = 0;
  private aimPitch = 0;
  private desiredNdc = new THREE.Vector2(0, 0.1);
  private baseCamera = new THREE.Vector3(-1.18, 1.92, 2.62);
  private lookPoint = new THREE.Vector3(0.05, 1.2, 0.22);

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

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
    this.camera.position.copy(this.baseCamera);
    this.camera.lookAt(this.lookPoint);
    this.scene.fog = new THREE.FogExp2(0x071426, 0.085);

    this.setupEnvironment();
    this.buildRoom();
    this.buildDesk();
    const built = this.buildRobot();
    this.rig = built.rig;
    this.paper = built.paper;
    this.printerLed = built.printerLed;
    this.monitorScreen = built.monitorScreen;

    this.aimYaw = 0;
    this.aimPitch = 0;
    this.baseQuat.setFromRotationMatrix(
      new THREE.Matrix4().lookAt(this.baseCamera, this.lookPoint, UP),
    );

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.animate();
  }

  private track<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const environment = new RoomEnvironment();
    const envMap = pmrem.fromScene(environment, 0.04);
    this.scene.environment = envMap.texture;
    this.scene.environmentIntensity = 0.45;
    environment.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xa9c8ff, 0x061020, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dd, 2.4);
    key.position.set(2.6, 4.4, 3.1);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    key.shadow.camera.left = -2.6;
    key.shadow.camera.right = 2.6;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -1.5;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x4f8cff, 1.7);
    rim.position.set(-3.2, 2.4, -2.4);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0x9fd9ff, 0.55);
    fill.position.set(-1.8, 1.4, 2.6);
    this.scene.add(fill);
  }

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

    for (let i = -2; i <= 2; i += 1) {
      const seam = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.012, 6, 0.012)),
        this.track(
          new THREE.MeshStandardMaterial({ color: 0x081426, roughness: 0.8 }),
        ),
      );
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
      this.track(new THREE.MeshStandardMaterial({ map: diplomaTexture(), roughness: 0.85 })),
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
    for (let i = 0; i < 7; i += 1) {
      const leaf = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.13, 12, 10)),
        leafMaterial,
      );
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

    const legMaterial = this.material(0x102a40, 0.55, 0.25);
    for (const x of [-0.66, 0.86]) {
      const leg = new THREE.Mesh(
        this.track(new RoundedBoxGeometry(0.06, 0.66, 0.06, 3, 0.012)),
        legMaterial,
      );
      leg.position.set(x, 0.33, 0.94);
      leg.castShadow = true;
      this.scene.add(leg);

      const legBack = new THREE.Mesh(
        this.track(new RoundedBoxGeometry(0.06, 0.66, 0.06, 3, 0.012)),
        legMaterial,
      );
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
    monitor.position.set(0.3, 0.73, 0.9);
    this.scene.add(monitor);

    const shell = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.84, 0.5, 0.045, 4, 0.016)),
      this.material(0x11283e, 0.42, 0.35),
    );
    shell.position.set(0, 0.46, 0);
    shell.castShadow = true;
    monitor.add(shell);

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

    for (let i = 0; i < 6; i += 1) {
      const vent = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.26, 0.006, 0.002)),
        this.material(0x0a1b2c, 0.8, 0.1),
      );
      vent.position.set(0, 0.34 - i * 0.05, 0.024);
      monitor.add(vent);
    }

    const screen = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(0.79, 0.45)),
      this.track(
        new THREE.MeshBasicMaterial({ map: screenTexture(), toneMapped: false }),
      ),
    );
    screen.position.set(0, 0.46, -0.0235);
    screen.rotation.y = Math.PI;
    monitor.add(screen);
    this.monitorScreen = screen;

    const screenGlow = new THREE.PointLight(0x5fd8ff, 2.6, 2.2, 2);
    screenGlow.position.set(0.3, 1.14, 0.74);
    this.scene.add(screenGlow);

    // Teclado e mouse
    const keyboard = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.46, 0.022, 0.16, 3, 0.008)),
      this.track(
        new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.6, metalness: 0.15 }),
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
    for (let i = 0; i < 3; i += 1) {
      const sheet = new THREE.Mesh(
        this.track(new THREE.PlaneGeometry(0.22, 0.3)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xe7eef7, roughness: 0.9 })),
      );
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
    this.printerLed = led;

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
          emissiveIntensity: 3,
        }),
      ),
    );
    bulb.position.set(0.06, 0.47, -0.12);
    lamp.add(bulb);

    const lampLight = new THREE.SpotLight(0xffd9a0, 7, 2.6, 0.75, 0.6, 1.6);
    lampLight.position.set(-0.66, 1.22, 0.42);
    lampLight.target.position.set(0.05, 0.72, 0.6);
    lampLight.castShadow = true;
    lampLight.shadow.mapSize.set(512, 512);
    this.scene.add(lampLight);
    this.scene.add(lampLight.target);

    const bgGlow = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(4.4, 2.6)),
      this.track(
        new THREE.MeshBasicMaterial({
          map: glowTexture('rgba(37, 99, 150, 0.55)'),
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        }),
      ),
    );
    bgGlow.position.set(0.1, 1.1, -1.7);
    this.scene.add(bgGlow);
  }

  private buildRobot() {
    const root = new THREE.Group();
    // Um pouco mais para trás: os braços ficam inteiros à vista, do ombro ao teclado.
    root.position.z = -0.06;
    this.scene.add(root);

    const body = new THREE.Group();
    root.add(body);

    const white = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xfcfdff,
        roughness: 0.3,
        metalness: 0.02,
        clearcoat: 0.85,
        clearcoatRoughness: 0.25,
      }),
    );
    const whiteSoft = this.track(
      new THREE.MeshStandardMaterial({ color: 0xeef5fc, roughness: 0.42, metalness: 0.02 }),
    );
    const whiteDark = this.track(
      new THREE.MeshStandardMaterial({ color: 0xd7e5f2, roughness: 0.5, metalness: 0.05 }),
    );
    const teal = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x39c8c2,
        roughness: 0.32,
        metalness: 0.22,
        emissive: 0x0b4f4d,
        emissiveIntensity: 0.4,
      }),
    );
    const screenShell = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0x05080f,
        roughness: 0.1,
        metalness: 0.4,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      }),
    );
    const eyeMaterial = this.track(
      new THREE.MeshBasicMaterial({ color: 0x6fefff, toneMapped: false }),
    );
    const browMaterial = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1a4d5c,
        emissive: 0x57e6ff,
        emissiveIntensity: 1.1,
        roughness: 0.4,
      }),
    );
    const hips = new THREE.Group();
    hips.position.set(0, 0.7, 0);
    body.add(hips);

    const torso = new THREE.Group();
    hips.add(torso);

    // Corpo em formato de ovo, como o modelo de referência
    const profile: Array<[number, number]> = [
      [0.015, -0.3],
      [0.09, -0.295],
      [0.16, -0.272],
      [0.222, -0.228],
      [0.263, -0.16],
      [0.285, -0.07],
      [0.292, 0.02],
      [0.286, 0.11],
      [0.268, 0.185],
      [0.235, 0.245],
      [0.185, 0.295],
      [0.12, 0.33],
      [0.045, 0.35],
    ];
    const shell = new THREE.Mesh(
      this.track(
        new THREE.LatheGeometry(
          profile.map(([radius, y]) => new THREE.Vector2(radius, y)),
          56,
        ),
      ),
      white,
    );
    shell.castShadow = true;
    shell.receiveShadow = true;
    torso.add(shell);

    const neck = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.1, 0.12, 0.08, 28)),
      teal,
    );
    neck.position.set(0, 0.33, 0);
    neck.castShadow = true;
    torso.add(neck);

    const chestAccent = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.055, 24, 18)),
      teal,
    );
    chestAccent.scale.set(1.15, 1.9, 0.4);
    chestAccent.position.set(0, 0.19, 0.258);
    torso.add(chestAccent);

    const chestDot = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.012, 14, 12)),
      whiteDark,
    );
    chestDot.position.set(0, 0.055, 0.288);
    torso.add(chestDot);

    // Cabeça redonda com tela preta
    const head = new THREE.Group();
    head.position.set(0, 0.58, 0);
    torso.add(head);

    const skull = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.285, 48, 36)),
      white,
    );
    skull.scale.set(1, 0.98, 0.95);
    skull.position.set(0, 0.02, 0);
    skull.castShadow = true;
    skull.receiveShadow = true;
    head.add(skull);

    const face = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.25, 48, 36)),
      screenShell,
    );
    face.scale.set(0.94, 0.82, 0.62);
    face.position.set(0, 0.03, 0.132);
    face.castShadow = true;
    head.add(face);

    const crown = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.17, 0.05, 0.14, 4, 0.024)),
      teal,
    );
    crown.position.set(0, 0.284, 0.028);
    crown.rotation.x = -0.12;
    crown.castShadow = true;
    head.add(crown);

    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.078, 0.078, 0.055, 30)),
        whiteSoft,
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.set(side * 0.268, 0.02, 0);
      cap.castShadow = true;
      head.add(cap);

      const disc = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.058, 0.058, 0.062, 30)),
        teal,
      );
      disc.rotation.z = Math.PI / 2;
      disc.position.set(side * 0.272, 0.02, 0);
      head.add(disc);

      const earRing = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.062, 0.006, 8, 30)),
        whiteDark,
      );
      earRing.rotation.y = Math.PI / 2;
      earRing.position.set(side * 0.303, 0.02, 0);
      head.add(earRing);
    }

    // Dois olhos redondos e cianos — nada de óculos no rosto
    const eyeGeometry = this.track(new THREE.SphereGeometry(0.058, 28, 22));
    eyeGeometry.scale(1, 1, 0.42);

    const eyeL = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eyeL.position.set(-0.082, 0.045, 0.281);
    head.add(eyeL);

    const eyeR = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eyeR.position.set(0.082, 0.045, 0.281);
    head.add(eyeR);

    const eyeGlowTexture = glowTexture('rgba(96, 232, 255, 0.75)');
    const eyeGlow = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(0.24, 0.2)),
      this.track(
        new THREE.MeshBasicMaterial({
          map: eyeGlowTexture,
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    eyeGlow.position.set(-0.082, 0.045, 0.288);
    head.add(eyeGlow);
    const eyeGlowR = eyeGlow.clone();
    eyeGlowR.position.x = 0.082;
    head.add(eyeGlowR);

    const browL = new THREE.Mesh(
      this.track(new RoundedBoxGeometry(0.085, 0.017, 0.014, 2, 0.007)),
      browMaterial,
    );
    browL.position.set(-0.082, 0.135, 0.258);
    browL.rotation.z = -0.14;
    head.add(browL);
    const browR = new THREE.Mesh(browL.geometry, browMaterial);
    browR.position.set(0.082, 0.135, 0.258);
    browR.rotation.z = 0.14;
    head.add(browR);

    const antenna = new THREE.Group();
    antenna.position.set(0, 0.3, 0);
    head.add(antenna);

    const armFor = (side: -1 | 1): ArmRig => {
      const shoulder = new THREE.Group();
      // Ombro para fora da casca: o braço inteiro fica visível, do ombro ao teclado.
      shoulder.position.set(side * 0.3, 0.24, 0.02);
      torso.add(shoulder);

      const cap = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.078, 20, 16)),
        white,
      );
      cap.scale.set(1, 0.94, 0.94);
      cap.castShadow = true;
      shoulder.add(cap);

      const shoulderRing = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.062, 0.007, 8, 24)),
        teal,
      );
      shoulderRing.rotation.y = Math.PI / 2;
      shoulderRing.position.x = side * 0.052;
      shoulder.add(shoulderRing);

      const upper = new THREE.Mesh(
        this.track(new THREE.CapsuleGeometry(0.058, 0.2, 8, 20)),
        white,
      );
      upper.position.set(0, -0.16, 0);
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.32, 0);
      shoulder.add(elbow);

      const elbowJoint = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.055, 18, 14)),
        teal,
      );
      elbowJoint.scale.set(1, 0.9, 1);
      elbowJoint.castShadow = true;
      elbow.add(elbowJoint);

      const lower = new THREE.Mesh(
        this.track(new THREE.CapsuleGeometry(0.052, 0.19, 8, 20)),
        whiteSoft,
      );
      lower.position.set(0, -0.15, 0);
      lower.castShadow = true;
      elbow.add(lower);

      const wrist = new THREE.Group();
      wrist.position.set(0, -0.32, 0);
      // Mão inclinada para a frente, como quem apoia os dedos no teclado.
      wrist.rotation.x = 0.32;
      elbow.add(wrist);

      const cuff = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.05, 0.008, 8, 22)),
        teal,
      );
      cuff.rotation.x = Math.PI / 2;
      wrist.add(cuff);

      const handMesh = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.064, 22, 18)),
        white,
      );
      handMesh.scale.set(1, 1.05, 0.85);
      handMesh.position.set(0, -0.055, 0.01);
      handMesh.castShadow = true;
      wrist.add(handMesh);

      for (let f = 0; f < 3; f += 1) {
        const finger = new THREE.Mesh(
          this.track(new THREE.CapsuleGeometry(0.015, 0.026, 4, 8)),
          whiteDark,
        );
        finger.position.set((f - 1) * 0.028, -0.105, 0.03);
        finger.rotation.z = (f - 1) * 0.2;
        wrist.add(finger);
      }

      return {
        side,
        shoulder,
        elbow,
        hand: wrist,
        target: new THREE.Vector3(side * 0.155, 0.895, 0.5),
        upperLength: 0.32,
        lowerLength: 0.32,
      };
    };

    const left = armFor(-1);
    const right = armFor(1);

    // Pernas (sentado)
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(
        this.track(new THREE.CapsuleGeometry(0.082, 0.2, 8, 18)),
        white,
      );
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(side * 0.12, -0.05, 0.2);
      thigh.castShadow = true;
      hips.add(thigh);

      const knee = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.07, 16, 14)),
        teal,
      );
      knee.position.set(side * 0.12, -0.06, 0.39);
      knee.castShadow = true;
      hips.add(knee);

      const shin = new THREE.Mesh(
        this.track(new THREE.CapsuleGeometry(0.062, 0.34, 8, 16)),
        whiteSoft,
      );
      shin.position.set(side * 0.12, -0.32, 0.39);
      shin.castShadow = true;
      hips.add(shin);

      const foot = new THREE.Mesh(
        this.track(new RoundedBoxGeometry(0.15, 0.075, 0.25, 3, 0.032)),
        white,
      );
      foot.position.set(side * 0.12, -0.58, 0.45);
      foot.castShadow = true;
      hips.add(foot);
    }

    const rig: Rig = {
      root,
      body,
      torso,
      head,
      shoulderL: left.shoulder,
      shoulderR: right.shoulder,
      arms: { left, right },
      eyeL,
      eyeR,
      browL,
      browR,
      antenna,
      chestGlow: chestDot,
      faceLights: [eyeGlow, eyeGlowR],
    } as unknown as Rig;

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

    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.28, 0.025, 0.05)),
        this.material(0x25455c, 0.4, 0.45),
      );
      spoke.position.set(Math.cos(angle) * 0.14, 0.055, Math.sin(angle) * 0.14);
      spoke.rotation.y = -angle;
      spoke.castShadow = true;
      chair.add(spoke);
    }

    // Folha de currículo
    const paper = new THREE.Group();
    paper.position.copy(this.paperPosition);
    paper.visible = false;
    this.scene.add(paper);

    const texture = paperTexture();
    const paperMaterial = this.track(
      new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.85,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
    );
    const sheet = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(0.2, 0.27)),
      paperMaterial,
    );
    sheet.castShadow = true;
    paper.add(sheet);
    const sheetBack = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(0.2, 0.27)),
      this.track(
        new THREE.MeshStandardMaterial({
          map: texture,
          roughness: 0.85,
          side: THREE.DoubleSide,
        }),
      ),
    );
    sheetBack.rotation.y = Math.PI;
    sheetBack.position.z = -0.001;
    paper.add(sheetBack);

    this.rig = rig;
    return { rig, paper, printerLed: this.printerLed, monitorScreen: this.monitorScreen };
  }

  setMode(mode: RobotMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.modeTime = 0;
  }

  setComposed(composed: boolean) {
    this.composed = composed;
  }

  private resize() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
  }

  private updateCamera(dt: number) {
    const width = this.container.clientWidth;
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;
    const mobile = width < 900;

    const distanceScale = mobile
      ? THREE.MathUtils.clamp(1.35 - (aspect - 0.5) * 0.45, 1.1, 1.5)
      : THREE.MathUtils.clamp(1.14 - (aspect - 1.2) * 0.08, 1, 1.16);

    this.camera.position.set(
      this.baseCamera.x,
      mobile ? this.baseCamera.y + 0.1 : this.baseCamera.y,
      this.baseCamera.z * distanceScale,
    );

    const desired = mobile
      ? this.composed
        ? new THREE.Vector2(-0.04, 0.44)
        : new THREE.Vector2(-0.02, 0.16)
      : this.composed
        ? new THREE.Vector2(-0.5, 0.2)
        : new THREE.Vector2(0.14, 0.12);

    this.desiredNdc.lerp(desired, 1 - Math.exp(-4.2 * dt));

    const headTarget = new THREE.Vector3();
    this.rig.head.getWorldPosition(headTarget);
    headTarget.y += 0.24;

    this.camera.quaternion.copy(this.baseQuat);
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);

    for (let i = 0; i < 3; i += 1) {
      this.camera.updateMatrixWorld();
      tmpV.copy(headTarget).project(this.camera);
      const errX = this.desiredNdc.x - tmpV.x;
      const errY = this.desiredNdc.y - tmpV.y;
      this.aimYaw += errX * hfov * 0.42;
      this.aimPitch -= errY * vfov * 0.42;
      this.aimPitch = clamp(this.aimPitch, -0.55, 0.55);

      tmpQ.setFromAxisAngle(UP, this.aimYaw);
      tmpQ2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.aimPitch);
      this.camera.quaternion.copy(this.baseQuat).multiply(tmpQ).multiply(tmpQ2);
    }
    this.camera.updateMatrixWorld();
  }

  private updatePose(dt: number) {
    const t = this.modeTime;
    const target = this.target;
    const head = this.rig.head;

    const keys = Object.keys(this.pose) as Array<keyof typeof this.pose>;
    target.headYaw = 0.06;
    target.headPitch = 0.16;
    target.headRoll = Math.sin(t * 0.55) * 0.012;
    target.torsoYaw = 0;
    target.torsoPitch = 0.025;
    target.bodyY = 0;
    target.bodyTilt = 0;
    target.eyeWide = 1;
    target.eyeLift = 0;
    target.browRaise = 0.012;
    target.browTilt = 0.02;
    target.antennaSway = Math.sin(t * 1.6) * 0.06 + Math.sin(t * 0.7) * 0.03;

    const targetL = new THREE.Vector3(-0.165, 0.888, 0.5);
    const targetR = new THREE.Vector3(0.125, 0.888, 0.5);
    let armSpeed = 9;

    switch (this.mode) {
      case 'typing':
      case 'analyzing': {
        const speed = this.mode === 'analyzing' ? 1.7 : 1;
        const focused = this.mode === 'analyzing';
        target.headPitch = 0.2 + Math.sin(t * 2.1) * 0.015;
        target.headYaw = 0.06 + Math.sin(t * 0.7) * 0.04;
        target.eyeWide = focused ? 0.9 : 0.96;
        target.eyeLift = focused ? -0.006 : -0.002;
        target.browRaise = focused ? 0.004 : 0.008;
        target.browTilt = 0.05;
        targetL.set(
          -0.165 + Math.sin(t * 11 * speed) * 0.011,
          0.888 + Math.sin(t * 15 * speed) * 0.005,
          0.5 + Math.cos(t * 9 * speed) * 0.009,
        );
        targetR.set(
          0.125 + Math.sin(t * 12 * speed + 1.8) * 0.011,
          0.888 + Math.cos(t * 14 * speed + 0.6) * 0.005,
          0.5 + Math.sin(t * 10 * speed + 2.4) * 0.009,
        );
        target.torsoPitch = 0.035 + Math.sin(t * 1.4) * 0.008;
        armSpeed = 11;
        break;
      }
      case 'notice': {
        // Para de digitar, levanta a cabeça e olha para quem chamou. Sem pulo, sem susto.
        target.headYaw = -0.28;
        target.headPitch = -0.02;
        target.headRoll = 0.02;
        target.torsoYaw = -0.03;
        target.torsoPitch = 0.015;
        target.eyeWide = 1.18;
        target.eyeLift = 0.008;
        target.browRaise = 0.034;
        target.browTilt = -0.02;
        target.antennaSway = 0.08;
        armSpeed = 6;
        break;
      }
      case 'greet':
      case 'goodbye': {
        const wave = Math.sin(t * 9) * 0.06;
        const soft = this.mode === 'goodbye' ? 0.8 : 1;
        target.headYaw = -0.24;
        target.headPitch = -0.01;
        target.headRoll = 0.05 + Math.sin(t * 4) * 0.03;
        target.torsoYaw = -0.03;
        target.browRaise = 0.028;
        target.browTilt = -0.01;
        target.eyeWide = soft > 0.9 ? 1.14 : 1.04;
        target.eyeLift = 0.006;
        targetL.set(-0.24, 0.835, 0.36);
        targetR.set(0.36 + wave, 1.32 + Math.sin(t * 9 + 1) * 0.03, 0.36);
        targetR.y += (1 - soft) * -0.1;
        armSpeed = 7;
        break;
      }
      case 'attentive': {
        target.headYaw = -0.3 + Math.sin(t * 0.8) * 0.04;
        target.headPitch = 0.01 + Math.sin(t * 1.2) * 0.012;
        target.headRoll = 0.03;
        target.torsoYaw = -0.02;
        target.browRaise = 0.018;
        target.eyeWide = 1.06;
        target.eyeLift = 0.002;
        targetL.set(-0.24, 0.835, 0.36);
        targetR.set(0.24, 0.835, 0.36);
        armSpeed = 5;
        break;
      }
      case 'printing': {
        target.headYaw = 0.44;
        target.headPitch = 0.06;
        target.headRoll = -0.04;
        target.torsoYaw = 0.06;
        target.eyeWide = 1;
        target.eyeLift = 0.004;
        target.browRaise = 0.022;
        targetL.set(-0.24, 0.835, 0.36);
        targetR.set(0.5, 0.95, 0.46);
        armSpeed = 4;
        break;
      }
      case 'reading': {
        const scan = Math.sin(t * 1.7) * 0.05;
        target.headPitch = 0.22;
        target.headYaw = -0.04 + scan;
        target.headRoll = -0.03;
        target.browRaise = 0.006;
        target.browTilt = 0.04;
        target.eyeWide = 0.94;
        target.eyeLift = -0.006;
        targetL.set(-0.19, 1.0, 0.46);
        targetR.set(0.19, 1.0, 0.46);
        armSpeed = 6;
        break;
      }
      case 'sad': {
        const shake = Math.sin(t * 2.2) * 0.07;
        target.headPitch = 0.3;
        target.headYaw = shake;
        target.headRoll = Math.sin(t * 2.2 + 0.6) * 0.04;
        target.torsoPitch = 0.1;
        target.bodyY = -0.006;
        target.eyeWide = 0.78;
        target.eyeLift = -0.014;
        target.browRaise = -0.006;
        target.browTilt = 0.22;
        targetL.set(-0.2, 0.72, 0.3);
        targetR.set(0.2, 0.72, 0.3);
        armSpeed = 3.5;
        break;
      }
    }

    const rate = 7.5;
    for (const key of keys) {
      this.pose[key] = damp(this.pose[key], target[key], key.startsWith('head') ? 8 : rate, dt);
    }

    head.rotation.set(this.pose.headPitch, this.pose.headYaw, this.pose.headRoll);
    this.rig.torso.rotation.set(this.pose.torsoPitch, this.pose.torsoYaw, 0);
    this.rig.body.position.y = this.pose.bodyY;
    this.rig.body.rotation.x = this.pose.bodyTilt;
    this.rig.antenna.rotation.z = this.pose.antennaSway + Math.sin(t * 0.9) * 0.02;

    // Olhos sempre redondos: só mudam de tamanho (e piscam), nunca de forma.
    const eyeScale = Math.max(0.06, this.pose.eyeWide);
    this.rig.eyeL.scale.setScalar(eyeScale);
    this.rig.eyeR.scale.setScalar(eyeScale);
    this.rig.eyeL.position.y = 0.045 + this.pose.eyeLift;
    this.rig.eyeR.position.y = 0.045 + this.pose.eyeLift;

    const blinkPhase = t % 4.3;
    const blink = blinkPhase > 4.05 ? Math.max(0.12, Math.abs(blinkPhase - 4.18) / 0.13) : 1;
    if (blink < 1) {
      this.rig.eyeL.scale.y *= blink;
      this.rig.eyeR.scale.y *= blink;
    }

    this.rig.browL.position.y = 0.135 + this.pose.browRaise;
    this.rig.browR.position.y = 0.135 + this.pose.browRaise;
    this.rig.browL.rotation.z = -0.04 + this.pose.browTilt;
    this.rig.browR.rotation.z = 0.04 - this.pose.browTilt;


    this.rig.arms.left.target.lerp(tmpV.copy(targetL), 1 - Math.exp(-armSpeed * dt));
    this.rig.arms.right.target.lerp(tmpV.copy(targetR), 1 - Math.exp(-armSpeed * dt));
  }

  private solveArm(arm: ArmRig) {
    const shoulder = arm.shoulder;
    shoulder.updateWorldMatrix(true, false);
    const shoulderPos = tmpV.setFromMatrixPosition(shoulder.matrixWorld);
    const target = arm.target;

    const toTarget = tmpV2.copy(target).sub(shoulderPos);
    let distance = toTarget.length();
    const maxReach = arm.upperLength + arm.lowerLength - 0.004;
    distance = clamp(distance, 0.12, maxReach);

    const dir = toTarget.normalize();
    const cosA =
      (arm.upperLength * arm.upperLength + distance * distance - arm.lowerLength * arm.lowerLength) /
      (2 * arm.upperLength * distance);
    const angleA = Math.acos(clamp(cosA, -1, 1));

    // Pole espelhado: o cotovelo cai para baixo e para fora do tronco, como um braço de verdade.
    const pole = new THREE.Vector3(arm.side * 0.7, -0.9, -0.2).normalize();
    const bendAxis = new THREE.Vector3().crossVectors(dir, pole);
    if (bendAxis.lengthSq() < 1e-5) bendAxis.set(1, 0, 0);
    bendAxis.normalize();

    const upperDir = dir.clone().applyAxisAngle(bendAxis, angleA);
    const elbowPos = shoulderPos.clone().addScaledVector(upperDir, arm.upperLength);
    const foreDir = target.clone().sub(elbowPos).normalize();

    const parentQ = new THREE.Quaternion().setFromRotationMatrix(shoulder.parent!.matrixWorld);
    const shoulderWorldQ = new THREE.Quaternion().setFromUnitVectors(DOWN, upperDir);
    shoulder.quaternion.copy(parentQ.invert().multiply(shoulderWorldQ));

    shoulder.updateWorldMatrix(false, true);
    const elbowParentQ = new THREE.Quaternion().setFromRotationMatrix(shoulder.matrixWorld);
    const elbowWorldQ = new THREE.Quaternion().setFromUnitVectors(DOWN, foreDir);
    arm.elbow.quaternion.copy(elbowParentQ.invert().multiply(elbowWorldQ));
  }

  private updateProps(dt: number) {
    const t = this.modeTime;
    const paper = this.paper;

    let visibleTarget = 0;
    const heldPos = new THREE.Vector3(-0.02, 1.06, 0.47);
    const heldRot = new THREE.Euler(-0.28, 0.04, 0.02);

    if (this.mode === 'printing') {
      visibleTarget = 1;
      const progress = easeOutCubic(t / 1.1);
      this.paperPosition.set(0.78, 0.885 + progress * 0.005, 0.9 + progress * 0.11);
      this.paperRotation.set(-0.1, 0, Math.sin(t * 3) * 0.01);
      this.paperScale = 0.12 + progress * 0.88;
    } else if (this.mode === 'reading') {
      visibleTarget = 1;
      this.paperPosition.lerp(heldPos, 1 - Math.exp(-3.4 * dt));
      this.paperRotation.x = damp(this.paperRotation.x, heldRot.x, 3.4, dt);
      this.paperRotation.y = damp(this.paperRotation.y, heldRot.y, 3.4, dt);
      this.paperRotation.z = damp(this.paperRotation.z, heldRot.z, 3.4, dt);
      this.paperScale = damp(this.paperScale, 1, 3.4, dt);
    } else if (this.mode === 'sad') {
      visibleTarget = 0;
    } else if (this.mode === 'analyzing' || this.mode === 'typing') {
      visibleTarget = 0;
      this.paperPosition.lerp(new THREE.Vector3(0.4, 0.3, 0.5), 1 - Math.exp(-4 * dt));
      this.paperScale = damp(this.paperScale, 0.4, 4, dt);
    }

    this.paperVisible = damp(this.paperVisible, visibleTarget, 5, dt);
    paper.visible = this.paperVisible > 0.02;
    paper.position.copy(this.paperPosition);
    paper.rotation.copy(this.paperRotation);
    const breathe = 1 + Math.sin(t * 2) * 0.004;
    paper.scale.setScalar(this.paperScale * this.paperVisible * breathe);

    const ledMaterial = this.printerLed.material as THREE.MeshStandardMaterial;
    if (this.mode === 'printing') {
      ledMaterial.emissiveIntensity = 1.2 + Math.sin(t * 22) * 1.1;
    } else {
      ledMaterial.emissiveIntensity = damp(ledMaterial.emissiveIntensity, 1.1, 4, dt);
    }

    const screenMaterial = this.monitorScreen.material as THREE.MeshBasicMaterial;
    screenMaterial.opacity = 1;
  }

  private animate = () => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.animate);
    this.tick += 1;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.modeTime += dt;

    this.scene.updateMatrixWorld(true);
    this.updatePose(dt);
    this.scene.updateMatrixWorld(true);
    this.solveArm(this.rig.arms.left);
    this.solveArm(this.rig.arms.right);
    this.scene.updateMatrixWorld(true);
    this.updateProps(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    if (this.onAnchor && this.tick % 2 === 0) {
      const pos = new THREE.Vector3();
      this.rig.head.getWorldPosition(pos);
      pos.y += 0.46;
      pos.project(this.camera);
      const width = this.container.clientWidth;
      const height = this.container.clientHeight;
      this.onAnchor({
        x: (pos.x * 0.5 + 0.5) * width,
        y: (-pos.y * 0.5 + 0.5) * height,
        visible: pos.z < 1,
      });
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else if (material) material.dispose();
    });
    this.disposables.forEach((item) => item.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
