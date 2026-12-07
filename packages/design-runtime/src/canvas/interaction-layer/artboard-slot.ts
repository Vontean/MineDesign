import type { ReactNode } from "react";
import { shouldShowArtboardFaceOverlay } from '../chrome';
import { shouldHideArtboardTitle } from '../pending-artboards';
import { isPreviewHighlighted } from '../preview-mounting';
import type { Artboard } from '../../contracts/canvas';

export interface ArtboardSlot {
  isFocused: boolean;
  isSelected: boolean;
  isFrameless: boolean;
  isEntered: boolean;
  isEmptyPieces: boolean;
  isKeyboardInside: boolean;
  isComponent: boolean;
  displayTitle: string;
  isPlaying: boolean;
  usesFaceOverlay: boolean;
  usesSetOverlay: boolean;
  chromeKind: "face-overlay" | "set-overlay" | "focus-overlay";
  isHeldCover: boolean;
  isMountDelayed: boolean;
  canFocusArtboard: boolean;
  shouldShowFocusOverlay: boolean;
  aboveDistance: number | undefined;
  shouldHideTitle: boolean;
  isLive: boolean;
  phoneHeaderTheme: { bg: string; lightInk: boolean } | null;
  hasCoverOverlay: boolean;
  noticeContent: ReactNode;
}

/** 画板标题配色。 */
interface HeaderTheme {
  bg: string;
  lightInk: boolean;
}

/** 槽位对应的画板：这里只读取文件名与可选展示字段。 */
interface SlotSpec {
  file: string;
  frameless?: boolean;
  title?: string;
}

/** deriveArtboardSlot 的输入：画板规格与画布全局状态。 */
interface ArtboardSlotInput {
  spec: SlotSpec;
  focusedFile: string | null;
  selectedArtboards: ReadonlySet<string>;
  enteredFile: string | null;
  emptyPieces: unknown;
  keyboardInsideFile: string | null;
  linkedArtboards: ReadonlySet<string>;
  fullscreenFile: string | null;
  playingFile: string | null;
  canEditCanvas: boolean;
  isTouchPointer: boolean;
  armedTool: string | null | undefined;
  armedEmpty: unknown;
  hasSetMoveCommit: boolean;
  hasMultiGroupSelection: boolean;
  heldCover: string | null | undefined;
  isCanvasInteractive: boolean;
  shouldDelayArtboardMount: (spec: Artboard) => boolean;
  manifestArtboardCount: number;
  getAboveDistance: (file: string) => number | undefined;
  isPhoneCanvas: boolean;
  phone: boolean;
  renamingFile: string | null;
  tweaksOpenFile: string | null;
  hoveredFile: string | null;
  livePins: ReadonlySet<string> | null | undefined;
  usesCameraPortal: boolean;
  maxInteractivePreviewCount: number;
  mountedFiles: ReadonlySet<string>;
  overBudgetPreviewFile: string | null;
  artboardHeaderThemes: ReadonlyMap<string, HeaderTheme | null>;
  coverFiles: unknown;
  blockedFiles: ReadonlySet<string>;
  artboardNotice: ((file: string) => ReactNode) | null | undefined;
}

/**
 * 单个画板槽位的派生值：由画板规格与画布全局状态推导，不读写任何可变状态。
 * `overBudgetPreviewFile` 等渲染期值由调用端算好后传入。
 */
