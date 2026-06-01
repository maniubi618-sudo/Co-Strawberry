import * as THREE from 'three';

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function createCanvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function createBrushedMetalMaps() {
  const size = 512;

  const roughnessMap = createCanvasTexture(size, (ctx) => {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = (y * size + x) * 4;
        const stripe = (Math.sin((x / size) * Math.PI * 64) + 1) * 0.5;
        const noise = (Math.random() * 0.2 + stripe * 0.12) * 255;
        const v = Math.round(clamp01(0.55 + noise / 255 - 0.08) * 255);
        img.data[i + 0] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  const normalMap = createCanvasTexture(size, (ctx) => {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = (y * size + x) * 4;
        const stripe = Math.sin((x / size) * Math.PI * 96) * 0.5;
        const nx = clamp01(0.5 + stripe * 0.12);
        const ny = 0.5;
        img.data[i + 0] = Math.round(nx * 255);
        img.data[i + 1] = Math.round(ny * 255);
        img.data[i + 2] = 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  if (roughnessMap) {
    roughnessMap.repeat.set(2, 2);
  }
  if (normalMap) {
    normalMap.repeat.set(2, 2);
  }

  return { roughnessMap, normalMap };
}

const cachedMaps = typeof window !== 'undefined' ? createBrushedMetalMaps() : { roughnessMap: null, normalMap: null };

export function makeMetalMaterial({
  color = '#b9c5d4',
  roughness = 0.55,
  metalness = 0.95
}: {
  color?: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat: 0.15,
    clearcoatRoughness: 0.6,
    roughnessMap: cachedMaps.roughnessMap ?? undefined,
    normalMap: cachedMaps.normalMap ?? undefined,
    normalScale: new THREE.Vector2(0.4, 0.12)
  });
}

export function makePlasticMaterial({
  color = '#2b3a52',
  roughness = 0.78
}: {
  color?: THREE.ColorRepresentation;
  roughness?: number;
}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.05,
    clearcoat: 0.05,
    clearcoatRoughness: 0.8
  });
}

export function makeRubberMaterial(color: THREE.ColorRepresentation = '#0f1724') {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0.02 });
}

export function makeEmissiveMaterial({
  color,
  intensity = 1
}: {
  color: THREE.ColorRepresentation;
  intensity?: number;
}) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.35,
    metalness: 0.05
  });
}

