import {
  Color,
  DirectionalLight,
  HemisphereLight,
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { ChibiAvatar } from './chibi';
import { getChibiBase } from './chibi-base';
import type { ChibiStyle } from './chibi-style';
import type { CharacterLook } from './look';

const thumbCache = new Map<string, string>();
let sharedRenderer: WebGLRenderer | null = null;
let sharedScene: Scene | null = null;
let sharedCam: PerspectiveCamera | null = null;
let sharedAvatar: ChibiAvatar | null = null;

function ensureStudio(): { r: WebGLRenderer; s: Scene; c: PerspectiveCamera } | null {
  if (typeof document === 'undefined' || !getChibiBase()) return null;
  if (sharedRenderer && sharedScene && sharedCam) return { r: sharedRenderer, s: sharedScene, c: sharedCam };
  try {
    const r = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setSize(128, 152, false);
    r.toneMapping = NeutralToneMapping;
    const s = new Scene();
    s.background = new Color('#fff4ec');
    const key = new DirectionalLight('#fff4e4', 2.4);
    key.position.set(1.8, 2.8, 3.0);
    const fill = new DirectionalLight('#e3eeff', 1.15);
    fill.position.set(-2.0, 1.5, 2.0);
    const rim = new DirectionalLight('#ffe2ee', 1.0);
    rim.position.set(0, 2.2, -2.5);
    s.add(key, fill, rim, new HemisphereLight('#fff9f4', '#d8cabd', 1.1));
    const c = new PerspectiveCamera(28, 128 / 152, 0.05, 10);
    sharedRenderer = r;
    sharedScene = s;
    sharedCam = c;
    return { r, s, c };
  } catch {
    return null;
  }
}

/**
 * Renders a REAL 3D Chibi snapshot thumbnail (cached by key!) using our actual
 * GLB-backed `ChibiAvatar` — zero realistic photos, zero fake SVG placeholders!
 */
export function renderChibiThumb(
  key: string,
  look: CharacterLook,
  style: ChibiStyle,
  focus: 'head' | 'body' | 'hat' | 'shoes' | 'bag' = 'body',
): string | null {
  const cached = thumbCache.get(key);
  if (cached) return cached;
  const st = ensureStudio();
  if (!st) return null;
  if (!sharedAvatar) {
    sharedAvatar = new ChibiAvatar(look, style);
    st.s.add(sharedAvatar.root);
  }
  sharedAvatar.updateCustomization(look, style);
  sharedAvatar.previewAnim = 'idle';
  sharedAvatar.previewExpression = focus === 'head' ? 'happy' : 'calm';
  sharedAvatar.sync({ bones: new Map(), playing: 'idle', mood: 'calm', blink: false, talking: false, elapsed: 0.2, lookYaw: 0, lookPitch: 0 });
  sharedAvatar.root.rotation.y = focus === 'bag' ? Math.PI * 0.78 : focus === 'head' || focus === 'hat' ? 0.18 : 0.28;

  if (focus === 'head' || focus === 'hat') {
    st.c.position.set(0, 1.04, 1.08);
    st.c.lookAt(0, 1.0, 0);
  } else if (focus === 'shoes') {
    st.c.position.set(0, 0.34, 0.95);
    st.c.lookAt(0, 0.12, 0);
  } else if (focus === 'bag') {
    st.c.position.set(0, 0.72, 1.35);
    st.c.lookAt(0, 0.58, 0);
  } else {
    st.c.position.set(0, 0.72, 2.25);
    st.c.lookAt(0, 0.62, 0);
  }
  st.r.render(st.s, st.c);
  try {
    const url = st.r.domElement.toDataURL('image/webp', 0.85);
    thumbCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export function clearChibiThumbCache(): void {
  thumbCache.clear();
}

