import {
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  SphereGeometry,
  CircleGeometry,
} from 'three';
import { SB, sbMat, type StorybookPalette } from './palette';

export type StorybookTreeKind =
  | 'mango'
  | 'apple'
  | 'orange'
  | 'coconut'
  | 'pine'
  | 'sakura'
  | 'shade'
  | 'bush';

function sh(m: Mesh): Mesh {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Branching tapered trunk + multi-lobe volumetric clustered canopy (never plain spheres!). */
function clusteredCanopyTree(
  p: StorybookPalette,
  trunkH: number,
  leafHex: number,
  brightHex: number,
  fruitHex?: number,
  spread = 1.0,
): Group {
  const g = new Group();
  const trunk = sh(new Mesh(new CylinderGeometry(0.19, 0.34, trunkH, 10), p.wood));
  trunk.position.y = trunkH / 2;
  g.add(trunk);

  // Subtle branching limbs reaching into lobes
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    const limb = sh(new Mesh(new CylinderGeometry(0.08, 0.14, 1.1, 7), p.wood));
    limb.position.set(Math.cos(a) * 0.42 * spread, trunkH * 0.85, Math.sin(a) * 0.42 * spread);
    limb.rotation.z = -Math.cos(a) * 0.55;
    limb.rotation.x = Math.sin(a) * 0.55;
    g.add(limb);
  }

  const mDark = sbMat(leafHex, 0.8);
  const mBright = sbMat(brightHex, 0.74);
  const lobes: [number, number, number, number, boolean][] = [
    [0, trunkH + 1.15, 0, 1.38 * spread, true],
    [-0.95 * spread, trunkH + 0.65, 0.45 * spread, 1.02 * spread, false],
    [0.95 * spread, trunkH + 0.7, 0.35 * spread, 1.05 * spread, false],
    [0.1 * spread, trunkH + 0.62, -0.9 * spread, 1.08 * spread, false],
    [-0.55 * spread, trunkH + 1.5, -0.35 * spread, 0.88 * spread, true],
    [0.55 * spread, trunkH + 1.45, 0.45 * spread, 0.86 * spread, true],
  ];
  for (const [x, y, z, r, bright] of lobes) {
    const m = sh(new Mesh(new DodecahedronGeometry(r, 1), bright ? mBright : mDark));
    m.scale.set(1.06, 0.88, 1.02);
    m.position.set(x, y, z);
    g.add(m);
  }

  if (fruitHex !== undefined) {
    const fm = sbMat(fruitHex, 0.45);
    const spots: [number, number, number][] = [
      [0.85, trunkH + 0.9, 1.1],
      [-0.75, trunkH + 0.75, 1.15],
      [0.2, trunkH + 1.7, 1.05],
      [1.2, trunkH + 0.8, -0.4],
      [-1.1, trunkH + 0.95, -0.5],
      [0.1, trunkH + 0.85, -1.35],
    ];
    for (const [fx, fy, fz] of spots) {
      const fruit = new Mesh(new SphereGeometry(0.18, 8, 8), fm);
      fruit.position.set(fx * spread, fy, fz * spread);
      g.add(fruit);
    }
  }
  return g;
}

