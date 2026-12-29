import type { ComponentChildren } from 'preact';

/** Crisp, colorful, zero-latency illustrated icons for every REALM good (food, drinks, crops, mocktails, care). */
const PAL: Record<string, [string, string]> = {
  food: ['#fff2dc', '#f7dfbc'],
  drink: ['#e3f4fa', '#cceaf5'],
  care: ['#eef5ee', '#d8eadb'],
  bar: ['#f5e7f4', '#e8d0ea'],
  farm: ['#ecf6e2', '#d7ecc2']
};

function bgOf(code: string, kind: string): [string, string] {
  if (['hoang_hon_nova', 'bien_xanh', 'mojito_dau', 'chanh_day_tuyet'].includes(code)) return PAL.bar;
  if (['rau_muong', 'ca_rot', 'bap_cai', 'ca_chua', 'ot', 'ngo', 'dau_tay', 'huong_duong', 'bi_do', 'dua_hau'].includes(code)) return PAL.farm;
  return PAL[kind] ?? PAL.food;
}

export function GoodIcon({ code, kind = 'food', size = 56 }: { code: string; kind?: string; size?: number }) {
  const [c1, c2] = bgOf(code, kind);
  let art: ComponentChildren;
  switch (code) {
    case 'banh_mi':
      art = <>
        <ellipse cx="32" cy="40" rx="22" ry="9" fill="#c98033" stroke="#6c3f14" stroke-width="2.2" />
        <path d="M12 34c4-7 10-8 20-8s16 1 20 8c-6 4-13 5-20 5s-14-1-20-5z" fill="#5da649" stroke="#366628" stroke-width="1.6" />
        <path d="M16 32c3-4 6-4 9-1s5 2 8-1 6-2 10 1 6 1 7 0" fill="none" stroke="#d9594c" stroke-width="4" stroke-linecap="round" />
        <path d="M10 31c0-9 10-15 22-15s22 6 22 15c-6 2-14 3-22 3s-16-1-22-3z" fill="#f0b75e" stroke="#6c3f14" stroke-width="2.2" />
        <path d="M20 20l4 7M31 18l3 8M42 20l-2 7" stroke="#b9772a" stroke-width="2.2" stroke-linecap="round" />
      </>;
      break;
    case 'com_hop':
      art = <>
        <rect x="8" y="18" width="48" height="32" rx="7" fill="#d94f3d" stroke="#75241b" stroke-width="2.2" />
        <rect x="12" y="22" width="40" height="24" rx="4" fill="#fff9ef" />
        <rect x="14" y="24" width="19" height="20" rx="3" fill="#ffffff" stroke="#e4dccf" stroke-width="1.4" />
        <circle cx="23.5" cy="34" r="3" fill="#d94f3d" />
        <circle cx="42" cy="29" r="5" fill="#70b34c" />
        <ellipse cx="42" cy="39" rx="7" ry="4.5" fill="#f2b24e" stroke="#a66c1a" stroke-width="1.2" />
        <circle cx="42" cy="39" r="2.1" fill="#fff5cf" />
      </>;
      break;
    case 'xoi':
      art = <>
        <path d="M11 39c2-11 10-18 21-18s19 7 21 18c-5 8-12 11-21 11s-16-3-21-11z" fill="#5b9e4b" stroke="#2d5724" stroke-width="2.2" />
        <ellipse cx="32" cy="34" rx="16" ry="10" fill="#fff2c2" stroke="#c9a85d" stroke-width="1.6" />
        <circle cx="26" cy="32" r="2.6" fill="#c96f32" />
        <circle cx="34" cy="30" r="2.4" fill="#7bb556" />
        <circle cx="39" cy="35" r="2.8" fill="#d98743" />
        <circle cx="29" cy="37" r="2.2" fill="#e05c4a" />
      </>;
      break;
    case 'trai_cay':
    case 'dia_trai_cay':
      art = <>
        <ellipse cx="32" cy="43" rx="22" ry="7" fill="#fffdf8" stroke="#9b8875" stroke-width="2" />
        <circle cx="24" cy="33" r="9" fill="#eb5c4b" stroke="#85271d" stroke-width="1.8" />
        <path d="M24 24c1-4 4-6 7-5" fill="none" stroke="#4f8230" stroke-width="2.6" stroke-linecap="round" />
        <circle cx="40" cy="34" r="8.5" fill="#f5a736" stroke="#8f5811" stroke-width="1.8" />
        <path d="M29 41a10 10 0 0 1 16-4l-8 7z" fill="#68b34d" stroke="#2d5c1e" stroke-width="1.6" />
      </>;
      break;
    case 'banh_ngot':
      art = <>
        <path d="M12 43h40v5H12z" fill="#e5d7c5" stroke="#8c735a" stroke-width="1.6" />
        <path d="M14 28l34-10v25H14z" fill="#fff5e1" stroke="#8a5f3c" stroke-width="2.1" stroke-linejoin="round" />
        <path d="M14 35h34" stroke="#f08ea2" stroke-width="4" />
        <path d="M14 28l34-10v6L14 32z" fill="#f7a8b8" />
        <circle cx="32" cy="18" r="5" fill="#dc3d48" stroke="#7d1920" stroke-width="1.6" />
        <path d="M32 13c2-3 4-4 6-3" fill="none" stroke="#4f8230" stroke-width="2" stroke-linecap="round" />
      </>;
      break;
    case 'nuoc_suoi':
      art = <>
        <rect x="25" y="9" width="14" height="6" rx="2" fill="#3a86b8" stroke="#1e4e6e" stroke-width="1.8" />
        <path d="M25 15l-5 8v23a5 5 0 0 0 5 5h14a5 5 0 0 0 5-5V23l-5-8z" fill="#cbeeff" stroke="#2d6e99" stroke-width="2.2" stroke-linejoin="round" />
        <rect x="20" y="29" width="24" height="11" fill="#4fa8de" opacity="0.85" />
        <path d="M25 23v22" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity="0.8" />
      </>;
      break;
    case 'tra_da':
      art = <>
        <path d="M19 19h26l-4 30H23z" fill="#f0b65c" stroke="#754c19" stroke-width="2.2" stroke-linejoin="round" />
        <rect x="23" y="23" width="7" height="7" rx="1.5" fill="#fff7dc" opacity="0.8" transform="rotate(-12 26 26)" />
        <rect x="33" y="29" width="6.5" height="6.5" rx="1.5" fill="#fff7dc" opacity="0.75" transform="rotate(14 36 32)" />
        <path d="M36 9l-5 35" stroke="#539949" stroke-width="3.2" stroke-linecap="round" />
        <ellipse cx="32" cy="19" rx="13" ry="3.2" fill="#ffe2a3" stroke="#754c19" stroke-width="1.6" />
      </>;
      break;
    case 'ca_phe':
      art = <>
        <path d="M20 19h24l-3.5 30h-17z" fill="#824d27" stroke="#3d210d" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M22.5 38h19l-1 10h-17z" fill="#f7e7cf" />
        <rect x="25" y="22" width="6" height="6" rx="1.4" fill="#d9b48f" opacity="0.85" />
        <path d="M36 9l-4.5 32" stroke="#d9534f" stroke-width="3.2" stroke-linecap="round" />
        <ellipse cx="32" cy="19" rx="12" ry="3" fill="#c79565" stroke="#3d210d" stroke-width="1.5" />
      </>;
      break;
    case 'nuoc_cam':
      art = <>
        <path d="M19 20h26l-3.5 29h-19z" fill="#ffa733" stroke="#99560a" stroke-width="2.2" stroke-linejoin="round" />
        <ellipse cx="32" cy="20" rx="13" ry="3" fill="#ffd27d" stroke="#99560a" stroke-width="1.6" />
        <circle cx="42" cy="19" r="7" fill="#ff941a" stroke="#99560a" stroke-width="1.6" />
        <circle cx="42" cy="19" r="4" fill="#ffe08f" />
        <path d="M27 9l4 33" stroke="#ffffff" stroke-width="3" stroke-linecap="round" />
      </>;
      break;
    case 'khan_uot':
      art = <>
        <rect x="10" y="20" width="44" height="28" rx="7" fill="#7ac4b8" stroke="#2c6e65" stroke-width="2.2" />
        <ellipse cx="32" cy="34" rx="13" ry="7" fill="#f2fffe" stroke="#2c6e65" stroke-width="1.6" />
        <path d="M26 24c4-9 10-12 16-9-4 3-7 7-8 13z" fill="#ffffff" stroke="#4f8f85" stroke-width="1.8" stroke-linejoin="round" />
      </>;
      break;
    case 'thuc_pham':
      art = <>
        <path d="M13 22h38l-3 28H16z" fill="#d9a566" stroke="#6c4921" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M19 22c0-7 26-7 26 0" fill="none" stroke="#6c4921" stroke-width="2.6" stroke-linecap="round" />
        <circle cx="24" cy="19" r="5" fill="#eb5c4b" />
        <path d="M35 22c-1-6 3-10 8-11 2 5 0 10-4 12z" fill="#5da649" />
        <rect x="23" y="31" width="18" height="10" rx="3" fill="#fff4db" stroke="#b3844b" stroke-width="1.4" />
      </>;
      break;
    case 'hoang_hon_nova':
      art = <>
        <path d="M18 14h28L34 33v13h8v4H22v-4h8V33z" fill="#ff9e4a" stroke="#7a3220" stroke-width="2.1" stroke-linejoin="round" />
        <path d="M21 17h22l-9 12-9-12z" fill="#f2526a" />
        <circle cx="42" cy="15" r="5.5" fill="#ffd94a" stroke="#9e6d0d" stroke-width="1.4" />
      </>;
      break;
    case 'bien_xanh':
      art = <>
        <path d="M18 14h28L34 33v13h8v4H22v-4h8V33z" fill="#3dc4e8" stroke="#185b73" stroke-width="2.1" stroke-linejoin="round" />
        <circle cx="27" cy="20" r="2.2" fill="#e6fcff" />
        <circle cx="35" cy="24" r="1.8" fill="#e6fcff" />
        <path d="M36 9l-4 18" stroke="#ff7a7a" stroke-width="2.8" stroke-linecap="round" />
      </>;
      break;
    case 'mojito_dau':
      art = <>
        <path d="M20 18h24l-3 31H23z" fill="#f26b7a" stroke="#852230" stroke-width="2.1" stroke-linejoin="round" />
        <path d="M24 18c-3-6 2-10 8-8-1 4-4 7-8 8z" fill="#52a84a" />
        <circle cx="36" cy="28" r="2.4" fill="#ffe6eb" />
        <circle cx="28" cy="37" r="2.1" fill="#ffe6eb" />
        <path d="M36 9l-3 28" stroke="#fff" stroke-width="2.8" stroke-linecap="round" />
      </>;
      break;
    case 'chanh_day_tuyet':
      art = <>
        <path d="M19 23h26l-3 26H22z" fill="#ffd447" stroke="#8f640d" stroke-width="2.1" stroke-linejoin="round" />
        <path d="M19 23c1-8 6-12 13-12s12 4 13 12z" fill="#fffaf0" stroke="#8f640d" stroke-width="1.8" />
        <circle cx="28" cy="34" r="1.8" fill="#4f3518" />
        <circle cx="35" cy="39" r="1.8" fill="#4f3518" />
      </>;
      break;
    case 'khoai_tay_chien':
      art = <>
        <path d="M21 15l3 18M27 12l1 21M33 11l-1 22M39 14l-3 19M44 17l-5 16" stroke="#f5c042" stroke-width="4.5" stroke-linecap="round" />
        <path d="M18 28h28l-4 22H22z" fill="#d94236" stroke="#7a1b14" stroke-width="2.2" stroke-linejoin="round" />
        <circle cx="32" cy="39" r="5" fill="#ffd86e" />
      </>;
      break;
    case 'dau_tay':
      art = <>
        <path d="M32 50c-11-7-17-16-14-24 2-6 8-9 14-7 6-2 12 1 14 7 3 8-3 17-14 24z" fill="#eb4956" stroke="#801a23" stroke-width="2.1" />
        <path d="M22 20l10-6 10 6-6 3-4-2-4 2z" fill="#54a348" />
        <circle cx="26" cy="30" r="1.4" fill="#ffe899" /><circle cx="36" cy="30" r="1.4" fill="#ffe899" /><circle cx="31" cy="38" r="1.4" fill="#ffe899" />
      </>;
      break;
    case 'dua_hau':
      art = <>
        <path d="M12 29a20 20 0 0 0 40 0z" fill="#4f9e44" stroke="#24521f" stroke-width="2.2" />
        <path d="M16 29a16 16 0 0 0 32 0z" fill="#ef535f" />
        <circle cx="26" cy="36" r="1.8" fill="#2e2018" /><circle cx="32" cy="39" r="1.8" fill="#2e2018" /><circle cx="38" cy="36" r="1.8" fill="#2e2018" />
      </>;
      break;
    case 'ca_rot':
      art = <>
        <path d="M22 21c10-2 22 10 20 20L18 48z" fill="#f5832c" stroke="#8a3e0d" stroke-width="2.1" stroke-linejoin="round" />
        <path d="M35 19c1-7 7-10 12-9-2 5-6 8-12 9zM39 23c6-4 11-2 13 3-5 1-10 0-13-3z" fill="#53a344" />
      </>;
      break;
    case 'ca_chua':
      art = <>
        <circle cx="32" cy="35" r="15" fill="#e84a3c" stroke="#821f17" stroke-width="2.1" />
        <path d="M32 20c-4-4-9-2-10 2 5 0 8 1 10 3 2-2 5-3 10-3-1-4-6-6-10-2z" fill="#4f9e44" />
      </>;
      break;
    case 'bi_do':
      art = <>
        <ellipse cx="32" cy="36" rx="18" ry="13" fill="#f0822b" stroke="#85400c" stroke-width="2.2" />
        <ellipse cx="32" cy="36" rx="9" ry="13" fill="#fa9b41" stroke="#85400c" stroke-width="1.6" />
        <path d="M30 23c0-5 4-8 7-6" fill="none" stroke="#4f8230" stroke-width="3.6" stroke-linecap="round" />
      </>;
      break;
    default:
      art = kind === 'drink' ? <>
        <path d="M20 20h24l-3.5 29h-17z" fill="#63bfd9" stroke="#235c6e" stroke-width="2.1" stroke-linejoin="round" />
        <path d="M35 10l-4 32" stroke="#fff" stroke-width="3" stroke-linecap="round" />
      </> : kind === 'care' ? <>
        <rect x="14" y="20" width="36" height="28" rx="8" fill="#82c9b8" stroke="#2c6b5c" stroke-width="2.1" />
        <path d="M32 28v12M26 34h12" stroke="#fff" stroke-width="3.4" stroke-linecap="round" />
      </> : <>
        <ellipse cx="32" cy="36" rx="17" ry="12" fill="#85bf63" stroke="#366323" stroke-width="2.1" />
        <circle cx="28" cy="33" r="4" fill="#d9efbe" />
      </>;
  }
  return (
    <svg class="good-art" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id={`gb-${code}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color={c1} />
          <stop offset="100%" stop-color={c2} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#gb-${code})`} />
      {art}
    </svg>
  );
}

