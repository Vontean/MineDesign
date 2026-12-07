/** Restored application module; prepare first, initialize in original order. */
import { ClipboardHtmlSanitizationAZPattern, ClipboardHtmlSanitizationExpressionMozBindingPattern, ClipboardHtmlSanitizationScriptDataDcScriptPattern, decodeCssEscapes, removeCssStrings } from "./html-sanitization";
import { isUnsafeCssProperty } from "../css/declarations";

interface ClipboardPastedElementInput {
  tid: number;
  absStyles?: unknown;
  freezeStyle?: unknown;
  fixed?: unknown;
}
interface ClipboardPastedRect {
  tid: number;
  absStyles: Record<string, string>;
  fixed: boolean;
  freezeStyle?: object;
}
interface ClipboardPastedKind {
  tid: number;
  freezeStyle?: object;
}
interface ClipboardGroupSibling {
  tid: number;
  left: number;
  top: number;
  w: number;
  h: number;
  static: boolean;
}
interface ClipboardGroupLayoutSnapshot {
  parentTid: number | null;
  parentStatic: boolean;
  w: number;
  h: number;
  siblings: ClipboardGroupSibling[];
}
interface ClipboardElementMoveInput {
  tid: number;
  targetTid?: unknown;
  position?: unknown;
  alt?: unknown;
  absolute?: unknown;
  followers?: unknown;
  group?: unknown;
  breakout?: unknown;
  fixed?: unknown;
  absStyles?: unknown;
  parentNeedsPositioning?: unknown;
  flatten?: unknown;
  clearPositioning?: unknown;
  freezeStyle?: unknown;
}
interface ClipboardLandingMove {
  tid: number;
  targetTid: number | null;
  position: string;
  absolute: boolean;
  absStyles?: Record<string, string>;
  parentNeedsPositioning?: true;
}
interface ClipboardElementMoveSnapshot extends ClipboardLandingMove {
  alt: boolean;
  breakout?: true;
  fixed?: true;
  absStyles?: Record<string, string>;
  flatten?: ClipboardGroupLayoutSnapshot;
  followers?: ClipboardPastedRect[];
  group?: ClipboardPastedKind[];
  block: null;
  clearPositioning?: true;
  freezeStyle?: object;
}
interface ClipboardGroupMoveInput {
  container?: unknown;
  members?: unknown;
}
interface ClipboardGroupMemberInput {
  tid: number;
  refused?: unknown;
  targetTid?: unknown;
  position?: unknown;
  absolute?: unknown;
  absStyles?: unknown;
  parentNeedsPositioning?: unknown;
}
interface ClipboardGroupMovePlan {
  container: number | null;
  landing: ClipboardLandingMove[];
  refused: number[];
}
export interface ClipboardPastedVectorInput {
  tid: number;
  styles?: unknown;
  angle?: unknown;
  stroke?: unknown;
  fixed?: unknown;
}
interface ClipboardStrokeRecord {
  unitScale?: unknown;
  left: number;
  top: number;
  width: number;
  height: number;
  d: string;
  isArrow?: unknown;
  paint?: unknown;
  svgPaint?: unknown;
}
interface ClipboardPastedVectorStroke {
  left: number;
  top: number;
  width: number;
  height: number;
  d: string;
  isArrow: boolean;
  unitScale: number;
  paint: Record<string, string>;
  svgPaint: Record<string, string>;
}
interface ClipboardPastedVectorItem {
  tid: number;
  styles?: Record<string, string>;
  fixed?: true;
  angle?: number;
  stroke?: ClipboardPastedVectorStroke;
}

const ClipboardLayoutSnapshotsScriptStyleXmpSet = new Set([
  "script",
  "style",
  "xmp",
  "iframe",
  "noembed",
  "noframes",
  "plaintext",
  "noscript",
]);
const ClipboardLayoutSnapshotsLeftTopRightSet = new Set([
  "left",
  "top",
  "right",
  "bottom",
  "width",
  "height",
]);
const ClipboardLayoutSnapshotsPattern = /^-?\d{1,6}(?:\.\d{1,4})?px$/;
var ClipboardLayoutSnapshotsMarginGridAreaConfig: Record<string, string>;
const ClipboardLayoutSnapshotsBeforeAfterIntoSet = new Set([
  "before",
  "after",
  "into",
  "root-end",
]);
const ClipboardLayoutSnapshotsIsArray = (candidate: unknown): object | undefined =>
  candidate != null && typeof candidate == "object" && !Array.isArray(candidate)
    ? candidate
    : undefined;
