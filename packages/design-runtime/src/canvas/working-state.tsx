import { resetCanvasFileUploads, setFilePublishHandler, uploadDesignFile, uploadDesignVideo, writeVersionedProjectFile } from "./file-uploads";
import { releaseGuardMs, travelCommitTimeoutMs, createElementMoveSessions, pointerDelta, randomSessionToken } from "./element-move-sessions";
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { Context } from "react";
import { CanvasWorkingLabelAnimationLabel, reactCanvasWorkingLabelAnimation } from "./working-label-animation";
import { load_react } from "../dependencies";
import { announce } from "../editor/accessibility/announcer";
import { canDecodeRasterImage } from "../editor/clipboard/image-validation";
import { parseDcHtmlDocument, sameDcTemplate } from "../editor/html/dc-document";
import { getDcPropsJson } from "../editor/html/dc-props";
import { uploadedVideoHtml } from "../editor/media/video-upload";
import { serializeStableModel } from "../editor/model/model-state";
import { canvasBoardSelection, selectionFromParts } from "../editor/selection/canvas-selection";
import { toModuleNamespace } from "../module-helpers";
import { claudeActivityStore } from "../platform/claude-activity";
import { truncateUtf16Safely } from "../platform/comments";
import { moveAnnotation, maxCanvasCoordinate as coordinateLimit, updateAnnotationAlt, updateAnnotationVideo } from "../platform/file-content";
import type { Artboard } from "../contracts/canvas";
import type { CanvasAnnotation } from "../contracts/canvas";
import type { EditorModelEntry, ModelHistoryKeeper } from "../contracts/editor-model";
import type { CanvasSelection, ElementSelectionEntry } from "../editor/selection/canvas-selection";
import type { SessionSelection } from "../contracts/canvas";
import type { UndoEntry } from "../editor/undo/history";
import type { CanvasAnnotation as ManifestCanvasAnnotation } from "./manifest-history";
import type { Point, Rectangle } from "../contracts/geometry";

import type { BoardSelection } from "../editor/selection/canvas-selection";
import type { ModuleNamespace } from "../module-helpers";

interface ImageDimensions {
  width: number;
  height: number;
}
interface PreviewResult {
  url: string | null;
  width?: number;
  height?: number;
}
interface ImagePreviewResult {
  url: string;
  width: number;
  height: number;
}
interface PreviewJobMessage {
  file: File;
  width: number;
  edge: number;
  maxChars: number;
}
interface PreviewWorkerMessage {
  unavailable?: boolean;
  threw?: boolean;
  url?: string | null;
  width?: number;
  height?: number;
}
interface PreviewJob {
  job: PreviewJobMessage;
  settle(result: "unavailable" | string | PreviewResult): void;
}
interface CanvasDropGhostState {
  key: string;
  file: string | null;
  need: number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  [key: string]: unknown;
}
interface CanvasDropGhostInput {
  file: string | null;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  [key: string]: unknown;
}
interface CanvasDropGhostView {
  key: string;
  file: string | null;
  page: string;
  x: number;
  y: number;
  w: number;
  h: number;
  [key: string]: unknown;
}
interface CanvasDropGhostHandle {
  replaced(): void;
  cancel(): void;
  landed(): void;
  move(x?: number, y?: number): void;
  place(rect?: Rectangle): void;
}
interface WorkingStateWords {
  ready(count: number): string;
  updated(count: number): string;
  changed(count: number): string;
}
interface WorkingStateDeps {
  words: WorkingStateWords;
  after(delayMs: number, onElapsed: () => void): () => void;
  say(message: string, ifIdle?: boolean, shouldAnnounce?: () => boolean | null): void;
  hush(): void;
  onBusy(busy: boolean): void;
}
interface WorkingStateController {
  busy(): boolean;
  set(isWorking: boolean, isEmpty: boolean, itemsSource: () => Map<string, unknown>): void;
  changed(shouldTrack: boolean, itemsSource: () => Map<string, unknown>): void;
  stop(): void;
}
interface WorkingCommitRecord {
  commit: () => Promise<boolean>;
  counts: boolean;
  applied: number;
  redoable: number;
  redoableBeforePush: number;
}

