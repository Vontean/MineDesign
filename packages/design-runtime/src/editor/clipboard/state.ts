/** Restored application module; prepare first, initialize in original order. */
import { readClipboardObject } from "./native";
import { maxAnnotations as maxAnnotationCount } from "../../platform/file-content";
import type { ClipboardArtboardClip, ClipboardNotePlacement, ClipboardSnapshot } from "../../contracts/clipboard";

interface ClipboardObject {
  kind?: string;
  data?: Record<string, unknown>;
}
interface ClipboardMark {
  at: number;
  seq: number;
  mark: { stamp: string | null; rendition: string | null } | null;
  droppedAt: number;
  markable: boolean;
}
interface ClipboardDeferredTask {
  until: number;
  run: () => void;
  timer: ReturnType<typeof setTimeout>;
}
interface ClipboardBufferOptions {
  stamp?: string | null;
  rendition?: string | null;
  inTabOnly?: boolean;
}
interface ClipboardStampOptions {
  stamp?: string | null;
  rendition?: string | null;
}
interface ClipboardMarkOptions {
  markable?: boolean;
}
interface ClipboardMarkHandle {
  write(buffer: string | null): void;
  drop(): void;
}
type ClipboardSourceKind = "artboards" | "foreign-artboards" | "image" | "text" | "nothing" | "buffer";
interface ClipboardSourceState {
  buffer: string | null;
  bufferStamp: string | null;
  bufferRendition: string | null;
  unmirroredAt: number;
  artboardClip: boolean;
  artboardClipAt: number;
  artboardClipStamp: string | null;
  artboardClipRendition: string | null;
  supersededStamps: unknown[];
}

const DesignElementsKey = "design-elements";
const DesignArtboardsKey = "design-artboards";
const ClipboardStateResolvedValue = 34 * 1024 * 1024;
const ClipboardStateIsArray = (candidate: unknown): boolean =>
  typeof candidate == "object" &&
  candidate !== null &&
  // 上面的 typeof 与非 null 判断已保证这里有 artboards 字段可读。
  Array.isArray((candidate as { artboards?: unknown }).artboards) &&
  (candidate as { artboards: unknown[] }).artboards.length > 0;
const ClipboardStateHandler = (count: unknown): number =>
  typeof count == "number" &&
  Number.isInteger(count) &&
  count > 0 &&
  count <= maxAnnotationCount
    ? count
    : 0;
var ClipboardStateCurrentState: string | null;
let ClipboardStateConstant = 0;
var ClipboardStateAlias: string | null;
var ClipboardStateBufferRendition: string | null;
var ClipboardStateSliceValue: string[];
var ClipboardStateFilterValue: ClipboardMark[];
let ClipboardStateSequenceCounter = 0;
let localClipboardSequence = 0;
var ClipboardStateDeferredTasks: ClipboardDeferredTask[];
const ClipboardStateDelayMs = 3e3;
const ClipboardStateObservedElements: WeakSet<object> = new WeakSet();
const ClipboardStateLimit = 2e3;
const hasPendingClipboardMarks = (
  untilSequence: number,
  now: number = Date.now(),
): boolean =>
  ClipboardStateFilterValue.some(
    (mark): boolean =>
      mark.droppedAt === 0 &&
      mark.seq <= untilSequence &&
      now - mark.at < ClipboardStateMarkMaxAgeMs,
  );
