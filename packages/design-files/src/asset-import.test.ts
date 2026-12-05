import { describe, expect, it } from 'vitest';
import { DESIGN_ASSET_MAX_BYTES, designAssetType } from './asset-import.ts';

describe('designAssetType', () => {
  it('按扩展名（不分大小写）返回类型', () => {
    expect(designAssetType('/w/logo.PNG', 10)).toBe('image/png');
    expect(designAssetType('hero.avif', 10)).toBe('image/avif');
    expect(designAssetType('a.woff2', 10)).toBe('font/woff2');
  });
  it('不支持的扩展名与超过 20 MB 的文件返回 null', () => {
    expect(designAssetType('clip.mp4', 10)).toBeNull();
    expect(designAssetType('noext', 10)).toBeNull();
    expect(designAssetType('big.png', DESIGN_ASSET_MAX_BYTES)).toBe('image/png');
    expect(designAssetType('big.png', DESIGN_ASSET_MAX_BYTES + 1)).toBeNull();
  });
});
