import { parseDeviceChrome } from "@minedesign/contracts/device-chrome";
import { type DesignNoteSpec, normalizeDesignNoteSpec, pruneDesignNoteBoards } from "./design-notes";
import { getPreviewGenerationGate } from "../preview/generation-gate";
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { createDocumentStore } from "./document-store";
import { requestHostCapability } from "./host-capabilities";
import type { HostLoadedCapability } from "../contracts/host";
import { isProjectMetadataFile } from "./project-paths";
import type {
  AnnotationCrop,
  AnnotationCss,
  Artboard,
  ArtboardRadius,
  ArrowHead,
  CanvasAnnotation,
  CanvasLaunch,
  CanvasMetadata,
  CanvasPage,
  GuideAlignment,
  LayoutGuide,
} from "../contracts/canvas";
import type { JsonValue } from "../contracts/storage";
import type { Rectangle, Size } from "../contracts/geometry";

/** 待校验的画板描述：来自 canvas.json 或画板 HTML 里嵌入的属性，file 已确认是字符串，其余字段逐个校验。 */
type ArtboardSpecInput = { readonly file: string } & { readonly [K in Exclude<keyof Artboard, "file">]?: unknown };
/** serializeCanvasMetadata 的输入：写出前逐项重新校验，所以只要求画板带 file，其余字段按原样交给各校验函数。 */
interface CanvasMetadataInput {
  artboards: readonly ArtboardSpecInput[];
  annotations?: readonly unknown[];
  pages?: unknown;
  launch?: unknown;
  cover?: unknown;
  migrated?: unknown;
  deviceChrome?: unknown;
}
/** 文件读写入口接受的内容：原始字符串 / Blob，或带显式媒体类型的对象。 */
type FileContentValue = string | Blob;
type FileEntryInput =
  | FileContentValue
  | { content: FileContentValue; contentType?: string }
  | null;
/** 规范化后的文件内容与推断出的媒体类型。 */
interface NormalizedFileEntry {
  content: FileContentValue;
  contentType: string;
}
/** 作品文件表：路径到文件内容（运行时校验后再规范化）。 */
type FileEntryMap = Readonly<Record<string, unknown>>;
/** 标注文本的默认样式表项。 */
interface AnnotationTextDefaults {
  size: number;
  kind: "note" | "title1";
  bold: boolean;
  italic: boolean;
  color: string;
  fill: string;
}
/** 标注写回路径里的基础字段：读取时各类型都可能缺省。 */
interface AnnotationRecordBase {
  id: string;
  x: number;
  y: number;
  kind?: string;
  page?: string;
  rotate?: number;
  color?: string;
  css?: Record<string, unknown>;
  crop?: AnnotationCrop;
  alt?: string;
  video?: string;
  headStart?: ArrowHead;
  headEnd?: "open";
  w?: number;
  h?: number;
  maxW?: number;
  maxH?: number;
  text?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  fill?: string;
  spec?: DesignNoteSpec;
}
/** 形状、图片与钢笔标注的几何字段。 */
interface AnnotationShapeRecord extends AnnotationRecordBase {
  kind: "rect" | "oval" | "pen" | "image";
  w: number;
  h: number;
  d?: string;
  src?: string;
  flipX?: boolean;
  flipY?: boolean;
  css?: Record<string, string | undefined>;
}
/** 线条与箭头标注的端点。 */
interface AnnotationLineRecord extends AnnotationRecordBase {
  kind: "line" | "arrow";
  x2: number;
  y2: number;
  css?: Record<string, string | undefined>;
}
/** 文字标注；普通便签不写 kind，标题写 "title1"（见 #92）。 */
interface AnnotationNoteRecord extends AnnotationRecordBase {
  kind?: "note" | "title1" | "text";
  w: number;
  text: string;
}
type AnnotationRecord =
  | AnnotationShapeRecord
  | AnnotationLineRecord
  | AnnotationNoteRecord;
/** 标注更新函数只需要能安全解构出被替换的字段；形状由调用方的 T 保留。 */
interface AnnotationMutableRecord {
  kind?: string;
  color?: unknown;
  crop?: unknown;
  alt?: unknown;
  video?: unknown;
  headStart?: unknown;
  headEnd?: unknown;
  css?: unknown;
}
/** 任何带 kind 的标注式记录；宽松到可接受画布层与历史层各自的标注类型。 */
interface AnnotationLike {
  kind?: unknown;
}
/** 标注样式来源：解析后的标注或合成出来的样式状态。 */
interface AnnotationTextStyleSource {
  kind?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
}
/** 标注写回时只保留与默认样式不同的字段。 */
interface AnnotationStyleOverrides {
  kind?: "title1";
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
}
/** 标注几何：形状带旋转，线条带端点。 */
interface AnnotationGeometry {
  x: number;
  y: number;
  w?: number;
  h?: number;
  x2?: number;
  y2?: number;
  rotate?: number;
  [key: string]: number | undefined;
}
/** 计算可见包围盒只需要坐标、宽高与文本样式字段。 */
interface AnnotationBoxSource {
  kind?: string;
  x?: unknown;
  y?: unknown;
  w?: number;
  maxH?: number;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
}
/** 未补默认值的布局参考线；数值缺省由 resolveArtboardGuide 补齐。 */
type ArtboardGuideRecord =
  | { kind: "grid"; size?: number; color?: string; hidden?: boolean }
  | {
      kind: "columns" | "rows";
      count?: number | "auto";
      align?: GuideAlignment;
      size?: number;
      gutter?: number;
      margin?: number;
      offset?: number;
      color?: string;
      hidden?: boolean;
    };
/** resolveArtboardGuide 补齐后的参考线。 */
interface ResolvedArtboardGuide {
  kind: "grid" | "columns" | "rows";
  size: number;
  color: string;
  count?: number | "auto";
  align?: GuideAlignment;
  gutter?: number;
  margin?: number;
  offset?: number;
  auto?: boolean;
}
/** 画板可写出的外观字段。 */
type ArtboardAppearance = Partial<
  Pick<
    Artboard,
    | "expand"
    | "print"
    | "paper"
    | "is_interactive"
    | "frameless"
    | "guides"
    | "radius"
    | "deviceChrome"
  >
>;
/** 只依赖文件名/标题的画板视图。 */
interface ArtboardDisplay {
  file: string;
  title?: string;
}
/** canvas.json 里未校验的字段；每个字段在读取处单独校验。 */
interface RawCanvasMetadata {
  artboards?: unknown;
  annotations?: unknown;
  pages?: unknown;
  launch?: unknown;
  cover?: unknown;
  migrated?: unknown;
  deviceChrome?: unknown;
}
/** 文档 seam：kv 适配器只依赖 content / updateContent。 */
interface DesignDocumentContent {
  files: Record<string, string>;
}
interface DesignDocumentSeam {
  content(): DesignDocumentContent;
  updateContent(
    updater: (content: DesignDocumentContent) => DesignDocumentContent,
    options?: unknown,
  ): unknown;
}
/** 作品存储的 kv 客户端；测试替身可以不带 list。 */
interface KvClient {
  get(key: string): Promise<string | null | undefined>;
  set(key: string, value: string, updateOptions?: unknown): Promise<unknown>;
  list?(prefix: string): Promise<string[]>;
  delete?(key: string): Promise<unknown>;
}
/** 初始化完成后 kv 客户端一定有 list/delete（生产适配器与测试替身都提供）。 */
interface KvClientFull extends KvClient {
  get(key: string): Promise<string>;
  list(prefix: string): Promise<string[]>;
  delete(key: string): Promise<boolean>;
}
/** 写入前版本钩子：与数据库适配器对接。 */
interface WriteVersionState {
  beforeWrite(
    path: string,
    content: string,
    baseline: unknown,
  ): "skip" | { content: string } | undefined;
  afterWrite(path: string, content: string, versioned: boolean): unknown;
  versionOf(path: string): unknown;
}
/** 项目文件系统：画板与素材的读写端口。 */
interface ProjectWriteOptions {
  encoding?: "base64" | "utf8";
  baseline?: { occToken: bigint };
  conflictPolicy?: "fail" | "merge";
}
interface ProjectFilesystem {
  readdir(path: string): Promise<{ name: string; isFile: true }[]>;
  readFile(path: string): Promise<string>;
  readFileWithVersion(
    path: string,
  ): Promise<{ content: string; version: unknown; isBase64: boolean }>;
  writeFile(
    path: string | undefined,
    content: string | undefined,
    encoding?: "base64" | "utf8",
  ): Promise<void>;
  writeFileVersioned(
    path: string | undefined,
    content: string | undefined,
    options: ProjectWriteOptions,
  ): Promise<{ version?: unknown }>;
}
/** 房间成员。 */
interface RoomPeer {
  peer: string;
  by: string | null;
  isMe: boolean;
  sameTab: boolean;
  presence: Record<string, unknown>;
  updatedAt: number;
}
/** 宿主的房间能力。 */
interface RoomCapability {
  presence?(presence: unknown): Promise<unknown>;
  onPeers?(
    onUpdate: (update: { peers?: unknown }) => void,
    onReset: () => void,
  ): unknown;
}
/** 运行时从 globalThis.designHost 读到的宿主（见 contracts/host.ts）。 */
interface DesignHost {
  use?(name: string): Promise<unknown>;
  room?: RoomCapability;
}
/** 嵌入上下文与宿主注入的桥。 */
interface EmbedContext {
  storePrefix: string;
  memoryScope: string;
}
interface EmbedBridge {
  presence?: Record<string, unknown>;
  storePrefix?: unknown;
  memoryScope?: unknown;
  setPresence?(presence: Record<string, unknown>): void;
  setTitle?(title: string): void;
  dispose?(): void;
  settle?(): Promise<boolean>;
}
/** 嵌入宿主注入的文档控制器。 */
interface EmbeddedDocument {
  readOnly(): boolean;
  loadState?(): string;
  title(): string;
  setTitle(title: string): void;
  subscribeLoad?(callback: () => void): (() => void) | undefined;
  dispose?(): void;
  syncDetail?(): { pending: number; inflight: unknown } | undefined;
  flushNow?(): void;
  saveState(): { status: string };
  subscribeSave(callback: () => void): () => void;
}
/** 文档存储端口：按路径读写记录与订阅。 */
interface DocumentStoreRecord extends Record<string, unknown> {
  path: string;
}
interface DocumentStorePort {
  subscribe(
    path: string,
    onRecords: (
      records: DocumentStoreRecord[],
      snapshotOptions?: unknown,
    ) => void,
    onError?: unknown,
  ): unknown;
  set(path: string, record: unknown): unknown;
  update(path: string, patch: unknown): unknown;
  del(path: string): unknown;
}
import { PlatformSha256Encode, sha256 } from "./sha256";

const PlatformFileContentLimit = 256;
const maxFilePathBytes = 512;
const PlatformFileContentResolvedValue = 16 * 1024 * 1024;
const PlatformFileContentFilesBytesConfig = {
  files: 512,
  bytes: 256 * 1024 * 1024,
};
const maxPublishBatchBytes = 15 * 1024 * 1024;
const PlatformFileContentCache = new Map([
  ["html", "text/html"],
  ["htm", "text/html"],
  ["css", "text/css"],
  ["js", "text/javascript"],
  ["mjs", "text/javascript"],
  ["json", "application/json"],
  ["webmanifest", "application/manifest+json"],
  ["txt", "text/plain"],
  ["md", "text/markdown"],
  ["xml", "application/xml"],
  ["svg", "image/svg+xml"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
  ["avif", "image/avif"],
  ["ico", "image/x-icon"],
  ["woff", "font/woff"],
  ["woff2", "font/woff2"],
  ["ttf", "font/ttf"],
  ["otf", "font/otf"],
  ["mp3", "audio/mpeg"],
  ["wav", "audio/wav"],
  ["mp4", "video/mp4"],
  ["webm", "video/webm"],
  ["pdf", "application/pdf"],
  ["wasm", "application/wasm"],
]);
const PlatformFileContentSubscribers = new Set([
  "text/html",
  "text/css",
  "text/plain",
  "text/markdown",
  "text/csv",
  "text/javascript",
  "application/javascript",
  "application/json",
  "application/manifest+json",
  "application/xml",
  "text/xml",
  "application/wasm",
  "image/svg+xml",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "font/woff",
  "font/woff2",
  "font/ttf",
  "font/otf",
  "application/font-woff",
  "application/font-woff2",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "video/mp4",
  "video/webm",
  "video/ogg",
  "application/pdf",
  "application/zip+dotlottie",
]);
const explicitContentTypes = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/zip",
  "application/x-figma",
]);
const textContentTypes = new Set([
  "text/html",
  "text/ldx",
  "text/css",
  "text/plain",
  "text/markdown",
  "text/csv",
  "text/javascript",
  "application/javascript",
  "application/json",
  "application/manifest+json",
  "application/xml",
  "text/xml",
  "image/svg+xml",
]);
const replacementCharacter = "\uFFFD";
const PlatformFileContentUDBFFUDFFFPattern = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const PlatformFileContentIncludes = (text: string): boolean =>
  text.includes(replacementCharacter) ||
  PlatformFileContentUDBFFUDFFFPattern.test(text);
const isHtmlPath = (filePath: string | undefined): boolean => /\.html?$/i.test(filePath!);
const frameRuntimeStartMarker = "<\!-- frame-runtime -->";
const frameRuntimeEndMarker = "<\!-- /frame-runtime -->";
const getFileContent = (
  fileEntry: unknown,
): FileContentValue =>
  typeof fileEntry == "object" &&
  !(typeof Blob !== "undefined" && fileEntry instanceof Blob)
    ? // 上面的 instanceof 已排除 Blob，剩下的是 { content }。
      (fileEntry as { content: FileContentValue }).content
    : // 非对象内容就是文件内容本身。
      (fileEntry as FileContentValue);
const encodePathSegments = (filePath: string | undefined): string =>
  // design-files-port 的可选路径在调用点已由上层保证。
  filePath!.split("/").map(encodeURIComponent).join("/");
