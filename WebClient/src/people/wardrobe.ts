/** Everything there is to wear. The table is also the source of Database/Seeds/0018_chibi_people.sql and, for the VIP pieces, 0026_vip_fashion.sql (Tools/art/chibi/seed.mjs); a test compares both. */
export type Slot = 'top' | 'bottom' | 'dress' | 'footwear' | 'hat' | 'glasses' | 'backpack' | 'accessory' | 'watch' | 'jewelry';
/** free: everybody has it from the first day; shop: for sale; work: worn at work and given as a reward; vip: part of a collection, sold for diamonds only. */
export type Way = 'free' | 'shop' | 'work' | 'vip' | 'event';
/** event: only the badges of a season bring it. */
/** One color for each colored part of a thing. A second color and the number of a pattern may follow: 'ffffff+d94f45+1'. */
export type Hue = readonly [name: string, ...colors: string[]];
export interface Garment { code: string; slot: Slot; name: string; way: Way; /** In hundredths of a Realm Coin. */ price: number; /** Whom the dice dress in it. */ of: 'all' | 'girl' | 'boy'; hues: readonly Hue[]; /** The model it is made from, where that is another garment in other colors. */ mesh?: string; /** The seed that brought it, where that is not one of the first two. */ later?: true }

const W = 'fffaf0', INK = '2f3340', GOLD = 'f2c14e';
const g = (code: string, slot: Slot, name: string, way: Way, price: number, of: Garment['of'], ...hues: Hue[]): Garment => ({ code, slot, name, way, price, of, hues });

