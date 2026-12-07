import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { cn } from "@minedesign/cds/theme/class-names";
import { load_react, load_react_jsx_runtime, npm_useMediaQuery_Wpt } from "../../dependencies";
import { ChromeScrollbarLabel, FloatingScrollbar } from "./scrollbar";
import { reactCodeInspectorCodePanel } from "../code/inspector-code-panel";
import { toModuleNamespace } from "../../module-helpers";

/** 面板高度可用的上下限。 */
interface SheetHeightLimits {
  snapPx: number;
  floorPx: number;
  ceilingPx: number;
}

/** 键盘弹出/收起时的高度与键盘前的存档值。 */
interface KeyboardHeightState {
  heldPx: number | null;
  storedPreKeyboardPx: number | "auto" | null;
}

/** 拖动面板时的起点与最近一次高度。 */
interface SheetDragState {
  startY: number;
  startH: number;
  lastH?: number;
}

/** 面板外壳的样式分组。 */
interface InspectorShellStyle {
  container: string;
  style: React.CSSProperties;
  contentClass: string;
  showHandle: boolean | undefined;
}

/** useInspectorSheetHeight 暴露给外壳的状态。 */
interface InspectorSheetState {
  heightPx: number | undefined;
  dragging: boolean;
  keyboardInset: number;
  handleProps: {
    onPointerDown(event: React.PointerEvent<HTMLElement>): void;
    style: React.CSSProperties;
  };
  contentProps: {
    ref: (element: Element | null) => void;
  };
}

interface InspectorPanelShellProps {
  posture: "sheet" | "wide";
  filled?: boolean;
  headerRow?: React.ReactNode;
  headerAt?: "top" | "bottom";
  children?: React.ReactNode;
  "data-testid"?: string;
}

