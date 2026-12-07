import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { PopoverPopoverRootTriggerPopupConfig } from "@minedesign/cds/popover/popover";
import { load_react_jsx_runtime } from "../../dependencies";
import { blurPopoverTextInput, choosePopoverPlacement, ChromeFocusConstant, ChromeFocusContext, reactChromeFocus, reactDomChromeFocus, type ChromePopoverSide } from "./focus";
import { ChromeMenuItemTarget, getFocusableElements, isBaseUiFocusGuard } from "./menu-item";
import { hasOpenCdsOverlay, joinClassNames, openCdsOverlaySelector, undoStepOverlayProps } from "./overlay-state";
import { reactForEditorPopover } from "./theme";
import { toModuleNamespace } from "../../module-helpers";

/** Base UI 弹层关闭详情里用到的字段。 */
interface PopoverChangeDetails {
  reason: string;
  event: Event;
  cancel(): void;
}

/** 弹层的侧边：只取竖直/水平四个方向。 */
type PopoverSide = ChromePopoverSide;

/** 触发元素的 render 形式（元素或 Base UI 渲染函数）。 */
type PopoverTriggerRender = NonNullable<React.ComponentProps<typeof PopoverPopoverRootTriggerPopupConfig.Trigger>["render"]>;

interface EditorPopoverProps {
  open?: boolean;
  onClose(): void;
  trigger?: PopoverTriggerRender;
  onOpen?(): void;
  children?: React.ReactNode;
  align?: "left" | "right";
  side?: string;
  planHeight?: number;
  positionAnchor?(): Element | null | undefined;
  popupAttrs?: Record<string, unknown>;
  editsAreUndoSteps?: boolean;
  padding?: "default" | "none";
  className?: string;
  "aria-label"?: string;
  focusOnOpen?: boolean;
  initialFocus?: boolean | ((openReason: string) => void | boolean | HTMLElement | null);
  keepFocus?: boolean;
}