export function deriveArtboardSlot(input: ArtboardSlotInput): ArtboardSlot {
  const {
    spec, focusedFile, selectedArtboards, enteredFile, emptyPieces, keyboardInsideFile,
    linkedArtboards, fullscreenFile, playingFile,
    canEditCanvas, isTouchPointer, armedTool, armedEmpty, hasSetMoveCommit,
    hasMultiGroupSelection, heldCover, isCanvasInteractive, shouldDelayArtboardMount,
    manifestArtboardCount, getAboveDistance, isPhoneCanvas, phone, renamingFile, tweaksOpenFile, hoveredFile,
    livePins, usesCameraPortal, maxInteractivePreviewCount, mountedFiles, overBudgetPreviewFile,
    artboardHeaderThemes, coverFiles, blockedFiles, artboardNotice,
  } = input;
  const isFocused = spec.file === focusedFile;
  const isSelected = selectedArtboards.has(spec.file);
  const isFrameless = spec.frameless === true;
  const isEntered = isFrameless && enteredFile === spec.file;
  // 上级把 emptyPieces 声明为 unknown；它在调用点始终按文件名集合使用。
  const isEmptyPieces = isFrameless && ((emptyPieces as ReadonlySet<string> | null | undefined)?.has(spec.file) ?? false);
  const isKeyboardInside = keyboardInsideFile === spec.file;
  const isComponent = linkedArtboards.has(spec.file);
  const displayTitle = spec.title ?? spec.file.replace(/\.dc\.html$/, '');
  const isPlaying = spec.file === playingFile;
  const usesFaceOverlay =
    !isFrameless &&
    isFocused &&
    isSelected &&
    canEditCanvas &&
    !isTouchPointer &&
    (armedTool == null || armedTool === 'select') &&
    fullscreenFile == null;
  const usesSetOverlay =
    !isFrameless &&
    isFocused &&
    !isSelected &&
    canEditCanvas &&
    !isTouchPointer &&
    (armedTool == null || armedTool === 'select') &&
    fullscreenFile == null &&
    hasSetMoveCommit &&
    (hasMultiGroupSelection || armedEmpty === true);
  const chromeKind =
    usesFaceOverlay
      ? 'face-overlay'
      : usesSetOverlay
        ? 'set-overlay'
        : 'focus-overlay';
  const isHeldCover = heldCover === spec.file;
  // 上级的 shouldDelayArtboardMount 接收完整画板；这里的 spec 在调用点就是该画板。
  const isMountDelayed = shouldDelayArtboardMount(spec as Artboard) && !(isFocused && canEditCanvas);
  const canFocusArtboard = isCanvasInteractive && !isMountDelayed;
  const shouldShowFocusOverlay =
    canFocusArtboard &&
    !isPlaying &&
    (isFrameless
      ? !(isEntered && isFocused)
      : !isFocused || usesFaceOverlay || usesSetOverlay || isHeldCover);
  const aboveDistance =
    isFrameless || fullscreenFile != null
      ? undefined
      : getAboveDistance(spec.file);
  const shouldHideTitle = shouldHideArtboardTitle({
    phoneCanvas: isPhoneCanvas,
    selected: isSelected,
    renaming: renamingFile === spec.file,
    playing: isPlaying,
    tweaksOpen: tweaksOpenFile === spec.file,
    armedByTouch: isFocused && isTouchPointer,
    hovered: hoveredFile === spec.file,
  });
  const isLive =
    phone && fullscreenFile != null
      // isPreviewHighlighted 用可选链读取高亮集合，运行时 null 与 undefined 等价。
      ? isPreviewHighlighted(spec.file, fullscreenFile, livePins as ReadonlySet<string> | undefined)
      : (!usesCameraPortal && manifestArtboardCount <= maxInteractivePreviewCount) ||
        mountedFiles.has(spec.file) ||
        (isPhoneCanvas ? spec.file === overBudgetPreviewFile : isFocused || isPlaying) ||
        spec.file === fullscreenFile;
  const phoneHeaderTheme =
    isPhoneCanvas && !isLive && !isFrameless ? (artboardHeaderThemes.get(spec.file) ?? null) : null;
  // 上级把 coverFiles 声明为 unknown；它在调用点始终是按文件名的集合。
  const hasCoverOverlay =
    (coverFiles as ReadonlySet<string> | null | undefined)?.has(spec.file) === true &&
    shouldShowArtboardFaceOverlay({
      live: isLive,
      blocked: blockedFiles.has(spec.file),
      frameless: isFrameless,
      focused: isFocused,
      selected: isSelected,
      playing: isPlaying,
      fullWindow: fullscreenFile != null,
    });
  const noticeContent =
    fullscreenFile === spec.file ? (artboardNotice?.(spec.file) ?? null) : null;
  return {
    isFocused, isSelected, isFrameless, isEntered, isEmptyPieces, isKeyboardInside, isComponent,
    displayTitle, isPlaying, usesFaceOverlay, usesSetOverlay, chromeKind,
    isHeldCover, isMountDelayed, canFocusArtboard, shouldShowFocusOverlay, aboveDistance,
    shouldHideTitle, isLive, phoneHeaderTheme, hasCoverOverlay, noticeContent,
  };
}