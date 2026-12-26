import { CanvasTexture, Group, type Material, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Builder } from './builder';
import { SURFACE } from './material';
import { underLamps } from './night';
import { KERB } from './streets';
import { rgb, type TaxiStand } from './types';

/** The cars at a stand are green, and stand this far from its middle: the same places as WorldMap.Waiting. */
export const TAXI_PAINT = 0x3fa877, TAXI_PLACES = [-3.1, 3.1] as const, TAXI_LIFT = KERB + 0.035;
/** How close to a stand the key opens the list of places. The server decides with Taxi.AtStand. */
export const AT_STAND = 12;
export const atStand = (stands: readonly TaxiStand[], x: number, z: number) => stands.find(s => Math.abs(s.x - x) + Math.abs(s.z - z) <= AT_STAND) ?? null;
/** Trees, lamps and benches leave this room free. */
export const inBay = (stands: readonly TaxiStand[], x: number, z: number) => stands.some(s => x > s.x - 7.5 && x < s.x + 5.5 && Math.abs(z - s.z) < 7.6);

/** Bays, posts and lit signs of all taxi stands. The cars themselves are drawn with the traffic. */
export function buildStands(stands: readonly TaxiStand[], surface: Material): Group {
  const group = new Group(); if (!stands.length) return group; const b = new Builder(), boards: PlaneGeometry[] = [], white = rgb(0xf4f2ea), green = rgb(TAXI_PAINT), dark = rgb(0x5f4636);
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number, kind: typeof SURFACE[keyof typeof SURFACE], color: ReturnType<typeof rgb>) => b.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], kind, color);
  for (const { x, z } of stands) {
    flat(x - 7, x + 1.5, z - 6.4, z + 6.4, KERB + 0.028, SURFACE.asphalt, rgb(0xf0e6dc)); b.face([[x - 7.55, 0.012, z + 6.8], [x - 7, KERB + 0.028, z + 6.4], [x - 7, KERB + 0.028, z - 6.4], [x - 7.55, 0.012, z - 6.8]], SURFACE.concrete, rgb(0xf0e0c6));
    for (const q of [-6.2, 0, 6.2]) flat(x - 1.35, x + 1.35, z + q - 0.05, z + q + 0.05, KERB + 0.036, SURFACE.plain, white); flat(x + 1.3, x + 1.4, z - 6.2, z + 6.2, KERB + 0.036, SURFACE.plain, white);
    // The post with the lit sign, and the lamp on each roof.
    const px = x + 2.1, pz = z - 5.6; b.lathe(px, pz, [[0.2, KERB], [0.2, KERB + 0.15], [0.09, KERB + 0.35], [0.08, 3.5]], 12, SURFACE.plain, rgb(0xfff1d8)); b.box(px - 0.1, px + 0.1, 3.5, 4.3, pz - 0.95, pz + 0.95, SURFACE.plain, green, 'ftblrk');
    for (const [side, turn] of [[-1, -Math.PI / 2], [1, Math.PI / 2]] as const) { const p = new PlaneGeometry(1.8, 0.7); p.rotateY(turn); p.translate(px + side * 0.108, 3.9, pz); boards.push(p); }
    for (const q of TAXI_PLACES) { const y = TAXI_LIFT + 1.44; b.box(x - 0.36, x + 0.36, y, y + 0.05, z + q - 0.22, z + q - 0.02, SURFACE.plain, dark, 'ftblrk'); for (const [face, turn] of [[-1, Math.PI], [1, 0]] as const) { const p = new PlaneGeometry(0.62, 0.17); p.rotateY(turn); p.translate(x, y + 0.135, z + q - 0.12 + face * 0.075); boards.push(p); } b.box(x - 0.33, x + 0.33, y + 0.05, y + 0.22, z + q - 0.19, z + q - 0.05, SURFACE.lamp, white, 'tlr'); }
  }
  const ground = new Mesh(b.build(), surface); ground.receiveShadow = ground.castShadow = true; group.add(ground);
  const c = document.createElement('canvas'); c.width = 512; c.height = 200; const g = c.getContext('2d')!; g.fillStyle = '#3fa877'; g.fillRect(0, 0, 512, 200); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(12, 12, 488, 176); g.fillStyle = '#fff'; g.font = '800 136px "Be Vietnam Pro", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', 256, 108);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
  group.add(new Mesh(mergeGeometries(boards), underLamps(new MeshStandardMaterial({ map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.35, roughness: 0.5 })) as never)); return group;
}
