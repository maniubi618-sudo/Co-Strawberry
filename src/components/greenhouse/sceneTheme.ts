import * as THREE from 'three';

export const sceneTheme = {
  colors: {
    stageBg: '#e7edf1',
    stagePanel: 'rgba(251, 250, 247, 0.82)',
    stageLine: 'rgba(83, 111, 136, 0.22)',
    stageText: '#20262a',
    stageMuted: '#56626c',
    cyan: '#536f88',
    mint: '#6f879c',
    amber: '#c58a45',
    coral: '#b75a4b',
    frame: '#8c9892',
    leaf: '#3f7a55',
    soil: '#5c4937',
    film: '#eef4e9',
    strawberry: '#c84236'
  },
  materials: {
    ground: new THREE.MeshStandardMaterial({ color: '#d8e0e7', roughness: 0.95, metalness: 0.01 }),
    aisle: new THREE.MeshStandardMaterial({ color: '#c9d3dc', roughness: 0.9, metalness: 0.02 }),
    curb: new THREE.MeshStandardMaterial({ color: '#bfc7ce', roughness: 0.9, metalness: 0.02 }),
    frame: new THREE.MeshStandardMaterial({
      color: '#9ba7a0',
      roughness: 0.42,
      metalness: 0.72,
      envMapIntensity: 0.45
    }),
    bedFrame: new THREE.MeshStandardMaterial({ color: '#536f88', roughness: 0.78, metalness: 0.08 }),
    bedDeck: new THREE.MeshStandardMaterial({ color: '#fbfaf7', roughness: 0.68, metalness: 0.02 }),
    bedPlant: new THREE.MeshStandardMaterial({ color: '#3f7a55', roughness: 0.86, metalness: 0.01 }),
    irrigation: new THREE.MeshStandardMaterial({ color: '#20231f', roughness: 0.72, metalness: 0.08 }),
    water: new THREE.MeshPhysicalMaterial({
      color: '#6fb7bf',
      roughness: 0.16,
      metalness: 0.02,
      transmission: 0.15,
      transparent: true,
      opacity: 0.48
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#f2f7ee',
      transparent: true,
      opacity: 0.12,
      roughness: 0.5,
      metalness: 0.01,
      transmission: 0.18,
      thickness: 0.04,
      side: THREE.FrontSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      envMapIntensity: 0.34
    }),
    innerFilm: new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.035,
      roughness: 0.52,
      metalness: 0.01,
      transmission: 0.08,
      side: THREE.FrontSide,
      depthWrite: false
    })
  }
} as const;
