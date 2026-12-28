import type { Home } from '../net/api';
import { Icon } from './mobile/icons';

/** The two ways to build, behind one button. */
export function BuildHub({ home, onHome, onCity }: { home: Home | null; onHome: () => void; onCity: () => void }) {
  return <div class="hub"><button disabled={!home} onClick={onHome}><i class="portrait"><Icon name="home" /></i><span><b>Xây và sửa nhà</b><small>{home ? `Nhà cấp ${home.level}: kê đồ, dựng tường, sơn, đổi kiểu, nâng tầng` : 'Bạn chưa có nhà'}</small></span></button><button onClick={onCity}><i class="portrait"><Icon name="city" /></i><span><b>Quy hoạch thành phố</b><small>Xây trên đất của bạn, đề xuất, bỏ phiếu</small></span></button></div>;
}
