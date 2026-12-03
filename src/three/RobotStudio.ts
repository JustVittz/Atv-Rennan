import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';

const DESKTOP_RATIO_CAPS = [2, 1.5, 1, 0.8] as const;
const MOBILE_RATIO_CAPS = [1.5, 1.25, 1, 0.8] as const;

function addEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  try {
    const environment = generator.fromScene(room, 0.045);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.62;
    scene.environmentRotation.y = -0.65;
    return environment;
  } finally {
    room.dispose();
    generator.dispose();
  }
}

function addStudioLights(scene: THREE.Scene) {
  const key = new THREE.DirectionalLight(0xfff0df, 2.55);
  key.position.set(-2.6, 4.4, 2.5);
  key.target.position.set(0, 0.9, 0.25);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -2.05;
  key.shadow.camera.right = 2.05;
  key.shadow.camera.top = 1.85;
  key.shadow.camera.bottom = -1.85;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 8;
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00015;
  key.shadow.normalBias = 0.013;
  key.shadow.intensity = 0.86;

  const fill = new THREE.DirectionalLight(0xc7ddff, 0.64);
  fill.position.set(2.8, 1.9, 2.3);

  const rim = new THREE.DirectionalLight(0x85b8ff, 2.2);
  rim.position.set(1.55, 2.35, -1.65);

  const bounce = new THREE.HemisphereLight(0xa9c8ff, 0x283139, 0.24);
  scene.add(key, key.target, fill, rim, bounce);

  return () => {
    scene.remove(key, key.target, fill, rim, bounce);
    key.dispose();
  };
}

interface BloomProxy {
  source: THREE.Mesh;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  emitter?: THREE.MeshStandardMaterial;
}