const ClipboardLayoutSnapshotsHandler = (tid: unknown): number | null | undefined =>
  tid == null
    ? null
    // Number.isInteger 已保证这里是整数数字。
    : Number.isInteger(tid) && (tid as number) >= 0 && (tid as number) <= 1e6
      ? (tid as number)
      : undefined;
const ClipboardLayoutSnapshotsPositivePxPattern = /^\d{1,6}(?:\.\d{1,4})?px$/;
const ClipboardLayoutSnapshotsStrokeStrokeWidthStrokeLinecapSet = new Set([
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-opacity",
  "stroke-miterlimit",
  "vector-effect",
]);
function normalizeFrozenLayoutStyle(style: unknown): Record<string, string> {
  let state: Record<string, string> = {};
  if (typeof style != "object" || style == null) return state;
  // 上面的 typeof 与非 null 判断已保证这里是可按字段读取的样式对象。
  for (let [propertyName, propertyValue] of Object.entries(
    // 上面的 typeof 与非 null 判断已保证这里是可按字段读取的样式对象。
    style as Record<string, unknown>,
  )) {
    if (Object.hasOwn(ClipboardLayoutSnapshotsMarginGridAreaConfig, propertyName)) {
      propertyValue === ClipboardLayoutSnapshotsMarginGridAreaConfig[propertyName] &&
        (state[propertyName] = propertyValue);
      continue;
    }
    ClipboardLayoutSnapshotsLeftTopRightSet.has(propertyName) &&
      (typeof propertyValue != "string" ||
        !ClipboardLayoutSnapshotsPattern.test(propertyValue) ||
        ((propertyName === "width" || propertyName === "height") &&
          propertyValue.startsWith("-")) ||
        (state[propertyName] = propertyValue));
  }
  return state;
}
function parsePastedElementRects(elements: ClipboardPastedElementInput[]): ClipboardPastedRect[] {
  let values: Set<number> = new Set(),
    items: ClipboardPastedRect[] = [];
  for (let element of elements.slice(0, 500)) {
    if (element == null || typeof element != "object") continue;
    let tid = element.tid;
    if (!Number.isInteger(tid) || values.has(tid)) continue;
    let absStyles = normalizeFrozenLayoutStyle(element.absStyles);
    if (Object.keys(absStyles).length === 0) continue;
    values.add(tid);
    let freezeStyle = element.freezeStyle,
      freezeStyleObject: object | undefined =
        freezeStyle != null &&
        typeof freezeStyle == "object" &&
        !Array.isArray(freezeStyle)
          ? freezeStyle
          : undefined;
    items.push({
      tid: tid,
      absStyles: absStyles,
      fixed: element.fixed === true,
      ...(freezeStyleObject
        ? {
            freezeStyle: freezeStyleObject,
          }
        : {}),
    });
  }
  return items;
}
function parsePastedElementKinds(elements: ClipboardPastedElementInput[]): ClipboardPastedKind[] {
  let values: Set<number> = new Set(),
    items: ClipboardPastedKind[] = [];
  for (let element of elements.slice(0, 500)) {
    let tid: number | undefined =
      element != null && typeof element == "object" ? element.tid : undefined;
    // Number.isInteger 已保证后面的 tid 是整数数字。
    if (!Number.isInteger(tid) || tid! < 0 || values.has(tid!))
      continue;
    // Number.isInteger 已保证 tid 是整数数字。
    values.add(tid!);
    let freezeStyle = element.freezeStyle;
    items.push({
      // Number.isInteger 已保证 tid 是整数数字。
      tid: tid!,
      freezeStyle:
        freezeStyle != null &&
        typeof freezeStyle == "object" &&
        !Array.isArray(freezeStyle)
          ? freezeStyle
          : undefined,
    });
  }
  return items;
}
function parseGroupLayoutSnapshot(rawSnapshot: unknown): ClipboardGroupLayoutSnapshot | undefined {
  if (rawSnapshot == null || typeof rawSnapshot != "object") return;
  // 上面的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
  let snapshot = rawSnapshot as Record<string, unknown>,
    parentTid = ClipboardLayoutSnapshotsHandler(snapshot.parentTid);
  if (parentTid === undefined) return;
  let toFiniteNumber = (numericValue: unknown): number =>
      typeof numericValue == "number" && Number.isFinite(numericValue) ? numericValue : 0,
    siblings: ClipboardGroupSibling[] = Array.isArray(snapshot.siblings)
      ? snapshot.siblings.slice(0, 200).flatMap((sibling: unknown): ClipboardGroupSibling[] => {
          if (sibling == null || typeof sibling != "object") return [];
          // 上一行的判断已保证这里是可按字段读取的兄弟记录。
          let siblingRecord = sibling as Record<string, unknown> & { tid: number };
          return Number.isInteger(siblingRecord.tid)
            ? [
                {
                  tid: siblingRecord.tid,
                  left: toFiniteNumber(siblingRecord.left),
                  top: toFiniteNumber(siblingRecord.top),
                  w: toFiniteNumber(siblingRecord.w),
                  h: toFiniteNumber(siblingRecord.h),
                  static: siblingRecord.static === true,
                },
              ]
            : [];
        })
      : [];
  return {
    parentTid: parentTid,
    parentStatic: snapshot.parentStatic === true,
    w: toFiniteNumber(snapshot.w),
    h: toFiniteNumber(snapshot.h),
    siblings: siblings,
  };
}
function parseElementMoveSnapshot(
  rawMove: unknown,
  movableTids: number[],
): ClipboardElementMoveSnapshot | null {
  if (rawMove == null || typeof rawMove != "object") return null;
  // 运行时保证：预览侧序列化的移动计划，字段在下面逐项校验。
  let move = rawMove as ClipboardElementMoveInput;
  if (
    !Number.isInteger(move.tid) ||
    !movableTids.includes(move.tid) ||
    move.alt === true
  )
    return null;
  let targetTid = ClipboardLayoutSnapshotsHandler(move.targetTid);
  if (
    targetTid === undefined ||
    typeof move.position != "string" ||
    !ClipboardLayoutSnapshotsBeforeAfterIntoSet.has(move.position)
  )
    return null;
  let isAbsolute: boolean = move.absolute === true,
    followers: ClipboardPastedRect[] | undefined = Array.isArray(move.followers)
      ? parsePastedElementRects(move.followers).filter(
          (follower): boolean => movableTids.includes(follower.tid),
        )
      : undefined,
    group: ClipboardPastedKind[] | undefined = Array.isArray(move.group)
      ? parsePastedElementKinds(move.group).filter(
          (groupItem): boolean => movableTids.includes(groupItem.tid),
        )
      : undefined;
  return {
    tid: move.tid,
    targetTid: targetTid,
    position: move.position,
    alt: move.alt === true,
    absolute: isAbsolute,
    ...(move.breakout === true
      ? {
          breakout: true,
        }
      : {}),
    ...(move.fixed === true
      ? {
          fixed: true,
        }
      : {}),
    ...(move.absStyles != null
      ? {
          absStyles: normalizeFrozenLayoutStyle(move.absStyles),
        }
      : {}),
    ...(move.parentNeedsPositioning === true
      ? {
          parentNeedsPositioning: true,
        }
      : {}),
    ...(isAbsolute && move.flatten != null
      ? {
          flatten: parseGroupLayoutSnapshot(move.flatten),
        }
      : {}),
    ...(followers && followers.length > 0
      ? {
          followers: followers,
        }
      : {}),
    ...(group && group.length > 0
      ? {
          group: group,
        }
      : {}),
    block: null,
    ...(move.clearPositioning === true
      ? {
          clearPositioning: true,
        }
      : {}),
    ...(ClipboardLayoutSnapshotsIsArray(move.freezeStyle)
      ? {
          freezeStyle: ClipboardLayoutSnapshotsIsArray(move.freezeStyle),
        }
      : {}),
  };
}
function parseGroupMoveSnapshot(rawMove: unknown, memberTids: number[]): ClipboardGroupMovePlan | null {
  if (rawMove == null || typeof rawMove != "object") return null;
  // 运行时保证：预览侧序列化的组移动计划，字段在下面逐项校验。
  let move = rawMove as ClipboardGroupMoveInput,
    container = ClipboardLayoutSnapshotsHandler(move.container);
  if (
    container === undefined ||
    !Array.isArray(move.members) ||
    move.members.length > 500
  )
    return null;
  let landingMoves: ClipboardLandingMove[] = [],
    refusedTids: number[] = [],
    handledTids: Set<number> = new Set();
  for (let member of move.members) {
    if (member == null || typeof member != "object") continue;
    // 上一行的判断已保证这里是可按字段读取的成员记录。
    let memberRecord = member as ClipboardGroupMemberInput;
    if (
      !Number.isInteger(memberRecord.tid) ||
      !memberTids.includes(memberRecord.tid) ||
      handledTids.has(memberRecord.tid)
    )
      continue;
    if (typeof memberRecord.refused == "string") {
      handledTids.add(memberRecord.tid);
      refusedTids.push(memberRecord.tid);
      continue;
    }
    let targetTid = ClipboardLayoutSnapshotsHandler(memberRecord.targetTid);
    if (
      targetTid === undefined ||
      typeof memberRecord.position != "string" ||
      !ClipboardLayoutSnapshotsBeforeAfterIntoSet.has(memberRecord.position) ||
      (memberRecord.position === "root-end" ? targetTid !== null : targetTid === null)
    )
      continue;
    let isAbsolute: boolean = memberRecord.absolute === true;
    if (
      isAbsolute &&
      memberRecord.position !== "into" &&
      memberRecord.position !== "root-end"
    )
      continue;
    let absStyles: Record<string, string> | undefined = isAbsolute
        ? normalizeFrozenLayoutStyle(memberRecord.absStyles)
        : undefined,
      positionStyles: Record<string, string> | undefined = absStyles
        ? Object.fromEntries(
            Object.entries(absStyles).filter(
              ([propertyName]): boolean =>
                propertyName === "left" ||
                propertyName === "top" ||
                propertyName === "width" ||
                propertyName === "height",
            ),
          )
        : undefined;
    (isAbsolute && (!positionStyles || !("left" in positionStyles) || !("top" in positionStyles))) ||
      (handledTids.add(memberRecord.tid),
      landingMoves.push({
        tid: memberRecord.tid,
        targetTid: targetTid,
        position: memberRecord.position,
        absolute: isAbsolute,
        ...(positionStyles
          ? {
              absStyles: positionStyles,
            }
          : {}),
        ...(memberRecord.parentNeedsPositioning === true && targetTid !== null
          ? {
              parentNeedsPositioning: true,
            }
          : {}),
      }));
  }
  for (let tid of memberTids)
    handledTids.has(tid) || refusedTids.push(tid);
  return {
    container: container,
    landing: landingMoves,
    refused: refusedTids,
  };
}
function normalizePasteScale(scale: unknown): number | null {
  return scale === undefined
    ? 1
    : typeof scale == "number" &&
        Number.isFinite(scale) &&
        scale > 1e-4 &&
        scale < 1e4
      ? scale
      : null;
}
function normalizeSvgStrokeProperties(properties: unknown): Record<string, string> {
  let state: Record<string, string> = {};
  if (properties == null || typeof properties != "object") return state;
  // 上一行的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
  for (let [propertyName, propertyValue] of Object.entries(
    // 上一行的 typeof 与非 null 判断已保证这里是可按字段读取的对象。
    properties as Record<string, unknown>,
  ))
    ClipboardLayoutSnapshotsStrokeStrokeWidthStrokeLinecapSet.has(propertyName) &&
      typeof propertyValue == "string" &&
      propertyValue.length <= 64 &&
      (/^(?![\s\S]*url\()[\w #(),.%\/-]+$/i.test(propertyValue) ||
        /^url\((#[\w-]+|"#[\w-]+")\)$/.test(propertyValue)) &&
      (state[propertyName] = propertyValue);
  return state;
}
function parseVectorElements(elements: ClipboardPastedVectorInput[]): ClipboardPastedVectorItem[] {
  let items: ClipboardPastedVectorItem[] = [];
  if (!Array.isArray(elements)) return items;
  let seenTids: Set<number> = new Set(),
    isReasonableNumber = (numericValue: unknown): boolean =>
      typeof numericValue == "number" &&
      Number.isFinite(numericValue) &&
      Math.abs(numericValue) < 1e6;
  for (let element of elements.slice(0, 500)) {
    if (element == null || typeof element != "object") continue;
    let {
      tid: tid,
      styles: styles,
      angle: angle,
      stroke: stroke,
      fixed: fixed,
    } = element;
    if (!Number.isInteger(tid) || tid < 0 || seenTids.has(tid))
      continue;
    let state: ClipboardPastedVectorItem = {
      tid: tid,
    };
    if (typeof styles == "object" && styles != null) {
      let normalizedStyles = normalizeFrozenLayoutStyle(styles),
        styleOverrides: Record<string, string> = {};
      for (let edge of ["left", "top", "right", "bottom"])
        normalizedStyles[edge] !== undefined && (styleOverrides[edge] = normalizedStyles[edge]);
      for (let dimension of ["width", "height"]) {
        // 上面的 typeof 判断已保证 styles 可按字段读取。
        let dimensionValue = (styles as Record<string, unknown>)[dimension];
        typeof dimensionValue == "string" &&
          ClipboardLayoutSnapshotsPositivePxPattern.test(dimensionValue) &&
          parseFloat(dimensionValue) >= 1 &&
          (styleOverrides[dimension] = dimensionValue);
      }
      styleOverrides.left !== undefined && delete styleOverrides.right;
      styleOverrides.top !== undefined && delete styleOverrides.bottom;
      Object.keys(styleOverrides).length > 0 && (state.styles = styleOverrides);
    }
    fixed === true && (state.fixed = true);
    typeof angle == "number" &&
      Number.isFinite(angle) &&
      Math.abs(angle) <= 360 &&
      (state.angle = angle);
    if (typeof stroke == "object" && stroke != null) {
      // 运行时保证：下面的 isReasonableNumber 与正则逐个校验笔画字段。
      let strokeRecord = stroke as ClipboardStrokeRecord,
        unitScale = normalizePasteScale(strokeRecord.unitScale);
      unitScale != null &&
        isReasonableNumber(strokeRecord.left) &&
        isReasonableNumber(strokeRecord.top) &&
        isReasonableNumber(strokeRecord.width) &&
        isReasonableNumber(strokeRecord.height) &&
        typeof strokeRecord.d == "string" &&
        strokeRecord.d.length <= 256 &&
        /^[MLZE\d\s.,-]+$/i.test(strokeRecord.d) &&
        (state.stroke = {
          left: strokeRecord.left,
          top: strokeRecord.top,
          width: Math.max(1, strokeRecord.width),
          height: Math.max(1, strokeRecord.height),
          d: strokeRecord.d,
          isArrow: strokeRecord.isArrow === true,
          unitScale: unitScale,
          paint: normalizeSvgStrokeProperties(strokeRecord.paint),
          svgPaint: normalizeSvgStrokeProperties(strokeRecord.svgPaint),
        });
    }
    (state.styles || state.angle !== undefined || state.stroke) &&
      (seenTids.add(state.tid), items.push(state));
  }
  return items;
}
function normalizeComputedStyleCarry(styles: unknown): Record<string, string> {
  let state: Record<string, string> = {};
  if (typeof styles != "object" || styles == null) return state;
  // 上面的 typeof 与非 null 判断已保证这里是可按字段读取的样式对象。
  for (let [propertyName, propertyValue] of Object.entries(
    // 上面的 typeof 与非 null 判断已保证这里是可按字段读取的样式对象。
    styles as Record<string, unknown>,
  )) {
    if (
      !/^(?:--[A-Za-z0-9_-]+|-?[A-Za-z][A-Za-z0-9-]*)$/.test(propertyName) ||
      isUnsafeCssProperty(propertyName) ||
      ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(
        propertyName,
      ) ||
      typeof propertyValue != "string"
    )
      continue;
    let trimmedValue = propertyValue.trim();
    trimmedValue.length === 0 ||
      trimmedValue.length > 2048 ||
      /;|[\r\n]/.test(trimmedValue) ||
      /\\$/.test(trimmedValue) ||
      ClipboardHtmlSanitizationExpressionMozBindingPattern.test(
        decodeCssEscapes(trimmedValue).replace(
          /[\u0000\t\n\r\f]/g,
          "",
        ),
      ) ||
      ClipboardHtmlSanitizationAZPattern.test(
        decodeCssEscapes(
          removeCssStrings(trimmedValue),
        ).replace(/[\u0000\t\n\r\f]/g, ""),
      ) ||
      ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(
        trimmedValue,
      ) ||
      (state[propertyName] = trimmedValue);
  }
  return state;
}
export {
  ClipboardLayoutSnapshotsBeforeAfterIntoSet,
  ClipboardLayoutSnapshotsHandler,
  ClipboardLayoutSnapshotsIsArray,
  ClipboardLayoutSnapshotsLeftTopRightSet,
  ClipboardLayoutSnapshotsMarginGridAreaConfig,
  ClipboardLayoutSnapshotsPattern,
  ClipboardLayoutSnapshotsPositivePxPattern,
  ClipboardLayoutSnapshotsScriptStyleXmpSet,
  ClipboardLayoutSnapshotsStrokeStrokeWidthStrokeLinecapSet,
  normalizeComputedStyleCarry,
  normalizeFrozenLayoutStyle,
  normalizePasteScale,
  normalizeSvgStrokeProperties,
  parseElementMoveSnapshot,
  parseGroupLayoutSnapshot,
  parseGroupMoveSnapshot,
  parsePastedElementKinds,
  parsePastedElementRects,
  parseVectorElements,
};
export function installEditorClipboardLayoutSnapshots(): () => void {
  return () => {
    ClipboardLayoutSnapshotsMarginGridAreaConfig = {
      margin: "0px",
      "grid-area": "auto",
    };
  };
}
