// 设计系统可从工作区导入的素材（design_system_import_asset）：类型、大小上限，以及写入 design-system.json 索引的位置。
import path from 'node:path';
import { encodeIndexKey } from './check.ts';

export const DESIGN_SYSTEM_ASSET_MAX_BYTES = 20 * 1024 * 1024;
const SVG_MAX_BYTES = 2 * 1024 * 1024;
const GROUP_NAME_MAX_LENGTH = 80;

const DESIGN_SYSTEM_ASSET_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
};

/** 可导入素材的 MIME 类型；扩展名不支持或超过大小上限（SVG 2 MB，其余 20 MB）时返回 null。 */
export function designSystemAssetType(fileName: string, sizeBytes: number): string | null {
  const type = DESIGN_SYSTEM_ASSET_TYPES[path.extname(fileName).toLowerCase()];
  if (!type || sizeBytes > DESIGN_SYSTEM_ASSET_MAX_BYTES) return null;
  if (type === 'image/svg+xml' && sizeBytes > SVG_MAX_BYTES) return null;
  return type;
}

/**
 * 导入时指定的素材组名。比检查用的 `isAssetGroupName` 宽松：不拒绝 U+007F 与原型保留名。
 * 保持导入的既有行为，两者是否统一另行决定。
 */
export function isImportableAssetGroup(group: string): boolean {
  return (
    group.trim() !== '' &&
    group === group.trim() &&
    group.length <= GROUP_NAME_MAX_LENGTH &&
    !/[\\/\u0000-\u001f]/.test(group) &&
    group !== '.' &&
    group !== '..'
  );
}

// 导入写出的索引键用大写十六进制，而编辑器、encodeIndexKey 与 decodeIndexKey 只认小写：非 ASCII 名称会被解成乱码。
// 这是既有行为，修复单独进行（见 GitHub issue），重构期间保持不变。
const importedIndexKey = (value: string): string =>
  encodeIndexKey(value).replace(/~([0-9a-f]{2})/g, (_, hex: string) => `~${hex.toUpperCase()}`);

export interface ImportedAssetBlob {
  id: string;
  sizeBytes: number;
}

export interface ImportedAssetEntry {
  /** design-system.json 中的素材记录。 */
  record: { name: string; blob: string; size: number; type: string };
  key: string;
  groupKey?: string;
  /** 记录在索引中的位置：`['blobs', key]` 或 `['assetGroups', groupKey, 'files', key]`。 */
  indexPath: string[];
  /** 编辑器还原出的作品内路径。 */
  restoredAs: string;
}

/** 已上传素材在设计系统索引中的记录与位置。没有组时按类型放在 `fonts/` 或 `assets/` 下。 */
export function importedAssetEntry(fileName: string, type: string, blob: ImportedAssetBlob, group?: string): ImportedAssetEntry {
  const base = path.basename(fileName);
  const name = group !== undefined ? base : `${type.startsWith('font/') ? 'fonts' : 'assets'}/${base}`;
  const key = importedIndexKey(name);
  const groupKey = group !== undefined ? importedIndexKey(group) : undefined;
  return {
    record: { name, blob: blob.id, size: blob.sizeBytes, type },
    key,
    ...(groupKey ? { groupKey } : {}),
    indexPath: groupKey ? ['assetGroups', groupKey, 'files', key] : ['blobs', key],
    restoredAs: group !== undefined ? `assets/${group}/${name}` : name,
  };
}