var jsxChromeInspectorSheet: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const ChromeInspectorSheetMediaQuery = "(max-width: 599px)";
const ChromeInspectorSheetConstant = 257;
const panelInsetPx = 12;
var reactChromeInspectorSheet: typeof import("react") & { default: typeof import("react") };
function clampInspectorSheetTop(
  topPx: number,
  sheetHeightPx: number,
  viewportHeightPx: number,
): number {
  return Math.max(0, Math.min(topPx, viewportHeightPx - sheetHeightPx - 12));
}
function inspectorKeyboardHeightState(
  previousKeyboardInset: number,
  keyboardInset: number,
  currentHeightPx: number | null,
  storedPreKeyboardPx: number | "auto" | null,
  heightLimits: SheetHeightLimits,
): KeyboardHeightState {
  return previousKeyboardInset <= 0 && keyboardInset > 0
    ? currentHeightPx == null
      ? {
          heldPx: clampInspectorSheetHeight(heightLimits.snapPx, heightLimits),
          storedPreKeyboardPx: "auto",
        }
      : {
          heldPx: clampInspectorSheetHeight(currentHeightPx, heightLimits),
          storedPreKeyboardPx: currentHeightPx,
        }
    : currentHeightPx == null
      ? {
          heldPx: currentHeightPx,
          storedPreKeyboardPx: storedPreKeyboardPx,
        }
      : previousKeyboardInset > 0 && keyboardInset <= 0
        ? storedPreKeyboardPx === "auto"
          ? {
              heldPx: null,
              storedPreKeyboardPx: null,
            }
          : {
              heldPx: clampInspectorSheetHeight(storedPreKeyboardPx ?? currentHeightPx, heightLimits),
              storedPreKeyboardPx: null,
            }
        : {
            heldPx: clampInspectorSheetHeight(currentHeightPx, heightLimits),
            storedPreKeyboardPx: storedPreKeyboardPx,
          };
}
function inspectorSheetHeightLimits(
  viewportHeight: number,
  keyboardInset: number = 0,
  bottomPadding: number = 0,
): SheetHeightLimits {
  let snapHeight = Math.round(viewportHeight * 0.47);
  return {
    snapPx: snapHeight,
    floorPx: Math.max(90, Math.min(90 + bottomPadding, snapHeight)),
    ceilingPx: Math.max(
      keyboardInset > 0 ? 90 : Math.round(viewportHeight * 0.47),
      viewportHeight - keyboardInset - 12,
    ),
  };
}
function clampInspectorSheetHeight(
  heightPx: number,
  limits: SheetHeightLimits,
): number {
  return Math.min(limits.ceilingPx, Math.max(limits.floorPx, heightPx));
}
function inspectorSheetTop(
  viewportHeight: number,
  visualHeight: number,
  offsetTop: number,
  scale: number,
): number {
  return Math.max(0, Math.round(viewportHeight - (visualHeight * scale + offsetTop)));
}
function useInspectorSheetHeight(isSheetActive?: boolean): InspectorSheetState {
  let [heightPx, setHeightPx]: [number | undefined, (next: number | undefined | ((current: number | undefined) => number | undefined)) => void] = (0,
    reactCodeInspectorCodePanel.useState)<number | undefined>(undefined),
    [isDragging, setIsDragging]: [boolean, (next: boolean) => void] = (0,
    reactCodeInspectorCodePanel.useState)(false),
    [keyboardInset, setKeyboardInset]: [number, (next: number) => void] = (0,
    reactCodeInspectorCodePanel.useState)(0),
    sheetRef: { current: HTMLElement | null } = (0, reactCodeInspectorCodePanel.useRef)(null),
    lastParentHeightRef: { current: number } = (0, reactCodeInspectorCodePanel.useRef)(0),
    previousKeyboardInsetRef: { current: number } = (0, reactCodeInspectorCodePanel.useRef)(0),
    storedPreKeyboardRef: { current: number | "auto" | null } = (0, reactCodeInspectorCodePanel.useRef)(null),
    keyboardInsetRef: { current: number } = (0, reactCodeInspectorCodePanel.useRef)(0),
    getParentHeight = (0,
    reactCodeInspectorCodePanel.useCallback)((): number => {
      let measuredHeight =
        // closest 命中的是带 data-posture 的面板容器（HTMLElement）；保持原实现直接读 offsetParent。
        (sheetRef.current?.closest("[data-posture]") as HTMLElement | null)
          ?.offsetParent
          ?.clientHeight ?? 0;
      measuredHeight > 0 && (lastParentHeightRef.current = measuredHeight);
      return lastParentHeightRef.current || window.innerHeight;
    }, []),
    getHeightLimits = (0,
    reactCodeInspectorCodePanel.useCallback)((): SheetHeightLimits => {
      let postureElement = sheetRef.current?.closest("[data-posture]"),
        bottomPadding = Math.round(
          parseFloat(
            postureElement?.ownerDocument.defaultView?.getComputedStyle(postureElement)
              .paddingBottom ?? "",
          ) || 0,
        );
      return inspectorSheetHeightLimits(getParentHeight(), keyboardInsetRef.current, bottomPadding);
    }, [getParentHeight]);
  (0, reactCodeInspectorCodePanel.useEffect)(() => {
    isSheetActive ||
      (setHeightPx(undefined), (storedPreKeyboardRef.current = null), (previousKeyboardInsetRef.current = 0));
  }, [isSheetActive]);
  (0, reactCodeInspectorCodePanel.useEffect)(() => {
    if (!isSheetActive) return;
    let handleResize = (): void => {
      let limits = getHeightLimits();
      setHeightPx(
        (currentHeight: number | undefined): number | undefined =>
          currentHeight == null
            ? currentHeight
            : clampInspectorSheetHeight(currentHeight, limits),
      );
    };
    window.addEventListener("resize", handleResize);
    return (): void =>
      window.removeEventListener("resize", handleResize);
  }, [isSheetActive, getHeightLimits]);
  (0, reactCodeInspectorCodePanel.useEffect)(() => {
    if (!isSheetActive) return;
    let current = previousKeyboardInsetRef.current;
    previousKeyboardInsetRef.current = keyboardInset;
    if (current === keyboardInset) return;
    let nextState = inspectorKeyboardHeightState(
      current,
      keyboardInset,
      heightPx ?? null,
      storedPreKeyboardRef.current,
      getHeightLimits(),
    );
    storedPreKeyboardRef.current = nextState.storedPreKeyboardPx;
    setHeightPx(nextState.heldPx ?? undefined);
  }, [isSheetActive, keyboardInset, getHeightLimits]);
  (0, reactCodeInspectorCodePanel.useEffect)(() => {
    if (!isSheetActive) return;
    let visualViewport = window.visualViewport;
    if (!visualViewport) return;
    let handleViewportChange = (): void => {
      let inset = inspectorSheetTop(
        window.innerHeight,
        visualViewport.height,
        visualViewport.offsetTop,
        visualViewport.scale,
      );
      keyboardInsetRef.current = inset;
      setKeyboardInset(inset);
    };
    handleViewportChange();
    visualViewport.addEventListener("resize", handleViewportChange);
    visualViewport.addEventListener("scroll", handleViewportChange);
    return (): void => {
      visualViewport.removeEventListener("resize", handleViewportChange);
      visualViewport.removeEventListener("scroll", handleViewportChange);
      setKeyboardInset(0);
    };
  }, [isSheetActive]);
  let dragStateRef: { current: SheetDragState | null } = (0, reactCodeInspectorCodePanel.useRef)(
      null,
    ),
    handlePointerDown = (0, reactCodeInspectorCodePanel.useCallback)(
      (event: React.PointerEvent<HTMLElement>): void => {
        if (!isSheetActive) return;
        let initialLimits = getHeightLimits(),
          startHeight: number = heightPx ?? initialLimits.snapPx;
        dragStateRef.current = {
          startY: event.clientY,
          startH: startHeight,
        };
        setIsDragging(true);
        let currentTarget = event.currentTarget;
        currentTarget.setPointerCapture(event.pointerId);
        let handlePointerMove = (moveEvent: PointerEvent): void => {
            let current = dragStateRef.current;
            if (!current) return;
            let nextHeight = clampInspectorSheetHeight(
              current.startH + (current.startY - moveEvent.clientY),
              getHeightLimits(),
            );
            current.lastH = nextHeight;
            setHeightPx(nextHeight);
          },
          handlePointerEnd = (endEvent: PointerEvent): void => {
            let current = dragStateRef.current;
            dragStateRef.current = null;
            setIsDragging(false);
            currentTarget.removeEventListener("pointermove", handlePointerMove);
            currentTarget.removeEventListener("pointerup", handlePointerEnd);
            currentTarget.removeEventListener("pointercancel", handlePointerEnd);
            if (!current) return;
            let limits = getHeightLimits(),
              finalHeight = clampInspectorSheetHeight(
                current.lastH ?? current.startH,
                limits,
              );
            keyboardInsetRef.current > 0 && (storedPreKeyboardRef.current = finalHeight);
            setHeightPx(finalHeight);
          };
        currentTarget.addEventListener("pointermove", handlePointerMove);
        currentTarget.addEventListener("pointerup", handlePointerEnd);
        currentTarget.addEventListener("pointercancel", handlePointerEnd);
      },
      [isSheetActive, getHeightLimits, heightPx],
    ),
    setSheetRef = (0, reactCodeInspectorCodePanel.useCallback)(
      (element: Element | null): void => {
        // ref 指向面板容器元素；保持原实现直接赋值。
        sheetRef.current = element as HTMLElement | null;
      },
      [],
    );
  return (0, reactCodeInspectorCodePanel.useMemo)(
    (): InspectorSheetState => ({
      heightPx: isSheetActive ? heightPx : undefined,
      dragging: isDragging,
      keyboardInset: ((): number => {
        if (!isSheetActive) return 0;
        let parentHeight = getParentHeight();
        return clampInspectorSheetTop(
          keyboardInset,
          heightPx ?? inspectorSheetHeightLimits(parentHeight, keyboardInset).ceilingPx,
          parentHeight,
        );
      })(),
      handleProps: {
        onPointerDown: handlePointerDown,
        style: {
          touchAction: "none",
        },
      },
      contentProps: {
        ref: setSheetRef,
      },
    }),
    [isSheetActive, isDragging, heightPx, keyboardInset, handlePointerDown, setSheetRef],
  );
}
function useInspectorPosture(): "sheet" | "wide" {
  return npm_useMediaQuery_Wpt(ChromeInspectorSheetMediaQuery)
    ? "sheet"
    : "wide";
}
function inspectorShellStyle(
  posture: "sheet" | "wide",
  isFilled?: boolean,
  heightPx?: number,
): InspectorShellStyle {
  return posture === "wide"
    ? {
        container: cn(
          "absolute z-20 flex flex-col overflow-hidden rounded-xl",
          "border bg-surface-2 shadow-lg",
        ),
        style: {
          top: panelInsetPx,
          right: panelInsetPx,
          width: ChromeInspectorSheetConstant,
          maxHeight: `calc(100% - ${panelInsetPx * 2}px)`,
        },
        contentClass: cn(
          "min-h-0 overflow-y-auto border-t",
          ChromeScrollbarLabel,
        ),
        showHandle: false,
      }
    : {
        container: cn(
          "relative z-20 flex w-full flex-col",
          "border-t bg-surface-panel",
          "pb-[var(--mc-foot-inset,0px)]",
        ),
        style: {
          height: isFilled
            ? heightPx != null
              ? `${heightPx}px`
              : `calc((100dvh - 68px) * ${0.47})`
            : undefined,
        },
        contentClass: cn(
          "flex min-h-0 flex-1 flex-col overflow-y-auto",
          ChromeScrollbarLabel,
        ),
        showHandle: isFilled,
      };
}
function InspectorPanelShell({
  posture: posture,
  filled: filled,
  headerRow: headerRow,
  headerAt = "bottom",
  children: children,
  "data-testid": dataTestid,
}: InspectorPanelShellProps) {
  useUiLocale();
  let sheetState = useInspectorSheetHeight(posture === "sheet" && filled),
    shellStyle = inspectorShellStyle(posture, filled, sheetState.heightPx),
    transitionClass =
      posture === "sheet" && !sheetState.dragging
        ? "transition-[height,transform] duration-200 ease-out motion-reduce:transition-none"
        : undefined,
    content = filled ? (
      <div
        data-testid={"dc-anchored-content"}
        ref={posture === "sheet" ? sheetState.contentProps.ref : undefined}
        className={cn(
          shellStyle.contentClass,
          "pb-3 select-none [&_input]:select-text [&_textarea]:select-text [--pp-label-w:88px]",
        )}
      >
        {children}
        <FloatingScrollbar />
      </div>
    ) : null;
  return (
    <div
      data-testid={dataTestid}
      data-posture={posture}
      className={cn(shellStyle.container, transitionClass)}
      style={{
        ...shellStyle.style,
        ...(sheetState.keyboardInset > 0
          ? {
              transform: `translateY(-${sheetState.keyboardInset}px)`,
              paddingBottom: `max(0px, calc(var(--mc-foot-inset, 0px) - ${sheetState.keyboardInset}px))`,
            }
          : null),
      }}
    >
      {posture === "wide" ? (<jsxChromeInspectorSheet.Fragment>
          {headerRow && (<div className={"shrink-0"}>{headerRow}</div>)}
          {content}
        </jsxChromeInspectorSheet.Fragment>) : (<jsxChromeInspectorSheet.Fragment>
          {shellStyle.showHandle && (<div
              data-testid={"dc-sheet-handle"}
              className={
                "absolute inset-x-0 -top-1.5 z-10 h-3 cursor-row-resize touch-none"
              }
              onPointerDown={sheetState.handleProps.onPointerDown}
              style={sheetState.handleProps.style}
            >
              <span
                aria-hidden={"true"}
                className={
                  "absolute top-0 left-1/2 hidden h-10 w-24 -translate-x-1/2 pointer-coarse:block"
                }
              />
            </div>)}
          {headerRow != null && headerAt === "top" && (<div className={"shrink-0 border-b"}>{headerRow}</div>)}
          {content}
          {headerRow && headerAt === "bottom" && (<div
              className={cn("shrink-0", filled && "border-t")}
            >
              {headerRow}
            </div>)}
        </jsxChromeInspectorSheet.Fragment>)}
    </div>
  );
}
export {
  ChromeInspectorSheetConstant,
  panelInsetPx,
  ChromeInspectorSheetMediaQuery,
  clampInspectorSheetHeight,
  clampInspectorSheetTop,
  inspectorKeyboardHeightState,
  InspectorPanelShell,
  inspectorSheetHeightLimits,
  inspectorSheetTop,
  inspectorShellStyle,
  jsxChromeInspectorSheet,
  reactChromeInspectorSheet,
  useInspectorPosture,
  useInspectorSheetHeight,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime、load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorChromeInspectorSheet(): () => void {
  return () => {
    jsxChromeInspectorSheet = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    reactChromeInspectorSheet = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
  };
}
