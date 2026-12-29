import type { Home } from '../net/api';
import { Icon } from './mobile/icons';

/** The ways to build and learn about your home, behind the Menu's Sửa nhà button. */
export function BuildHub({ home, onHome, onCity, onGuide }: { home: Home | null; onHome: () => void; onCity: () => void; onGuide?: () => void }) {
  return <div class="hub"><button disabled={!home} onClick={onHome}><i class="portrait"><Icon name="home" /></i><span><b>Xây và sửa nhà</b><small>{home ? `Nhà cấp ${home.level}: kê đồ, dựng tường, sơn, đổi kiểu, nâng tầng` : 'Bạn chưa có nhà'}</small></span></button><button onClick={onCity}><i class="portrait"><Icon name="city" /></i><span><b>Quy hoạch thành phố</b><small>Xây trên đất của bạn, đề xuất, bỏ phiếu</small></span></button>{onGuide && <button onClick={onGuide}><i class="portrait"><Icon name="book" /></i><span><b>Hướng dẫn người mới</b><small>Cách sửa nhà, mở cửa, làm vườn và các bài làm quen</small></span></button>}</div>;
}
