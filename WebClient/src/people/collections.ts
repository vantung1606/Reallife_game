import { ITEMS } from './wardrobe';

/** How rare a collection is; the word is shown, nothing is drawn by chance. */
export type Rarity = 'rare' | 'epic' | 'legendary' | 'limited';
export const RARITIES: Record<Rarity, string> = { rare: 'Hiếm', epic: 'Sử thi', legendary: 'Huyền thoại', limited: 'Giới hạn' };
/** The styles the shop is sorted by. */
export const STYLES = { luxury: 'Luxury', formal: 'Formal', street: 'Streetwear', casual: 'Smart casual', sport: 'Sport', night: 'Nightlife', heritage: 'Việt Nam' } as const;
export type Style = keyof typeof STYLES;
/** until: the last day a limited collection is sold, counted in Viet Nam. */
export interface Collection { code: string; name: string; about: string; rarity: Rarity; style: Style; of: 'all' | 'girl' | 'boy'; items: readonly string[]; until?: string }
const c = (code: string, name: string, rarity: Rarity, style: Style, of: Collection['of'], about: string, items: string, until?: string): Collection => ({ code, name, about, rarity, style, of, items: items.split(' ').map(i => `vip_${i}`), ...(until && { until }) });

/** The VIP collections. Also the source of Database/Seeds/0026_vip_fashion.sql (Tools/art/chibi/seed.mjs); a test compares both. */
export const COLLECTIONS: readonly Collection[] = [
  c('black_luxury', 'Black Luxury', 'legendary', 'luxury', 'all', 'Măng tô len dạ hai hàng nút, ve lớn, len cổ lọ bên trong.', 'mang_to-1 quan_au-1 giay_oxford-1 dong_ho-2'),
  c('old_money', 'Old Money', 'epic', 'casual', 'all', 'Polo dệt kim với áo len buộc hờ trên vai, quần âu ly đứng.', 'polo_len-1 quan_au-3 giay_loafer-1 dong_ho-1'),
  c('urban_elite', 'Urban Elite', 'epic', 'street', 'all', 'Áo khoác khóa chéo với hai dây đai, cargo túi hộp, sneaker đế sóng.', 'khoac_ky_thuat-1 quan_cargo-1 sneaker-1 mu_beanie-1'),
  c('nightclub', 'Nightclub', 'epic', 'night', 'all', 'Khoác lụa ánh tím, sơ mi lụa đen, quần da và dây chuyền bạc.', 'khoac_lua-1 quan_slim-1 giay_chelsea-1 day_chuyen-1'),
  c('white_prestige', 'White Prestige', 'legendary', 'formal', 'all', 'Vest ngà ve lụa trơn, quần lụa ống rộng, phụ kiện bạc.', 'vest_trang-1 quan_ong_rong-1 giay_loafer-2 trang_suc-1'),
  c('executive', 'Executive', 'legendary', 'formal', 'all', 'Vest ba mảnh với gi-lê, cà vạt lụa, cặp da và đồng hồ thép.', 'vest_ba_manh-1 quan_au-2 giay_oxford-2 dong_ho-1 cap_da-1'),
  c('midnight_velvet', 'Midnight Velvet', 'legendary', 'night', 'all', 'Tuxedo nhung ve lụa, nơ cổ, mũ fedora.', 'tuxedo-1 quan_au-1 giay_oxford-1 mu_fedora-1'),
  c('leather_icon', 'Leather Icon', 'epic', 'street', 'all', 'Áo da ve lớn nhiều khóa kéo, quần da, kính phi công.', 'ao_da-1 quan_slim-1 giay_chelsea-1 kinh_phi_cong-1'),
  c('collegiate', 'Collegiate', 'rare', 'casual', 'all', 'Cardigan vặn thừng có huy hiệu, sơ mi và cà vạt.', 'cardigan-1 quan_au-2 giay_loafer-1'),
  c('minimal_line', 'Minimal Line', 'rare', 'casual', 'girl', 'Len gân cổ lọ, chân váy lụa xếp ly, túi trần quả trám.', 'len_co_lo-1 chan_vay_lua-1 giay_cao_got-3 tui_chan_bong-2'),
  c('sport_luxe', 'Sport Luxe', 'rare', 'sport', 'all', 'Bộ track lụa sọc đôi dọc tay và ống quần.', 'ao_track-1 quan_track-1 sneaker-2 mu_beanie-2'),
  c('autumn_trench', 'Autumn Trench', 'epic', 'luxury', 'all', 'Trench coat thắt đai, cầu vai, quần lụa ống rộng.', 'trench-1 quan_ong_rong-2 giay_chelsea-2 mu_fedora-2'),
  c('gala_night', 'Gala Night', 'legendary', 'formal', 'girl', 'Đầm lụa lệch vai chạm sàn với bông hoa vải và viền kim sa.', 'dam_da_hoi-1 giay_cao_got-2 trang_suc-2'),
  c('pho_tweed', 'Tweed Paris', 'epic', 'luxury', 'girl', 'Áo khoác tweed viền dệt, bốn túi, nút ngọc trai và chân váy.', 'dam_tweed-1 giay_cao_got-3 tui_chan_bong-1'),
  c('moonlight', 'Moonlight', 'epic', 'night', 'girl', 'Đầm kim sa với hai tầng tua rua chuyển động theo bước nhảy.', 'dam_kim_sa-1 giay_cao_got-1 day_chuyen-1'),
  c('di_san', 'Di Sản', 'legendary', 'heritage', 'boy', 'Áo ngũ thân năm nút, hoa văn tròn trước ngực, khăn đóng.', 'ngu_than-2 quan_ong_rong-1 giay_loafer-3 khan_dong-2'),
  c('tet_2027', 'Gấm Xuân 2027', 'limited', 'heritage', 'girl', 'Áo dài gấm với yếm cườm và khăn đóng, chỉ bán dịp Tết.', 'ao_dai_gam-1 khan_dong-1 giay_cao_got-2', '2027-02-28'),
  c('winter_2027', 'Winter 2027', 'limited', 'luxury', 'all', 'Áo phao dài cổ lông thắt đai, chỉ bán trong mùa đông.', 'phao_long-1 quan_slim-1 giay_chelsea-1 mu_beanie-2', '2027-03-31'),
  c('ngan_ha', 'Ngân Hà', 'legendary', 'luxury', 'all', 'Bomber tím ánh sao với đôi cánh phát sáng, sao bay quanh người khi mặc.', 'sao_ao-1 sao_quan-1 sao_giay-1 sao_canh-1')
];
for (const q of COLLECTIONS) for (const i of q.items) if (!ITEMS.has(i)) throw new Error(`${q.code}: ${i}`);