var jsxChromePopover: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const ChromePopoverItems: symbol[] = [];
function usePopoverDismissal({ onClose: onClose }: { onClose(): void }): React.ReactPortal {
  let latestOnCloseRef = (0, reactChromeFocus.useRef)(onClose);
  latestOnCloseRef.current = onClose;
  let scrimRef: { current: HTMLDivElement | null } = (0, reactChromeFocus.useRef)(null),
    isPointerPressedRef = (0, reactChromeFocus.useRef)(false),
    [isDragging, setIsDragging] = (0, reactChromeFocus.useState)(false),
    isDraggingRef = (0, reactChromeFocus.useRef)(false);
  (0, reactChromeFocus.useEffect)(() => {
    let handleDragStart = (): void => {
        isDraggingRef.current = true;
        scrimRef.current && (scrimRef.current.style.pointerEvents = "none");
        setIsDragging(true);
      },
      handleDragEnd = (): void => {
        isDraggingRef.current = false;
        scrimRef.current && (scrimRef.current.style.pointerEvents = "");
        setIsDragging(false);
      };
    document.addEventListener("dragstart", handleDragStart, true);
    document.addEventListener("dragend", handleDragEnd, true);
    document.addEventListener("drop", handleDragEnd, true);
    let current = scrimRef.current,
      handleWheel = (event: WheelEvent): void => {
        event.preventDefault();
        if (!current) return;
        current.style.pointerEvents = "none";
        blurPopoverTextInput();
        latestOnCloseRef.current();
        let elementUnderPointer = document.elementFromPoint?.(
          event.clientX,
          event.clientY,
        );
        elementUnderPointer &&
          elementUnderPointer !== current &&
          elementUnderPointer.dispatchEvent(new WheelEvent("wheel", event));
      },
      handleGesture = (event: Event): void => {
        event.preventDefault();
        current && (current.style.pointerEvents = "none");
        blurPopoverTextInput();
        latestOnCloseRef.current();
      };
    current?.addEventListener("wheel", handleWheel, {
      passive: false,
    });
    current?.addEventListener("gesturestart", handleGesture, {
      passive: false,
    });
    current?.addEventListener("gesturechange", handleGesture, {
      passive: false,
    });
    return () => {
      document.removeEventListener("dragstart", handleDragStart, true);
      document.removeEventListener("dragend", handleDragEnd, true);
      document.removeEventListener("drop", handleDragEnd, true);
      current?.removeEventListener("wheel", handleWheel);
      current?.removeEventListener("gesturestart", handleGesture);
      current?.removeEventListener("gesturechange", handleGesture);
    };
  }, []);
  return (0, reactDomChromeFocus.createPortal)(
    <div
      ref={scrimRef}
      data-mc-scrim={""}
      aria-hidden={"true"}
      className={"fixed inset-0 z-scrim"}
      style={{
        pointerEvents: isDragging ? "none" : undefined,
      }}
      onPointerDown={(event: React.PointerEvent<HTMLDivElement>): void => {
        event.preventDefault();
        event.stopPropagation();
        blurPopoverTextInput();
        event.button === 0
          ? (isPointerPressedRef.current = true)
          : ((event.currentTarget.style.pointerEvents = "none"), onClose());
      }}
      onPointerCancel={() => {
        isPointerPressedRef.current && ((isPointerPressedRef.current = false), onClose());
      }}
      onClick={(event: React.MouseEvent<HTMLDivElement>): void => {
        event.stopPropagation();
        isPointerPressedRef.current && ((isPointerPressedRef.current = false), onClose());
      }}
      onContextMenu={(event: React.MouseEvent<HTMLDivElement>): void => {
        event.preventDefault();
        event.stopPropagation();
        blurPopoverTextInput();
        onClose();
      }}
      onDragEnter={() => {
        isDraggingRef.current || (blurPopoverTextInput(), onClose());
      }}
    />,
    document.body,
  );
}
function suppressEscapeRelease(isEnterInitiallyDown?: boolean): () => void {
  let isEnterDown = isEnterInitiallyDown,
    isEnterRepeating = false,
    isReleaseRequested = false,
    removeListeners = (): void => {
      window.removeEventListener("keydown", handleEnterKey, true);
      window.removeEventListener("keyup", handleEnterKey, true);
      window.removeEventListener("click", handleClick, true);
      window.removeEventListener("blur", handleBlur);
    },
    handleEnterKey = (keyEvent: KeyboardEvent): void => {
      keyEvent.key === "Enter" &&
        ((isEnterDown = keyEvent.type === "keydown"),
        (isEnterRepeating = isEnterDown && keyEvent.repeat),
        isReleaseRequested && !isEnterRepeating && removeListeners());
    },
    handleBlur = (): void => {
      isEnterDown = isEnterRepeating = false;
      isReleaseRequested && removeListeners();
    },
    handleClick = (event: MouseEvent): void => {
      !isEnterRepeating ||
        event.detail !== 0 ||
        (event.preventDefault(), event.stopPropagation());
    };
  window.addEventListener("keydown", handleEnterKey, true);
  window.addEventListener("keyup", handleEnterKey, true);
  window.addEventListener("click", handleClick, true);
  window.addEventListener("blur", handleBlur);
  return () => {
    isReleaseRequested = true;
    isEnterDown || removeListeners();
  };
}
function useEscapeReleaseSuppression(isActive?: boolean): void {
  (0, reactForEditorPopover.useEffect)(
    () => (isActive ? suppressEscapeRelease(false) : undefined),
    [isActive],
  );
}
function clearEscapeReleaseSuppression(): void {
  suppressEscapeRelease(true)();
}
function EditorPopover({
  open: open,
  onClose: onClose,
  trigger: trigger,
  onOpen: onOpen,
  children: children,
  align = "right",
  side: side,
  planHeight: planHeight,
  positionAnchor: positionAnchor,
  popupAttrs: popupAttrs,
  editsAreUndoSteps = false,
  padding = "default",
  className: className,
  "aria-label": ariaLabel,
  focusOnOpen = false,
  initialFocus: initialFocus,
  keepFocus = false,
}: EditorPopoverProps) {
  useUiLocale();
  let popupRef: { current: HTMLDivElement | null } = (0, reactForEditorPopover.useRef)(null);
  useEscapeReleaseSuppression(open && focusOnOpen);
  let anchorMarkerRef: { current: HTMLSpanElement | null } = (0, reactForEditorPopover.useRef)(null),
    focusContextSide = (0, reactForEditorPopover.useContext)(
      ChromeFocusContext,
    ),
    contextSide = side === undefined ? focusContextSide : undefined,
    // 侧边名由调用方按四个方向传入；保持原实现直接取值。
    resolvedSide: ChromePopoverSide = side as ChromePopoverSide ?? contextSide ?? "bottom",
    isVerticalSide = resolvedSide === "bottom" || resolvedSide === "top",
    [placement, setPlacement]: [{ side: ChromePopoverSide; maxHeight: number | undefined }, (next: { side: ChromePopoverSide; maxHeight: number | undefined } | ((current: { side: ChromePopoverSide; maxHeight: number | undefined }) => { side: ChromePopoverSide; maxHeight: number | undefined })) => void] = (0, reactForEditorPopover.useState)({
      side: isVerticalSide ? resolvedSide : "bottom",
      maxHeight: undefined,
    // 初值里 maxHeight 恒为 undefined，之后由 choosePopoverPlacement 写入数字。
    } as { side: ChromePopoverSide; maxHeight: number | undefined });
  (0, reactForEditorPopover.useLayoutEffect)(() => {
    open &&
      setPlacement(
        isVerticalSide && planHeight !== undefined
          ? choosePopoverPlacement(
              positionAnchor?.() ?? anchorMarkerRef.current?.parentElement,
              planHeight,
              resolvedSide,
              contextSide !== undefined ? ChromeFocusConstant : undefined,
            )
          : {
              side: isVerticalSide ? resolvedSide : "bottom",
              maxHeight: undefined,
            },
      );
  }, [open]);
  let shouldLimitHeight = isVerticalSide && planHeight !== undefined,
    popupSide = isVerticalSide ? placement.side : resolvedSide,
    onCloseRef = (0, reactForEditorPopover.useRef)(onClose);
  onCloseRef.current = onClose;
  let onOpenRef = (0, reactForEditorPopover.useRef)(onOpen);
  onOpenRef.current = onOpen;
  let hasClosedRef = (0, reactForEditorPopover.useRef)(false);
  (0, reactForEditorPopover.useEffect)(() => {
    if (!open) return;
    hasClosedRef.current = false;
    let popoverToken = Symbol("popover");
    ChromePopoverItems.push(popoverToken);
    let isTopmostPopover = () =>
        ChromePopoverItems[ChromePopoverItems.length - 1] === popoverToken,
      handlePointerDownOutside = (event: PointerEvent): void => {
        if (!isTopmostPopover()) return;
        // 保持原实现：指针事件目标是节点；非 Node 时读取 contains 与原来一样抛错。
        let target = event.target as Node | null;
        if (
          (target instanceof Element &&
            target.hasAttribute("data-mc-scrim")) ||
          hasOpenCdsOverlay() ||
          (target instanceof Element &&
            target.closest(openCdsOverlaySelector) !== null)
        )
          return;
        let isInsideAnchorParent =
            anchorMarkerRef.current?.parentElement?.contains(target) ?? false,
          isInsidePopup = popupRef.current?.contains(target) ?? false;
        !isInsideAnchorParent && !isInsidePopup && onCloseRef.current();
      },
      handleStripPointerDown = (event: PointerEvent): void => {
        let target = event.target;
        target instanceof Element &&
          target.closest("[data-mc-strip]") !== null &&
          handlePointerDownOutside(event);
      },
      handleWindowKeyDown = (event: KeyboardEvent): void => {
        event.defaultPrevented ||
          !isTopmostPopover() ||
          hasOpenCdsOverlay() ||
          (event.key === "Escape" &&
            (event.preventDefault(), onCloseRef.current()));
      },
      handleEscapeCapture = (event: KeyboardEvent): void => {
        if (
          event.key !== "Escape" ||
          event.defaultPrevented ||
          event.isComposing ||
          !isTopmostPopover() ||
          hasOpenCdsOverlay()
        )
          return;
        // 键事件目标按元素处理：保持原实现，非元素目标与原来一样抛错。
        let target = event.target as HTMLElement | null;
        (target &&
          (popupRef.current?.contains(target) ||
            target.closest("[data-mc-popover]") !== null) &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)) ||
          (event.preventDefault(),
          event.stopPropagation(),
          onCloseRef.current());
      };
    document.addEventListener("pointerdown", handlePointerDownOutside);
    document.addEventListener("pointerdown", handleStripPointerDown, {
      capture: true,
    });
    window.addEventListener("keydown", handleWindowKeyDown);
    window.addEventListener("keydown", handleEscapeCapture, {
      capture: true,
    });
    return () => {
      let tokenIndex = ChromePopoverItems.indexOf(popoverToken);
      tokenIndex >= 0 && ChromePopoverItems.splice(tokenIndex, 1);
      document.removeEventListener("pointerdown", handlePointerDownOutside);
      document.removeEventListener("pointerdown", handleStripPointerDown, {
        capture: true,
      });
      window.removeEventListener("keydown", handleWindowKeyDown);
      window.removeEventListener("keydown", handleEscapeCapture, {
        capture: true,
      });
    };
  }, [open]);
  return (
    <jsxChromePopover.Fragment>
      <span ref={anchorMarkerRef} className={"hidden"} aria-hidden={"true"} />
      {open ? ((() => {
            const _Component = usePopoverDismissal;
            return <_Component onClose={(): void => onCloseRef.current()} />;
          })()) : (null)}
      <PopoverPopoverRootTriggerPopupConfig.Root
        open={open}
        onOpenChange={(isOpening: boolean, changeDetails: PopoverChangeDetails) => {
          if (isOpening) {
            onOpenRef.current?.();
            return;
          }
          if (changeDetails.reason === "escape-key") {
            changeDetails.event.defaultPrevented ||
              (changeDetails.event.preventDefault(),
              hasClosedRef.current || onCloseRef.current(),
              (hasClosedRef.current = true));
            changeDetails.cancel();
            return;
          }
          if (
            changeDetails.reason === "trigger-press" ||
            changeDetails.reason === "imperative-action" ||
            changeDetails.reason === "close-press" ||
            (changeDetails.reason === "focus-out" &&
              isBaseUiFocusGuard(changeDetails))
          ) {
            hasClosedRef.current || onCloseRef.current();
            hasClosedRef.current = true;
            return;
          }
          changeDetails.cancel();
        }}
      >
        {trigger !== undefined ? (<PopoverPopoverRootTriggerPopupConfig.Trigger
            render={trigger}
          />) : (null)}
        {/* 保持原实现：方向名按调用方传入值透传给 CDS Popup。 */}
        <PopoverPopoverRootTriggerPopupConfig.Popup
          ref={popupRef}
          aria-label={ariaLabel}
          anchor={(): Element | null =>
            positionAnchor?.() ?? anchorMarkerRef.current?.parentElement ?? null
          }
          side={popupSide}
          align={!isVerticalSide || align === "left" ? "start" : "end"}
          sideOffset={resolvedSide === "right" ? 12 : resolvedSide === "left" ? 8 : 4}
          style={
            shouldLimitHeight && placement.maxHeight !== undefined
              ? {
                  maxHeight: `min(${placement.maxHeight}px, var(--available-height))`,
                }
              : undefined
          }
          padding={"none"}
          initialFocus={focusOnOpen ? initialFocus : false}
          finalFocus={
            focusOnOpen ? (trigger !== undefined ? true : undefined) : false
          }
          onKeyDown={
            focusOnOpen && trigger === undefined
              ? (event: React.KeyboardEvent<Element>) => {
                  if (event.key !== "Tab") return;
                  let current = popupRef.current;
                  if (
                    !current ||
                    !current.contains(document.activeElement)
                  )
                    return;
                  let focusableElements = getFocusableElements(
                    current,
                  );
                  if (focusableElements.length === 0) return;
                  let firstFocusable = focusableElements[0],
                    lastFocusable = focusableElements[focusableElements.length - 1];
                  event.shiftKey &&
                  document.activeElement === firstFocusable
                    ? (event.preventDefault(), lastFocusable?.focus())
                    : !event.shiftKey &&
                      document.activeElement === lastFocusable &&
                      (event.preventDefault(), firstFocusable?.focus());
                }
              : undefined
          }
          data-mc-popover={""}
          {...(editsAreUndoSteps ? undoStepOverlayProps : {})}
        >
          {/* 保持原实现：调用方传入的属性对象原样展开到弹层内容上。 */}
          <div
            {...(popupAttrs as React.HTMLAttributes<HTMLDivElement>)}
            className={joinClassNames(
              "min-w-48",
              padding === "none" ? undefined : "p-1",
              className,
            )}
            onMouseDown={keepFocus ? ChromeMenuItemTarget : undefined}
          >
            <ChromeFocusContext.Provider value={undefined}>
              {children}
            </ChromeFocusContext.Provider>
          </div>
        </PopoverPopoverRootTriggerPopupConfig.Popup>
      </PopoverPopoverRootTriggerPopupConfig.Root>
    </jsxChromePopover.Fragment>
  );
}
export {
  ChromePopoverItems,
  clearEscapeReleaseSuppression,
  EditorPopover,
  jsxChromePopover,
  suppressEscapeRelease,
  useEscapeReleaseSuppression,
  usePopoverDismissal,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorChromePopover(): () => void {
  return () => {
    jsxChromePopover = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