/** The price of a VIP piece, given in diamonds. */
const v = (code: string, slot: Slot, name: string, gems: number, of: Garment['of'], ...hues: Hue[]): Garment => g(`vip_${code}`, slot, name, 'vip', gems * 2000, of, ...hues);
const NIGHT = '1d1f27', IVORY = 'f8f4ea', SILVER = 'dfe5ec', BRASS = 'd8ab4e';
/** VIP pieces: each has a cut of its own. They are sold in the collections of collections.ts. */
const LUXE: readonly Garment[] = [
  v('mang_to', 'top', 'Măng tô hai hàng nút', 240, 'all', ['đen tuyền', NIGHT, '34363f', BRASS], ['lạc đà', 'b58a5c', IVORY, '5a3b28']),
  v('polo_len', 'top', 'Polo len khoác vai', 170, 'all', ['kem xanh than', 'efe4cd', 'fbf5e6', '33456b', BRASS], ['xanh rêu', '55694c', 'e9dfc6', 'e2cfa8', BRASS]),
  v('khoac_ky_thuat', 'top', 'Áo khoác kỹ thuật', 220, 'all', ['than chì', '363a44', 'c9d0d8', 'd8692f'], ['cát sa mạc', 'b9a584', '4a4338', '3a352d']),
  v('khoac_lua', 'top', 'Khoác lụa hộp đêm', 200, 'all', ['tím đêm', '3b2d63', '16171d', 'd9dfe8', '1b1626'], ['đỏ rượu', '6d1f34', '16171d', BRASS, '240d14']),
  v('vest_trang', 'top', 'Vest ngà ve lụa', 220, 'all', ['ngà', IVORY, 'fffdf7', SILVER, 'cfd8e3']),
  v('vest_ba_manh', 'top', 'Vest ba mảnh', 240, 'all', ['xanh hải quân', '27355a', 'fbf8f0', 'a8763a', '31416b'], ['xám khói', '6f7580', 'fbf8f0', '7a2436', '59606c']),
  v('tuxedo', 'top', 'Tuxedo nhung', 240, 'all', ['xanh ngọc đêm', '123f42', 'fbf8f0', '14161c'], ['đỏ mận', '5a1230', 'fbf8f0', '14161c']),
  v('ao_da', 'top', 'Áo da biker', 230, 'all', ['đen', '22232a', SILVER, 'e9e5dc'], ['nâu cổ', '5f3a24', BRASS, 'efe6d4']),
  v('cardigan', 'top', 'Cardigan vặn thừng', 180, 'all', ['kem học viện', 'f1e6cd', 'fbf8f0', '2d3f6b', BRASS], ['đỏ đô', '7a2133', 'fbf8f0', 'f1e6cd', BRASS]),
  v('len_co_lo', 'top', 'Len gân cổ lọ', 130, 'all', ['yến mạch', 'dccfb8'], ['đen', '25262d']),
  v('ao_track', 'top', 'Áo track lụa', 170, 'all', ['xanh thông', '1f4a3c', 'f3ead2', BRASS], ['đen trắng', '23252d', 'f4f1ea', SILVER]),
  v('trench', 'top', 'Trench coat', 260, 'all', ['be cổ điển', 'c9ad7f', '5a3b28', '4a3424', 'f7f1e3'], ['xanh rêu', '5b6149', '34291f', '2c251d', 'f3ead2']),
  v('phao_long', 'top', 'Áo phao cổ lông', 260, 'all', ['trắng tuyết', 'eef2f6', 'cdb497', SILVER, '4b3a2f'], ['đen ánh', '262932', '8d7f74', BRASS, '14161c']),
  v('ngu_than', 'top', 'Áo ngũ thân gấm', 220, 'all', ['đỏ son', '9c1f2b', BRASS, BRASS], ['lam hoàng gia', '1f3a6e', BRASS, BRASS]),
  v('quan_au', 'bottom', 'Quần âu ly đứng', 110, 'all', ['đen', '22242b', '14151a', BRASS], ['xanh hải quân', '27355a', '3a2519', BRASS], ['be', 'cdb68d', '5a3b28', BRASS], ['xám khói', '6f7580', '1f2026', SILVER]),
  v('quan_cargo', 'bottom', 'Cargo dây đai', 120, 'all', ['than chì', '363a44', '22242b', 'c9d0d8'], ['cát sa mạc', 'a8946f', '4a4338', '3a352d']),
  v('quan_slim', 'bottom', 'Quần da slim', 120, 'all', ['đen', '1f2027', '121318', SILVER]),
  v('quan_ong_rong', 'bottom', 'Quần lụa ống rộng', 120, 'all', ['ngà', IVORY, SILVER], ['cà phê', '4a3529', BRASS]),
  v('chan_vay_lua', 'bottom', 'Chân váy lụa xếp ly', 130, 'girl', ['sâm panh', 'dcc39a', BRASS], ['đen', '22232a', BRASS]),
  v('quan_track', 'bottom', 'Quần track lụa', 100, 'all', ['xanh thông', '1f4a3c', 'f3ead2'], ['đen trắng', '23252d', 'f4f1ea']),
  v('dam_da_hoi', 'dress', 'Đầm dạ hội lệch vai', 340, 'girl', ['đỏ ruby', '96152f', 'e9c98a'], ['xanh sapphire', '1c3380', 'dbe4f2']),
  v('dam_tweed', 'dress', 'Bộ tweed Paris', 320, 'girl', ['hồng phấn', 'f0c3c8', IVORY, 'fdf6ee'], ['đen trắng', '2c2e37+565a68+2', IVORY, 'fdf6ee']),
  v('dam_kim_sa', 'dress', 'Đầm kim sa tua rua', 320, 'girl', ['bạc trăng', 'b9c3d4', '8f9bb0'], ['vàng đêm', 'c49a45', '3a2c17']),
  v('ao_dai_gam', 'dress', 'Áo dài gấm cườm', 340, 'girl', ['đỏ vàng', 'b81f2e', 'f8f0dc', 'eec35c'], ['xanh ngọc', '14695f', 'f8f0dc', 'e6cf93']),
  v('giay_oxford', 'footwear', 'Giày Oxford', 90, 'all', ['đen', '1e1f25', '101115', '101115'], ['nâu hạt dẻ', '6a3d24', '2a1a12', '2a1a12']),
  v('giay_loafer', 'footwear', 'Loafer khuy vàng', 90, 'all', ['nâu', '6a3d24', '2a1a12', BRASS], ['trắng ngà', 'f3ecdc', 'cbbd9f', SILVER], ['đen', '1e1f25', '101115', BRASS]),
  v('sneaker', 'footwear', 'Sneaker đế sóng', 110, 'all', ['trắng cam', 'f7f4ee', 'fffdf8', 'd8692f', '363a44'], ['xanh kem', 'f3ead2', 'fffdf8', '1f4a3c', BRASS]),
  v('giay_chelsea', 'footwear', 'Chelsea boots', 100, 'all', ['đen', '1f2027', '121318'], ['nâu', '5f3a24', '2e1c12']),
  v('giay_cao_got', 'footwear', 'Giày gót kim loại', 100, 'girl', ['đen', '1f2027', BRASS], ['đỏ', '96152f', BRASS], ['ngà', 'f3ecdc', BRASS]),
  v('mu_beanie', 'hat', 'Beanie dệt gân', 50, 'all', ['than chì', '363a44', 'c9d0d8'], ['kem', 'efe4cd', BRASS]),
  v('mu_fedora', 'hat', 'Mũ fedora', 70, 'all', ['đen', '24262e', '101115'], ['lạc đà', 'b58a5c', '3a2519']),
  v('khan_dong', 'hat', 'Khăn đóng', 60, 'all', ['đỏ son', '9c1f2b', BRASS], ['lam', '1f3a6e', BRASS], ['ngọc', '14695f', 'e6cf93']),
  v('kinh_phi_cong', 'glasses', 'Kính phi công', 70, 'all', ['vàng', BRASS, '4a3a2c'], ['bạc', SILVER, '2b2f3a']),
  v('cap_da', 'backpack', 'Cặp da đeo chéo', 90, 'all', ['nâu', '6a3d24', '4a2917', BRASS], ['đen', '22232a', '14151a', SILVER]),
  v('tui_chan_bong', 'backpack', 'Túi trần quả trám', 100, 'girl', ['đen', '22232a', BRASS], ['kem', 'f3e8d2', BRASS]),
  v('dong_ho', 'watch', 'Đồng hồ thép', 110, 'all', ['thép', SILVER, '1d2740', 'f4f6fa'], ['vàng', BRASS, '16171d', 'f7ecd0']),
  v('day_chuyen', 'jewelry', 'Dây chuyền mặt đá', 80, 'all', ['bạc', SILVER, '6fa8e0'], ['vàng', BRASS, 'c23a4b']),
  v('trang_suc', 'accessory', 'Vòng tay và nhẫn', 80, 'all', ['bạc', SILVER, 'a9d5ee'], ['vàng', BRASS, 'e0525a'])
];

