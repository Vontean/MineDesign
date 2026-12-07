/** 设计系统里的一条颜色 token。 */
export type DesignSystemColor = {
  name: string;
  value: string;
  group: string;
  [key: string]: unknown;
};

/** 字体栈；generic 由最后一个字体名推断。 */
export interface DesignSystemFamily {
  name: string;
  stack: string;
  generic: "mono" | "serif" | "sans";
}

/** 解析后的长度值与单位。 */
export interface TypographyLength {
  n: number;
  unit: string;
}

/** 设计系统里的一条文字样式。 */
export interface DesignSystemTypeStyle {
  name: string;
  group: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: number;
  letterSpacing: number;
  italic: boolean;
  family?: DesignSystemFamily;
}

/** 解析后的设计系统模型。 */
export interface DesignSystemModel {
  title: string;
  /** 兼容只按字段名读取设计系统的旧视图。 */
  [key: string]: unknown;
  url?: string;
  theme?: string;
  colors: DesignSystemColor[];
  type?: DesignSystemTypeStyle[];
}

/** 颜色 token 选项。 */
export interface DesignSystemColorOption {
  name: string;
  value: string;
  label: string;
  group: string;
  subgroup?: string;
}

/** 文字样式选项。 */
export interface DesignSystemTypographyOption {
  id: string;
  system: number;
  style: DesignSystemTypeStyle;
  subtitle: string;
  group: string;
  subgroup?: string;
}

/** 项目索引里的设计系统安装记录。 */
export interface InstalledDesignSystem {
  title: string;
  namespace: string;
  artifact: string;
  version: string | null;
  copiedAt: string;
  unpinned?: true;
}

/** 待校验的安装记录原始字段。 */
export interface DesignSystemRecord {
  title?: unknown;
  namespace?: unknown;
  artifact?: unknown;
  version?: unknown;
  copiedAt?: unknown;
  unpinned?: unknown;
}

/** 项目索引里带设计系统的部分。 */
export interface DesignSystemProjectConfig {
  designSystems?: unknown;
}

/** 颜色 token 段。 */
export interface DesignSystemColorSection {
  tokens?: Array<DesignSystemTokenEntry | null | undefined>;
  themes?: Array<DesignSystemTheme | null | undefined>;
}
export interface DesignSystemTokenEntry {
  name?: unknown;
  value?: unknown;
}
export interface DesignSystemTheme {
  id?: unknown;
  name?: unknown;
}

/** 文字样式段。 */
export interface DesignSystemTypeSection {
  families?: Record<string, unknown>;
  groups?: unknown[];
}
export interface DesignSystemTypeGroup {
  name?: unknown;
  family?: unknown;
  styles?: unknown[];
}
export interface DesignSystemTypeStyleInput {
  name?: unknown;
  family?: unknown;
  fontSize?: unknown;
  lineHeight?: unknown;
  fontWeight?: unknown;
  letterSpacing?: unknown;
  fontStyle?: unknown;
}
export interface DesignSystemSource {
  name?: unknown;
  color?: DesignSystemColorSection;
  type?: DesignSystemTypeSection;
}

/** tokens.json 解析出的系统包。 */
export interface DesignSystemTokensBundle {
  v: 1;
  systems: Array<{ title?: unknown; tokens?: unknown }>;
}

/** token 分组。 */
export interface DesignSystemTokenGroup {
  label: string;
  names: string[];
}

/** 分组标签；颜色组与文字组共用。 */
export type DesignSystemGroupLabels = {
  group: string;
  subgroup?: string;
};

/** 可读取标题与颜色的分组来源，兼容快捷条只带 colors 的视图。 */
export interface DesignSystemLabelSource {
  title?: unknown;
  colors: ReadonlyArray<{ group?: unknown; [key: string]: unknown }>;
}

/** 发布文件索引里的一条文件。 */
export interface PublishedFileInfo {
  sha256: string;
  contentType?: string;
}

/** 已发布文件的本地文本缓存。 */
export interface PublishedFileEntry {
  text?: string;
  sha256: string;
}

/** 保存结果里与发布版本相关的字段。 */
export interface PublishedVersionResult {
  ok: boolean;
  own?: boolean;
  version?: string;
}

/** 发布索引重置时读取的条目。 */
export interface PublishedFileInput {
  sha256?: unknown;
  contentType?: unknown;
}

/** 发布索引的增量变更。 */
export interface PublishedFileChange {
  path: string;
  sha256: string | null;
}

/** 声明文件与 blob 拉取的最小响应。 */
export interface DesignSystemFileResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
  headers?: { get?(name: string): string | null } | null;
}
export type DesignSystemFileFetcher = (
  url: string,
) => Promise<DesignSystemFileResponse>;

/** 画板 blob 的写回入口。 */
export interface HtmlReferenceStore {
  hydrate(artboardPath: string, html: string): void;
  resync(): void;
}

/** 解析设计系统的原始文档。 */
export interface DesignSystemSourceRecord {
  v?: unknown;
  systems?: unknown;
  color?: unknown;
  type?: unknown;
  tokens?: DesignSystemSource;
  title?: unknown;
  url?: unknown;
}

/** 版面路径校验错误。 */
export interface DesignSystemPathCheckError extends Error {
  code: string;
  subject: unknown;
}
export interface DesignSystemPathCheckErrorConstructor {
  new (code: string, subject: unknown): DesignSystemPathCheckError;
}

/** 类型声明文件登记表。 */
export type DesignSystemDeclarationFiles = Record<string, string>;

/** 回避超时重试状态。 */
export interface PublishedHtmlOverlayState {
  key: string;
  carried: unknown;
  texts: Map<string, string | undefined>;
  doc: unknown;
}

/** 已合并的发布文件覆盖缓存。 */
export interface PublishedFileOverlayCache {
  stored: Record<string, string>;
  overlay: Record<string, string>;
  out: Record<string, string>;
}

/** 板面 blob 的引用。 */
export interface ArtboardHtmlReference {
  ref: string;
  bytes: number;
}
