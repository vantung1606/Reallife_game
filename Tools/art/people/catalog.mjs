// Who is taken from the Rocketbox library: the face, the clothes, and which of the two may be worn by others.
// face.common: how often residents have this face; face.age: grown or older. wear.bare: parts of the body where skin shows. wear.dye: the shirt also exists in other colours.
const HANDS = 'wrist|finger', ARMS = `${HANDS}|arm`, FORE = `${HANDS}|lowerarm`, NECK = 'neck|clavicle|spine02', LEGS = 'leg|foot|toe', CALF = 'lowerleg|foot|toe';
const one = (id, face, wear) => ({ id, face, wear }), face = (common, age = 'young') => ({ common, age }), wear = (name, kind, bare, more = {}) => ({ name, kind, bare, ...more });
export const PEOPLE = {
  Female_Adult_03: one('f01', face(5), wear('Áo hai dây tím, quần âu', 'casual', `${ARMS}|${NECK}|foot|toe`)),
  Business_Female_03: one('f02', face(5, 'grown'), wear('Vest nâu, chân váy', 'office', `${HANDS}|${CALF}`)),
  Female_Adult_05: one('f03', face(5), wear('Áo khoác hồng, quần jean', 'casual', HANDS)),
  Female_Adult_08: one('f04', face(3), wear('Áo thun, quần jean', 'casual', `${ARMS}|${NECK}`, { dye: true })),
  Female_Adult_12: one('f05', face(5), wear('Áo khoác mỏng, quần lửng', 'casual', `${HANDS}|${CALF}`)),
  Female_Adult_14: one('f06', face(4), wear('Áo len buộc eo, quần jean', 'casual', HANDS, { dye: true })),
  Sports_Female_02: one('f07', face(5), wear('Áo ba lỗ, quần thể thao', 'sport', `${ARMS}|${NECK}`, { dye: true })),
  Female_Adult_02: one('f08', face(2, 'grown'), wear('Áo len, chân váy jean', 'casual', `${HANDS}|${CALF}`, { dye: true })),
  Female_Adult_11: one('f09', face(2), wear('Đầm len nâu, bốt cao', 'elegant', `${HANDS}`)),
  Female_Adult_17: one('f10', face(0.4), wear('Áo thun cổ rộng, quần jean', 'casual', `${ARMS}|${NECK}|foot|toe`, { dye: true })),
  Female_Adult_01: one('f11', face(0.4), wear('Sơ mi ngắn tay, quần jean', 'casual', FORE, { dye: true })),
  Female_Adult_15: one('f12', face(1), wear('Sơ mi, chân váy đen', 'office', `${HANDS}|${CALF}`, { dye: true })),
  Business_Female_04: one('f13', face(2, 'grown'), wear('Vest kẻ sọc', 'office', `${HANDS}|${NECK}`)),
  Business_Female_01: one('f14', face(0.7), wear('Vest đen', 'suit', `${HANDS}|foot|toe`)),
  Medical_Female_01: one('f15', face(3), wear('Đồng phục điều dưỡng', 'nurse', `${ARMS}|${NECK}`)),
  Medical_Female_02: one('f16', face(2, 'grown'), wear('Áo blouse bác sĩ', 'doctor', HANDS)),
  Chef_Female_01: one('f17', null, wear('Đồng phục đầu bếp', 'cook', HANDS)),
  Security_Female_01: one('f18', face(0.7), wear('Đồng phục bảo vệ', 'guard', HANDS)),
  Male_Adult_10: one('m01', face(6), wear('Áo khoác thể thao', 'sport', HANDS, { dye: true })),
  Business_Male_02: one('m02', face(6), wear('Vest xanh than', 'suit', HANDS)),
  Male_Adult_09: one('m03', face(5), wear('Áo thun đen, quần jean', 'casual', ARMS)),
  Male_Adult_01: one('m04', face(2), wear('Áo polo sọc, quần lửng', 'casual', `${ARMS}|${CALF}`)),
  Male_Adult_08: one('m05', face(2), wear('Sơ mi xắn tay, quần tây', 'office', FORE, { dye: true })),
  Male_Adult_02: one('m06', face(2), wear('Áo len cổ tim, quần tây', 'casual', HANDS, { dye: true })),
  Male_Adult_06: one('m07', face(1.5), wear('Áo thun dài tay, quần jean', 'casual', HANDS, { dye: true })),
  Male_Adult_20: one('m08', face(2), wear('Áo nỉ có mũ, quần jean', 'casual', FORE, { dye: true })),
  Business_Male_06: one('m09', face(4, 'grown'), wear('Sơ mi, quần tây', 'office', HANDS, { dye: true })),
  Business_Male_01: one('m10', face(3), wear('Vest đen, cà vạt đỏ', 'suit', HANDS)),
  Male_Adult_14: one('m11', face(1, 'old'), wear('Sơ mi dài tay, quần kaki', 'office', HANDS, { dye: true })),
  Male_Adult_11: one('m12', face(1), wear('Sơ mi ngắn tay, quần jean', 'casual', ARMS, { dye: true })),
  Male_Adult_16: one('m13', face(0.3), wear('Áo thun, quần jean', 'casual', ARMS, { dye: true })),
  Male_Adult_05: one('m14', face(1.5, 'old'), wear('Áo ghi lê, quần nâu', 'casual', HANDS)),
  Male_Adult_07: one('m15', face(2), wear('Áo khoác xám, quần jean', 'casual', HANDS)),
  Business_Male_07: one('m16', face(1, 'old'), wear('Sơ mi cà vạt, quần jean', 'office', HANDS)),
  Construction_Male_04: one('m17', face(0.7), wear('Yếm công nhân, mũ bảo hộ', 'worker', ARMS)),
  Construction_Male_02: one('m18', face(1, 'old'), wear('Đồ thợ máy, mũ bảo hộ', 'worker', HANDS)),
  Medical_Male_03: one('m19', face(1, 'old'), wear('Áo blouse bác sĩ', 'doctor', HANDS)),
  Security_Male_01: one('m20', face(1, 'old'), wear('Đồng phục bảo vệ', 'guard', HANDS)),
  Sports_Male_04: one('m21', face(2), wear('Áo ba lỗ, quần thể thao', 'sport', `${ARMS}|${NECK}|${CALF}`)),
  Wood_Male_01: one('m22', null, wear('Sơ mi túi ngực, quần jean', 'casual', HANDS, { dye: true })),
  Gardener_Male_01: one('m23', face(1.5, 'old'), wear('Đồ làm vườn, ủng vàng', 'farmer', '^$')),
  Police_Male_01: one('m24', null, wear('Đồng phục xanh', 'guard', HANDS))
};
/** The movements of the face the game knows, made of the 52 shapes that follow Apple's order. */
const both = (a, w = 1) => ({ [`AK_${String(a).padStart(2, '0')}`]: w, [`AK_${String(a + 1).padStart(2, '0')}`]: w });
export const EXPRESSIONS = {
  blinkL: { AK_09: 1 }, blinkR: { AK_10: 1 }, wide: both(21), squint: { ...both(19), ...both(7, 0.5) }, browUp: { AK_03: 1, ...both(4) }, browDown: both(1), browSad: { AK_03: 1 },
  smile: both(44), frown: both(30), open: { AK_25: 1 }, pucker: { AK_38: 1 }, press: both(36), teeth: { ...both(48, 0.5), ...both(34, 0.5) }, sneer: both(50)
};