/** Pieces of the seasons and the set Ngân Hà: known cuts in colors of their own, with something in the air around whoever wears them (effects.ts). Also in Database/Seeds/0032_season_wear.sql. */
const n = (code: string, mesh: string, slot: Slot, name: string, way: Way, price: number, of: Garment['of'], ...hues: Hue[]): Garment => ({ code, slot, name, way, price, of, hues, mesh, later: true });
const FESTIVE: readonly Garment[] = [
  n('le_noel_ao', 'ao_phao', 'top', 'Áo phao Noel', 'event', 480000, 'all', ['đỏ tuyết', 'e0484f', 'ffffff']), n('le_noel_quan', 'quan_jogger', 'bottom', 'Quần Noel', 'event', 240000, 'all', ['trắng', 'fbfbff', 'e0484f']),
  n('le_noel_giay', 'bot_da', 'footwear', 'Bốt tuyết', 'event', 200000, 'all', ['ánh băng', 'eef6ff', 'bcd9f0', '8fc3ea']), n('le_noel_mu', 'mu_len', 'hat', 'Mũ Noel', 'event', 120000, 'all', ['đỏ tuyết', 'e0484f', 'ffffff']),
  n('le_noel_dam', 'dam_cong_chua', 'dress', 'Đầm Băng Tuyết', 'event', 640000, 'girl', ['xanh băng', 'a9dcff', 'ffffff', 'e6f4ff']), n('le_noel_canh', 'canh_tien', 'backpack', 'Cánh Băng', 'event', 600000, 'all', ['pha lê', 'c4ecff']),
  n('le_tet_ao', 'vip_ngu_than', 'top', 'Ngũ thân Mai Vàng', 'event', 480000, 'all', ['đỏ mai', 'e2434c', 'ffd35c', 'ffd35c']), n('le_tet_quan', 'vip_quan_ong_rong', 'bottom', 'Quần lụa Tết', 'event', 240000, 'all', ['ngà vàng', 'fff6e4', 'ffd35c']),
  n('le_tet_mu', 'vip_khan_dong', 'hat', 'Khăn đóng Tết', 'event', 120000, 'all', ['đỏ mai', 'e2434c', 'ffd35c']), n('le_tet_dai', 'ao_dai', 'dress', 'Áo dài Hoa Đào', 'event', 640000, 'girl', ['hồng đào', 'ff9ab5', 'fff8f0', 'ffd35c']),
  n('le_tet_canh', 'canh_tien', 'backpack', 'Cánh Hoa Đào', 'event', 600000, 'all', ['hồng phấn', 'ffb3c8']),
  n('vip_sao_ao', 'ao_bomber', 'top', 'Bomber Ngân Hà', 'vip', 840000, 'all', ['tím sao', '6d5ce0', 'fffaf0', 'ffd35c']), n('vip_sao_quan', 'quan_jogger', 'bottom', 'Quần Ngân Hà', 'vip', 420000, 'all', ['tím đêm', '4a3db2', 'ffd35c']),
  n('vip_sao_giay', 'giay_the_thao', 'footwear', 'Giày Ngân Hà', 'vip', 360000, 'all', ['ánh sao', '9a86ff', 'fffaf0', 'ffd35c']), n('vip_sao_canh', 'canh_tien', 'backpack', 'Cánh Ngân Hà', 'vip', 630000, 'all', ['tím sáng', 'bda8ff'])
];