let ClipboardStateGeneration = 0;
const ClipboardStateMarkMaxAgeMs = 3e4;
var ClipboardStateArtboardItems: ClipboardArtboardClip[] | null;
var ClipboardStateArtboardAnnotations: ClipboardNotePlacement[];
let ClipboardStateNowValue = 0;
var ClipboardStateArtboardStamp: string | null;
var ClipboardStateArtboardRendition: string | null;
var ClipboardStateReplace: (text: string) => string;
function clipboardObjectStamp(clipboardObject?: ClipboardObject | null): string | null {
  if (clipboardObject?.kind !== DesignElementsKey && clipboardObject?.kind !== DesignArtboardsKey)
    return null;
  let stamp = clipboardObject.data?.stamp;
  return typeof stamp == "string" && stamp.length > 0 && stamp.length <= 64
    ? stamp
    : null;
}
function readBoundedClipboardObject(event: ClipboardEvent | undefined): ClipboardObject | null | undefined {
  // 运行时保证：粘贴事件处理器只在事件存在时调用本函数。
  return (event!.clipboardData?.getData("text/html") ?? "").length >
    ClipboardStateResolvedValue
    ? undefined
    : readClipboardObject(event);
}
function readArtboardClipboard(clipboardObject?: ClipboardObject | null): Record<string, unknown> | undefined {
  if (clipboardObject?.kind !== DesignArtboardsKey) return;
  let data = clipboardObject.data;
  return ClipboardStateIsArray(data) ||
    (Array.isArray(data?.annotations) && data.annotations.length > 0) ||
    ClipboardStateHandler(data?.leftOut) > 0 ||
    ClipboardStateHandler(data?.stayed) > 0
    ? data
    : undefined;
}
function expireClipboardMarks(now: number): void {
  ClipboardStateFilterValue = ClipboardStateFilterValue.filter(
    (mark): boolean =>
      mark.droppedAt > 0
        ? now - mark.droppedAt < ClipboardStateLimit
        : now - mark.at < ClipboardStateMarkMaxAgeMs,
  );
  runDeferredClipboardTasks();
}
function runDeferredClipboardTasks(): void {
  let readyTasks = ClipboardStateDeferredTasks.filter(
    (task): boolean => !hasPendingClipboardMarks(task.until),
  );
  if (readyTasks.length !== 0) {
    ClipboardStateDeferredTasks = ClipboardStateDeferredTasks.filter(
      (task): boolean => !readyTasks.includes(task),
    );
    for (let task of readyTasks) {
      clearTimeout(task.timer);
      setTimeout(task.run, 0);
    }
  }
}
function afterClipboardSettled(run: () => void, onTimeout?: () => void): void {
  let sequence = ClipboardStateSequenceCounter;
  if (!hasPendingClipboardMarks(sequence)) return run();
  let state: ClipboardDeferredTask = {
    until: sequence,
    run: run,
    timer: setTimeout((): void => {
      ClipboardStateDeferredTasks = ClipboardStateDeferredTasks.filter(
        (task): boolean => task !== state,
      );
      onTimeout?.();
    }, ClipboardStateDelayMs),
  };
  ClipboardStateDeferredTasks.push(state);
}
function isClipboardSettling(): boolean {
  return hasPendingClipboardMarks(ClipboardStateSequenceCounter);
}
function markConsumedClipboardStamp(stamp?: object): void {
  // 运行时保证：调用方传入的是粘贴事件对象，WeakSet 以对象为键。
  ClipboardStateObservedElements.add(stamp!);
}
function isClipboardStampConsumed(stamp?: object): boolean {
  // 运行时保证：调用方传入的是粘贴事件对象，WeakSet 以对象为键。
  return ClipboardStateObservedElements.has(stamp!);
}
function clipboardGeneration(): number {
  return ClipboardStateGeneration;
}
function clearClipboardStamps(): void {
  for (let stamp of [
    ClipboardStateAlias,
    ClipboardStateArtboardStamp,
  ])
    stamp &&
      (ClipboardStateSliceValue = [stamp, ...ClipboardStateSliceValue].slice(
        0,
        8,
      ));
  ClipboardStateAlias = null;
  ClipboardStateBufferRendition = null;
  ClipboardStateArtboardStamp = null;
  ClipboardStateArtboardRendition = null;
}
function getElementClipboard(): string | null {
  return ClipboardStateCurrentState;
}
function setElementClipboard(buffer: string | null, copyOptions?: ClipboardBufferOptions): void {
  ClipboardStateGeneration++;
  clearClipboardStamps();
  localClipboardSequence = ++ClipboardStateSequenceCounter;
  ClipboardStateCurrentState = buffer;
  ClipboardStateAlias = copyOptions?.stamp ?? null;
  ClipboardStateBufferRendition =
    ClipboardStateAlias != null && copyOptions?.rendition
      ? copyOptions.rendition
      : null;
  ClipboardStateConstant =
    copyOptions?.inTabOnly && ClipboardStateAlias == null ? Date.now() : 0;
  ClipboardStateArtboardItems = null;
  ClipboardStateArtboardAnnotations = [];
}
function markLocalElementClipboard(buffer: string | null): void {
  ClipboardStateCurrentState === buffer &&
    (ClipboardStateConstant = Date.now());
}
function rememberClipboardStamp(stamp: string | null | undefined): void {
  stamp &&
    (ClipboardStateSliceValue = [stamp, ...ClipboardStateSliceValue].slice(
      0,
      8,
    ));
}
function mirrorArtboardClipboardStamp(
  stamp: string | null,
  rendition: string | null,
  now: number = Date.now(),
): void {
  ClipboardStateArtboardItems == null ||
    ClipboardStateArtboardStamp != null ||
    now - ClipboardStateNowValue > 2e3 ||
    ((ClipboardStateArtboardStamp = stamp),
    (ClipboardStateArtboardRendition = rendition || null));
}
function claimClipboardMark(
  stamp: string | null,
  rendition: string | null,
  now: number = Date.now(),
): boolean {
  expireClipboardMarks(now);
  let hasFreshLocalBuffer: boolean =
      ClipboardStateCurrentState != null &&
      ClipboardStateConstant !== 0 &&
      now - ClipboardStateConstant <= 2e3,
    pendingMark = ClipboardStateFilterValue.find(
      (mark): boolean => mark.mark == null && mark.markable,
    ),
    claimedMark =
      pendingMark && !(hasFreshLocalBuffer && localClipboardSequence > pendingMark.seq)
        ? pendingMark
        : undefined;
  pendingMark &&
    !claimedMark &&
    pendingMark.droppedAt > 0 &&
    (ClipboardStateFilterValue = ClipboardStateFilterValue.filter(
      (mark): boolean => mark !== pendingMark,
    ));
  return claimedMark && claimedMark.droppedAt > 0
    ? ((ClipboardStateFilterValue = ClipboardStateFilterValue.filter(
        (mark): boolean => mark !== claimedMark,
      )),
      rememberClipboardStamp(stamp),
      false)
    : claimedMark
      ? ((claimedMark.mark = {
          stamp: stamp,
          rendition: rendition || null,
        }),
        true)
      : hasFreshLocalBuffer
        ? ((ClipboardStateAlias = stamp),
          (ClipboardStateBufferRendition = rendition || null),
          (ClipboardStateConstant = 0),
          true)
        : false;
}
function startClipboardMark(markOptions?: ClipboardMarkOptions): ClipboardMarkHandle {
  let state: ClipboardMark = {
    at: Date.now(),
    seq: ++ClipboardStateSequenceCounter,
    mark: null,
    droppedAt: 0,
    markable: markOptions?.markable ?? true,
  };
  ClipboardStateGeneration++;
  expireClipboardMarks(state.at);
  ClipboardStateFilterValue = ClipboardStateFilterValue.filter(
    (mark): boolean => mark.droppedAt === 0,
  );
  ClipboardStateFilterValue.push(state);
  return {
    write: (buffer: string | null): void => {
      ClipboardStateFilterValue = ClipboardStateFilterValue.filter(
        (mark): boolean => mark !== state,
      );
      setElementClipboard(buffer, {
        inTabOnly: true,
        stamp: state.mark?.stamp,
        rendition: state.mark?.rendition,
      });
      runDeferredClipboardTasks();
    },
    drop: (): void => {
      state.mark == null && state.markable
        ? (state.droppedAt = Date.now())
        : ((ClipboardStateFilterValue = ClipboardStateFilterValue.filter(
            (mark): boolean => mark !== state,
          )),
          rememberClipboardStamp(state.mark?.stamp));
      runDeferredClipboardTasks();
    },
  };
}
function sameClipboardText(text: string, otherText: string | null | undefined): boolean {
  return (
    otherText != null &&
    otherText !== "" &&
    ClipboardStateReplace(text) === ClipboardStateReplace(otherText)
  );
}
function resolveClipboardSource(
  source: ClipboardSourceState,
  clipboard: ClipboardSnapshot,
  now: number,
): ClipboardSourceKind {
  let isTextOnly: boolean = clipboard.stamp == null && !clipboard.hasImage,
    isSupersededStamp: boolean =
      clipboard.stamp != null &&
      (source.supersededStamps ?? []).includes(clipboard.stamp),
    isRecent = (timestamp: number): boolean =>
      now - timestamp < ClipboardStateMarkMaxAgeMs;
  return source.artboardClip
    ? (clipboard.stamp != null && clipboard.stamp === source.artboardClipStamp) ||
      (isTextOnly &&
        sameClipboardText(clipboard.text, source.artboardClipRendition)) ||
      isSupersededStamp ||
      (source.artboardClipStamp == null && isRecent(source.artboardClipAt))
      ? "artboards"
      : clipboard.artboards != null
        ? "foreign-artboards"
        : clipboard.hasImage
          ? "image"
          : clipboard.text.trim() !== ""
            ? "text"
            : clipboard.stamp != null
              ? "nothing"
              : "artboards"
    : source.buffer != null &&
        ((clipboard.stamp != null && clipboard.stamp === source.bufferStamp) ||
          (isTextOnly &&
            (sameClipboardText(clipboard.text, source.buffer) ||
              sameClipboardText(clipboard.text, source.bufferRendition))) ||
          isSupersededStamp ||
          (source.unmirroredAt > 0 && isRecent(source.unmirroredAt)))
      ? "buffer"
      : clipboard.artboards != null
        ? "foreign-artboards"
        : clipboard.hasImage
          ? "image"
          : clipboard.text.trim() !== ""
            ? "text"
            : source.buffer != null && clipboard.stamp == null
              ? "buffer"
              : "nothing";
}
function getActiveClipboardSource(
  clipboard: ClipboardSnapshot,
  now: number = Date.now(),
): ClipboardSourceKind {
  return resolveClipboardSource(
    {
      buffer: ClipboardStateCurrentState,
      bufferStamp: ClipboardStateAlias,
      bufferRendition: ClipboardStateBufferRendition,
      unmirroredAt: ClipboardStateConstant,
      artboardClip: ClipboardStateArtboardItems != null,
      artboardClipAt: ClipboardStateNowValue,
      artboardClipStamp: ClipboardStateArtboardStamp,
      artboardClipRendition: ClipboardStateArtboardRendition,
      supersededStamps: ClipboardStateSliceValue,
    },
    clipboard,
    now,
  );
}
function clearClipboardBuffers(): void {
  clearClipboardStamps();
  ClipboardStateCurrentState = null;
  ClipboardStateConstant = 0;
  ClipboardStateArtboardItems = null;
  ClipboardStateArtboardAnnotations = [];
}
function getArtboardClipboard(): ClipboardArtboardClip[] | null {
  return ClipboardStateArtboardItems;
}
function getAnnotationClipboard(): ClipboardNotePlacement[] {
  return ClipboardStateArtboardItems == null ? [] : ClipboardStateArtboardAnnotations;
}
function setArtboardClipboard(
  artboards: ClipboardArtboardClip[],
  stampOptions?: ClipboardStampOptions,
  annotations: ClipboardNotePlacement[] = [],
): void {
  (artboards.length === 0 && annotations.length === 0) ||
    (ClipboardStateGeneration++,
    clearClipboardStamps(),
    (ClipboardStateArtboardItems = artboards),
    (ClipboardStateArtboardAnnotations = annotations),
    (ClipboardStateNowValue = Date.now()),
    (ClipboardStateArtboardStamp = stampOptions?.stamp ?? null),
    (ClipboardStateArtboardRendition =
      ClipboardStateArtboardStamp != null && stampOptions?.rendition
        ? stampOptions.rendition
        : null),
    (ClipboardStateCurrentState = null));
}
export {
  afterClipboardSettled,
  claimClipboardMark,
  clearClipboardBuffers,
  clearClipboardStamps,
  clipboardGeneration,
  clipboardObjectStamp,
  ClipboardStateAlias,
  ClipboardStateArtboardItems,
  ClipboardStateArtboardAnnotations,
  ClipboardStateConstant,
  ClipboardStateSequenceCounter,
  ClipboardStateGeneration,
  ClipboardStateCurrentState,
  ClipboardStateDelayMs,
  ClipboardStateFilterValue,
  ClipboardStateDeferredTasks,
  ClipboardStateHandler,
  ClipboardStateIsArray,
  ClipboardStateLimit,
  ClipboardStateMarkMaxAgeMs,
  ClipboardStateNowValue,
  ClipboardStateObservedElements,
  ClipboardStateReplace,
  ClipboardStateResolvedValue,
  ClipboardStateBufferRendition,
  ClipboardStateArtboardStamp,
  ClipboardStateArtboardRendition,
  ClipboardStateSliceValue,
  DesignArtboardsKey,
  DesignElementsKey,
  expireClipboardMarks,
  getActiveClipboardSource,
  getAnnotationClipboard,
  getArtboardClipboard,
  getElementClipboard,
  hasPendingClipboardMarks,
  isClipboardSettling,
  isClipboardStampConsumed,
  localClipboardSequence,
  markConsumedClipboardStamp,
  markLocalElementClipboard,
  mirrorArtboardClipboardStamp,
  readArtboardClipboard,
  readBoundedClipboardObject,
  rememberClipboardStamp,
  resolveClipboardSource,
  runDeferredClipboardTasks,
  sameClipboardText,
  setArtboardClipboard,
  setElementClipboard,
  startClipboardMark,
};
export function installEditorClipboardState(): () => void {
  return () => {
    ClipboardStateCurrentState = null;
    ClipboardStateAlias = null;
    ClipboardStateBufferRendition = null;
    ClipboardStateSliceValue = [];
    ClipboardStateFilterValue = [];
    ClipboardStateDeferredTasks = [];
    ClipboardStateArtboardItems = null;
    ClipboardStateArtboardAnnotations = [];
    ClipboardStateArtboardStamp = null;
    ClipboardStateArtboardRendition = null;
    ClipboardStateReplace = (text: string): string =>
      text.replace(
        /\r\n?/g,
        `
`,
      );
  };
}
