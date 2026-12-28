import type { Rect } from '../world/types';

/** What may stand on a plot. People and jobs are per 1000 m² of floor; cost is cents per m² of floor. The same list as BuildingType.All on the server; tests/land.json checks both. */
export interface BuildingType { code: string; name: string; about: string; style: string; zones: string[]; minFloors: number; maxFloors: number; minWidth: number; minDepth: number; cost: number; people: number; jobs: number; public?: boolean }
const type = (code: string, name: string, about: string, style: string, zones: string, floors: [number, number], size: [number, number], cost: number, people: number, jobs: number, isPublic = false): BuildingType => ({ code, name, about, style, zones: zones.split(' '), minFloors: floors[0], maxFloors: floors[1], minWidth: size[0], minDepth: size[1], cost, people, jobs, public: isPublic });
export const BUILDING_TYPES: readonly BuildingType[] = [
  type('house', 'Nhà vườn', 'Nhà riêng có sân, hai đến bốn tầng.', 'house', 'R1 A1', [2, 4], [14, 12], 130, 9, 0),
  type('townhouses', 'Dãy nhà phố', 'Nhà liền kề, tầng trệt là cửa hàng.', 'shophouse', 'R1 RM C1 S1 E1', [3, 6], [14, 10], 150, 12, 4),
  type('apartments', 'Chung cư', 'Nhiều căn hộ, sảnh chung ở tầng trệt.', 'apartment', 'RM R2', [5, 25], [22, 14], 170, 25, 1),
  type('office', 'Tòa văn phòng', 'Văn phòng cho thuê, sảnh ốp đá.', 'tower', 'O1 C1', [5, 40], [22, 18], 210, 0, 11),
  type('market', 'Siêu thị nhỏ', 'Bán đồ hằng ngày cho cả khu.', 'shophouse', 'RM R2 C1 S1 E1', [2, 3], [18, 14], 160, 0, 10),
  type('mall', 'Trung tâm thương mại', 'Nhiều cửa hàng dưới một mái nhà.', 'mall', 'C1 E1', [3, 6], [34, 26], 230, 0, 12),
  type('hotel', 'Khách sạn', 'Phòng cho thuê theo đêm, tiền phòng về tay chủ.', 'hotel', 'C1 O1 E1', [5, 20], [26, 18], 240, 0, 6),
  type('factory', 'Nhà xưởng', 'Sản xuất và kho bãi.', 'industrial', 'I1', [1, 2], [20, 18], 90, 0, 8),
  type('park', 'Công viên', 'Bãi cỏ, lối dạo, ghế đá và cây bóng mát.', 'garden', 'R1 RM R2 G1 P1 E1', [0, 0], [20, 20], 25, 0, 0, true),
  type('school', 'Trường học', 'Mỗi tầng thêm chỗ cho khoảng 150 học sinh.', 'school', 'RM R2 R1 P1', [2, 5], [34, 16], 190, 0, 7, true),
  type('clinic', 'Bệnh viện khu vực', 'Khám và điều trị cho cư dân quanh đó.', 'hospital', 'P1 S1 R2 RM', [3, 8], [34, 18], 260, 0, 10, true)
];
export const typeOf = (code: string) => BUILDING_TYPES.find(t => t.code === code);
export interface ZoneRule { code: string; maxFloors: number; coverage: number }
export interface Plot { bounds: Rect; /** 1 when the street is on the high-Z side, otherwise -1. */ facing: number; street: number }
export type Problem = 'zone' | 'floors' | 'height' | 'size' | 'bounds' | 'street' | 'coverage' | 'road';

/** The building rules of the city: LandRules.cs. The server decides; here they answer while the player still moves the plan. */
export const SIDE = 2, FRONT = 3, BACK = 2, MAX_FRONT = 16; const WIDE = 10, LARGE = 6000, E = 0.005;
/** Rounds halves to the even side, as .NET does. */
const round = (v: number) => { const f = Math.floor(v), d = v - f; return d < 0.5 || (d === 0.5 && f % 2 === 0) ? f : f + 1; };
const width = (f: Rect) => f.x1 - f.x0, depth = (f: Rect) => f.z1 - f.z0;
export const floorArea = (f: Rect, floors: number) => width(f) * depth(f) * Math.max(1, floors);
export const costOf = (t: BuildingType, f: Rect, floors: number) => round(floorArea(f, floors)) * t.cost;
export const minutesOf = (f: Rect, floors: number) => Math.min(75, Math.max(4, round(4 + floorArea(f, floors) / 300)));
export const peopleOf = (t: BuildingType, f: Rect, floors: number) => round(floorArea(f, floors) * t.people / 1000);
export const jobsOf = (t: BuildingType, f: Rect, floors: number) => round(floorArea(f, floors) * t.jobs / 1000);
/** The first rule a plan breaks, or null when it may be built. */
export function problemOf(plot: Plot, zone: ZoneRule, t: BuildingType, f: Rect, floors: number): Problem | null {
  const b = plot.bounds; if (![f.x0, f.z0, f.x1, f.z1].every(Number.isFinite) || width(f) <= 0 || depth(f) <= 0) return 'size';
  if (!t.zones.includes(zone.code)) return 'zone';
  if (floors < t.minFloors || floors > t.maxFloors) return 'floors';
  if (floors > zone.maxFloors) return 'height';
  if (width(f) < t.minWidth - E || depth(f) < t.minDepth - E) return 'size';
  const front = plot.facing > 0 ? b.z1 - f.z1 : f.z0 - b.z0, back = plot.facing > 0 ? f.z0 - b.z0 : b.z1 - f.z1;
  if (f.x0 - b.x0 < SIDE - E || b.x1 - f.x1 < SIDE - E || front < FRONT - E || back < BACK - E) return 'bounds';
  if (front > MAX_FRONT + E) return 'street';
  if (t.style !== 'garden' && width(f) * depth(f) > width(b) * depth(b) * zone.coverage / 100 + E) return 'coverage';
  if (floorArea(f, floors) > LARGE && plot.street < WIDE) return 'road';
  return null;
}
