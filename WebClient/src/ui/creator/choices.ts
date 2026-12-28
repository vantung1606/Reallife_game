import { BROW_STYLES, DYES, EYE_STYLES, EYES, FACE_SHAPES, LASH_STYLES, MOUTH_STYLES, RIBBONS, skinOf, SKINS } from '../../people/look';
import type { Slot } from '../../people/wardrobe';
import type { IconName } from './icons';

export type CategoryId = 'vip' | 'face' | 'hair' | 'outfit' | 'extra' | 'body' | 'color';
/** Ways to choose: from pictures, from colors, with a slider, or a thing to wear. */
export type Field = { kind: 'pictures'; key: string; folder: string; names: readonly string[] } | { kind: 'colors'; key: string; title: string; colors: readonly (readonly [name: string, color: string])[]; none?: string } | { kind: 'slider'; key: string; title: string; low: string; high: string } | { kind: 'wear'; slots: Slot[] } | { kind: 'hair' } | { kind: 'build' };
/** close: the camera looks at the face. */
export interface Section { id: string; name: string; close: boolean; fields: Field[] }
export interface Category { id: CategoryId; name: string; icon: IconName; sections: Section[] }

const pictures = (key: string, folder: string, list: readonly { name: string }[]): Field => ({ kind: 'pictures', key, folder, names: list.map(q => q.name) }), slider = (key: string, title: string, low: string, high: string): Field => ({ kind: 'slider', key, title, low, high }), wear = (...slots: Slot[]): Field => ({ kind: 'wear', slots });
const iris: Field = { kind: 'colors', key: 'eyes.iris', title: 'Màu mắt', colors: EYES.map(([n, , light]) => [n, light] as const) }, dye: Field = { kind: 'colors', key: 'hair.dye', title: 'Màu tóc', colors: DYES }, tips: Field = { kind: 'colors', key: 'hair.tips', title: 'Màu ngọn tóc', colors: DYES, none: 'Như màu tóc' };
const ribbon: Field = { kind: 'colors', key: 'hair.ribbon', title: 'Dây buộc và nơ trên tóc', colors: RIBBONS.map((c, i) => [['Đỏ', 'Hồng', 'Vàng', 'Xanh trời', 'Tím', 'Ngọc', 'Trắng', 'Đen', 'Cam', 'Rêu'][i], c] as const) };
/** Skin has steps between which everything is allowed; the list gives the steps. */
export const SKIN_STEPS = SKINS.map((_, i) => +(i / (SKINS.length - 1)).toFixed(2));
const SKIN_NAMES = ['Trắng sứ', 'Trắng hồng', 'Sáng', 'Tự nhiên', 'Vàng nắng', 'Bánh mật', 'Nâu mật ong', 'Nâu', 'Nâu đậm', 'Sô-cô-la'];
export const SKIN_COLORS = SKIN_STEPS.map((v, i) => [SKIN_NAMES[i], skinOf({ 'skin.tone': v })] as const);
const skin: Field = { kind: 'colors', key: 'skin.tone', title: 'Màu da', colors: SKIN_COLORS }, blush = slider('skin.blush', 'Má hồng', 'Nhạt', 'Đậm'), freckles = slider('skin.freckles', 'Tàn nhang', 'Không', 'Nhiều');

