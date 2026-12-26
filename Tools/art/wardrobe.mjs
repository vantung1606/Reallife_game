// Clothes and hair from the MakeHuman community packs, and what is made here. Every tint becomes an item of its own on the same shape.
// ease: how far the cloth stands off the body, in decimetres; drop: how much longer it is than the source; price in cents.
export const WARDROBE = [
  { code: 'tee', price: 12000, slot: 'top', name: 'Áo thun', from: 'toigo_basic_tucked_t-shirt', ease: 0.08, drop: 0.9, tints: { white: ['trắng', '#e9e7e1'], black: ['đen', '#26272a'], navy: ['xanh than', '#2a3a55'], red: ['đỏ gạch', '#9a3a30'], sage: ['xanh lá nhạt', '#8b9c82'] } },
  { code: 'tee_f', price: 12000, slot: 'top', name: 'Áo thun nữ dáng rộng', from: 'joepal_crude_t-shirt_female', ease: 0.07, drop: 0.25, tints: { cream: ['kem', '#e6dcc6'], pink: ['hồng', '#d5a1a0'], grey: ['xám', '#8f9296'] } },
  { code: 'polo', price: 18000, slot: 'top', name: 'Áo polo', from: 'namuhekam_male_polo_shirt', ease: 0.05, tints: { green: ['đồng phục xanh', '#1f6d52'], blue: ['xanh dương', '#3b628e'], white: ['trắng', '#e4e4df'] } },
  { code: 'shirt', price: 28000, slot: 'top', name: 'Sơ mi bỏ ngoài', from: 'elvs_male_shirt_untucked_bd1', ease: 0.05, tints: { white: ['trắng', '#e8e8e4'], sky: ['xanh nhạt', '#a9bfd3'], olive: ['rêu', '#6d7051'] } },
  { code: 'office', price: 34000, slot: 'top', name: 'Sơ mi cà vạt', tucked: true, tie: 242, from: 'elvs_male_shirt_tie_tucked1', ease: 0.03, tints: { white: ['trắng', '#e2e4e6'], blue: ['xanh nhạt', '#b4c4d6'] } },
  { code: 'hoodie', price: 38000, depth: 0.16, slot: 'top', name: 'Áo nỉ có mũ', from: 'elvs_hooded_sweat_jacket1', ease: 0.05, tints: { grey: ['xám', '#77797c'], black: ['đen', '#2b2c30'] } },
  { code: 'sunjacket', price: 22000, plain: true, slot: 'top', name: 'Áo chống nắng', from: 'elvs_hooded_sweat_jacket1', ease: 0.09, drop: 0.35, tints: { lilac: ['tím nhạt', '#b3a4c4'], mint: ['xanh bạc hà', '#9fc0b3'], beige: ['be', '#cdbb9f'] } },
  { code: 'raincoat', price: 9000, plain: true, slot: 'top', name: 'Áo mưa', from: 'elvs_hooded_sweat_jacket1', ease: 0.2, drop: 2.2, finish: 'rubber', tints: { yellow: ['vàng', '#d9a823'], blue: ['xanh', '#2f6f9c'] } },
  { code: 'sweater', price: 42000, slot: 'top', name: 'Áo len', from: 'mindfront_knitted_sweater_02', ease: 0.04, tints: { wine: ['đỏ rượu', '#6d2c33'], oat: ['yến mạch', '#c3b295'] } },
  { code: 'tank', price: 8000, slot: 'top', name: 'Áo ba lỗ', from: 'mindfront_tank_top_01', ease: 0.1, tints: { white: ['trắng', '#e2e1dc'], navy: ['xanh than', '#2e3b52'] } },
  { code: 'sleeveless', price: 19000, slot: 'top', name: 'Sơ mi sát nách', tucked: true, from: 'punkduck_sleeveless_shirt', ease: 0.03, tints: { white: ['trắng', '#ece8df'], coral: ['san hô', '#cc7d68'] } },
  { code: 'aodai', price: 95000, slot: 'top', name: 'Áo dài', from: 'mindfront_knitted_sweater_02', ease: 0.04, drop: 0.35, panels: true, finish: 'silk', plain: true, tints: { white: ['trắng', '#eee9dd'], red: ['đỏ', '#a32630'], blue: ['xanh ngọc', '#2f7f86'], violet: ['tím Huế', '#6a4a86'] } },
  { code: 'classic', price: 36000, slot: 'bottom', name: 'Quần jean ống đứng', from: 'punkduck_male_classic_jeans', tints: { indigo: ['chàm', '#3c5273'], black: ['đen', '#2d2e33'] } },
  { code: 'worn', price: 30000, slot: 'bottom', name: 'Quần vải thô', from: 'mindfront_male_trousers_2', tints: { khaki: ['kaki', '#978468'], grey: ['xám', '#5d6064'] } },
  { code: 'trouser', price: 42000, slot: 'bottom', name: 'Quần âu', from: 'elvs_male_trouser', tints: { black: ['đen', '#2a2b2f'], navy: ['xanh đen', '#2c3447'] } },
  { code: 'shorts', price: 18000, slot: 'bottom', name: 'Quần short lửng', from: 'elvs_male_trouser_short_1', tints: { khaki: ['kaki', '#a08c6c'], black: ['đen', '#303136'] } },
  { code: 'skinny', price: 36000, slot: 'bottom', name: 'Quần jean ôm nữ', from: 'punkduck_female_tight_jeans', tints: { blue: ['xanh', '#4f6d92'], black: ['đen', '#2d2e33'] } },
  { code: 'wide', price: 29000, slot: 'bottom', name: 'Quần ống rộng', from: 'elvs_gored_elephant_pants', plain: true, tints: { white: ['trắng', '#eae6dc'], black: ['đen', '#2b2b2f'], tan: ['nâu nhạt', '#a98c6d'] } },
  { code: 'fullskirt', price: 33000, slot: 'bottom', name: 'Chân váy dài', from: 'toigo_long_full_skirt', plain: true, tints: { brown: ['nâu', '#6f5241'], navy: ['xanh than', '#34415a'] } },
  { code: 'shift', price: 46000, slot: 'dress', name: 'Đầm suông', from: 'toigo_shift_dress', ease: 0.04, tints: { black: ['đen', '#2c2c30'], blue: ['xanh thiên thanh', '#7f9fb8'], rose: ['hồng đất', '#b27a72'] } },
  { code: 'sundress', price: 48000, slot: 'dress', name: 'Váy hoa dáng xòe', from: 'toigo_camisole_dress_with_full_skirt', tints: { violet: ['tím', null] } },
  { code: 'boots', price: 88000, slot: 'footwear', name: 'Giày da cổ thấp', from: 'toigo_ankle_boots_male', tints: { brown: ['nâu', '#5c4130'], black: ['đen', '#26262a'] } },
  { code: 'flats', price: 26000, slot: 'footwear', name: 'Giày búp bê', from: 'toigo_ballet_flats', tints: { black: ['đen', '#29292d'], nude: ['da', '#b98f78'] } },
  { code: 'cap', price: 9000, slot: 'hat', name: 'Mũ lưỡi trai', from: 'toigo_maga_hat', plain: true, tints: { black: ['đen', '#2a2b2f'], red: ['đỏ', '#9b2f2c'], white: ['trắng', '#dedcd4'] } },
  { code: 'conical', price: 4000, slot: 'hat', name: 'Nón lá', made: 'conical', finish: 'straw', tints: { straw: ['', null] } },
  { code: 'helmet', price: 21000, slot: 'hat', name: 'Mũ bảo hiểm', made: 'helmet', finish: 'shell', tints: { white: ['trắng', '#e2e2df'], red: ['đỏ', '#a4302c'], blue: ['xanh', '#2d5f96'] } }
];
/** Hair styles 19 and up: [folder in the packs]. Earlier numbers are in catalog.mjs. */
export const PACK_HAIR = ['toigo_inverted_bob_with_bangs', 'toigo_blunt_bob', 'culturalibre_hair_01', 'rehmanpolanski_hair_bun_brown', 'elvs_unkempt_french_braid', 'elvs_hazel_hair', 'punkduck_alpha7_curly'];
