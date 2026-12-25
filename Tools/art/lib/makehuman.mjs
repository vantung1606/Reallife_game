// Readers for MakeHuman's CC0 data files. No MakeHuman program code is used.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const lines = file => readFileSync(file, 'utf8').split(/\r?\n/);

/** Reads an OBJ. Faces are triangulated; corners keep separate position and UV indices. */
export function readObj(file, keepGroup = () => true) {
  const positions = [], uvs = [], triangles = [];
  let group = '';
  for (const line of lines(file)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') positions.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'vt') uvs.push(+p[1], +p[2]);
    else if (p[0] === 'g' || p[0] === 'o') group = p[1] ?? '';
    else if (p[0] === 'f' && keepGroup(group)) {
      const c = p.slice(1).map(t => t.split('/').map(n => (n ? +n - 1 : 0)));
      for (let i = 2; i < c.length; i++) triangles.push([c[0], c[i - 1], c[i]]);
    }
  }
  return { positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), triangles };
}

/** Splits corners into render vertices (unique position + UV) and an index buffer. */
export function toRenderMesh(obj, triangles = obj.triangles) {
  const seen = new Map(), source = [], uv = [], index = [];
  for (const tri of triangles) for (const [v, t] of tri) {
    const key = v * 1_000_003 + t;
    let id = seen.get(key);
    if (id === undefined) { id = source.length; seen.set(key, id); source.push(v); uv.push(obj.uvs[t * 2] ?? 0, obj.uvs[t * 2 + 1] ?? 0); }
    index.push(id);
  }
  return { source: Uint16Array.from(source), uv: Float32Array.from(uv), index: Uint32Array.from(index) };
}

export function readTarget(file) {
  const index = [], delta = [];
  for (const line of lines(file)) {
    if (!line || line[0] === '#') continue;
    const p = line.trim().split(/\s+/).map(Number);
    if (p.length === 4 && p.every(Number.isFinite)) { index.push(p[0]); delta.push(p[1], p[2], p[3]); }
  }
  return { index, delta };
}

/** Garment binding: each vertex follows three body vertices plus a scaled offset. */
export function readClothing(dir) {
  const file = path.join(dir, readdirSync(dir).find(f => f.endsWith('.mhclo')));
  const out = { refs: [], weights: [], offsets: [], scale: {}, deleted: new Set(), obj: '', material: '' };
  let mode = '';
  for (const line of lines(file)) {
    const p = line.trim().split(/\s+/);
    if (!p[0] || p[0][0] === '#') continue;
    if (p[0] === 'verts') { mode = 'verts'; continue; }
    if (p[0] === 'delete_verts') { mode = 'delete'; continue; }
    // Some files start the vertex list right after the header, without a 'verts' line.
    if (mode === '' && /^-?\d/.test(p[0])) mode = 'verts';
    if (/^[a-z]/i.test(p[0])) {
      mode = '';
      if (p[0] === 'obj_file') out.obj = p[1];
      else if (p[0] === 'material') out.material = p[1];
      else if (/^[xyz]_scale$/.test(p[0])) out.scale[p[0][0]] = [+p[1], +p[2], +p[3]];
      continue;
    }
    if (mode === 'verts') {
      const n = p.map(Number);
      if (n.length === 1) { out.refs.push(n[0], n[0], n[0]); out.weights.push(1, 0, 0); out.offsets.push(0, 0, 0); }
      else { out.refs.push(n[0], n[1], n[2]); out.weights.push(n[3], n[4], n[5]); out.offsets.push(n[6] ?? 0, n[7] ?? 0, n[8] ?? 0); }
    } else if (mode === 'delete') {
      const text = p.join(' ').replace(/ - /g, '-');
      for (const r of text.split(' ')) { const [a, b] = r.split('-').map(Number); for (let i = a; i <= (b ?? a); i++) out.deleted.add(i); }
    }
  }
  out.obj = readObj(path.join(dir, out.obj));
  return out;
}

export function fitClothing(c, body) {
  const s = ['x', 'y', 'z'].map((axis, k) => {
    const r = c.scale[axis];
    return r ? Math.abs(body[r[0] * 3 + k] - body[r[1] * 3 + k]) / r[2] : 1;
  });
  const out = new Float32Array(c.refs.length);
  for (let i = 0; i < out.length; i += 3) for (let k = 0; k < 3; k++)
    out[i + k] = c.weights[i] * body[c.refs[i] * 3 + k] + c.weights[i + 1] * body[c.refs[i + 1] * 3 + k]
      + c.weights[i + 2] * body[c.refs[i + 2] * 3 + k] + c.offsets[i + k] * s[k];
  return out;
}

/** Connected pieces of a mesh, as lists of triangle numbers. */
export function islands(obj) {
  const parent = Array.from({ length: obj.positions.length / 3 }, (_, i) => i);
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (const t of obj.triangles) { parent[find(t[1][0])] = find(t[0][0]); parent[find(t[2][0])] = find(t[0][0]); }
  const groups = new Map();
  obj.triangles.forEach(t => { const r = find(t[0][0]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); });
  return [...groups.values()];
}

export function readRig(dataDir) {
  const rig = JSON.parse(readFileSync(path.join(dataDir, 'rigs/default.mhskel'), 'utf8'));
  const weights = JSON.parse(readFileSync(path.join(dataDir, 'rigs/default_weights.mhw'), 'utf8')).weights;
  return { bones: rig.bones, joints: rig.joints, weights };
}
