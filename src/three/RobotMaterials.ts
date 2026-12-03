import * as THREE from 'three';

type TrackResource = <T extends { dispose(): void }>(resource: T) => T;

function createFinishTexture(brushed: boolean) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D indisponível para os materiais do robô.');

  let seed = 0x3428c5;
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 0x100000000 - 0.5;
  };

  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    const stroke = noise();
    const strokePhase = noise() * Math.PI * 2;
    for (let x = 0; x < size; x += 1) {
      const grain = noise();
      const coarse = Math.sin(2 * Math.PI * (x / size + y / size)) * 0.5;
      const brush = stroke * (0.8 + 0.2 * Math.cos(4 * Math.PI * x / size + strokePhase));
      const offset = (y * size + x) * 4;

      // Three.js samples bump from red and roughness from green, so both share one texture.
      image.data[offset] = brushed ? 128 + 70 * brush + 16 * grain : 128 + 58 * grain;
      image.data[offset + 1] = brushed ? 198 + 68 * brush + 10 * grain : 218 + 21 * coarse + 24 * grain;
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.name = brushed ? 'Brushed alloy finish' : 'Fine enamel grain';
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function createRobotMaterials(track: TrackResource) {
  const enamel = track(createFinishTexture(false));
  const brushed = track(createFinishTexture(true));
  const enamelSurface = { roughnessMap: enamel, bumpMap: enamel, bumpScale: 0.0009 };
  const brushedSurface = { roughnessMap: brushed, bumpMap: brushed, bumpScale: 0.0012 };

  return {
    paint: track(new THREE.MeshPhysicalMaterial({
      ...enamelSurface,
      color: 0xe6e0d4,
      metalness: 0.08,
      roughness: 0.42,
      clearcoat: 0.65,
      clearcoatRoughness: 0.24,
    })),
    secondaryPaint: track(new THREE.MeshPhysicalMaterial({
      ...enamelSurface,
      color: 0x8d9eab,
      metalness: 0.13,
      roughness: 0.49,
      clearcoat: 0.36,
      clearcoatRoughness: 0.29,
    })),
    trimPaint: track(new THREE.MeshStandardMaterial({
      ...enamelSurface,
      color: 0x425466,
      metalness: 0.18,
      roughness: 0.58,
    })),
    anodized: track(new THREE.MeshStandardMaterial({
      ...brushedSurface,
      color: 0x258f92,
      metalness: 0.78,
      roughness: 0.41,
    })),
    steel: track(new THREE.MeshStandardMaterial({
      ...brushedSurface,
      color: 0xa2b2be,
      metalness: 0.92,
      roughness: 0.37,
    })),
    frame: track(new THREE.MeshStandardMaterial({
      color: 0x252d35,
      roughnessMap: enamel,
      metalness: 0.32,
      roughness: 0.73,
    })),
    rubber: track(new THREE.MeshStandardMaterial({
      ...enamelSurface,
      color: 0x171e23,
      metalness: 0,
      roughness: 0.92,
    })),
    visor: track(new THREE.MeshPhysicalMaterial({
      color: 0x08141e,
      metalness: 0.12,
      roughness: 0.17,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      specularIntensity: 0.72,
    })),
    eye: track(new THREE.MeshStandardMaterial({
      color: 0x136674,
      emissive: 0x51e0ff,
      emissiveIntensity: 1.65,
      roughness: 0.28,
    })),
    brow: track(new THREE.MeshStandardMaterial({
      color: 0x165163,
      emissive: 0x42b0ca,
      emissiveIntensity: 0.9,
      roughness: 0.39,
    })),
    core: track(new THREE.MeshStandardMaterial({
      color: 0x116257,
      emissive: 0x36e7be,
      emissiveIntensity: 1.23,
      roughness: 0.31,
    })),
    indicator: track(new THREE.MeshStandardMaterial({
      color: 0x795420,
      emissive: 0xffb046,
      emissiveIntensity: 1.05,
      roughness: 0.36,
    })),
  };
}