export const GARMENTS: readonly Garment[] = [
  // Tops
  g('ao_thun', 'top', 'Áo thun', 'free', 12000, 'all', ['trắng kem', W, 'f0b9a8'], ['vàng bơ', 'ffd97a', W], ['xanh trời', '8cc4e8', W], ['hồng phấn', 'f7b3c0', W], ['kẻ ngang xanh', `${W}+4f86b5+1`, '4f86b5'], ['kẻ ngang đỏ', `${W}+dd5a55+1`, 'dd5a55'], ['xanh rêu', '7f9f6c', W], ['đen than', '3a3d49', 'ffd97a']),
  g('ao_thun_tim', 'top', 'Áo thun trái tim', 'free', 14000, 'girl', ['hồng', 'f9c3cd', W, W, 'e8556d'], ['trắng', W, 'e8556d', W, 'e8556d'], ['tím nhạt', 'cdb9ea', W, W, 'fff3f6'], ['bạc hà', 'aee0cd', W, W, 'f2708a']),
  g('ao_thun_sao', 'top', 'Áo thun ngôi sao', 'free', 14000, 'boy', ['xanh lam', '4a7fb8', W, W, GOLD], ['đỏ gạch', 'cf5a48', W, W, 'ffe08a'], ['xanh lá', '66a86f', W, W, GOLD], ['trắng', W, '4a7fb8', W, '4a7fb8']),
  g('ao_thun_meo', 'top', 'Áo thun mèo con', 'free', 16000, 'all', ['kem', 'fff0d2', 'e8935f', W, 'e8935f'], ['xám', 'c9ced6', '5a6272', W, '5a6272'], ['hồng', 'f9c3cd', W, W, W], ['xanh ngọc', '86cfc4', W, W, 'fff0d2']),
  g('ao_polo', 'top', 'Áo polo', 'free', 18000, 'all', ['xanh lá', '6fae78', W, W], ['đỏ đô', 'b6484e', W, W], ['xanh than', '3f557f', 'f2c14e', W], ['cam đào', 'f6a679', W, W]),
  g('ao_so_mi', 'top', 'Áo sơ mi', 'free', 28000, 'all', ['trắng', W, W, 'cfd6df'], ['xanh nhạt', 'bcd9f0', W, W], ['caro đỏ', 'e2645a+7a2b2b+2', W, W], ['caro xanh', '7fb2d9+2f4d77+2', W, W], ['kẻ sọc', `${W}+7aa0c8+4`, W, '7aa0c8']),
  g('ao_so_mi_ngan', 'top', 'Sơ mi ngắn tay', 'free', 22000, 'all', ['hoa biển', `59b3b8+fff3d6+5`, W, W], ['chấm bi', `f7d5a8+e2645a+3`, W, W], ['trắng', W, W, '9fb3c8'], ['caro vàng', 'ffd97a+d18b2c+2', W, W]),
  g('ao_ba_lo', 'top', 'Áo ba lỗ', 'free', 9000, 'boy', ['trắng', W, 'd9dfe6'], ['xanh biển', '5aa5cf', W], ['cam', 'f49a55', W], ['kẻ ngang', `${W}+5a6272+1`, '5a6272']),
  g('ao_len', 'top', 'Áo len', 'free', 36000, 'all', ['đỏ rượu', 'b04552', 'f3dcc0'], ['yến mạch', 'e6d3b3', 'b98a5e'], ['xanh rêu', '7d9b76', 'f3ead2'], ['zíc zắc', `f4e7cf+cf5a48+7`, 'cf5a48']),
  g('ao_len_tim', 'top', 'Áo len tim', 'shop', 42000, 'girl', ['kem', 'fbeedb', 'f2a3ae', W, 'e8556d'], ['hồng', 'f5b5c0', W, W, W], ['tím', 'b7a0dc', W, W, 'fff0d2']),
  g('hoodie', 'top', 'Áo hoodie', 'free', 38000, 'all', ['xám khói', 'b7bdc8', W, W], ['vàng nghệ', 'f3b640', W, W], ['tím oải hương', 'b9a5df', W, W], ['đen', '3b3e4a', W, 'ffd97a'], ['xanh bạc hà', '9ed8c6', W, W]),
  g('hoodie_tai_gau', 'top', 'Hoodie tai gấu', 'shop', 58000, 'all', ['nâu gấu', 'b98a5e', 'f3dcc0', W], ['trắng kem', 'fbf0de', 'f6b9b9', 'e8935f'], ['hồng', 'f3b1bf', 'fff0ee', W]),
  g('ao_khoac_jean', 'top', 'Áo khoác jean', 'shop', 48000, 'all', ['chàm', '5b82ad', W, GOLD], ['nhạt', '9dbfdc', W, GOLD], ['đen', '4a4f5c', W, 'd9dfe6']),
  g('ao_bomber', 'top', 'Áo bomber', 'shop', 52000, 'all', ['xanh lính', '6d7d58', W, 'e8935f'], ['hồng neon', 'ef7f9d', W, '5a4a7a'], ['xanh đen', '3f4a6b', W, GOLD]),
  g('ao_phao', 'top', 'Áo phao', 'shop', 62000, 'all', ['đỏ', 'e0584f', 'ffd97a'], ['xanh dương', '5b9bd3', W], ['kem', 'f7e6c8', 'c98b5a'], ['tím', '9b84cf', 'ffd1dc']),
  g('ao_vest', 'top', 'Áo vest', 'shop', 70000, 'boy', ['xanh than', '3f4d70', W, 'cf4b56'], ['xám', '8b93a2', W, '4a7fb8'], ['nâu', '8a6449', W, '6f8f5a']),
  g('ao_ba_ba', 'top', 'Áo bà ba', 'free', 26000, 'all', ['nâu đất', '8c6a55', '8c6a55', 'f0dcc0'], ['tím Huế', '8d6bb0', '8d6bb0', W], ['xanh lá', '5e9a78', '5e9a78', W], ['hồng sen', 'ec8fa6', 'ec8fa6', W]),
  g('ao_yem', 'top', 'Áo cổ bèo', 'free', 24000, 'girl', ['đỏ', 'e0606a', W, W], ['trắng', W, 'fbe4e4', 'e8556d'], ['xanh', '8cc4e8', W, 'f7b3c0'], ['vàng chấm', 'ffd97a+ffffff+3', W, 'e8935f']),
  // Trousers and skirts
  g('quan_jean', 'bottom', 'Quần jean', 'free', 36000, 'all', ['xanh', '53779f', '6d92ba'], ['nhạt', '93b5d2', 'aecbe2'], ['đen', '41454f', '565b67']),
  g('quan_dai', 'bottom', 'Quần tây', 'free', 34000, 'all', ['xanh đen', '414c66'], ['be', 'd4bd96'], ['xám', '8d95a3'], ['nâu', '87654c'], ['caro', 'b5a68f+6b5b4a+2']),
  g('quan_jogger', 'bottom', 'Quần jogger', 'free', 24000, 'all', ['xám', 'a3aab6', W], ['đen', '3d404b', W], ['xanh rêu', '76876a', W], ['hồng', 'efafbb', W]),
  g('quan_short', 'bottom', 'Quần soóc', 'free', 18000, 'all', ['kaki', 'cdb283'], ['xanh than', '4a5a80'], ['đỏ gạch', 'c9614f'], ['trắng', 'f6efe2']),
  g('quan_short_jean', 'bottom', 'Soóc jean', 'free', 20000, 'girl', ['xanh', '6b93bd', '93b5d2'], ['trắng', 'f3f0ea', 'dcd8d0'], ['đen', '484c58', '6a6f7d']),
  g('chan_vay_xoe', 'bottom', 'Chân váy xòe', 'free', 24000, 'girl', ['hồng', 'f29fb2', W], ['vàng chấm', 'ffd97a+ffffff+3', W], ['đỏ', 'd9545a', W], ['tím', 'a98fd4', W]),
  g('chan_vay_xep_ly', 'bottom', 'Chân váy xếp ly', 'free', 26000, 'girl', ['xanh than', '46557d', W], ['caro đỏ', 'cf5a55+4a2a30+2', W], ['be', 'dcc7a2', W]),
  g('chan_vay_dai', 'bottom', 'Chân váy dài', 'free', 30000, 'girl', ['hoa nhí', 'f3e2c7+d9545a+5', 'd9545a'], ['xanh ngọc', '6fb3aa', W], ['nâu', '9a7355', 'f3e2c7']),
  g('quan_yem', 'bottom', 'Quần yếm', 'free', 40000, 'all', ['jean', '5f88b4', '86a9cb', GOLD], ['nâu', '9a7150', 'b98f6b', GOLD], ['hồng', 'ea94a6', 'f7bcc8', W], ['xanh lá', '6d9b74', '8db993', GOLD]),
  // Whole outfits
  g('dam_hoa', 'dress', 'Đầm hoa', 'free', 46000, 'girl', ['vàng', 'ffe3a0+e8706a+5', W, 'e8706a'], ['xanh', 'a9d5ee+ffffff+5', W, 'f2a3ae'], ['đỏ', 'd9545a+fff0d2+5', W, 'fff0d2']),
  g('dam_hai_day', 'dress', 'Váy hai dây', 'free', 34000, 'girl', ['vàng', 'ffd166', W], ['hồng', 'f7a8b8', W], ['caro xanh', '8cc4e8+ffffff+2', W], ['bạc hà', '9ed8c6', W]),
  g('dam_cong_chua', 'dress', 'Đầm công chúa', 'shop', 90000, 'girl', ['hồng', 'f6a9c0', 'fff0f4', GOLD], ['xanh băng', '9ccfee', W, 'dfe8f5'], ['tím', 'b99be0', 'f6eeff', GOLD]),
  g('ao_dai', 'dress', 'Áo dài', 'free', 60000, 'girl', ['trắng', 'fdf8f0', 'fdf8f0', 'f2b8c0'], ['đỏ', 'd6454b', W, GOLD], ['xanh ngọc', '4fa6a0', W, GOLD], ['tím Huế', '8f6cb8', W, 'f7d5e8'], ['vàng', 'f6c549', W, 'd6454b']),
  g('pijama', 'dress', 'Đồ ngủ', 'free', 28000, 'all', ['mây xanh', 'bcd9f0+ffffff+3', W, W], ['hồng', 'f8c6d0+ffffff+3', W, 'e8556d'], ['kẻ sọc', `${W}+8cb4da+4`, '8cb4da', '8cb4da'], ['vàng sao', 'ffe6a3+f2a24e+3', W, W]),
  g('do_gau', 'dress', 'Đồ gấu bông', 'shop', 88000, 'all', ['nâu', 'b98a5e', 'f3dcc0'], ['trắng', 'fbf4e6', 'f9ccd2'], ['xanh khủng long', '86c58d', 'fbeedb']),
  g('hoc_sinh_nu', 'dress', 'Đồng phục nữ sinh', 'free', 38000, 'girl', ['xanh', W, '46557d', 'd9545a'], ['đỏ', W, 'b6484e+5b2430+2', 'b6484e']),
  g('hoc_sinh_nam', 'dress', 'Đồng phục nam sinh', 'free', 38000, 'boy', ['xanh', W, '46557d', 'd9545a'], ['be', W, 'c9ae82', '4a7fb8']),
  g('the_thao', 'dress', 'Đồ thể thao', 'free', 32000, 'all', ['đỏ', 'e0584f', W], ['xanh', '4a90cf', W], ['vàng', 'f6c549', '3f557f']),
  g('nong_dan', 'dress', 'Đồ nông trại', 'free', 44000, 'all', ['caro đỏ', 'de6157+fff0dc+2', '5f88b4', GOLD, 'fff0dc'], ['caro xanh', '74ad7c+fff0dc+2', '8a6a4d', GOLD, 'fff0dc'], ['caro vàng', 'f6c549+fff0dc+2', '4f6f99', GOLD, 'fff0dc']),
  g('canh_sat', 'dress', 'Đồng phục công an', 'work', 70000, 'all', ['xanh', '4f8a68', '3d6b52', '2f3340', GOLD]),
  g('cuu_hoa', 'dress', 'Đồ cứu hỏa', 'work', 70000, 'all', ['cam', 'e8743b', 'ffe14d', '3a3d49', 'd9dfe6']),
  g('bac_si', 'dress', 'Áo bác sĩ', 'work', 60000, 'all', ['trắng', 'fdfbf7', '86c5cf', W, '8fa3b8']),
  g('y_ta', 'dress', 'Đồ y tá', 'work', 60000, 'girl', ['hồng', 'fbd5dc', W, 'e8556d'], ['trắng', 'fdfbf7', 'bfe3ea', '5aa5cf']),
  g('dau_bep', 'dress', 'Đồ đầu bếp', 'work', 55000, 'all', ['trắng', 'fdfbf7', '4d5464', '2f3340', 'd9545a']),
  g('phuc_vu', 'dress', 'Đồ phục vụ quán', 'work', 50000, 'girl', ['nâu', W, '8a5f45', '2f3340', 'fdf3e3'], ['xanh', W, '4f6f99', '2f3340', 'fdf3e3']),
  g('cong_nhan', 'dress', 'Đồ công nhân', 'work', 50000, 'all', ['xanh', '4f76a8', '3f5f8a', '2f3340', 'ffe14d'], ['cam', 'e88a3b', '4a5a80', '2f3340', 'ffe14d']),
  // Shoes
  g('giay_the_thao', 'footwear', 'Giày thể thao', 'free', 48000, 'all', ['trắng', 'fbf8f2', 'fbf8f2', 'e0584f'], ['đỏ', 'dd5148', W, W], ['xanh', '4a90cf', W, W], ['đen', '3b3e4a', W, 'ffd97a']),
  g('giay_co_cao', 'footwear', 'Giày vải cổ cao', 'free', 42000, 'all', ['đỏ', 'd94f45', W, W], ['đen', '3b3e4a', W, W], ['vàng', 'f3b640', W, W], ['tím', '9b84cf', W, W]),
  g('giay_vai', 'footwear', 'Giày lười', 'free', 26000, 'all', ['trắng', 'f7f3ea', 'e9ddc8', W], ['xanh', '6b93bd', W, W], ['hồng', 'f0a3b1', W, W]),
  g('giay_tay', 'footwear', 'Giày tây', 'free', 60000, 'boy', ['nâu', '7a4d33', '3a2a20'], ['đen', '34353d', '1f2026']),
  g('giay_bup_be', 'footwear', 'Giày búp bê', 'free', 30000, 'girl', ['đỏ', 'd9454f', '6a2a30'], ['đen', '3a3b45', '23242b'], ['hồng', 'f3a6b8', W], ['trắng', 'fbf6ec', 'dccfb8']),
  g('dep', 'footwear', 'Dép quai ngang', 'free', 9000, 'all', ['xanh', '4a90cf', INK], ['đen', '3b3e4a', 'd9dfe6'], ['hồng', 'f29fb2', W]),
  g('dep_to_ong', 'footwear', 'Dép tổ ong', 'free', 6000, 'all', ['trắng vàng', 'fbf3dc', 'fbf3dc'], ['xanh', W, '4a90cf']),
  g('ung', 'footwear', 'Ủng cao su', 'free', 32000, 'all', ['vàng', 'ffc93c', 'e09a1f'], ['đỏ', 'e0525a', 'a8353d'], ['xanh lá', '5fa36a', '3f7a4a']),
  g('bot_da', 'footwear', 'Bốt da', 'shop', 88000, 'all', ['nâu', '8a5a3a', '4a3022', 'e6d3b3'], ['đen', '3a3b45', '22232a', '6a6f7d']),
  g('dep_bong', 'footwear', 'Dép bông', 'shop', 22000, 'girl', ['hồng', 'f7b9c6', W], ['trắng', 'fbf4e6', 'f3c9a5'], ['xanh', 'a9d5ee', W]),
  // On the head
  g('non_la', 'hat', 'Nón lá', 'free', 5000, 'all', ['quai đỏ', 'f0dcaa', 'd9454f'], ['quai tím', 'f0dcaa', '8f6cb8']),
  g('mu_rom', 'hat', 'Mũ rơm', 'free', 14000, 'all', ['nơ đỏ', 'f2d28b', 'd9545a'], ['nơ xanh', 'f2d28b', '4a90cf'], ['nơ trắng', 'e8c47c', W]),
  g('mu_luoi_trai', 'hat', 'Mũ lưỡi trai', 'free', 12000, 'all', ['đỏ', 'd94f45', W, W], ['xanh', '4a7fb8', 'ffd97a', W], ['đen', '3b3e4a', 'e0584f', W], ['kem', 'f4e7cf', '7f9f6c', '7f9f6c']),
  g('mu_len', 'hat', 'Mũ len', 'free', 18000, 'all', ['đỏ', 'd9545a', W], ['vàng', 'f3b640', W], ['xanh', '7fb2d9', W], ['xám', 'b7bdc8', 'f2a3ae']),
  g('mu_beret', 'hat', 'Mũ nồi', 'free', 20000, 'girl', ['đỏ', 'c94450'], ['be', 'd9bf98'], ['đen', '3b3e4a']),
  g('tai_meo', 'hat', 'Băng đô tai mèo', 'shop', 24000, 'girl', ['đen', '3b3e4a', 'f7b3c0', 'e0584f'], ['trắng', 'fbf4e6', 'f7b3c0', GOLD]),
  g('tai_tho', 'hat', 'Băng đô tai thỏ', 'shop', 26000, 'girl', ['trắng', 'fbf6ee', 'f9c3cd', 'f29fb2'], ['hồng', 'f7b9c6', W, W]),
  g('no_cai', 'hat', 'Nơ cài tóc', 'free', 6000, 'girl', ['đỏ', 'e0525a'], ['hồng', 'f59cb2'], ['xanh', '6fb0dd'], ['vàng', 'ffcf5a']),
  g('hoa_cai', 'hat', 'Hoa cài tóc', 'free', 7000, 'girl', ['trắng', 'fffaf2', 'ffc93c'], ['hồng', 'f59cb2', 'ffe08a'], ['tím', 'b79be6', 'ffe08a']),
  g('tai_nghe', 'hat', 'Tai nghe', 'shop', 45000, 'all', ['trắng', 'fbf8f2', 'f7b3c0'], ['đen', '3b3e4a', 'e0584f'], ['tím', '9b84cf', 'ffe6a3']),
  g('vuong_mien', 'hat', 'Vương miện', 'shop', 120000, 'all', ['vàng', 'f2c14e', 'e0525a'], ['bạc', 'dfe6ee', '6fb0dd']),
  g('mu_canh_sat', 'hat', 'Mũ công an', 'work', 20000, 'all', ['xanh', '4f8a68', '2f3340', GOLD]),
  g('mu_cuu_hoa', 'hat', 'Mũ cứu hỏa', 'work', 25000, 'all', ['đỏ', 'd9453b', GOLD]),
  g('mu_dau_bep', 'hat', 'Mũ đầu bếp', 'work', 15000, 'all', ['trắng', 'fdfbf7']),
  g('mu_bao_ho', 'hat', 'Mũ bảo hộ', 'work', 15000, 'all', ['vàng', 'ffc93c'], ['trắng', 'f7f7f5']),
  g('mu_y_ta', 'hat', 'Mũ y tá', 'work', 12000, 'girl', ['trắng', 'fdfbf7', 'e8556d']),
  // Glasses
  g('kinh_tron', 'glasses', 'Kính tròn', 'free', 15000, 'all', ['nâu', '6b4a35'], ['vàng', 'e0ac3e'], ['đen', '34353d'], ['hồng', 'ef8fa4']),
  g('kinh_vuong', 'glasses', 'Kính vuông', 'free', 15000, 'all', ['đen', '34353d'], ['đỏ', 'cf4b56'], ['xanh', '4a7fb8']),
  g('kinh_ram', 'glasses', 'Kính râm', 'free', 22000, 'all', ['đen', '2b2c33', '2b2f3a'], ['nâu', '7a4d33', '7a4a2c'], ['trắng', W, '4a5a80']),
  g('kinh_tim', 'glasses', 'Kính trái tim', 'shop', 26000, 'girl', ['đỏ', 'e0525a', 'f2708a'], ['tím', '9b84cf', 'b79be6']),
  // Bags
  g('balo', 'backpack', 'Ba lô', 'free', 35000, 'all', ['xanh', '4a7fb8', 'ffd97a', 'd9dfe6'], ['đỏ', 'd9545a', 'f3dcc0', GOLD], ['vàng', 'f3b640', '8a5f45', 'd9dfe6']),
  g('balo_gau', 'backpack', 'Ba lô gấu', 'shop', 48000, 'all', ['nâu', 'b98a5e', 'f3dcc0', 'e0525a'], ['hồng', 'f3b1bf', 'fff0ee', W]),
  g('tui_cheo', 'backpack', 'Túi đeo chéo', 'free', 30000, 'all', ['nâu', '9a6a45', '7a4d33', GOLD], ['hồng', 'ef9fb0', 'd97a90', GOLD], ['đen', '3b3e4a', '5a5f6c', 'd9dfe6']),
  g('gui_tre', 'backpack', 'Gùi tre', 'free', 16000, 'all', ['tre', 'd9b36c', '9a6a45']),
  g('canh_tien', 'backpack', 'Cánh tiên', 'shop', 95000, 'girl', ['trắng hồng', 'ffe3ec'], ['xanh', 'cfeaf7'], ['vàng', 'fff0b8']),
  // Small things
  g('khan_quang', 'accessory', 'Khăn len', 'free', 16000, 'all', ['đỏ', 'd9545a', W], ['xanh', '5b8fc4', W], ['be', 'e6d3b3', 'b98a5e'], ['xanh lá', '6fa57a', 'f3ead2']),
  g('khan_ran', 'accessory', 'Khăn rằn', 'free', 8000, 'all', ['đen trắng', `${INK}+${W}+6`], ['đỏ trắng', `c94450+${W}+6`], ['xanh trắng', `4a7fb8+${W}+6`]),
  g('khau_trang', 'accessory', 'Khẩu trang', 'free', 3000, 'all', ['trắng', 'f7f7f5'], ['xanh', '9fd0e0'], ['đen', '3b3e4a'], ['hồng', 'f7b9c6']),
  g('vong_co', 'jewelry', 'Vòng cổ', 'free', 30000, 'girl', ['vàng', GOLD, 'e0525a'], ['bạc', 'dfe6ee', '6fb0dd']),
  g('bong_tai', 'jewelry', 'Bông tai', 'free', 24000, 'girl', ['vàng', GOLD], ['bạc', 'e6ecf2'], ['hồng', 'f59cb2']),
  g('dong_ho', 'watch', 'Đồng hồ', 'free', 55000, 'all', ['nâu', '8a5a3a', GOLD, W], ['đen', '34353d', 'dfe6ee', W], ['xanh', '4a90cf', 'dfe6ee', 'fff0d2']),
  ...LUXE, ...FESTIVE
];
export const garment: ReadonlyMap<string, Garment> = new Map(GARMENTS.map(q => [q.code, q]));

