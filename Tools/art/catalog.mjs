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
export const HAIR = ['short02', 'short04', 'short03', 'short01', 'bob02', 'bob01', 'long01', 'ponytail01', 'braid01', 'afro01', /* shaved */ '', 'sidepart', 'undercut', 'crop', 'layer', 'buzz', 'back', 'perm', 'shoulder'];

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
  'face.eyelid': [[...lr('eyes/*-eye-eyefold-down'), ...lr('eyes/*-eye-epicanthus-in', 0.6)], [...lr('eyes/*-eye-eyefold-up'), ...lr('eyes/*-eye-epicanthus-out', 0.6)]],
  'face.eye_height': [lr('eyes/*-eye-height2-decr'), lr('eyes/*-eye-height2-incr')],
  'face.brow_angle': [[['eyebrows/eyebrows-angle-down', 1]], [['eyebrows/eyebrows-angle-up', 1]]],
  'face.nose_bridge': [[['nose/nose-hump-decr', 0.6], ['nose/nose-greek-decr', 0.8]], [['nose/nose-hump-incr', 0.6], ['nose/nose-greek-incr', 0.8]]],
  'face.nose_tip': [[['nose/nose-point-down', 1]], [['nose/nose-point-up', 1]]],
  'face.nostrils': [[['nose/nose-flaring-decr', 1]], [['nose/nose-flaring-incr', 1]]],
  'face.mouth_corner': [[['mouth/mouth-angles-down', 1]], [['mouth/mouth-angles-up', 1]]],
  'face.cheeks': [lr('cheek/*-cheek-volume-decr'), lr('cheek/*-cheek-volume-incr')],
  'face.chin_height': [[['chin/chin-height-decr', 1]], [['chin/chin-height-incr', 1]]],
  'face.asymmetry': [[['asym/asym-brown-1-l', 0.5], ['asym/asym-eye-3-r', 0.5], ['asym/asym-mouth-1-l', 0.5], ['asym/asym-nose-2-r', 0.45], ['asym/asym-jaw-1-l', 0.45], ['asym/asym-cheek-1-r', 0.4]], [['asym/asym-brown-2-r', 0.5], ['asym/asym-eye-5-l', 0.5], ['asym/asym-mouth-2-r', 0.5], ['asym/asym-nose-1-l', 0.45], ['asym/asym-jaw-2-r', 0.45], ['asym/asym-ear-2-l', 0.5]]],
  'body.head_ratio': [[['head/head-scale-horiz-decr', 0.8], ['head/head-scale-vert-decr', 0.8], ['head/head-scale-depth-decr', 0.8]], [['head/head-scale-horiz-incr', 0.8], ['head/head-scale-vert-incr', 0.8], ['head/head-scale-depth-incr', 0.8]]],
  'body.neck_ratio': [[['measure/measure-neck-circ-decr', 1]], [['measure/measure-neck-circ-incr', 1]]],
  'body.hand_ratio': [lr('armslegs/*-hand-scale-decr'), lr('armslegs/*-hand-scale-incr')],
  'body.upperarm_ratio': [[['measure/measure-upperarm-circ-decr', 1]], [['measure/measure-upperarm-circ-incr', 1]]],
  'body.thigh_ratio': [[['measure/measure-thigh-circ-decr', 1]], [['measure/measure-thigh-circ-incr', 1]]],
  'body.calf_ratio': [[['measure/measure-calf-circ-decr', 1]], [['measure/measure-calf-circ-incr', 1]]],
  'body.shoulder_ratio': [[['measure/measure-shoulder-dist-decr', 1]], [['measure/measure-shoulder-dist-incr', 1]]],
  'body.chest_ratio': [[['measure/measure-bust-circ-decr', 1]], [['measure/measure-bust-circ-incr', 1]]],
  'body.waist_ratio': [[['measure/measure-waist-circ-decr', 1]], [['measure/measure-waist-circ-incr', 1]]],
  'body.hip_ratio': [[['measure/measure-hips-circ-decr', 1]], [['measure/measure-hips-circ-incr', 1]]],
  'body.arm_ratio': [[['measure/measure-upperarm-length-decr', 1], ['measure/measure-lowerarm-length-decr', 1]], [['measure/measure-upperarm-length-incr', 1], ['measure/measure-lowerarm-length-incr', 1]]],
  'body.leg_ratio': [[['measure/measure-upperleg-height-decr', 1], ['measure/measure-lowerleg-height-decr', 1]], [['measure/measure-upperleg-height-incr', 1], ['measure/measure-lowerleg-height-incr', 1]]]
};
/** Whole faces to start from: skull, jaw, eyes, nose and mouth that belong together. The first is the plain one. */
export const FACE_TYPES = [
  [],
  // oval, fine nose, single eyelid
  [['head/head-oval', 0.8], ['head/head-scale-horiz-decr', 0.25], ['nose/nose-width2-decr', 0.4], ...lr('eyes/*-eye-eyefold-down', 0.7), ...lr('eyes/*-eye-height2-decr', 0.35), ['chin/chin-height-incr', 0.25]],
  // round, full cheeks, short nose
  [['head/head-round', 0.8], ...lr('cheek/*-cheek-volume-incr', 0.8), ['nose/nose-scale-vert-decr', 0.5], ['nose/nose-point-up', 0.4], ['chin/chin-height-decr', 0.4], ...lr('eyes/*-eye-scale-incr', 0.3)],
  // square, strong jaw, straight brows
  [['head/head-square', 0.8], ['chin/chin-bones-incr', 0.7], ['chin/chin-width-incr', 0.5], ['eyebrows/eyebrows-angle-down', 0.4], ['nose/nose-width1-incr', 0.3], ['mouth/mouth-scale-horiz-incr', 0.4]],
  // long and narrow
  [['head/head-rectangular', 0.7], ['head/head-scale-vert-incr', 0.3], ['nose/nose-scale-vert-incr', 0.6], ['nose/nose-hump-incr', 0.35], ...lr('cheek/*-cheek-volume-decr', 0.6), ['mouth/mouth-philtrum-volume-incr', 0.4]],
  // heart: wide forehead, pointed chin
  [['head/head-invertedtriangular', 0.7], ['forehead/forehead-temple-incr', 0.4], ['chin/chin-triangle', 0.6], ...lr('eyes/*-eye-scale-incr', 0.35), ['mouth/mouth-cupidsbow-incr', 0.6]],
  // high cheekbones, sunken cheeks
  [['head/head-diamond', 0.8], ...lr('cheek/*-cheek-bones-incr', 0.9), ...lr('cheek/*-cheek-inner-decr', 0.6), ...lr('eyes/*-eye-corner2-up', 0.5), ['chin/chin-prominent-incr', 0.3]],
  // broad flat nose, full lips, southern
  [['nose/nose-scale-horiz-incr', 0.6], ['nose/nose-flaring-incr', 0.5], ['nose/nose-greek-decr', 0.6], ['mouth/mouth-upperlip-volume-incr', 0.6], ['mouth/mouth-lowerlip-volume-incr', 0.6], ['mouth/mouth-scale-horiz-incr', 0.3], ['forehead/forehead-nubian-incr', 0.3]],
  // heavy face, soft jaw, small eyes
  [['head/head-fat-incr', 0.6], ['neck/neck-double-incr', 0.35], ...lr('eyes/*-eye-scale-decr', 0.5), ...lr('eyes/*-eye-bag-incr', 0.4), ['nose/nose-volume-incr', 0.5], ['mouth/mouth-laugh-lines-in', 0.4]],
  // young: big forehead, low features
  [['head/head-age-decr', 0.7], ['forehead/forehead-scale-vert-incr', 0.4], ['nose/nose-scale-vert-decr', 0.3], ['chin/chin-prominent-decr', 0.4], ...lr('cheek/*-cheek-trans-down', 0.4)],
  // deep-set eyes, arched nose, thin lips
  [...lr('eyes/*-eye-push1-in', 0.6), ['nose/nose-curve-convex', 0.5], ['nose/nose-point-down', 0.4], ['mouth/mouth-upperlip-volume-decr', 0.5], ['mouth/mouth-lowerlip-volume-decr', 0.4], ['head/head-triangular', 0.4], ...lr('eyes/*-eye-eyefold-up', 0.5)],
  // wide-set eyes, wide mouth, receding chin
  [...lr('eyes/*-eye-trans-out', 0.6), ...lr('eyes/*-eye-epicanthus-in', 0.6), ['mouth/mouth-scale-horiz-incr', 0.6], ['mouth/mouth-trans-forward', 0.35], ['chin/chin-prognathism-decr', 0.4], ['nose/nose-base-up', 0.4], ['head/head-trans-down', 0.1]]
];
/** Facial movements, applied on top of the shaped face while the game runs. */
const both = (f, w = 1) => [[f.replace('*', 'left'), w], [f.replace('*', 'right'), w]];
export const EXPRESSIONS = {
  blinkL: [['eye-left-closure', 1]], blinkR: [['eye-right-closure', 1]], wide: both('eye-*-opened-up'), squint: both('eye-*-slit'),
  browUp: both('eyebrows-*-up'), browDown: both('eyebrows-*-down'), browSad: both('eyebrows-*-inner-up'),
  smile: [['mouth-corner-puller', 1]], frown: [['mouth-depression', 1]], open: [['mouth-open', 1]], pucker: [['mouth-pursing', 1]], press: [['mouth-compression', 1]], teeth: [['mouth-parling', 1]], sneer: both('nose-*-elevation')
};
/** Game name, source clip, whether it loops, and how much bent knees are straightened. */
export const CLIPS = [
  ['idle', 'idle-subtle', true, 0.72], ['idle2', 'idle-a', true, 0.72], ['walk', 'walk', true, 0.18], ['walkF', 'walk-female', true, 0.18], ['jog', 'jog', true], ['sprint', 'sprint', true], ['back', 'walk-backwards', true],
  ['jump', 'jump-air', true], ['land', 'jump-land', false], ['wave', 'greeting', false, 0.72], ['talk', 'idle-talking', true, 0.72], ['phone', 'idle-talkingphone', true, 0.72], ['clap', 'clapping', true, 0.72],
  ['dance', 'dance-simple', true], ['nod', 'yes', false, 0.72], ['sitDown', 'sitting-enter', false], ['sit', 'sitting-idle', true], ['standUp', 'sitting-exit', false], ['eat', 'consume', false], ['fix', 'fixing-kneeling', true],
  ['stroll', 'walk-relaxed', true, 0.18], ['happyWalk', 'walk-happy', true], ['formalWalk', 'walk-formal', true, 0.18], ['jogF', 'run-female', true], ['turnLeft', 'turn-left-90', false], ['turnRight', 'turn-right-90', false],
  ['listen', 'idle-listening', true, 0.72], ['arms', 'idle-foldarms', true, 0.72], ['texting', 'texting-walk', true, 0.18], ['carry', 'walk-carry', true, 0.18], ['pickUp', 'pick-up', false], ['takeUp', 'pickup-table', false], ['use', 'interact', false, 0.72], ['openDoor', 'open-door', false, 0.72], ['knock', 'knock', false, 0.72],
  ['sitTalk', 'sitting-talking', true], ['write', 'sitting-writing', true], ['drive', 'driving', true], ['sleep', 'sleeping', true], ['getUp', 'laytoidle', false], ['cheer', 'cheer-two-arms', false, 0.72], ['refuse', 'reject', false, 0.72], ['confused', 'confused', false, 0.72], ['angry', 'angry', true, 0.72], ['tired', 'tired-hunched', true], ['groundSit', 'sit-ground-idle', true]
];