const canvasMetadataFile = "canvas.json";
const PlatformFileContentLabel = "rgba(255, 0, 0, 0.1)";
const PlatformFileContentGridSizeCountSizeConfig = {
  gridSize: {
    min: 1,
    max: 2e3,
  },
  count: {
    min: 1,
    max: 64,
  },
  size: {
    min: 1,
    max: 4e3,
  },
  gutter: {
    min: 0,
    max: 4e3,
  },
  margin: {
    min: 0,
    max: 4e3,
  },
  offset: {
    min: 0,
    max: 8e3,
  },
};
const PlatformFileContentConstant = 1e3;
const PlatformFileContentPattern = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|hsl)a?\([0-9.,%\s/]{1,40}\))$/i;
const PlatformFileContentExpandPrintPaperValues: readonly (keyof Artboard)[] = [
  "expand",
  "print",
  "paper",
  "is_interactive",
  "frameless",
  "guides",
  "radius",
  "deviceChrome",
];
const defaultDesignPageLimit = 40;
const PlatformFileContentLimitAlias = defaultDesignPageLimit;
const PlatformFileContentBackgroundBackgroundColorOpacityValues = [
  "background",
  "background-color",
  "opacity",
  "border-radius",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "border-style",
  "border-color",
  "border-width",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "box-shadow",
  "filter",
  "backdrop-filter",
  "object-fit",
  "object-position",
  "stroke",
  "stroke-width",
];
const safeAnnotationCssSyntax = /^[a-z0-9#%(),.\/ +-]{1,1200}$/i;
const PlatformFileContentAZPattern = /([a-z-]+)\(/gi;
const PlatformFileContentRgbaHslaPattern = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|(repeating-)?(linear|radial|conic)-gradient|blur|brightness|contrast|drop-shadow|grayscale|hue-rotate|invert|opacity|saturate|sepia)$/i;
var PlatformFileContentBorderStyleObjectFitOpacityConfig: Record<string, RegExp>;
const PlatformFileContentTrim = (property: string, candidate?: unknown): string | null => {
  if (typeof candidate != "string") return null;
  let value = candidate.trim();
  if (!safeAnnotationCssSyntax.test(value)) return null;
  let propertyPattern: RegExp =
    PlatformFileContentBorderStyleObjectFitOpacityConfig[property];
  if (propertyPattern !== undefined)
    return propertyPattern.test(value)
      ? property === "opacity" && !value.endsWith("%") && parseFloat(value) > 1
        ? "1"
        : value
      : null;
  if (
    (value.match(/\(/g) ?? []).length !==
    [...value.matchAll(PlatformFileContentAZPattern)].length
  )
    return null;
  for (let colorMatch of value.matchAll(
    PlatformFileContentAZPattern,
  ))
    if (!PlatformFileContentRgbaHslaPattern.test(colorMatch[1])) return null;
  return property === "stroke" && /gradient|^none$/i.test(value)
    ? null
    : value;
};
const annotationArrowHeads = (source: {
  kind?: string;
  headStart?: unknown;
  headEnd?: unknown;
}): { start: ArrowHead; end: ArrowHead; [key: number]: ArrowHead | undefined } => ({
  // 标注数据里 headStart/headEnd 只在箭头端点位置出现，运行时就是 ArrowHead。
  start: (source.headStart ?? "none") as ArrowHead,
  end: source.kind === "arrow" ? ((source.headEnd ?? "filled") as ArrowHead) : "none",
});
var normalizeAnnotationCss: (rawCss?: unknown) => AnnotationCss | undefined;
const isShapeAnnotation = (
  source: AnnotationLike,
): source is AnnotationShapeRecord | AnnotationLineRecord =>
  source.kind === "rect" ||
  source.kind === "oval" ||
  source.kind === "line" ||
  source.kind === "arrow" ||
  source.kind === "pen" ||
  source.kind === "image";
const annotationRotation = (source: AnnotationLike & { rotate?: unknown }): number =>
  source.kind === "line" || source.kind === "arrow"
    ? 0
    : // 数据模型里的 rotate 是数字或 undefined；注释对象的类型放宽成了 unknown。
      ((source.rotate ?? 0) as number);
var PlatformFileContentSMLConfig: Record<string, number>;
const defaultNoteFontSize = 14;
var minAnnotationFontSize: number;
var maxAnnotationFontSize: number;
const PlatformFileContentGrayRedOrangeValues = [
  "gray",
  "red",
  "orange",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
];
const PlatformFileContentGrayRedOrangeValuesAlias = PlatformFileContentGrayRedOrangeValues;
var PlatformFileContentNoteTitle1Config: Record<string, AnnotationTextDefaults>;
const annotationTextStyle = (source: AnnotationTextStyleSource): AnnotationTextDefaults => {
  let value: AnnotationTextDefaults =
    PlatformFileContentNoteTitle1Config[source.kind ?? "note"];
  return {
    size: source.size ?? value.size,
    kind: value.kind,
    bold: source.bold ?? value.bold,
    italic: source.italic ?? value.italic,
    color: source.color ?? "default",
    fill: value.kind === "note" ? (source.fill ?? "default") : "default",
  };
};
const PlatformFileContentHas = (
  beforeAnnotations: readonly AnnotationRecord[],
  afterAnnotations: readonly AnnotationRecord[],
  selectedIds: ReadonlySet<string>,
): [AnnotationRecord, AnnotationRecord] | null => {
  for (let value of afterAnnotations) {
    let previousAnnotation: AnnotationRecord | undefined = selectedIds.has(value.id)
      ? beforeAnnotations.find((annotation): boolean => annotation.id === value.id)
      : undefined;
    if (
      previousAnnotation &&
      !isShapeAnnotation(previousAnnotation) &&
      !isShapeAnnotation(value) &&
      previousAnnotation.kind === value.kind &&
      (previousAnnotation.maxW !== value.maxW || previousAnnotation.maxH !== value.maxH)
    )
      return [previousAnnotation, value];
  }
  return null;
};
const PlatformFileContentMax = (
  isTitle: boolean,
  maxHeight: number | undefined,
  width: number,
  fontSize: number,
): number =>
  isTitle
    ? maxHeight === undefined
      ? 1 / 0
      : Math.max(
          maxHeight,
          Math.ceil(
            (PlatformFileContentLh(1, fontSize) *
              Math.min(maxFittedAnnotationFontSize, fontSize)) /
              fontSize,
          ),
        )
    : Math.max(
        maxHeight ?? defaultAnnotationMaxHeight(width, fontSize),
        PlatformFileContentLh(1, fontSize),
      );
const PlatformFileContentKind = (source: AnnotationTextStyleSource & { w?: number; maxH?: number }): number =>
  PlatformFileContentMax(
    source.kind === "title1",
    source.maxH,
    source.w!,
    annotationTextStyle(source).size,
  );
const PlatformFileContentMaxW = (annotation: AnnotationRecord): number =>
  annotation.maxW ?? defaultTextAnnotationMaxWidth;
const PlatformFileContentHandler = (
  kind: string,
  requestedMaxWidth?: unknown,
  requestedMaxHeight?: unknown,
): { maxW?: number; maxH?: number } => {
  let callback: (candidate?: unknown) => number | undefined = (candidate?: unknown): number | undefined =>
      typeof candidate == "number" && Number.isFinite(candidate)
        ? Math.round(
            clampNumber(
              candidate,
              minAnnotationDimensionLimit,
              maxAnnotationDimensionLimit,
            ),
          )
        : undefined,
    [maxWidth, maxHeight]: [number | undefined, number | undefined] = [
      kind === "title1" ? callback(requestedMaxWidth) : undefined,
      callback(requestedMaxHeight),
    ];
  return {
    ...(maxWidth !== undefined
      ? {
          maxW: maxWidth,
        }
      : {}),
    ...(maxHeight !== undefined
      ? {
          maxH: maxHeight,
        }
      : {}),
  };
};
const annotationStyleOverrides = (source: AnnotationTextDefaults): AnnotationStyleOverrides => {
  let value: AnnotationTextDefaults = PlatformFileContentNoteTitle1Config[source.kind];
  return {
    ...(source.kind === "title1"
      ? {
          kind: "title1",
        }
      : {}),
    ...(source.size !== value.size
      ? {
          size: source.size,
        }
      : {}),
    ...(source.bold !== value.bold
      ? {
          bold: source.bold,
        }
      : {}),
    ...(source.italic !== value.italic
      ? {
          italic: source.italic,
        }
      : {}),
    ...(source.color !== "default"
      ? {
          color: source.color,
        }
      : {}),
    ...(source.kind === "note" && source.fill !== "default"
      ? {
          fill: source.fill,
        }
      : {}),
  };
};
const validCoverArtboard = (coverPath: unknown, artboards: readonly { file: string }[]): string | undefined =>
  typeof coverPath == "string" &&
  artboards.some((artboard): boolean => artboard.file === coverPath)
    ? coverPath
    : undefined;
const artboardNameWithoutExtension = (filePath: string): string =>
  (filePath.split("/").pop() ?? filePath).replace(/\.dc\.html$/, "");
const defaultArtboardWidth = 800;
const defaultArtboardHeight = 600;
const newArtboardGap = 80;
const defaultTextAnnotationWidth = 240;
const minTextAnnotationWidth = 120;
const maxTextAnnotationWidth = 2e3;
const defaultTextAnnotationMaxWidth = 2e3;
const minAnnotationDimensionLimit = 24;
const maxAnnotationDimensionLimit = 8e3;
const maxFittedAnnotationFontSize = 24;
const PlatformFileContentMin = (fontSize: number): { lh: number; px: number; py: number; ls: string | undefined } => ({
  lh: Math.min(1.45, Math.max(1.1, 1.45 - (fontSize - 14) * 0.006)),
  px: Math.round(12 + (fontSize - 14) * 0.2),
  py: Math.round(10 + (fontSize - 14) * 0.11),
  ls: fontSize >= 64 ? "-0.02em" : fontSize >= 36 ? "-0.01em" : undefined,
});
const PlatformFileContentLh = (lineCount: number, fontSize: number): number => {
  let value: { lh: number; py: number } = PlatformFileContentMin(fontSize);
  return Math.round(lineCount * fontSize * value.lh) + 2 * value.py;
};
const defaultAnnotationMaxHeight = (width: number, fontSize: number): number =>
  Math.max(Math.round((width * 4) / 3), PlatformFileContentLh(6, fontSize));
const PlatformFileContentMatch = (
  text: string,
  fontSize: number,
): number => {
  let wideCharacterCount: number = (
      text.match(
        /[\u1100-\u11FF\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/g,
      ) ?? []
    ).length,
    uppercaseCount: number = (text.match(/[A-Z]/g) ?? []).length;
  return Math.ceil(
    (wideCharacterCount +
      uppercaseCount * 0.75 +
      ([...text].length - wideCharacterCount - uppercaseCount) * 0.55) *
      fontSize,
  );
};
const PlatformFileContentL = (text: string, fontSize: number): number =>
  fontSize < PlatformFileContentSMLConfig.l
    ? defaultTextAnnotationWidth
    : Math.min(
        maxTextAnnotationWidth,
        Math.max(
          defaultTextAnnotationWidth,
          text
            .split(
              `
`,
            )
            .reduce(
              (maxWidth: number, line: string): number =>
                Math.max(
                  maxWidth,
                  PlatformFileContentMatch(line, fontSize),
                ),
              0,
            ) + fontSize,
        ),
      );
const PlatformFileContentTest = (kind?: string): boolean =>
  typeof kind == "string" &&
  /^((title|heading|header)\d*|h[1-6])$/i.test(kind);
const maxAnnotationTextChars = 5e3;
const maxAnnotations = 200;
const minArtboardDimension = 40;
const minEmbeddedArtboardDimension = 120;
const minFramelessArtboardDimension = 8;
const maxCanvasItemDimension = 8e3;
const maxArtboardRadius = maxCanvasItemDimension / 2;
var maxCanvasCoordinate: number;
var PlatformFileContentRectOvalLineConfig: Record<string, [number, number]>;
const minShapeDimension = 2;
const minImageDimension = 16;
const parseAnnotationImageUrl = (candidate?: unknown): string | null =>
  typeof candidate == "string" &&
  (/^\/?_blob\/[0-9a-f]{32}$/.test(candidate) ||
    /^\.\/[^\/\\:%?#"'\u0000-\u001f]{1,200}\.(png|jpe?g|gif|webp|svg|avif)$/i.test(
      candidate,
    ) ||
    /^blob:https?:\/\/[A-Za-z0-9.:-]{1,80}\/[0-9a-f-]{36}$/.test(candidate))
    ? candidate
    : null;
const parseAnnotationVideoUrl = (candidate?: unknown): string | null =>
  typeof candidate == "string" &&
  (/^\/?_blob\/[0-9a-f]{32}$/.test(candidate) ||
    /^blob:https?:\/\/[A-Za-z0-9.:-]{1,80}\/[0-9a-f-]{36}$/.test(candidate))
    ? candidate
    : null;
const maxPenPathChars = 24e3;
const sanitizePenPath = (items?: unknown): string | null => {
  if (typeof items != "string" || items.length > maxPenPathChars)
    return null;
  let value: string = items.trim();
  return /^M ?\d+(\.\d+)?[ ,]\d+(\.\d+)?( ?([ML] ?\d+(\.\d+)?[ ,]\d+(\.\d+)?|C ?\d+(\.\d+)?([ ,]\d+(\.\d+)?){5}))+$/.test(
    value,
  ) &&
    (value.match(/\d+(\.\d+)?/g) ?? []).every(
      (coordinate: string): boolean =>
        Number(coordinate) <= maxCanvasItemDimension,
    )
    ? value
    : null;
};
var clampNumber: (value: number, min: number, max: number) => number;
const maxCanvasLabelChars = 120;
/** 截取标签文本；非字符串与清洗后为空都返回 undefined。 */
interface PlatformFileContentSliceFn {
  (candidate?: unknown): string;
}
// 画布落图路径把图片 alt 声明为 string；它传入的标签非空，但空输入仍返回 undefined（既有行为，记录为缺陷）。
const PlatformFileContentSlice = ((candidate?: unknown) => {
  if (typeof candidate != "string") return;
  let value: string = candidate
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxCanvasLabelChars);
  return value.length > 0 ? value : undefined;
}) as PlatformFileContentSliceFn;
const normalizeAnnotationText = (candidate?: unknown): string =>
  typeof candidate != "string"
    ? ""
    : candidate
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
        .slice(0, maxAnnotationTextChars);
var parseCanvasItemId: (candidate?: unknown) => string | null;
var normalizeAnnotationFontSize: (requestedSize: unknown, fallbackSize: number) => number;
var normalizeAnnotationColorName: (color?: unknown) => string;
const normalizeAnnotationFillName = (candidate?: unknown): string =>
  typeof candidate == "string" &&
  PlatformFileContentGrayRedOrangeValuesAlias.includes(candidate)
    ? candidate
    : "default";
const normalizeAnnotationKind = (kind?: unknown): "rect" | "oval" | "line" | "arrow" | "pen" | "image" | null =>
  kind === "rect" ||
  kind === "oval" ||
  kind === "line" ||
  kind === "arrow" ||
  kind === "pen" ||
  kind === "image"
    ? kind
    : null;
const normalizeDesignLaunch = (
  rawLaunch: unknown,
  artboards: readonly { file: string }[],
  items?: readonly { id: string }[],
): CanvasLaunch | undefined => {
  if (rawLaunch === null || typeof rawLaunch != "object") return;
  let view = (rawLaunch as { view?: unknown }).view;
  if (view === "canvas") {
    let page = (rawLaunch as { page?: unknown }).page;
    return typeof page == "string" &&
      items !== undefined &&
      items.length > 1 &&
      items.some((entry): boolean => entry.id === page)
      ? {
          view: "canvas",
          page: page,
        }
      : {
          view: "canvas",
        };
  }
  if (view === "focused") {
    let file = (rawLaunch as { file?: unknown }).file;
    if (
      typeof file == "string" &&
      artboards.some((artboard): boolean => artboard.file === file)
    )
      return {
        view: "focused",
        file: file,
      };
  }
};
const PlatformFileContentScriptDataPropsPattern = /<script\b(?:\s+(?!data-props\b)[^\s"'=<>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*\s+data-props\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
const artboardDisplayName = (artboard: ArtboardDisplay): string =>
  artboard.title ?? artboard.file.replace(/\.dc\.html$/, "");
const annotationKindCategory = (source: AnnotationRecord): "note" | "image" | "shape" =>
  source.kind === undefined || source.kind === "title1"
    ? "note"
    : source.kind === "image"
      ? "image"
      : "shape";
const DesignValue = "design";
const MetaValue = "meta";
const designMetadataPath = DesignValue + "/" + MetaValue;
const SourceValue = "source";
const designSourceDocumentPath = DesignValue + "/" + SourceValue;
const BoardsValue = "boards";
const FilesValue = "files";
const NotesValue = "notes";
const maxSyncedArtboardBytes = 240 * 1024;
const maxSyncedFileBytes = 180 * 1024;
const maxCollectionBytes = 2 * 1024 * 1024;
const maxInlineArtboardBytes = maxSyncedArtboardBytes - 2048;
/** 媒体路径判断；宿主传进来的路径可能是 undefined。 */
interface PathPattern {
  test(value?: string): boolean;
}
var PlatformFileContentWebpAvifPattern: PathPattern;
const PlatformFileContentNodeModulesPattern = /(^|\/)(node_modules\/.*|(package(-lock)?|npm-shrinkwrap|composer|bower|cypress|jasmine|cdk|railway|claudia|cloudbuild|renovate|biome|app|nodemon|turbo|vercel|now|firebase|nx|project|workspace|angular|lerna|rush)\.json|wrangler\.jsonc?|(ts|js)config(\.[^/]*)?\.json|deno\.jsonc?|[^/]*\.(config|conf|workspace|mix)(\.[^/]*)?\.([cm]?[jt]sx?|json)|(gulp|grunt|jake|danger|plop|broc)file(\.[^/]*)?\.[cm]?[jt]sx?|(gatsby-(config|node|ssr|browser)|ember-cli-build|(brunch|truffle|bs|workbox|sw-precache|medusa|migrate-mongo)-config|truffle|knexfile|testem|cucumber|wallaby|serverless|ormconfig|electron-builder|nightwatch|newrelic|lighthouserc|codegen|setup(Tests|Proxy))(\.[^/]*)?\.([cm]?[jt]sx?|json)|((test|tests|spec|cypress|__tests__|__mocks__)\/.*|([^/]*[._-])?(test|spec)+|(test|spec)[._-][^/]*|[^/]*\.(cy|stories))\.[cm]?[jt]sx?)$/i;
const PlatformFileContentJsonPattern = /\.(css|m?js|jsx|tsx|json)$/i;
const maxProjectPathChars = 300;
const PlatformFileContentAZaZAZaZPattern = /^[A-Za-z0-9_](?:[A-Za-z0-9 ._-]*[A-Za-z0-9_-])?$/;
const reservedProjectSegmentPattern = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
const ProjectValue = "project/";
const declarationPathPattern = /\.d\.ts$/i;
const maxDeclarationFileBytes = 2 * 1024 * 1024;
const PlatformFileContentAZaZPattern = /[A-Za-z0-9_.-]/;
var PlatformFileContentTextEncoder: TextEncoder;
const PlatformFileContentXYWValues: readonly (keyof Artboard)[] = [
  "x",
  "y",
  "w",
  "h",
  "title",
  "expand",
  "print",
  "paper",
  "page",
  "is_interactive",
  "frameless",
  "guides",
  "radius",
  "deviceChrome",
];
const ClaudeDesignValue = "claude-design";
const maxSourceUrlChars = 2048;
const sourceProjectIdPattern = /^[A-Za-z0-9_-]{1,64}$/;
const DesignPValue = "/design/p/";
const zonedDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
var PlatformFileContentFilesValue: number;
const defaultDocumentFileBytes = 2 * 1024 * 1024;
const maxEmbeddedFilePathChars = 300;
var designContentEncoder: TextEncoder;
var documentKvEncoder: TextEncoder;
const FileValue = "file/";
const PlatformFileContentOverPerFilePattern = /over the (\d+(?:\.\d+)?) MiB per-file cap — (.*)$/;
const projectFileKey = (path: string): string => `file/${path}`;
var PlatformFileContentAlias: KvClient | null;
const AppifactValue = "appifact/";
var PlatformFileContentBeforeWriteVersionOfState: WriteVersionState | null;
var PlatformFileContentController: new (filePath: string) => Error;
var assetUrlByFilePath: Map<string, string>;
const imageFilePathPattern = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
var projectFilesystem: ProjectFilesystem;
var roomCapabilityHost: DesignHost | undefined;
var requestRoomCapabilityValue: Promise<RoomCapability | null> | undefined;
var PlatformFileContentFreezeValue: readonly RoomPeer[];
var PlatformFileContentFreezeValueAlias: readonly RoomPeer[];
const roomPeerListeners = new Set<() => void>();
let roomPeerSubscriptionStarted = false;
var PlatformFileContentCurrentState: (() => void) | null;
const roomPeersStore = {
  getSnapshot: (): readonly RoomPeer[] => PlatformFileContentFreezeValueAlias,
  subscribe(listener: () => void): () => boolean {
    roomPeerListeners.add(listener);
    subscribeRoomPeers();
    return (): boolean => roomPeerListeners.delete(listener);
  },
};
const embedStorePrefixPattern = /^(?:[A-Za-z0-9_-]{1,80}\/){1,4}$/;
const embedMemoryScopePattern = /^[A-Za-z0-9_-]{1,80}$/;
var cachedEmbedContext: EmbedContext | null | undefined;
const pendingEmbeddedWrites = new Set<unknown>();
let embeddedWritesTracked = false;
let embeddedEditorFrozen = false;
let embeddedFreezeRequested = false;
let embeddedWriteFailed = false;
var embeddedEditorSettler: (() => void | Promise<void>) | null;
var embeddedPresenceListener: (() => void) | null;
var embeddedEditorSilencer: (() => void) | null;
const PlatformFileContentDelayMs = 60;
const embeddedSettleTimeoutMs = 6e4;
const embeddedFlushBufferMs = 500;
function isNarrowedFileContext(listing: { narrowed?: boolean }, publication: { narrowed?: boolean }): boolean {
  return listing.narrowed ?? publication.narrowed === true;
}
function validateFileName(filePath: string): string | undefined {
  if (
    filePath === "" ||
    PlatformSha256Encode(filePath).length >
      maxFilePathBytes
  )
    return "its name is empty or too long. Rename it";
  if (/[\u0000-\u001f\u007f%;:\\]/.test(filePath))
    return "its name has a character that cannot be saved (% ; : \\ or a control character). Rename it";
  if (filePath.endsWith(".cmekshadow"))
    return "its name ends in .cmekshadow, which is reserved. Rename it";
  let pathSegments: string[] = filePath.split("/");
  if (
    filePath.startsWith("/") ||
    pathSegments.some(
      (segment: string): boolean =>
        segment === "" || segment === "." || segment === "..",
    )
  )
    return "its path has an empty part, or a part that is only dots. Rename it";
  if (pathSegments[0].startsWith("_"))
    return "its top-level name starts with an underscore, which is reserved. Rename it";
}
function isTextFileContent(filePath: string, fileEntry: FileEntryInput): boolean {
  if (fileEntry === null) return false;
  let normalizedEntry: NormalizedFileEntry | string | null = normalizeFileEntry(filePath, fileEntry);
  return (
    normalizedEntry !== null &&
    typeof normalizedEntry != "string" &&
    typeof normalizedEntry.content == "string" &&
    textContentTypes.has(normalizedEntry.contentType) &&
    PlatformFileContentIncludes(normalizedEntry.content)
  );
}
function describeInvalidFile(filePath: string, fileEntry: FileEntryInput): { why: string; cause: string } | undefined {
  let invalidNameReason: string | undefined = validateFileName(filePath);
  if (invalidNameReason !== undefined)
    return {
      why: invalidNameReason,
      cause: "name",
    };
  if (fileEntry === null) return;
  let normalizedEntry: NormalizedFileEntry | string | null = normalizeFileEntry(filePath, fileEntry);
  return typeof normalizedEntry == "string"
    ? normalizedEntry.includes("files of this kind")
      ? {
          why: normalizedEntry.slice(normalizedEntry.indexOf(": ") + 2),
          cause: "kind",
        }
      : normalizedEntry.includes("cannot infer a content type")
        ? {
            why: "files of this kind cannot be saved here (nothing is known for a name like this). Use another format",
            cause: "kind",
          }
        : {
            why: "it is in a form that cannot be saved here",
            cause: "unreadable",
          }
    : isTextFileContent(filePath, fileEntry)
      ? {
          get why() { return (("it holds a character that did not decode (it shows as ") + (replacementCharacter)) + ("). Find it and type it again"); },
          cause: "damaged_text",
        }
      : undefined;
}
function getMimeTypeForPath(filePath: string | undefined): string | undefined {
  let slashIndex: number = filePath!.lastIndexOf("/"),
    extensionIndex: number = filePath!.lastIndexOf(".");
  if (!(extensionIndex <= slashIndex + 1))
    return PlatformFileContentCache.get(
      filePath!.slice(extensionIndex + 1).toLowerCase(),
    );
}
function stripFrameRuntime(html: string): string {
  let runtimeStart: number = html.indexOf(frameRuntimeStartMarker);
  if (runtimeStart < 0) return html;
  let runtimeEnd: number = html.indexOf(
    frameRuntimeEndMarker,
    runtimeStart + frameRuntimeStartMarker.length,
  );
  return runtimeEnd < 0
    ? html
    : html.slice(0, runtimeStart) +
        html.slice(runtimeEnd + frameRuntimeEndMarker.length);
}
function normalizeFileEntry(filePath: string, fileEntry: unknown): NormalizedFileEntry | string | null {
  if (fileEntry === null) return null;
  let content: unknown = fileEntry,
    explicitContentType: string | undefined;
  typeof fileEntry == "object" &&
    !(typeof Blob !== "undefined" && fileEntry instanceof Blob) &&
    // 上面的 instanceof 已排除 Blob，剩下的是 { content, contentType? }。
    ((content = (fileEntry as { content: FileContentValue }).content),
    (explicitContentType = (fileEntry as { contentType?: string }).contentType));
  let isBlob: boolean = typeof Blob !== "undefined" && content instanceof Blob;
  if (typeof content != "string" && !isBlob)
    return filePath + ": content must be a string or a Blob";
  // isBlob 已确认 content 是 Blob。
  let blobContentType: string = isBlob ? (content as Blob).type.split(";")[0].trim() : "",
    resolvedContentType: string | undefined =
      explicitContentType ??
      (PlatformFileContentSubscribers.has(blobContentType) ? blobContentType : undefined) ??
      getMimeTypeForPath(filePath) ??
      (blobContentType !== "" ? blobContentType : undefined);
  return resolvedContentType === undefined
    ? filePath +
        ": cannot infer a content type from the name; pass {content, contentType}"
    : resolvedContentType === "" || resolvedContentType.includes(";")
      ? filePath + ": contentType must be a bare media type"
      : !PlatformFileContentSubscribers.has(resolvedContentType) &&
          !(
            explicitContentType !== undefined &&
            explicitContentTypes.has(resolvedContentType)
          )
        ? filePath +
          ": files of this kind (" +
          resolvedContentType +
          ") cannot be saved here. Use another format"
        : {
            // 上一步已排除字符串与非 Blob 对象。
            content: content as FileContentValue,
            contentType: resolvedContentType,
          };
}
function getEncodedFileBytes(fileEntry: unknown): number {
  if (fileEntry === null) return 0;
  let value: FileContentValue = getFileContent(fileEntry);
  return typeof value == "string"
    ? PlatformSha256Encode(value).length
    : Math.ceil(value.size / 3) * 4;
}
function getRawFileBytes(fileEntry: unknown): number {
  if (fileEntry === null) return 0;
  let value: FileContentValue = getFileContent(fileEntry);
  return typeof value == "string"
    ? PlatformSha256Encode(value).length
    : value.size;
}
function describeOversizedFile(fileEntry: unknown): string | undefined {
  if (
    fileEntry === null ||
    getEncodedFileBytes(fileEntry) <= PlatformFileContentResolvedValue
  )
    return;
  let isText: boolean = typeof getFileContent(fileEntry) == "string",
    maxMegabytes: number =
      (isText
        ? PlatformFileContentResolvedValue
        : (PlatformFileContentResolvedValue / 4) * 3) /
      (1024 * 1024);
  return (
    "it is over the " +
    String(maxMegabytes) +
    " MB limit for one file. Make it smaller" +
    (isText ? " (an image or a font pasted into it is the usual cause)" : "")
  );
}
async function fileContentToBytes(content: FileContentValue): Promise<Uint8Array<ArrayBuffer>> {
  return typeof content == "string"
    ? PlatformSha256Encode(content)
    : new Uint8Array(await content.arrayBuffer());
}
async function hashFileMap(files: FileEntryMap): Promise<Record<string, string>> {
  let state: Record<string, string> = {};
  for (let [filePath, fileEntry] of Object.entries(files)) {
    let normalizedEntry: NormalizedFileEntry | string | null = normalizeFileEntry(filePath, fileEntry);
    normalizedEntry === null ||
      typeof normalizedEntry == "string" ||
      (state[filePath] = await sha256(
        await fileContentToBytes(normalizedEntry.content),
      ));
  }
  return state;
}
function validatePublishFileMap(files: FileEntryMap): { ok: false; code: string } | undefined {
  let filePaths: string[] = Object.keys(files);
  if (filePaths.length === 0 || filePaths.length > PlatformFileContentLimit)
    return {
      ok: false,
      code: "invalid_content",
    };
  let index: number = 0;
  for (let filePath of filePaths) {
    if (validateFileName(filePath) !== undefined)
      return {
        ok: false,
        code: "invalid_content",
      };
    if (typeof normalizeFileEntry(filePath, files[filePath]) == "string")
      return {
        ok: false,
        code: "invalid_content",
      };
    index += getEncodedFileBytes(files[filePath]);
  }
  return index > PlatformFileContentResolvedValue
    ? {
        ok: false,
        code: "too_large",
      }
    : undefined;
}
function splitPublishBatches(
  files: FileEntryMap,
  isMetadataFile: (path: string) => boolean = isProjectMetadataFile,
  maxBatchBytes: number = maxPublishBatchBytes,
  maxBatchFiles: number = PlatformFileContentLimit,
): Record<string, unknown>[] {
  let fileEntries: [string, unknown][] = Object.entries(files),
    contentEntries: [string, unknown][] = fileEntries.filter(
      ([filePath]) => !isMetadataFile(filePath),
    ),
    metadataEntries: [string, unknown][] = fileEntries.filter(
      ([filePath]) => isMetadataFile(filePath),
    ),
    batches: Record<string, unknown>[] = [],
    batch: Record<string, unknown> = {},
    batchBytes: number = 0,
    batchFileCount: number = 0,
    appendFile = (filePath: string, fileEntry: unknown): void => {
      let encodedBytes: number = getEncodedFileBytes(fileEntry);
      batchFileCount > 0 &&
        (batchBytes + encodedBytes > maxBatchBytes || batchFileCount + 1 > maxBatchFiles) &&
        (batches.push(batch), (batch = {}), (batchBytes = 0), (batchFileCount = 0));
      batch[filePath] = fileEntry;
      batchBytes += encodedBytes;
      batchFileCount += 1;
    };
  for (let [filePath, fileEntry] of contentEntries) appendFile(filePath, fileEntry);
  for (let [filePath, fileEntry] of metadataEntries) appendFile(filePath, fileEntry);
  batchFileCount > 0 && batches.push(batch);
  return batches;
}
function hasInjectedRuntime(fileEntry: unknown): boolean {
  if (fileEntry === null) return false;
  let content: FileContentValue =
    typeof fileEntry == "object" &&
    !(typeof Blob !== "undefined" && fileEntry instanceof Blob)
      ? // 上面的 instanceof 已排除 Blob，剩下的是 { content }。
        (fileEntry as { content: FileContentValue }).content
      : // 非对象内容就是文件内容本身。
        (fileEntry as FileContentValue);
  return (
    typeof content == "string" &&
    (content.includes("/_cas/") ||
      content.includes(frameRuntimeStartMarker) ||
      content.includes("__frame_comments__"))
  );
}
function artboardAppearanceProperties(artboard?: object): ArtboardAppearance {
  let appearance: Record<string, unknown> = {};
  if (artboard)
    for (let property of PlatformFileContentExpandPrintPaperValues)
      // 调用方传入画板或画板属性对象，取值按 Artboard 字段读取。
      (artboard as Partial<Artboard>)[property] !== undefined && (appearance[property] = (artboard as Partial<Artboard>)[property]);
  // 白名单只含 Artboard 的外观键。
  return appearance as ArtboardAppearance;
}
function resolveArtboardGuide(source: ArtboardGuideRecord, dimensions: { w: number; h: number }): ResolvedArtboardGuide {
  let color: string = source.color ?? PlatformFileContentLabel;
  if (source.kind === "grid")
    return {
      kind: "grid",
      size: source.size ?? 8,
      color: color,
    };
  let isColumnGuide: boolean = source.kind === "columns",
    alignment: GuideAlignment = source.align ?? (isColumnGuide ? "stretch" : "start"),
    guideSize: number = source.size ?? (isColumnGuide ? 64 : 8),
    gutter: number = source.gutter ?? (isColumnGuide ? 24 : 8),
    offset: number = source.offset ?? 0,
    requestedCount: number | "auto" = source.count ?? (isColumnGuide ? 12 : "auto"),
    availableLength: number =
      (isColumnGuide ? dimensions.w : dimensions.h) - (alignment === "center" ? 0 : offset),
    guideCount: number =
      requestedCount !== "auto"
        ? requestedCount
        : alignment === "stretch"
          ? isColumnGuide
            ? 12
            : 4
          : clampNumber(
              Math.floor((availableLength + gutter) / (guideSize + gutter)),
              1,
              PlatformFileContentConstant,
            );
  return {
    kind: source.kind,
    count: guideCount,
    align: alignment,
    size: guideSize,
    gutter: gutter,
    margin: source.margin ?? 0,
    offset: offset,
    color: color,
    auto: requestedCount === "auto",
  };
}
function normalizeArtboardRadius(radius?: unknown): ArtboardRadius | undefined {
  let normalizeRadiusValue = (radiusValue?: unknown): number | null =>
    typeof radiusValue == "number" && Number.isFinite(radiusValue)
      ? clampNumber(
          Math.round(radiusValue * 100) / 100,
          0,
          maxArtboardRadius,
        )
      : null;
  if (Array.isArray(radius) && radius.length !== 4) return;
  let radii: (number | null)[] = Array.isArray(radius)
    ? Array.from(radius, normalizeRadiusValue)
    : Array(4).fill(normalizeRadiusValue(radius));
  if (radii.some((radiusValue): boolean => radiusValue === null)) return;
  // 上一行已排除 null。
  let [topLeft, topRight, bottomRight, bottomLeft]: [number, number, number, number] = radii as [number, number, number, number];
  return topLeft === topRight && topRight === bottomRight && bottomRight === bottomLeft
    ? topLeft > 0
      ? topLeft
      : undefined
    : [topLeft, topRight, bottomRight, bottomLeft];
}
function artboardRadiusCorners(radius?: ArtboardRadius): number[] {
  return typeof radius == "number"
    ? [radius, radius, radius, radius]
    : radius
      ? [...radius]
      : [0, 0, 0, 0];
}
function artboardRadiusCss(radius?: unknown): string | undefined {
  let normalizedRadius: ArtboardRadius | undefined = normalizeArtboardRadius(radius);
  return normalizedRadius === undefined
    ? undefined
    : (typeof normalizedRadius == "number" ? [normalizedRadius] : normalizedRadius)
        .map((corner: number): string => String(corner) + "px")
        .join(" ");
}
function updateArtboardRadius<M extends { artboards: readonly { file: string; radius?: unknown }[] }>(
  manifest: M,
  artboardPath: string,
  radius?: unknown,
): M {
  return {
    ...manifest,
    artboards: manifest.artboards.map((artboard): { file: string; radius?: unknown } => {
      if (artboard.file !== artboardPath) return artboard;
      let { radius: value, ...artboardWithoutRadius } = artboard;
      return radius !== undefined
        ? {
            ...artboardWithoutRadius,
            radius: radius as ArtboardRadius,
          }
        : artboardWithoutRadius;
    }),
    // 只替换目标画板的 radius，清单其余字段原样保留。
  } as M;
}
function parseArtboardGuides(rawGuides?: unknown): ArtboardGuideRecord[] | undefined {
  if (!Array.isArray(rawGuides)) return;
  let normalizeGuideNumber = (candidate: unknown, range: { min: number; max: number }): number | undefined =>
      typeof candidate == "number" && Number.isFinite(candidate)
        ? clampNumber(
            Math.round(candidate * 100) / 100,
            range.min,
            range.max,
          )
        : undefined,
    guides: ArtboardGuideRecord[] = [];
  for (let candidate of rawGuides as unknown[]) {
    if (guides.length >= 6) break;
    if (typeof candidate != "object" || candidate === null) continue;
    // 上面的对象判断之后按原始字段逐个校验。
    let guide = candidate as {
        color?: unknown;
        hidden?: unknown;
        kind?: unknown;
        size?: unknown;
        align?: unknown;
        count?: unknown;
        gutter?: unknown;
        margin?: unknown;
        offset?: unknown;
      },
      color: string | undefined =
        typeof guide.color == "string" &&
        PlatformFileContentPattern.test(guide.color.trim())
          ? guide.color.trim()
          : undefined,
      appearance: { color?: string; hidden?: boolean } = {
        ...(color !== undefined
          ? {
              color: color,
            }
          : {}),
        ...(guide.hidden === true
          ? {
              hidden: true,
            }
          : {}),
      };
    if (guide.kind === "grid") {
      let gridSize: number | undefined = normalizeGuideNumber(
        guide.size,
        PlatformFileContentGridSizeCountSizeConfig.gridSize,
      );
      guides.push({
        kind: "grid",
        ...(gridSize !== undefined
          ? {
              size: gridSize,
            }
          : {}),
        ...appearance,
      });
    } else if (guide.kind === "columns" || guide.kind === "rows") {
      let alignment: GuideAlignment | undefined =
          guide.align === "stretch" ||
          guide.align === "start" ||
          guide.align === "center" ||
          guide.align === "end"
            ? guide.align
            : undefined,
        count: number | "auto" | undefined =
          guide.count === "auto"
            ? "auto"
            : typeof guide.count == "number" && Number.isFinite(guide.count)
              ? clampNumber(
                  Math.round(guide.count),
                  PlatformFileContentGridSizeCountSizeConfig.count.min,
                  PlatformFileContentGridSizeCountSizeConfig.count.max,
                )
              : undefined,
        size: number | undefined = normalizeGuideNumber(
          guide.size,
          PlatformFileContentGridSizeCountSizeConfig.size,
        ),
        gutter: number | undefined = normalizeGuideNumber(
          guide.gutter,
          PlatformFileContentGridSizeCountSizeConfig.gutter,
        ),
        margin: number | undefined = normalizeGuideNumber(
          guide.margin,
          PlatformFileContentGridSizeCountSizeConfig.margin,
        ),
        offset: number | undefined = normalizeGuideNumber(
          guide.offset,
          PlatformFileContentGridSizeCountSizeConfig.offset,
        );
      guides.push({
        kind: guide.kind,
        ...(count !== undefined
          ? {
              count: count,
            }
          : {}),
        ...(alignment !== undefined
          ? {
              align: alignment,
            }
          : {}),
        ...(size !== undefined
          ? {
              size: size,
            }
          : {}),
        ...(gutter !== undefined
          ? {
              gutter: gutter,
            }
          : {}),
        ...(margin !== undefined
          ? {
              margin: margin,
            }
          : {}),
        ...(offset !== undefined
          ? {
              offset: offset,
            }
          : {}),
        ...appearance,
      });
    }
  }
  return guides.length > 0 ? guides : undefined;
}
function maxDesignPages(): number {
  return PlatformFileContentLimitAlias;
}
function parseAnnotationCrop(rawCrop?: unknown): AnnotationCrop | undefined {
  if (rawCrop === null || typeof rawCrop != "object") return;
  // 上面的对象判断之后按原始字段逐个校验。
  let crop = rawCrop as { [key: string]: unknown },
    normalizeCropProperty = (
      property: string,
      min: number,
      max: number,
      precision: number,
    ): number | null =>
      typeof crop[property] == "number" && Number.isFinite(crop[property])
        ? // 上一行的 typeof 已确认是数字。
          Math.round(
            Math.min(max, Math.max(min, crop[property] as number)) *
              10 ** precision,
          ) /
          10 ** precision
        : null,
    [zoom, x, y]: [number | null, number | null, number | null] = [
      normalizeCropProperty("zoom", 1, 50, 4),
      normalizeCropProperty("x", 0, 1, 5),
      normalizeCropProperty("y", 0, 1, 5),
    ];
  return zoom === null ||
    x === null ||
    y === null ||
    (zoom === 1 && x === 0.5 && y === 0.5)
    ? undefined
    : {
        zoom: zoom,
        x: x,
        y: y,
      };
}
function updateAnnotationCrop<T extends AnnotationMutableRecord>(annotation: T, crop?: unknown): T {
  let { crop: value, ...annotationWithoutCrop }: AnnotationMutableRecord = annotation;
  // 只替换 crop，其余字段来自传入的标注形状。
  return (crop === undefined
    ? annotationWithoutCrop
    : {
        ...annotationWithoutCrop,
        crop: crop,
      }) as T;
}
function updateAnnotationAlt<T extends AnnotationMutableRecord>(annotation: T, alt?: unknown): T {
  let { alt: value, ...annotationWithoutAlt }: AnnotationMutableRecord = annotation;
  // 只替换 alt，其余字段来自传入的标注形状。
  return (alt === undefined
    ? annotationWithoutAlt
    : {
        ...annotationWithoutAlt,
        alt: alt,
      }) as T;
}
function updateAnnotationVideo<T extends AnnotationMutableRecord>(annotation: T, video?: unknown): T {
  let { video: value, ...annotationWithoutVideo }: AnnotationMutableRecord = annotation;
  // 只替换 video，其余字段来自传入的标注形状。
  return (video === undefined
    ? annotationWithoutVideo
    : {
        ...annotationWithoutVideo,
        video: video,
      }) as T;
}
function updateAnnotationArrowHeads<T extends AnnotationMutableRecord>(annotation: T, arrowHeads: { start?: unknown; end?: unknown }): T {
  let { headStart: value, headEnd: _previousEndHead, ...annotationWithoutHeads }: AnnotationMutableRecord = annotation;
  // 只改箭头端点，其余字段来自传入的标注形状。
  return {
    ...annotationWithoutHeads,
    kind: arrowHeads.end === "none" ? "line" : "arrow",
    ...(arrowHeads.start !== "none"
      ? {
          headStart: arrowHeads.start,
        }
      : {}),
    ...(arrowHeads.end === "open"
      ? {
          headEnd: "open",
        }
      : {}),
  } as AnnotationMutableRecord as T;
}
function updateAnnotationCss<T extends AnnotationMutableRecord>(annotation: T, css?: unknown): T {
  let { css: value, ...annotationWithoutCss }: AnnotationMutableRecord = annotation;
  // 只替换 css，其余字段来自传入的标注形状。
  return (css === undefined
    ? annotationWithoutCss
    : {
        ...annotationWithoutCss,
        css: css,
      }) as T;
}
/** 文本样式更新输入：只允许便签/标题两类。 */
interface AnnotationTextStyleInput {
  kind?: "note" | "title1";
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
}
function annotationBounds(source: AnnotationShapeRecord | AnnotationLineRecord): Rectangle {
  switch (source.kind) {
    case "rect":
    case "oval":
    case "pen":
    case "image":
      return {
        x: source.x,
        y: source.y,
        w: source.w,
        h: source.h,
      };
    case "line":
    case "arrow":
      return {
        x: Math.min(source.x, source.x2),
        y: Math.min(source.y, source.y2),
        w: Math.abs(source.x2 - source.x),
        h: Math.abs(source.y2 - source.y),
      };
  }
}
function annotationVisibleBounds(annotation: AnnotationLike & AnnotationBoxSource): Rectangle {
  if (isShapeAnnotation(annotation)) return annotationBounds(annotation);
  let size: number = annotationTextStyle(annotation).size;
  return {
    // 便签的坐标/宽度在运行时由解析层写入数字。
    x: annotation.x as number,
    y: annotation.y as number,
    w: annotation.w!,
    h: Math.min(Math.round(size * 1.45) + 20, PlatformFileContentKind(annotation)),
  };
}
function updateShapeColor<T extends AnnotationMutableRecord>(annotation: T, color?: unknown): T {
  let { color: value, ...annotationWithoutColor } = annotation,
    {
      background: _previousBackground,
      "background-color": _previousBackgroundColor,
      stroke: _previousStroke,
      ...nonColorCss
    }: Record<string, unknown> = (annotationWithoutColor.css ?? {}) as Record<string, unknown>,
    annotationWithoutColorStyles = updateAnnotationCss(
      annotationWithoutColor,
      annotationWithoutColor.css === undefined
        ? undefined
        : Object.keys(nonColorCss).length > 0
          ? nonColorCss
          : undefined,
    );
  // 只替换颜色，其余字段来自传入的标注形状。
  return (color === "default"
    ? annotationWithoutColorStyles
    : {
        ...annotationWithoutColorStyles,
        color: color,
      }) as T;
}
function updateAnnotationColor<T extends AnnotationMutableRecord>(annotation: T, color?: unknown): T {
  let { color: value, ...annotationWithoutColor } = annotation;
  // 只替换颜色，其余字段来自传入的标注形状。
  return (color === "default"
    ? annotationWithoutColor
    : {
        ...annotationWithoutColor,
        color: color,
      }) as T;
}
function moveAnnotation<T extends { id?: string; kind?: string; x?: number; y?: number; x2?: number; y2?: number }>(
  source: T,
  x: number,
  y: number,
): T {
  return source.kind === "line" || source.kind === "arrow"
    ? // 线条/箭头标注在运行时一定有端点坐标。
      {
        ...source,
        x: x,
        y: y,
        x2: source.x2! + x - source.x!,
        y2: source.y2! + y - source.y!,
      } as T
    : {
        ...source,
        x: x,
        y: y,
      } as T;
}
function annotationGeometry(source: AnnotationShapeRecord | AnnotationLineRecord): Record<string, number> {
  switch (source.kind) {
    case "rect":
    case "oval":
    case "pen":
    case "image":
      return {
        x: source.x,
        y: source.y,
        w: source.w,
        h: source.h,
        rotate: source.rotate ?? 0,
      };
    case "line":
    case "arrow":
      return {
        x: source.x,
        y: source.y,
        x2: source.x2,
        y2: source.y2,
      };
  }
}
function normalizeRotationDegrees(degrees?: unknown): number {
  if (typeof degrees != "number" || !Number.isFinite(degrees)) return 0;
  let normalized: number = ((Math.round(degrees) % 360) + 360) % 360;
  return normalized > 180 ? normalized - 360 : normalized;
}
function rotatedAnnotationBounds(
  annotation: AnnotationLike & { rotate?: unknown },
  rect: unknown,
): Rectangle {
  let degrees: number = annotationRotation(annotation);
  if (!degrees) return rect as Rectangle;
  let value: number = (degrees * Math.PI) / 180,
    [absCos, absSin]: [number, number] = [
      Math.abs(Math.cos(value)),
      Math.abs(Math.sin(value)),
    ],
    [rotatedWidth, rotatedHeight]: [number, number] = [
      (rect as Rectangle).w * absCos + (rect as Rectangle).h * absSin,
      (rect as Rectangle).w * absSin + (rect as Rectangle).h * absCos,
    ];
  return {
    x: (rect as Rectangle).x + ((rect as Rectangle).w - rotatedWidth) / 2,
    y: (rect as Rectangle).y + ((rect as Rectangle).h - rotatedHeight) / 2,
    w: rotatedWidth,
    h: rotatedHeight,
  };
}
function updateAnnotationTextStyle<T extends AnnotationMutableRecord & Partial<AnnotationRecordBase>>(
  annotation: T,
  source: AnnotationTextStyleInput,
): T {
  let value: AnnotationTextDefaults = annotationTextStyle(annotation),
    defaultStyle: AnnotationTextDefaults =
      source.kind !== undefined && source.kind !== value.kind
        ? PlatformFileContentNoteTitle1Config[source.kind]
        : value,
    state: AnnotationTextDefaults = {
      size: normalizeAnnotationFontSize(
        Number.isFinite(source.size) ? source.size : defaultStyle.size,
        defaultStyle.size,
      ),
      kind: source.kind ?? value.kind,
      bold: source.bold ?? defaultStyle.bold,
      italic: source.italic ?? defaultStyle.italic,
      color: source.color ?? defaultStyle.color,
      fill: source.fill ?? defaultStyle.fill,
    },
    {
      id: id,
      x: x,
      y: y,
      w: width,
      text: text,
      page: page,
      rotate: rotation,
      spec: designNoteSpec,
    } = annotation;
  // 按传入的标注形状返回（标题的 kind: "title1" 见 #92）。
  return {
    id: id,
    x: x,
    y: y,
    w: width,
    ...(state.kind === value.kind
      ? PlatformFileContentHandler(state.kind, annotation.maxW, annotation.maxH)
      : {}),
    text: text,
    ...annotationStyleOverrides(state),
    ...(state.kind === "note" && designNoteSpec !== undefined
      ? {
          spec: designNoteSpec,
        }
      : {}),
    ...(page !== undefined
      ? {
          page: page,
        }
      : {}),
    ...(rotation
      ? {
          rotate: rotation,
        }
      : {}),
  } as T;
}
function designPageId(item: unknown, pages?: readonly { id: string }[]): string {
  let defaultPage: string = pages?.[0]?.id ?? "";
  return (item as { page?: string }).page === undefined
    ? defaultPage
    : pages?.some((page: { id: string }): boolean => page.id === (item as { page?: string }).page)
      ? (item as { page?: string }).page!
      : defaultPage;
}
function findArtboardByName(
  artboards: readonly Artboard[],
  requestedPath: string,
  filterAmbiguousMatch?: (artboard: Artboard) => boolean,
): Artboard | "ambiguous" | null {
  let value: Artboard | undefined = artboards.find(
    (artboard: Artboard): boolean => artboard.file === requestedPath,
  );
  if (value) return value;
  let requestedName: string = artboardNameWithoutExtension(requestedPath),
    matchingArtboards: Artboard[] = artboards.filter(
      (artboard: Artboard): boolean =>
        artboardNameWithoutExtension(artboard.file) === requestedName,
    ),
    narrowedMatches: Artboard[] =
      matchingArtboards.length > 1 && filterAmbiguousMatch ? matchingArtboards.filter(filterAmbiguousMatch) : matchingArtboards;
  return narrowedMatches.length === 1
    ? narrowedMatches[0]
    : matchingArtboards.length > 0
      ? "ambiguous"
      : null;
}
function createPageId(pages: readonly CanvasPage[], randomize: boolean = false): string {
  let values: Set<string> = new Set(
    pages.map((page: CanvasPage): string => page.id),
  );
  if (randomize)
    for (;;) {
      let value: string = "page-" + Math.random().toString(36).slice(2, 8);
      if (!values.has(value)) return value;
    }
  let count: number = 1;
  for (; values.has("page-" + String(count)); ) count += 1;
  return "page-" + String(count);
}
function annotationTextFit(
  textSize: Size,
  fontSize: number,
  maxWidth: number,
  maxHeight: number,
): { k: number; wrap: boolean } {
  if (textSize.w <= 0 || textSize.h <= 0)
    return {
      k: 1,
      wrap: false,
    };
  let fitScale: number = Math.min(1, maxWidth / textSize.w, maxHeight / textSize.h),
    minimumScale: number =
      Math.min(maxFittedAnnotationFontSize, fontSize) / fontSize;
  return fitScale >= minimumScale
    ? {
        k: fitScale,
        wrap: false,
      }
    : {
        k: minimumScale,
        wrap: true,
      };
}
function annotationLineEndpoints(
  shapeKind: "rect" | "oval" | "line" | "arrow" | "pen" | "image",
  bounds: Rectangle,
  direction: { x: number; y: number },
): { x: number; y: number; x2: number; y2: number } {
  let hasExplicitSize: boolean = bounds.w > 0 || bounds.h > 0,
    [width, height]: [number, number] = hasExplicitSize
      ? [bounds.w, bounds.h]
      : PlatformFileContentRectOvalLineConfig[shapeKind],
    [xDirection, yDirection]: [number, number] = hasExplicitSize ? [direction.x, direction.y] : [1, 1],
    [startX, endX]: [number, number] =
      xDirection === 1
        ? [bounds.x, bounds.x + width]
        : [bounds.x + width, bounds.x],
    [startY, endY]: [number, number] =
      yDirection === 1
        ? [bounds.y, bounds.y + height]
        : [bounds.y + height, bounds.y];
  return {
    x: startX,
    y: startY,
    x2: endX,
    y2: endY,
  };
}
function isArtboardFile(path: string | undefined): boolean {
  return path!.endsWith(".dc.html");
}
function isDesignSystemFile(path: string | undefined): boolean {
  return path!.startsWith("ds/");
}
function parseShapeAnnotation(
  rawAnnotation: Record<string, unknown>,
  annotationId: string,
  kind: "rect" | "oval" | "line" | "arrow" | "pen" | "image",
): AnnotationShapeRecord | AnnotationLineRecord | null {
  let finiteOrFallback = (candidate: unknown, fallback: number): number =>
      typeof candidate == "number" && Number.isFinite(candidate)
        ? candidate
        : fallback,
    x: number = clampNumber(
      finiteOrFallback(rawAnnotation.x, 0),
      -maxCanvasCoordinate,
      maxCanvasCoordinate,
    ),
    y: number = clampNumber(
      finiteOrFallback(rawAnnotation.y, 0),
      -maxCanvasCoordinate,
      maxCanvasCoordinate,
    ),
    color: string = normalizeAnnotationColorName(rawAnnotation.color),
    css: AnnotationCss | undefined = normalizeAnnotationCss(rawAnnotation.css),
    rotation: number = normalizeRotationDegrees(rawAnnotation.rotate),
    supportsFlip: boolean =
      kind === "rect" || kind === "oval" || kind === "image",
    transforms: { rotate?: number; flipX?: true; flipY?: true } = {
      ...(rotation !== 0 && kind !== "line" && kind !== "arrow"
        ? {
            rotate: rotation,
          }
        : {}),
      ...(rawAnnotation.flipX === true && supportsFlip
        ? {
            flipX: true,
          }
        : {}),
      ...(rawAnnotation.flipY === true && supportsFlip
        ? {
            flipY: true,
          }
        : {}),
    },
    appearance: { color?: string; css?: AnnotationCss; page?: string } & { rotate?: number; flipX?: true; flipY?: true } = {
      ...(color !== "default"
        ? {
            color: color,
          }
        : {}),
      ...(css !== undefined
        ? {
            css: css,
          }
        : {}),
      ...(parseCanvasItemId(rawAnnotation.page) !== null
        ? {
            page: parseCanvasItemId(rawAnnotation.page)!,
          }
        : {}),
      ...transforms,
    },
    [defaultWidth, defaultHeight]: [number, number] =
      PlatformFileContentRectOvalLineConfig[kind];
  if (kind === "pen") {
    let svgPath: string | null = sanitizePenPath(rawAnnotation.d);
    return svgPath === null
      ? null
      : {
          id: annotationId,
          kind: kind,
          x: x,
          y: y,
          w: clampNumber(
            finiteOrFallback(rawAnnotation.w, defaultWidth),
            minShapeDimension,
            maxCanvasItemDimension,
          ),
          h: clampNumber(
            finiteOrFallback(rawAnnotation.h, defaultHeight),
            minShapeDimension,
            maxCanvasItemDimension,
          ),
          d: svgPath,
          ...appearance,
        };
  }
  if (kind === "image") {
    let sourceUrl: string | null = parseAnnotationImageUrl(rawAnnotation.src);
    if (sourceUrl === null) return null;
    let alt: string | undefined = PlatformFileContentSlice(rawAnnotation.alt),
      page: string | null = parseCanvasItemId(rawAnnotation.page),
      objectFit: string | undefined = css?.["object-fit"],
      crop: AnnotationCrop | undefined =
        objectFit === undefined || objectFit === "cover"
          ? parseAnnotationCrop(rawAnnotation.crop)
          : undefined,
      videoUrl: string | null = parseAnnotationVideoUrl(rawAnnotation.video);
    return {
      id: annotationId,
      kind: kind,
      x: x,
      y: y,
      w: clampNumber(
        finiteOrFallback(rawAnnotation.w, defaultWidth),
        minImageDimension,
        maxCanvasItemDimension,
      ),
      h: clampNumber(
        finiteOrFallback(rawAnnotation.h, defaultHeight),
        minImageDimension,
        maxCanvasItemDimension,
      ),
      src: sourceUrl,
      ...(videoUrl !== null
        ? {
            video: videoUrl,
          }
        : {}),
      ...(alt !== undefined
        ? {
            alt: alt,
          }
        : {}),
      ...(css !== undefined
        ? {
            css: css,
          }
        : {}),
      ...(crop !== undefined
        ? {
            crop: crop,
          }
        : {}),
      ...(page !== null
        ? {
            page: page,
          }
        : {}),
      ...transforms,
    };
  }
  if (kind === "line" || kind === "arrow") {
    let parseArrowHead = (candidate?: unknown): ArrowHead | null =>
        candidate === "none" || candidate === "open" || candidate === "filled"
          ? candidate
          : null,
      lineAnnotation: AnnotationLineRecord = {
        id: annotationId,
        kind: kind,
        x: x,
        y: y,
        x2: clampNumber(
          finiteOrFallback(rawAnnotation.x2, x + defaultWidth),
          -maxCanvasCoordinate,
          maxCanvasCoordinate,
        ),
        y2: clampNumber(
          finiteOrFallback(rawAnnotation.y2, y + defaultHeight),
          -maxCanvasCoordinate,
          maxCanvasCoordinate,
        ),
        ...appearance,
      };
    return updateAnnotationArrowHeads(lineAnnotation, {
      start: parseArrowHead(rawAnnotation.headStart) ?? "none",
      end:
        parseArrowHead(rawAnnotation.headEnd) ?? (kind === "arrow" ? "filled" : "none"),
    });
  }
  return {
    id: annotationId,
    kind: kind,
    x: x,
    y: y,
    w: clampNumber(
      finiteOrFallback(rawAnnotation.w, defaultWidth),
      minShapeDimension,
      maxCanvasItemDimension,
    ),
    h: clampNumber(
      finiteOrFallback(rawAnnotation.h, defaultHeight),
      minShapeDimension,
      maxCanvasItemDimension,
    ),
    ...appearance,
  };
}
function parseAnnotation(rawAnnotation: unknown): CanvasAnnotation | null {
  if (rawAnnotation === null || typeof rawAnnotation != "object") return null;
  // typeof 已确认是对象；字段逐个读取并校验。
  let annotation: Record<string, unknown> = rawAnnotation as Record<string, unknown>,
    id: string | null = parseCanvasItemId(annotation.id);
  if (id === null) return null;
  let kind: "rect" | "oval" | "line" | "arrow" | "pen" | "image" | null =
    typeof annotation.text == "string" && annotation.text !== ""
      ? null
      : normalizeAnnotationKind(annotation.kind);
  if (kind !== null) return parseShapeAnnotation(annotation, id, kind) as CanvasAnnotation | null;
  let finiteOrFallback = (candidate: unknown, fallback: number): number =>
      typeof candidate == "number" && Number.isFinite(candidate) ? candidate : fallback,
    isLargeLegacyText: boolean =
      annotation.kind === "text" &&
      normalizeAnnotationFontSize(
        annotation.size,
        defaultNoteFontSize,
      ) >= PlatformFileContentSMLConfig.l,
    textDefaults: AnnotationTextDefaults =
      PlatformFileContentNoteTitle1Config[
        PlatformFileContentTest(annotation.kind as string | undefined) || isLargeLegacyText ? "title1" : "note"
      ],
    text: string = normalizeAnnotationText(annotation.text),
    // 设计说明只属于便签；标题不带关联画板
    spec: DesignNoteSpec | undefined =
      textDefaults.kind === "note" ? normalizeDesignNoteSpec(annotation.spec) : undefined,
    fontSize: number = normalizeAnnotationFontSize(
      annotation.size,
      textDefaults.size,
    ),
    rotation: number = normalizeRotationDegrees(annotation.rotate);
  return {
    id: id,
    x: clampNumber(
      finiteOrFallback(annotation.x, 0),
      -maxCanvasCoordinate,
      maxCanvasCoordinate,
    ),
    y: clampNumber(
      finiteOrFallback(annotation.y, 0),
      -maxCanvasCoordinate,
      maxCanvasCoordinate,
    ),
    w: clampNumber(
      typeof annotation.w == "number" && Number.isFinite(annotation.w)
        ? annotation.w
        : textDefaults.kind === "note"
          ? PlatformFileContentL(text, fontSize)
          : defaultTextAnnotationWidth,
      minTextAnnotationWidth,
      maxTextAnnotationWidth,
    ),
    ...PlatformFileContentHandler(
      textDefaults.kind,
      annotation.maxW,
      annotation.maxH,
    ),
    text: text,
    ...annotationStyleOverrides(
      isLargeLegacyText
        ? textDefaults
        : {
            size: fontSize,
            kind: textDefaults.kind,
            bold:
              typeof annotation.bold == "boolean"
                ? annotation.bold
                : textDefaults.bold,
            italic:
              typeof annotation.italic == "boolean"
                ? annotation.italic
                : textDefaults.italic,
            color: normalizeAnnotationColorName(annotation.color),
            fill: normalizeAnnotationFillName(annotation.fill),
          },
    ),
    ...(parseCanvasItemId(annotation.page) !== null
      ? {
          page: parseCanvasItemId(annotation.page),
        }
      : {}),
    ...(rotation !== 0
      ? {
          rotate: rotation,
        }
      : {}),
    ...(spec !== undefined ? { spec } : {}),
    // 解析时已逐字段校验；标题的历史 kind 是 "title1"（#92），先落回基础记录再交给标注模型。
  } as AnnotationRecordBase as CanvasAnnotation;
}
function parseDesignPages(rawPages: unknown): CanvasPage[] {
  if (!Array.isArray(rawPages)) return [];
  let pages: CanvasPage[] = [],
    seenPageIds: Set<string> = new Set();
  for (let candidate of rawPages as unknown[]) {
    if (pages.length >= maxDesignPages()) break;
    if (candidate === null || typeof candidate != "object") continue;
    // 上面的对象判断之后按原始字段逐个校验。
    let sourcePage = candidate as { id?: unknown; name?: unknown },
      pageId: string | null = parseCanvasItemId(sourcePage.id);
    pageId === null ||
      seenPageIds.has(pageId) ||
      (seenPageIds.add(pageId),
      pages.push({
        id: pageId,
        name:
          PlatformFileContentSlice(sourcePage.name) ??
          "Page " + String(pages.length + 1),
      }));
  }
  return pages;
}
function parseArtboardSpec(spec: ArtboardSpecInput): Artboard {
  let finiteOrFallback = (candidate: unknown, fallback: number): number =>
      typeof candidate == "number" && Number.isFinite(candidate) ? candidate : fallback,
    title: string | undefined = PlatformFileContentSlice(spec.title),
    expand: unknown = spec.expand,
    print: unknown = spec.print,
    paper: unknown = spec.paper,
    pageId: string | null = parseCanvasItemId(spec.page),
    isInteractive: boolean = spec.is_interactive === true,
    isFrameless: boolean = spec.frameless === true,
    guides: ArtboardGuideRecord[] | undefined = parseArtboardGuides(spec.guides),
    radius: ArtboardRadius | undefined = normalizeArtboardRadius(spec.radius);
  const deviceChrome = parseDeviceChrome(spec.deviceChrome);
  return {
    file: spec.file,
    ...(deviceChrome && { deviceChrome }),
    x: clampNumber(
      finiteOrFallback(spec.x, 0),
      -maxCanvasCoordinate,
      maxCanvasCoordinate,
    ),
    y: clampNumber(
      finiteOrFallback(spec.y, 0),
      -maxCanvasCoordinate,
      maxCanvasCoordinate,
    ),
    w: clampNumber(
      finiteOrFallback(spec.w, defaultArtboardWidth),
      isFrameless
        ? minFramelessArtboardDimension
        : minArtboardDimension,
      maxCanvasItemDimension,
    ),
    h: clampNumber(
      finiteOrFallback(spec.h, defaultArtboardHeight),
      isFrameless
        ? minFramelessArtboardDimension
        : minArtboardDimension,
      maxCanvasItemDimension,
    ),
    ...(title !== undefined
      ? {
          title: title,
        }
      : {}),
    ...(expand === "fill"
      ? {
          expand: "fill",
        }
      : {}),
    ...(print === "flow"
      ? {
          print: "flow",
        }
      : {}),
    ...(paper === "letter" || paper === "a4"
      ? {
          paper: paper,
        }
      : {}),
    ...(pageId !== null
      ? {
          page: pageId,
        }
      : {}),
    ...(isInteractive
      ? {
          is_interactive: true,
        }
      : {}),
    ...(isFrameless
      ? {
          frameless: true,
        }
      : {}),
    ...(guides !== undefined
      ? {
          // 缺失的数值字段由 resolveArtboardGuide 补齐后再渲染。
          guides: guides as LayoutGuide[],
        }
      : {}),
    ...(radius !== undefined
      ? {
          radius: radius,
        }
      : {}),
  };
}
function artboardSpecFromProps(props?: unknown): ArtboardAppearance & { w: number; h: number; title?: string } {
  let spec: Artboard = parseArtboardSpec({
    ...(typeof props == "object" && props !== null ? props : {}),
    file: "",
  } as ArtboardSpecInput);
  return {
    w: spec.w,
    h: spec.h,
    ...(spec.title !== undefined
      ? {
          title: spec.title,
        }
      : {}),
    ...artboardAppearanceProperties(spec),
  };
}
function readEmbeddedArtboardProps(html?: unknown): { w: number; h: number } | null {
  try {
    let propsMatch: RegExpExecArray | null =
      typeof html == "string"
        ? PlatformFileContentScriptDataPropsPattern.exec(html)
        : null;
    if (!propsMatch) return null;
    let propsJson: string = (propsMatch[1] ?? propsMatch[2] ?? "")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, "&"),
      // JSON.parse 的结果按 $preview 读取，宽高逐个校验。
      preview = (JSON.parse(propsJson) as { $preview?: { width?: unknown; height?: unknown } } | null)?.$preview,
      isPositiveDimension = (candidate?: unknown): candidate is number =>
        typeof candidate == "number" && Number.isFinite(candidate) && candidate > 0,
      width = preview?.width,
      height = preview?.height;
    return isPositiveDimension(width) && isPositiveDimension(height)
      ? {
          w: width,
          h: height,
        }
      : null;
  } catch {
    return null;
  }
}
function nextArtboardPosition(items: readonly Artboard[]): { x: number; y: number } {
  if (items.length === 0)
    return {
      x: 0,
      y: 0,
    };
  let rightmostEdge: number = Math.max(
      ...items.map((artboard: Artboard): number => artboard.x + artboard.w),
    ),
    topmostEdge: number = Math.min(
      ...items.map((artboard: Artboard): number => artboard.y),
    );
  return {
    x: rightmostEdge + newArtboardGap,
    y: topmostEdge,
  };
}
function parseCanvasMetadata(
  metadataJson: string | null | undefined,
  files: Readonly<Record<string, string | undefined>>,
): CanvasMetadata {
  let availableArtboardPaths: Set<string> = new Set(Object.keys(files).filter(isArtboardFile)),
    artboards: Artboard[] = [],
    includedArtboardPaths: Set<string> = new Set(),
    metadata: RawCanvasMetadata | null = null;
  if (metadataJson) {
    try {
      // JSON.parse 的结果按 RawCanvasMetadata 的可选字段读取，每个字段单独校验。
      metadata = JSON.parse(metadataJson) as RawCanvasMetadata;
    } catch {
      metadata = null;
    }
    let rawArtboards: unknown = metadata?.artboards;
    if (Array.isArray(rawArtboards))
      for (let rawArtboard of rawArtboards as unknown[]) {
        if (!rawArtboard || typeof rawArtboard != "object") continue;
        let file: unknown = (rawArtboard as { file?: unknown }).file;
        typeof file == "string" &&
          (!availableArtboardPaths.has(file) ||
            includedArtboardPaths.has(file) ||
            // 上面的判断已确认是对象且 file 是字符串。
            (includedArtboardPaths.add(file), artboards.push(parseArtboardSpec(rawArtboard as ArtboardSpecInput))));
      }
  }
  let normalizeEmbeddedDimension = (dimension: unknown): number =>
    Math.round(
      clampNumber(
        dimension as number,
        minEmbeddedArtboardDimension,
        maxCanvasItemDimension,
      ),
    );
  for (let filePath of availableArtboardPaths) {
    if (includedArtboardPaths.has(filePath) || isDesignSystemFile(filePath)) continue;
    let embeddedProps: { w: number; h: number } | null = readEmbeddedArtboardProps(files[filePath]);
    artboards.push(
      parseArtboardSpec({
        file: filePath,
        ...nextArtboardPosition(artboards),
        ...(embeddedProps
          ? {
              w: normalizeEmbeddedDimension(embeddedProps.w),
              h: normalizeEmbeddedDimension(embeddedProps.h),
            }
          : {}),
      }),
    );
  }
  let annotations: CanvasAnnotation[] = [],
    annotationIds: Set<string> = new Set(),
    rawAnnotations: unknown = metadata?.annotations;
  if (Array.isArray(rawAnnotations))
    for (let rawAnnotation of rawAnnotations as unknown[]) {
      if (annotations.length >= maxAnnotations) break;
      let annotation: CanvasAnnotation | null = parseAnnotation(rawAnnotation);
      annotation === null ||
        annotationIds.has(annotation.id) ||
        (annotationIds.add(annotation.id), annotations.push(annotation));
    }
  let pages: CanvasPage[] = parseDesignPages(metadata?.pages),
    launch: CanvasLaunch | undefined = normalizeDesignLaunch(metadata?.launch, artboards, pages),
    pageIds: Set<string> = new Set(
      pages.map((page: CanvasPage): string => page.id),
    ),
    removeUnknownPage = <T extends { page?: string }>(item: T): T => {
      if (item.page !== undefined && !pageIds.has(item.page)) {
        let { page: _unknownPage, ...itemWithoutPage } = item;
        // 去掉 page 后仍是同一标注/画板形状。
        return itemWithoutPage as T;
      }
      return item;
    },
    isMigrated: boolean = metadata?.migrated === true,
    cover: string | undefined = validCoverArtboard(metadata?.cover, artboards);
  const deviceChrome = parseDeviceChrome(metadata?.deviceChrome);
  return {
    artboards: artboards.map(removeUnknownPage),
    ...(deviceChrome && { deviceChrome }),
    ...(annotations.length > 0
      ? {
          annotations: pruneDesignNoteBoards<CanvasAnnotation>(
            annotations.map(removeUnknownPage),
            new Set(artboards.map((artboard: Artboard): string => artboard.file)),
          ),
        }
      : {}),
    ...(launch !== undefined
      ? {
          launch: launch,
        }
      : {}),
    ...(pages.length > 0
      ? {
          pages: pages,
        }
      : {}),
    ...(cover !== undefined
      ? {
          cover: cover,
        }
      : {}),
    ...(isMigrated
      ? {
          // 条件内已确认是 true。
          migrated: isMigrated as true,
        }
      : {}),
  };
}
function serializeCanvasMetadata(metadata: CanvasMetadataInput): string {
  let pages: CanvasPage[] = parseDesignPages(metadata.pages),
    launch: CanvasLaunch | undefined = normalizeDesignLaunch(
      metadata.launch,
      metadata.artboards,
      pages,
    ),
    cover: string | undefined = validCoverArtboard(metadata.cover, metadata.artboards),
    // 写出时去掉指向已删除画板的关联，内存里保留，撤销删除画板时关联随之回来
    annotations: CanvasAnnotation[] = pruneDesignNoteBoards(
      (metadata.annotations ?? [])
        .map((rawAnnotation: unknown): CanvasAnnotation | null => parseAnnotation(rawAnnotation))
        .filter((annotation): annotation is CanvasAnnotation => annotation !== null)
        .slice(0, maxAnnotations),
      new Set(metadata.artboards.map((artboard: ArtboardSpecInput): string => artboard.file)),
    );
  return JSON.stringify(
    {
      deviceChrome: parseDeviceChrome(metadata.deviceChrome),
      artboards: metadata.artboards.map(
        (rawArtboard: ArtboardSpecInput): Artboard => parseArtboardSpec(rawArtboard),
      ),
      ...(annotations.length > 0
        ? {
            annotations: annotations,
          }
        : {}),
      ...(launch !== undefined
        ? {
            launch: launch,
          }
        : {}),
      ...(pages.length > 0
        ? {
            pages: pages,
          }
        : {}),
      ...(cover !== undefined
        ? {
            cover: cover,
          }
        : {}),
      ...(metadata.migrated === true
        ? {
            migrated: true,
          }
        : {}),
    },
    null,
    2,
  );
}
function artboardStackOrder(orderedPaths: readonly string[], artboards: readonly { file: string }[]): { spec: Artboard; z: number }[] {
  let entries: Map<string, number> = new Map(
      artboards.map(
        (artboard: { file: string }, artboardIndex: number): [string, number] => [
          artboard.file,
          artboardIndex,
        ],
      ),
    ),
    value: string[] = orderedPaths.filter(
      (filePath: string): boolean => entries.has(filePath),
    ),
    values: Set<string> = new Set(value),
    unlistedPaths: string[] = artboards
      .map((artboard: { file: string }): string => artboard.file)
      .filter((filePath: string): boolean => !values.has(filePath));
  return [...value, ...unlistedPaths].map(
    (filePath: string): { spec: Artboard; z: number } => ({
      // filter 已确认路径存在于 entries；清单里的画板字段齐全。
      spec: artboards[entries.get(filePath)!] as Artboard,
      z: entries.get(filePath)!,
    }),
  );
}
function reorderArtboardsOnPages(
  artboards: readonly { file: string }[],
  selectedPaths: ReadonlySet<string>,
  direction: "front" | "back",
  pages?: readonly { id: string }[],
): { file: string }[] | null {
  let items: { file: string }[] = [...artboards],
    values: Set<string> = new Set(
      artboards
        .filter((artboard: { file: string }): boolean => selectedPaths.has(artboard.file))
        .map((artboard: { file: string }): string => designPageId(artboard, pages)),
    );
  for (let pageId of values) {
    let pageIndices: number[] = artboards.flatMap(
        (artboard: { file: string }, artboardIndex: number): number[] =>
          designPageId(artboard, pages) === pageId ? [artboardIndex] : [],
      ),
      selectedIndices: number[] = pageIndices.filter(
        (artboardIndex: number): boolean => selectedPaths.has(artboards[artboardIndex].file),
      ),
      otherIndices: number[] = pageIndices.filter(
        (artboardIndex: number): boolean => !selectedPaths.has(artboards[artboardIndex].file),
      ),
      reorderedIndices: number[] =
        direction === "front" ? [...otherIndices, ...selectedIndices] : [...selectedIndices, ...otherIndices];
    pageIndices.forEach(
      (artboardIndex: number, orderIndex: number) =>
        (items[artboardIndex] = artboards[reorderedIndices[orderIndex]]),
    );
  }
  return items.every(
    (artboard: { file: string }, artboardIndex: number): boolean =>
      artboard === artboards[artboardIndex],
  )
    ? null
    : items;
}
function uniqueArtboardFile(
  files: Readonly<Record<string, unknown>>,
  prefix: string = "Artboard",
  randomize: boolean = false,
): string {
  let values: Set<string> = new Set(
    Object.keys(files)
      .filter(isArtboardFile)
      .map((filePath: string): string => filePath.replace(/\.dc\.html$/, "")),
  );
  if (randomize)
    for (;;) {
      let value: string =
        prefix + "-" + Math.random().toString(36).slice(2, 6);
      if (!values.has(value)) return value + ".dc.html";
    }
  if (!values.has(prefix)) return prefix + ".dc.html";
  let count: number = 2;
  for (; values.has(prefix + String(count)); ) count += 1;
  return prefix + String(count) + ".dc.html";
}
function nextArtboardTitle(artboards: readonly ArtboardDisplay[]): string {
  let index: number = 0;
  for (let value of artboards) {
    let defaultTitleMatch: RegExpExecArray | null = /^Artboard(?: ?(\d{1,9}))?$/.exec(
      artboardDisplayName(value),
    );
    defaultTitleMatch && (index = Math.max(index, defaultTitleMatch[1] ? Number(defaultTitleMatch[1]) : 1));
  }
  return "Artboard " + String(index + 1);
}
function uniqueElementArtboardTitle(
  requestedTitle: string,
  artboards: readonly ArtboardDisplay[],
): string {
  let value: string = (
      requestedTitle.trim() === ""
        ? "Element"
        : requestedTitle
            .trim()
            .replace(
              /^./,
              (letter: string): string => letter.toUpperCase(),
            )
    ).slice(0, maxCanvasLabelChars - 10),
    values: Set<string> = new Set(artboards.map(artboardDisplayName));
  if (!values.has(value)) return value;
  let count: number = 2;
  for (; values.has(value + " (" + String(count) + ")"); ) count += 1;
  return value + " (" + String(count) + ")";
}
function duplicateArtboardTitle(
  title: string,
  artboards: readonly ArtboardDisplay[],
): string {
  let baseTitle: string = title
      .replace(/ copy(?: \d{1,9})?$/, "")
      .slice(0, maxCanvasLabelChars - 10),
    titles: Set<string> = new Set(artboards.map(artboardDisplayName));
  if (!titles.has(baseTitle + " copy")) return baseTitle + " copy";
  let suffix: number = 2;
  for (; titles.has(baseTitle + " copy " + String(suffix)); ) suffix += 1;
  return baseTitle + " copy " + String(suffix);
}
function createAnnotationId(
  annotations: readonly { id: string }[],
  randomize: boolean = false,
  prefix: string = "note",
): string {
  let values: Set<string> = new Set(
    annotations.map((annotation: { id: string }): string => annotation.id),
  );
  if (randomize)
    for (;;) {
      let value: string =
        prefix + "-" + Math.random().toString(36).slice(2, 8);
      if (!values.has(value)) return value;
    }
  let count: number = 1;
  for (; values.has(prefix + "-" + String(count)); ) count += 1;
  return prefix + "-" + String(count);
}
function blankDcDocument(): string {
  return [
    "<!doctype html>",
    "<html>",
    '<head><meta charset="utf-8"><script src="./support.js"><\/script></head>',
    "<body>",
    "<x-dc>",
    "  <helmet>",
    "    <style>",
    "      html, body { margin: 0; height: 100%; }",
    "      body { background: #ffffff; }",
    "    </style>",
    "  </helmet>",
    '  <section class="stage" style="width:100%;height:100vh"></section>',
    "</x-dc>",
    "</body>",
    "</html>",
    "",
  ].join(`
`);
}
function replaceDesignArtboards<T extends { artboards: readonly unknown[] }>(
  metadata: T,
  artboards: readonly unknown[],
): T {
  // artboards 是调用方给出的画板清单，其余字段原样保留。
  return {
    ...metadata,
    artboards: artboards,
  } as T;
}
function designArtboardsMatchFiles(
  metadata: { artboards: readonly { file: string }[] },
  files: Readonly<Record<string, unknown>>,
): boolean {
  let value: string[] = metadata.artboards
      .map((artboard: { file: string }): string => artboard.file)
      .sort(),
    actualPaths: string[] = Object.keys(files)
      .filter(
        (filePath: string): boolean =>
          isArtboardFile(filePath) &&
          (!isDesignSystemFile(filePath) || value.includes(filePath)),
      )
      .sort();
  return (
    actualPaths.length === value.length &&
    actualPaths.every(
      (filePath: string, fileIndex: number): boolean =>
        filePath === value[fileIndex],
    )
  );
}
function designPageContents<T extends { artboards: readonly unknown[]; annotations?: readonly unknown[]; pages?: readonly { id: string }[] }>(
  metadata: T,
  pageId: string,
): T & { artboards: Artboard[]; annotations?: CanvasAnnotation[] } {
  let callback = (item: unknown): boolean =>
      designPageId(item, metadata.pages) === pageId,
    value = (metadata.annotations ?? []).filter(callback);
  return {
    ...metadata,
    // 页面内容来自已解析的清单，画板字段齐全。
    artboards: metadata.artboards.filter(callback) as Artboard[],
    ...(metadata.annotations !== undefined
      ? {
          annotations: value as CanvasAnnotation[],
        }
      : {}),
  };
}
function replaceDesignPageContents<T extends { artboards: readonly unknown[]; annotations?: readonly unknown[]; pages?: readonly { id: string }[]; launch?: unknown }>(
  manifest: T,
  pageId: string,
  replacement: T,
): T {
  let isOnPage = (item: unknown): boolean =>
      designPageId(item, manifest.pages) === pageId,
    assignPage = (item: unknown): unknown =>
      (item as { page?: string }).page === undefined && pageId !== (manifest.pages?.[0]?.id ?? "")
        ? {
            ...(item as Record<string, unknown>),
            page: pageId,
          }
        : item,
    artboards: unknown[] = [
      ...manifest.artboards.filter(
        (artboard): boolean => !isOnPage(artboard),
      ),
      ...replacement.artboards.map(assignPage),
    ],
    nextManifest = {
      ...manifest,
      artboards: artboards,
    };
  if ("annotations" in replacement) {
    let annotations: unknown[] = [
      ...(manifest.annotations ?? []).filter(
        (annotation): boolean => !isOnPage(annotation),
      ),
      ...(replacement.annotations ?? []).map(assignPage),
    ];
    annotations.length > 0
      ? (nextManifest.annotations = annotations)
      : delete nextManifest.annotations;
  }
  "launch" in replacement &&
    (replacement.launch !== undefined
      ? (nextManifest.launch = replacement.launch)
      : delete nextManifest.launch);
  return nextManifest as T;
}
function isSupportedProjectAsset(filePath: string | undefined): boolean {
  return (
    PlatformFileContentWebpAvifPattern.test(filePath) ||
    (PlatformFileContentJsonPattern.test(filePath!) &&
      !PlatformFileContentNodeModulesPattern.test(filePath!))
  );
}
function isSafeProjectPath(path: unknown): path is string {
  return (
    typeof path == "string" &&
    path.length > 0 &&
    path.length <= maxProjectPathChars &&
    !path.includes("..") &&
    path
      .split("/")
      .every(
        (segment: string): boolean =>
          PlatformFileContentAZaZAZaZPattern.test(segment) &&
          !reservedProjectSegmentPattern.test(segment),
      )
  );
}
function isProjectTextFilePath(path: unknown): boolean {
  return (
    isSafeProjectPath(path) &&
    PlatformFileContentJsonPattern.test(path) &&
    !PlatformFileContentNodeModulesPattern.test(path)
  );
}
function isTypeDeclarationPath(path: unknown): boolean {
  return isSafeProjectPath(path) && declarationPathPattern.test(path);
}
function isFullProjectPath(path: unknown): boolean {
  return isSafeProjectPath(path) && path.startsWith(ProjectValue);
}
function hashProjectFileKey(filePath: string): string {
  let hash: bigint = 0x6c62272e07bb014262b821756295c58dn,
    fnvPrime: bigint = 0x0000000001000000000000000000013bn,
    hashMask: bigint = (1n << 128n) - 1n;
  for (let byte of PlatformFileContentTextEncoder.encode(filePath))
    hash = ((hash ^ BigInt(byte)) * fnvPrime) & hashMask;
  return hash.toString(16).padStart(32, "0");
}
function encodeStorePathSegment(segment: string | undefined): string {
  let text: string = "";
  for (let value of PlatformFileContentTextEncoder.encode(segment!)) {
    let character: string = String.fromCharCode(value);
    text +=
      value < 128 && PlatformFileContentAZaZPattern.test(character)
        ? character
        : "~" + value.toString(16).padStart(2, "0");
  }
  (text === "." || text === "..") && (text = text.replaceAll(".", "~2e"));
  return text.length > 150 ? "h~" + hashProjectFileKey(segment!) : text;
}
/** 画板文件在作品存储中的路径：`boards/<编码后的文件名>`。 */
function artboardStorePath(file: string): string {
  return BoardsValue + "/" + encodeStorePathSegment(file);
}
function artboardDocument(spec: Artboard, html: string): Record<string, JsonValue> {
  let boardDocument: Record<string, JsonValue> = {
    path: spec.file,
  };
  for (let value of PlatformFileContentXYWValues)
    spec[value] !== undefined && (boardDocument[value] = spec[value] as JsonValue);
  boardDocument.html = html;
  return boardDocument;
}
function annotationDocument(annotation: object): Record<string, JsonValue> {
  let noteDocument: Record<string, JsonValue> = {};
  for (let [value, fieldValue] of Object.entries(annotation as Record<string, unknown>))
    value !== "id" && fieldValue !== undefined && (noteDocument[value] = fieldValue as JsonValue);
  return noteDocument;
}
function projectFileDocument(path: string, data: string): { path: string; kind: string; data: string } {
  return {
    path: path,
    kind: PlatformFileContentWebpAvifPattern.test(path) ? "image" : "text",
    data: data,
  };
}
function canvasMetaDocument(
  title: string | undefined,
  manifest: { artboards: readonly { file: string }[]; pages?: unknown; launch?: unknown; cover?: unknown; migrated?: unknown },
  boardOrder?: readonly string[],
): Record<string, unknown> {
  let state: Record<string, unknown> = {
    v: 2,
    title: title,
    boardOrder:
      boardOrder ??
      manifest.artboards.map((artboard: { file: string }): string => artboard.file),
  };
  manifest.pages !== undefined && (state.pages = manifest.pages);
  manifest.launch !== undefined && (state.launch = manifest.launch);
  manifest.cover !== undefined && (state.cover = manifest.cover);
  manifest.migrated === true && (state.migrated = true);
  return state;
}
function designSourceDocument(
  url: string,
  projectId: string,
  exportedAt: string,
): { v: 1; app: string; url: string; projectId: string; exportedAt: string } {
  return {
    v: 1,
    app: ClaudeDesignValue,
    url: url,
    projectId: projectId,
    exportedAt: exportedAt,
  };
}
function designSourceRefusal(candidate: unknown): string | undefined {
  if (typeof candidate != "object" || candidate === null || Array.isArray(candidate))
    return "not an object";
  // 上面的对象判断之后按原始字段逐个校验。
  let value = candidate as { v?: unknown; app?: unknown; url?: unknown; projectId?: unknown; exportedAt?: unknown };
  if (value.v !== 1) return "v is not 1";
  if (value.app !== ClaudeDesignValue)
    return "app is not " + ClaudeDesignValue;
  if (typeof value.url != "string") return "url is not a string";
  if (value.url.length > maxSourceUrlChars)
    return (
      "url is over " + String(maxSourceUrlChars) + " characters"
    );
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(value.url);
  } catch {
    return "url is not an absolute URL";
  }
  if (parsedUrl.protocol !== "https:") return "url is not https";
  if (parsedUrl.username !== "" || parsedUrl.password !== "")
    return "url carries credentials";
  if (parsedUrl.href !== parsedUrl.origin + parsedUrl.pathname)
    return "url carries a query or fragment";
  if (parsedUrl.href !== value.url)
    return "url is not in canonical form (" + parsedUrl.href + ")";
  if (
    typeof value.projectId != "string" ||
    !sourceProjectIdPattern.test(value.projectId)
  )
    return "projectId is not 1\u201364 of A-Z a-z 0-9 _ -";
  if (parsedUrl.pathname !== DesignPValue + value.projectId)
    return "url is not <origin>" + DesignPValue + "<projectId>";
  if (
    typeof value.exportedAt != "string" ||
    !zonedDateTimePattern.test(value.exportedAt) ||
    !Number.isFinite(Date.parse(value.exportedAt))
  )
    return "exportedAt is not an ISO-8601 date-time with a zone";
}
function parseDesignSource(candidate: unknown): { v: 1; app: string; url: string; projectId: string; exportedAt: string } | undefined {
  if (designSourceRefusal(candidate) !== undefined) return;
  // designSourceRefusal 已逐字段校验。
  let value = candidate as { url: string; projectId: string; exportedAt: string };
  return designSourceDocument(value.url, value.projectId, value.exportedAt);
}
function parseDesignContent(
  rawContent: unknown,
  maxFileBytes: number = defaultDocumentFileBytes,
  allowLongPaths: boolean = false,
): { files: Record<string, string> } {
  // typeof/对象判断之后按原始字段逐个校验。
  let value = (typeof rawContent == "object" && rawContent !== null ? rawContent : {}) as { files?: unknown },
    rawFiles = (typeof value.files == "object" && value.files !== null ? value.files : {}) as Record<string, unknown>,
    items: [string, string][] = [];
  for (let filePath in rawFiles) {
    if (items.length >= PlatformFileContentFilesValue) break;
    if (
      !Object.hasOwn(rawFiles, filePath) ||
      filePath.length === 0 ||
      filePath.startsWith("/") ||
      filePath.includes("\\") ||
      (!allowLongPaths &&
        (filePath.length > maxEmbeddedFilePathChars ||
          filePath.includes("..")))
    )
      continue;
    let fileContent: unknown = rawFiles[filePath];
    typeof fileContent == "string" &&
      (designContentEncoder.encode(fileContent).length > maxFileBytes ||
        items.push([filePath, fileContent]));
  }
  return {
    files: Object.fromEntries(items),
  };
}
function getDocumentFileCap(document: object): number {
  return "maxFileBytes" in document && typeof document.maxFileBytes == "number"
    ? document.maxFileBytes
    : "loadState" in document
      ? maxSyncedFileBytes
      : defaultDocumentFileBytes;
}
function createDesignDocumentStore(storeOptions: Record<string, unknown> = {}): unknown {
  return createDocumentStore({
    parseContent: parseDesignContent,
    initialContent: {
      files: {},
    },
    defaultTitle: "Design",
    ...storeOptions,
  });
}
function primaryDesignFile(content: { files: Record<string, string> }): string | null {
  let value: string[] = Object.keys(content.files).sort();
  return value.includes("Main.dc.html")
    ? "Main.dc.html"
    : (value.find(
        (filePath: string): boolean => filePath.endsWith(".dc.html"),
      ) ??
        value[0] ??
        null);
}
function fileCapFailureMessage(error: unknown): string | undefined {
  let value: RegExpExecArray | null = PlatformFileContentOverPerFilePattern.exec(
    error instanceof Error
      ? error.message
      : typeof error == "string"
        ? error
        : "",
  );
  return value
    ? "Not kept: that change would make it larger than " +
        value[1] +
        " MiB (" +
        value[2] +
        ")."
    : undefined;
}
function createDocumentKvAdapter(
  document: DesignDocumentSeam,
  maxFileBytes: number = defaultDocumentFileBytes,
  oversizedFileExplanation: string = "it would be dropped at the next load",
): KvClient {
  let filePathForKey = (key: string): string | null =>
    key.startsWith(FileValue) ? key.slice(FileValue.length) : null;
  return {
    get(key: string): Promise<string | null> {
      let value: string | null = filePathForKey(key);
      if (value === null) return Promise.resolve(null);
      let fileContent: string | undefined = document.content().files[value];
      return Promise.resolve(fileContent === undefined ? null : fileContent);
    },
    set(key: string, fileContent: string, updateOptions?: unknown): Promise<unknown> {
      let value: string | null = filePathForKey(key);
      if (value === null)
        return Promise.reject(
          new Error("only file/ keys exist in the document seam: " + key),
        );
      if (documentKvEncoder.encode(fileContent).length > maxFileBytes)
        return Promise.reject(
          new Error(
            "file is over the " +
              String(maxFileBytes / (1024 * 1024)) +
              " MiB per-file cap \u2014 " +
              oversizedFileExplanation,
          ),
        );
      let files: Record<string, string> = document.content().files;
      return !Object.hasOwn(files, value) &&
        Object.keys(files).length >= PlatformFileContentFilesValue
        ? Promise.reject(
            new Error(
              "file limit reached (" +
                String(PlatformFileContentFilesValue) +
                ") \u2014 delete something first",
            ),
          )
        : (document.updateContent(
            (content: DesignDocumentContent): DesignDocumentContent => ({
              files: {
                ...content.files,
                [value]: fileContent,
              },
            }),
            updateOptions,
          ),
          Promise.resolve());
    },
    list(prefix: string): Promise<string[]> {
      let value: string[] = Object.keys(document.content().files).sort();
      return Promise.resolve(
        value
          .map((filePath: string): string => FileValue + filePath)
          .filter((key: string): boolean => key.startsWith(prefix)),
      );
    },
    delete(key: string): Promise<boolean> {
      let value: string | null = filePathForKey(key);
      if (value === null) return Promise.resolve(false);
      let hadFile: boolean = Object.hasOwn(document.content().files, value);
      hadFile &&
        document.updateContent((content: DesignDocumentContent): DesignDocumentContent => {
          let state: Record<string, string> = {
            ...content.files,
          };
          delete state[value];
          return {
            files: state,
          };
        });
      return Promise.resolve(hadFile);
    },
  };
}
function setKvClient(client: KvClient): void {
  PlatformFileContentAlias = client;
}
function getKvClient(): KvClientFull {
  if (!PlatformFileContentAlias)
    throw new Error(
      "kv client not initialized \u2014 call setKvClient() before mounting",
    );
  // 初始化后调用 list/delete 的路径都要求客户端具备这两个方法。
  return PlatformFileContentAlias as KvClientFull;
}
function stripAppifactPathPrefix(path: string): string {
  return path.startsWith(AppifactValue)
    ? path.slice(AppifactValue.length)
    : path;
}
function registerAssetUrl(filePath: string, assetUrl: string): void {
  assetUrlByFilePath.set(filePath, assetUrl);
}
function registerImageFileUrls(files: Record<string, string>): void {
  for (let [value, base64Content] of Object.entries(files))
    imageFilePathPattern.test(value) &&
      assetUrlByFilePath.set(
        value,
        "data:" + imageFileMimeType(value) + ";base64," + base64Content,
      );
}
function imageFileMimeType(filePath: string): string {
  let value: string = filePath.slice(filePath.lastIndexOf(".") + 1).toLowerCase();
  return (
    (
      {
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        gif: "image/gif",
        webp: "image/webp",
        avif: "image/avif",
        bmp: "image/bmp",
        svg: "image/svg+xml",
      } as Record<string, string>
    )[value] ?? "application/octet-stream"
  );
}
function previewMessageOrigin(): { origin: string } {
  return {
    origin: currentHttpOrigin(),
  };
}
function currentHttpOrigin(): string {
  if (typeof location === "undefined") return "null";
  // globalThis 在宿主全局上可能带 origin（DOM 的 window.origin）。
  let value: string = (globalThis as { origin?: string }).origin ?? location.origin;
  // Codex 的同源 srcdoc 消息保留宿主 scheme，不能将它折成 opaque origin。
  return /^(?:https?|codex-sandbox):\/\//i.test(value) ? value : "null";
}
function resolveProjectAssetUrl(
  project?: unknown,
  path?: string,
  _assetOptions: Record<string, unknown> = {},
): string {
  return (
    assetUrlByFilePath.get(stripAppifactPathPrefix(path!)) ??
    `./${stripAppifactPathPrefix(path!)}`
  );
}
function probePreviewRuntime(port: MessagePort, probeOptions?: { attempts?: number; timeoutMs?: number }): Promise<"alive" | "dead"> {
  let attempts: number = probeOptions?.attempts ?? 1,
    timeoutMs: number = probeOptions?.timeoutMs ?? 400;
  return new Promise((resolve): void => {
    let pendingPingIds: Set<string> = new Set(),
      attemptCount: number = 0,
      probeTimer: ReturnType<typeof setTimeout>,
      receivePong = (message: MessageEvent): void => {
        let data: unknown = message.data;
        data == null ||
          typeof data != "object" ||
          (typeof (data as { __om_pong?: unknown }).__om_pong == "string" &&
            pendingPingIds.has((data as { __om_pong: string }).__om_pong) &&
            finishProbe("alive"));
      },
      finishProbe = (outcome: "alive" | "dead"): void => {
        clearTimeout(probeTimer);
        port.removeEventListener("message", receivePong);
        resolve(outcome);
      },
      sendPing = (): void => {
        attemptCount += 1;
        let pingId: string = crypto.randomUUID();
        pendingPingIds.add(pingId);
        try {
          port.postMessage({
            __om_ping: pingId,
          });
        } catch {
          finishProbe("dead");
          return;
        }
        probeTimer = setTimeout((): void => {
          attemptCount < attempts ? sendPing() : finishProbe("dead");
        }, timeoutMs);
      };
    port.addEventListener("message", receivePong);
    port.start();
    sendPing();
  });
}
function hasRoomCapability(): boolean {
  // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
  let claude: DesignHost | undefined = (globalThis as { designHost?: DesignHost }).designHost;
  return (
    typeof claude?.use == "function" ||
    typeof claude?.room?.presence == "function"
  );
}
async function requestRoomCapability(): Promise<RoomCapability | null> {
  // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
  let claude: DesignHost | undefined = (globalThis as { designHost?: DesignHost }).designHost;
  try {
    if (typeof claude?.use == "function") {
      let value: HostLoadedCapability = await requestHostCapability("room");
      // 能力对象存在时按 RoomCapability 的可选方法读取。
      return typeof value == "object" && value !== null ? (value as RoomCapability) : null;
    }
  } catch {
    return null;
  }
  return typeof claude?.room?.presence == "function" ? claude.room : null;
}
function roomErrorCode(error?: unknown): string {
  let value: unknown =
    typeof error == "object" && error !== null ? (error as { code?: unknown }).code : "";
  return typeof value == "string" ? value : "";
}
async function publishRoomPresence(presence?: Record<string, unknown>): Promise<"ok" | "retry" | "off"> {
  let value: RoomCapability | null = await requestRoomCapability();
  if (typeof value?.presence != "function") return "off";
  try {
    await value.presence.call(value, presence);
    return "ok";
  } catch (presenceError: unknown) {
    let errorCode: string = roomErrorCode(presenceError);
    return errorCode === "upstream_error"
      ? "retry"
      : (errorCode === "invalid_argument" &&
          console.warn("appifact room: rejected presence patch", presenceError),
        "off");
  }
}
function cachedRoomCapability(): Promise<RoomCapability | null> {
  // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
  let claude: DesignHost | undefined = (globalThis as { designHost?: DesignHost }).designHost;
  (requestRoomCapabilityValue === undefined ||
    roomCapabilityHost !== claude) &&
    ((roomCapabilityHost = claude),
    (requestRoomCapabilityValue = requestRoomCapability()));
  // 上面的赋值保证已经存在 Promise。
  return requestRoomCapabilityValue!;
}
function normalizeRoomPeers(peers?: unknown): readonly RoomPeer[] {
  if (!Array.isArray(peers)) return PlatformFileContentFreezeValue;
  let items: RoomPeer[] = [];
  for (let value of peers as unknown[]) {
    if (typeof value != "object" || value === null) continue;
    // 上面的对象判断之后按原始字段逐个校验。
    let peerRecord = value as {
      peer?: unknown;
      by?: unknown;
      isMe?: unknown;
      sameTab?: unknown;
      presence?: unknown;
      updatedAt?: unknown;
    };
    typeof peerRecord.peer == "string" &&
      items.push({
        peer: peerRecord.peer,
        by:
          typeof peerRecord.by == "string" && peerRecord.by !== "" ? peerRecord.by : null,
        isMe: peerRecord.isMe === true,
        sameTab: peerRecord.sameTab === true,
        presence:
          typeof peerRecord.presence == "object" && peerRecord.presence !== null
            ? (peerRecord.presence as Record<string, unknown>)
            : {},
        updatedAt: typeof peerRecord.updatedAt == "number" ? peerRecord.updatedAt : 0,
      });
  }
  return items;
}
function subscribeRoomPeers(): void {
  roomPeerSubscriptionStarted ||
    ((roomPeerSubscriptionStarted = true),
    cachedRoomCapability().then((room): void => {
      if (
        !(typeof room?.onPeers != "function" || !roomPeerSubscriptionStarted)
      )
        try {
          // 上面的判断已确认 room 与 onPeers 都存在。
          let value: unknown = room!.onPeers!.call(
            room!,
            (update: { peers?: unknown }): void => {
              PlatformFileContentFreezeValueAlias = normalizeRoomPeers(
                update.peers,
              );
              for (let listener of [
                ...roomPeerListeners,
              ])
                listener();
            },
            (): void => {
              PlatformFileContentFreezeValueAlias =
                PlatformFileContentFreezeValue;
              for (let listener of [
                ...roomPeerListeners,
              ])
                listener();
            },
          );
          typeof value == "function" &&
            // typeof 已确认是可调用的取消函数。
            (PlatformFileContentCurrentState = value as () => void);
        } catch {}
    }));
}
function resetRoomPeers(): void {
  PlatformFileContentCurrentState?.();
  PlatformFileContentCurrentState = null;
  roomPeerSubscriptionStarted = false;
  PlatformFileContentFreezeValueAlias = PlatformFileContentFreezeValue;
  roomPeerListeners.clear();
}
function hasInvalidEmbedContext(): boolean {
  return (
    typeof window !== "undefined" &&
    window["__appifactEmbed"] !== undefined &&
    getEmbedContext() === null
  );
}
function getEmbedContext(): EmbedContext | null {
  if (cachedEmbedContext !== undefined)
    return cachedEmbedContext;
  let value: EmbedBridge | undefined =
      typeof window === "undefined"
        ? undefined
        : (window["__appifactEmbed"] as EmbedBridge | undefined),
    embedRecord: EmbedBridge | null =
      typeof value == "object" && value !== null ? value : null,
    storePrefix: string | null =
      embedRecord !== null &&
      typeof embedRecord.storePrefix == "string" &&
      embedStorePrefixPattern.test(embedRecord.storePrefix)
        ? embedRecord.storePrefix
        : null,
    memoryScope: string | null =
      embedRecord !== null &&
      typeof embedRecord.memoryScope == "string" &&
      embedMemoryScopePattern.test(embedRecord.memoryScope)
        ? embedRecord.memoryScope
        : null;
  cachedEmbedContext =
    storePrefix !== null && memoryScope !== null
      ? {
          storePrefix: storePrefix,
          memoryScope: memoryScope,
        }
      : null;
  return cachedEmbedContext;
}
function trackEmbeddedWrite(writePromise: Promise<unknown>): Promise<unknown> {
  !embeddedWritesTracked ||
    embeddedEditorFrozen ||
    (pendingEmbeddedWrites.add(writePromise),
    writePromise.then(
      (writeSucceeded: unknown): void => {
        pendingEmbeddedWrites.delete(writePromise);
        embeddedFreezeRequested &&
          writeSucceeded === false &&
          (embeddedWriteFailed = true);
      },
      (): void => {
        pendingEmbeddedWrites.delete(writePromise);
        embeddedFreezeRequested && (embeddedWriteFailed = true);
      },
    ));
  return writePromise;
}
function isEmbedFrozen(): boolean {
  return embeddedEditorFrozen;
}
async function awaitEmbeddedWrites(deadline: number): Promise<boolean> {
  for (; pendingEmbeddedWrites.size > 0; ) {
    let value: number = deadline - Date.now();
    if (value <= 0) return false;
    let timeout: ReturnType<typeof setTimeout>;
    await Promise.race([
      Promise.allSettled([...pendingEmbeddedWrites]),
      new Promise(
        (resolve) => (timeout = setTimeout(resolve, value)),
      ),
    ]);
    clearTimeout(timeout!);
  }
  return true;
}
function setEmbedSettler(settle: (() => void | Promise<void>) | null): void {
  embeddedEditorSettler = settle;
}
function setEmbedPresenceListener(notify: (() => void) | null): void {
  embeddedPresenceListener = notify;
}
function setEmbedSilencer(silence: (() => void) | null): void {
  embeddedEditorSilencer = silence;
}
function silenceEmbeddedEditor(): void {
  let value: (() => void) | null = embeddedEditorSilencer;
  embeddedEditorSilencer = null;
  try {
    value?.();
  } catch (silenceError: unknown) {
    console.error("design: silencing the editor failed", silenceError);
  }
}
function dispatchDesignReady(): void {
  try {
    window.frameElement?.dispatchEvent(new Event("designready"));
  } catch {}
}
function installEmbeddedLifecycle(document: EmbeddedDocument): void {
  // 只有存在有效嵌入上下文时才会安装生命周期，此时宿主已注入 __appifactEmbed。
  let __appifactEmbed: EmbedBridge = (window["__appifactEmbed"] as EmbedBridge),
    flag: boolean = false;
  embeddedWritesTracked = true;
  embeddedEditorFrozen =
    embeddedFreezeRequested =
    embeddedWriteFailed =
      false;
  __appifactEmbed.setPresence = (presence?: Record<string, unknown>): void => {
    __appifactEmbed.presence = presence;
    embeddedPresenceListener?.();
  };
  let value: string | null = null,
    callback = (): void => {
      if (
        value === null ||
        flag ||
        document.readOnly() ||
        document.loadState?.() !== "live"
      )
        return;
      let requestedTitle: string = value;
      value = null;
      document.title() !== requestedTitle && document.setTitle(requestedTitle);
    },
    unsubscribeLoad: (() => void) | undefined = document.subscribeLoad?.(callback);
  __appifactEmbed.setTitle = (title?: unknown): void => {
    typeof title == "string" && ((value = title), callback());
  };
  __appifactEmbed.dispose = (): void => {
    flag ||
      ((flag = true),
      (embeddedEditorFrozen = true),
      unsubscribeLoad?.(),
      silenceEmbeddedEditor(),
      document.dispose?.(),
      resetRoomPeers());
  };
  let settleEditor = async (): Promise<void> => {
    try {
      await embeddedEditorSettler?.();
    } catch {}
  };
  __appifactEmbed.settle = async (): Promise<boolean> => {
    let deadline: number = Date.now() + embeddedSettleTimeoutMs;
    embeddedFreezeRequested = true;
    let hadPendingWrites: boolean = pendingEmbeddedWrites.size > 0;
    silenceEmbeddedEditor();
    await settleEditor();
    let didSettleWrites: boolean = true;
    (hadPendingWrites || pendingEmbeddedWrites.size > 0) &&
      ((didSettleWrites = await awaitEmbeddedWrites(
        deadline - embeddedFlushBufferMs,
      )),
      await settleEditor());
    let didSettle = (): boolean => didSettleWrites && !embeddedWriteFailed;
    return new Promise((resolve): void => {
      let isSyncIdle = (): boolean => {
        let syncDetail = document.syncDetail?.();
        return (
          syncDetail === undefined ||
          (syncDetail.pending === 0 && syncDetail.inflight === null)
        );
      };
      document.flushNow?.();
      setTimeout((): void => {
        document.flushNow?.();
        if (isSyncIdle()) return resolve(didSettle());
        if (document.saveState().status === "readonly") return resolve(false);
        let settleTimer: ReturnType<typeof setTimeout> = setTimeout(
            (): void => finish(isSyncIdle() && didSettle()),
            Math.max(0, deadline - Date.now()),
          ),
          unsubscribeSave: () => void = document.subscribeSave((): void => {
            isSyncIdle()
              ? finish(didSettle())
              : document.saveState().status === "readonly" && finish(false);
          });
        function finish(success: boolean): void {
          clearTimeout(settleTimer);
          unsubscribeSave();
          resolve(success);
        }
      }, PlatformFileContentDelayMs);
    });
  };
}
function getEmbeddedPresence(): Record<string, unknown> {
  if (getEmbedContext() === null) return {};
  let presence = (window["__appifactEmbed"] as EmbedBridge).presence;
  if (typeof presence != "object" || presence === null) return {};
  let state: Record<string, unknown> = {};
  for (let [value, presenceValue] of Object.entries(presence).slice(
    0,
    24,
  ))
    presenceValue === null ||
    typeof presenceValue == "string" ||
    typeof presenceValue == "number" ||
    typeof presenceValue == "boolean"
      ? (state[value] = presenceValue)
      : typeof presenceValue == "object" &&
        typeof (presenceValue as { text?: unknown }).text == "string" &&
        (state[value] = {
          text: (presenceValue as { text: string }).text,
        });
  return state;
}
function embedMemoryPrefix(): string {
  let value: EmbedContext | null = getEmbedContext();
  return value === null ? "" : value.memoryScope + "/";
}
function prefixDocumentStore(store: DocumentStorePort, pathPrefix: string): DocumentStorePort {
  return {
    subscribe: (
      path: string,
      onRecords: (records: DocumentStoreRecord[], snapshotOptions?: unknown) => void,
      onError?: unknown,
    ): unknown =>
      store.subscribe(
        pathPrefix + path,
        (records: DocumentStoreRecord[], snapshotOptions?: unknown): void =>
          onRecords(
            records
              .filter(
                (record: DocumentStoreRecord): boolean => record.path.startsWith(pathPrefix),
              )
              .map(
                (record: DocumentStoreRecord): DocumentStoreRecord => ({
                  ...record,
                  path: record.path.slice(pathPrefix.length),
                }),
              ),
            snapshotOptions,
          ),
        onError,
      ),
    set: (path: string, record: unknown): unknown =>
      store.set(pathPrefix + path, record),
    update: (path: string, patch: unknown): unknown =>
      store.update(pathPrefix + path, patch),
    del: (path: string): unknown => store.del(pathPrefix + path),
  };
}
function isPreviewMessage(
  dataset: { source?: unknown; origin?: unknown },
  frame?: HTMLIFrameElement | null,
  expectedOrigin?: string | null,
): boolean {
  if (
    (expectedOrigin == null && getPreviewGenerationGate(frame).blocked != null) ||
    !frame ||
    !("contentWindow" in frame) ||
    !frame.contentWindow ||
    dataset.source !== frame.contentWindow
  )
    return false;
  let value: string = expectedOrigin ?? previewMessageOrigin()?.origin;
  return value ? dataset.origin === value : false;
}
export {
  annotationArrowHeads,
  annotationBounds,
  annotationDocument,
  annotationGeometry,
  annotationKindCategory,
  annotationLineEndpoints,
  annotationRotation,
  annotationTextFit,
  annotationTextStyle,
  annotationVisibleBounds,
  AppifactValue,
  artboardAppearanceProperties,
  artboardDisplayName,
  artboardDocument,
  artboardNameWithoutExtension,
  artboardRadiusCorners,
  artboardRadiusCss,
  artboardSpecFromProps,
  artboardStackOrder,
  awaitEmbeddedWrites,
  blankDcDocument,
  artboardStorePath,
  BoardsValue,
  cachedRoomCapability,
  canvasMetadataFile,
  canvasMetaDocument,
  ClaudeDesignValue,
  createAnnotationId,
  createDesignDocumentStore,
  createDocumentKvAdapter,
  createPageId,
  currentHttpOrigin,
  describeInvalidFile,
  describeOversizedFile,
  designArtboardsMatchFiles,
  designPageContents,
  designPageId,
  DesignPValue,
  designSourceDocument,
  designSourceRefusal,
  DesignValue,
  dispatchDesignReady,
  duplicateArtboardTitle,
  embeddedEditorFrozen,
  embeddedFreezeRequested,
  embeddedWriteFailed,
  embeddedWritesTracked,
  embedMemoryPrefix,
  encodePathSegments,
  encodeStorePathSegment,
  fileCapFailureMessage,
  fileContentToBytes,
  FilesValue,
  FileValue,
  findArtboardByName,
  frameRuntimeEndMarker,
  frameRuntimeStartMarker,
  getDocumentFileCap,
  getEmbedContext,
  getEmbeddedPresence,
  getEncodedFileBytes,
  getFileContent,
  getKvClient,
  getMimeTypeForPath,
  getRawFileBytes,
  hashFileMap,
  hashProjectFileKey,
  hasInjectedRuntime,
  hasInvalidEmbedContext,
  hasRoomCapability,
  imageFileMimeType,
  installEmbeddedLifecycle,
  isArtboardFile,
  isDesignSystemFile,
  isEmbedFrozen,
  isFullProjectPath,
  isHtmlPath,
  isNarrowedFileContext,
  isPreviewMessage,
  isProjectTextFilePath,
  isSafeProjectPath,
  isShapeAnnotation,
  isSupportedProjectAsset,
  isTextFileContent,
  isTypeDeclarationPath,
  maxDesignPages,
  MetaValue,
  moveAnnotation,
  nextArtboardPosition,
  nextArtboardTitle,
  normalizeAnnotationCss,
  normalizeArtboardRadius,
  normalizeDesignLaunch,
  normalizeFileEntry,
  normalizeRoomPeers,
  normalizeRotationDegrees,
  NotesValue,
  parseAnnotation,
  parseAnnotationCrop,
  parseArtboardGuides,
  parseArtboardSpec,
  parseCanvasMetadata,
  parseDesignContent,
  parseDesignPages,
  parseDesignSource,
  parseShapeAnnotation,
  PlatformFileContentAlias,
  PlatformFileContentAZaZAZaZPattern,
  PlatformFileContentAZaZPattern,
  PlatformFileContentAZPattern,
  PlatformFileContentBackgroundBackgroundColorOpacityValues,
  PlatformFileContentBeforeWriteVersionOfState,
  PlatformFileContentBorderStyleObjectFitOpacityConfig,
  PlatformFileContentCache,
  assetUrlByFilePath,
  PlatformFileContentConstant,
  minAnnotationDimensionLimit,
  PlatformFileContentController,
  PlatformFileContentCurrentState,
  PlatformFileContentDelayMs,
  PlatformFileContentExpandPrintPaperValues,
  PlatformFileContentFilesBytesConfig,
  PlatformFileContentFilesValue,
  PlatformFileContentFreezeValue,
  PlatformFileContentFreezeValueAlias,
  PlatformFileContentGrayRedOrangeValues,
  PlatformFileContentGrayRedOrangeValuesAlias,
  PlatformFileContentGridSizeCountSizeConfig,
  PlatformFileContentHandler,
  projectFileKey,
  PlatformFileContentHas,
  PlatformFileContentIncludes,
  normalizeAnnotationColorName,
  normalizeAnnotationFillName,
  PlatformFileContentJsonPattern,
  PlatformFileContentKind,
  annotationStyleOverrides,
  PlatformFileContentL,
  PlatformFileContentLabel,
  PlatformFileContentLh,
  PlatformFileContentLimit,
  PlatformFileContentLimitAlias,
  PlatformFileContentMatch,
  PlatformFileContentMax,
  defaultAnnotationMaxHeight,
  PlatformFileContentMaxW,
  PlatformFileContentMin,
  clampNumber,
  PlatformFileContentNodeModulesPattern,
  PlatformFileContentNoteTitle1Config,
  PlatformFileContentOverPerFilePattern,
  PlatformFileContentPattern,
  PlatformFileContentRectOvalLineConfig,
  PlatformFileContentResolvedValue,
  PlatformFileContentRgbaHslaPattern,
  PlatformFileContentScriptDataPropsPattern,
  PlatformFileContentSlice,
  PlatformFileContentSMLConfig,
  PlatformFileContentSubscribers,
  PlatformFileContentTest,
  PlatformFileContentTextEncoder,
  designContentEncoder,
  documentKvEncoder,
  PlatformFileContentTrim,
  sanitizePenPath,
  PlatformFileContentUDBFFUDFFFPattern,
  PlatformFileContentWebpAvifPattern,
  PlatformFileContentXYWValues,
  prefixDocumentStore,
  previewMessageOrigin,
  primaryDesignFile,
  probePreviewRuntime,
  projectFileDocument,
  projectFilesystem,
  ProjectValue,
  publishRoomPresence,
  readEmbeddedArtboardProps,
  registerAssetUrl,
  registerImageFileUrls,
  reorderArtboardsOnPages,
  replaceDesignArtboards,
  replaceDesignPageContents,
  requestRoomCapability,
  requestRoomCapabilityValue,
  resetRoomPeers,
  resolveArtboardGuide,
  resolveProjectAssetUrl,
  roomErrorCode,
  roomPeersStore,
  roomPeerSubscriptionStarted,
  rotatedAnnotationBounds,
  serializeCanvasMetadata,
  setEmbedPresenceListener,
  setEmbedSettler,
  setEmbedSilencer,
  setKvClient,
  silenceEmbeddedEditor,
  SourceValue,
  splitPublishBatches,
  stripAppifactPathPrefix,
  stripFrameRuntime,
  subscribeRoomPeers,
  trackEmbeddedWrite,
  uniqueArtboardFile,
  uniqueElementArtboardTitle,
  updateAnnotationAlt,
  updateAnnotationArrowHeads,
  updateAnnotationColor,
  updateAnnotationCrop,
  updateAnnotationCss,
  updateAnnotationTextStyle,
  updateAnnotationVideo,
  updateArtboardRadius,
  updateShapeColor,
  validateFileName,
  validatePublishFileMap,
  validCoverArtboard,
  replacementCharacter,
  defaultArtboardHeight,
  defaultArtboardWidth,
  defaultDesignPageLimit,
  defaultDocumentFileBytes,
  defaultTextAnnotationWidth,
  designMetadataPath,
  designSourceDocumentPath,
  maxAnnotationDimensionLimit,
  maxAnnotationFontSize,
  maxAnnotationTextChars,
  maxAnnotations,
  maxArtboardRadius,
  maxCanvasCoordinate,
  maxCanvasItemDimension,
  maxCollectionBytes,
  maxDeclarationFileBytes,
  maxInlineArtboardBytes,
  maxPenPathChars,
  maxProjectPathChars,
  maxSyncedArtboardBytes,
  maxSyncedFileBytes,
  maxTextAnnotationWidth,
  minAnnotationFontSize,
  minEmbeddedArtboardDimension,
  minFramelessArtboardDimension,
  minImageDimension,
  minShapeDimension,
  minTextAnnotationWidth,
  normalizeAnnotationText,
  parseAnnotationImageUrl,
  parseAnnotationVideoUrl,
};
export function installPlatformFileContent(): () => void {
  return () => {
    PlatformFileContentBorderStyleObjectFitOpacityConfig = {
      "border-style": /^(none|solid|dashed|dotted|double)$/,
      "object-fit": /^(fill|contain|cover|none|scale-down)$/,
      opacity: /^(\d{1,3}(\.\d{1,6})?|\.\d{1,6}|\d{1,3}(\.\d{1,3})?%)$/,
      "stroke-width": /^\d{1,3}(\.\d{1,2})?(px)?$/,
    };
    normalizeAnnotationCss = (rawCss?: unknown): AnnotationCss | undefined => {
      if (rawCss === null || typeof rawCss != "object" || Array.isArray(rawCss))
        return;
      // 上面的对象判断之后按原始字段逐个清洗。
      let value = rawCss as Record<string, unknown>,
        state: Record<string, string> = {};
      for (let property of PlatformFileContentBackgroundBackgroundColorOpacityValues) {
        let cssValue: string | null = PlatformFileContentTrim(property, value[property]);
        cssValue !== null && (state[property] = cssValue);
      }
      return Object.keys(state).length > 0 ? state : undefined;
    };
    PlatformFileContentSMLConfig = {
      s: 14,
      m: 24,
      l: 40,
      xl: 72,
      xxl: 120,
    };
    minAnnotationFontSize = 8;
    maxAnnotationFontSize = 400;
    PlatformFileContentNoteTitle1Config = {
      note: {
        size: defaultNoteFontSize,
        kind: "note",
        bold: false,
        italic: false,
        color: "default",
        fill: "default",
      },
      title1: {
        size: PlatformFileContentSMLConfig.xl,
        kind: "title1",
        bold: true,
        italic: false,
        color: "default",
        fill: "default",
      },
    };
    maxCanvasCoordinate = 1e6;
    PlatformFileContentRectOvalLineConfig = {
      rect: [120, 120],
      oval: [96, 96],
      line: [160, 0],
      arrow: [160, 0],
      pen: [2, 2],
      image: [320, 240],
    };
    clampNumber = (
      valueToClamp: number,
      min: number,
      max: number,
    ): number => Math.min(max, Math.max(min, valueToClamp));
    parseCanvasItemId = (candidate?: unknown): string | null =>
      typeof candidate == "string" && /^[A-Za-z0-9_-]{1,40}$/.test(candidate)
        ? candidate
        : null;
    normalizeAnnotationFontSize = (
      requestedSize: unknown,
      fallbackSize: number,
    ): number =>
      typeof requestedSize == "string" &&
      Object.hasOwn(PlatformFileContentSMLConfig, requestedSize)
        ? PlatformFileContentSMLConfig[requestedSize]
        : typeof requestedSize != "number" || !Number.isFinite(requestedSize)
          ? fallbackSize
          : Math.round(
              clampNumber(
                requestedSize,
                minAnnotationFontSize,
                maxAnnotationFontSize,
              ),
            );
    normalizeAnnotationColorName = (color?: unknown): string =>
      typeof color == "string" &&
      PlatformFileContentGrayRedOrangeValues.includes(color)
        ? color
        : "default";
    PlatformFileContentWebpAvifPattern =
      /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
    PlatformFileContentTextEncoder = new TextEncoder();
    PlatformFileContentFilesValue = PlatformFileContentFilesBytesConfig.files;
    designContentEncoder = new TextEncoder();
    documentKvEncoder = new TextEncoder();
    PlatformFileContentAlias = null;
    PlatformFileContentBeforeWriteVersionOfState = null;
    PlatformFileContentController = class extends Error {
      constructor(filePath: string) {
        super(`file not found: ${filePath}`);
      }
    };
    assetUrlByFilePath = new Map();
    projectFilesystem = {
      async readdir(directoryPath: string): Promise<{ name: string; isFile: true }[]> {
        let value: string = stripAppifactPathPrefix(directoryPath),
          directoryKeyPrefix: string = projectFileKey(
            value ? `${value}/` : "",
          );
        return (await getKvClient().list(directoryKeyPrefix)).map(
          (key: string): { name: string; isFile: true } => ({
            name: key.slice(directoryKeyPrefix.length),
            isFile: true,
          }),
        );
      },
      async readFile(filePath: string): Promise<string> {
        let value: string = await getKvClient().get(
          projectFileKey(stripAppifactPathPrefix(filePath)),
        );
        if (value == null) throw new PlatformFileContentController(filePath);
        return value;
      },
      async readFileWithVersion(filePath: string): Promise<{ content: string; version: unknown; isBase64: boolean }> {
        let value: string = await getKvClient().get(
          projectFileKey(stripAppifactPathPrefix(filePath)),
        );
        if (value == null) throw new PlatformFileContentController(filePath);
        return {
          content: value,
          version: PlatformFileContentBeforeWriteVersionOfState?.versionOf(
            stripAppifactPathPrefix(filePath),
          ),
          isBase64: false,
        };
      },
      async writeFile(
        filePath: string,
        content: string,
        encoding?: "base64" | "utf8",
      ): Promise<void> {
        let value: string = stripAppifactPathPrefix(filePath);
        if (encoding === "base64") {
          await getKvClient().set(projectFileKey(value), content);
          let contentType: string = imageFileMimeType(value);
          registerAssetUrl(value, `data:${contentType};base64,${content}`);
          return;
        }
        let writeDecision: "write" | "skip" | { content: string } | undefined =
          PlatformFileContentBeforeWriteVersionOfState === null
            ? "write"
            : PlatformFileContentBeforeWriteVersionOfState.beforeWrite(
                value,
                content,
                undefined,
              );
        if (writeDecision === "skip") return;
        let contentToWrite: string =
          typeof writeDecision == "object" ? writeDecision.content : content;
        await getKvClient().set(projectFileKey(value), contentToWrite);
        await PlatformFileContentBeforeWriteVersionOfState?.afterWrite(
          value,
          contentToWrite,
          false,
        );
      },
      async writeFileVersioned(
        filePath: string,
        content: string,
        writeOptions: ProjectWriteOptions,
      ): Promise<{ version?: unknown }> {
        if (
          PlatformFileContentBeforeWriteVersionOfState === null ||
          writeOptions.encoding === "base64"
        ) {
          await projectFilesystem.writeFile(filePath, content, writeOptions.encoding);
          return {
            version: undefined,
          };
        }
        let value: string = stripAppifactPathPrefix(filePath),
          writeDecision: "skip" | { content: string } | undefined =
            PlatformFileContentBeforeWriteVersionOfState.beforeWrite(
              value,
              content,
              writeOptions.baseline,
            );
        if (writeDecision === "skip")
          return {
            version:
              PlatformFileContentBeforeWriteVersionOfState.versionOf(value),
          };
        let contentToWrite: string =
          typeof writeDecision == "object" ? writeDecision.content : content;
        await getKvClient().set(projectFileKey(value), contentToWrite);
        return {
          version:
            await PlatformFileContentBeforeWriteVersionOfState.afterWrite(
              value,
              contentToWrite,
              true,
            ),
        };
      },
    };
    PlatformFileContentFreezeValue = Object.freeze([]);
    PlatformFileContentFreezeValueAlias = PlatformFileContentFreezeValue;
    PlatformFileContentCurrentState = null;
    embeddedEditorSettler = null;
    embeddedPresenceListener = null;
    embeddedEditorSilencer = null;
  };
}
