import { BufferAttribute, BufferGeometry } from 'three';
import type { V3 } from './shell';

export type Piece = 'paint' | 'trim' | 'glass' | 'wheel';
/** levels[0] is for close by, levels[1] for the rest of the street. */
export interface VehicleParts { name: string; levels: Record<Piece, BufferGeometry>[]; wheels: { x: number; z: number; radius: number }[]; plates: { front: V3; back: V3 }; driver: V3; lean: number }
interface Header { models: { name: string; wheels: VehicleParts['wheels']; plates: VehicleParts['plates']; driver: V3; lean: number; levels: Record<Piece, { vertices: number; indices: number; at: number }>[] }[] }

/** Reads the file written by Tools/art/build-vehicles.mjs: a JSON header, then for every mesh positions, normals, looks and indices. */
export function unpack(file: ArrayBuffer): VehicleParts[] {
  const size = new DataView(file).getUint32(0, true), header: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))), base = 4 + size;
  const mesh = (m: { vertices: number; indices: number; at: number }) => {
    const g = new BufferGeometry(); let at = base + m.at; g.setAttribute('position', new BufferAttribute(new Float32Array(file.slice(at, at += m.vertices * 12)), 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(file.slice(at, at += m.vertices * 4)), 4, true)); g.setIndex(new BufferAttribute(new Uint16Array(file.slice(at, at += m.indices * 2)), 1)); g.setAttribute('look', new BufferAttribute(new Uint8Array(file.slice(at, at + m.vertices)), 1)); g.computeBoundingSphere(); return g;
  };
  return header.models.map(m => ({ ...m, levels: m.levels.map(l => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, mesh(v)])) as Record<Piece, BufferGeometry>) }));
}
export async function loadVehicles(): Promise<VehicleParts[]> { const r = await fetch('/assets/world/vehicles.bin'); if (!r.ok) throw new Error(`Cannot load the vehicles (${r.status})`); return unpack(await r.arrayBuffer()); }
