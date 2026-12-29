/** The shape of a player's house and the rules for walls and furniture: the same as HomePlan.cs on the server, which has the last word. */
export type Wall = [x0: number, z0: number, x1: number, z1: number];
export type Door = [x: number, z: number];
export interface Walls { walls: Wall[]; doors: Door[] }
export interface Placed { kind: string; x: number; z: number; turn: number; color?: number }
export interface Box { x0: number; z0: number; x1: number; z1: number }
export const SIDE = 4.2, FRONT = 3.7, THICKNESS = 0.12, DOOR_WIDTH = 1, BODY = 0.3, LEVELS = 7, MAX_ITEMS = 80;
const GRID = 0.1, POCKET = 1.2, MAX_WALLS = 40, MAX_DOORS = 20, SHAPES = [[1, 0], [1, 3.5], [2, 3.5], [2, 5.5], [3, 5.5], [4, 5.5], [5, 5.5]] as const;

/** Width along x and depth along z before turning. Kinds with a zero size do not block the way. */
export const SIZES: Record<string, readonly [number, number]> = {
  desk: [1.6, 0.8], chair: [0.5, 0.5], counter: [2, 0.7], bar: [2.4, 0.8], shelf: [2, 0.45], gondola: [2.4, 0.9], hospitalbed: [1.1, 2.1], bed: [1.7, 2.1], sofa: [2, 0.9], table: [0.9, 0.9], dining: [1.6, 0.9], cabinet: [1, 0.5], plant: [0.5, 0.5], machine: [2.2, 1.4], crate: [1.2, 1], conveyor: [4, 0.9],
  kitchen: [2.6, 0.65], fridge: [0.75, 0.7], tv: [1.6, 0.4], wardrobe: [1.4, 0.6], bench: [1.8, 0.5], sorter: [2.4, 0.6], singlebed: [1.02, 2.06], toilet: [0.42, 0.7], basin: [0.62, 0.5], shower: [0.92, 0.92], floorlamp: [0.4, 0.4], 
  armchair: [0.9, 0.85], coffeetable: [1.1, 0.6], bookcase: [1.2, 0.4], piano: [1.5, 0.65], aquarium: [1.2, 0.45], fireplace: [1.5, 0.5], vanity: [1.1, 0.5], bathtub: [1.7, 0.8], washer: [0.65, 0.65], gamedesk: [1.6, 0.8], treadmill: [0.8, 1.7], firtree: [1.1, 1.1],
  chandelier: [0, 0], luggagecart: [1.0, 0.65], displaycase: [1.6, 0.6], loungechair: [0.85, 0.85], minibar: [0.9, 0.5], sculpture: [0.7, 0.7],
  cocktailbar: [2.4, 0.8], bottles: [2.4, 0.45], stool: [0.45, 0.45], djbooth: [2.6, 1], speaker: [0.8, 0.7], dancefloor: [0, 0],
  board: [0, 0], rug: [0, 0], picture: [0, 0]
};
const extent = (kind: string) => (kind === 'rug' ? [2.4, 1.7] : kind === 'picture' ? [1.1, 0.06] : SIZES[kind]) as readonly [number, number];
const box = (x0: number, z0: number, x1: number, z1: number): Box => ({ x0, z0, x1, z1 }), overlaps = (a: Box, b: Box, slack = 0.02) => a.x1 - slack > b.x0 && b.x1 - slack > a.x0 && a.z1 - slack > b.z0 && b.z1 - slack > a.z0;

export const floorsOf = (level: number) => SHAPES[level - 1][0];
export const boundsOf = (level: number): Box => box(-SIDE, -FRONT - SHAPES[level - 1][1], SIDE, FRONT);
export const STAIRS = box(0.6, -5, 3.2, -4), FOOT: Door = [3.65, -4.5], HEAD: Door = [0.12, -4.5], ENTRANCE: Door = [0, 2.4];
const FOOTING = box(3.2, -5, SIDE, -4), LANDING = box(-0.4, -5, 0.6, -4), HALLWAY = box(-0.75, 2.2, 0.75, FRONT), goesUp = (level: number, floor: number) => floor + 1 < floorsOf(level);

