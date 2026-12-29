import type { Camera } from 'three';
import type { Catalogue, Home } from '../net/api';
import { modelOf } from '../world/cottages';
import type { HomeState } from '../world/types';
import { begin, costOf, doorAt, draftOf, isChanged, keepDraft, keptDraft, move, moveWall, newKey, now, problemIn, putAway, removeWall, step, takeOut, wallNear, withFloor, withPiece, type Costs, type Draft, type Floor, type Look, type Piece, type Steps } from './draft';
import { boundsOf, onWall, problemOf, settle, SIZES, troubleWith, type Wall } from './plan';
import type { BuildStage, Picked } from './stage';

export type Tool = 'select' | 'wall' | 'door';
export type Side = 'inside' | 'outside';
/** What the session needs from the game around it. */
export interface Surroundings { camera: Camera; /** Shows the house from outside like this, or as it is. */ preview: (home: HomeState | null) => void; /** The name on the board over the gate. */ owner: string; /** Plot seed deciding the default starter house model. */ seed?: number; /** Looks at the inside or the outside. */ look: (side: Side) => void; /** The spot the camera looks at, in the drawing. */ centre: () => [number, number] }

/** One visit to the drawing board: the drawing with its history, what is selected, and the meaning of every touch. Nothing here is final; the server decides when the drawing is sent. */
export class BuildSession {
  readonly base: Draft; private steps: Steps; private live: Draft | null = null; floor = 0; tool: Tool = 'select'; picked: Picked = null; side: Side = 'inside'; /** The level shown outside; 0 is the present one. */ showing = 0; /** The style shown outside, or null for the present one. */ styling: number | null = null; readonly restored: boolean;
  onChange: () => void = () => {};
  private drag: { dx: number; dz: number } | null = null; private start: [number, number] | null = null; private sketch: Wall | null = null;
  constructor(readonly home: Home, readonly catalogue: Catalogue, readonly lot: number, private readonly stage: BuildStage, private readonly around: Surroundings, floor = 0) {
    this.base = draftOf(home); const kept = keptDraft(home.parcelId, this.base); this.restored = !!kept; this.steps = begin(this.base); if (kept) this.steps = step(this.steps, kept); this.floor = Math.min(floor, this.base.floors.length - 1); this.refresh();
  }
  /** Something is being dragged right now. */
  get busy() { return !!this.live; }
  get level() { return this.home.level; }
  get draft() { return this.live ?? now(this.steps); }
  get plan(): Floor { return this.draft.floors[this.floor]; }
  get changed() { return isChanged(this.base, this.draft); }
  get costs(): Costs { return costOf(this.catalogue, this.base, this.draft); }
  get problem() { return problemIn(this.level, this.draft); }
  get canUndo() { return this.steps.at > 0; }
  get canRedo() { return this.steps.at < this.steps.list.length - 1; }
  get piece(): Piece | null { const p = this.picked; return p?.what === 'piece' ? this.plan.items.find(i => i.key === p.key) ?? null : null; }
  /** Why the selected piece cannot stay where it is. */
  get trouble() { const p = this.piece; return p && troubleWith(this.level, this.floor, this.plan, this.plan.items, this.plan.items.indexOf(p)); }

  private refresh() {
    this.stage.object.visible = this.side === 'inside'; if (this.side === 'inside') this.stage.show(this.level, this.floor, this.plan, this.draft.look, this.picked, !!this.trouble, !!this.live, { build: this.styling ?? this.home.style, house: modelOf({ seed: this.around.seed ?? 0, house: this.draft.look.house }) });
    else { const l = this.draft.look; this.around.preview([this.lot, this.showing || this.level, l.wall, l.roof, l.door, l.fence, this.showing || this.styling !== null ? 0 : this.home.work?.level ?? 0, this.around.owner, l.house, this.styling ?? this.home.style]); }
    this.onChange();
  }
  private commit(d: Draft) { this.live = null; this.steps = step(this.steps, d); keepDraft(this.home.parcelId, this.base, d); this.refresh(); }
  private tryOut(d: Draft) { this.live = d; this.refresh(); }
  undo() { this.travel(-1); } redo() { this.travel(1); }
  private travel(by: -1 | 1) { this.steps = move(this.steps, by); this.live = null; this.picked = null; keepDraft(this.home.parcelId, this.base, this.draft); this.refresh(); }
  /** Back to the house as it is. */
  discard() { this.picked = null; this.commit(this.base); }
  select(p: Picked) { this.picked = p; this.refresh(); }
  setTool(t: Tool) { this.tool = t; this.picked = null; this.refresh(); }
  setFloor(f: number) { this.floor = f; this.picked = null; this.show('inside'); }
  show(side: Side, level = 0, style: number | null = null) { this.showing = level; this.styling = style; if (side === 'outside') this.picked = null; if (side !== this.side) { this.side = side; if (side === 'inside') this.around.preview(null); this.around.look(side); } this.refresh(); }
  setLook(change: Partial<Look>) { this.commit({ ...this.draft, look: { ...this.draft.look, ...change } }); }

