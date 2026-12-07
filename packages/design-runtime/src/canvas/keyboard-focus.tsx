/** Restored application module; prepare first, initialize in original order. */
import type { RefObject } from "react";
import { load_react } from "../dependencies";
import { initializeInspectorContext } from "../editor/inspector/context";
import { isEditingInputTarget } from "../editor/keyboard/find";
import { hasBlockingEditorOverlay } from "../editor/text/typing-target";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";

/** 键盘焦点可达的一块区域：元素、可选的焦点锚点与是否作为起始区域。 */
interface CanvasFocusRegion {
  el(): Element | null;
  home?: boolean;
  clipTo?(): Element | null;
  anchor?(): Element | null;
  fallback?(): Element | null;
  escapeHome?: boolean;
}
interface CanvasFocusRegionEntry {
  region: CanvasFocusRegion;
  el: Element;
}
interface CanvasFocusController {
  move(direction: number): void;
  goHome(currentElement?: Element | null): void;
  dispose(): void;
}
interface CanvasFocusControllerView {
  goHome(): void;
}
interface CanvasFocusState {
  rendered(element: Element): boolean;
  topmostAt(clientX: number, clientY: number): Element | null;
}
interface CanvasFocusOptions {
  blocked?: () => boolean;
  rendered?(element: Element): boolean;
  topmostAt?(clientX: number, clientY: number): Element | null;
}
interface FocusScopeBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
var react_LB: ModuleNamespace<typeof import("react")>;
const canvasFocusableSelector: string = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function isRenderedFocusableTarget(
  element: Element,
  { rendered: rendered, topmostAt: topmostAt }: CanvasFocusState,
  scope?: FocusScopeBounds | null,
): boolean {
  if (
    !element.matches(canvasFocusableSelector) ||
    element.closest('[inert], [hidden], [aria-hidden="true"]') != null ||
    !rendered(element)
  )
    return false;
  if (scope == null) return true;
  let bounds = element.getBoundingClientRect(),
    overlapLeft: number = Math.max(bounds.left, scope.left),
    overlapRight: number = Math.min(bounds.right, scope.right),
    overlapTop: number = Math.max(bounds.top, scope.top),
    overlapBottom: number = Math.min(bounds.bottom, scope.bottom);
  if (overlapLeft >= overlapRight || overlapTop >= overlapBottom) return false;
  let topmostElement = topmostAt(
    (overlapLeft + overlapRight) / 2,
    (overlapTop + overlapBottom) / 2,
  );
  return topmostElement == null || element.contains(topmostElement);
}
function createCanvasKeyboardFocusController(
  getRoot: () => CanvasFocusRegion[],
  {
    blocked: isBlocked = hasBlockingEditorOverlay,
    rendered: isRendered = (element: Element): boolean =>
      element.getClientRects().length > 0,
    topmostAt: findTopmostAt = (clientX: number, clientY: number): Element | null =>
      document.elementFromPoint(clientX, clientY),
  }: CanvasFocusOptions = {},
): CanvasFocusController {
  let state: CanvasFocusState = {
      rendered: isRendered,
      topmostAt: findTopmostAt,
    },
    cache: WeakMap<Element, Element> = new WeakMap(),
    getRegionEntries: () => CanvasFocusRegionEntry[] = (): CanvasFocusRegionEntry[] =>
      getRoot().flatMap((region: CanvasFocusRegion): CanvasFocusRegionEntry[] => {
        let regionElement: Element | null = region.el();
        return regionElement && regionElement.isConnected
          ? [
              {
                region: region,
                el: regionElement,
              },
            ]
          : [];
      }),
    findRegionIndex: (entries: CanvasFocusRegionEntry[], target: unknown) => number = (entries: CanvasFocusRegionEntry[], target: unknown): number => {
      if (!(target instanceof HTMLElement)) return -1;
      let bestIndex: number = -1;
      entries.forEach((entry: CanvasFocusRegionEntry, entryIndex: number): void => {
        entry.el.contains(target) &&
          (bestIndex === -1 || entries[bestIndex].el.contains(entry.el)) &&
          (bestIndex = entryIndex);
      });
      return bestIndex;
    },
    findActiveRegionIndex: (entries: CanvasFocusRegionEntry[]) => number = (entries: CanvasFocusRegionEntry[]): number =>
      findRegionIndex(entries, document.activeElement),
    focusRegion: (entries: CanvasFocusRegionEntry[], targetEntry: CanvasFocusRegionEntry) => boolean = (entries: CanvasFocusRegionEntry[], targetEntry: CanvasFocusRegionEntry): boolean => {
      let nestedEntries: CanvasFocusRegionEntry[] = entries.filter(
          (nestedEntry: CanvasFocusRegionEntry): boolean =>
            nestedEntry !== targetEntry && targetEntry.el.contains(nestedEntry.el),
        ),
        anchorElement: Element | null = targetEntry.region.anchor?.() ?? null;
      if (
        anchorElement &&
        anchorElement.isConnected &&
        targetEntry.el.contains(anchorElement) &&
        !nestedEntries.some(
          (nestedEntry: CanvasFocusRegionEntry): boolean => nestedEntry.el.contains(anchorElement),
        ) &&
        // 断言依据：焦点锚点来自可聚焦元素（按钮、链接或带 tabindex 的元素），是 HTMLElement。
        ((anchorElement as HTMLElement).focus({
          preventScroll: true,
        }),
        document.activeElement === anchorElement)
      )
        return true;
      let cachedElement: Element | undefined = cache.get(targetEntry.el),
        candidates: (Element | null)[] = [
          cachedElement && cachedElement.isConnected && targetEntry.el.contains(cachedElement)
            ? cachedElement
            : null,
          targetEntry.region.fallback?.() ?? null,
          ...targetEntry.el.querySelectorAll(canvasFocusableSelector),
        ],
        clipElement: Element | null = targetEntry.region.clipTo?.() ?? null,
        clipBounds: DOMRect | null = clipElement ? clipElement.getBoundingClientRect() : null;
      for (let candidate of candidates)
        if (
          !(
            !candidate ||
            nestedEntries.some(
              (nestedEntry: CanvasFocusRegionEntry): boolean => nestedEntry.el.contains(candidate),
            ) ||
            !isRenderedFocusableTarget(candidate, state, clipBounds)
          ) &&
          // 断言依据：候选来自可聚焦选择器，是 HTMLElement。
          ((candidate as HTMLElement).focus({
            preventScroll: clipElement !== null,
          }),
          document.activeElement === candidate)
        )
          return true;
      return false;
    },
    moveFocusRegion: (direction: number) => void = (direction: number): void => {
      if (isBlocked()) return;
      let entries: CanvasFocusRegionEntry[] = getRegionEntries(),
        length: number = entries.length;
      if (length === 0) return;
      let activeIndex: number = findActiveRegionIndex(entries),
        startIndex: number =
          activeIndex !== -1
            ? activeIndex
            : entries.findIndex(
                (entry: CanvasFocusRegionEntry): boolean | undefined => entry.region.home,
              );
      for (let count: number = 1; count <= length; count++) {
        let nextIndex: number =
          (((startIndex + direction * count) % length) + length) % length;
        if (nextIndex !== activeIndex && focusRegion(entries, entries[nextIndex])) return;
      }
    },
    handleFocusIn: (event: FocusEvent) => void = (event: FocusEvent): void => {
      let entries: CanvasFocusRegionEntry[] = getRegionEntries(),
        regionIndex: number = findRegionIndex(
          entries,
          event.target instanceof Element ? event.target : null,
        );
      // 断言依据：focusin 的目标是获得焦点的元素，WeakMap 只接受对象键。
      regionIndex !== -1 && cache.set(entries[regionIndex].el, event.target as Element);
    },
    isEscapeHeld: boolean = false,
    goHome: (
      currentElement?: Element | null,
    ) => void = (
      currentElement: Element | null = document.activeElement,
    ): void => {
      isEscapeHeld = true;
      let entries: CanvasFocusRegionEntry[] = getRegionEntries(),
        homeEntry: CanvasFocusRegionEntry | undefined = entries.find(
          (entry: CanvasFocusRegionEntry): boolean | undefined => entry.region.home,
        );
      (!homeEntry || !focusRegion(entries, homeEntry)) &&
        currentElement instanceof HTMLElement &&
        currentElement.blur();
    },
    handleKeyUp: (keyEvent: KeyboardEvent) => void = (keyEvent: KeyboardEvent): void => {
      keyEvent.key === "Escape" && (isEscapeHeld = false);
    },
    handleEscapeKeyDown: (event: KeyboardEvent) => void = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      if (event.repeat && isEscapeHeld) {
        event.preventDefault();
        return;
      }
      isEscapeHeld = false;
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        isBlocked()
      )
        return;
      let target: EventTarget | null = event.target;
      if (
        !(target instanceof HTMLElement) ||
        isEditingInputTarget(target) ||
        target.getAttribute("aria-expanded") === "true"
      )
        return;
      let entries: CanvasFocusRegionEntry[] = getRegionEntries(),
        activeIndex: number = findActiveRegionIndex(entries);
      activeIndex === -1 ||
        !entries[activeIndex].region.escapeHome ||
        (event.preventDefault(), goHome(target));
    },
    handleF6KeyDown: (event: KeyboardEvent) => void = (event: KeyboardEvent): void => {
      event.key !== "F6" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        isBlocked() ||
        (event.preventDefault(),
        event.repeat || moveFocusRegion(event.shiftKey ? -1 : 1));
    },
    handleRegionKeyEvent: (regionEvent: Event) => void = (regionEvent: Event): void =>
      // 断言依据：编辑器会话用 CustomEvent 派发 focus-region-key，detail 带 reverse。
      moveFocusRegion((regionEvent as CustomEvent<{ reverse?: boolean }>).detail.reverse ? -1 : 1);
  document.addEventListener("focusin", handleFocusIn);
  window.addEventListener("keydown", handleF6KeyDown, true);
  window.addEventListener("keydown", handleEscapeKeyDown, true);
  window.addEventListener("keyup", handleKeyUp, true);
  // 断言依据：焦点区域自定义事件派发的是 Event，处理器只读取 detail。
  window.addEventListener("focus-region-key", handleRegionKeyEvent as EventListener);
  return {
    move: moveFocusRegion,
    goHome: goHome,
    dispose(): void {
      document.removeEventListener("focusin", handleFocusIn);
      window.removeEventListener("keydown", handleF6KeyDown, true);
      window.removeEventListener("keydown", handleEscapeKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
      // focus-region-key 是自定义事件，处理函数按它的事件类型声明。
      window.removeEventListener("focus-region-key", handleRegionKeyEvent as EventListener);
    },
  };
}
function useCanvasKeyboardFocus(root: CanvasFocusRegion[], blocked: () => boolean): CanvasFocusControllerView {
  let rootRef: RefObject<CanvasFocusRegion[]> = (0, react_LB.useRef)(root);
  rootRef.current = root;
  let blockedRef: RefObject<() => boolean> = (0, react_LB.useRef)(blocked);
  blockedRef.current = blocked;
  let controllerRef: RefObject<CanvasFocusControllerView> = (0, react_LB.useRef)({
    goHome: (): void => {},
  });
  (0, react_LB.useEffect)((): (() => void) => {
    let controller: CanvasFocusController = createCanvasKeyboardFocusController(
      (): CanvasFocusRegion[] => rootRef.current,
      {
        blocked: (): boolean =>
          hasBlockingEditorOverlay() ||
          (blockedRef.current?.() ?? false),
      },
    );
    controllerRef.current.goHome = (): void => controller.goHome();
    return controller.dispose;
  }, []);
  return controllerRef.current;
}
export {
  canvasFocusableSelector,
  createCanvasKeyboardFocusController,
  isRenderedFocusableTarget,
  react_LB,
  useCanvasKeyboardFocus,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeInspectorContext）
export function installCanvasKeyboardFocus(): () => void {
  return () => {
    initializeInspectorContext();
    react_LB = toModuleNamespace(load_react(), 1);
  };
}