const along = (w: Wall) => Math.abs(w[1] - w[3]) < 1e-9;
export function onWall(w: Wall, d: Door): boolean {
  const l = along(w), a = l ? Math.min(w[0], w[2]) : Math.min(w[1], w[3]), b = l ? Math.max(w[0], w[2]) : Math.max(w[1], w[3]), at = l ? d[0] : d[1], off = l ? d[1] - w[1] : d[0] - w[0];
  return Math.abs(off) < 0.01 && at - DOOR_WIDTH / 2 > a - 0.01 && at + DOOR_WIDTH / 2 < b + 0.01;
}
/** Turns centre lines into the pieces of wall that stand and the openings between them. */
export function cut(plan: Walls): { solid: Box[]; open: Box[] } {
  const half = THICKNESS / 2, solid: Box[] = [], open: Box[] = [];
  for (const w of plan.walls) {
    const l = along(w), to = l ? Math.max(w[0], w[2]) : Math.max(w[1], w[3]), fixed = l ? w[1] : w[0]; let from = l ? Math.min(w[0], w[2]) : Math.min(w[1], w[3]); const piece = (a: number, b: number) => (l ? box(a, fixed - half, b, fixed + half) : box(fixed - half, a, fixed + half, b));
    for (const at of plan.doors.filter(d => onWall(w, d)).map(d => (l ? d[0] : d[1])).sort((a, b) => a - b)) { if (at - DOOR_WIDTH / 2 - from > 0.02) solid.push(piece(from, at - DOOR_WIDTH / 2)); open.push(piece(at - DOOR_WIDTH / 2, at + DOOR_WIDTH / 2)); from = at + DOOR_WIDTH / 2; }
    if (to - from > 0.02) solid.push(piece(from, to));
  }
  return { solid, open };
}
export const wallLength = (plan: Walls) => plan.walls.reduce((n, w) => n + Math.abs(w[2] - w[0]) + Math.abs(w[3] - w[1]), 0);
export function spaceOf(i: Placed): Box { let [w, d] = extent(i.kind); if (i.turn % 2) [w, d] = [d, w]; return box(i.x - w / 2, i.z - d / 2, i.x + w / 2, i.z + d / 2); }

