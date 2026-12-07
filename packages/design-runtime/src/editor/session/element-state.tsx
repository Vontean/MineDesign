import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { load_react } from "../../dependencies";
import { DcTplAttribute } from "../html/authoring";
import { toModuleNamespace } from "../../module-helpers";

/** 裁剪提示原因：与提示文案表的键一致。 */
type CropOffReason = "unloaded" | "turned" | "auto" | "offboard" | "custom" | "foreign-zoom";

/** 裁剪目标：某个元素，或无法裁剪的原因。 */
type ElementCropTarget = { tid: number } | { off: CropOffReason };

/** 元素在会话里的裁剪与选中状态。 */
interface ElementSessionState {
  cropping: number | null;
  target: ElementCropTarget | null;
  selected: number | null;
}

/** 读取处按“非 null 目标”使用，null 由 === null 判断兜底。 */
interface ElementSessionStateView extends Omit<ElementSessionState, "target"> {
  target: ElementCropTarget;
}

/** 画板元素手势登记项；key 为手势键。 */
interface GestureEntry {
  el: Element;
  key?: string;
}

/** 迟到手势：编辑结果与迟到后的处理。 */
interface LateGestureEntry {
  el: Element;
  edits: unknown;
  lapsed(status?: string): void;
}

/** 手势消息里本模块读取的字段。 */
interface GestureMessage {
  readonly gestureKey?: string;
  readonly tid: number;
}

