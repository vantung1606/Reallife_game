/** Draws the features on the face of the head: eyes with depth, lids, lashes, brows, mouth, blush. Positions are metres on the front of the head in the pose of the skeleton. */
export const FACE_PARS = /* glsl */`
uniform vec4 uEye;      // half width, half height, distance from the middle, tilt
uniform vec4 uEyeForm;  // sharpness of the upper lid, of the lower lid, skew, height on the face
uniform vec4 uGaze;     // x, y, openness left, openness right
uniform vec4 uIrisSize; // radius across, radius up, size of the pupil, kind of highlight
uniform vec4 uLash;     // thickness, wing, single lashes, crease
uniform vec3 uIris, uIrisLight, uLashColor, uBrowColor;
uniform vec4 uBrow;     // height above the eye, tilt, thickness, half length
uniform vec4 uBrowForm; // arch, mood lift, mood tilt, how round the ends are
uniform vec4 uMouth;    // half width, curve, openness, height on the face
uniform vec4 uMouthForm;// kind, corners, teeth, tongue
uniform vec4 uCheek;    // blush, freckles, happy lids, tears
uniform vec3 uBlush, uLips;
float aa(float d) { float w = max(fwidth(d), 1e-5); return clamp(0.5 - d / w, 0.0, 1.0); }
float dome(float x, float p, float q) { return pow(max(0.0, 1.0 - pow(min(1.0, abs(x)), p)), q); }
float upperLid(float x) { float s = x + uEyeForm.z * (1.0 - x * x); return dome(s, 2.3, uEyeForm.x); }
float lowerLid(float x) { return -dome(x, 2.6, uEyeForm.y) * 0.86; }
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
/** A stroke that is thick at the start and thin at the end. */
float stroke(vec2 p, vec2 a, vec2 b, float wa, float wb) { vec2 ab = b - a, ap = p - a; float t = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0); return length(ap - ab * t) - mix(wa, wb, t); }
/** The edge of the upper lid between closed, open and smiling. */
float lidAt(float x, float open, float happy) { return mix(mix(-0.34 * (1.0 - x * x) - 0.12, 0.34 * (1.0 - x * x) - 0.22, happy), upperLid(x), open); }
struct Eye { vec3 color; float cover; float gloss; vec2 bend; };
Eye eyeAt(vec2 f, float side, vec3 look, vec3 skin) {
  Eye o; o.color = skin; o.cover = 0.0; o.gloss = 0.0; o.bend = vec2(0.0);
  vec2 p = vec2(f.x * side - uEye.z, f.y - uEyeForm.w); if (abs(p.x) > uEye.x * 1.75 || abs(p.y) > uEye.y * 2.2) return o; float c = cos(uEye.w), s = sin(uEye.w); p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  vec2 q = p / uEye.xy; float ratio = uEye.x / uEye.y, open = side > 0.0 ? uGaze.z : uGaze.w, happy = uCheek.z, x = clamp(q.x, -1.0, 1.0);
  float shut = mix(-0.34 * (1.0 - x * x) - 0.12, 0.34 * (1.0 - x * x) - 0.22, happy), top = mix(shut, upperLid(x), open), low = mix(shut, mix(lowerLid(x), lowerLid(x) * 0.62, happy * 0.8), smoothstep(0.0, 0.5, open));
  
  // The eye itself.
  float inside = min(aa((q.y - top) * 0.7), min(aa((low - q.y) * 0.7), aa(abs(q.x) - 0.995)));
  vec2 seen = q - vec2(uGaze.x * side, uGaze.y + 0.04) - vec2(look.x * side, look.y * ratio) * 0.16 * (0.35 + 0.65 * smoothstep(1.2, 0.0, length(q))); vec2 i = seen / uIrisSize.xy; float r = length(i), t = i.y * 0.5 + 0.5, a = atan(i.y, i.x);
  vec3 white = mix(vec3(0.93, 0.92, 0.95), vec3(1.0, 0.985, 0.97), smoothstep(0.7, -0.4, q.y)); white *= 1.0 - 0.42 * smoothstep(0.42, 0.0, top - q.y) - 0.1 * smoothstep(0.55, 1.0, abs(q.x));
  vec3 iris = mix(uIrisLight, uIris, smoothstep(0.08, 0.86, t)); iris *= 0.92 + 0.12 * sin(a * 27.0 + sin(a * 11.0) * 2.0) * smoothstep(0.38, 0.62, r) * smoothstep(1.0, 0.8, r); iris = mix(iris, uIris * 0.32, smoothstep(0.76, 1.0, r)); iris += uIrisLight * 0.42 * smoothstep(0.62, 0.0, length((i - vec2(0.0, -0.56)) * vec2(0.92, 1.35)));
  iris = mix(iris, uIris * 0.1, aa((length(i * vec2(1.0, 0.92)) - uIrisSize.z) * 0.6)); iris *= 1.0 - 0.5 * smoothstep(0.55, 0.02, top - q.y); vec3 eye = mix(white, iris, aa((r - 1.0) * 0.8));
  // Light in the eye: the same side on both eyes, because there is one sky.
  float kind = uIrisSize.w; vec2 h = vec2(seen.x * side, seen.y) / uIrisSize.xy; float shine = aa((length((h - vec2(-0.36, 0.44)) * vec2(1.0, 0.82)) - (0.31 + 0.03 * kind)) * 0.7); shine = max(shine, 0.9 * aa((length(h - vec2(0.4, -0.38)) - 0.145) * 0.7)); if (kind > 0.5) shine = max(shine, 0.85 * aa((length(h - vec2(-0.05, -0.62)) - 0.085) * 0.7)); if (kind > 1.5) { vec2 m = abs(h - vec2(0.36, 0.42)); shine = max(shine, aa((pow(m.x, 0.6) + pow(m.y, 0.6) - 0.52) * 0.5)); }
  eye = mix(eye, vec3(1.35), shine * smoothstep(1.06, 0.96, r));
  o.color = eye; o.cover = inside; o.gloss = inside; o.bend = vec2(q.x * side, q.y) * 0.42;
  // Lids: shadow and crease above, a soft line below, then the lashes.
  float above = q.y - upperLid(x); vec3 fold = skin * vec3(0.80, 0.62, 0.58); float crease = uLash.w * smoothstep(0.055, 0.0, abs(above - 0.20 - 0.06 * x) - 0.006) * smoothstep(1.02, 0.55, abs(q.x + 0.05)) * smoothstep(0.35, 0.8, open);
  float closing = (1.0 - inside) * step(q.y, upperLid(x)) * step(lowerLid(x), q.y) * step(abs(q.x), 1.0); vec3 lidSkin = mix(skin, fold, 0.16 + 0.2 * closing); float shadow = 0.32 * smoothstep(0.42, 0.0, abs(above - 0.05)) * smoothstep(1.15, 0.6, abs(q.x)); vec3 around = mix(skin, fold, max(crease * 0.85, shadow)); around = mix(around, lidSkin, closing * 0.7);
  float under = smoothstep(0.075, 0.0, abs(q.y - low) - 0.012) * smoothstep(1.0, 0.72, abs(q.x)) * (0.28 + 0.5 * smoothstep(-0.2, 0.9, q.x)) * smoothstep(0.1, 0.5, open); around = mix(around, mix(fold * 0.7, uLashColor, 0.35), under);
  float near = max(max(crease, shadow), max(closing, under)); if (near > 0.001) { o.color = mix(around, o.color, inside); o.cover = max(o.cover, clamp(near * 4.0, 0.0, 1.0)); }
  // The upper lashes: one line along the lid that swells towards the outer corner and leaves it as a wing.
  float reach = 9.0, along = 0.0, lift = mix(-0.5, 1.0, max(open, happy)), wingLong = 0.10 + 0.26 * uLash.y; vec2 last = vec2(-1.0, lidAt(-1.0, open, happy));
  for (int k = 1; k <= 11; k++) { vec2 next; if (k <= 10) { float X = sin((float(k) / 10.0 - 0.5) * 3.14159); next = vec2(X, lidAt(X, open, happy)); } else next = last + vec2(wingLong, wingLong * 0.62 * lift); vec2 ab = next - last, ap = q - last; float u = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0), d = length(ap - ab * u); if (d < reach) { reach = d; along = (float(k - 1) + u) / 10.0; } last = next; }
  float swell = uLash.x * (0.22 + 0.78 * smoothstep(0.05, 0.72, along)) * smoothstep(1.1, 0.985, along), lash = aa((reach - swell) * 0.8);
  for (float k = 0.0; k < 4.0; k++) { if (k >= uLash.z) break; float X = 0.93 - k * 0.2; vec2 root = vec2(X, lidAt(X, open, happy)), dir = normalize(vec2(0.72 - k * 0.13, (0.62 + k * 0.1) * lift)), v = q - root; float go = dot(v, dir), long_ = 0.30 - k * 0.035, beside = dot(v, vec2(-dir.y, dir.x)) - lift * 0.9 * go * go; lash = max(lash, aa(max(abs(beside) - 0.055 * (1.0 - go / long_), max(-go, go - long_)) * 0.8)); }
  o.color = mix(o.color, uLashColor, lash); o.cover = max(o.cover, lash); o.gloss *= 1.0 - lash; return o;
}
/** The whole face: color in rgb, gloss of the eyes in w; bend turns the normal inside the eyes. */
vec4 faceAt(vec2 f, vec3 look, vec3 skin, out vec2 bend, out float eyes) {
  vec3 c = skin; bend = vec2(0.0); eyes = 0.0; float side = f.x < 0.0 ? -1.0 : 1.0;
  // Blush and freckles lie under everything else.
  vec2 b = vec2(abs(f.x) - uEye.z * 1.16, f.y - uEyeForm.w + uEye.y * 1.42); float rosy = exp(-dot(b / vec2(0.033, 0.0205), b / vec2(0.033, 0.0205))); c = mix(c, c * uBlush, uCheek.x * rosy); float tip = exp(-dot(vec2(f.x, f.y - 1.062) / vec2(0.013, 0.010), vec2(f.x, f.y - 1.062) / vec2(0.013, 0.010))); c = mix(c, c * vec3(1.0, 0.80, 0.76), 0.55 * tip);
  if (uCheek.y > 0.01) { vec2 g = vec2(abs(f.x) - uEye.z * 0.95, f.y - uEyeForm.w + uEye.y * 1.3) / vec2(0.044, 0.022), n = floor(f * 260.0), m = fract(f * 260.0) - 0.5; float k = hash1(n.x * 1.7 + n.y * 57.3); c = mix(c, c * vec3(0.72, 0.52, 0.42), uCheek.y * 0.75 * step(0.55, k) * smoothstep(0.26, 0.12, length(m + (k - 0.75) * 0.8)) * smoothstep(1.0, 0.5, length(g))); }
  Eye e = eyeAt(f, side, look, c); c = mix(c, e.color, e.cover); eyes = e.gloss; bend = e.bend;
  // Brows.
  vec2 w = vec2(f.x * side - uEye.z * 1.02, f.y - uEyeForm.w - uEye.y - uBrow.x - uBrowForm.y); float tilt = uBrow.y + uBrowForm.z, cs = cos(tilt), sn = sin(tilt); w = vec2(cs * w.x + sn * w.y, -sn * w.x + cs * w.y); float along = w.x / uBrow.w, bow = uBrowForm.x * (1.0 - along * along), half_ = uBrow.z * (1.0 - 0.62 * smoothstep(-0.3, 1.0, along)) * sqrt(max(0.0, 1.0 - pow(abs(along), 5.0 - 3.0 * uBrowForm.w))); float brow = aa((abs(w.y - bow) - half_)) * step(abs(along), 1.0); c = mix(c, uBrowColor * (0.92 + 0.1 * sin(w.x * 2600.0 + w.y * 1400.0)), brow * 0.94);
  // Mouth: a line that can open.
  vec2 m = vec2(f.x, f.y - uMouth.w); float mw = uMouth.x, u = clamp(m.x / mw, -1.0, 1.0), kindM = uMouthForm.x, bowM = uMouth.y * (u * u - 0.35); if (kindM > 0.5 && kindM < 1.5) bowM = uMouth.y * 0.8 * (abs(sin(u * 3.14159)) * -0.75 + 0.35) ; float gap = uMouth.z * (1.0 - u * u), upper = bowM + gap * 0.18, lower = bowM - gap * 0.95; float ends = aa(abs(m.x) - mw), lineW = 0.00125 + 0.0005 * (1.0 - u * u);
  float hole = aa(max(m.y - upper, lower - m.y)) * ends * step(0.0004, uMouth.z); vec3 deep = mix(vec3(0.36, 0.06, 0.07), vec3(0.17, 0.02, 0.03), smoothstep(lower, upper, m.y)); float tongue = aa(length((m - vec2(0.0, lower + gap * 0.12)) / vec2(mw * 0.62, max(gap * 0.52, 1e-5))) - 1.0) * uMouthForm.w; deep = mix(deep, vec3(0.86, 0.30, 0.31), tongue); float teeth = aa(max(upper - gap * 0.26 - m.y, abs(m.x) - mw * 0.8)) * uMouthForm.z; deep = mix(deep, vec3(1.0, 0.98, 0.95), teeth); c = mix(c, deep, hole);
  float lipLine = min(abs(m.y - upper), uMouth.z > 0.0004 ? abs(m.y - lower) : 1.0), capL = length(vec2(max(0.0, abs(m.x) - mw), m.y - (abs(m.x) > mw ? uMouth.y * 0.65 : m.y))); float drawn = aa(max(lipLine, capL) - lineW) * step(abs(m.x), mw + lineW); c = mix(c, uLips, drawn); float lip = exp(-pow((m.y - (lower - 0.0052)) / 0.0032, 2.0)) * smoothstep(1.0, 0.2, abs(u)) * step(abs(m.x), mw); c = mix(c, mix(c, uLips * 1.7, 0.5), lip * 0.34);
  if (uCheek.w > 0.01) { vec2 d = vec2(f.x * side - uEye.z - uEye.x * 0.35, f.y - uEyeForm.w + uEye.y * (0.95 + 0.9 * fract(uCheek.w))); float drop = aa(length(d * vec2(1.0, d.y > 0.0 ? 0.55 : 1.0)) - 0.0068); c = mix(c, vec3(0.72, 0.9, 1.0), drop * 0.85); eyes = max(eyes, drop); }
  return vec4(c, eyes);
}`;