/** Why this floor cannot be built or furnished like this, in words for the player; null when it can. */
export function problemOf(level: number, floor: number, plan: Walls, items: readonly Placed[]): string | null {
  if (floor < 0 || floor >= floorsOf(level)) return 'Nhà chưa có tầng này.';
  const room = boundsOf(level), wrong = problemOfWalls(plan, room); if (wrong) return wrong;
  const { solid: walls, open } = cut(plan), kept = keptClear(level, floor), solid = [...walls], tall = floorsOf(level) > 1; if (tall) solid.push(STAIRS);
  if (walls.some(w => kept.some(k => overlaps(k, w)) || (tall && overlaps(STAIRS, w)))) return 'Tường đang chắn cửa chính hoặc cầu thang.';
  if (items.length > MAX_ITEMS) return `Mỗi tầng đặt được nhiều nhất ${MAX_ITEMS} món.`;
  const placed: Box[] = []; for (const i of items) { const why = problemOfItem(i, { room, walls, open, kept, solid, tall, placed }); if (why) return why; if (SIZES[i.kind][0]) placed.push(spaceOf(i)); }
  return closed(level, floor, room, [...solid, ...placed]) ? 'Có chỗ bị bịt kín, không đi vào được. Hãy mở cửa hoặc dời đồ.' : null;
}
interface Setting { room: Box; walls: Box[]; open: Box[]; kept: Box[]; solid: Box[]; tall: boolean; placed: Box[] }
function keptClear(level: number, floor: number): Box[] { const tall = floorsOf(level) > 1; return [...(floor === 0 ? [HALLWAY] : []), ...(tall && goesUp(level, floor) ? [FOOTING] : []), ...(tall && floor > 0 ? [LANDING] : [])]; }
function problemOfItem(i: Placed, { room, walls, open, kept, solid, tall, placed }: Setting): string | null {
  const size = SIZES[i.kind]; if (!size || i.turn < 0 || i.turn > 3 || !Number.isFinite(i.x) || !Number.isFinite(i.z)) return 'Món đồ không hợp lệ.';
  const s = spaceOf(i); if (s.x0 < room.x0 - 0.03 || s.z0 < room.z0 - 0.03 || s.x1 > room.x1 + 0.03 || s.z1 > room.z1 + 0.03) return 'Có món đồ nằm ngoài nhà.';
  if (!size[0]) { if (i.kind === 'picture' && !hangs(i, room, walls)) return 'Tranh phải treo sát tường.'; return i.kind === 'rug' && tall && overlaps(s, STAIRS) ? 'Thảm không trải được dưới cầu thang.' : null; }
  if (kept.some(k => overlaps(k, s))) return 'Phải chừa lối đi trước cửa chính và hai đầu cầu thang.';
  if (solid.some(w => overlaps(w, s))) return 'Có món đồ chạm vào tường hoặc cầu thang.'; if (open.some(o => overlaps(o, s))) return 'Có món đồ chắn cửa phòng.'; return placed.some(p => overlaps(p, s)) ? 'Có hai món đồ chồng lên nhau.' : null;
}
/** The reason one piece cannot stand where it is, looking only at what touches it. */
export function troubleWith(level: number, floor: number, plan: Walls, items: readonly Placed[], index: number): string | null {
  const { solid: walls, open } = cut(plan), tall = floorsOf(level) > 1; return problemOfItem(items[index], { room: boundsOf(level), walls, open, kept: keptClear(level, floor), solid: tall ? [...walls, STAIRS] : walls, tall, placed: items.filter((i, k) => k !== index && SIZES[i.kind]?.[0]).map(spaceOf) });
}
function problemOfWalls(plan: Walls, room: Box): string | null {
  if (plan.walls.length > MAX_WALLS || plan.doors.length > MAX_DOORS) return 'Quá nhiều tường hoặc cửa trong một tầng.';
  for (const w of plan.walls) {
    if (Math.abs(w[0] - w[2]) > 1e-9 && Math.abs(w[1] - w[3]) > 1e-9) return 'Tường phải thẳng theo chiều nhà.'; if (Math.abs(w[2] - w[0]) + Math.abs(w[3] - w[1]) < 0.3) return 'Có đoạn tường quá ngắn.';
    if (Math.min(w[0], w[2]) < room.x0 - 0.01 || Math.max(w[0], w[2]) > room.x1 + 0.01 || Math.min(w[1], w[3]) < room.z0 - 0.01 || Math.max(w[1], w[3]) > room.z1 + 0.01) return 'Có đoạn tường nằm ngoài nhà.';
  }
  if (plan.doors.some(d => !plan.walls.some(w => onWall(w, d)))) return 'Cửa phải nằm trọn trên một bức tường.';
  return plan.doors.some((d, i) => plan.doors.some((e, k) => k < i && Math.abs(d[0] - e[0]) + Math.abs(d[1] - e[1]) < DOOR_WIDTH)) ? 'Hai cửa quá sát nhau.' : null;
}
/** Direction towards the back of a piece: at turn 0 the wall lies at lower z. */
export const backOf = (turn: number): [number, number] => ([[0, -1], [-1, 0], [0, 1], [1, 0]] as [number, number][])[turn];
function hangs(i: Placed, r: Box, walls: Box[]) { const [dx, dz] = backOf(i.turn), x = i.x + dx * 0.08, z = i.z + dz * 0.08; return x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1 || walls.some(w => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1); }
/** Walks through the floor from its entrance; true when more than a corner cannot be reached. */
function closed(level: number, floor: number, room: Box, solid: Box[]): boolean {
  const nx = Math.round((room.x1 - room.x0) / GRID), nz = Math.round((room.z1 - room.z0) / GRID), free = new Uint8Array(nx * nz); let left = 0;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const x = room.x0 + (i + 0.5) * GRID, z = room.z0 + (k + 0.5) * GRID; if (x > room.x0 + BODY && x < room.x1 - BODY && z > room.z0 + BODY && z < room.z1 - BODY && !solid.some(s => x > s.x0 - BODY && x < s.x1 + BODY && z > s.z0 - BODY && z < s.z1 + BODY)) { free[i * nz + k] = 1; left++; } }
  const cell = ([x, z]: Door) => Math.trunc((x - room.x0) / GRID) * nz + Math.trunc((z - room.z0) / GRID), start = cell(floor === 0 ? ENTRANCE : HEAD); if (!free[start]) return true;
  const queue = [start]; free[start] = 0; left--; for (let at = queue.pop(); at !== undefined; at = queue.pop()) { const i = Math.floor(at / nz), k = at % nz; for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) { if (a < 0 || b < 0 || a >= nx || b >= nz || !free[a * nz + b]) continue; free[a * nz + b] = 0; left--; queue.push(a * nz + b); } }
  return (goesUp(level, floor) && !!free[cell(FOOT)]) || left * GRID * GRID > POCKET;
}