/** The collections have a page of their own (vip.tsx), only for people who live here already. */
export const VIP: Category = { id: 'vip', name: 'VIP', icon: 'gem', sections: [{ id: 'sets', name: 'Bộ sưu tập', close: false, fields: [] }] };
export const CATEGORIES: readonly Category[] = [
  { id: 'face', name: 'Khuôn mặt', icon: 'face', sections: [
    { id: 'eyes', name: 'Mắt', close: true, fields: [pictures('face.eye_style', 'eye', EYE_STYLES), iris, slider('face.eye_size', 'Cỡ mắt', 'Nhỏ', 'To'), slider('face.eye_spacing', 'Khoảng cách', 'Gần', 'Xa'), slider('face.eye_tilt', 'Đuôi mắt', 'Cụp', 'Xếch'), slider('face.eye_height', 'Vị trí', 'Thấp', 'Cao')] },
    { id: 'shape', name: 'Dáng mặt', close: true, fields: [pictures('face.shape', 'shape', FACE_SHAPES), slider('face.nose_size', 'Mũi', 'Nhỏ', 'Lớn'), slider('face.ear_size', 'Tai', 'Nhỏ', 'Lớn')] },
    { id: 'mouth', name: 'Miệng', close: true, fields: [pictures('face.mouth_style', 'mouth', MOUTH_STYLES), slider('face.mouth_width', 'Bề rộng', 'Hẹp', 'Rộng')] },
    { id: 'brows', name: 'Lông mày', close: true, fields: [pictures('face.brow_style', 'brow', BROW_STYLES), slider('face.brow_height', 'Độ cao', 'Thấp', 'Cao')] },
    { id: 'lashes', name: 'Lông mi', close: true, fields: [pictures('face.lash_style', 'lash', LASH_STYLES)] },
    { id: 'cheeks', name: 'Má', close: true, fields: [blush, freckles] }] },
  { id: 'hair', name: 'Mái tóc', icon: 'hair', sections: [{ id: 'style', name: 'Kiểu tóc', close: true, fields: [{ kind: 'hair' }] }, { id: 'dye', name: 'Màu tóc', close: true, fields: [dye, tips, ribbon] }] },
  { id: 'outfit', name: 'Trang phục', icon: 'outfit', sections: [{ id: 'dress', name: 'Nguyên bộ', close: false, fields: [wear('dress')] }, { id: 'top', name: 'Áo', close: false, fields: [wear('top')] }, { id: 'bottom', name: 'Quần và váy', close: false, fields: [wear('bottom')] }, { id: 'footwear', name: 'Giày dép', close: false, fields: [wear('footwear')] }] },
  { id: 'extra', name: 'Phụ kiện', icon: 'extra', sections: [{ id: 'hat', name: 'Trên đầu', close: true, fields: [wear('hat')] }, { id: 'glasses', name: 'Kính', close: true, fields: [wear('glasses')] }, { id: 'bag', name: 'Túi', close: false, fields: [wear('backpack')] }, { id: 'scarf', name: 'Khăn', close: true, fields: [wear('accessory')] }, { id: 'jewels', name: 'Trang sức', close: true, fields: [wear('jewelry', 'watch')] }] },
  { id: 'body', name: 'Vóc dáng', icon: 'body', sections: [{ id: 'build', name: 'Vóc dáng', close: false, fields: [{ kind: 'build' }, slider('body.height_cm', 'Chiều cao', 'Thấp', 'Cao'), slider('body.weight_kg', 'Cân nặng', 'Gầy', 'Tròn'), slider('body.head_ratio', 'Cỡ đầu', 'Nhỏ', 'To')] }] },
  { id: 'color', name: 'Màu sắc', icon: 'color', sections: [{ id: 'skin', name: 'Da', close: true, fields: [skin, blush, freckles] }, { id: 'eyes', name: 'Mắt', close: true, fields: [iris] }, { id: 'hair', name: 'Tóc', close: true, fields: [dye, tips, ribbon] }] }
];
/** Builds to start from. */
export const BUILDS: Record<'female' | 'male', readonly (readonly [name: string, cm: number, kg: number])[]> = { female: [['Nhỏ nhắn', 150, 44], ['Cân đối', 160, 51], ['Mũm mĩm', 158, 68], ['Cao ráo', 173, 58]], male: [['Nhỏ nhắn', 160, 52], ['Cân đối', 171, 64], ['Mũm mĩm', 168, 85], ['Cao ráo', 185, 74]] };
export const MOTIONS = [['idle', 'Đứng'], ['walk', 'Đi bộ'], ['sprint', 'Chạy'], ['jump', 'Nhảy lên'], ['wave', 'Vẫy tay'], ['celebrate', 'Ăn mừng'], ['dance', 'Nhảy múa'], ['clap', 'Vỗ tay'], ['groundSit', 'Ngồi'], ['sleep', 'Ngủ']] as const;
/** These happen once and end; the others go on until something else is chosen. */
export const ONCE: ReadonlySet<string> = new Set(['jump', 'wave', 'celebrate', 'clap']);
export const FEELINGS = [['calm', 'Tự nhiên', '🙂'], ['happy', 'Vui vẻ', '😊'], ['laugh', 'Cười lớn', '😆'], ['shy', 'Ngượng ngùng', '☺️'], ['surprised', 'Ngạc nhiên', '😮'], ['sad', 'Buồn', '😢'], ['angry', 'Giận dỗi', '😠'], ['tired', 'Buồn ngủ', '😪']] as const;
