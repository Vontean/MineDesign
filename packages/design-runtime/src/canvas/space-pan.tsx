/** Restored application module; prepare first, initialize in original order. */
import type { RefObject } from "react";
import { load_react } from "../dependencies";
import { isPropertyEditorTarget } from "../editor/keyboard/find";
import { isControlTarget } from "../editor/keyboard/paste";
import { hasBlockingEditorOverlay } from "../editor/text/typing-target";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";

type PanKeyboardTarget = EventTarget & Partial<Element> & { readonly isContentEditable?: boolean };
interface SpacePanController {
  claimPan(): boolean;
  dispose(): void;
}
interface SpacePanOptions {
  blocked?: () => boolean;
}
interface SpacePanState {
  held: boolean;
  heldRef: RefObject<boolean>;
  claimPan(): boolean;
}
var react_GT: ModuleNamespace<typeof import("react")>;
function isPanKeyboardInput(target?: unknown): boolean {
  // 断言依据：按键事件的 target 是元素或 Document，Document 上这些字段读出来是 undefined。
  let element = target as PanKeyboardTarget | null | undefined;
  return (
    element != null &&
    typeof element.tagName == "string" &&
    (/^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) ||
      element.isContentEditable === true ||
      isPropertyEditorTarget(element))
  );
}
function createSpacePanKeyboardController(
  onHeldChange: (held: boolean) => void,
  controllerOptions: SpacePanOptions = {},
): SpacePanController {
  let isBlocked = controllerOptions.blocked ?? hasBlockingEditorOverlay,
    isHeld: boolean = false,
    shouldPreventKeyup: boolean = false,
    isPanClaimed: boolean = false,
    setHeld: (nextHeld: boolean) => void = (nextHeld: boolean): void => {
      nextHeld || (shouldPreventKeyup = false);
      isHeld !== nextHeld && ((isHeld = nextHeld), onHeldChange(nextHeld));
    },
    // 断言依据：键盘事件的目标是元素或 Document，下面两个判定只读取元素的属性与选择器。
    handleKeyDown: (event: KeyboardEvent) => void = (event: KeyboardEvent): void => {
      event.code !== "Space" ||
        isBlocked() ||
        isPanKeyboardInput(event.target) ||
        (!event.defaultPrevented &&
          (event.repeat ||
            isPanClaimed ||
            // isControlTarget 只读取元素上的可选字段。
            !isControlTarget(event.target as EventTarget & Partial<HTMLElement>)) &&
          event.preventDefault(),
        !event.repeat && (setHeld(true), isPanClaimed && (shouldPreventKeyup = true)));
    },
    handleKeyUp: (event: KeyboardEvent) => void = (event: KeyboardEvent): void => {
      event.code === "Space" &&
        (isHeld && shouldPreventKeyup && event.preventDefault(), setHeld(false));
    },
    handlePointerEnd: () => void = (): void => {
      isPanClaimed = false;
    },
    handleBlur: () => void = (): void => {
      isPanClaimed = false;
      setHeld(false);
    };
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp, true);
  window.addEventListener("pointerup", handlePointerEnd, true);
  window.addEventListener("pointercancel", handlePointerEnd, true);
  window.addEventListener("blur", handleBlur);
  return {
    claimPan(): boolean {
      isHeld && (shouldPreventKeyup = isPanClaimed = true);
      return isHeld;
    },
    dispose(): void {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp, true);
      window.removeEventListener("pointerup", handlePointerEnd, true);
      window.removeEventListener(
        "pointercancel",
        handlePointerEnd,
        true,
      );
      window.removeEventListener("blur", handleBlur);
    },
  };
}
function useSpacePanKeyboard(): SpacePanState {
  let [isHeldState, setIsHeldState] = (0, react_GT.useState)(false),
    heldRef: RefObject<boolean> = (0, react_GT.useRef)(false),
    controllerRef: RefObject<SpacePanController | null> = (0, react_GT.useRef)(null);
  (0, react_GT.useEffect)((): (() => void) => {
    let controller: SpacePanController = createSpacePanKeyboardController(
      (nextHeld: boolean): void => {
        heldRef.current = nextHeld;
        setIsHeldState(nextHeld);
      },
    );
    controllerRef.current = controller;
    return (): void => {
      controllerRef.current = null;
      controller.dispose();
    };
  }, []);
  let claimPan: () => boolean = (0, react_GT.useCallback)(
    (): boolean => controllerRef.current?.claimPan() ?? false,
    [],
  );
  return {
    held: isHeldState,
    heldRef: heldRef,
    claimPan: claimPan,
  };
}
export {
  createSpacePanKeyboardController,
  isPanKeyboardInput,
  react_GT,
  useSpacePanKeyboard,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installCanvasSpacePan(): () => void {
  return () => {
    react_GT = toModuleNamespace(load_react(), 1);
  };
}