var internalKeyPrefix: string;
var CanvasWorkingStateConstant: number;
var announcementCooldownMs: number;
var CanvasWorkingStateRegistry: { graceMs?: number };
var CanvasWorkingStateFloorValue: number;
var CanvasWorkingStateLimit: number;
var CanvasWorkingStatePxPtPcConfig: Record<string, number>;
var CanvasWorkingStateItems: CanvasDropGhostState[];
var CanvasWorkingStateCache: Map<string, number>;
var CanvasWorkingStateSubscribers: Set<() => void>;
var CanvasWorkingStateMapValue: Array<Record<string, unknown>>;
var dropGhostCounter: number;
var CanvasWorkingStateHtml: string;
var imagePreviewWorker: Worker | null;
var imagePreviewWorkerUnavailable: boolean;
var imagePreviewQueue: PreviewJob[];
var CanvasWorkingStateJobState: PreviewJob | null;
var CanvasWorkingStateDelayMs: number;
var imagePreviewWorkerDeadline: ReturnType<typeof setTimeout> | undefined;
var maxPreviewEdge: number;
var maxPreviewChars: number;
var CanvasWorkingStateOnload: (blob: Blob) => Promise<string>;
var CanvasWorkingStateResolvedValue: number;
var CanvasWorkingStateWidth: (targetWidth: number, imageSize: ImageDimensions | null | undefined, fallback: number, minHeight: number, maxHeight: number) => number;
var CanvasWorkingStateReplace: (message: string) => string;
var CanvasWorkingStateHandler: (surface: string) => string;
var maxVideosPerDrop: number;
var CanvasWorkingStateJoin: (file: File) => string;
var CanvasWorkingStatePrint: (current: { print?: string; src?: string; video?: string } | undefined, printKey: string | undefined, next: { src?: string; video?: string }) => boolean;
var BoxcancelValue: string;
var pressStaleMs: number;
var reactCanvasWorkingState: ModuleNamespace<typeof import("react")>;
var keptFilesMax: number;
var writeSettleMs: number;
var loadLimitMs: number;
var CanvasWorkingStateKEEPFILESMAXWaitsConfig: { KEEP_FILES_MAX: number; waits: { writeSettleMs: number; loadLimitMs: number } };
var CanvasWorkingStateChangedStaleUnsavedSet: Set<string>;
var CanvasWorkingStateHas: (reason: string) => boolean;
var CanvasWorkingStateContext: Context<ModelHistoryKeeper | null>;
var createWorkingCommitRecord: (commit: () => Promise<boolean>, counts?: boolean) => WorkingCommitRecord;
var CanvasWorkingStateAddDeletePageAddConfig: Record<string, boolean>;
var isTextEditHistoryKind: (action: string) => boolean;
function createCanvasWorkingState(deps: WorkingStateDeps): WorkingStateController {
  let isWorking: boolean = false,
    isSessionActive: boolean = false,
    cancelFinishTimer: (() => void) | undefined,
    readItemsSource: () => Map<string, unknown> = (): Map<string, unknown> => new Map(),
    isDocEmpty: boolean = false,
    isBusy: boolean = false,
    hasAnnouncedBusy: boolean = false,
    hasIdleAnnouncement: boolean = false,
    isAnnouncementPending: boolean = false,
    hasChanges: boolean = false,
    wasEmptyAtStart: boolean = false,
    snapshotItems: Map<string, unknown> = new Map(),
    changedKeys: Set<string> = new Set(),
    confirmAnnouncement: () => boolean = (): boolean => (
      (isAnnouncementPending = false),
      (hasAnnouncedBusy = isBusy),
      isBusy || (hasIdleAnnouncement = false),
      isBusy
    ),
    updateBusyState: (isQuiet?: boolean) => void = (isQuiet?: boolean): void => {
      let nextBusy: boolean = (isWorking && isDocEmpty) || (isSessionActive && hasChanges);
      nextBusy !== isBusy && ((isBusy = nextBusy), deps.onBusy(nextBusy));
      !(!isBusy || hasAnnouncedBusy || isAnnouncementPending || (isQuiet && hasIdleAnnouncement)) &&
        (isQuiet
          ? (hasIdleAnnouncement = true)
          : ((isAnnouncementPending = true),
            deps.after(
              announcementCooldownMs,
              (): boolean => (isAnnouncementPending = false),
            )),
        deps.say(
          CanvasWorkingLabelAnimationLabel(),
          isQuiet,
          confirmAnnouncement,
        ));
    },
    finishSession: () => void = (): void => {
      cancelFinishTimer = undefined;
      let latestItems: Map<string, unknown> = readItemsSafely(readItemsSource);
      isSessionActive = false;
      snapshotItems = latestItems;
      updateBusyState(true);
      if (!hasChanges || (wasEmptyAtStart && countVisibleItems(latestItems) === 0)) {
        (hasAnnouncedBusy || hasIdleAnnouncement) && deps.hush();
        return;
      }
      let index: number = 0;
      for (let key of changedKeys) latestItems.has(key) && index++;
      deps.say(
        wasEmptyAtStart
          ? deps.words.ready(countVisibleItems(latestItems))
          : index > 0
            ? deps.words.updated(index)
            : deps.words.changed(countVisibleItems(latestItems)),
        false,
      );
    },
    isInternalKey: (key: string) => boolean = (key: string): boolean =>
      key.startsWith(internalKeyPrefix),
    countVisibleItems: (items: Map<string, unknown>) => number = (items: Map<string, unknown>): number => {
      let index: number = 0;
      for (let key of items.keys())
        isInternalKey(key) || index++;
      return index;
    },
    readItemsSafely: (readItems: () => Map<string, unknown>) => Map<string, unknown> = (readItems: () => Map<string, unknown>): Map<string, unknown> => {
      try {
        return readItems();
      } catch {
        return snapshotItems;
      }
    };
  return {
    busy: (): boolean => isBusy,
    set(isWorkingNow: boolean, isEmpty: boolean, itemsSource: () => Map<string, unknown>): void {
      readItemsSource = itemsSource;
      let hadPendingFinish: boolean = isWorkingNow && cancelFinishTimer !== undefined;
      // 保持原实现：hadPendingFinish 为真时计时器一定存在。
      hadPendingFinish && cancelFinishTimer!();
      hadPendingFinish && (cancelFinishTimer = undefined);
      let isNewSession: boolean = isWorkingNow && !isSessionActive,
        freshItems: Map<string, unknown> = isWorkingNow || isSessionActive ? readItemsSafely(readItemsSource) : snapshotItems;
      isNewSession &&
        ((hasAnnouncedBusy = false),
        (hasIdleAnnouncement = false),
        (isAnnouncementPending = false),
        (hasChanges = false),
        changedKeys.clear(),
        (wasEmptyAtStart = countVisibleItems(freshItems) === 0));
      isWorking = isWorkingNow;
      isWorkingNow && (isSessionActive = true);
      isDocEmpty = isEmpty;
      snapshotItems = freshItems;
      updateBusyState(!isNewSession);
      !isWorkingNow &&
        isSessionActive &&
        cancelFinishTimer === undefined &&
        (cancelFinishTimer = deps.after(CanvasWorkingStateConstant, finishSession));
    },
    changed(shouldTrack: boolean, itemsSource: () => Map<string, unknown>): void {
      if (!isSessionActive) return;
      readItemsSource = itemsSource;
      let latestItems: Map<string, unknown> = readItemsSafely(readItemsSource),
        hasItemChange: boolean = false;
      if (shouldTrack) {
        for (let [key, itemValue] of latestItems)
          (!snapshotItems.has(key) || !Object.is(snapshotItems.get(key), itemValue)) &&
            ((hasItemChange = true), isInternalKey(key) || changedKeys.add(key));
        for (let key of snapshotItems.keys())
          latestItems.has(key) || (hasItemChange = true);
        hasItemChange && (hasChanges = true);
      }
      snapshotItems = latestItems;
      hasItemChange && updateBusyState(false);
    },
    stop(): void {
      cancelFinishTimer?.();
      cancelFinishTimer = undefined;
      isWorking = false;
      isSessionActive = false;
      isBusy = false;
    },
  };
}
interface RemoteDocumentState {
  loadState?(): string;
  subscribe?(listener: (event?: { remote?: boolean }) => void): () => void;
}
function subscribeRemoteDocumentUpdates(
  documentState: unknown,
  onRemoteUpdate: (isRemote: boolean) => void,
): () => void {
  // 断言依据：调用方传的是带可选加载状态与订阅的文档对象。
  let lastState: string | undefined = (documentState as RemoteDocumentState).loadState?.();
  // 保持原实现：调用方总会传支持订阅的文档。
  return (documentState as RemoteDocumentState).subscribe!((event?: { remote?: boolean }): void => {
    let currentState: string | undefined = (documentState as RemoteDocumentState).loadState?.(),
      hasStateChanged: boolean = currentState !== lastState;
    lastState = currentState;
    onRemoteUpdate(event?.remote === true && !hasStateChanged);
  });
}
interface CanvasWorkingStateProps {
  doc: RemoteDocumentState;
  empty: boolean;
  items(): Map<string, unknown>;
  words: WorkingStateWords;
  onBusy(busy: boolean): void;
}
function useCanvasWorkingState(props: CanvasWorkingStateProps): null {
  let propsRef: { current: CanvasWorkingStateProps } = (0, reactCanvasWorkingLabelAnimation.useRef)(
    props,
  );
  propsRef.current = props;
  let stateRef: { current: WorkingStateController | null } = (0, reactCanvasWorkingLabelAnimation.useRef)(
    null,
  );
  stateRef.current ??= createCanvasWorkingState({
    words: {
      ready: (count: number): string => propsRef.current.words.ready(count),
      updated: (count: number): string =>
        propsRef.current.words.updated(count),
      changed: (count: number): string =>
        propsRef.current.words.changed(count),
    },
    after: (delayMs: number, onElapsed: () => void): (() => void) => {
      let timerId: ReturnType<typeof setTimeout> = setTimeout(
        onElapsed,
        delayMs === CanvasWorkingStateConstant
          ? (CanvasWorkingStateRegistry.graceMs ?? delayMs)
          : delayMs,
      );
      return (): void => clearTimeout(timerId);
    },
    say: (message: string, ifIdle?: boolean, shouldAnnounce?: () => boolean | null): void =>
      announce(
        shouldAnnounce ? (): string | null => (shouldAnnounce() ? message : null) : message,
        ifIdle
          ? {
              ifIdle: true,
            }
          : {},
      ),
    hush: (): void =>
      announce("", {
        ifIdle: true,
      }),
    onBusy: (isBusy: boolean): void => propsRef.current.onBusy(isBusy),
  });
  let current: WorkingStateController = stateRef.current,
    { doc: doc, empty: empty }: { doc: RemoteDocumentState; empty: boolean } = props,
    readItems: () => Map<string, unknown> = (): Map<string, unknown> => propsRef.current.items();
  (0, reactCanvasWorkingLabelAnimation.useEffect)(
    (): (() => void) =>
      subscribeRemoteDocumentUpdates(
        doc,
        (isRemote: boolean): void => current.changed(isRemote, readItems),
      ),
    [doc, current],
  );
  (0, reactCanvasWorkingLabelAnimation.useEffect)(
    (): (() => void) =>
      claudeActivityStore.subscribe(
        (): void =>
          current.set(
            claudeActivityStore.get() === "working",
            propsRef.current.empty,
            readItems,
          ),
      ),
    [current],
  );
  (0, reactCanvasWorkingLabelAnimation.useEffect)(
    (): void =>
      current.set(
        claudeActivityStore.get() === "working",
        empty,
        readItems,
      ),
    [current, empty],
  );
  (0, reactCanvasWorkingLabelAnimation.useEffect)(
    (): (() => void) => (
      propsRef.current.onBusy(current.busy()),
      (): void => {
        current.stop();
        propsRef.current.onBusy(false);
      }
    ),
    [current],
  );
  return null;
}
function isSvgFile(file: File): boolean {
  return file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
}
async function imageHeaderDimensions(file: File): Promise<ImageDimensions | null> {
  if (isSvgFile(file))
    try {
      return svgHeaderDimensions(await file.slice(0, 262144).text());
    } catch {
      return null;
    }
  let headerView: DataView;
  try {
    headerView = new DataView(await file.slice(0, 262144).arrayBuffer());
  } catch {
    return null;
  }
  return rasterImageDimensions(headerView);
}
function pngPhysicalDimensions(view: DataView): number | null {
  if (
    view.byteLength < 8 ||
    view.getUint32(0) !== 2303741511 ||
    view.getUint32(4) !== 218765834
  )
    return null;
  for (
    let count: number = 8;
    count + 12 <= view.byteLength;
    count += 12 + view.getUint32(count)
  ) {
    let chunkType: number = view.getUint32(count + 4);
    if (chunkType === 1229209940) return null;
    if (chunkType === 1883789683 && count + 17 <= view.byteLength)
      return view.getUint8(count + 16) === 1
        ? view.getUint32(count + 8)
        : null;
  }
  return null;
}
function rasterImageDimensions(source: ArrayBuffer | DataView): ImageDimensions | null {
  let view: DataView =
    source instanceof DataView
      ? new DataView(
          source.buffer,
          source.byteOffset,
          Math.min(source.byteLength, 262144),
        )
      : new DataView(source, 0, Math.min(source.byteLength, 262144));
  try {
    return parseRasterHeaderDimensions(view);
  } catch {
    return null;
  }
}
function parseRasterHeaderDimensions(view: DataView): ImageDimensions | null {
  if (view.byteLength < 10) return null;
  if (view.getUint32(0) === 2303741511 && view.getUint32(4) === 218765834)
    return view.getUint32(12) !== 1229472850
      ? null
      : validImageDimensions(view.getUint32(16), view.getUint32(20));
  if (view.getUint32(0) === 1195984440)
    return validImageDimensions(
      view.getUint16(6, true),
      view.getUint16(8, true),
    );
  if (
    view.getUint32(0) === 1380533830 &&
    view.getUint32(8) === 1464156752
  ) {
    let riffChunkType: number = view.getUint32(12);
    if (riffChunkType === 1448097880) {
      let canvasWidth: number =
          1 +
          (view.getUint8(24) |
            (view.getUint8(25) << 8) |
            (view.getUint8(26) << 16)),
        canvasHeight: number =
          1 +
          (view.getUint8(27) |
            (view.getUint8(28) << 8) |
            (view.getUint8(29) << 16));
      return validImageDimensions(canvasWidth, canvasHeight);
    }
    if (riffChunkType === 1448097824)
      return view.getUint8(23) !== 157 ||
        view.getUint8(24) !== 1 ||
        view.getUint8(25) !== 42
        ? null
        : validImageDimensions(
            view.getUint16(26, true) & 16383,
            view.getUint16(28, true) & 16383,
          );
    if (riffChunkType === 1448097868) {
      if (view.getUint8(20) !== 47) return null;
      let losslessBits: number = view.getUint32(21, true);
      return validImageDimensions(
        1 + (losslessBits & 16383),
        1 + ((losslessBits >> 14) & 16383),
      );
    }
    return null;
  }
  return view.getUint16(0) === 65496 ? jpegHeaderDimensions(view) : null;
}
function validImageDimensions(width: number, height: number): ImageDimensions | null {
  return width > 0 &&
    height > 0 &&
    width <= CanvasWorkingStateLimit &&
    height <= CanvasWorkingStateLimit
    ? {
        width: width,
        height: height,
      }
    : null;
}
function svgLengthToPixels(lengthText: string | null | undefined): number | null {
  if (lengthText == null) return null;
  let match: RegExpExecArray | null = /^\s*\+?(\d*\.?\d+)([a-z%]*)\s*$/i.exec(lengthText);
  if (!match) return null;
  let unitScale: number | undefined =
    CanvasWorkingStatePxPtPcConfig[(match[2] ?? "").toLowerCase()];
  return unitScale == null ? null : parseFloat(match[1] ?? "") * unitScale;
}
function svgAttributeValue(svgTag: string, attributeName: string): string | undefined {
  let match: RegExpExecArray | null = new RegExp(
    "(?<![\\w-])" + attributeName + `\\s*=\\s*("([^"]*)"|'([^']*)')`,
    "i",
  ).exec(svgTag);
  return match ? (match[2] ?? match[3]) : undefined;
}
function svgHeaderDimensions(svgSource: string): ImageDimensions | null {
  let tagMatch: RegExpExecArray | null = /<svg(?=[\s>])[^>]*/i.exec(svgSource);
  if (!tagMatch) return null;
  let tagText: string = tagMatch[0],
    width: number | null = svgLengthToPixels(svgAttributeValue(tagText, "width")),
    height: number | null = svgLengthToPixels(svgAttributeValue(tagText, "height"));
  if (width != null && height != null)
    return validImageDimensions(width, height);
  let viewBoxText: string | undefined = svgAttributeValue(tagText, "viewBox");
  if (viewBoxText == null) return null;
  let viewBoxNumbers: number[] = viewBoxText
    .trim()
    .split(/[\s,]+/)
    .map(parseFloat);
  return viewBoxNumbers.length !== 4 ||
    viewBoxNumbers.some((coordinate: number): boolean => !Number.isFinite(coordinate))
    ? null
    : validImageDimensions(viewBoxNumbers[2], viewBoxNumbers[3]);
}
function jpegHeaderDimensions(view: DataView): ImageDimensions | null {
  let count: number = 2,
    orientation: number = 1;
  for (; count + 4 <= view.byteLength; ) {
    if (view.getUint8(count) !== 255) return null;
    let marker: number = view.getUint8(count + 1);
    for (; marker === 255 && count + 2 < view.byteLength; ) {
      count++;
      marker = view.getUint8(count + 1);
    }
    if (marker === 1 || (marker >= 208 && marker <= 215)) {
      count += 2;
      continue;
    }
    if (marker === 217 || marker === 218) return null;
    let segmentLength: number = view.getUint16(count + 2);
    if (segmentLength < 2) return null;
    if (
      marker >= 192 &&
      marker <= 207 &&
      marker !== 196 &&
      marker !== 200 &&
      marker !== 204
    ) {
      let frameHeight: number = view.getUint16(count + 5),
        frameWidth: number = view.getUint16(count + 7),
        isRotated: boolean = orientation >= 5 && orientation <= 8;
      return validImageDimensions(
        isRotated ? frameHeight : frameWidth,
        isRotated ? frameWidth : frameHeight,
      );
    }
    if (
      marker === 225 &&
      segmentLength >= 16 &&
      view.getUint32(count + 4) === 1165519206
    )
      try {
        orientation =
          exifImageOrientation(view, count + 10, segmentLength - 8) ?? orientation;
      } catch {}
    count += 2 + segmentLength;
  }
  return null;
}
function exifImageOrientation(
  view: DataView,
  tiffStart: number,
  availableLength: number,
): number | null {
  let isInRange: (offset: number, length: number) => boolean = (offset: number, length: number): boolean =>
    offset >= 0 && offset + length <= availableLength;
  if (!isInRange(0, 8)) return null;
  let byteOrderMark: number = view.getUint16(tiffStart),
    isLittleEndian: boolean = byteOrderMark === 18761;
  if (
    (!isLittleEndian && byteOrderMark !== 19789) ||
    view.getUint16(tiffStart + 2, isLittleEndian) !== 42
  )
    return null;
  let ifdOffset: number = view.getUint32(tiffStart + 4, isLittleEndian);
  if (!isInRange(ifdOffset, 2)) return null;
  let entryCount: number = view.getUint16(tiffStart + ifdOffset, isLittleEndian);
  for (let index: number = 0; index < entryCount; index++) {
    let entryOffset: number = ifdOffset + 2 + index * 12;
    if (!isInRange(entryOffset, 12)) return null;
    if (view.getUint16(tiffStart + entryOffset, isLittleEndian) === 274) {
      let orientation: number = view.getUint16(tiffStart + entryOffset + 8, isLittleEndian);
      return orientation >= 1 && orientation <= 8 ? orientation : null;
    }
  }
  return null;
}
function notifyDropGhosts(): void {
  CanvasWorkingStateMapValue = CanvasWorkingStateItems.map(
    ({ need: need, ...props }: CanvasDropGhostState): Record<string, unknown> => props,
  );
  for (let notify of CanvasWorkingStateSubscribers) notify();
}
function removeDropGhost(ghost: CanvasDropGhostState): void {
  let ghostIndex: number = CanvasWorkingStateItems.indexOf(ghost);
  ghostIndex < 0 || (CanvasWorkingStateItems.splice(ghostIndex, 1), notifyDropGhosts());
}
function createDropGhost({ washless: washless, ...props }: CanvasDropGhostInput & { washless?: boolean }): CanvasDropGhostHandle {
  let length: number = CanvasWorkingStateItems.filter(
      (otherGhost: CanvasDropGhostState): boolean =>
        otherGhost.file != null &&
        otherGhost.file === props.file &&
        otherGhost.need !== 1 / 0,
    ).length,
    state: CanvasDropGhostState = {
      ...props,
      key: "dg-" + String(++dropGhostCounter),
      need:
        props.file == null || washless
          ? 1 / 0
          : (CanvasWorkingStateCache.get(props.file) ?? 0) + length + 1,
    };
  CanvasWorkingStateItems.push(state);
  notifyDropGhosts();
  return {
    replaced: (): void =>
      afterRendering((): void => removeDropGhost(state)),
    cancel: (): void => {
      if (CanvasWorkingStateItems.includes(state)) {
        for (let otherGhost of CanvasWorkingStateItems)
          otherGhost !== state &&
            otherGhost.file != null &&
            otherGhost.file === state.file &&
            otherGhost.need > state.need &&
            (otherGhost.need -= 1);
        removeDropGhost(state);
      }
    },
    landed: (): void => {
      setTimeout((): void => removeDropGhost(state), 700);
    },
    move: (x?: number, y?: number): void => {
      // 保持原实现：未传坐标时与原来一样把 undefined 写进占位状态。
      !CanvasWorkingStateItems.includes(state) ||
        (state.x === x && state.y === y) ||
        ((state.x = x as number), (state.y = y as number), notifyDropGhosts());
    },
    place: (rect?: Rectangle): void => {
      // 保持原实现：调用方总会传矩形，缺失时与原来一样抛错。
      !CanvasWorkingStateItems.includes(state) ||
        (state.x === rect!.x &&
          state.y === rect!.y &&
          state.w === rect!.w &&
          state.h === rect!.h) ||
        (Object.assign(state, rect), notifyDropGhosts());
    },
  };
}
function updateDropGhostDemand(file: string, pendingCount: number): void {
  let resolvedCount: number = Math.max(
    0,
    (CanvasWorkingStateCache.get(file) ?? 0) - pendingCount,
  );
  CanvasWorkingStateCache.set(file, pendingCount);
  resolvedCount > 0 &&
    CanvasWorkingStateItems.filter(
      (ghost: CanvasDropGhostState): boolean =>
        ghost.file === file && ghost.need !== 1 / 0,
    ).forEach((ghost: CanvasDropGhostState, index: number): void => {
      ghost.need = Math.max(index + 1, ghost.need - resolvedCount);
    });
  for (let ghostToRemove of CanvasWorkingStateItems.filter(
    (ghost: CanvasDropGhostState): boolean => ghost.file === file,
  ))
    pendingCount >= ghostToRemove.need &&
      afterRendering((): void => removeDropGhost(ghostToRemove));
}
function uploadingAnimationDelay(): string {
  return "-" + String(Date.now() % 1600) + "ms";
}
function getDropGhosts(): CanvasDropGhostView[] {
  // 断言依据：占位状态由 createDropGhost 生成，字段齐全。
  return CanvasWorkingStateMapValue as CanvasDropGhostView[];
}
function subscribeDropGhosts(listener: () => void): () => void {
  CanvasWorkingStateSubscribers.add(listener);
  return (): void => {
    CanvasWorkingStateSubscribers.delete(listener);
  };
}
function afterNextPaint(): Promise<void> {
  return new Promise((resolve: () => void): void => {
    typeof requestAnimationFrame == "function" &&
      requestAnimationFrame((): ReturnType<typeof setTimeout> => setTimeout(resolve, 0));
    setTimeout(resolve, 100);
  });
}
function afterRendering(render: () => void): void {
  typeof requestAnimationFrame == "function"
    ? afterNextPaint().then(render)
    : render();
}
function markDropPerformance(stage?: string): void {
  try {
    if (stage === "received")
      for (let entry of performance.getEntriesByType("mark"))
        entry.name.startsWith("dc-drop:") &&
          performance.clearMarks(entry.name);
    performance.mark("dc-drop:" + stage);
  } catch {}
}
function stopImagePreviewWorker(): void {
  clearTimeout(imagePreviewWorkerDeadline);
  imagePreviewWorkerUnavailable = true;
  imagePreviewWorker?.terminate();
  imagePreviewWorker = null;
  for (let job of [
    ...(CanvasWorkingStateJobState ? [CanvasWorkingStateJobState] : []),
    ...imagePreviewQueue.splice(0),
  ])
    job.settle("unavailable");
  CanvasWorkingStateJobState = null;
}
function runNextImagePreviewJob(): void {
  if (
    !(
      CanvasWorkingStateJobState !== null ||
      imagePreviewQueue.length === 0
    )
  ) {
    // 断言依据：上面的判断已确认队列非空。
    CanvasWorkingStateJobState = imagePreviewQueue.shift()!;
    try {
      imagePreviewWorker === null &&
        ((imagePreviewWorker = new Worker(
          URL.createObjectURL(
            new Blob([CanvasWorkingStateHtml], {
              type: "text/javascript",
            }),
          ),
        )),
        (imagePreviewWorker.onmessage = (event: MessageEvent<PreviewWorkerMessage>): void => {
          if (event.data.unavailable) return stopImagePreviewWorker();
          clearTimeout(imagePreviewWorkerDeadline);
          let job: PreviewJob | null = CanvasWorkingStateJobState;
          CanvasWorkingStateJobState = null;
          job?.settle(
            event.data.threw
              ? "unavailable"
              : {
                  url: event.data.url ?? null,
                  width: event.data.width ?? 0,
                  height: event.data.height ?? 0,
                },
          );
          runNextImagePreviewJob();
        }),
        (imagePreviewWorker.onerror = stopImagePreviewWorker),
        (imagePreviewWorker.onmessageerror = stopImagePreviewWorker));
      // 函数开头刚从队列取出任务并写入 CanvasWorkingStateJobState。
      imagePreviewWorker.postMessage(CanvasWorkingStateJobState!.job);
      imagePreviewWorkerDeadline = setTimeout(
        stopImagePreviewWorker,
        CanvasWorkingStateDelayMs,
      );
    } catch {
      stopImagePreviewWorker();
    }
  }
}
function previewImageInWorker(
  file: File,
  width: number,
  edge: number,
  maxChars: number,
): Promise<"unavailable" | PreviewResult> {
  return imagePreviewWorkerUnavailable ||
    typeof Worker === "undefined" ||
    typeof OffscreenCanvas === "undefined"
    ? Promise.resolve("unavailable")
    : new Promise((resolve: (result: "unavailable" | PreviewResult) => void): void => {
        imagePreviewQueue.push({
          job: {
            file: file,
            width: width,
            edge: edge,
            maxChars: maxChars,
          },
          settle: resolve,
        });
        runNextImagePreviewJob();
      });
}
function encodeImagePreview(
  canvas: HTMLCanvasElement,
  quality: number,
  maxChars: number = 0,
): string {
  let source: HTMLCanvasElement = canvas,
    text: string = "image/webp",
    currentQuality: number = quality,
    dataUrl: string = source.toDataURL(text, currentQuality);
  if (!dataUrl.startsWith("data:image/webp")) {
    let fallbackCanvas: HTMLCanvasElement = document.createElement("canvas");
    fallbackCanvas.width = source.width;
    fallbackCanvas.height = source.height;
    let context2d: CanvasRenderingContext2D | null = fallbackCanvas.getContext("2d");
    context2d &&
      ((context2d.fillStyle = "#fff"),
      context2d.fillRect(0, 0, fallbackCanvas.width, fallbackCanvas.height),
      context2d.drawImage(source, 0, 0));
    source = fallbackCanvas;
    text = "image/jpeg";
    dataUrl = source.toDataURL(text, currentQuality);
  }
  for (; maxChars && dataUrl.length > maxChars && currentQuality > 0.3; ) {
    currentQuality -= 0.1;
    dataUrl = source.toDataURL(text, currentQuality);
  }
  if (maxChars && dataUrl.length > maxChars) {
    let halfCanvas: HTMLCanvasElement = document.createElement("canvas");
    halfCanvas.width = source.width >> 1 || 1;
    halfCanvas.height = source.height >> 1 || 1;
    halfCanvas
      .getContext("2d")
      ?.drawImage(source, 0, 0, halfCanvas.width, halfCanvas.height);
    dataUrl = halfCanvas.toDataURL(text, currentQuality);
  }
  return dataUrl;
}
function imagePreviewDecodeWidth(dimensions: ImageDimensions | null | undefined): number {
  let downscaleFactor: number = dimensions
    ? Math.max(
        1,
        Math.ceil(
          Math.max(dimensions.width, dimensions.height) / maxPreviewEdge,
        ),
      )
    : 1;
  if (dimensions == null || downscaleFactor === 1) return 0;
  let scaledWidth: number = Math.max(1, Math.round(dimensions.width / downscaleFactor)),
    aspectRatio: number = dimensions.width / dimensions.height;
  return scaledWidth * scaledWidth * Math.max(aspectRatio, 1 / aspectRatio) > 67108864
    ? 0
    : scaledWidth;
}
function reconcileImageDimensions(
  headerSize: ImageDimensions | null | undefined,
  decodedSize: ImageDimensions,
): ImageDimensions {
  return headerSize == null
    ? {
        width: decodedSize.width,
        height: decodedSize.height,
      }
    : Math.abs(
          Math.log(
            (decodedSize.width / decodedSize.height) * (headerSize.width / headerSize.height),
          ),
        ) < 0.02 && Math.abs(Math.log(headerSize.width / headerSize.height)) > 0.04
      ? {
          width: headerSize.height,
          height: headerSize.width,
        }
      : headerSize;
}
interface PreviewHints {
  sized?: boolean;
  head?: unknown;
}
async function previewImageFile(
  file: File,
  hints: PreviewHints = {},
): Promise<ImagePreviewResult | null> {
  if (isSvgFile(file))
    return file.size > CanvasWorkingStateFloorValue
      ? null
      : previewSvgFile(file);
  let [canDecode, headerSize]: [boolean, ImageDimensions | null] = await Promise.all([
    hints.sized ?? canDecodeRasterImage(file),
    hints.head !== undefined
      // 断言依据：调用方传入画板头部量到的尺寸或 null。
      ? (hints.head as ImageDimensions | null)
      : imageHeaderDimensions(file).catch((): null => null),
  ]);
  if (!canDecode) return null;
  let decodeWidth: number = imagePreviewDecodeWidth(headerSize),
    preview: "unavailable" | PreviewResult = await previewImageInWorker(
      file,
      decodeWidth,
      maxPreviewEdge,
      maxPreviewChars,
    );
  preview === "unavailable"
    ? (preview = await decodeRasterPreview(file, decodeWidth))
    : preview.url != null && markDropPerformance("worker");
  return preview.url == null
    ? null
    : {
        url: preview.url,
        // 断言依据：预览结果来自画板预览编码，带宽高（可能为 0）。
        ...reconcileImageDimensions(headerSize, preview as ImageDimensions),
      };
}
async function decodeRasterPreview(
  file: File,
  decodeWidth: number,
): Promise<PreviewResult> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await (decodeWidth > 0
      ? createImageBitmap(file, {
          resizeWidth: decodeWidth,
          resizeQuality: "medium",
        }).catch((): Promise<ImageBitmap> => createImageBitmap(file))
      : createImageBitmap(file));
  } catch {
    return {
      url: null,
      width: 0,
      height: 0,
    };
  }
  try {
    let downscaleFactor: number = Math.max(
        1,
        Math.ceil(
          Math.max(bitmap.width, bitmap.height) / maxPreviewEdge,
        ),
      ),
      scaledWidth: number = Math.max(1, Math.round(bitmap.width / downscaleFactor)),
      scaledHeight: number = Math.max(1, Math.round(bitmap.height / downscaleFactor)),
      previewUrl: string | null =
        (await encodeOffscreenPreview(bitmap, scaledWidth, scaledHeight)) ??
        encodeCanvasPreview(bitmap, scaledWidth, scaledHeight);
    return {
      url:
        previewUrl != null && previewUrl.length <= maxPreviewChars
          ? previewUrl
          : null,
      width: bitmap.width,
      height: bitmap.height,
    };
  } finally {
    bitmap.close();
  }
}
async function encodeOffscreenPreview(
  bitmap: ImageBitmap,
  width: number,
  height: number,
): Promise<string | null> {
  if (typeof OffscreenCanvas === "undefined") return null;
  try {
    let canvas: OffscreenCanvas = new OffscreenCanvas(width, height);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
    for (let quality: number = 0.8; quality > 0.25; quality -= 0.1) {
      let blob: Blob = await canvas.convertToBlob({
        type: "image/webp",
        quality: quality,
      });
      if (blob.type !== "image/webp") return null;
      let dataUrl: string = await CanvasWorkingStateOnload(blob);
      if (dataUrl.length <= maxPreviewChars) return dataUrl;
    }
    let halfCanvas: OffscreenCanvas = new OffscreenCanvas(
      width >> 1 || 1,
      height >> 1 || 1,
    );
    halfCanvas
      .getContext("2d")
      ?.drawImage(canvas, 0, 0, halfCanvas.width, halfCanvas.height);
    return await CanvasWorkingStateOnload(
      await halfCanvas.convertToBlob({
        type: "image/webp",
        quality: 0.3,
      }),
    );
  } catch {
    return null;
  }
}
function encodeCanvasPreview(
  bitmap: CanvasImageSource,
  width: number,
  height: number,
): string | null {
  let canvas: HTMLCanvasElement = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  let context2d: CanvasRenderingContext2D | null = canvas.getContext("2d");
  return context2d
    ? (context2d.drawImage(bitmap, 0, 0, width, height),
      encodeImagePreview(canvas, 0.8, maxPreviewChars))
    : null;
}
async function previewSvgFile(file: File): Promise<ImagePreviewResult | null> {
  try {
    let image: HTMLImageElement = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await file.text())}`;
    await image.decode();
    let naturalWidth: number = image.naturalWidth,
      naturalHeight: number = image.naturalHeight;
    if (!(naturalWidth > 0) || !(naturalHeight > 0)) return null;
    let downscaleFactor: number = Math.max(
        1,
        Math.ceil(
          Math.max(naturalWidth, naturalHeight) /
            maxPreviewEdge,
        ),
      ),
      scaledWidth: number = Math.max(1, Math.round(naturalWidth / downscaleFactor)),
      scaledHeight: number = Math.max(1, Math.round(naturalHeight / downscaleFactor)),
      canvas: HTMLCanvasElement = document.createElement("canvas");
    canvas.width = scaledWidth;
    canvas.height = scaledHeight;
    let context2d: CanvasRenderingContext2D | null = canvas.getContext("2d");
    if (!context2d) return null;
    context2d.drawImage(image, 0, 0, scaledWidth, scaledHeight);
    let previewUrl: string = encodeImagePreview(
      canvas,
      0.8,
      maxPreviewChars,
    );
    return previewUrl.length <= maxPreviewChars
      ? {
          url: previewUrl,
          width: naturalWidth,
          height: naturalHeight,
        }
      : null;
  } catch {
    return null;
  }
}
function positionedVideoHtml(
  src: string,
  attrs: { width: number; height: number },
  rect: { left: number; top: number; w: number },
  label: string,
): string {
  return uploadedVideoHtml(src, {
    ...attrs,
    style: `position: absolute; left: ${String(rect.left)}px; top: ${String(rect.top)}px; width: ${String(rect.w)}px; height: auto`,
    label: label,
  });
}
function videoFileTitle(file: { name: string }): string {
  return (
    truncateUtf16Safely(
      file.name.replace(/\.[^.]*$/, "").trim(),
      60,
    ) || "Video"
  );
}
interface UploadedVideo {
  src?: string;
  h?: number;
  video?: string;
  alt?: string;
}
function uploadedVideoAnnotation(
  annotation: ManifestCanvasAnnotation,
  upload: UploadedVideo,
): ManifestCanvasAnnotation {
  return updateAnnotationAlt(
    updateAnnotationVideo(
      {
        ...annotation,
        src: upload.src,
        ...(upload.h !== undefined
          ? {
              h: upload.h,
            }
          : {}),
      },
      upload.video,
    ),
    upload.alt,
  );
}
function isSessionCancelMessage(message: string | null | undefined, key: string | null | undefined): boolean {
  return (
    message != null && key != null && message === BoxcancelValue + key
  );
}
interface PressRecord {
  file: string;
  key: string;
  live: boolean;
  prior: unknown;
  at: number;
  cancelling?: boolean;
}
interface CancelEvent {
  type: string;
  file?: string;
  key?: string;
}
interface CancelStatus {
  busy: boolean;
  focusedFile?: string | null;
  selection?: CanvasSelection | null;
  now: number;
  frameFocused?: boolean;
}
interface CancellationResult {
  rec: PressRecord | null | undefined;
  restore: unknown;
  cancelKey: string | null;
}
function reduceSessionCancellation(
  record: PressRecord | null | undefined,
  event: CancelEvent,
  status: CancelStatus,
): CancellationResult {
  let state: CancellationResult = {
    rec: record,
    restore: null,
    cancelKey: null,
  };
  return event.type === "escape"
    ? !record || !record.live || record.cancelling || status.busy
      ? state
      : {
          rec: {
            ...record,
            cancelling: true,
          },
          restore: null,
          cancelKey: record.key,
        }
    : event.file !== status.focusedFile
      ? state
      : event.type === "press"
        ? status.busy
          ? state
          : {
              // 保持原实现：press 事件总带 file 与 key。
              rec: {
                file: event.file!,
                key: event.key!,
                live: false,
                prior: status.selection,
                at: status.now,
              },
              restore: null,
              cancelKey: null,
            }
        : !record || record.file !== event.file || record.key !== event.key
          ? state
          : event.type === "live"
            ? status.busy ||
              status.now - record.at > pressStaleMs
              ? {
                  rec: null,
                  restore: null,
                  cancelKey: null,
                }
              : {
                  rec: {
                    ...record,
                    live: true,
                  },
                  restore: null,
                  cancelKey: null,
                }
            : event.type === "end"
              ? {
                  rec: null,
                  restore: null,
                  cancelKey: null,
                }
              : !record.live ||
                  status.busy ||
                  !(record.cancelling || status.frameFocused)
                ? {
                    rec: null,
                    restore: null,
                    cancelKey: null,
                  }
                : {
                    rec: null,
                    restore: record.prior,
                    cancelKey: null,
                  };
}
type HistoryDirection = "undo" | "redo";
interface HistoryPart {
  file: string;
  depth: number;
  floor: number;
}
interface HistoryEntry {
  parts: HistoryPart[];
  atomic?: boolean;
  bound?: string;
  holder?: string;
}
interface ActiveHistoryGroup {
  files: Set<string>;
  taken: Set<string>;
  waiting: Set<string>;
  entry: HistoryEntry | null;
  atomic?: boolean;
  bound?: string;
  holder?: string;
}
interface HistoryGroupOptions {
  waiting?: readonly string[];
  bound?: string;
  atomic?: boolean;
  holder?: string;
}
interface EditSessionHost {
  floor?(file: string): number | null | undefined;
  depths(file: string): number | null | undefined;
  redos?(file: string): number | null | undefined;
  apply(file: string, direction: HistoryDirection, keep?: boolean): unknown;
  dropRedo?(file: string, depth: number): void;
  cutUndo?(file: string, depth: number): void;
  onAtomicRefused?(bound: string | undefined, reason: string, outcome?: string, holderFile?: string): void;
  onBoundApplied?(bound: string, direction: HistoryDirection): void;
}
interface EditSessionGroup {
  end(): void;
  admit(file: string): void;
  settled(file: string): void;
  discard(file: string): (() => void) | null;
}
interface EditSessionManager {
  reportPush(file: string): void;
  group(files: Iterable<string>, groupOptions?: HistoryGroupOptions): EditSessionGroup;
  canUndo(): boolean;
  canRedo(): boolean;
  undoFile(): string | null;
  redoFile(): string | null;
  undo(): string;
  redo(): string;
  busy(): boolean;
  settle(): void;
  staleBound(direction: string): string | null;
  headBound(direction: string): string | null;
  forget(file: string): void;
  clearRedo(): () => void;
  subscribe(listener: () => void): () => void;
}
type PartPredicate = (part: HistoryPart) => boolean;
function createEditSessionManager(host: EditSessionHost): EditSessionManager {
  let undoStack: HistoryEntry[] = [],
    redoStack: HistoryEntry[] = [],
    isApplying: boolean = false,
    index: number = 0,
    pushCount: number = 0,
    refusedEntries: WeakSet<HistoryEntry> = new WeakSet(),
    activeGroup: ActiveHistoryGroup | null = null,
    isSettling: boolean = false,
    markSettling: () => void = (): void => {
      isSettling = true;
      queueMicrotask((): void => {
        isSettling = false;
      });
    },
    listeners: Set<() => void> = new Set(),
    notifyListeners: () => void = (): void => {
      for (let listener of listeners) listener();
    },
    readFloor: (file: string) => number = (file: string): number =>
      host.floor?.(file) ?? 0,
    effectiveDepth: (part: HistoryPart) => number = (part: HistoryPart): number => {
      let floor: number = readFloor(part.file);
      return floor < part.floor
        ? 0
        : Math.max(0, part.depth - (floor - part.floor));
    },
    isUndoable: PartPredicate = (part: HistoryPart): boolean => {
      let depth: number | null | undefined = host.depths(part.file);
      return depth != null && depth > 0 && depth === effectiveDepth(part);
    },
    isRedoable: PartPredicate = (part: HistoryPart): boolean => {
      let depth: number | null | undefined = host.depths(part.file);
      return (
        depth != null &&
        effectiveDepth(part) > 0 &&
        depth === effectiveDepth(part) - 1 &&
        (host.redos?.(part.file) ?? 1) > 0
      );
    },
    entryMatches: (entry: HistoryEntry, predicate: PartPredicate) => boolean = (entry: HistoryEntry, predicate: PartPredicate): boolean =>
      entry.atomic
        ? entry.parts.every(predicate)
        : entry.parts.some(predicate),
    reportAtomicRefusal: (
      entry: HistoryEntry,
      reason: string,
      once?: boolean,
      outcome?: string,
      holderFile?: string,
    ) => void = (
      entry: HistoryEntry,
      reason: string,
      once: boolean = false,
      outcome?: string,
      holderFile?: string,
    ): void => {
      if (once && refusedEntries.has(entry)) return;
      reason === "stale" && refusedEntries.add(entry);
      let bound: string | undefined = entry.bound;
      queueMicrotask(
        (): void => host.onAtomicRefused?.(bound, reason, outcome, holderFile),
      );
    },
    isEntryUsable: (entry: HistoryEntry, predicate: PartPredicate) => boolean = (entry: HistoryEntry, predicate: PartPredicate): boolean =>
      !refusedEntries.has(entry) && entryMatches(entry, predicate),
    splitEntry: (
      entry: HistoryEntry,
      direction: HistoryDirection,
      predicate: PartPredicate,
    ) => HistoryEntry | null = (
      entry: HistoryEntry,
      direction: HistoryDirection,
      predicate: PartPredicate,
    ): HistoryEntry | null => {
      let livingParts: HistoryPart[] = entry.parts.filter(predicate);
      if (livingParts.length === entry.parts.length)
        return {
          parts: livingParts,
          atomic: true,
          ...(entry.holder !== undefined
            ? {
                holder: entry.holder,
              }
            : {}),
        };
      if (entry.holder === undefined) return null;
      let remainingParts: HistoryPart[] = livingParts.filter(
        (part: HistoryPart): boolean =>
          direction === "undo"
            ? part.file !== entry.holder
            : part.file === entry.holder,
      );
      return remainingParts.length > 0
        ? {
            parts: remainingParts,
          }
        : null;
    },
    entryOutcome: (
      entry: HistoryEntry,
      direction: HistoryDirection,
      predicate: PartPredicate,
    ) => string = (
      entry: HistoryEntry,
      direction: HistoryDirection,
      predicate: PartPredicate,
    ): string => {
      let split: HistoryEntry | null = splitEntry(entry, direction, predicate);
      return split
        ? split.atomic
          ? "whole"
          : direction === "undo"
            ? "others"
            : "holder"
        : "nothing";
    },
    findHolderPart: (entry: HistoryEntry, predicate: PartPredicate) => HistoryPart | undefined = (entry: HistoryEntry, predicate: PartPredicate): HistoryPart | undefined => {
      if (
        entry.holder === undefined ||
        splitEntry(entry, "undo", predicate)?.atomic
      )
        return;
      let holder: HistoryPart | undefined = entry.parts.find(
          (part: HistoryPart): boolean => part.file === entry.holder,
        ),
        holderDepth: number | null | undefined = holder ? host.depths(holder.file) : null;
      return holder &&
        holderDepth != null &&
        effectiveDepth(holder) > 0 &&
        holderDepth >= effectiveDepth(holder)
        ? holder
        : undefined;
    },
    dropStaleRedo: (parts: HistoryPart[]) => HistoryPart[] = (parts: HistoryPart[]): HistoryPart[] => {
      if (!host.dropRedo) return [];
      let staleParts: HistoryPart[] = parts.filter((part: HistoryPart): boolean => {
        let depth: number | null | undefined = host.depths(part.file);
        return depth != null && depth < effectiveDepth(part);
      });
      for (let part of staleParts)
        host.dropRedo(part.file, effectiveDepth(part));
      return staleParts;
    },
    dropStaleRedoExcept: (parts: HistoryPart[], file?: string) => HistoryPart[] = (parts: HistoryPart[], file?: string): HistoryPart[] =>
      parts.length < 2
        ? []
        : dropStaleRedo(
            parts.filter(
              (part: HistoryPart): boolean => part.file !== file,
            ),
          ),
    pruneRedoEntries: (parts: HistoryPart[]) => void = (parts: HistoryPart[]): void => {
      let pendingParts: HistoryPart[] = [...parts];
      for (; pendingParts.length > 0; ) {
        let currentParts: HistoryPart[] = pendingParts,
          isCovered: PartPredicate = (part: HistoryPart): boolean =>
            currentParts.some(
              (other: HistoryPart): boolean =>
                other.file === part.file &&
                effectiveDepth(part) >= effectiveDepth(other),
            ),
          nextPending: HistoryPart[] = [],
          keptEntries: HistoryEntry[] = [];
        for (let entry of redoStack)
          entry.parts.some(isCovered)
            ? entry.atomic
              ? (reportAtomicRefusal(entry, "stale", false, "nothing"),
                nextPending.push(
                  ...dropStaleRedo(
                    entry.parts.filter(
                      (part: HistoryPart): boolean => !isCovered(part),
                    ),
                  ),
                ))
              : ((entry.parts = entry.parts.filter(
                  (part: HistoryPart): boolean => !isCovered(part),
                )),
                entry.parts.length > 0 && keptEntries.push(entry))
            : keptEntries.push(entry);
        redoStack = keptEntries;
        pendingParts = nextPending;
      }
    },
    trimStaleEntries: () => void = (): void => {
      if (isApplying || index > 0) return;
      let length: number = undoStack.length;
      for (
        ;
        length > 0 &&
        !undoStack[length - 1].atomic &&
        !entryMatches(undoStack[length - 1], isUndoable);

      )
        length--;
      length !== undoStack.length && (undoStack = undoStack.slice(0, length));
      let topUndo: HistoryEntry = undoStack[undoStack.length - 1];
      topUndo?.atomic &&
        !entryMatches(topUndo, isUndoable) &&
        reportAtomicRefusal(
          topUndo,
          "stale",
          true,
          entryOutcome(topUndo, "undo", isUndoable),
        );
      let redoLength: number = redoStack.length;
      for (
        ;
        redoLength > 0 &&
        !redoStack[redoLength - 1].atomic &&
        !entryMatches(redoStack[redoLength - 1], isRedoable);

      )
        redoLength--;
      redoLength !== redoStack.length && (redoStack = redoStack.slice(0, redoLength));
      let topRedo: HistoryEntry = redoStack[redoStack.length - 1];
      topRedo?.atomic &&
        !entryMatches(topRedo, isRedoable) &&
        reportAtomicRefusal(
          topRedo,
          "stale",
          true,
          entryOutcome(topRedo, "redo", isRedoable),
        );
    },
    applyEntry: (
      entry: HistoryEntry,
      direction: HistoryDirection,
      isUsable: PartPredicate,
    ) => Promise<boolean> = (
      entry: HistoryEntry,
      direction: HistoryDirection,
      isUsable: PartPredicate,
    ): Promise<boolean> => {
      let trackApply: (promise: Promise<unknown>) => Promise<boolean> = (promise: Promise<unknown>): Promise<boolean> => (
        (isApplying = true),
        promise
          .then(
            (): boolean => true,
            (): boolean => false,
          )
          .finally((): void => {
            isApplying = false;
            notifyListeners();
          })
      );
      if (entry.parts.length === 1) {
        let applyResult: unknown = host.apply(entry.parts[0].file, direction);
        return applyResult
          ? trackApply(Promise.resolve(applyResult))
          : Promise.resolve(true);
      }
      let orderedParts: HistoryPart[] =
        direction === "undo" ? [...entry.parts].reverse() : entry.parts;
      if (!entry.atomic)
        return trackApply(
          (async (): Promise<void> => {
            for (let part of orderedParts)
              isUsable(part) &&
                (await host.apply(part.file, direction, true));
          })(),
        );
      let reverseDirection: HistoryDirection = direction === "undo" ? "redo" : "undo",
        appliedParts: HistoryPart[] = [];
      return trackApply(
        (async (): Promise<void> => {
          for (let part of orderedParts) {
            let depthBefore: number | null | undefined = host.depths(part.file);
            if (!isUsable(part)) {
              for (let appliedPart of [...appliedParts].reverse())
                await host.apply(appliedPart.file, reverseDirection);
              throw new Error("atomic part went stale: " + part.file);
            }
            await host.apply(part.file, direction, true);
            let depthAfter: number | null | undefined = host.depths(part.file);
            if (
              depthBefore == null ||
              depthAfter == null ||
              depthAfter !== depthBefore + (direction === "undo" ? -1 : 1)
            ) {
              for (let appliedPart of [...appliedParts].reverse())
                await host.apply(appliedPart.file, reverseDirection);
              throw new Error("atomic part did not land: " + part.file);
            }
            appliedParts.push(part);
          }
        })(),
      );
    },
    notifyBoundApplied: (
      entry: HistoryEntry,
      direction: HistoryDirection,
      applyPromise: Promise<boolean>,
    ) => void = (
      entry: HistoryEntry,
      direction: HistoryDirection,
      applyPromise: Promise<boolean>,
    ): void => {
      let bound: string | undefined = entry.bound;
      bound === undefined ||
        !host.onBoundApplied ||
        applyPromise.then((didApply: boolean): void => {
          didApply &&
            setTimeout(
              (): void => host.onBoundApplied?.(bound, direction),
              0,
            );
        });
    };
  return {
    reportPush(file: string): void {
      let depth: number | null | undefined = host.depths(file);
      if (depth == null || depth <= 0) return;
      activeGroup &&
        !activeGroup.atomic &&
        !activeGroup.files.has(file) &&
        !activeGroup.taken.has(file) &&
        (activeGroup = null);
      pushCount += 1;
      let state: HistoryPart = {
          file: file,
          depth: depth,
          floor: readFloor(file),
        },
        joinsGroup: boolean =
          activeGroup != null &&
          activeGroup.files.has(file) &&
          !activeGroup.taken.has(file) &&
          !activeGroup.waiting.has(file);
      if (joinsGroup && activeGroup?.entry && undoStack.includes(activeGroup.entry)) {
        let entry: HistoryEntry = activeGroup.entry;
        entry.parts.push(state);
        let entryIndex: number = undoStack.indexOf(entry),
          laterEntries: HistoryEntry[] = undoStack.slice(entryIndex + 1);
        if (
          laterEntries.some(
            (laterEntry: HistoryEntry): boolean =>
              laterEntry.parts.some(
                (part: HistoryPart): boolean => part.file === file,
              ),
          )
        ) {
          let otherFiles: Set<string> = new Set(
              entry.parts
                .map((part: HistoryPart): string => part.file)
                .filter((otherFile: string): boolean => otherFile !== file),
            ),
            dependentEntries: HistoryEntry[] = laterEntries.filter(
              (laterEntry: HistoryEntry): boolean =>
                laterEntry.parts.some(
                  (part: HistoryPart): boolean => otherFiles.has(part.file),
                ),
            ),
            independentEntries: HistoryEntry[] = laterEntries.filter(
              (laterEntry: HistoryEntry): boolean => !dependentEntries.includes(laterEntry),
            ),
            dependentFiles: Set<string> = new Set(
              dependentEntries.flatMap(
                (laterEntry: HistoryEntry): string[] =>
                  laterEntry.parts.map(
                    (part: HistoryPart): string => part.file,
                  ),
              ),
            );
          !dependentFiles.has(file) &&
            !independentEntries.some(
              (laterEntry: HistoryEntry): boolean =>
                laterEntry.parts.some(
                  (part: HistoryPart): boolean => dependentFiles.has(part.file),
                ),
            ) &&
            (undoStack = [
              ...undoStack.slice(0, entryIndex),
              ...independentEntries,
              entry,
              ...dependentEntries,
            ]);
        }
      } else {
        let newEntry: HistoryEntry = {
          parts: [state],
          ...(joinsGroup && activeGroup?.bound !== undefined
            ? {
                bound: activeGroup.bound,
              }
            : {}),
          ...(joinsGroup && activeGroup?.atomic
            ? {
                atomic: true,
              }
            : {}),
          ...(joinsGroup && activeGroup?.atomic && activeGroup.holder !== undefined
            ? {
                holder: activeGroup.holder,
              }
            : {}),
        };
        joinsGroup && activeGroup && (activeGroup.entry = newEntry);
        let nextStack: HistoryEntry[] = [...undoStack, newEntry];
        for (let droppedEntry of nextStack.slice(
          0,
          Math.max(0, nextStack.length - 50),
        ))
          droppedEntry.atomic && reportAtomicRefusal(droppedEntry, "capped");
        undoStack = nextStack.slice(-50);
      }
      joinsGroup &&
        activeGroup &&
        (activeGroup.taken.add(file),
        activeGroup.taken.size === activeGroup.files.size && (activeGroup = null));
      redoStack = [];
      notifyListeners();
    },
    group(files: Iterable<string>, groupOptions?: HistoryGroupOptions): EditSessionGroup {
      let state: ActiveHistoryGroup = {
        files: new Set(files),
        taken: new Set(),
        waiting: new Set(groupOptions?.waiting ?? []),
        entry: null,
        ...(groupOptions?.bound !== undefined
          ? {
              bound: groupOptions.bound,
            }
          : {}),
        ...(groupOptions?.atomic
          ? {
              atomic: true,
            }
          : {}),
        ...(groupOptions?.atomic && groupOptions.holder !== undefined
          ? {
              holder: groupOptions.holder,
            }
          : {}),
      };
      activeGroup = state;
      return {
        end(): void {
          activeGroup === state && (activeGroup = null);
        },
        admit(file: string): void {
          state.waiting.delete(file);
        },
        settled(file: string): void {
          activeGroup !== state ||
            !state.files.has(file) ||
            (state.taken.add(file),
            state.taken.size === state.files.size && (activeGroup = null));
        },
        discard(file: string): (() => void) | null {
          let entry: HistoryEntry | null = state.entry,
            entryPart: HistoryPart | undefined =
              entry && undoStack.includes(entry)
                ? entry.parts.find(
                    (part: HistoryPart): boolean => part.file === file,
                  )
                : undefined;
          if (!entry || !entryPart || !isUndoable(entryPart)) return null;
          let savedEntry: HistoryEntry = {
            parts: entry.parts,
            atomic: entry.atomic,
            holder: entry.holder,
          };
          entry.parts = entry.parts.filter(
            (part: HistoryPart): boolean => part.file !== file,
          );
          file === entry.holder &&
            (delete entry.atomic, delete entry.holder);
          entry.parts.length === 0 &&
            (undoStack = undoStack.filter(
              (item: HistoryEntry): boolean => item !== entry,
            ));
          notifyListeners();
          return (): void => {
            entry.parts = savedEntry.parts;
            savedEntry.atomic && (entry.atomic = savedEntry.atomic);
            savedEntry.holder !== undefined && (entry.holder = savedEntry.holder);
            undoStack.includes(entry) || (undoStack = [...undoStack, entry].slice(-50));
            notifyListeners();
          };
        },
      };
    },
    canUndo(): boolean {
      trimStaleEntries();
      return undoStack.length > 0;
    },
    canRedo(): boolean {
      trimStaleEntries();
      return redoStack.length > 0;
    },
    undoFile(): string | null {
      trimStaleEntries();
      let topEntry: HistoryEntry = undoStack[undoStack.length - 1];
      return (
        [
          ...((topEntry?.atomic && !isEntryUsable(topEntry, isUndoable)
            ? splitEntry(topEntry, "undo", isUndoable)
            : topEntry
          )?.parts ?? []),
        ]
          .reverse()
          .find(isUndoable)?.file ?? null
      );
    },
    redoFile(): string | null {
      trimStaleEntries();
      let topEntry: HistoryEntry = redoStack[redoStack.length - 1];
      return (
        (topEntry?.atomic && !isEntryUsable(topEntry, isRedoable)
          ? splitEntry(topEntry, "redo", isRedoable)
          : topEntry
        )?.parts.find(isRedoable)?.file ?? null
      );
    },
    undo(): string {
      if (isApplying || isSettling) return "applied";
      let hadEntries: boolean = undoStack.length > 0;
      for (; undoStack.length > 0; ) {
        let entry: HistoryEntry = undoStack[undoStack.length - 1];
        undoStack = undoStack.slice(0, -1);
        if (
          entry.atomic
            ? !isEntryUsable(entry, isUndoable)
            : !entryMatches(entry, isUndoable)
        ) {
          if (entry.atomic) {
            let holder: HistoryPart | undefined = findHolderPart(entry, isUndoable);
            reportAtomicRefusal(
              entry,
              "stale",
              false,
              entryOutcome(entry, "undo", isUndoable),
              holder?.file,
            );
            let remaining: HistoryEntry | null = splitEntry(entry, "undo", isUndoable);
            holder && host.cutUndo?.(holder.file, effectiveDepth(holder));
            if (remaining) {
              undoStack = [...undoStack, remaining];
              continue;
            }
            notifyListeners();
            return "refused-atomic";
          }
          continue;
        }
        markSettling();
        let epoch: number = pushCount,
          applyPromise: Promise<boolean> = applyEntry(entry, "undo", isUndoable);
        entry.atomic && index++;
        notifyBoundApplied(entry, "undo", applyPromise);
        entry.atomic
          ? applyPromise
              .catch((): boolean => false)
              .then((didApply: boolean): void => {
                index--;
                didApply
                  ? pushCount === epoch
                    ? (redoStack = [...redoStack, entry].slice(-50))
                    : reportAtomicRefusal(entry, "stale", false, "nothing")
                  : pushCount === epoch
                    ? ((undoStack = [...undoStack, entry].slice(-50)),
                      reportAtomicRefusal(entry, "failed"))
                    : reportAtomicRefusal(entry, "stale", false, "nothing");
                notifyListeners();
              })
          : (redoStack = [...redoStack, entry].slice(-50));
        notifyListeners();
        return "applied";
      }
      notifyListeners();
      return hadEntries ? "skipped-all" : "empty";
    },
    redo(): string {
      if (isApplying || isSettling) return "applied";
      let hadEntries: boolean = redoStack.length > 0;
      for (; redoStack.length > 0; ) {
        let entry: HistoryEntry = redoStack[redoStack.length - 1];
        redoStack = redoStack.slice(0, -1);
        if (
          entry.atomic
            ? !isEntryUsable(entry, isRedoable)
            : !entryMatches(entry, isRedoable)
        ) {
          if (entry.atomic) {
            reportAtomicRefusal(
              entry,
              "stale",
              false,
              entryOutcome(entry, "redo", isRedoable),
            );
            let remaining: HistoryEntry | null = splitEntry(entry, "redo", isRedoable);
            if (remaining) {
              redoStack = [...redoStack, remaining];
              continue;
            }
            pruneRedoEntries(dropStaleRedoExcept(entry.parts));
            notifyListeners();
            return "refused-atomic";
          }
          continue;
        }
        markSettling();
        let epoch: number = pushCount,
          applyPromise: Promise<boolean> = applyEntry(entry, "redo", isRedoable);
        entry.atomic && index++;
        notifyBoundApplied(entry, "redo", applyPromise);
        entry.atomic
          ? applyPromise
              .catch((): boolean => false)
              .then((didApply: boolean): void => {
                index--;
                didApply
                  ? pushCount === epoch
                    ? (undoStack = [...undoStack, entry].slice(-50))
                    : reportAtomicRefusal(entry, "stale", false, "nothing")
                  : pushCount === epoch
                    ? ((redoStack = [...redoStack, entry].slice(-50)),
                      reportAtomicRefusal(entry, "failed"))
                    : reportAtomicRefusal(entry, "stale", false, "nothing");
                notifyListeners();
              })
          : (undoStack = [...undoStack, entry].slice(-50));
        notifyListeners();
        return "applied";
      }
      notifyListeners();
      return hadEntries ? "skipped-all" : "empty";
    },
    busy: (): boolean => isApplying || index > 0,
    settle: trimStaleEntries,
    staleBound(direction: string): string | null {
      let stack: HistoryEntry[] = direction === "undo" ? undoStack : redoStack,
        topEntry: HistoryEntry = stack[stack.length - 1];
      return topEntry?.atomic &&
        !isEntryUsable(topEntry, direction === "undo" ? isUndoable : isRedoable)
        ? (topEntry.bound ?? null)
        : null;
    },
    headBound(direction: string): string | null {
      trimStaleEntries();
      let stack: HistoryEntry[] = direction === "undo" ? undoStack : redoStack;
      return stack[stack.length - 1]?.bound ?? null;
    },
    forget(file: string): void {
      let staleRedoParts: HistoryPart[] = [],
        dropFile: (
          entries: HistoryEntry[],
          direction: HistoryDirection,
        ) => HistoryEntry[] = (
          entries: HistoryEntry[],
          direction: HistoryDirection,
        ): HistoryEntry[] => {
          for (let entry of entries)
            if (
              entry.atomic &&
              entry.parts.some(
                (part: HistoryPart): boolean => part.file === file,
              )
            ) {
              let remaining: HistoryEntry | null = splitEntry(
                  entry,
                  direction,
                  (part: HistoryPart): boolean => part.file !== file,
                ),
                holder: HistoryPart | undefined =
                  direction === "undo"
                    ? findHolderPart(
                        entry,
                        (part: HistoryPart): boolean => part.file !== file,
                      )
                    : undefined;
              reportAtomicRefusal(
                entry,
                "stale",
                false,
                remaining
                  ? direction === "undo"
                    ? "others"
                    : "holder"
                  : "nothing",
                holder?.file,
              );
              !remaining &&
                direction === "redo" &&
                staleRedoParts.push(...dropStaleRedoExcept(entry.parts, file));
              holder && host.cutUndo?.(holder.file, effectiveDepth(holder));
              entry.parts = remaining?.parts ?? [];
              delete entry.atomic;
              delete entry.bound;
              delete entry.holder;
            } else
              entry.parts = entry.parts.filter(
                (part: HistoryPart): boolean => part.file !== file,
              );
          return entries.filter(
            (part: HistoryEntry): boolean => part.parts.length > 0,
          );
        };
      undoStack = dropFile(undoStack, "undo");
      redoStack = dropFile(redoStack, "redo");
      pruneRedoEntries(staleRedoParts);
      activeGroup?.entry &&
        activeGroup.entry.parts.length === 0 &&
        (activeGroup.entry = null);
      notifyListeners();
    },
    clearRedo(): () => void {
      let savedRedo: HistoryEntry[] = redoStack;
      return savedRedo.length === 0
        ? (): void => {}
        : ((redoStack = []),
          notifyListeners(),
          (): void => {
            redoStack.length > 0 || ((redoStack = savedRedo), notifyListeners());
          });
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
  };
}
interface KeptStackSnapshot {
  entries: readonly KeptHistoryItem[];
  length: number;
}
type KeptHistoryItem = UndoEntry;
interface KeptHistoryState {
  src: string;
  undo: KeptHistoryItem[];
  redo: KeptHistoryItem[];
  undoFloor?: number;
  dirty?: boolean;
  adoptedMerge?: boolean;
  pendingScript?: unknown;
  pendingProps?: Record<string, string>;
  model: { rebuild(html: string): { serialize(): string } };
}
interface KeptRecord {
  state: KeptHistoryState;
  undo: KeptStackSnapshot;
  redo: KeptStackSnapshot;
  epoch: unknown;
  settled: boolean;
  chain: Promise<unknown>;
  loadStarted: boolean;
  waitingSince?: number;
}
interface SessionHistoryHost {
  onDrop(file: string, reason: string): void;
  inDocument(file: string): boolean;
  isProtected(file: string): boolean;
  writeSettleMs?: number;
  now(): number;
}
interface SessionHistory {
  setEpoch(newEpoch: unknown): void;
  keep(file: string, historyState: KeptHistoryState, loadPromise: Promise<unknown>, keptEpoch: unknown): boolean;
  decline(file: string): void;
  holds(file: string): boolean;
  heldFiles(): string[];
  read(file: string, field: string): number | null;
  peekEpoch(file: string): unknown;
  settledOf(file: string): boolean;
  whenSettled(file: string): Promise<boolean>;
  check(file: string, currentSource?: unknown): string;
  take(file: string, currentSource: string, currentEpoch: unknown): { undo: KeptHistoryItem[]; redo: KeptHistoryItem[]; undoFloor: number } | null;
  drop(file: string, reason: string): void;
  taint(files: Iterable<string>): void;
  prune(): void;
  clearAll(): void;
  clearRedo(): () => void;
  noteAbsorbed(file: string): void;
  noteLoadStart(file: string): void;
  loadStarted(file: string): boolean;
  waitedTooLong(file: string): boolean;
}
function createSessionHistory(host: SessionHistoryHost): SessionHistory {
  let entries: Map<string, KeptRecord> = new Map(),
    values: Set<string> = new Set(),
    epoch: unknown,
    dropEntry: (key: string, reason: string) => void = (key: string, reason: string): void => {
      entries.delete(key) && host.onDrop(key, reason);
    },
    isSameStack: (items: readonly KeptHistoryItem[], snapshot: KeptStackSnapshot) => boolean = (items: readonly KeptHistoryItem[], snapshot: KeptStackSnapshot): boolean =>
      items === snapshot.entries && items.length === snapshot.length,
    hasPropEntries: (state: KeptHistoryState) => boolean = (state: KeptHistoryState): boolean =>
      [...state.undo, ...state.redo].some(
        (source: KeptHistoryItem): boolean =>
          typeof source != "string" && source.kind === "prop",
      ),
    readPropDefault: (propsJson: string | null | undefined, propName: string) => unknown = (propsJson: string | null | undefined, propName: string): unknown => {
      try {
        return JSON.parse(propsJson ?? "")?.[propName]?.default;
      } catch {
        return;
      }
    },
    canReplayRedo: (state: KeptHistoryState, source: string) => boolean = (state: KeptHistoryState, source: string): boolean => {
      let currentProps: string | null | undefined = getDcPropsJson(source),
        seenProps: Set<string> = new Set();
      for (let item of [...state.redo].reverse())
        if (!(typeof item == "string" || item.kind !== "prop")) {
          if (item.before === undefined && !seenProps.has(item.prop)) {
            let currentDefault: unknown = readPropDefault(currentProps, item.prop);
            if (
              typeof currentDefault != "string" ||
              currentDefault !== readPropDefault(item.base, item.prop)
            )
              return false;
          }
          seenProps.add(item.prop);
        }
      return true;
    },
    compareKeptHistory: (
      file: string,
      kept: KeptRecord,
      currentSource?: unknown,
    ) => string = (
      file: string,
      kept: KeptRecord,
      currentSource?: unknown,
    ): string => {
      let state: KeptHistoryState = kept.state;
      if (!kept.settled) return "unsaved";
      if (state.adoptedMerge) return "merged";
      if (
        state.dirty ||
        state.pendingScript !== undefined ||
        Object.keys(state.pendingProps ?? {}).length > 0
      )
        return "unsaved";
      try {
        if (
          !isSameStack(state.undo, kept.undo) ||
          !isSameStack(state.redo, kept.redo)
        )
          return "stale";
        if (currentSource === undefined) return "changed";
        // 断言依据：画板页面给出的是文档源文本。
        let parsedDoc = parseDcHtmlDocument(currentSource as string);
        if (
          !parsedDoc ||
          !sameDcTemplate(currentSource as string, state.src) ||
          (hasPropEntries(state) &&
            getDcPropsJson(currentSource as string) !==
              getDcPropsJson(state.src))
        )
          return "changed";
        // 上面已排除 currentSource 为 undefined 的情况。
        if (!canReplayRedo(state, currentSource as string)) return "stale";
        // 断言依据：保留的历史状态就是编辑器模型条目，运行期写回用的是同一份数据。
        let stableModel: string = serializeStableModel(state as EditorModelEntry & KeptHistoryState);
        return parsedDoc.template === stableModel ||
          state.model.rebuild(parsedDoc.template).serialize() ===
            state.model.rebuild(stableModel).serialize()
          ? "same"
          : "changed";
      } catch (error: unknown) {
        console.warn(
          "[history-keeper] could not compare the kept history of " + file,
          error,
        );
        return "stale";
      }
    };
  return {
    setEpoch(newEpoch: unknown): void {
      epoch = newEpoch;
    },
    keep(
      file: string,
      historyState: KeptHistoryState,
      loadPromise: Promise<unknown>,
      keptEpoch: unknown,
    ): boolean {
      if (
        entries.has(file) ||
        values.has(file) ||
        !host.inDocument(file) ||
        keptEpoch === undefined ||
        keptEpoch !== epoch ||
        (historyState.undo.length === 0 && historyState.redo.length === 0) ||
        historyState.adoptedMerge
      )
        return false;
      let state: KeptRecord = {
          state: historyState,
          undo: {
            entries: historyState.undo,
            length: historyState.undo.length,
          },
          redo: {
            entries: historyState.redo,
            length: historyState.redo.length,
          },
          epoch: keptEpoch,
          settled: false,
          chain: Promise.resolve(),
          loadStarted: false,
        },
        markSettled: () => void = (): void => {
          state.settled = true;
        };
      for (
        state.chain = loadPromise.then(markSettled, markSettled),
          entries.set(file, state);
        entries.size > keptFilesMax;

      ) {
        let evictKey: string | undefined = [...entries.keys()].find(
          (key: string): boolean =>
            key !== file && !host.isProtected(key),
        );
        if (evictKey === undefined) {
          entries.delete(file);
          return false;
        }
        dropEntry(evictKey, "cap");
      }
      return true;
    },
    decline(file: string): void {
      let entry: KeptRecord | undefined = entries.get(file);
      if (!entry) return host.onDrop(file, "declined");
      entry.loadStarted = false;
      entry.waitingSince = undefined;
    },
    holds: (file: string): boolean => entries.has(file),
    heldFiles: (): string[] => [...entries.keys()],
    read(file: string, field: string): number | null {
      let keptState: KeptHistoryState | undefined = entries.get(file)?.state;
      return keptState
        ? field === "depth"
          ? keptState.undo.length
          : field === "redos"
            ? keptState.redo.length
            : (keptState.undoFloor ?? 0)
        : null;
    },
    peekEpoch: (file: string): unknown => entries.get(file)?.epoch,
    settledOf: (file: string): boolean =>
      entries.get(file)?.settled ?? false,
    whenSettled(file: string): Promise<boolean> {
      let entry: KeptRecord | undefined = entries.get(file);
      return entry
        ? new Promise((resolve: (settled: boolean) => void): void => {
            let timerId: ReturnType<typeof setTimeout> = setTimeout(
              (): void => resolve(false),
              host.writeSettleMs ??
                CanvasWorkingStateKEEPFILESMAXWaitsConfig.waits.writeSettleMs,
            );
            entry.chain.then((): void => {
              clearTimeout(timerId);
              resolve(true);
            });
          })
        : Promise.resolve(true);
    },
    check(file: string, currentSource?: unknown): string {
      let entry: KeptRecord | undefined = entries.get(file);
      return entry ? compareKeptHistory(file, entry, currentSource) : "gone";
    },
    take(file: string, currentSource: string, currentEpoch: unknown): { undo: KeptHistoryItem[]; redo: KeptHistoryItem[]; undoFloor: number } | null {
      let entry: KeptRecord | undefined = entries.get(file);
      if (!entry) return null;
      let comparison: string = compareKeptHistory(file, entry, currentSource),
        dropReason: string | null =
          comparison !== "same"
            ? comparison
            : currentEpoch !== entry.epoch
              ? "epoch"
              : null;
      return dropReason !== null
        ? (dropEntry(file, dropReason), null)
        : (entries.delete(file),
          {
            undo: [...entry.state.undo],
            redo: [...entry.state.redo],
            undoFloor: entry.state.undoFloor ?? 0,
          });
    },
    drop: dropEntry,
    taint(files: Iterable<string>): void {
      for (let file of files) values.add(file);
    },
    prune(): void {
      for (let file of [...entries.keys()])
        host.inDocument(file) || dropEntry(file, "gone");
    },
    clearAll(): void {
      for (let file of [...entries.keys()])
        dropEntry(file, "session");
    },
    clearRedo(): () => void {
      let items: Array<[string, KeptRecord, KeptHistoryItem[]]> = [],
        setRedo: (
          entry: KeptRecord,
          redoEntries: KeptHistoryItem[],
        ) => void = (
          entry: KeptRecord,
          redoEntries: KeptHistoryItem[],
        ): void => {
          entry.state.redo = redoEntries;
          entry.redo = {
            entries: redoEntries,
            length: redoEntries.length,
          };
        };
      for (let [file, entry] of entries)
        entry.state.redo.length === 0 ||
          !isSameStack(entry.state.redo, entry.redo) ||
          (items.push([file, entry, entry.state.redo]),
          setRedo(entry, []));
      return (): void => {
        for (let [file, entry, savedRedo] of items)
          entries.get(file) === entry &&
            isSameStack(entry.state.redo, entry.redo) &&
            entry.state.redo.length === 0 &&
            setRedo(entry, savedRedo);
      };
    },
    noteAbsorbed(file: string): void {
      let entry: KeptRecord | undefined = entries.get(file);
      entry && (entry.waitingSince ??= host.now());
    },
    noteLoadStart(file: string): void {
      let entry: KeptRecord | undefined = entries.get(file);
      entry &&
        ((entry.loadStarted = true), (entry.waitingSince ??= host.now()));
    },
    loadStarted: (file: string): boolean =>
      entries.get(file)?.loadStarted ?? false,
    waitedTooLong(file: string): boolean {
      let waitingSince: number | undefined = entries.get(file)?.waitingSince;
      return (
        waitingSince !== undefined &&
        host.now() - waitingSince >
          CanvasWorkingStateKEEPFILESMAXWaitsConfig.waits.loadLimitMs
      );
    },
  };
}
interface TextEditHistoryEpoch {
  epoch: unknown;
  clear: boolean;
}
function textEditHistoryEpoch(
  isEditing: boolean,
  keepsEpoch: boolean,
  epoch: unknown,
): TextEditHistoryEpoch {
  return isEditing
    ? {
        epoch: keepsEpoch ? epoch : undefined,
        clear: false,
      }
    : {
        epoch: undefined,
        clear: true,
      };
}
interface InlineHistoryPage {
  inDocument(file: string): boolean;
  currentSrc(file: string): unknown;
  afterExitGuard(callback: () => void): unknown;
  pageOfFile(file: string): string | undefined;
  mayShowPage(): boolean;
  openPage(): string;
  switchPage(page: string, file?: string): unknown;
  isFramed(file: string): boolean;
  say(message: Record<string, unknown>): void;
  startLoad(file: string): void;
}
interface InlineHistoryBridge extends EditSessionManager {
  group(files: Iterable<string>, groupOptions?: HistoryGroupOptions): EditSessionGroup;
}
function createInlineHistoryBridge(
  canvasHistory: EditSessionManager,
  keptHistory: SessionHistory,
  page: InlineHistoryPage,
): InlineHistoryBridge {
  let justApplied: boolean = false,
    isSwitching: boolean = false,
    stepCanvasHistory: (direction: string) => string = (direction: string): string => {
      let status: string = direction === "undo" ? canvasHistory.undo() : canvasHistory.redo();
      status === "applied" &&
        ((justApplied = true),
        queueMicrotask((): void => {
          justApplied = false;
        }));
      return status;
    },
    peekFile: (direction: string) => string | null = (direction: string): string | null =>
      direction === "undo" ? canvasHistory.undoFile() : canvasHistory.redoFile(),
    checkKept: (file: string) => string | null = (file: string): string | null => {
      if (!page.inDocument(file)) return "gone";
      let verdict: string = keptHistory.check(file, page.currentSrc(file));
      return verdict === "same" ? null : verdict;
    },
    scheduleFirstPress: (
      direction: string,
      file: string,
      openPage: string,
    ) => void = (
      direction: string,
      file: string,
      openPage: string,
    ): void => {
      isSwitching = true;
      page.afterExitGuard((): void => {
        isSwitching = false;
        let targetPage: string | undefined = page.pageOfFile(file);
        !page.mayShowPage() ||
          page.openPage() !== openPage ||
          peekFile(direction) !== file ||
          !keptHistory.holds(file) ||
          targetPage === undefined ||
          !page.inDocument(file) ||
          (page.switchPage(
            targetPage,
            page.isFramed(file) ? file : undefined,
          ),
          page.say({
            kind: "first-press",
            dir: direction,
            file: file,
            page: targetPage,
          }));
      });
    },
    stepHistory: (direction: string) => string = (direction: string): string => {
      if (justApplied) return "applied";
      for (;;) {
        let nextFile: string | null = peekFile(direction);
        if (nextFile === null || !keptHistory.holds(nextFile)) return stepCanvasHistory(direction);
        if (!page.inDocument(nextFile)) {
          keptHistory.drop(nextFile, "gone");
          canvasHistory.forget(nextFile);
          continue;
        }
        let openPage: string = page.openPage();
        if (page.pageOfFile(nextFile) === openPage) {
          keptHistory.waitedTooLong(nextFile)
            ? keptHistory.drop(nextFile, "load")
            : (keptHistory.noteAbsorbed(nextFile),
              page.startLoad(nextFile),
              page.say({
                kind: "loading",
                dir: direction,
                file: nextFile,
              }));
          return "deferred";
        }
        if (isSwitching || !page.mayShowPage()) return "deferred";
        let staleReason: string | null = keptHistory.settledOf(nextFile)
          ? checkKept(nextFile)
          : null;
        if (staleReason !== null) {
          keptHistory.drop(nextFile, staleReason);
          for (let heldFile of keptHistory.heldFiles()) {
            let heldReason: string | null = keptHistory.settledOf(heldFile)
              ? checkKept(heldFile)
              : null;
            heldReason !== null && keptHistory.drop(heldFile, heldReason);
          }
          return "deferred";
        }
        scheduleFirstPress(direction, nextFile, openPage);
        return "deferred";
      }
    };
  return {
    ...canvasHistory,
    group(files: Iterable<string>, groupOptions?: HistoryGroupOptions): EditSessionGroup {
      let items: string[] = [...files];
      (items.length > 1 ||
        groupOptions?.bound !== undefined ||
        groupOptions?.atomic) &&
        keptHistory.taint(items);
      return canvasHistory.group(items, groupOptions);
    },
    reportPush(file: string): void {
      keptHistory.holds(file) || canvasHistory.reportPush(file);
    },
    undo: (): string => stepHistory("undo"),
    redo: (): string => stepHistory("redo"),
  };
}
function recordSessionLoadStart(
  session: SessionHistory,
  file: string,
  startLoad?: () => void,
): void {
  !startLoad ||
    session.loadStarted(file) ||
    (session.noteLoadStart(file), startLoad());
}
function readHeldSessionState(
  session: SessionHistory,
  isReady: (file: string) => boolean,
  file: string,
  field: string,
  fallback: () => unknown,
): number | null {
  return session.holds(file)
    ? isReady(file)
      ? session.read(file, field)
      : null
    // 断言依据：回退值来自画板帧的撤销深度或调用方给的默认值。
    : (fallback() as number | null);
}
interface TextEditHistoryCounts {
  counts: boolean;
  applied: number;
  redoable: number;
  redoableBeforePush: number;
}
function updateTextEditHistoryCounts(
  counts: TextEditHistoryCounts,
  action: string,
): void {
  counts.counts &&
    (action === "push"
      ? ((counts.redoableBeforePush = counts.redoable),
        (counts.applied += 1),
        (counts.redoable = 0))
      : action === "revoke"
        ? counts.applied > 0 &&
          ((counts.applied -= 1), (counts.redoable = counts.redoableBeforePush))
        : action === "undo"
          ? counts.applied > 0 && ((counts.applied -= 1), (counts.redoable += 1))
          : action === "redo"
            ? counts.redoable > 0 &&
              ((counts.redoable -= 1), (counts.applied += 1))
            : action === "drop-undo"
              ? counts.applied > 0 && (counts.applied -= 1)
              : action === "clear-redo"
                ? ((counts.redoable = 0), (counts.redoableBeforePush = 0))
                : action === "drop-redo" &&
                  counts.redoable > 0 &&
                  (counts.redoable -= 1));
}
interface CanvasTextEditStep {
  duringTextEdit: TextEditHistoryCounts;
}
function canApplyTextEditHistory(
  counts: TextEditHistoryCounts,
  direction: string,
  liveDepth: number | null,
  canvasStep: { duringTextEdit?: unknown } | null = null,
): boolean {
  return canvasStep !== null
    ? counts.counts && canvasStep.duringTextEdit === counts
    : ((liveDepth === null || liveDepth < counts.applied) &&
        ((counts.applied = 0),
        (counts.redoable = 0),
        (counts.redoableBeforePush = 0)),
      direction === "undo" ? counts.applied > 0 : counts.redoable > 0);
}
interface OpenTextEdit extends TextEditHistoryCounts {
  commit(): Promise<boolean>;
}
interface InlineHistoryStepOptions {
  blocked(): boolean;
  stillOk(): boolean;
  liveUndoDepth(): number | null;
  canvasStep?(direction: string): { duringTextEdit?: unknown } | null;
  textEdit: OpenTextEdit | null;
  pending: { current: boolean };
  dir: string;
  step(): void;
}
function stepInlineHistory({
  blocked: blocked,
  stillOk: stillOk,
  liveUndoDepth: liveUndoDepth,
  canvasStep: canvasStep,
  textEdit: textEdit,
  pending: pending,
  dir: dir,
  step: step,
}: InlineHistoryStepOptions): Promise<void> | undefined {
  if (!(blocked() || pending.current)) {
    if (
      textEdit === null ||
      canApplyTextEditHistory(
        textEdit,
        dir,
        liveUndoDepth(),
        canvasStep?.(dir) ?? null,
      )
    ) {
      step();
      return;
    }
    pending.current = true;
    return (async (): Promise<void> => {
      let didCommit: boolean = false;
      try {
        didCommit = await textEdit.commit();
      } catch (error: unknown) {
        console.error(
          "[design/undo] could not commit the open text edit before undo or redo; nothing was undone or redone:",
          error,
        );
      } finally {
        pending.current = false;
      }
      didCommit === true && !blocked() && stillOk() && step();
    })();
  }
}
interface InlineUndoKeyState {
  editing: boolean;
  filesOpen: boolean;
  textEditOpen: boolean;
  pending: boolean;
  targetOwnsKey(): boolean;
  canvasStepOnTop(direction: HistoryDirection): boolean;
  stepMadeDuringEdit(direction: HistoryDirection): boolean;
}
function handleInlineUndoKey(event: KeyboardEvent, state: InlineUndoKeyState): string {
  if (
    !(event.metaKey || event.ctrlKey) ||
    typeof event.key != "string" ||
    event.key.toLowerCase() !== "z" ||
    event.defaultPrevented ||
    !state.editing ||
    state.filesOpen ||
    (!state.textEditOpen && !state.pending) ||
    state.targetOwnsKey()
  )
    return "ignore";
  if (state.pending) return "drop";
  let direction: HistoryDirection = event.shiftKey ? "redo" : "undo";
  return event.repeat && state.canvasStepOnTop(direction)
    ? "drop"
    : state.stepMadeDuringEdit(direction)
      ? "ignore"
      : event.repeat
        ? "drop"
        : direction;
}
function hasMultipleEditingGroups(
  groups: Readonly<Record<string, readonly unknown[]>> | null | undefined,
  extraCount: number,
): boolean {
  let length: number = Object.values(groups ?? {}).filter(
    (group: readonly unknown[]): boolean => group.length > 0,
  ).length;
  return length >= 2 || (length >= 1 && extraCount >= 1);
}
interface CanvasGestureSession {
  gesturing: boolean;
  setMoveCommits: number;
}
function sessionAllowsMutation(session: CanvasGestureSession): boolean {
  return !session.gesturing && session.setMoveCommits <= 0;
}
function selectionAfterElementEdits(
  selection: CanvasSelection,
  scope: string,
  artboardTids: ReadonlyMap<string, number[]>,
  elementTids: ReadonlyMap<string, number[] | "artboard">,
  getArtboardName: (file: string) => string | null,
): CanvasSelection {
  let values: Set<string> = new Set(selection.artboards),
    entries: Map<string, ElementSelectionEntry> = new Map(),
    hasChange: boolean = false,
    items: string[] = [];
  for (let [file, tids] of artboardTids)
    if (values.has(file)) {
      if (tids.length === 0) {
        items.push(file);
        continue;
      }
      values.delete(file);
      entries.set(file, {
        name: getArtboardName(file),
        tids: [...tids],
        rect: null,
        count: tids.length,
      });
      hasChange = true;
    }
  for (let [file, element] of selection.elements) {
    let entry: number[] | "artboard" | undefined = elementTids.get(file);
    if (entry === "artboard") {
      values.add(file);
      hasChange = true;
      continue;
    }
    if (entry == null || entry.length === 0) {
      entry != null && items.push(file);
      entries.set(file, element);
      continue;
    }
    let isSameTids: boolean =
      entry.length === element.tids.length &&
      entry.every(
        (tid: number, index: number): boolean =>
          tid === element.tids[index],
      );
    entries.set(
      file,
      isSameTids
        ? element
        : {
            name: element.name ?? getArtboardName(file),
            tids: [...entry],
            rect: null,
            count: entry.length,
          },
    );
    isSameTids || (hasChange = true);
  }
  if (!hasChange) return selection;
  let notes: ReadonlySet<string> = selection.notes;
  if (scope === "children") {
    for (let file of items) {
      values.delete(file);
      entries.delete(file);
    }
    notes = new Set();
  }
  return selectionFromParts(
    values,
    notes,
    entries,
    selection.primary,
  );
}
interface CanvasMove {
  file: string;
  from: Point;
  to: Point;
}
interface AnnotationMove {
  id: string;
  from: Point;
  to: Point;
}
interface NudgeManifest {
  artboards: Artboard[];
  annotations?: CanvasAnnotation[];
  [key: string]: unknown;
}
interface NudgeResult {
  moves: CanvasMove[];
  anns: AnnotationMove[];
  manifest: NudgeManifest;
}
function nudgeCanvasObjects(
  manifest: NudgeManifest,
  selection: BoardSelection | SessionSelection | undefined,
  dx: number,
  dy: number,
): NudgeResult | null {
  if (
    !Number.isFinite(dx) ||
    !Number.isFinite(dy) ||
    (dx === 0 && dy === 0)
  )
    return null;
  let clampCoordinate: (coordinate: number) => number = (coordinate: number): number =>
      Math.max(
        -coordinateLimit,
        Math.min(coordinateLimit, Math.round(coordinate)),
      ),
    artboardMoves: CanvasMove[] = [],
    artboards: Artboard[] = manifest.artboards.map((artboard: Artboard): Artboard => {
      // 保持原实现：调用方可能传元素选区，缺少画板选区字段时与原来一样按缺失处理。
      if (!(selection as BoardSelection).files.has(artboard.file)) return artboard;
      let state: Point = {
        x: clampCoordinate(artboard.x + dx),
        y: clampCoordinate(artboard.y + dy),
      };
      return state.x === artboard.x && state.y === artboard.y
        ? artboard
        : (artboardMoves.push({
            file: artboard.file,
            from: {
              x: artboard.x,
              y: artboard.y,
            },
            to: state,
          }),
          {
            ...artboard,
            ...state,
          });
    }),
    noteMoves: AnnotationMove[] = [],
    annotations: CanvasAnnotation[] | undefined = manifest.annotations?.map((annotation: CanvasAnnotation): CanvasAnnotation => {
      // 保持原实现：与上面的画板分支一样按画板选区读取。
      if (!(selection as BoardSelection).notes.has(annotation.id)) return annotation;
      let state: Point = {
        x: clampCoordinate(annotation.x + dx),
        y: clampCoordinate(annotation.y + dy),
      };
      return state.x === annotation.x && state.y === annotation.y
        ? annotation
        : (noteMoves.push({
            id: annotation.id,
            from: {
              x: annotation.x,
              y: annotation.y,
            },
            to: state,
          }),
          moveAnnotation(annotation, state.x, state.y));
    });
  return artboardMoves.length === 0 && noteMoves.length === 0
    ? null
    : {
        moves: artboardMoves,
        anns: noteMoves,
        manifest: {
          ...manifest,
          artboards: artboards,
          ...(annotations
            ? {
                annotations: annotations,
              }
            : {}),
        },
      };
}
function boardSelectionKey(selection: BoardSelection | SessionSelection | undefined): string {
  return (
    // 保持原实现：调用方可能传元素选区，缺少画板选区字段时与原来一样按缺失处理。
    [...(selection as BoardSelection).files].sort().join(`
