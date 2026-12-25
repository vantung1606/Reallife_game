// Clothing codes must match clothing_items in the database (migration 0011).
export const CLOTHES = [
  ['top_polo', 'top', 'Áo thun polo', 'male_casualsuit04', 'top'], ['top_jacket', 'top', 'Áo khoác nhẹ', 'male_casualsuit03', 'top'],
  ['top_shirt', 'top', 'Áo sơ mi', 'male_casualsuit02', 'top'], ['top_hoodie', 'top', 'Áo thun trắng', 'male_casualsuit06', 'top'],
  ['top_layered', 'top', 'Áo khoác nhiều lớp', 'male_casualsuit05', 'top'], ['top_suit', 'top', 'Áo vest', 'male_elegantsuit01', 'top'],
  ['top_blouse', 'top', 'Áo kiểu nữ', 'female_casualsuit01', 'top'], ['top_tee_f', 'top', 'Áo thun nữ', 'female_casualsuit02', 'top'],
  ['top_sport_f', 'top', 'Áo thể thao nữ', 'female_sportsuit01', 'top'], ['top_elegant_f', 'top', 'Áo công sở nữ', 'female_elegantsuit01', 'top'],
  ['bottom_jeans', 'bottom', 'Quần jeans', 'male_casualsuit04', 'bottom'], ['bottom_chino', 'bottom', 'Quần kaki', 'male_casualsuit02', 'bottom'],
  ['bottom_suit', 'bottom', 'Quần tây', 'male_elegantsuit01', 'bottom'], ['bottom_jeans_f', 'bottom', 'Quần jeans nữ', 'female_casualsuit01', 'bottom'],
  ['bottom_shorts_f', 'bottom', 'Quần short', 'female_casualsuit02', 'bottom'], ['bottom_sport_f', 'bottom', 'Quần thể thao nữ', 'female_sportsuit01', 'bottom'],
  ['bottom_skirt', 'bottom', 'Chân váy công sở', 'female_elegantsuit01', 'bottom'],
  ['shoes_01', 'footwear', 'Giày da', 'shoes01'], ['shoes_02', 'footwear', 'Giày thể thao', 'shoes02'], ['shoes_03', 'footwear', 'Giày cao cổ', 'shoes03'], ['shoes_05', 'footwear', 'Giày vải', 'shoes05'],
  ['hat_fedora', 'hat', 'Mũ phớt', 'fedora01']
].map(([code, slot, name, from, part]) => ({ code, slot, name, from, part }));
export const HAIR = ['short02', 'short04', 'short03', 'short01', 'bob02', 'bob01', 'long01', 'ponytail01', 'braid01', 'afro01'];

const lr = (f, w = 1) => [[f.replace('*', 'l'), w], [f.replace('*', 'r'), w]];
export const MORPHS = {
  'face.head_shape': [[['head/head-round', 1]], [['head/head-rectangular', 1]]],
  'face.forehead': [[['forehead/forehead-scale-vert-decr', 1]], [['forehead/forehead-scale-vert-incr', 1]]],
  'face.brow_height': [[['eyebrows/eyebrows-trans-down', 1]], [['eyebrows/eyebrows-trans-up', 1]]],
  'face.eye_size': [lr('eyes/*-eye-scale-decr'), lr('eyes/*-eye-scale-incr')],
  'face.eye_spacing': [lr('eyes/*-eye-trans-in'), lr('eyes/*-eye-trans-out')],
  'face.eye_tilt': [[...lr('eyes/*-eye-corner2-down'), ...lr('eyes/*-eye-corner1-up')], [...lr('eyes/*-eye-corner2-up'), ...lr('eyes/*-eye-corner1-down')]],
  'face.nose_width': [[['nose/nose-scale-horiz-decr', 1]], [['nose/nose-scale-horiz-incr', 1]]],
  'face.nose_length': [[['nose/nose-scale-vert-decr', 1]], [['nose/nose-scale-vert-incr', 1]]],
  'face.mouth_width': [[['mouth/mouth-scale-horiz-decr', 1]], [['mouth/mouth-scale-horiz-incr', 1]]],
  'face.lip_fullness': [[['mouth/mouth-upperlip-volume-decr', 1], ['mouth/mouth-lowerlip-volume-decr', 1]], [['mouth/mouth-upperlip-volume-incr', 1], ['mouth/mouth-lowerlip-volume-incr', 1]]],
  'face.chin': [[['chin/chin-prominent-decr', 1]], [['chin/chin-prominent-incr', 1]]],
  'face.jaw_width': [[['chin/chin-bones-decr', 1], ['chin/chin-width-decr', 0.5]], [['chin/chin-bones-incr', 1], ['chin/chin-width-incr', 0.5]]],
  'face.cheekbones': [lr('cheek/*-cheek-bones-decr'), lr('cheek/*-cheek-bones-incr')],
  'face.ear_size': [lr('ears/*-ear-scale-decr'), lr('ears/*-ear-scale-incr')],
  'body.shoulder_ratio': [[['measure/measure-shoulder-dist-decr', 1]], [['measure/measure-shoulder-dist-incr', 1]]],
  'body.chest_ratio': [[['measure/measure-bust-circ-decr', 1]], [['measure/measure-bust-circ-incr', 1]]],
  'body.waist_ratio': [[['measure/measure-waist-circ-decr', 1]], [['measure/measure-waist-circ-incr', 1]]],
  'body.hip_ratio': [[['measure/measure-hips-circ-decr', 1]], [['measure/measure-hips-circ-incr', 1]]],
  'body.arm_ratio': [[['measure/measure-upperarm-length-decr', 1], ['measure/measure-lowerarm-length-decr', 1]], [['measure/measure-upperarm-length-incr', 1], ['measure/measure-lowerarm-length-incr', 1]]],
  'body.leg_ratio': [[['measure/measure-upperleg-height-decr', 1], ['measure/measure-lowerleg-height-decr', 1]], [['measure/measure-upperleg-height-incr', 1], ['measure/measure-lowerleg-height-incr', 1]]]
};
export const CLIPS = [
  ['idle', 'idle-subtle', true], ['idle2', 'idle-a', true], ['walk', 'walk', true], ['walkF', 'walk-female', true], ['jog', 'jog', true], ['sprint', 'sprint', true], ['back', 'walk-backwards', true],
  ['jump', 'jump-air', true], ['land', 'jump-land', false], ['wave', 'greeting', false], ['talk', 'idle-talking', true], ['phone', 'idle-talkingphone', true], ['clap', 'clapping', true],
  ['dance', 'dance-simple', true], ['nod', 'yes', false], ['sitDown', 'sitting-enter', false], ['sit', 'sitting-idle', true], ['standUp', 'sitting-exit', false], ['eat', 'consume', false], ['fix', 'fixing-kneeling', true]
];
