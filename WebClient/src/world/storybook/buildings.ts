import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  type Material,
} from 'three';
import { SB, sbMat, type StorybookPalette } from './palette';

export type StorybookBuildingKind =
  | 'sb_cottage'
  | 'sb_two_story'
  | 'sb_modern'
  | 'sb_timber'
  | 'sb_farm_shop'
  | 'sb_cafe'
  | 'sb_barn'
  | 'sb_windmill'
  | 'sb_chicken_coop'
  | 'sb_cow_shed';

function shadow(m: Mesh): Mesh {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Layered stepped tile roof: individual overhanging tile courses + ridge cap (never a plain wedge!). */
function layeredTileRoof(
  w: number,
  d: number,
  baseY: number,
  h: number,
  tileMat: Material,
  litMat: Material,
  trimMat: Material,
  courses = 5,
): Group {
  const g = new Group();
  const halfW = w / 2 + 0.35;
  const slopeLen = Math.hypot(halfW, h);
  const angle = Math.atan2(h, halfW);
  for (const side of [-1, 1]) {
    const slope = new Group();
    slope.position.set(0, baseY + h, 0);
    slope.rotation.z = side * -angle;
    const deck = shadow(new Mesh(new BoxGeometry(slopeLen, 0.16, d + 0.7), trimMat));
    deck.position.set((side * slopeLen) / 2, -0.06, 0);
    slope.add(deck);
    for (let i = 0; i < courses; i++) {
      const f = (i + 0.5) / courses;
      const row = shadow(new Mesh(new BoxGeometry(slopeLen / courses + 0.08, 0.11, d + 0.82), i % 2 === 0 ? tileMat : litMat));
      row.position.set(side * f * slopeLen, 0.06 + (courses - i) * 0.008, 0);
      row.rotation.z = side * 0.08;
      slope.add(row);
    }
    g.add(slope);
  }
  const ridge = shadow(new Mesh(new CylinderGeometry(0.14, 0.14, d + 0.9, 10), litMat));
  ridge.rotation.x = Math.PI / 2;
  ridge.position.set(0, baseY + h + 0.08, 0);
  g.add(ridge);
  return g;
}

/** Framed cozy window with recessed glass, mullions, shutters, and flower box. */
function cozyWindow(p: StorybookPalette, x: number, y: number, z: number, rotY = 0, w = 1.05, h = 1.1, flowerBox = true): Group {
  const g = new Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.add(shadow(new Mesh(new BoxGeometry(w + 0.16, h + 0.16, 0.12), p.woodDark)));
  const pane = new Mesh(new BoxGeometry(w - 0.04, h - 0.04, 0.08), p.glass);
  pane.position.z = 0.03;
  g.add(pane);
  const vBar = new Mesh(new BoxGeometry(0.06, h, 0.14), p.white);
  const hBar = new Mesh(new BoxGeometry(w, 0.06, 0.14), p.white);
  vBar.position.z = hBar.position.z = 0.05;
  g.add(vBar, hBar);
  if (flowerBox) {
    const box = shadow(new Mesh(new BoxGeometry(w + 0.12, 0.2, 0.34), p.wood));
    box.position.set(0, -h / 2 - 0.12, 0.16);
    g.add(box);
    for (let i = -1; i <= 1; i++) {
      const leaf = new Mesh(new SphereGeometry(0.15, 8, 6), p.leafBright);
      leaf.position.set(i * 0.28, -h / 2 + 0.03, 0.18);
      g.add(leaf);
      const fl = new Mesh(new SphereGeometry(0.065, 6, 6), sbMat(i === 0 ? SB.flowerYellow : i < 0 ? SB.flowerPink : SB.flowerBlue, 0.6));
      fl.position.set(i * 0.28, -h / 2 + 0.14, 0.24);
      g.add(fl);
    }
  }
  return g;
}

function cozyDoor(p: StorybookPalette, x: number, y: number, z: number, rotY = 0): Group {
  const g = new Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.add(shadow(new Mesh(new BoxGeometry(1.18, 2.05, 0.16), p.woodDark)));
  const leaf = shadow(new Mesh(new BoxGeometry(0.98, 1.9, 0.14), p.wood));
  leaf.position.z = 0.04;
  g.add(leaf);
  const knob = new Mesh(new SphereGeometry(0.065, 8, 8), p.lantern);
  knob.position.set(0.32, 0, 0.14);
  g.add(knob);
  const step = shadow(new Mesh(new BoxGeometry(1.5, 0.22, 0.72), p.stoneLight));
  step.position.set(0, -0.95, 0.36);
  g.add(step);
  const lamp = new Mesh(new SphereGeometry(0.13, 8, 8), p.lantern);
  lamp.position.set(0.76, 0.48, 0.24);
  g.add(lamp);
  return g;
}

function stoneChimney(p: StorybookPalette, x: number, y: number, z: number, h = 2.6): Group {
  const g = new Group();
  g.position.set(x, y, z);
  const shaft = shadow(new Mesh(new BoxGeometry(0.85, h, 0.85), p.stone));
  shaft.position.y = h / 2;
  g.add(shaft);
  const cap = shadow(new Mesh(new BoxGeometry(1.08, 0.24, 1.08), p.stoneLight));
  cap.position.y = h + 0.08;
  g.add(cap);
  return g;
}

function baseFoundation(p: StorybookPalette, w: number, d: number): Mesh {
  const m = shadow(new Mesh(new BoxGeometry(w + 0.5, 0.48, d + 0.5), p.stone));
  m.position.y = 0.24;
  return m;
}

function stripedAwning(w: number, d: number, colorA: number, colorB: number, count = 7): Group {
  const g = new Group();
  const sw = w / count;
  const matA = sbMat(colorA, 0.7);
  const matB = sbMat(colorB, 0.7);
  for (let i = 0; i < count; i++) {
    const seg = shadow(new Mesh(new BoxGeometry(sw, 0.12, d), i % 2 === 0 ? matA : matB));
    seg.position.set(-w / 2 + (i + 0.5) * sw, 0, d / 2);
    seg.rotation.x = 0.32;
    g.add(seg);
  }
  return g;
}

function gardenRim(p: StorybookPalette, w: number, d: number): Group {
  const g = new Group();
  for (const sx of [-1, 1]) {
    const hedge = shadow(new Mesh(new SphereGeometry(0.62, 10, 8), p.leafMid));
    hedge.scale.set(1.3, 0.72, 0.85);
    hedge.position.set(sx * (w / 2 - 0.6), 0.38, d / 2 + 0.45);
    g.add(hedge);
  }
  return g;
}

/** Builds any of the 10 distinct handcrafted Storybook 3D Cozy Farming World buildings. */
export function buildStorybookBuilding(kind: StorybookBuildingKind, p: StorybookPalette): Group {
  const g = new Group();
  g.name = kind;

  switch (kind) {
    case 'sb_cottage': {
      g.add(baseFoundation(p, 5.6, 4.6));
      const body = shadow(new Mesh(new BoxGeometry(5.6, 3.0, 4.6), p.cream));
      body.position.y = 1.98;
      g.add(body);
      // Corner timber beams
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const post = shadow(new Mesh(new BoxGeometry(0.24, 3.05, 0.24), p.wood));
        post.position.set(sx * 2.75, 1.98, sz * 2.25);
        g.add(post);
      }
      g.add(layeredTileRoof(5.6, 4.6, 3.4, 2.1, p.terracotta, p.terracottaLit, p.woodDark, 5));
      g.add(cozyDoor(p, -0.4, 1.48, 2.32));
      g.add(cozyWindow(p, 1.45, 2.0, 2.32));
      g.add(cozyWindow(p, -1.9, 2.0, 2.32, 0, 0.85, 0.95));
      g.add(cozyWindow(p, 2.82, 2.0, 0, Math.PI / 2));
      g.add(cozyWindow(p, -2.82, 2.0, 0, -Math.PI / 2));
      g.add(stoneChimney(p, 1.65, 3.6, -1.1, 2.5));
      g.add(gardenRim(p, 5.6, 4.6));
      break;
    }

    case 'sb_two_story': {
      g.add(baseFoundation(p, 5.8, 5.0));
      const f1 = shadow(new Mesh(new BoxGeometry(5.8, 2.7, 5.0), p.cream));
      f1.position.y = 1.83;
      const f2 = shadow(new Mesh(new BoxGeometry(6.1, 2.6, 5.2), p.peach));
      f2.position.y = 4.48;
      g.add(f1, f2);
      g.add(layeredTileRoof(6.1, 5.2, 5.75, 2.2, p.slateBlue, sbMat(SB.slateBlueLit, 0.6), p.woodDark, 5));
      // Wooden balcony with turned rail
      const balDeck = shadow(new Mesh(new BoxGeometry(3.2, 0.18, 1.1), p.wood));
      balDeck.position.set(1.0, 3.22, 3.0);
      g.add(balDeck);
      const balRail = shadow(new Mesh(new BoxGeometry(3.2, 0.1, 0.1), p.woodDark));
      balRail.position.set(1.0, 4.05, 3.5);
      g.add(balRail);
      for (let i = 0; i < 6; i++) {
        const b = new Mesh(new CylinderGeometry(0.04, 0.04, 0.82, 6), p.wood);
        b.position.set(-0.45 + i * 0.58, 3.63, 3.5);
        g.add(b);
      }
      g.add(cozyDoor(p, -1.35, 1.48, 2.52));
      g.add(cozyWindow(p, 1.25, 1.9, 2.52));
      g.add(cozyWindow(p, -1.35, 4.5, 2.62));
      g.add(cozyWindow(p, 1.2, 4.5, 2.62, 0, 1.15, 1.15, false));
      g.add(stoneChimney(p, -1.8, 5.9, -1.2, 2.4));
      g.add(gardenRim(p, 5.8, 5.0));
      break;
    }

    case 'sb_modern': {
      g.add(baseFoundation(p, 6.2, 5.2));
      const base = shadow(new Mesh(new BoxGeometry(6.2, 2.9, 5.0), p.white));
      base.position.y = 1.93;
      const upper = shadow(new Mesh(new BoxGeometry(5.6, 2.7, 4.8), p.woodLight));
      upper.position.set(-0.5, 4.72, -0.2);
      const roof = shadow(new Mesh(new BoxGeometry(6.4, 0.28, 5.4), p.white));
      roof.position.set(-0.2, 6.18, -0.1);
      g.add(base, upper, roof);
      // Big glass curtain walls & green roof planters
      const glassWall = new Mesh(new BoxGeometry(3.1, 2.25, 0.14), p.glass);
      glassWall.position.set(1.2, 1.75, 2.5);
      const upGlass = new Mesh(new BoxGeometry(3.0, 2.0, 0.14), p.glass);
      upGlass.position.set(-0.6, 4.75, 2.22);
      g.add(glassWall, upGlass);
      for (let i = 0; i < 4; i++) {
        const bush = shadow(new Mesh(new SphereGeometry(0.5, 10, 8), p.leafBright));
        bush.position.set(-2.0 + i * 1.15, 6.62, 1.4);
        g.add(bush);
      }
      g.add(cozyDoor(p, -1.7, 1.48, 2.52));
      g.add(gardenRim(p, 6.2, 5.2));
      break;
    }

    case 'sb_timber': {
      g.add(baseFoundation(p, 5.8, 4.8));
      const body = shadow(new Mesh(new BoxGeometry(5.8, 3.3, 4.8), p.cream));
      body.position.y = 2.13;
      g.add(body);
      // Exposed X-brace timber framing
      for (const sx of [-1, 1]) {
        const diag = shadow(new Mesh(new BoxGeometry(0.16, 3.3, 0.14), p.woodDark));
        diag.position.set(sx * 1.8, 2.13, 2.42);
        diag.rotation.z = sx * 0.42;
        g.add(diag);
      }
      const midBeam = shadow(new Mesh(new BoxGeometry(6.0, 0.22, 5.0), p.woodDark));
      midBeam.position.y = 3.6;
      g.add(midBeam);
      g.add(layeredTileRoof(5.8, 4.8, 3.7, 2.4, p.moss, p.leafMid, p.woodDark, 5));
      g.add(cozyDoor(p, 0, 1.48, 2.42));
      g.add(cozyWindow(p, -1.8, 2.1, 2.42));
      g.add(cozyWindow(p, 1.8, 2.1, 2.42));
      g.add(stoneChimney(p, -1.9, 4.1, -1.2, 2.4));
      g.add(gardenRim(p, 5.8, 4.8));
      break;
    }

    case 'sb_farm_shop': {
      g.add(baseFoundation(p, 6.0, 5.0));
      const body = shadow(new Mesh(new BoxGeometry(6.0, 3.2, 5.0), p.cream));
      body.position.y = 2.08;
      g.add(body);
      g.add(layeredTileRoof(6.0, 5.0, 3.65, 2.0, p.roofRed, p.terracottaLit, p.woodDark, 5));
      const awning = stripedAwning(5.6, 1.65, SB.roofRed, SB.awningWhite, 8);
      awning.position.set(0, 2.95, 2.45);
      g.add(awning);
      // Produce display crates out front
      for (let i = -1; i <= 1; i++) {
        const crate = shadow(new Mesh(new BoxGeometry(1.1, 0.55, 0.65), p.woodLight));
        crate.position.set(i * 1.45, 0.72, 2.95);
        g.add(crate);
        const fruit = new Mesh(new SphereGeometry(0.28, 8, 6), sbMat(i === 0 ? SB.carrotOrange : i < 0 ? SB.tomatoRed : SB.cabbageGreen, 0.6));
        fruit.scale.set(1.3, 0.6, 0.85);
        fruit.position.set(i * 1.45, 1.05, 2.95);
        g.add(fruit);
      }
      // Round roof sign board
      const sign = shadow(new Mesh(new CylinderGeometry(0.68, 0.68, 0.14, 18), p.white));
      sign.rotation.x = Math.PI / 2;
      sign.position.set(0, 4.25, 2.65);
      const signRim = new Mesh(new TorusGeometry(0.68, 0.08, 8, 18), p.wood);
      signRim.position.set(0, 4.25, 2.65);
      g.add(sign, signRim);
      g.add(cozyDoor(p, -1.6, 1.48, 2.52));
      g.add(cozyWindow(p, 1.2, 2.0, 2.52, 0, 1.9, 1.2, false));
      break;
    }

    case 'sb_cafe': {
      g.add(baseFoundation(p, 5.8, 4.8));
      const body = shadow(new Mesh(new BoxGeometry(5.8, 3.4, 4.8), p.cream));
      body.position.y = 2.18;
      g.add(body);
      const trimRoof = shadow(new Mesh(new BoxGeometry(6.1, 0.35, 5.1), p.cafeBrown));
      trimRoof.position.y = 3.92;
      g.add(trimRoof);
      g.add(layeredTileRoof(5.6, 4.6, 4.05, 1.6, p.moss, p.leafMid, p.cafeBrown, 4));
      const awning = stripedAwning(5.2, 1.4, SB.mossRoof, SB.awningWhite, 7);
      awning.position.set(0, 2.85, 2.4);
      g.add(awning);
      // Giant cute coffee cup emblem on roof
      const cup = shadow(new Mesh(new CylinderGeometry(0.45, 0.34, 0.58, 14), p.white));
      cup.position.set(0, 4.62, 2.25);
      const saucer = new Mesh(new CylinderGeometry(0.62, 0.52, 0.1, 14), p.cafeBrown);
      saucer.position.set(0, 4.3, 2.25);
      g.add(cup, saucer);
      // Outdoor patio umbrella + table
      const pole = new Mesh(new CylinderGeometry(0.05, 0.05, 2.2, 6), p.woodDark);
      pole.position.set(2.2, 1.5, 3.4);
      const umb = shadow(new Mesh(new ConeGeometry(1.15, 0.45, 10), p.white));
      umb.position.set(2.2, 2.6, 3.4);
      const table = shadow(new Mesh(new CylinderGeometry(0.55, 0.55, 0.08, 12), p.woodLight));
      table.position.set(2.2, 1.05, 3.4);
      g.add(pole, umb, table);
      g.add(cozyDoor(p, -1.2, 1.48, 2.42));
      g.add(cozyWindow(p, 1.1, 2.0, 2.42, 0, 1.8, 1.25));
      break;
    }

    case 'sb_barn': {
      g.add(baseFoundation(p, 7.2, 5.8));
      const body = shadow(new Mesh(new BoxGeometry(7.2, 3.8, 5.8), p.brick));
      body.position.y = 2.38;
      g.add(body);
      g.add(layeredTileRoof(7.2, 5.8, 4.2, 2.6, p.roofRed, p.terracotta, p.woodDark, 6));
      // Large double barn doors with X cross-beams
      const door = shadow(new Mesh(new BoxGeometry(2.6, 2.8, 0.16), p.woodDark));
      door.position.set(0, 1.88, 2.94);
      g.add(door);
      for (const s of [-1, 1]) {
        const beam = new Mesh(new BoxGeometry(0.14, 3.1, 0.2), p.white);
        beam.position.set(0, 1.88, 2.98);
        beam.rotation.z = s * 0.72;
        g.add(beam);
      }
      // Side grain silo
      const silo = shadow(new Mesh(new CylinderGeometry(1.35, 1.35, 6.2, 16), p.stoneLight));
      silo.position.set(4.5, 3.1, -0.5);
      const siloCap = shadow(new Mesh(new SphereGeometry(1.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), p.metal));
      siloCap.position.set(4.5, 6.2, -0.5);
      g.add(silo, siloCap);
      break;
    }

    case 'sb_windmill': {
      const tower = shadow(new Mesh(new CylinderGeometry(1.45, 2.25, 7.2, 16), p.cream));
      tower.position.y = 3.6;
      const base = shadow(new Mesh(new CylinderGeometry(2.38, 2.55, 1.2, 16), p.stone));
      base.position.y = 0.6;
      const cap = shadow(new Mesh(new ConeGeometry(1.75, 2.2, 16), p.roofRed));
      cap.position.y = 8.25;
      g.add(base, tower, cap);
      g.add(cozyDoor(p, 0, 1.48, 2.25));
      g.add(cozyWindow(p, 0, 4.2, 1.88, 0, 0.9, 1.0, false));
      // Rotating 4-blade wooden sails group (named 'sails' so animation loop rotates it!)
      const sails = new Group();
      sails.name = 'sails';
      sails.position.set(0, 6.2, 1.65);
      const hub = new Mesh(new CylinderGeometry(0.32, 0.32, 0.5, 10), p.woodDark);
      hub.rotation.x = Math.PI / 2;
      sails.add(hub);
      for (let i = 0; i < 4; i++) {
        const arm = new Group();
        arm.rotation.z = (i * Math.PI) / 2;
        const spar = shadow(new Mesh(new BoxGeometry(0.18, 4.2, 0.14), p.woodDark));
        spar.position.y = 2.1;
        const cloth = shadow(new Mesh(new BoxGeometry(1.05, 3.0, 0.06), p.white));
        cloth.position.set(0.55, 2.4, 0.05);
        arm.add(spar, cloth);
        sails.add(arm);
      }
      g.add(sails);
      break;
    }

    case 'sb_chicken_coop': {
      g.add(baseFoundation(p, 3.2, 2.4));
      const box = shadow(new Mesh(new BoxGeometry(3.0, 1.6, 2.2), p.woodLight));
      box.position.y = 1.28;
      g.add(box);
      g.add(layeredTileRoof(3.0, 2.2, 2.05, 1.05, p.terracotta, p.terracottaLit, p.woodDark, 3));
      const opening = new Mesh(new BoxGeometry(0.65, 0.72, 0.14), p.woodDark);
      opening.position.set(0, 0.95, 1.12);
      const ramp = shadow(new Mesh(new BoxGeometry(0.62, 0.08, 1.1), p.wood));
      ramp.position.set(0, 0.38, 1.6);
      ramp.rotation.x = 0.42;
      g.add(opening, ramp);
      break;
    }

    case 'sb_cow_shed': {
      g.add(baseFoundation(p, 5.4, 3.6));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = shadow(new Mesh(new CylinderGeometry(0.14, 0.16, 2.6, 8), p.woodDark));
          post.position.set(sx * 2.4, 1.75, sz * 1.5);
          g.add(post);
        }
      }
      const backWall = shadow(new Mesh(new BoxGeometry(5.2, 2.4, 0.25), p.wood));
      backWall.position.set(0, 1.65, -1.55);
      const trough = shadow(new Mesh(new BoxGeometry(3.6, 0.55, 0.8), p.woodLight));
      trough.position.set(0, 0.7, 1.1);
      g.add(backWall, trough, layeredTileRoof(5.2, 3.4, 2.9, 1.45, p.slateBlue, sbMat(SB.slateBlueLit, 0.6), p.woodDark, 4));
      break;
    }
  }

  return g;
}