  // --- furniture
  /** Finds a free spot near the middle of the view, against a wall where possible. */
  private spot(piece: Piece): Piece {
    const b = boundsOf(this.level), [cx, cz] = this.around.centre(), items = this.plan.items, spots: [number, number][] = []; for (let x = b.x0 + 0.2; x < b.x1; x += 0.4) for (let z = b.z0 + 0.2; z < b.z1; z += 0.4) spots.push([x, z]); spots.sort((p, q) => Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz));
    // The first place that leaves every way open; failing that, the first that is merely free.
    let free: Piece | null = null, tries = 0;
    for (const [x, z] of spots) { const put = { ...settle(this.level, this.plan, { ...piece, x, z }), key: piece.key, color: piece.color, id: piece.id } as Piece; if (!troubleWith(this.level, this.floor, this.plan, [...items, put], items.length)) { free ??= put; if (!problemOf(this.level, this.floor, this.plan, [...items, put])) return put; if (++tries > 60) break; } }
    return free ?? { ...piece, x: 0, z: 1 };
  }
  buy(kind: string) { if (!SIZES[kind]) return; const p = this.spot({ key: newKey(), kind, x: 0, z: 0, turn: 0, color: 0 }); this.picked = { what: 'piece', key: p.key }; this.commit(withPiece(this.draft, this.floor, p)); }
  fetch(stored: Piece) { const p = this.spot(stored); this.picked = { what: 'piece', key: p.key }; this.commit(takeOut(this.draft, this.floor, p)); }
  sellStored(stored: Piece) { const d = this.draft; this.commit({ ...d, stored: d.stored.filter(i => i.key !== stored.key), sold: [...d.sold, stored] }); }
  private change(change: Partial<Piece>) { const p = this.piece; if (p) this.commit(withPiece(this.draft, this.floor, { ...p, ...change })); }
  rotate() { const p = this.piece; if (p && p.kind !== 'picture') { const next = settle(this.level, this.plan, { ...p, turn: (p.turn + 1) % 4 }, 0.01, 0.12); this.change({ turn: next.turn, x: next.x, z: next.z }); } }
  nudge(dx: number, dz: number) { const p = this.piece; if (p) { const next = settle(this.level, this.plan, { ...p, x: p.x + dx, z: p.z + dz }, 0.01, 0); this.change({ x: next.x, z: next.z, turn: next.turn }); } }
  recolour(color: number) { this.change({ color }); }
  copy() { const p = this.piece; if (!p) return; const next = this.spot({ kind: p.kind, x: p.x, z: p.z, turn: p.turn, color: p.color, key: newKey() }); this.picked = { what: 'piece', key: next.key }; this.commit(withPiece(this.draft, this.floor, next)); }
  /** Removes whatever is selected. */
  remove(sell = false) {
    const p = this.picked, piece = this.piece, f = this.plan; if (!p) return; this.picked = null;
    if (piece) this.commit(putAway(this.draft, this.floor, piece, sell)); else if (p.what === 'wall') this.commit(withFloor(this.draft, this.floor, removeWall(f, p.at))); else if (p.what === 'door') this.commit(withFloor(this.draft, this.floor, { doors: f.doors.filter((_, k) => k !== p.at) }));
  }

  // --- touch
  private doorNear(x: number, z: number) { return this.plan.doors.findIndex(d => Math.hypot(d[0] - x, d[1] - z) < 0.55 && this.plan.walls.some(w => onWall(w, d) && (w[1] === w[3] ? Math.abs(d[1] - z) < 0.3 : Math.abs(d[0] - x) < 0.3))); }
  private under(x: number, y: number): Picked {
    const hit = this.stage.hit(this.around.camera, x, y); if (hit && 'key' in hit) return { what: 'piece', key: hit.key }; const at = hit ? hit.wall : this.stage.floorAt(this.around.camera, x, y); if (!at) return null;
    const door = this.doorNear(...at); if (door >= 0) return { what: 'door', at: door }; const wall = wallNear(this.plan, ...at, hit ? 0.3 : 0.2); return wall >= 0 ? { what: 'wall', at: wall } : null;
  }
  tap(x: number, y: number) {
    if (this.side !== 'inside') return; const at = this.stage.floorAt(this.around.camera, x, y);
    if (this.tool === 'door') { if (!at) return; const w = wallNear(this.plan, ...at, 0.6), d = w >= 0 ? doorAt(this.plan.walls[w], ...at) : null; if (d) { this.picked = { what: 'door', at: this.plan.doors.length }; this.tool = 'select'; this.commit(withFloor(this.draft, this.floor, { doors: [...this.plan.doors, d] })); } return; }
    if (this.tool === 'select') this.select(this.under(x, y));
  }
  /** A finger or button goes down. True when it takes hold of something, so the camera stays still. A finger must select before it moves things, or turning the view would push the furniture about. */
  grab(x: number, y: number, finger: boolean): boolean {
    if (this.side !== 'inside') return false; const at = this.stage.floorAt(this.around.camera, x, y); if (!at) return false;
    if (this.tool === 'wall') { this.start = this.corner(...at); return true; } if (this.tool === 'door') return false;
    const under = this.under(x, y), same = under && this.picked && under.what === this.picked.what && (under.what === 'piece' ? under.key === (this.picked as { key: string }).key : under.at === (this.picked as { at: number }).at); if (!under || (finger && !same)) return false;
    if (!same) { this.picked = under; this.refresh(); } const p = this.piece, [ox, oz] = p ? [p.x, p.z] : at; this.drag = { dx: ox - at[0], dz: oz - at[1] }; return true;
  }
  dragTo(x: number, y: number) {
    const at = this.stage.floorAt(this.around.camera, x, y); if (!at) return;
    if (this.start) { this.sketch = this.straight(this.start, at); this.stage.sketch(this.sketch); return; } if (!this.drag || !this.picked) return;
    const d = now(this.steps), f = d.floors[this.floor], p = this.picked;
    if (p.what === 'piece') { const piece = f.items.find(i => i.key === p.key); if (piece) this.tryOut(withPiece(d, this.floor, { ...piece, ...settle(this.level, f, { ...piece, x: at[0] + this.drag.dx, z: at[1] + this.drag.dz }) })); }
    else if (p.what === 'wall') { const w = f.walls[p.at], b = boundsOf(this.level), l = w[1] === w[3], v = Math.round((l ? at[1] : at[0]) * 10) / 10; this.tryOut(withFloor(d, this.floor, moveWall(f, p.at, l ? Math.min(b.z1 - 0.3, Math.max(b.z0 + 0.3, v)) : Math.min(b.x1 - 0.3, Math.max(b.x0 + 0.3, v))))); }
    else { const w = f.walls.find(q => onWall(q, f.doors[p.at])), next = w && doorAt(w, ...at); if (next) this.tryOut(withFloor(d, this.floor, { doors: f.doors.map((q, k) => (k === p.at ? next : q)) })); }
  }
  drop() {
    const w = this.sketch; this.start = this.sketch = null; this.drag = null;
    if (w) { if (Math.abs(w[2] - w[0]) + Math.abs(w[3] - w[1]) >= 0.5) { this.picked = { what: 'wall', at: this.plan.walls.length }; this.tool = 'select'; this.commit(withFloor(this.draft, this.floor, { walls: [...this.plan.walls, w] })); } else this.refresh(); return; }
    if (this.live) this.commit(this.live); else this.refresh();
  }
  /** Wall ends catch the grid, the outer walls and walls that are already there. */
  private corner(x: number, z: number): [number, number] {
    const b = boundsOf(this.level), near = (v: number, marks: number[], lo: number, hi: number) => { const c = Math.min(hi, Math.max(lo, v)); return marks.filter(m => Math.abs(m - c) < 0.3).sort((p, q) => Math.abs(p - c) - Math.abs(q - c))[0] ?? Math.round(c * 10) / 10; }, w = this.plan.walls;
    return [near(x, [b.x0, b.x1, ...w.filter(q => q[0] === q[2]).map(q => q[0])], b.x0, b.x1), near(z, [b.z0, b.z1, ...w.filter(q => q[1] === q[3]).map(q => q[1])], b.z0, b.z1)];
  }
  private straight([x0, z0]: [number, number], to: [number, number]): Wall { const [x1, z1] = this.corner(...to); return Math.abs(to[0] - x0) > Math.abs(to[1] - z0) ? [x0, z0, x1, z0] : [x0, z0, x0, z1]; }
}
