import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { Button } from "@minedesign/cds/button/button";
import { TextInput } from "@minedesign/cds/components/text-input";
import { FieldExports } from "@minedesign/cds/field/field";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { PopoverPopoverRootTriggerPopupConfig } from "@minedesign/cds/popover/popover";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { initializeEditorAttributeValidation, normalizeLinkInput, sanitizeEditableLink } from "../attribute-validation";
import { initializeInspectorContext, linkPopoverAttribute } from "./context";
import { defineLiveExports, initializeOnce, toModuleNamespace } from "../../module-helpers";
import { CdsIsland, initializePlatformCdsIsland } from "../../platform/cds-island";

/** 链接编辑弹层的入参。 */
export interface DcLinkPopoverProps {
  open: boolean;
  href: string;
  collapsed: boolean;
  isElementLink?: boolean;
  anchorPosition?: {
    x: number;
    y: number;
  };
  anchorTop?: number;
  canvasTop?: number;
  onApply(href: string | null): void;
  onCancel(): void;
  onActivity?(): void;
}
/** 供懒加载模块读取的虚拟锚点。 */
interface LinkPopoverVirtualAnchor {
  getBoundingClientRect(): DOMRect;
}
/** 供懒加载模块读取的导出表。 */
export interface LinkPopoverExports {
  DcLinkPopover?: ReactTypes.ComponentType<DcLinkPopoverProps>;
}
const linkPopoverExports: LinkPopoverExports = {};
var reactInspectorLinkPopover: typeof import("react");
var jsxInspectorLinkPopover: typeof import("react/jsx-runtime");
var initializeInspectorLinkPopover: () => void;
function DcLinkPopover({
  open: open,
  href: href,
  collapsed: collapsed,
  isElementLink = false,
  anchorPosition: anchorPosition,
  anchorTop: anchorTop,
  canvasTop: canvasTop,
  onApply: onApply,
  onCancel: onCancel,
  onActivity: onActivity,
}: DcLinkPopoverProps): ReactTypes.JSX.Element | null {
  useUiLocale();
  let [linkText, setLinkText]: [string, ReactTypes.Dispatch<ReactTypes.SetStateAction<string>>] = (0, reactInspectorLinkPopover.useState)(
      href,
    ),
    [hasError, setHasError]: [boolean, ReactTypes.Dispatch<ReactTypes.SetStateAction<boolean>>] = (0, reactInspectorLinkPopover.useState)(
      false,
    ),
    inputRef: ReactTypes.RefObject<HTMLInputElement | null> = (0, reactInspectorLinkPopover.useRef)(null),
    popoverBodyRef: ReactTypes.RefObject<HTMLDivElement | null> = (0, reactInspectorLinkPopover.useRef)(null),
    anchorX: number = anchorPosition?.x ?? 0,
    anchorY: number = anchorPosition?.y ?? 0,
    anchorTopY: number = Math.min(anchorTop ?? anchorY, anchorY),
    virtualAnchor: LinkPopoverVirtualAnchor = (0, reactInspectorLinkPopover.useMemo)(
      (): LinkPopoverVirtualAnchor => ({
        getBoundingClientRect: (): DOMRect =>
          DOMRect.fromRect({
            x: anchorX,
            y: anchorTopY,
            width: 0,
            height: anchorY - anchorTopY,
          }),
      }),
      [anchorX, anchorY, anchorTopY],
    );
  (0, reactInspectorLinkPopover.useEffect)((): void => {
    open && (setLinkText(href), setHasError(false));
  }, [open, href]);
  if (!open) return null;
  let hasExistingLink: boolean = href.trim() !== "",
    normalizedLink: string | null = hasExistingLink
      ? sanitizeEditableLink(linkText)
      : normalizeLinkInput(linkText),
    isApplyDisabled: boolean = collapsed && !hasExistingLink,
    canClearLink: boolean = isElementLink || hasExistingLink,
    isRelativeLink: boolean =
      hasExistingLink &&
      !hasError &&
      normalizedLink != null &&
      linkText.trim() !== "" &&
      !/^[a-z][a-z0-9+.-]*:/i.test(linkText.trim()) &&
      !linkText.trim().startsWith("//") &&
      !linkText.trim().startsWith("#"),
    applyLink = (): void => {
      if (!isApplyDisabled) {
        if (canClearLink && linkText.trim() === "") {
          onApply(null);
          return;
        }
        if (normalizedLink == null) {
          setHasError(true);
          inputRef.current?.focus();
          return;
        }
        onApply(normalizedLink);
      }
    },
    trapTabFocus = (event: ReactTypes.KeyboardEvent<HTMLDivElement>): void => {
      if (event.key !== "Tab") return;
      let current = popoverBodyRef.current;
      if (!current) return;
      let focusableElements: HTMLElement[] = Array.from(
        current.querySelectorAll<HTMLElement>("input, button:not([disabled])"),
      );
      if (focusableElements.length === 0) return;
      let firstFocusable = focusableElements[0],
        lastFocusable = focusableElements[focusableElements.length - 1],
        activeElement = document.activeElement;
      event.shiftKey &&
      (activeElement === firstFocusable || !current.contains(activeElement))
        ? (event.preventDefault(), lastFocusable.focus())
        : !event.shiftKey &&
          (activeElement === lastFocusable || !current.contains(activeElement)) &&
          (event.preventDefault(), firstFocusable.focus());
    };
  return (
    <CdsIsland density={"compact"} className={"contents"}>
      <PopoverPopoverRootTriggerPopupConfig.Root
        open={true}
        modal={true}
        onOpenChange={(isOpen, changeDetails) => {
          isOpen ||
            (changeDetails.reason === "escape-key" &&
              changeDetails.event.preventDefault(),
            onCancel());
        }}
      >
        <PopoverPopoverRootTriggerPopupConfig.Popup
          anchor={virtualAnchor}
          side={"bottom"}
          align={"start"}
          sideOffset={6}
          collisionPadding={{
            top: Math.max(8, (canvasTop ?? 0) + 8),
            right: 8,
            bottom: 8,
            left: 8,
          }}
          padding={"sm"}
          finalFocus={false}
          aria-label={uiMessage("inspector.linkPopover.editLink")}
          className={"w-80"}
          {...{
            [linkPopoverAttribute]: "",
          }}
        >
          <div
            ref={popoverBodyRef}
            onKeyDown={(keyEvent) => {
              onActivity?.();
              trapTabFocus(keyEvent);
            }}
            className={"flex flex-col gap-sm"}
          >
            <FieldExports.Root invalid={hasError}>
              <div className={"flex items-center gap-sm"}>
                <TextInput
                  ref={inputRef}
                  size={"sm"}
                  inputMode={"url"}
                  value={linkText}
                  placeholder={"https://\u2026"}
                  aria-label={uiMessage("inspector.linkPopover.linkURL")}
                  autoFocus={true}
                  onFocus={(focusEvent) =>
                    focusEvent.currentTarget.select()
                  }
                  onChange={(changeEvent) => {
                    onActivity?.();
                    setLinkText(changeEvent.currentTarget.value);
                    setHasError(false);
                  }}
                  onKeyDown={(event) => {
                    event.key === "Enter" &&
                      (event.preventDefault(), applyLink());
                  }}
                  data-testid={"dc-link-url-input"}
                />
                <Button
                  size={"sm"}
                  disabled={isApplyDisabled}
                  onClick={applyLink}
                  data-testid={"dc-link-apply"}
                >
                  {uiMessage("inspector.linkPopover.apply")}
                </Button>
              </div>
              {hasError && (<FieldExports.Error match={true}>
                  {uiMessage("inspector.linkPopover.enterAWebAddressLikeHttpsExampleCom")}
                </FieldExports.Error>)}
              {isApplyDisabled && (<FieldExports.Description className={"text-caption"}>
                  {uiMessage("inspector.linkPopover.selectSomeTextToLinkIt")}
                </FieldExports.Description>)}
              {isRelativeLink && !isApplyDisabled && (<FieldExports.Description
                  className={"text-caption"}
                  data-testid={"dc-link-relative-hint"}
                >
                  {
                    uiMessage("inspector.linkPopover.linksToAPageInside")
                  }
                </FieldExports.Description>)}
            </FieldExports.Root>
            {(isElementLink || href.trim() !== "") && (<div className={"flex"}>
                <Button
                  variant={"ghost"}
                  size={"sm"}
                  className={"text-danger hover:underline"}
                  onClick={(): void => onApply(null)}
                  data-testid={"dc-link-remove"}
                >
                  {uiMessage("inspector.linkPopover.removeLink")}
                </Button>
              </div>)}
          </div>
        </PopoverPopoverRootTriggerPopupConfig.Popup>
      </PopoverPopoverRootTriggerPopupConfig.Root>
    </CdsIsland>
  );
}
export {
  DcLinkPopover,
  initializeInspectorLinkPopover,
  jsxInspectorLinkPopover,
  linkPopoverExports,
  reactInspectorLinkPopover,
};
// 保留 install（spec 例外 ① 懒加载：initializeOnce 包装的延迟初始化，首次使用时才执行；并调用 defineLiveExports、initializeCdsIndex 等）
export function installEditorInspectorLinkPopover(): () => void {
  return () => {
    defineLiveExports(linkPopoverExports, {
      DcLinkPopover: (): typeof DcLinkPopover => DcLinkPopover,
    });
    initializeInspectorLinkPopover = initializeOnce(
      (): void => {
        "use strict";

        reactInspectorLinkPopover = toModuleNamespace(
          load_react(),
          1,
        );
        initializeCdsIndex();
        initializePlatformCdsIsland();
        initializeInspectorContext();
        initializeEditorAttributeValidation();
        jsxInspectorLinkPopover = toModuleNamespace(
          load_react_jsx_runtime(),
          1,
        );
      },
    );
  };
}