/** One thing in one color: what a player owns. */
export interface Item { code: string; of: Garment; hue: Hue; name: string; price: number }
export const itemCode = (g: Garment, hue: number) => `${g.code}-${hue + 1}`;
export const ITEMS: ReadonlyMap<string, Item> = new Map(GARMENTS.flatMap(q => q.hues.map((hue, i): [string, Item] => { const code = itemCode(q, i); return [code, { code, of: q, hue, name: `${q.name} ${hue[0]}`, price: q.price }]; })));

/** Hair styles in the order of their numbers in 'hair.style'. A new one goes to the end. */
export const HAIR: readonly { code: string; name: string; of: Garment['of'] }[] = [
  ['toc_ngan', 'Ngắn gọn', 'boy'], ['toc_undercut', 'Undercut', 'boy'], ['toc_dung', 'Dựng đứng', 'boy'], ['toc_xoan_ngan', 'Xoăn ngắn', 'boy'], ['toc_han_quoc', 'Hàn Quốc', 'boy'], ['toc_nam', 'Đầu nấm', 'boy'], ['toc_chai_nguoc', 'Chải ngược', 'boy'], ['toc_nong_dan', 'Nông dân', 'boy'], ['toc_cua', 'Đầu cua', 'boy'], ['toc_layer_nam', 'Layer nam', 'boy'], ['toc_ong', 'Ông cụ', 'boy'],
  ['toc_dai_thang', 'Dài thẳng', 'girl'], ['toc_mai_thua', 'Mái thưa', 'girl'], ['toc_mai_bay', 'Mái bay', 'girl'], ['toc_layer_nu', 'Layer dài', 'girl'], ['toc_song_dai', 'Gợn sóng', 'girl'], ['toc_xoan_dai', 'Xoăn dài', 'girl'], ['toc_bob', 'Bob ngắn', 'girl'], ['toc_bob_lech', 'Bob lệch', 'girl'], ['toc_tem', 'Tém', 'girl'], ['toc_duoi_ngua_cao', 'Đuôi ngựa cao', 'girl'], ['toc_duoi_ngua', 'Đuôi ngựa thấp', 'girl'], ['toc_hai_ben', 'Buộc hai bên', 'girl'], ['toc_tet_hai_ben', 'Tết hai bên', 'girl'], ['toc_tet_lech', 'Tết lệch', 'girl'], ['toc_nua_dau', 'Nửa đầu', 'girl'], ['toc_bui_cao', 'Búi cao', 'girl'], ['toc_bui_thap', 'Búi thấp', 'girl'], ['toc_hai_bui', 'Hai búi', 'girl']
].map(([code, name, of]) => ({ code, name, of: of as Garment['of'] }));
/** What every newcomer owns. */
export const STARTERS: ReadonlySet<string> = new Set(GARMENTS.filter(q => q.way === 'free').flatMap(q => q.hues.map((_, i) => itemCode(q, i))));
