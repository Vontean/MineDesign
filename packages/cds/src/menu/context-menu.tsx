import { useUiLocale } from "../hooks/use-ui-locale";
import * as React from "react";
import { MenuMenuAssignValue as Menu } from "./menu";

export interface ContextMenuPoint {
  x: number;
  y: number;
}
export interface RetainedContextMenu {
  at: ContextMenuPoint;
  children?: React.ReactNode;
  title?: string;
  name?: string;
  anchor: "point" | "tap";
}
export interface ContextMenuProps {
  at: ContextMenuPoint | null;
  onClose(): void;
  children?: React.ReactNode;
  title?: string;
  "aria-label"?: string;
  anchor?: "point" | "tap";
  className?: string;
  /** 弹层最小宽度，设计稿编辑器的菜单按内容给固定宽度。 */
  minWidth?: number;
  /** 追加到弹层根节点的属性（例如宿主菜单归属标记）。 */
  popupAttrs?: Record<string, string>;
  /** 关闭时恢复焦点的策略；省略时直接聚焦先前元素。 */
  returnFocus?: (target: HTMLElement | null) => void;
  focusFirstItem?: boolean;
  /** 覆盖在菜单下方、由宿主提供的遮罩；宿主用它承接点击关闭与滚轮转发。 */
  Scrim?: React.ComponentType<{ onClose(): void }>;
}
const ChromeContextMenuConstant: number = 14;
/**
 * 按屏幕坐标打开、关闭后保留最后内容的菜单。
 * 菜单本体沿用 cds Menu；遮罩行为由宿主通过 Scrim 注入。
 */
function ContextMenu({
  at: at2,
  onClose: onClose,
  children: children,
  title: title,
  "aria-label": ariaLabel,
  anchor: anchor,
  className: className,
  minWidth: minWidth,
  popupAttrs: popupAttrs,
  returnFocus: returnFocus,
  focusFirstItem = false,
  Scrim: Scrim,
}: ContextMenuProps): React.ReactElement {
  useUiLocale();
  let open = at2 !== null,
    popupRef = React.useRef<HTMLDivElement | null>(null),
    onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  let [retained, setRetained] = React.useState(false),
    lastContentRef = React.useRef<RetainedContextMenu | null>(null);
  React.useLayoutEffect(() => {
    if (at2) {
      lastContentRef.current = {
        at: at2,
        children: children,
        title: title,
        name: title ?? ariaLabel,
        anchor: anchor ?? "point",
      };
      setRetained(true);
    }
  }, [at2, children, title, ariaLabel, anchor]);
  let content = at2
      ? {
          at: at2,
          children: children,
          title: title,
          name: title ?? ariaLabel,
          anchor: anchor ?? "point",
        }
      : lastContentRef.current,
    value = content?.anchor === "tap",
    anchorX = content?.at.x,
    anchorY = content?.at.y,
    memo = React.useMemo(() => {
      if (anchorX === undefined || anchorY === undefined) {
        return;
      }
      let state = {
        x: anchorX,
        y: anchorY,
        left: anchorX,
        top: anchorY,
        right: anchorX,
        bottom: anchorY,
        width: 0,
        height: 0,
        toJSON: () => ({
          x: anchorX,
          y: anchorY,
          width: 0,
          height: 0,
        }),
      };
      return {
        getBoundingClientRect: () => state,
      };
    }, [anchorX, anchorY]),
    ref = React.useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (!open) {
      return;
    }
    let activeElement = document.activeElement;
    if (
      retained &&
      (activeElement === document.body ||
        (popupRef.current?.contains(activeElement) ?? false))
    ) {
      return;
    }
    ref.current =
      activeElement instanceof HTMLElement && activeElement !== document.body
        ? activeElement
        : null;
  }, [open, retained]);
  React.useEffect(() => {
    if (!open || !focusFirstItem) {
      return;
    }
    let openFrame = requestAnimationFrame(() => {
      let current = popupRef.current;
      if (current === null) {
        return;
      }
      let activeElement = document.activeElement;
      if (
        activeElement !== null &&
        activeElement !== document.body &&
        activeElement !== current &&
        !current.contains(activeElement) &&
        activeElement !== ref.current
      ) {
        return;
      }
      let element = current.querySelector<HTMLElement>(
        '[role^="menuitem"]:not([aria-disabled="true"]):not([data-disabled])',
      );
      if (element !== null) {
        element.focus();
      }
    });
    return () => cancelAnimationFrame(openFrame);
  }, [open, focusFirstItem]);
  return (
    <React.Fragment>
      {open && Scrim ? <Scrim onClose={() => onCloseRef.current()} /> : null}
      <Menu.Root
        open={open}
        modal={false}
        onOpenChange={(nextOpen: boolean, changeDetails) => {
          if (nextOpen) {
            return;
          }
          if (changeDetails.reason === "outside-press") {
            let target = changeDetails.event?.target;
            if (
              target instanceof Element &&
              target.hasAttribute("data-mc-scrim")
            ) {
              changeDetails.cancel();
              return;
            }
          }
          onCloseRef.current();
        }}
        onOpenChangeComplete={(isOpen: boolean) => {
          if (!isOpen) {
            setRetained(false);
          }
        }}
      >
        <Menu.Popup
          ref={popupRef}
          anchor={memo}
          side={"bottom"}
          align={value ? "center" : "start"}
          sideOffset={value ? ChromeContextMenuConstant : 0}
          aria-label={content?.name}
          {...popupAttrs}
          data-mc-chrome={""}
          data-mc-menu={""}
          finalFocus={() => {
            let activeElement = document.activeElement;
            if (
              activeElement instanceof HTMLElement &&
              activeElement !== document.body &&
              !(popupRef.current?.contains(activeElement) ?? false)
            ) {
              return false;
            }
            let current = ref.current;
            let focusTarget =
              current !== null && current.isConnected ? current : null;
            if (returnFocus !== undefined) {
              returnFocus(focusTarget);
            } else {
              focusTarget?.focus({
                preventScroll: true,
              });
            }
            return false;
          }}
          onContextMenu={(event: React.MouseEvent<HTMLElement>) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onKeyDown={(keyEvent: React.KeyboardEvent<HTMLElement>) => {
            if (keyEvent.key !== "Tab" && !keyEvent.metaKey && !keyEvent.ctrlKey) {
              keyEvent.stopPropagation();
            }
          }}
          className={className}
          style={
            minWidth !== undefined
              ? {
                  minWidth: minWidth,
                }
              : undefined
          }
        >
          {content?.title !== undefined && (
            <Menu.Header className={"truncate"}>{content.title}</Menu.Header>
          )}
          {content?.children}
        </Menu.Popup>
      </Menu.Root>
    </React.Fragment>
  );
}
export { ChromeContextMenuConstant, ContextMenu };
