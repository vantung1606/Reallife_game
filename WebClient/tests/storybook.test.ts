import { describe, expect, it } from 'vitest';
import type { Group, Mesh } from 'three';
import {
  StorybookAtmosphereFX,
  buildStorybookBuilding,
  buildStorybookCrop,
  buildStorybookPond,
  buildStorybookProp,
  buildStorybookTree,
  createStorybookPalette,
  type StorybookBuildingKind,
  type StorybookCropKind,
  type StorybookPropKind,
  type StorybookTreeKind,
} from '../src/world/storybook';

function countValidMeshes(g: Group): number {
  let count = 0;
  g.traverse((obj) => {
    const m = obj as Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute('position');
    expect(pos.count).toBeGreaterThan(0);
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i++) {
      expect(Number.isFinite(arr[i])).toBe(true);
    }
    count++;
  });
  return count;
}

describe('High-Quality Storybook 3D – Cozy Farming World Assets', () => {
  const palette = createStorybookPalette();

  it('builds all 10 distinct Storybook buildings with multi-part geometry and rotating windmill sails', () => {
    const kinds: StorybookBuildingKind[] = [
      'sb_cottage', 'sb_two_story', 'sb_modern', 'sb_timber',
      'sb_farm_shop', 'sb_cafe', 'sb_barn', 'sb_windmill',
      'sb_chicken_coop', 'sb_cow_shed',
    ];
    for (const k of kinds) {
      const g = buildStorybookBuilding(k, palette);
      expect(countValidMeshes(g), `building ${k}`).toBeGreaterThanOrEqual(8);
      if (k === 'sb_windmill') {
        expect(g.getObjectByName('sails')).toBeDefined();
      }
    }
  });

  it('builds all 8 distinct Storybook trees plus the reflective pond', () => {
    const trees: StorybookTreeKind[] = ['mango', 'apple', 'orange', 'coconut', 'pine', 'sakura', 'shade', 'bush'];
    for (const t of trees) {
      expect(countValidMeshes(buildStorybookTree(t, palette)), `tree ${t}`).toBeGreaterThanOrEqual(5);
    }
    expect(countValidMeshes(buildStorybookPond(palette))).toBeGreaterThanOrEqual(10);
  });

  it('builds all 8 distinct 3D crops and 14 farm tools/props', () => {
    const crops: StorybookCropKind[] = ['carrot', 'tomato', 'strawberry', 'pumpkin', 'cabbage', 'corn', 'potato', 'watermelon'];
    for (const c of crops) {
      expect(countValidMeshes(buildStorybookCrop(c, palette, 1)), `crop ${c}`).toBeGreaterThanOrEqual(3);
      expect(countValidMeshes(buildStorybookCrop(c, palette, 0.4)), `crop young ${c}`).toBeGreaterThanOrEqual(3);
    }

    const props: StorybookPropKind[] = [
      'hoe', 'shovel', 'watering_can', 'harvest_basket', 'wheelbarrow',
      'wood_crate', 'workbench', 'tractor', 'scarecrow', 'well',
      'fence', 'stone_bridge', 'postbox', 'lamp_post',
    ];
    for (const pr of props) {
      expect(countValidMeshes(buildStorybookProp(pr, palette)), `prop ${pr}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('updates falling leaf/petal atmosphere FX without NaNs', () => {
    const fx = new StorybookAtmosphereFX(60, 20);
    fx.update(0.05, 1.2);
    const arr = fx.points.geometry.getAttribute('position').array as Float32Array;
    for (let i = 0; i < arr.length; i++) expect(Number.isFinite(arr[i])).toBe(true);
    fx.dispose();
  });
});

