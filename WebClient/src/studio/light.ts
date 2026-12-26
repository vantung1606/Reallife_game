import { Color, DirectionalLight, HemisphereLight, type Scene, type Texture } from 'three';

/** Warm light from the front, a soft one from the other side and a cool edge from behind, as in the photographs of a toy shop. */
export function lightStudio(scene: Scene, around: Texture | null, shadow = 2048): DirectionalLight {
  const key = new DirectionalLight('#fff0da', 2.35), fill = new DirectionalLight('#ffdfe4', 0.75), rim = new DirectionalLight('#c4e6ff', 1.7); key.position.set(1.9, 3.4, 3.2); fill.position.set(-2.6, 1.6, 2.2); rim.position.set(-1.7, 2.9, -3); if (around) { scene.environment = around; scene.environmentIntensity = 0.5; }
  if (shadow) { const s = key.shadow, c = s.camera; key.castShadow = true; s.mapSize.set(shadow, shadow); s.normalBias = 0.012; s.bias = -0.0003; s.radius = 4; c.left = c.bottom = -2.1; c.right = c.top = 2.4; c.near = 0.5; c.far = 11; }
  scene.add(key, fill, rim, new HemisphereLight(new Color('#fbfaff'), new Color('#cdbd97'), 0.95)); return key;
}
