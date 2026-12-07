// 设计稿可从工作区导入的素材（design_import_asset）：按扩展名判断类型，单个文件不超过 20 MB。
import path from 'node:path';

export const DESIGN_ASSET_MAX_BYTES = 20 * 1024 * 1024;

const DESIGN_ASSET_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

/** 可导入素材的 MIME 类型；扩展名不支持或超过大小上限时返回 null。 */
export function designAssetType(fileName: string, sizeBytes: number): string | null {
  const type = DESIGN_ASSET_TYPES[path.extname(fileName).toLowerCase()];
  return type && sizeBytes <= DESIGN_ASSET_MAX_BYTES ? type : null;
}
