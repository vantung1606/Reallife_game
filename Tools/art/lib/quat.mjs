// Quaternions are [x, y, z, w].
export const mul = (a, b) => [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0], a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
export const inv = q => [-q[0], -q[1], -q[2], q[3]];
export const norm = q => { const l = Math.hypot(...q) || 1; return q.map(v => v / l); };
export const rotate = (q, v) => { const r = mul(mul(q, [...v, 0]), inv(q)); return [r[0], r[1], r[2]]; };
export const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const slerp = (a, b, t) => { const s = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3] < 0 ? -1 : 1; return norm(a.map((v, i) => v * (1 - t) + b[i] * s * t)); };
export function arc(from, to) { const a = norm(from), b = norm(to), d = dot(a, b); if (d < -0.9999) return [1, 0, 0, 0]; return norm([...cross(a, b), 1 + d]); }
/** Rotation taking frame (dir, side) to another frame. */
export function frameTo(d1, s1, d2, s2) {
  const first = arc(d1, d2), axis = norm(d2);
  const flat = v => { const k = dot(v, axis); return norm([v[0]-axis[0]*k, v[1]-axis[1]*k, v[2]-axis[2]*k]); };
  const a = flat(rotate(first, s1)), b = flat(s2);
  const angle = Math.atan2(dot(cross(a, b), axis), dot(a, b));
  return norm(mul([axis[0]*Math.sin(angle/2), axis[1]*Math.sin(angle/2), axis[2]*Math.sin(angle/2), Math.cos(angle/2)], first));
}
