import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { SB, sbMat, type StorybookPalette } from './palette';

export type StorybookCropKind =
  | 'carrot'
  | 'tomato'
  | 'strawberry'
  | 'pumpkin'
  | 'cabbage'
  | 'corn'
  | 'potato'
  | 'watermelon';

export type StorybookPropKind =
  | 'hoe'
  | 'shovel'
  | 'watering_can'
  | 'harvest_basket'
  | 'wheelbarrow'
  | 'wood_crate'
  | 'workbench'
  | 'tractor'
  | 'scarecrow'
  | 'well'
  | 'fence'
  | 'stone_bridge'
  | 'postbox'
  | 'lamp_post';

function sh(m: Mesh): Mesh {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 8 distinct handcrafted 3D farm crop models (scale `growth` in 0..1!). */
export function buildStorybookCrop(kind: StorybookCropKind, p: StorybookPalette, growth = 1): Group {
  const g = new Group();
  const s = Math.max(0.2, Math.min(1.2, growth));
  const mound = new Mesh(new SphereGeometry(0.45, 10, 6), p.soil);
  mound.scale.set(1, 0.36, 1);
  mound.position.y = 0.06;
  g.add(mound);

  const plant = new Group();
  plant.scale.setScalar(s);

  switch (kind) {
    case 'carrot': {
      const root = sh(new Mesh(new ConeGeometry(0.14, 0.42, 10), sbMat(SB.carrotOrange, 0.65)));
      root.rotation.x = Math.PI;
      root.position.y = 0.14;
      plant.add(root);
      for (let i = 0; i < 4; i++) {
        const frond = sh(new Mesh(new ConeGeometry(0.09, 0.48, 6), p.leafBright));
        frond.position.set(Math.cos(i * 1.57) * 0.07, 0.48, Math.sin(i * 1.57) * 0.07);
        frond.rotation.z = Math.cos(i * 1.57) * 0.32;
        plant.add(frond);
      }
      break;
    }
    case 'tomato': {
      const stake = new Mesh(new CylinderGeometry(0.03, 0.035, 1.05, 6), p.woodLight);
      stake.position.y = 0.52;
      const bush = sh(new Mesh(new DodecahedronGeometry(0.36, 1), p.leafMid));
      bush.position.y = 0.52;
      plant.add(stake, bush);
      const tm = sbMat(SB.tomatoRed, 0.35);
      for (const [x, y, z] of [[0.28, 0.58, 0.2], [-0.25, 0.46, 0.24], [0.1, 0.72, -0.25]] as const) {
        const t = new Mesh(new SphereGeometry(0.11, 8, 8), tm);
        t.position.set(x, y, z);
        plant.add(t);
      }
      break;
    }
    case 'strawberry': {
      const bush = sh(new Mesh(new DodecahedronGeometry(0.3, 1), p.leafDark));
      bush.scale.y = 0.68;
      bush.position.y = 0.24;
      plant.add(bush);
      const sm = sbMat(SB.strawberryRed, 0.42);
      for (let i = 0; i < 4; i++) {
        const berry = new Mesh(new ConeGeometry(0.075, 0.16, 7), sm);
        berry.rotation.x = Math.PI;
        berry.position.set(Math.cos(i * 1.57) * 0.25, 0.24, Math.sin(i * 1.57) * 0.25);
        plant.add(berry);
      }
      break;
    }
    case 'pumpkin': {
      const pm = sbMat(SB.pumpkinOrange, 0.62);
      for (let i = 0; i < 4; i++) {
        const rib = sh(new Mesh(new SphereGeometry(0.28, 10, 8), pm));
        rib.scale.set(0.9, 0.72, 1.15);
        rib.rotation.y = (i * Math.PI) / 4;
        rib.position.y = 0.26;
        plant.add(rib);
      }
      const stem = new Mesh(new CylinderGeometry(0.04, 0.06, 0.22, 6), p.leafDark);
      stem.position.y = 0.52;
      plant.add(stem);
      break;
    }
    case 'cabbage': {
      const cm = sbMat(SB.cabbageGreen, 0.72);
      const core = sh(new Mesh(new SphereGeometry(0.3, 10, 8), cm));
      core.scale.y = 0.8;
      core.position.y = 0.26;
      plant.add(core);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const leaf = sh(new Mesh(new SphereGeometry(0.22, 8, 6), i % 2 ? p.leafBright : p.leafMid));
        leaf.scale.set(1.0, 0.5, 0.72);
        leaf.position.set(Math.cos(a) * 0.28, 0.18, Math.sin(a) * 0.28);
        leaf.rotation.y = -a;
        plant.add(leaf);
      }
      break;
    }
    case 'corn': {
      const stalk = sh(new Mesh(new CylinderGeometry(0.045, 0.065, 1.35, 7), p.leafMid));
      stalk.position.y = 0.68;
      const cob = new Mesh(new CylinderGeometry(0.09, 0.075, 0.36, 8), sbMat(SB.cornYellow, 0.58));
      cob.position.set(0.14, 0.8, 0.05);
      cob.rotation.z = -0.35;
      plant.add(stalk, cob);
      break;
    }
    case 'potato': {
      const pm = sbMat(SB.potatoTan, 0.85);
      for (const [x, y, z] of [[-0.14, 0.14, 0.1], [0.16, 0.13, -0.05], [0, 0.18, -0.14]] as const) {
        const t = sh(new Mesh(new SphereGeometry(0.13, 8, 8), pm));
        t.scale.set(1.2, 0.8, 0.9);
        t.position.set(x, y, z);
        plant.add(t);
      }
      const top = sh(new Mesh(new DodecahedronGeometry(0.24, 1), p.leafMid));
      top.position.y = 0.38;
      plant.add(top);
      break;
    }
    case 'watermelon': {
      const melon = sh(new Mesh(new SphereGeometry(0.32, 12, 10), sbMat(SB.watermelonGreen, 0.44)));
      melon.scale.set(1.18, 0.88, 0.96);
      melon.position.y = 0.28;
      plant.add(melon);
      for (let i = -1; i <= 1; i++) {
        const band = new Mesh(new TorusGeometry(0.29, 0.025, 6, 14), p.leafBright);
        band.position.set(0, 0.28, i * 0.12);
        plant.add(band);
      }
      break;
    }
  }
  g.add(plant);
  return g;
}