const round = (v: number) => Math.round(v * 100) / 100;
/** Puts a dragged piece on the grid, then flush against a wall that is close; a picture jumps onto the nearest wall and turns its back to it. */
export function settle(level: number, plan: Walls, item: Placed, grid = 0.1, reach = 0.22): Placed {
  const room = boundsOf(level), walls = cut(plan).solid; if (item.kind === 'picture') return hang(item, room, walls);
  let { x, z } = item; const s0 = spaceOf(item), w = (s0.x1 - s0.x0) / 2, d = (s0.z1 - s0.z0) / 2; x = Math.min(room.x1 - w, Math.max(room.x0 + w, Math.round(x / grid) * grid)); z = Math.min(room.z1 - d, Math.max(room.z0 + d, Math.round(z / grid) * grid));
  const touching = (a: number, b: number, c: number, e: number) => a < e && c < b, nearest = (v: number, options: number[]) => options.filter(o => Math.abs(o - v) < reach).sort((p, q) => Math.abs(p - v) - Math.abs(q - v))[0] ?? v;
  x = nearest(x, [room.x0 + w, room.x1 - w, ...walls.filter(q => touching(q.z0, q.z1, z - d, z + d) && q.x1 - q.x0 < 0.2).flatMap(q => [q.x0 - w, q.x1 + w])]); z = nearest(z, [room.z0 + d, room.z1 - d, ...walls.filter(q => touching(q.x0, q.x1, x - w, x + w) && q.z1 - q.z0 < 0.2).flatMap(q => [q.z0 - d, q.z1 + d])]);
  return { ...item, x: round(x), z: round(z) };
}
function hang(i: Placed, r: Box, walls: Box[]): Placed {
  const gap = 0.03, faces: { turn: number; x: number; z: number }[] = [], keep = (v: number, a: number, b: number) => (b - a < 1.1 ? NaN : Math.min(b - 0.55, Math.max(a + 0.55, v)));
  const add = (turn: number, x: number, z: number) => { if (Number.isFinite(x) && Number.isFinite(z)) faces.push({ turn, x, z }); };
  add(0, keep(i.x, r.x0, r.x1), r.z0 + gap); add(2, keep(i.x, r.x0, r.x1), r.z1 - gap); add(1, r.x0 + gap, keep(i.z, r.z0, r.z1)); add(3, r.x1 - gap, keep(i.z, r.z0, r.z1));
  for (const w of walls) if (w.x1 - w.x0 > w.z1 - w.z0) { const x = keep(i.x, w.x0, w.x1); add(0, x, w.z1 + gap); add(2, x, w.z0 - gap); } else { const z = keep(i.z, w.z0, w.z1); add(1, w.x1 + gap, z); add(3, w.x0 - gap, z); }
  const best = faces.sort((a, b) => Math.hypot(a.x - i.x, a.z - i.z) - Math.hypot(b.x - i.x, b.z - i.z))[0]; return { ...i, turn: best.turn, x: round(best.x), z: round(best.z) };
}
