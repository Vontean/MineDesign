import type { OwnedBytes } from "./export";
export type UnicodeRange = [start: number, end: number];
export type FontLoadState = "unloaded" | "loading" | "loaded" | "error";
export interface FontDescriptor {
  family: string;
  style: string;
  weight: string;
  unicodeRange: string;
  status: FontLoadState;
}
export interface ExportFontFace {
  family: string;
  face: string;
  ranges: string | null;
  coversSpace: boolean;
  files: string[];
}
export interface FontUsageIndex {
  byRule: Map<string, string[]>;
  drawnByFamily: Map<string, Set<string>>;
}
export interface FontPruning {
  keep: Set<string>;
  leave: Set<string>;
}
export interface ExportAsset {
  data: OwnedBytes;
  mime: string;
}
/** 取资源时的选项：`optional` 表示取不到也不告警。 */
export interface ExportAssetRequestOptions {
  optional?: boolean;
}
export type ExportAssetResolver = (
  url: string,
  options?: ExportAssetRequestOptions,
) => Promise<ExportAsset | null>;
export interface FontAwareResolver {
  resolve: ExportAssetResolver;
  leftOut(): string[];
}