/** 14 distinct interactive Storybook 3D farm tools, props, bridge, and vehicles. */
export function buildStorybookProp(kind: StorybookPropKind, p: StorybookPalette): Group {
  const g = new Group();
  switch (kind) {
    case 'hoe': {
      const handle = sh(new Mesh(new CylinderGeometry(0.032, 0.035, 1.35, 7), p.woodLight));
      handle.position.y = 0.68;
      const blade = sh(new Mesh(new BoxGeometry(0.3, 0.16, 0.05), p.metal));
      blade.position.set(0.14, 1.3, 0);
      g.add(handle, blade);
      break;
    }
    case 'shovel': {
      const handle = sh(new Mesh(new CylinderGeometry(0.032, 0.035, 1.25, 7), p.woodLight));
      handle.position.y = 0.62;
      const scoop = sh(new Mesh(new ConeGeometry(0.18, 0.36, 4), p.metal));
      scoop.scale.z = 0.28;
      scoop.position.y = 0.18;
      g.add(handle, scoop);
      break;
    }
    case 'watering_can': {
      const body = sh(new Mesh(new CylinderGeometry(0.22, 0.26, 0.38, 12), sbMat(SB.skyBlue, 0.42)));
      body.position.y = 0.2;
      const spout = sh(new Mesh(new CylinderGeometry(0.04, 0.07, 0.36, 8), sbMat(SB.skyBlue, 0.42)));
      spout.position.set(0.26, 0.28, 0);
      spout.rotation.z = -0.9;
      const handle = new Mesh(new TorusGeometry(0.18, 0.035, 6, 12), p.metal);
      handle.position.set(-0.22, 0.24, 0);
      g.add(body, spout, handle);
      break;
    }
    case 'harvest_basket': {
      const basket = sh(new Mesh(new CylinderGeometry(0.38, 0.28, 0.34, 12), p.woodLight));
      basket.position.y = 0.17;
      g.add(basket);
      for (const [fx, fz, col] of [[-0.12, 0.08, SB.carrotOrange], [0.14, 0.06, SB.tomatoRed], [0, -0.1, SB.appleRed], [0.1, -0.05, SB.orangeFruit]] as const) {
        const fr = new Mesh(new SphereGeometry(0.13, 8, 8), sbMat(col, 0.45));
        fr.position.set(fx, 0.36, fz);
        g.add(fr);
      }
      break;
    }
    case 'wheelbarrow': {
      const tray = sh(new Mesh(new BoxGeometry(0.85, 0.42, 1.1), p.wood));
      tray.position.y = 0.56;
      const wheel = sh(new Mesh(new CylinderGeometry(0.26, 0.26, 0.12, 12), p.metal));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.26, 0.55);
      g.add(tray, wheel);
      for (const sx of [-0.32, 0.32]) {
        const arm = new Mesh(new CylinderGeometry(0.035, 0.035, 1.4, 6), p.woodDark);
        arm.rotation.x = Math.PI / 2 - 0.15;
        arm.position.set(sx, 0.52, -0.35);
        g.add(arm);
      }
      break;
    }
    case 'wood_crate': {
      const crate = sh(new Mesh(new BoxGeometry(0.9, 0.72, 0.9), p.woodLight));
      crate.position.y = 0.36;
      g.add(crate);
      for (const y of [0.18, 0.54]) {
        const band = new Mesh(new BoxGeometry(0.94, 0.08, 0.94), p.woodDark);
        band.position.y = y;
        g.add(band);
      }
      break;
    }
    case 'workbench': {
      const top = sh(new Mesh(new BoxGeometry(1.8, 0.14, 0.9), p.woodLight));
      top.position.y = 0.88;
      g.add(top);
      for (const sx of [-0.75, 0.75]) for (const sz of [-0.35, 0.35]) {
        const leg = sh(new Mesh(new BoxGeometry(0.12, 0.88, 0.12), p.woodDark));
        leg.position.set(sx, 0.44, sz);
        g.add(leg);
      }
      break;
    }
    case 'tractor': {
      const red = sbMat(SB.roofRed, 0.4);
      const body = sh(new Mesh(new BoxGeometry(1.3, 0.9, 2.3), red));
      body.position.y = 0.95;
      const cab = sh(new Mesh(new BoxGeometry(1.25, 1.1, 1.15), red));
      cab.position.set(0, 1.85, -0.55);
      const win = new Mesh(new BoxGeometry(1.1, 0.7, 1.2), p.glass);
      win.position.set(0, 1.9, -0.55);
      g.add(body, cab, win);
      for (const [x, z, r] of [[-0.78, -0.6, 0.58], [0.78, -0.6, 0.58], [-0.7, 0.85, 0.36], [0.7, 0.85, 0.36]] as const) {
        const w = sh(new Mesh(new CylinderGeometry(r, r, 0.28, 14), p.metal));
        w.rotation.z = Math.PI / 2;
        w.position.set(x, r, z);
        g.add(w);
      }
      break;
    }
    case 'scarecrow': {
      const post = sh(new Mesh(new CylinderGeometry(0.06, 0.08, 2.1, 6), p.woodDark));
      post.position.y = 1.05;
      const cross = new Mesh(new CylinderGeometry(0.05, 0.05, 1.4, 6), p.woodDark);
      cross.rotation.z = Math.PI / 2;
      cross.position.y = 1.48;
      const shirt = sh(new Mesh(new BoxGeometry(0.65, 0.72, 0.35), sbMat(SB.slateBlue, 0.8)));
      shirt.position.y = 1.32;
      const head = sh(new Mesh(new SphereGeometry(0.28, 10, 8), sbMat(SB.potatoTan, 0.85)));
      head.position.y = 1.92;
      const hat = sh(new Mesh(new ConeGeometry(0.45, 0.42, 10), sbMat(SB.cornYellow, 0.78)));
      hat.position.y = 2.28;
      g.add(post, cross, shirt, head, hat);
      break;
    }
    case 'well': {
      const rim = sh(new Mesh(new CylinderGeometry(0.95, 1.02, 1.0, 14), p.stone));
      rim.position.y = 0.5;
      const water = new Mesh(new CylinderGeometry(0.75, 0.75, 0.1, 14), p.water);
      water.position.y = 0.78;
      g.add(rim, water);
      for (const sx of [-0.82, 0.82]) {
        const post = sh(new Mesh(new CylinderGeometry(0.08, 0.08, 2.1, 6), p.woodDark));
        post.position.set(sx, 1.4, 0);
        g.add(post);
      }
      const roof = sh(new Mesh(new ConeGeometry(1.45, 1.15, 4), p.slateBlue));
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 2.75;
      g.add(roof);
      break;
    }
    case 'fence': {
      for (const sx of [-1, 0, 1]) {
        const post = sh(new Mesh(new BoxGeometry(0.18, 1.05, 0.18), p.woodLight));
        post.position.set(sx * 1.1, 0.52, 0);
        g.add(post);
      }
      for (const y of [0.35, 0.76]) {
        const rail = sh(new Mesh(new BoxGeometry(2.4, 0.14, 0.08), p.wood));
        rail.position.set(0, y, 0);
        g.add(rail);
      }
      break;
    }
    case 'stone_bridge': {
      const deck = sh(new Mesh(new BoxGeometry(4.8, 0.5, 3.0), p.stoneLight));
      deck.position.y = 1.05;
      g.add(deck);
      for (const sx of [-1.85, 1.85]) {
        const pier = sh(new Mesh(new BoxGeometry(1.1, 1.25, 3.1), p.stone));
        pier.position.set(sx, 0.52, 0);
        g.add(pier);
      }
      for (const sz of [-1.38, 1.38]) {
        const rail = sh(new Mesh(new BoxGeometry(4.8, 0.78, 0.24), p.stone));
        rail.position.set(0, 1.58, sz);
        g.add(rail);
      }
      break;
    }
    case 'postbox': {
      const body = sh(new Mesh(new CylinderGeometry(0.28, 0.28, 1.15, 12), sbMat(SB.roofRed, 0.45)));
      body.position.y = 0.58;
      const top = sh(new Mesh(new SphereGeometry(0.28, 12, 8), sbMat(SB.roofRed, 0.45)));
      top.position.y = 1.15;
      g.add(body, top);
      break;
    }
    case 'lamp_post': {
      const pole = sh(new Mesh(new CylinderGeometry(0.07, 0.13, 3.2, 10), p.metal));
      pole.position.y = 1.6;
      const bulb = new Mesh(new SphereGeometry(0.22, 10, 8), p.lantern);
      bulb.position.y = 3.35;
      const cap = new Mesh(new ConeGeometry(0.32, 0.24, 8), p.metal);
      cap.position.y = 3.55;
      g.add(pole, bulb, cap);
      break;
    }
  }
  return g;
}