`) +
    `

` +
    [...(selection as BoardSelection).notes].sort().join(`
`)
  );
}
function selectionNavigationScope(
  selection: CanvasSelection,
  isPanel: boolean,
): string {
  return isPanel
    ? "panel"
    : selection.elements.size === 0 ||
        selection.artboards.size > 0 ||
        selection.notes.size > 0
      ? "canvas"
      : "siblings";
}
function canNavigateSelection(session: CanvasGestureSession): boolean {
  return !session.gesturing && session.setMoveCommits <= 0;
}
function sameSelectionStructure(previous: CanvasSelection, next: CanvasSelection | SessionSelection): boolean {
  let previousBoards: BoardSelection = canvasBoardSelection(previous),
    // 保持原实现：调用方可能传元素选区，缺少画布选区字段时与原来一样按缺失处理。
    nextBoards: BoardSelection = canvasBoardSelection(next as CanvasSelection);
  return (
    (next as CanvasSelection).elements.size === previous.elements.size &&
    [...(next as CanvasSelection).elements.keys()].every(
      (item: string): boolean => previous.elements.has(item),
    ) &&
    nextBoards.files.size === previousBoards.files.size &&
    [...nextBoards.files].every(
      (item: string): boolean => previousBoards.files.has(item),
    ) &&
    nextBoards.notes.size === previousBoards.notes.size &&
    [...nextBoards.notes].every(
      (item: string): boolean => previousBoards.notes.has(item),
    )
  );
}
function sameSelectedObjectFiles(
  previous: CanvasSelection,
  next: CanvasSelection,
): boolean {
  let collectObjectFiles: (selection: CanvasSelection) => Set<string> = (selection: CanvasSelection): Set<string> =>
      new Set([...selection.artboards, ...selection.elements.keys()]),
    previousFiles: Set<string> = collectObjectFiles(previous),
    nextFiles: Set<string> = collectObjectFiles(next);
  return (
    nextFiles.size === previousFiles.size &&
    [...nextFiles].every((file: string): boolean => previousFiles.has(file)) &&
    next.notes.size === previous.notes.size &&
    [...next.notes].every(
      (file: string): boolean => previous.notes.has(file),
    )
  );
}
function keyboardNudgeDelta(key: string, isShift: boolean): { dx: number; dy: number } | null {
  let step: number = isShift ? 10 : 1;
  switch (key) {
    case "ArrowLeft":
      return {
        dx: -step,
        dy: 0,
      };
    case "ArrowRight":
      return {
        dx: step,
        dy: 0,
      };
    case "ArrowUp":
      return {
        dx: 0,
        dy: -step,
      };
    case "ArrowDown":
      return {
        dx: 0,
        dy: step,
      };
    default:
      return null;
  }
}
interface DesignColorToken {
  name: string;
  value: string;
  scope?: string;
}
interface DesignColorScope {
  selector: string;
}
function activeDesignColorTokens(
  tokens: unknown,
  scopes: unknown,
  activeScope?: string,
): DesignColorToken[] {
  let values: Set<string> = new Set(
      // 断言依据：设计系统的配色作用域是带 selector 的对象列表。
      (scopes as DesignColorScope[]).map((scope: DesignColorScope): string => scope.selector),
    ),
    entries: Map<string, DesignColorToken> = new Map(),
    activeNames: Set<string> = new Set();
  // 断言依据：设计系统的配色令牌是带 name、value 的对象列表。
  for (let token of tokens as DesignColorToken[]) {
    let isActiveScope: boolean = activeScope !== undefined && token.scope === activeScope,
      isUnscoped: boolean = token.scope === undefined || !values.has(token.scope);
    (!isActiveScope && !isUnscoped) ||
      ((isActiveScope || !activeNames.has(token.name)) && entries.set(token.name, token),
      isActiveScope && activeNames.add(token.name));
  }
  return [...entries.values()];
}
function cssVariableValue(name: string): string {
  return `var(${name.startsWith("--") ? name : `--${name}`})`;
}
function cssVariableName(text: string): string | null {
  return text?.match(/^var\(\s*(--[\w-]+)\s*\)$/)?.[1] ?? null;
}
export type { CancelEvent, TextEditHistoryCounts, ImageDimensions };
export {
  activeDesignColorTokens,
  afterNextPaint,
  afterRendering,
  boardSelectionKey,
  BoxcancelValue,
  canApplyTextEditHistory,
  canNavigateSelection,
  CanvasWorkingStateAddDeletePageAddConfig,
  CanvasWorkingStateCache,
  CanvasWorkingStateChangedStaleUnsavedSet,
  CanvasWorkingStateConstant,
  maxVideosPerDrop,
  travelCommitTimeoutMs,
  CanvasWorkingStateContext,
  CanvasWorkingStateDelayMs,
  CanvasWorkingStateFloorValue,
  CanvasWorkingStateHandler,
  createWorkingCommitRecord,
  isTextEditHistoryKind,
  CanvasWorkingStateHas,
  CanvasWorkingStateHtml,
  CanvasWorkingStateItems,
  CanvasWorkingStateJobState,
  CanvasWorkingStateJoin,
  CanvasWorkingStateKEEPFILESMAXWaitsConfig,
  CanvasWorkingStateLimit,
  releaseGuardMs,
  CanvasWorkingStateMapValue,
  CanvasWorkingStateOnload,
  CanvasWorkingStatePrint,
  CanvasWorkingStatePxPtPcConfig,
  CanvasWorkingStateRegistry,
  CanvasWorkingStateReplace,
  CanvasWorkingStateResolvedValue,
  CanvasWorkingStateSubscribers,
  CanvasWorkingStateWidth,
  createCanvasWorkingState,
  createDropGhost,
  createEditSessionManager,
  createElementMoveSessions,
  createInlineHistoryBridge,
  createSessionHistory,
  cssVariableName,
  cssVariableValue,
  decodeRasterPreview,
  encodeCanvasPreview,
  encodeImagePreview,
  encodeOffscreenPreview,
  exifImageOrientation,
  getDropGhosts,
  handleInlineUndoKey,
  hasMultipleEditingGroups,
  imageHeaderDimensions,
  imagePreviewDecodeWidth,
  imagePreviewWorker,
  imagePreviewWorkerDeadline,
  imagePreviewWorkerUnavailable,
  isSessionCancelMessage,
  isSvgFile,
  jpegHeaderDimensions,
  keyboardNudgeDelta,
  markDropPerformance,
  notifyDropGhosts,
  nudgeCanvasObjects,
  parseRasterHeaderDimensions,
  pngPhysicalDimensions,
  pointerDelta,
  positionedVideoHtml,
  previewImageFile,
  previewImageInWorker,
  previewSvgFile,
  randomSessionToken,
  rasterImageDimensions,
  reactCanvasWorkingState,
  readHeldSessionState,
  reconcileImageDimensions,
  recordSessionLoadStart,
  reduceSessionCancellation,
  removeDropGhost,
  runNextImagePreviewJob,
  sameSelectedObjectFiles,
  sameSelectionStructure,
  selectionAfterElementEdits,
  selectionNavigationScope,
  sessionAllowsMutation,
  setFilePublishHandler,
  stepInlineHistory,
  stopImagePreviewWorker,
  subscribeDropGhosts,
  subscribeRemoteDocumentUpdates,
  svgAttributeValue,
  svgHeaderDimensions,
  svgLengthToPixels,
  textEditHistoryEpoch,
  updateDropGhostDemand,
  updateTextEditHistoryCounts,
  uploadDesignFile,
  uploadDesignVideo,
  uploadedVideoAnnotation,
  uploadingAnimationDelay,
  useCanvasWorkingState,
  validImageDimensions,
  internalKeyPrefix,
  videoFileTitle,
  writeVersionedProjectFile,
};
export function installCanvasWorkingState(): () => void {
  return () => {
    internalKeyPrefix = "\0";
    CanvasWorkingStateConstant = 2e3;
    announcementCooldownMs = 500;
    CanvasWorkingStateRegistry = {};
    CanvasWorkingStateFloorValue = Math.floor(1572864);
    CanvasWorkingStateLimit = 65535;
    CanvasWorkingStatePxPtPcConfig = {
      "": 1,
      px: 1,
      pt: 96 / 72,
      pc: 16,
      in: 96,
      cm: 96 / 2.54,
      mm: 96 / 25.4,
      q: 96 / 101.6,
    };
    CanvasWorkingStateItems = [];
    CanvasWorkingStateCache = new Map();
    CanvasWorkingStateSubscribers = new Set();
    CanvasWorkingStateMapValue = [];
    dropGhostCounter = 0;
    CanvasWorkingStateHtml = `self.onmessage = async function (e) {
  var d = e.data, bm = null;
  try {
    bm = await createImageBitmap(d.file, d.width > 0 ? { resizeWidth: d.width, resizeQuality: 'medium' } : undefined);
    var k = Math.max(1, Math.ceil(Math.max(bm.width, bm.height) / d.edge));
    var w = Math.max(1, Math.round(bm.width / k)), h = Math.max(1, Math.round(bm.height / k));
    var encode = async function (cw, ch, q) {
      var c = new OffscreenCanvas(cw, ch);
      c.getContext('2d').drawImage(bm, 0, 0, cw, ch);
      var b = await c.convertToBlob({ type: 'image/webp', quality: q });
      return b.type === 'image/webp' ? new FileReaderSync().readAsDataURL(b) : null;
    };
    var url = null;
    for (var q = 0.8; q > 0.25 && url === null; q -= 0.1) {
      var u = await encode(w, h, q);
      if (u === null) { self.postMessage({ unavailable: true }); return; }
      if (u.length <= d.maxChars) url = u;
    }
    if (url === null) { var s = await encode(w >> 1 || 1, h >> 1 || 1, 0.3); if (s !== null && s.length <= d.maxChars) url = s; }
    self.postMessage({ url: url, width: bm.width, height: bm.height });
  } catch (err) {
    self.postMessage({ threw: true });
  } finally {
    if (bm) bm.close();
  }
};`;
    imagePreviewWorker = null;
    imagePreviewWorkerUnavailable = false;
    imagePreviewQueue = [];
    CanvasWorkingStateJobState = null;
    CanvasWorkingStateDelayMs = 12e3;
    maxPreviewEdge = 1600;
    maxPreviewChars = 4e5;
    CanvasWorkingStateOnload = (blob: Blob): Promise<string> =>
      new Promise((resolve: (value: string) => void, reject: (reason?: unknown) => void): void => {
        let reader: FileReader = new FileReader();
        reader.onload = (): void => resolve(String(reader.result));
        reader.onerror = (): void =>
          reject(reader.error ?? new Error("could not read the preview"));
        reader.readAsDataURL(blob);
      });
    resetCanvasFileUploads();
    CanvasWorkingStateResolvedValue = 512 * 1024;
    CanvasWorkingStateWidth = (
      targetWidth: number,
      imageSize: { width: number; height: number } | null | undefined,
      fallback: number,
      minHeight: number,
      maxHeight: number,
    ): number =>
      imageSize && imageSize.width > 0 && imageSize.height > 0
        ? Math.min(
            maxHeight,
            Math.max(
              minHeight,
              Math.round((targetWidth * imageSize.height) / imageSize.width),
            ),
          )
        : fallback;
    CanvasWorkingStateReplace = (message: string): string =>
      message
        .replace(uiMessage("canvas.workingState.soVideosCanTBe"), uiMessage("canvas.workingState.soTheVideoCanT"))
        .replace(uiMessage("canvas.workingState.soItWasnTAdded"), uiMessage("canvas.workingState.soTheVideoWasnT"))
        .replace(uiMessage("canvas.workingState.videosCanBeAdded"), uiMessage("canvas.workingState.videosCanBeUsed"))
        .replace(
          uiMessage("canvas.workingState.noMoreUploadsCanBe"),
          uiMessage("canvas.workingState.noMoreFilesCanBe"),
        )
        .replace(uiMessage("canvas.workingState.canTBeAdded"), uiMessage("canvas.workingState.canTBeUsed"));
    CanvasWorkingStateHandler = (surface: string): string =>
      `A slide deck can't take videos yet. Add the video to another ${surface}.`;
    maxVideosPerDrop = 4;
    CanvasWorkingStateJoin = (file: File): string =>
      [file.name, file.size, file.lastModified].join("|");
    CanvasWorkingStatePrint = (
      current: { print?: string; src?: string; video?: string } | undefined,
      printKey: string | undefined,
      next: { src?: string; video?: string },
    ): boolean =>
      current !== undefined &&
      current.print === printKey &&
      current.src === next.src &&
      current.video === next.video;
    BoxcancelValue = "boxcancel:";
    pressStaleMs = 1e4;
    reactCanvasWorkingState = toModuleNamespace(
      load_react(),
      1,
    );
    keptFilesMax = 24;
    writeSettleMs = 3e3;
    loadLimitMs = 5e3;
    CanvasWorkingStateKEEPFILESMAXWaitsConfig = {
      KEEP_FILES_MAX: keptFilesMax,
      waits: {
        writeSettleMs: writeSettleMs,
        loadLimitMs: loadLimitMs,
      },
    };
    CanvasWorkingStateChangedStaleUnsavedSet = new Set([
      "changed",
      "stale",
      "unsaved",
      "merged",
      "load",
      "cap",
    ]);
    CanvasWorkingStateHas = (reason: string): boolean =>
      CanvasWorkingStateChangedStaleUnsavedSet.has(reason);
    CanvasWorkingStateContext = (0, reactCanvasWorkingState.createContext)<ModelHistoryKeeper | null>(
      null,
    );
    createWorkingCommitRecord = (
      commit: () => Promise<boolean>,
      counts: boolean = true,
    ): WorkingCommitRecord => ({
      commit: commit,
      counts: counts,
      applied: 0,
      redoable: 0,
      redoableBeforePush: 0,
    });
    CanvasWorkingStateAddDeletePageAddConfig = {
      add: false,
      delete: false,
      "page-add": false,
      move: true,
      order: true,
      rename: true,
      print: true,
      paper: true,
      cover: true,
      guides: true,
      radius: true,
      resize: true,
      transform: true,
      tweak: true,
      "page-rename": true,
      "ann-add": true,
      "ann-delete": true,
      "ann-move": true,
      "ann-resize": true,
      "ann-text": true,
      "ann-spec": true,
      "ann-style": true,
      "ann-box": true,
      "ann-path": true,
      "ann-color": true,
      "ann-css": true,
      "ann-src": true,
      "ann-crop": true,
      "ann-heads": true,
    };
    isTextEditHistoryKind = (action: string): boolean =>
      CanvasWorkingStateAddDeletePageAddConfig[action];
  };
}
