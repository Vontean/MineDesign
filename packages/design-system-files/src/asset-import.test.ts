import { describe, expect, it } from 'vitest';
import { designSystemAssetType, importedAssetEntry, isImportableAssetGroup } from './asset-import.ts';

describe('designSystemAssetType', () => {
  it('接受视频与 PDF，不接受 AVIF', () => {
    expect(designSystemAssetType('a.mp4', 10)).toBe('video/mp4');
    expect(designSystemAssetType('a.pdf', 10)).toBe('application/pdf');
    expect(designSystemAssetType('a.avif', 10)).toBeNull();
  });
  it('SVG 上限 2 MB，其余 20 MB', () => {
    expect(designSystemAssetType('a.svg', 2 * 1024 * 1024)).toBe('image/svg+xml');
    expect(designSystemAssetType('a.svg', 2 * 1024 * 1024 + 1)).toBeNull();
    expect(designSystemAssetType('a.png', 20 * 1024 * 1024 + 1)).toBeNull();
  });
});

describe('isImportableAssetGroup', () => {
  it.each(['Icons', 'My Icons', '图标'])('接受 %s', group => expect(isImportableAssetGroup(group)).toBe(true));
  it.each(['', '  ', ' Icons', 'a/b', 'a\\b', '.', '..', 'x'.repeat(81), 'a\nb'])('拒绝 %j', group => expect(isImportableAssetGroup(group)).toBe(false));
});

describe('importedAssetEntry', () => {
  const blob = { id: '0123456789abcdef0123456789abcdef', sizeBytes: 42 };
  it('没有组时按类型放进 assets/ 或 fonts/，记在 blobs 下', () => {
    expect(importedAssetEntry('/w/logo.svg', 'image/svg+xml', blob)).toEqual({
      record: { name: 'assets/logo.svg', blob: blob.id, size: 42, type: 'image/svg+xml' },
      key: 'assets/logo.svg',
      indexPath: ['blobs', 'assets/logo.svg'],
      restoredAs: 'assets/logo.svg',
    });
    expect(importedAssetEntry('/w/Inter.woff2', 'font/woff2', blob).record.name).toBe('fonts/Inter.woff2');
  });
  it('有组时记在 assetGroups 下，键里非安全字节写成大写十六进制（既有行为）', () => {
    const entry = importedAssetEntry('/w/标.svg', 'image/svg+xml', blob, '我的 图标');
    expect(entry.key).toBe('~E6~A0~87.svg');
    expect(entry.groupKey).toBe('~E6~88~91~E7~9A~84~20~E5~9B~BE~E6~A0~87');
    expect(entry.indexPath).toEqual(['assetGroups', entry.groupKey, 'files', entry.key]);
    expect(entry.restoredAs).toBe('assets/我的 图标/标.svg');
  });
});
