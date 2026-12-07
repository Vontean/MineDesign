/** Restored application module; prepare first, initialize in original order. */
import type { FindCanvasAdapter, FindCanvasEnvironment, FindPageHandle } from "../contracts/find";
import { focusCanvasDocument } from "./focus";
import { load_react } from "../dependencies";
import { addNativeEventListener, McFindAttribute } from "../editor/keyboard/find";
import { createCanvasFindAdapter, revealFindMatchAfterSettle, revealFindMatchAfterTextEdit } from "../find/canvas-adapter";
import { useFindInPage } from "../find/controller";
import { toModuleNamespace } from "../module-helpers";

/** 已挂按键监听的画板窗口。 */
interface FrameKeyEntry {
  target: Window;
  off(): void;
}

/** 画板窗口按键监听注册表。 */
interface FrameKeyListenerRegistry {
  seen(frameKey: string, frameWindow: Window | null, attachKeyListeners: (frameWindow: Window) => () => void): void;
  drop(frameKey: string): void;
  gone(frameKey: string): void;
  dropAll(): void;
}

/** 键盘步进停点的状态：编辑/起步停点与所属画板。 */
interface StepChordState {
  editing: string | null;
  began: string | null;
  frame(file: string): HTMLIFrameElement | null;
  inside(): string | null;
  stopOf(stop: string): HTMLElement | null;
}

/** 画布查找适配器的宿主能力。 */
type KeyRoutingHost = FindCanvasEnvironment;

/** 画板按键路由的输入。 */
interface ArtboardKeyRoutingOptions {
  host: KeyRoutingHost;
  enabled: boolean;
  onEnter(): void;
  settle(callback: () => void): void;
  textEditOpen(): boolean;
  ownsStepChord(event: KeyboardEvent): boolean;
  pageOwnsKeys(file: string): boolean;
  subscribe(listener: () => void): () => void;
  textEditIn(): string | null;
  editBeganFromStop(): string | null;
  walkInside(): string | null;
  stopOf(stop: string): HTMLElement | null;
}

/** 画板按键路由暴露给画布的入口。 */
interface ArtboardKeyRouting {
  find: FindPageHandle;
  changed(): void;
  frameBooted(fileKey: string): void;
  frameSeen(fileKey: string): void;
  frameGone(fileKey: string): void;
}

/** useState 的设置函数。 */
type StateSetter<Value> = (next: Value | ((previous: Value) => Value)) => void;