class SelectiveBloom {
  private maskScene = new THREE.Scene();
  private depthMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false });
  private proxies: BloomProxy[] = [];
  private composer: EffectComposer;
  private copy = new ShaderPass(CopyShader);
  private bloom = new UnrealBloomPass(new THREE.Vector2(32, 32), 0.34, 0.18, 0.5);
  private overlay = new THREE.ShaderMaterial({
    name: 'RobotBloomOverlay',
    uniforms: {
      mask: { value: null as THREE.Texture | null },
      bloomedMask: { value: null as THREE.Texture | null },
    },
    vertexShader: CopyShader.vertexShader,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D mask;
      uniform sampler2D bloomedMask;

      void main() {
        vec4 source = texture2D(mask, vUv);
        vec3 halo = max(texture2D(bloomedMask, vUv).rgb - source.rgb, 0.0);
        float gain = mix(0.55, 0.045, source.a);
        gl_FragColor = vec4(gain * halo / (1.0 + halo), 0.0);
      }
    `,
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private quad = new FullScreenQuad(this.overlay);

  constructor(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    const mask = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
    this.composer = new EffectComposer(renderer, mask);
    this.composer.renderToScreen = false;
    this.composer.setPixelRatio(1);
    this.composer.addPass(new RenderPass(this.maskScene, camera, null, new THREE.Color(0x000000), 0));
    this.copy.material.depthTest = false;
    this.copy.material.depthWrite = false;
    // Keep the original mask in the spare buffer to composite only the blurred light.
    this.composer.addPass(this.copy);
    this.composer.addPass(this.bloom);
  }

  addMesh(source: THREE.Mesh, emitter?: THREE.MeshStandardMaterial) {
    const material = emitter
      ? new THREE.MeshBasicMaterial({ side: emitter.side, fog: false, toneMapped: false })
      : this.depthMaterial;
    const mesh = new THREE.Mesh(source.geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = emitter ? 1 : 0;
    this.maskScene.add(mesh);
    this.proxies.push({ source, mesh, emitter });
  }

  resize(width: number, height: number) {
    const scale = Math.min(0.42, 512 / Math.max(width, height));
    this.composer.setSize(Math.max(32, Math.round(width * scale)), Math.max(32, Math.round(height * scale)));
  }

  render(renderer: THREE.WebGLRenderer, delta: number) {
    for (const { source, mesh, emitter } of this.proxies) {
      mesh.visible = source.visible;
      for (let parent = source.parent; mesh.visible && parent; parent = parent.parent) {
        mesh.visible = parent.visible;
      }
      if (!mesh.visible) continue;
      mesh.matrix.copy(source.matrixWorld);
      mesh.matrixWorldNeedsUpdate = true;
      if (emitter) mesh.material.color.copy(emitter.emissive).multiplyScalar(emitter.emissiveIntensity);
    }

    this.composer.render(delta);
    this.overlay.uniforms.mask.value = this.composer.writeBuffer.texture;
    this.overlay.uniforms.bloomedMask.value = this.composer.readBuffer.texture;

    // Add the halation to the output without clearing its depth/color or changing canvas alpha.
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      this.quad.render(renderer);
    } finally {
      renderer.autoClear = autoClear;
    }
  }

  dispose() {
    this.composer.dispose();
    this.copy.dispose();
    this.bloom.dispose();
    // Three.js r180's UnrealBloomPass.dispose() omits the high-pass material.
    this.bloom.materialHighPassFilter.dispose();
    this.quad.dispose();
    this.overlay.dispose();
    this.depthMaterial.dispose();
    for (const { mesh, emitter } of this.proxies) {
      if (emitter) mesh.material.dispose();
    }
    this.maskScene.clear();
    this.proxies.length = 0;
  }
}

export class RobotStudio {
  private environment: THREE.WebGLRenderTarget;
  private removeLights: () => void;
  private bloom?: SelectiveBloom;
  private bloomEnabled = false;
  private readonly canBloom: boolean;
  private occluders: THREE.Mesh[] = [];
  private emitters: Array<{ mesh: THREE.Mesh; material: THREE.MeshStandardMaterial }> = [];
  private width = 1;
  private height = 1;
  private quality = 0;
  private sampleTime = 0;
  private sampleCount = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
  ) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.environment = addEnvironment(renderer, scene);
    this.removeLights = addStudioLights(scene);
    this.canBloom = renderer.extensions.has('EXT_color_buffer_float');
  }

  addEmitter(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) {
    const material = mesh.material;
    this.emitters.push({ mesh, material });
    this.bloom?.addMesh(mesh, material);
  }

  addOccluder(mesh: THREE.Mesh) {
    this.occluders.push(mesh);
    this.bloom?.addMesh(mesh);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    const mobile = width < 900;
    const maxPixels = mobile ? 950_000 : 2_250_000;
    const ratioCaps = mobile ? MOBILE_RATIO_CAPS : DESKTOP_RATIO_CAPS;
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      ratioCaps[this.quality],
      Math.sqrt(maxPixels / (width * height)),
    );
    this.renderer.setDrawingBufferSize(width, height, ratio);

    this.bloomEnabled = this.canBloom && !mobile && this.quality === 0;
    if (!this.bloomEnabled) return;
    if (!this.bloom) {
      const bloom = new SelectiveBloom(this.renderer, this.camera);
      this.occluders.forEach((mesh) => bloom.addMesh(mesh));
      this.emitters.forEach(({ mesh, material }) => bloom.addMesh(mesh, material));
      this.bloom = bloom;
    }
    this.bloom.resize(width, height);
  }

  render(delta: number) {
    // Require sustained frame pressure before reducing the canvas resolution.
    this.sampleTime += delta;
    this.sampleCount += 1;
    if (this.sampleTime >= 1.4) {
      if (this.sampleTime / this.sampleCount > 0.019 && this.quality < DESKTOP_RATIO_CAPS.length - 1) {
        this.quality += 1;
        this.bloom?.dispose();
        this.bloom = undefined;
        this.resize(this.width, this.height);
      }
      this.sampleTime = 0;
      this.sampleCount = 0;
    }

    this.renderer.render(this.scene, this.camera);
    if (this.bloomEnabled) this.bloom?.render(this.renderer, delta);
  }

  dispose() {
    this.bloom?.dispose();
    this.occluders.length = 0;
    this.emitters.length = 0;
    this.scene.environment = null;
    this.environment.dispose();
    this.removeLights();
  }
}
