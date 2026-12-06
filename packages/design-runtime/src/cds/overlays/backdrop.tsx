import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import * as reactOverlaysBackdrop from "react";
import * as jsxOverlaysBackdrop from "react/jsx-runtime";
import * as reactDomOverlaysBackdrop from "react-dom";
import type { OverlayKind } from "../../contracts/ui";
import { initializeOverlaysAndroidCloseWatcher, useAndroidCloseWatcher } from "./android-close-watcher";
import { initializeOverlaysLayers, useDefaultLayer } from "./layers";
import { initializeSheetMotionClassNames, sheetBackdropClassName } from "../platform/reduced-motion";
import { initializeRootFontSizeHooks, PopupSurface } from "../platform/root-font-size";
import { initializeSheetsPopupStack, SheetPopupContext } from "../sheets/popup-stack";
import { initializeCdsRoot, useCdsWindow, useOverlayRoot } from "../theme/root";
import { initializeNpm_clsx_xh, npm_clsx_Ea } from "../../dependencies";

export const CdsSheetPendingAttribute = "data-cds-sheet-pending";
export const OverlaysBackdropVisibilityOpacityConfig: React.CSSProperties = {
  visibility: "hidden",
  opacity: 0,
};
export const OverlaysBackdropPreventDefault = (
  event: Pick<React.SyntheticEvent, "preventDefault">,
): void => {
  event.preventDefault();
};

/** 背景层常量已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeOverlaysBackdrop(): void {}
function useRestoreFocusOnClose(
  isOpen: boolean,
): React.RefCallback<HTMLElement> {
  let triggerElementRef = (0, reactOverlaysBackdrop.useRef)<HTMLElement | null>(null),
    wasOpenRef = (0, reactOverlaysBackdrop.useRef)(isOpen);
  (0, reactOverlaysBackdrop.useEffect)(() => {
    wasOpenRef.current &&
      !isOpen &&
      triggerElementRef.current?.focus({
        preventScroll: true,
      });
    wasOpenRef.current = isOpen;
  }, [isOpen]);
  return (0, reactOverlaysBackdrop.useCallback)(
    (element: HTMLElement | null) => {
      triggerElementRef.current = element;
    },
    [],
  );
}
function OverlayBackdrop({
  kind: kind,
}: {
  kind: OverlayKind;
}): React.ReactPortal | null {
  useUiLocale();
  let value = (0, reactOverlaysBackdrop.useContext)(
      SheetPopupContext,
    ),
    overlayRoot = useOverlayRoot(),
    layer = useDefaultLayer(kind);
  useAndroidCloseWatcher(value?.open ?? false, value?.dismiss);
  let [isVisible, setIsVisible] = (0, reactOverlaysBackdrop.useState)(false),
    isPointerDownRef = (0, reactOverlaysBackdrop.useRef)(false),
    cdsWindow = useCdsWindow();
  (0, reactOverlaysBackdrop.useEffect)(() => {
    if (cdsWindow === undefined) return;
    let animationFrameId = cdsWindow.requestAnimationFrame(() => {
      setIsVisible(true);
    });
    return () => {
      cdsWindow.cancelAnimationFrame(animationFrameId);
    };
  }, [cdsWindow]);
  let portalContainer =
    overlayRoot ?? (typeof document === "undefined" ? null : document.body);
  return portalContainer === null || value === null || !value.open
    ? null
    : (0, reactDomOverlaysBackdrop.createPortal)(
        <PopupSurface {...layer.portalProps}>
          <div
            role={"presentation"}
            {...{
              [CdsSheetPendingAttribute]: "",
            }}
            className={npm_clsx_Ea(
              sheetBackdropClassName,
              !isVisible && "opacity-0",
            )}
            style={layer.style}
            onPointerDown={(event: React.PointerEvent<HTMLElement>) => {
              isPointerDownRef.current = true;
              OverlaysBackdropPreventDefault(event);
            }}
            onPointerCancel={() => {
              isPointerDownRef.current = false;
            }}
            onMouseDown={OverlaysBackdropPreventDefault}
            onClick={() => {
              isPointerDownRef.current && ((isPointerDownRef.current = false), value.dismiss());
            }}
          />
        </PopupSurface>,
        portalContainer,
      );
}
export { OverlayBackdrop, useRestoreFocusOnClose };

/** 保留启动调用，维持依赖模块初始化在原有顺序发生。 */
export function installCdsOverlaysBackdrop(): () => void {
  return () => {
    initializeCdsRoot();
    initializeOverlaysLayers();
    initializeOverlaysAndroidCloseWatcher();
    initializeRootFontSizeHooks();
    initializeSheetsPopupStack();
    initializeSheetMotionClassNames();
    initializeNpm_clsx_xh();
  };
}