var react_Eu: typeof import("react") & { default: typeof import("react") };
function isConnectedArtboardWindow(targetWindow: Window): boolean {
  try {
    return targetWindow.frameElement?.isConnected === true;
  } catch {
    return false;
  }
}
function createFrameKeyListenerRegistry(): FrameKeyListenerRegistry {
  let entries: Map<string, FrameKeyEntry> = new Map(),
    removeEntry: (frameKey: string) => void = (frameKey: string): void => {
      let entry = entries.get(frameKey);
      entries.delete(frameKey);
      try {
        entry?.off();
      } catch {}
    },
    pruneDisconnected: () => void = (): void => {
      for (let [staleKey, staleEntry] of [...entries])
        isConnectedArtboardWindow(staleEntry.target) || removeEntry(staleKey);
    };
  return {
    seen(frameKey: string, frameWindow: Window | null, attachKeyListeners: (frameWindow: Window) => () => void): void {
      pruneDisconnected();
      if (frameWindow === null || entries.get(frameKey)?.target === frameWindow) return;
      removeEntry(frameKey);
      let detachKeyListeners = attachKeyListeners(frameWindow),
        handlePageHide: (pageHideEvent: Event) => void = (pageHideEvent: Event): void => {
          // pagehide 事件由浏览器派发，带 persisted 字段。
          !(pageHideEvent as PageTransitionEvent).persisted &&
            entries.get(frameKey)?.target === frameWindow &&
            removeEntry(frameKey);
        },
        removePageHideListener: () => void = (): void => {};
      try {
        removePageHideListener = addNativeEventListener(
          frameWindow,
          "pagehide",
          handlePageHide,
          false,
        );
      } catch {}
      entries.set(frameKey, {
        target: frameWindow,
        off: (): void => {
          try {
            removePageHideListener();
          } finally {
            detachKeyListeners();
          }
        },
      });
    },
    drop: removeEntry,
    gone(frameKey: string): void {
      let entry = entries.get(frameKey);
      entry !== undefined &&
        !isConnectedArtboardWindow(entry.target) &&
        removeEntry(frameKey);
    },
    dropAll(): void {
      for (let frameKey of [...entries.keys()]) removeEntry(frameKey);
    },
  };
}
function frameStepChordOwner(
  frame: Element | null,
  stepState: StepChordState,
): (() => HTMLElement | null) | null {
  let activeStop: string | null = stepState.editing ?? stepState.began;
  if (activeStop === null || stepState.frame(activeStop) !== frame) return null;
  let wasBegunFromStop: boolean = stepState.began === activeStop,
    // 运行时保证：画板帧元素是 HTMLElement（iframe）。
    fallbackOwner: HTMLElement | null = stepState.editing === null ? (frame as HTMLElement | null) : null;
  return (): HTMLElement | null =>
    wasBegunFromStop && stepState.inside() === activeStop
      ? (stepState.stopOf(activeStop) ?? fallbackOwner)
      : fallbackOwner;
}
function useArtboardKeyRouting({
  host: host,
  enabled: enabled,
  onEnter: onEnter,
  settle: settle,
  textEditOpen: textEditOpen,
  ownsStepChord: ownsStepChord,
  pageOwnsKeys: pageOwnsKeys,
  subscribe: subscribe,
  textEditIn: textEditIn,
  editBeganFromStop: editBeganFromStop,
  walkInside: walkInside,
  stopOf: stopOf,
}: ArtboardKeyRoutingOptions): ArtboardKeyRouting {
  let [findAdapter]: [FindCanvasAdapter, StateSetter<FindCanvasAdapter>] = (0, react_Eu.useState)(
      (): FindCanvasAdapter => createCanvasFindAdapter(host),
    ),
    findController: FindPageHandle = useFindInPage({
      adapter: findAdapter,
      enabled: enabled,
      ownsStepChord: ownsStepChord,
      restoreFocus: focusCanvasDocument,
      returnTo: (frame: Element | null): (() => HTMLElement | null) | null =>
        frameStepChordOwner(frame, {
          editing: textEditIn(),
          began: editBeganFromStop(),
          frame: host.frame,
          inside: walkInside,
          stopOf: stopOf,
        }),
    }),
    onEnterRef: { current: () => void } = (0, react_Eu.useRef)(onEnter);
  onEnterRef.current = onEnter;
  (0, react_Eu.useEffect)((): (() => void) | undefined => {
    if (!findController.isOpen) return;
    let handleFocusIn: (event: Event) => void = (event: Event): void => {
      let isInsideFindBar: (element: Element | null) => boolean = (element: Element | null): boolean =>
        element instanceof Element &&
        element.closest("[" + McFindAttribute + "]") !== null;
      // focusin 事件由浏览器派发，带 target 与 relatedTarget。
      isInsideFindBar(event.target as Element | null) &&
        !isInsideFindBar((event as FocusEvent).relatedTarget as Element | null) &&
        onEnterRef.current();
    };
    onEnterRef.current();
    document.addEventListener("focusin", handleFocusIn);
    return (): void =>
      document.removeEventListener("focusin", handleFocusIn);
  }, [findController.isOpen]);
  (0, react_Eu.useEffect)(
    (): (() => void) => subscribe(findAdapter.changed),
    [subscribe, findAdapter],
  );
  let [frameKeyRegistry]: [FrameKeyListenerRegistry, StateSetter<FrameKeyListenerRegistry>] = (0, react_Eu.useState)(
      createFrameKeyListenerRegistry,
    ),
    pageOwnsKeysRef: { current: (file: string) => boolean } = (0, react_Eu.useRef)(pageOwnsKeys);
  pageOwnsKeysRef.current = pageOwnsKeys;
  let settleRef: { current: (callback: () => void) => void } = (0, react_Eu.useRef)(settle);
  settleRef.current = settle;
  let findOpenRef: { current: boolean } = (0, react_Eu.useRef)(findController.isOpen);
  findOpenRef.current = findController.isOpen;
  let runAfterSettle: (action: () => void) => void = (0, react_Eu.useCallback)(
      (action: () => void): void => {
        let current: boolean = findOpenRef.current;
        settleRef.current((): void => {
          (!current || findOpenRef.current) && action();
        });
      },
      [],
    ),
    openFindRef: { current: () => void } = (0, react_Eu.useRef)(findController.open);
  openFindRef.current = findController.open;
  let { attach: attachFind }: FindPageHandle = findController,
    getFrameWindow: (frameKey: string) => Window | null = (0, react_Eu.useCallback)(
      (frameKey: string): Window | null => {
        try {
          return host.frame(frameKey)?.contentWindow ?? null;
        } catch {
          return null;
        }
      },
      [host],
    ),
    handleFrameSeen: (frameKey: string) => void = (0, react_Eu.useCallback)(
      (frameKey: string): void => {
        // 查找回调的第二个参数就是带 target 的事件形态。
        let revealAfterTextEdit: (editedTarget: () => void, matchOptions?: unknown) => void = (
          editedTarget: () => void,
          matchOptions?: unknown,
        ): void =>
          revealFindMatchAfterTextEdit(
            matchOptions as { target?: { isContentEditable?: boolean } | null },
            pageOwnsKeysRef.current(frameKey),
            editedTarget,
            runAfterSettle,
            (): void => openFindRef.current(),
          );
        frameKeyRegistry.seen(
          frameKey,
          getFrameWindow(frameKey),
          (findTarget: Window): () => void =>
            attachFind(findTarget, (): boolean => pageOwnsKeysRef.current(frameKey), revealAfterTextEdit),
        );
      },
      [attachFind, frameKeyRegistry, getFrameWindow, runAfterSettle],
    ),
    handleFrameBooted: (frameKey: string) => void = (0, react_Eu.useCallback)(
      (frameKey: string): void => {
        frameKeyRegistry.drop(frameKey);
        handleFrameSeen(frameKey);
        findAdapter.frameBooted(frameKey);
      },
      [findAdapter, frameKeyRegistry, handleFrameSeen],
    ),
    handleFrameGone: (frameKey: string) => void = (0, react_Eu.useCallback)(
      (frameKey: string): void => frameKeyRegistry.gone(frameKey),
      [frameKeyRegistry],
    );
  (0, react_Eu.useEffect)(
    (): (() => void) => (): void => frameKeyRegistry.dropAll(),
    [frameKeyRegistry],
  );
  let textEditOpenRef: { current: () => boolean } = (0, react_Eu.useRef)(textEditOpen);
  textEditOpenRef.current = textEditOpen;
  let { step: stepFind }: FindPageHandle = findController,
    handleFindStep: (stepRequest: number) => void = (0, react_Eu.useCallback)(
      (stepRequest: number): void =>
        revealFindMatchAfterSettle(
          document.activeElement instanceof HTMLIFrameElement &&
            textEditOpenRef.current(),
          (): void => stepFind(stepRequest),
          runAfterSettle,
          (): void => openFindRef.current(),
        ),
      [stepFind, runAfterSettle],
    );
  return {
    find: (0, react_Eu.useMemo)(
      (): FindPageHandle => ({
        ...findController,
        bar: {
          ...findController.bar,
          onStep: handleFindStep,
        },
      }),
      [findController, handleFindStep],
    ),
    changed: findAdapter.changed,
    frameBooted: handleFrameBooted,
    frameSeen: handleFrameSeen,
    frameGone: handleFrameGone,
  };
}
export {
  createFrameKeyListenerRegistry,
  frameStepChordOwner,
  isConnectedArtboardWindow,
  react_Eu,
  useArtboardKeyRouting,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installCanvasKeyRouting(): () => void {
  return () => {
    react_Eu = toModuleNamespace(load_react(), 1);
  };
}
