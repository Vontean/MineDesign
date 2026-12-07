/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type {
  FindAdapter,
  FindController,
  FindPageHandle,
  FindPageOptions,
  FindPageState,
  FindSource,
  FindStatus,
} from "../contracts/find";
import { load_react, load_react_dom } from "../dependencies";
import { blockingOverlaySelector, hasBlockingOverlay, isClosedOverlay } from "../editor/chrome/overlay-state";
import { addNativeEventListener, findDirectionShortcut, guardedNativeEventHandler, installFindKeyboardHandlers, isFindShortcut, isTextEditableTarget, McFindAttribute } from "../editor/keyboard/find";
import { toModuleNamespace } from "../module-helpers";
import { useFrameFind } from "../platform/frame-host-bridge";

var react_Cl: typeof import("react");
var reactDOM_jCt: typeof import("react-dom");
const emptyFindStatus: FindStatus = {
  query: "",
  total: 0,
  current: 0,
  capped: false,
  searching: false,
};
const blockingFindDialogSelector: string = '[data-cds="Dialog"], [role="alertdialog"]:not([aria-modal="false"]), [role="dialog"][aria-modal="true"]';
function createFindController(
  adapter: FindAdapter,
  controllerOptions: { debounceMs?: number } = {},
): FindController {
  let value = controllerOptions.debounceMs ?? 120,
    values: Set<(status: FindStatus) => void> = new Set(),
    status = emptyFindStatus,
    items: FindSource[] = [],
    activeIndex = -1,
    debounceTimer: ReturnType<typeof setTimeout> | undefined,
    text = "",
    pendingQuery: string | undefined,
    searchAbort: AbortController | undefined,
    revealAbort: AbortController | undefined,
    flag = false,
    callback = (nextStatus: FindStatus): void => {
      status = nextStatus;
      for (let listener of [...values]) listener(status);
    },
    describeItem = (item: FindSource | undefined): string | undefined =>
      item === undefined ? undefined : adapter.describe?.(item),
    clearSearch = (): void => {
      debounceTimer !== undefined && clearTimeout(debounceTimer);
      debounceTimer = undefined;
    },
    runSearch = async (direction = 1): Promise<void> => {
      revealAbort?.abort();
      let controller = new AbortController();
      revealAbort = controller;
      let seenKeys: Set<string> = new Set();
      for (; !controller.signal.aborted && !flag; ) {
        let resultItem = items[activeIndex];
        if (resultItem === undefined || seenKeys.has(resultItem.key)) return;
        seenKeys.add(resultItem.key);
        pendingQuery = resultItem.key;
        let searchResult: boolean;
        try {
          searchResult = await adapter.reveal(resultItem, controller.signal);
        } catch {
          return;
        }
        if (
          controller.signal.aborted ||
          flag ||
          items[activeIndex]?.key !== resultItem.key
        )
          return;
        if (searchResult !== false) {
          adapter.paint(items, activeIndex);
          return;
        }
        items = items.filter(
          (item: FindSource): boolean => item.key !== resultItem.key,
        );
        activeIndex =
          items.length === 0
            ? -1
            : direction === 1
              ? activeIndex % items.length
              : (activeIndex - 1 + items.length) % items.length;
        callback({
          ...status,
          total: items.length,
          current: activeIndex + 1,
          place: describeItem(items[activeIndex]),
        });
        adapter.paint(items, activeIndex);
      }
    },
    refreshResults = async (): Promise<void> => {
      clearSearch();
      searchAbort?.abort();
      let controller = new AbortController();
      searchAbort = controller;
      let query = status.query,
        resultItems: FindSource[];
      try {
        resultItems = await adapter.search(query, controller.signal);
      } catch {
        resultItems = [];
      }
      if (controller.signal.aborted || flag || query !== status.query) return;
      let queryChanged = query !== text,
        previousKey = queryChanged ? undefined : items[activeIndex]?.key,
        isCapped = resultItems.length > 1e3;
      items = isCapped ? resultItems.slice(0, 1e3) : resultItems;
      (queryChanged || items.length === 0) && (pendingQuery = undefined);
      text = query;
      let nextIndex =
        previousKey === undefined
          ? -1
          : items.findIndex(
              (item: FindSource): boolean => item.key === previousKey,
            );
      activeIndex =
        items.length === 0
          ? -1
          : nextIndex !== -1
            ? nextIndex
            : queryChanged
              ? 0
              : Math.min(Math.max(activeIndex, 0), items.length - 1);
      callback({
        query: query,
        total: items.length,
        current: activeIndex + 1,
        capped: isCapped,
        searching: false,
        place: describeItem(items[activeIndex]),
      });
      adapter.paint(items, activeIndex);
      queryChanged && runSearch();
    },
    openSearch = (): void => {
      clearSearch();
      if (value <= 0) {
        refreshResults();
        return;
      }
      debounceTimer = setTimeout((): void => {
        refreshResults();
      }, value);
    },
    closeSearch = (): void => {
      clearSearch();
      text = "";
      searchAbort?.abort();
      revealAbort?.abort();
      items = [];
      activeIndex = -1;
      adapter.clear();
    },
    unsubscribeAdapter = adapter.subscribe?.((): void => {
      !flag && status.query !== "" && openSearch();
    });
  return {
    setQuery(query: string): void {
      if (!(flag || query === status.query)) {
        if (query === "") {
          closeSearch();
          callback(emptyFindStatus);
          return;
        }
        searchAbort?.abort();
        revealAbort?.abort();
        callback({
          ...status,
          query: query,
          searching: true,
        });
        openSearch();
      }
    },
    step(stepAmount: number): void {
      if (!(flag || status.query === "")) {
        if (status.query !== text) {
          debounceTimer !== undefined && refreshResults();
          return;
        }
        items.length !== 0 &&
          (items[activeIndex]?.key === pendingQuery &&
            (activeIndex = (activeIndex + stepAmount + items.length) % items.length),
          callback({
            ...status,
            current: activeIndex + 1,
            place: describeItem(items[activeIndex]),
          }),
          adapter.paint(items, activeIndex),
          runSearch(stepAmount));
      }
    },
    clear(): void {
      flag ||
        (closeSearch(),
        status !== emptyFindStatus && callback(emptyFindStatus));
    },
    status: (): FindStatus => status,
    subscribe(subscriber: (status: FindStatus) => void): () => void {
      values.add(subscriber);
      return (): void => {
        values.delete(subscriber);
      };
    },
    dispose(): void {
      flag || (closeSearch(), (flag = true), unsubscribeAdapter?.(), values.clear());
    },
  };
}
function isFindBlockedByDialog(document: Document): boolean {
  return (
    !!document.fullscreenElement ||
    [...document.querySelectorAll(blockingFindDialogSelector)].some(
      (overlay: Element): boolean => !isClosedOverlay(overlay),
    )
  );
}
function isFindBlockedByLinkMode(document: Document): boolean {
  return document.activeElement?.closest("[data-link-mode]") != null;
}
function isApplicationRootInert(document: Document): boolean {
  return document.getElementById("root")?.hasAttribute("inert") === true;
}
function dispatchFindEscape(document: Document): void {
  let value = document.defaultView?.KeyboardEvent;
  if (value === undefined) return;
  let keyboardEvent = new value("keydown", {
      key: "Escape",
      code: "Escape",
      bubbles: true,
      cancelable: true,
    }),
    // 文档里的活动元素在应用内是 HTMLElement。
    activeElement: HTMLElement | null = document.activeElement as HTMLElement | null,
    focusedElement =
      activeElement?.closest(blockingOverlaySelector) ?? null;
  activeElement !== null &&
    focusedElement !== null &&
    focusedElement !== activeElement &&
    isTextEditableTarget(activeElement) &&
    activeElement.blur();
  (focusedElement !== null && document.activeElement !== activeElement
    ? focusedElement
    : (activeElement ?? document.body)
  ).dispatchEvent(keyboardEvent);
  keyboardEvent.preventDefault();
}
function useFindInPage({
  adapter: adapter,
  enabled: enabled,
  isOurs: isOurs,
  ownsStepChord: ownsStepChord,
  viewMoves: viewMoves,
  restoreFocus: restoreFocus,
  returnTo: returnTo,
}: FindPageOptions): FindPageHandle {
  let [value, setOpen]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = (0, react_Cl.useState)(false),
    [frameFindEnabled, setFrameFindEnabled]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = (0, react_Cl.useState)(false),
    fieldRef: React.RefObject<HTMLInputElement | null> = (0, react_Cl.useRef)(null),
    returnFocusRef: React.RefObject<HTMLElement | null> = (0, react_Cl.useRef)(null),
    restoreFocusRef: React.RefObject<(() => HTMLElement | null) | null> = (0, react_Cl.useRef)(null),
    operationCount: React.RefObject<number> = (0, react_Cl.useRef)(0),
    viewMoveCount: React.RefObject<number> = (0, react_Cl.useRef)(0),
    findStateRef: React.RefObject<FindPageState> = (0, react_Cl.useRef)({
      adapter: adapter,
      isOpen: value,
      enabled: enabled,
      isOurs: isOurs,
      ownsStepChord: ownsStepChord,
      viewMoves: viewMoves,
      restoreFocus: restoreFocus,
      returnTo: returnTo,
    });
  (0, react_Cl.useEffect)((): void => {
    findStateRef.current = {
      adapter: adapter,
      isOpen: value,
      enabled: enabled,
      isOurs: isOurs,
      ownsStepChord: ownsStepChord,
      viewMoves: viewMoves,
      restoreFocus: restoreFocus,
      returnTo: returnTo,
    };
  });
  let [{ controller: findController, changes: changeNotifier }]: [
    { controller: FindController; changes: { notify?: () => void } },
    React.Dispatch<
      React.SetStateAction<{
        controller: FindController;
        changes: { notify?: () => void };
      }>
    >,
  ] = (0,
  react_Cl.useState)(() => {
    installFindKeyboardHandlers(window);
    let state: { notify?: () => void } = {};
    return {
      controller: createFindController({
        search: (query: string, searchOptions: AbortSignal): Promise<FindSource[]> =>
          findStateRef.current.adapter.search(query, searchOptions),
        reveal: (query: FindSource, revealOptions: AbortSignal): Promise<boolean> =>
          findStateRef.current.adapter.reveal(query, revealOptions),
        paint: (items: FindSource[], paintOptions: number): void =>
          findStateRef.current.adapter.paint(items, paintOptions),
        clear: (): void => findStateRef.current.adapter.clear(),
        describe: (item: FindSource): string | undefined =>
          findStateRef.current.adapter.describe?.(item),
        subscribe: (subscriber: () => void): (() => void) => (
          (state.notify = subscriber),
          (): void => {
            state.notify = undefined;
          }
        ),
      }),
      changes: state,
    };
  });
  (0, react_Cl.useEffect)(
    (): (() => void) | undefined => adapter.subscribe?.((): void => changeNotifier.notify?.()),
    [adapter, changeNotifier],
  );
  (0, react_Cl.useEffect)(
    (): (() => void) => (): void => {
      operationCount.current++;
      findController.clear();
    },
    [findController],
  );
  let isBlockedByDialog: () => boolean = (0, react_Cl.useCallback)((): boolean => {
      let current = findStateRef.current,
        isOpen = current.isOpen,
        // 文档里的活动元素在应用内是 HTMLElement。
        activeElement: HTMLElement | null = document.activeElement as HTMLElement | null;
      try {
        (typeof activeElement?.closest == "function" &&
          activeElement.closest("[" + McFindAttribute + "]") !==
            null) ||
          ((returnFocusRef.current =
            typeof activeElement?.focus == "function" ? activeElement : null),
          (restoreFocusRef.current =
            returnFocusRef.current === null
              ? null
              : (current.returnTo?.(returnFocusRef.current) ?? null)),
          (viewMoveCount.current = current.viewMoves?.() ?? 0));
        isOpen || (0, reactDOM_jCt.flushSync)((): void => setOpen(true));
        let fieldElement = fieldRef.current;
        fieldElement !== null &&
          activeElement?.tagName === "IFRAME" &&
          (activeElement.blur(), window.focus());
        fieldElement?.focus();
        if (
          fieldElement !== null &&
          document.activeElement === fieldElement
        ) {
          fieldElement.select();
          return true;
        }
      } catch {}
      isOpen || setOpen(false);
      return false;
    }, []),
    canFocusSearch: () => boolean = (0, react_Cl.useCallback)(
      (): boolean =>
        findStateRef.current.enabled && !isFindBlockedByDialog(document),
      [],
    ),
    handleFocusEvent: (eventTarget: EventTarget | null) => boolean = (0, react_Cl.useCallback)(
      (eventTarget: EventTarget | null): boolean => {
        if (findStateRef.current.isOurs?.(eventTarget) === false) return false;
        let operationId = ++operationCount.current;
        if (!canFocusSearch() || isFindBlockedByLinkMode(document)) return true;
        if (hasBlockingOverlay(document)) {
          let index = 0,
            callback = (): void => {
              if (operationId !== operationCount.current || !canFocusSearch()) return;
              let flag = false;
              try {
                hasBlockingOverlay(document)
                  ? index > 0 &&
                    index % 6 === 0 &&
                    index <= 18 &&
                    dispatchFindEscape(document)
                  : isApplicationRootInert(document) || (flag = isBlockedByDialog());
              } catch {
                flag = false;
              }
              !flag &&
                ++index < 40 &&
                window.requestAnimationFrame(callback);
            };
          dispatchFindEscape(document);
          window.requestAnimationFrame(callback);
          return true;
        }
        return isApplicationRootInert(document) ? true : isBlockedByDialog();
      },
      [isBlockedByDialog, canFocusSearch],
    ),
    handleStep: (stepAmount: number) => void = (0, react_Cl.useCallback)(
      (stepAmount: number): void => {
        !isFindBlockedByDialog(document) &&
          !isApplicationRootInert(document) &&
          !isFindBlockedByLinkMode(document) &&
          findController.step(stepAmount);
      },
      [findController],
    ),
    handleKeyDown: (event: KeyboardEvent) => void = (0, react_Cl.useCallback)(
      (event: KeyboardEvent): void => {
        let defaultPrevented: number | undefined = event.defaultPrevented
          ? undefined
          : findDirectionShortcut(event);
        if (
          !(
            defaultPrevented === undefined ||
            findStateRef.current.isOurs?.(event.target) === false
          ) &&
          !(
            event.key !== "F3" &&
            findStateRef.current.ownsStepChord?.(event) === true
          )
        ) {
          if (!findStateRef.current.isOpen) {
            handleFocusEvent(event.target) && event.preventDefault();
            return;
          }
          event.preventDefault();
          handleStep(defaultPrevented);
        }
      },
      [handleFocusEvent, handleStep],
    ),
    restoreFocusHandler: (focusEvent?: boolean) => void = (0, react_Cl.useCallback)(
      (focusEvent?: boolean): void => {
        let current = findStateRef.current;
        if (!current.isOpen) return;
        findController.clear();
        let returnFocus = returnFocusRef.current,
          restoreFocusCallback = restoreFocusRef.current;
        returnFocusRef.current = null;
        restoreFocusRef.current = null;
        let activeElement = document.activeElement,
          shouldRestore: boolean | undefined =
            focusEvent &&
            (activeElement === null ||
              activeElement === document.body ||
              activeElement.closest("[" + McFindAttribute + "]") !==
                null),
          restoredElement = shouldRestore ? (restoreFocusCallback?.() ?? null) : null,
          connectedElement =
            restoredElement ?? (shouldRestore && restoreFocusCallback === null ? returnFocus : null),
          viewChanged = (current.viewMoves?.() ?? 0) !== viewMoveCount.current,
          focusTarget: HTMLElement | null =
            shouldRestore && connectedElement?.isConnected === true && !viewChanged
              ? connectedElement
              : null;
        focusTarget?.focus(
          focusTarget === restoredElement
            ? {
                preventScroll: true,
              }
            : undefined,
        );
        let currentActiveElement = document.activeElement,
          hasActiveFindField: boolean =
            focusTarget !== null &&
            currentActiveElement !== null &&
            currentActiveElement !== document.body &&
            currentActiveElement.closest("[" + McFindAttribute + "]") ===
              null;
        setOpen(false);
        shouldRestore && !hasActiveFindField && current.restoreFocus?.();
      },
      [findController],
    ),
    closeFind: () => void = (0, react_Cl.useCallback)(
      (): void => restoreFocusHandler(true),
      [restoreFocusHandler],
    ),
    openFind: () => void = (0, react_Cl.useCallback)((): void => {
      handleFocusEvent(null);
    }, [handleFocusEvent]);
  useFrameFind(frameFindEnabled, openFind);
  (0, react_Cl.useEffect)((): void => {
    enabled || restoreFocusHandler(false);
  }, [enabled, restoreFocusHandler]);
  (0, react_Cl.useEffect)((): (() => void) => {
    let callback = (event: KeyboardEvent): void => {
      try {
        if (event.isComposing) {
          (isFindShortcut(event) ||
            findDirectionShortcut(event) !== undefined) &&
            findStateRef.current.isOurs?.(event.target) !== false &&
            event.preventDefault();
          return;
        }
        isFindShortcut(event)
          ? handleFocusEvent(event.target) && event.preventDefault()
          : handleKeyDown(event);
      } catch {
        return;
      }
    };
    window.addEventListener("keydown", callback, true);
    return (): void =>
      window.removeEventListener("keydown", callback, true);
  }, [handleFocusEvent, handleKeyDown]);
  let attachFindField: FindPageHandle["attach"] = (0, react_Cl.useCallback)(
    (
      callbackFn: EventTarget,
      callbackOptions?: () => unknown,
      runGuarded: (runCallback: () => void, options?: unknown) => void = (runCallback: () => void): void => runCallback(),
    ): (() => void) => {
      let guardedCallback = guardedNativeEventHandler(
          {
            findKey: (): boolean => handleFocusEvent(null),
            isOpen: (): boolean => findStateRef.current.isOpen,
            step: (stepAmount: number, stepOptions?: unknown): void =>
              runGuarded((): void => handleStep(stepAmount), stepOptions),
            ownsStepChord: (event: KeyboardEvent): boolean =>
              findStateRef.current.ownsStepChord?.(event) === true,
          },
          undefined,
          callbackOptions,
        ),
        items: Array<() => void> = [
          addNativeEventListener(
            callbackFn,
            "keydown",
            // 只挂在 keydown 上，收到的事件必为 KeyboardEvent
            guardedCallback as EventListener,
            true,
          ),
          addNativeEventListener(
            callbackFn,
            "keydown",
            // 只挂在 keydown 上，收到的事件必为 KeyboardEvent
            guardedCallback as EventListener,
            false,
          ),
        ];
      return (): void =>
        items.forEach((subscriber: () => void): void => subscriber());
    },
    [handleFocusEvent, handleStep],
  );
  return (0, react_Cl.useMemo)(
    (): FindPageHandle => ({
      isOpen: value,
      open: openFind,
      close: closeFind,
      step: handleStep,
      attach: attachFindField,
      bar: {
        open: value,
        subscribe: findController.subscribe,
        getStatus: findController.status,
        fieldRef: fieldRef,
        onQuery: findController.setQuery,
        onStep: handleStep,
        onClose: closeFind,
        onMounted: setFrameFindEnabled,
      },
    }),
    [value, openFind, closeFind, handleStep, attachFindField, findController],
  );
}
export {
  blockingFindDialogSelector,
  createFindController,
  dispatchFindEscape,
  emptyFindStatus,
  isApplicationRootInert,
  isFindBlockedByDialog,
  isFindBlockedByLinkMode,
  react_Cl,
  reactDOM_jCt,
  useFindInPage,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_dom 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installFindController(): () => void {
  return () => {
    react_Cl = toModuleNamespace(load_react(), 1);
    reactDOM_jCt = toModuleNamespace(
      load_react_dom(),
      1,
    );
  };
}
