// REALM's 55-bone game skeleton, reduced from MakeHuman's 163 bones, and its mapping to the animation source.
const finger = (n, side) => [1, 2, 3].map(j => `finger${n}-${j}.${side}`);
const SOURCE_FINGERS = { 1: 'thumb', 2: 'index', 3: 'middle', 4: 'ring', 5: 'pinky' };

export function skeleton() {
  const bones = [];
  const add = (name, parent, source, fold = []) => bones.push({ name, parent, source, fold });
  add('root', null, 'pelvis', ['pelvis.L', 'pelvis.R']);
  add('spine05', 'root', 'pelvis');
  add('spine04', 'spine05', 'spine_01');
  add('spine03', 'spine04', 'spine_02');
  add('spine02', 'spine03', 'spine_03', ['breast.L', 'breast.R']);
  add('spine01', 'spine02', 'spine_03');
  add('neck01', 'spine01', 'neck_01');
  add('neck02', 'neck01', 'neck_01', ['neck03']);
  add('head', 'neck02', 'head');
  for (const s of ['L', 'R']) {
    const q = s.toLowerCase();
    add(`eye.${s}`, 'head', null);
    add(`orbicularis03.${s}`, 'head', null);
    add(`clavicle.${s}`, 'spine01', `clavicle_${q}`);
    add(`upperarm01.${s}`, `clavicle.${s}`, `upperarm_${q}`, [`shoulder01.${s}`]);
    add(`lowerarm01.${s}`, `upperarm01.${s}`, `lowerarm_${q}`);
    add(`lowerarm02.${s}`, `lowerarm01.${s}`, `lowerarm_${q}`);
    add(`wrist.${s}`, `lowerarm02.${s}`, `hand_${q}`, [1, 2, 3, 4].map(i => `metacarpal${i}.${s}`));
    for (const n of [1, 2, 3, 4, 5]) finger(n, s).forEach((name, j) => add(name, j ? finger(n, s)[j - 1] : `wrist.${s}`, `${SOURCE_FINGERS[n]}_0${j + 1}_${q}`));
    add(`upperleg01.${s}`, 'root', `thigh_${q}`);
    add(`lowerleg01.${s}`, `upperleg01.${s}`, `calf_${q}`);
    add(`foot.${s}`, `lowerleg01.${s}`, `foot_${q}`);
    add(`toe1-1.${s}`, `foot.${s}`, `ball_${q}`);
  }
  return bones;
}

/** Sends every original bone to the nearest kept bone up its parent chain. */
export function foldMap(kept, original) {
  const index = new Map(kept.map((b, i) => [b.name, i]));
  const explicit = new Map(kept.flatMap((b, i) => b.fold.map(f => [f, i])));
  const resolve = name => {
    for (let n = name; n; n = original[n]?.parent) {
      if (index.has(n)) return index.get(n);
      if (explicit.has(n)) return explicit.get(n);
      const toe = /^toe\d-\d\.([LR])$/.exec(n);
      if (toe) return index.get(`toe1-1.${toe[1]}`);
    }
    return 0;
  };
  return new Map(Object.keys(original).map(n => [n, resolve(n)]));
}
