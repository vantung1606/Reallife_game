export const LABELS: Record<string, string> = {
  'body.height_cm': 'Chiều cao (cm)', 'body.weight_kg': 'Cân nặng (kg)', 'body.muscle': 'Cơ bắp', 'body.shoulder_ratio': 'Vai', 'body.chest_ratio': 'Ngực', 'body.waist_ratio': 'Eo', 'body.hip_ratio': 'Hông', 'body.arm_ratio': 'Độ dài tay', 'body.leg_ratio': 'Độ dài chân',
  'face.head_shape': 'Dáng khuôn mặt', 'face.forehead': 'Trán', 'face.brow_height': 'Độ cao lông mày', 'face.brow_thickness': 'Độ dày lông mày', 'face.eye_size': 'Cỡ mắt', 'face.eye_spacing': 'Khoảng cách mắt', 'face.eye_tilt': 'Độ xếch mắt', 'face.nose_width': 'Bề ngang mũi', 'face.nose_length': 'Độ dài mũi', 'face.mouth_width': 'Bề ngang miệng', 'face.lip_fullness': 'Độ dày môi', 'face.chin': 'Cằm', 'face.jaw_width': 'Hàm', 'face.cheekbones': 'Gò má', 'face.ear_size': 'Tai',
  'skin.tone': 'Màu da', 'skin.undertone': 'Sắc ấm / lạnh', 'skin.ageing': 'Dấu hiệu tuổi tác', 'skin.freckles': 'Tàn nhang', 'hair.style': 'Kiểu tóc', 'hair.color_hue': 'Tông màu tóc', 'hair.color_value': 'Độ sáng tóc', 'hair.beard_style': 'Râu quai nón', 'hair.moustache_style': 'Ria mép'
};
export const HAIR_NAMES = ['Ngắn gọn', 'Ngắn rẽ ngôi', 'Ngắn tém', 'Ngắn phồng', 'Bob ngang vai', 'Bob cong', 'Dài thả', 'Đuôi ngựa', 'Tết bím', 'Xoăn afro', 'Cạo trọc'];
export const ZONES: Record<string, string> = { P1: 'Công trình công cộng', C1: 'Thương mại', R1: 'Nhà ở thấp tầng', R2: 'Nhà ở cao tầng', I1: 'Công nghiệp' };
export const BUILDING_NAMES: Record<string, string> = { tower: 'văn phòng', shophouse: 'quán cà phê', house: 'nhà', apartment: 'căn hộ', industrial: 'nhà xưởng' };
export const EMOTES = [['wave', 'Chào'], ['nod', 'Gật đầu'], ['talk', 'Nói chuyện'], ['phone', 'Gọi điện'], ['clap', 'Vỗ tay'], ['dance', 'Nhảy']] as const;
