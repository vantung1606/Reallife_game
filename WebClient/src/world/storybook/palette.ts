import { MeshStandardMaterial, type ColorRepresentation } from 'three';

/**
 * High-Quality Storybook 3D – Cozy Farming World design tokens.
 * Warm, natural, sunlit palette (no neon, no washed-out pastel).
 */
export const SB = {
  // Greens & Foliage
  grassBase: 0x5c9e3f,
  grassLush: 0x458030,
  grassSun: 0x7cb846,
  mossRoof: 0x557d40,
  leafDark: 0x3b6e2c,
  leafMid: 0x5c9a3d,
  leafBright: 0x85bd47,
  sakuraDeep: 0xe6729c,
  sakuraSoft: 0xf7a8c4,

  // Wood & Earth
  woodWarm: 0x8c5730,
  woodDark: 0x5b3720,
  woodLight: 0xb98555,
  soilRich: 0x6f4729,
  soilDry: 0x9b704a,
  stoneWarm: 0x9c9587,
  stoneLight: 0xc2bbb0,
  stoneDark: 0x6e6960,

  // Plaster & Walls
  creamWall: 0xf2e6cf,
  warmWhite: 0xfaf5ea,
  peachWall: 0xecc4a0,
  sageWall: 0xc8d9bf,
  brickWarm: 0xb45c3c,

  // Roofs & Accents
  terracotta: 0xc95432,
  terracottaLit: 0xe06c44,
  slateBlue: 0x466b9b,
  slateBlueLit: 0x5f85b8,
  roofRed: 0xc03e32,
  awningWhite: 0xfaf6ef,
  cafeBrown: 0x5c3a24,

  // Sky, Sun & Water
  skyBlue: 0x4f9ee8,
  skyHaze: 0xb9e0fc,
  sunGold: 0xffce54,
  waterTeal: 0x3894b8,
  waterDeep: 0x266a8c,
  lanternGlow: 0xffcf6e,

  // Crops & Fruit
  carrotOrange: 0xed7b24,
  tomatoRed: 0xd93829,
  strawberryRed: 0xe03249,
  pumpkinOrange: 0xe67322,
  cabbageGreen: 0x69b34c,
  cornYellow: 0xf4c430,
  potatoTan: 0xc4955c,
  watermelonGreen: 0x2d7a36,
  mangoGold: 0xf2a922,
  appleRed: 0xd6362d,
  orangeFruit: 0xf08519,
  flowerYellow: 0xf7cf45,
  flowerPink: 0xf28db2,
  flowerBlue: 0x69a7f0,
  flowerLavender: 0x9b82dc,
} as const;

export function sbMat(color: ColorRepresentation, roughness = 0.72, metalness = 0.04): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

export function sbEmissiveMat(color: ColorRepresentation, emissive: ColorRepresentation, intensity = 1.2): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.35 });
}

export function sbGlassMat(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: 0x7cb8d9,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.72,
  });
}

export function sbWaterMat(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: SB.waterTeal,
    roughness: 0.14,
    metalness: 0.35,
    transparent: true,
    opacity: 0.88,
  });
}

/** Shared materials for Storybook 3D builds (disposed cleanly when scene unloads). */
export interface StorybookPalette {
  cream: MeshStandardMaterial;
  white: MeshStandardMaterial;
  peach: MeshStandardMaterial;
  wood: MeshStandardMaterial;
  woodDark: MeshStandardMaterial;
  woodLight: MeshStandardMaterial;
  stone: MeshStandardMaterial;
  stoneLight: MeshStandardMaterial;
  soil: MeshStandardMaterial;
  grass: MeshStandardMaterial;
  leafDark: MeshStandardMaterial;
  leafMid: MeshStandardMaterial;
  leafBright: MeshStandardMaterial;
  terracotta: MeshStandardMaterial;
  terracottaLit: MeshStandardMaterial;
  slateBlue: MeshStandardMaterial;
  moss: MeshStandardMaterial;
  roofRed: MeshStandardMaterial;
  cafeBrown: MeshStandardMaterial;
  brick: MeshStandardMaterial;
  glass: MeshStandardMaterial;
  water: MeshStandardMaterial;
  metal: MeshStandardMaterial;
  lantern: MeshStandardMaterial;
  dispose: () => void;
}

export function createStorybookPalette(): StorybookPalette {
  const list: MeshStandardMaterial[] = [];
  const make = (m: MeshStandardMaterial): MeshStandardMaterial => { list.push(m); return m; };
  const p: StorybookPalette = {
    cream: make(sbMat(SB.creamWall, 0.82)),
    white: make(sbMat(SB.warmWhite, 0.76)),
    peach: make(sbMat(SB.peachWall, 0.8)),
    wood: make(sbMat(SB.woodWarm, 0.78)),
    woodDark: make(sbMat(SB.woodDark, 0.84)),
    woodLight: make(sbMat(SB.woodLight, 0.74)),
    stone: make(sbMat(SB.stoneWarm, 0.9)),
    stoneLight: make(sbMat(SB.stoneLight, 0.86)),
    soil: make(sbMat(SB.soilRich, 0.95)),
    grass: make(sbMat(SB.grassBase, 0.92)),
    leafDark: make(sbMat(SB.leafDark, 0.82)),
    leafMid: make(sbMat(SB.leafMid, 0.78)),
    leafBright: make(sbMat(SB.leafBright, 0.74)),
    terracotta: make(sbMat(SB.terracotta, 0.68)),
    terracottaLit: make(sbMat(SB.terracottaLit, 0.65)),
    slateBlue: make(sbMat(SB.slateBlue, 0.64)),
    moss: make(sbMat(SB.mossRoof, 0.86)),
    roofRed: make(sbMat(SB.roofRed, 0.66)),
    cafeBrown: make(sbMat(SB.cafeBrown, 0.72)),
    brick: make(sbMat(SB.brickWarm, 0.86)),
    glass: make(sbGlassMat()),
    water: make(sbWaterMat()),
    metal: make(sbMat(0x4a5562, 0.42, 0.62)),
    lantern: make(sbEmissiveMat(SB.lanternGlow, SB.sunGold, 1.4)),
    dispose: () => { for (const m of list) m.dispose(); },
  };
  return p;
}