var reactSessionElementState: typeof import("react");
var SessionElementStateCroppingTargetSelectedConfig: ElementSessionState;
var SessionElementStateCache: Map<string, ElementSessionState>;
var SessionElementStateSubscribers: Set<() => void>;
var SessionElementStateGet: (file: string) => ElementSessionStateView;
var gestureEntriesByFile: Map<string, GestureEntry[]>;
var SessionElementStateItems: string[];
const SessionElementStateKey = (file: string, entry: GestureEntry): void => {
  entry.key !== undefined &&
    SessionElementStateItems.push(file + "|" + entry.key) > 32 &&
    SessionElementStateItems.shift();
  let remaining = (gestureEntriesByFile.get(file) ?? []).filter(
    (item: GestureEntry): boolean => item !== entry,
  );
  remaining.length
    ? gestureEntriesByFile.set(file, remaining)
    : gestureEntriesByFile.delete(file);
};
var lateGestureByKey: Map<string, LateGestureEntry>;
const CropIsNotAvailableHereForMessage = (): string => uiMessage("inspector.elementState.cropIsNotAvailableHere");
var SessionElementStateUnloadedTurnedAutoConfig: Record<string, string>;
function updateElementSessionState(
  file: string,
  patch: Partial<ElementSessionState>,
): void {
  let state: ElementSessionState = {
    ...SessionElementStateGet(file),
    ...patch,
  };
  if (
    JSON.stringify(state) !== JSON.stringify(SessionElementStateGet(file))
  ) {
    JSON.stringify(state) ===
    JSON.stringify(SessionElementStateCroppingTargetSelectedConfig)
      ? SessionElementStateCache.delete(file)
      : SessionElementStateCache.set(file, state);
    for (let notifySubscriber of SessionElementStateSubscribers) notifySubscriber();
  }
}
function useElementSessionState(file: string | null): ElementSessionState {
  return (0, reactSessionElementState.useSyncExternalStore)(
    (onChange: () => void): (() => boolean) => (
      SessionElementStateSubscribers.add(onChange),
      (): boolean => SessionElementStateSubscribers.delete(onChange)
    ),
    (): ElementSessionState =>
      file === null
        ? SessionElementStateCroppingTargetSelectedConfig
        : SessionElementStateGet(file),
  );
}
function registerElementSession(file: string, element: Element): void {
  gestureEntriesByFile.set(file, [
    ...(gestureEntriesByFile.get(file) ?? []),
    {
      el: element,
    },
  ]);
}
function unregisterElementSession(
  file: string,
  element: Element,
  isDeferred?: boolean,
): void {
  let entry = [...(gestureEntriesByFile.get(file) ?? [])]
    .reverse()
    .find((item: GestureEntry): boolean => item.el === element);
  entry &&
    (isDeferred
      ? setTimeout((): void => SessionElementStateKey(file, entry), 3e3)
      : SessionElementStateKey(file, entry));
}
function dispatchElementSessionGesture(
  file: string,
  gesture: GestureMessage,
  model: { element(tid: number): Element | null | undefined },
  shouldRelease: boolean = false,
): number | null {
  let entries = gestureEntriesByFile.get(file) ?? [],
    entry: GestureEntry | undefined =
      gesture.gestureKey === undefined
        ? undefined
        : entries.find(
            (item: GestureEntry): boolean => item.key === gesture.gestureKey,
          );
  if (!entry) {
    if (
      SessionElementStateItems.includes(
        file + "|" + String(gesture.gestureKey),
      ) ||
      ((entry = entries.find(
        (item: GestureEntry): boolean => item.key === undefined,
      )),
      // 下面的属性访问都在 !entry 提前返回之后，运行时保证已登记。
      !entry ||
        gesture.gestureKey === undefined ||
        // 保持原实现：缺失时与原来一样抛错。
        model.element(gesture.tid) !== entry!.el)
    )
      return null;
    // 保持原实现：缺失时与原来一样抛错。
    entry!.key = gesture.gestureKey;
  }
  shouldRelease && SessionElementStateKey(file, entry!);
  // 保持原实现：entry 由上方登记查找得到，缺失时与原来一样抛错。
  let tid = parseInt(
    entry!.el.getAttribute(DcTplAttribute) ?? "",
    10,
  );
  // 保持原实现：缺失时与原来一样抛错。
  return model.element(tid) === entry!.el ? tid : null;
}
function registerLateGesture(
  file: string,
  gestureKey: number | string,
  pendingGesture: LateGestureEntry,
): void {
  let lateKey = file + "|" + String(gestureKey);
  lateGestureByKey.set(lateKey, pendingGesture);
  setTimeout((): void => {
    lateGestureByKey.get(lateKey) === pendingGesture &&
      (lateGestureByKey.delete(lateKey), pendingGesture.lapsed("late"));
  }, 3e3);
}
function claimLateGesture(
  file: string,
  gestureKey: number | string,
  element: Element,
  isFinalClaim?: boolean,
): unknown {
  let lateKey = file + "|" + String(gestureKey),
    entry = lateGestureByKey.get(lateKey);
  return entry === undefined
    ? isFinalClaim
      ? undefined
      : null
    : !isFinalClaim && entry.el !== element
      ? null
      : (lateGestureByKey.delete(lateKey),
        isFinalClaim && entry.el === element
          ? entry.edits
          : (entry.lapsed("stale"), isFinalClaim ? undefined : null));
}
function activeCropElement(): string | null {
  for (let [file, state] of SessionElementStateCache)
    if (state.cropping !== null) return file;
  return null;
}
function useActiveCropElement(): string | null {
  return (0, reactSessionElementState.useSyncExternalStore)(
    (onChange: () => void): (() => boolean) => (
      SessionElementStateSubscribers.add(onChange),
      (): boolean => SessionElementStateSubscribers.delete(onChange)
    ),
    activeCropElement,
  );
}
export {
  activeCropElement,
  claimLateGesture,
  CropIsNotAvailableHereForMessage,
  dispatchElementSessionGesture,
  reactSessionElementState,
  registerElementSession,
  registerLateGesture,
  SessionElementStateCache,
  gestureEntriesByFile,
  lateGestureByKey,
  SessionElementStateCroppingTargetSelectedConfig,
  SessionElementStateGet,
  SessionElementStateItems,
  SessionElementStateKey,
  SessionElementStateSubscribers,
  SessionElementStateUnloadedTurnedAutoConfig,
  unregisterElementSession,
  updateElementSessionState,
  useActiveCropElement,
  useElementSessionState,
};
export function installEditorSessionElementState(): () => void {
  return () => {
    reactSessionElementState = toModuleNamespace(
      load_react(),
      1,
    );
    SessionElementStateCroppingTargetSelectedConfig = {
      cropping: null,
      target: null,
      selected: null,
    };
    SessionElementStateCache = new Map();
    SessionElementStateSubscribers = new Set();
    // 运行时 target 可能为 null；读取方以 === null 判断，这里按非 null 视图声明。
    SessionElementStateGet = (file: string): ElementSessionStateView =>
      (SessionElementStateCache.get(file) ??
        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
        SessionElementStateCroppingTargetSelectedConfig) as ElementSessionStateView;
    gestureEntriesByFile = new Map();
    SessionElementStateItems = [];
    lateGestureByKey = new Map();
    SessionElementStateUnloadedTurnedAutoConfig = {
      unloaded:
        "This has not loaded, or its file is missing, so there is nothing to crop.",
      turned:
        "Crop does not work while this is flipped, skewed or unevenly scaled, or sits in a rotated or unevenly scaled container.",
      auto: "This has no set width or height, so a crop would resize it. Set a width or height first.",
      offboard: "Bring this back onto the artboard to crop it.",
      custom:
        "Its own CSS places or crops this in a form this editor cannot edit. Remove object-position or object-view-box to crop it here.",
      "foreign-zoom":
        "This was zoomed in Chrome or Edge. Crop it there: this browser cannot show the zoom.",
    };
  };
}
