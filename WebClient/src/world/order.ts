import type { Object3D, WebGLRenderer } from 'three';

interface Item { id: number; groupOrder: number; renderOrder: number; z: number; materialVariant?: number; material: { id: number }; object: Object3D & { isSkinnedMesh?: boolean } }
/** What covers most is drawn first: people, then whatever stands up and throws a shadow, and the ground under all of it last. */
const rank = (o: Item['object']) => (o.isSkinnedMesh ? 0 : o.castShadow ? 1 : 2);
/** The usual order of three (as few changes of material as possible, then from near to far), but by what covers what. The picture is the same; far fewer dots are painted that are then painted over. */
export function byCover(a: Item, b: Item): number {
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || rank(a.object) - rank(b.object) || a.material.id - b.material.id || (a.materialVariant ?? 0) - (b.materialVariant ?? 0) || a.z - b.z || a.id - b.id;
}
export const orderByCover = (r: WebGLRenderer) => r.setOpaqueSort(byCover as never);