export function buildStorybookTree(kind: StorybookTreeKind, p: StorybookPalette): Group {
  switch (kind) {
    case 'mango':
      return clusteredCanopyTree(p, 2.5, SB.leafDark, SB.leafMid, SB.mangoGold, 1.08);
    case 'apple':
      return clusteredCanopyTree(p, 2.2, SB.leafDark, SB.leafBright, SB.appleRed, 0.96);
    case 'orange':
      return clusteredCanopyTree(p, 2.1, SB.leafMid, SB.leafBright, SB.orangeFruit, 0.94);
    case 'sakura':
      return clusteredCanopyTree(p, 2.3, SB.sakuraDeep, SB.sakuraSoft, undefined, 1.12);
    case 'shade':
      return clusteredCanopyTree(p, 2.8, SB.leafDark, SB.leafMid, undefined, 1.28);
    case 'coconut': {
      const g = new Group();
      const segs = 6;
      for (let i = 0; i < segs; i++) {
        const s = sh(new Mesh(new CylinderGeometry(0.19 - i * 0.015, 0.23 - i * 0.015, 0.85, 8), p.woodLight));
        s.position.set(Math.sin(i * 0.26) * 0.45, i * 0.78 + 0.4, 0);
        s.rotation.z = -0.14;
        g.add(s);
      }
      const topX = Math.sin(5 * 0.26) * 0.45 + 0.1;
      const topY = segs * 0.78;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const frond = sh(new Mesh(new SphereGeometry(1.1, 8, 6), i % 2 ? p.leafMid : p.leafBright));
        frond.scale.set(1.65, 0.14, 0.42);
        frond.position.set(topX + Math.cos(a) * 1.15, topY - 0.1, Math.sin(a) * 1.15);
        frond.rotation.y = -a;
        frond.rotation.z = -0.35;
        g.add(frond);
      }
      for (let i = 0; i < 3; i++) {
        const c = new Mesh(new SphereGeometry(0.18, 8, 8), p.woodDark);
        c.position.set(topX + Math.cos(i * 2.1) * 0.22, topY - 0.35, Math.sin(i * 2.1) * 0.22);
        g.add(c);
      }
      return g;
    }
    case 'pine': {
      const g = new Group();
      const trunk = sh(new Mesh(new CylinderGeometry(0.18, 0.3, 1.8, 8), p.woodDark));
      trunk.position.y = 0.9;
      g.add(trunk);
      const layers: [number, number, number][] = [
        [2.1, 1.75, 2.0],
        [3.35, 1.4, 1.85],
        [4.5, 1.0, 1.65],
        [5.45, 0.62, 1.35],
      ];
      layers.forEach(([y, r, h], idx) => {
        const tier = sh(new Mesh(new ConeGeometry(r, h, 9), idx % 2 === 0 ? p.leafDark : p.leafMid));
        tier.position.y = y;
        g.add(tier);
      });
      return g;
    }
    case 'bush': {
      const g = new Group();
      for (const [x, y, z, r] of [[0, 0.48, 0, 0.68], [-0.48, 0.38, 0.18, 0.5], [0.46, 0.36, -0.14, 0.48]] as const) {
        const b = sh(new Mesh(new DodecahedronGeometry(r, 1), p.leafMid));
        b.scale.y = 0.78;
        b.position.set(x, y, z);
        g.add(b);
      }
      const colors = [SB.flowerPink, SB.flowerYellow, SB.flowerBlue, SB.flowerLavender];
      for (let i = 0; i < 6; i++) {
        const fl = new Mesh(new SphereGeometry(0.1, 6, 6), sbMat(colors[i % colors.length]!, 0.55));
        fl.position.set(Math.cos(i * 1.1) * 0.55, 0.68 + (i % 2) * 0.14, Math.sin(i * 1.1) * 0.42);
        g.add(fl);
      }
      return g;
    }
  }
}

/** Reflective Storybook garden pond with smooth pebbles & wooden pier. */
export function buildStorybookPond(p: StorybookPalette): Group {
  const g = new Group();
  const water = new Mesh(new CircleGeometry(3.4, 28), p.water);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.08;
  g.add(water);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const stone = sh(new Mesh(new DodecahedronGeometry(0.45 + (i % 3) * 0.14, 1), i % 2 ? p.stone : p.stoneLight));
    stone.scale.set(1.2, 0.55, 1.0);
    stone.position.set(Math.cos(a) * 3.45, 0.18, Math.sin(a) * 3.45);
    g.add(stone);
  }
  const pier = sh(new Mesh(new CylinderGeometry(1.1, 1.1, 0.16, 4), p.woodLight));
  pier.position.set(0, 0.35, 3.0);
  g.add(pier);
  return g;
}

