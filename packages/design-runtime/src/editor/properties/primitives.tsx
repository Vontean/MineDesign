import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { Icon } from "@minedesign/cds/components/icon";
import { MenuMenuAssignValue } from "@minedesign/cds/menu/menu";
import { blockingOverlaySelector, joinClassNames } from "../chrome/overlay-state";
import { ColorContrastCopyHandler } from "../color/contrast-copy";
import { reactForPropertyRow } from "../inspector/context-part-2";
import * as reactPropertiesPrimitives from "react";

const PropertiesPrimitivesLabel = 'button,input,select,textarea,label,[role="slider"],[role="switch"],[role="radio"],[role="checkbox"],[role="menuitem"]';
const PropertiesPrimitivesClassNames = "rounded bg-fill-field text-primary shadow-field-ring outline-none transition duration-fast placeholder:text-muted enabled:hover:shadow-field-hover focus-visible:outline-hidden focus-visible:shadow-focus aria-expanded:shadow-field-hover disabled:opacity-50";
const colorSwatchClassName = "relative inline-block h-4 w-4 shrink-0 overflow-hidden rounded-[4px] shadow-card-ring bg-[repeating-conic-gradient(var(--cds-alpha-2)_0_25%,transparent_0_50%)] bg-[length:8px_8px]";
const propertyGutterClassName = "pl-[var(--pp-gutter-l,var(--cds-pad-lg))] pr-[var(--pp-gutter-r,var(--cds-pad-md))]";
const secondaryIconButtonClassName = "[&_[data-cds=Button][aria-label]:not([aria-pressed=true])]:text-secondary";

export interface PropertyPickerButtonProps
  extends React.ComponentPropsWithoutRef<"button"> {
  chip?: React.ReactNode;
  caption?: React.ReactNode;
  muted?: boolean;
  trailing?: React.ReactNode;
}

var PropertyPickerButton: React.ForwardRefExoticComponent<
  PropertyPickerButtonProps & React.RefAttributes<HTMLButtonElement>
>;

/** 属性面板里用于打开选择器的按钮；初始化为 React forwardRef。 */
function propertyPickerButtonRender(
  {
    chip: chip,
    children: children,
    caption: caption,
    muted: muted,
    trailing: trailing,
    className: className,
    type = "button",
    ...props
  }: PropertyPickerButtonProps,
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
) {
  return (
    <button
      {...props}
      ref={forwardedRef}
      type={type}
      className={joinClassNames(
        chip != null
          ? propertyPickerButtonClassName
          : joinClassNames(
              joinClassNamesValue,
              "flex items-center gap-sm text-left",
            ),
        "flex-1",
        className,
      )}
    >
      {chip}
      <span
        className={joinClassNames(
          "min-w-0 flex-1 truncate",
          muted && "text-muted",
        )}
      >
        {children}
      </span>
      {caption != null ? (<span className={"text-caption text-muted"}>{caption}</span>) : (null)}
      {trailing}
    </button>
  );
}

interface EditorIconProps {
  name: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

function EditorIcon({
  name: name,
  size = 14,
  className: className,
  style: style,
}: EditorIconProps) {
  useUiLocale();
  return (
    <Icon
      name={name}
      customSize={size}
      className={joinClassNames("shrink-0", className)}
      style={{
        display: "inline-flex",
        ...style,
      }}
    />
  );
}
function ZoomToolIcon() {
  useUiLocale();
  return (
    <Icon name={"ZoomIn"} size={"auto"} className={"shrink-0"} />
  );
}
function isNestedPropertyControl(
  rowElement: Element,
  targetElement: Element,
): boolean {
  if (
    targetElement.closest(PropertiesPrimitivesLabel) ||
    targetElement.closest('[data-kit="row-trailing"]') ||
    targetElement.closest("[data-mc-scrim], [data-base-ui-inert]")
  )
    return true;
  let blockingOverlay = targetElement.closest(blockingOverlaySelector);
  return blockingOverlay !== null && !blockingOverlay.contains(rowElement);
}
export interface PropertyActionItem {
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  disabledReason?: string;
  description?: React.ReactNode;
  variant?: "default" | "danger";
  separatorBefore?: boolean;
}

interface PropertyActionsProps {
  section?: string;
  "aria-label"?: string;
  items: PropertyActionItem[];
  align?: "start" | "center" | "end";
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultOpen?: boolean;
  "data-testid"?: string;
}

function PropertyActions({
  section: section,
  "aria-label": ariaLabel,
  items: items,
  align = "end",
  disabled: isDisabled,
  open: open,
  onOpenChange: onOpenChange,
  defaultOpen = false,
  "data-testid": dataTestid,
}: PropertyActionsProps) {
  useUiLocale();
  let [isOpenInternal, setIsOpenInternal] = (0, reactPropertiesPrimitives.useState)(
      defaultOpen,
    ),
    isControlled = open !== undefined;
  if (items.length === 0) {
    !isControlled && isOpenInternal && setIsOpenInternal(false);
    return null;
  }
  let menuLabel =
      ariaLabel ??
      (section !== undefined && section !== ""
        ? ColorContrastCopyHandler(section)
        : "Add"),
    menuElement = (
      <MenuMenuAssignValue
        iconOnly={true}
        icon={"Add"}
        variant={"ghost"}
        aria-label={menuLabel}
        tooltip={menuLabel}
        disabled={isDisabled}
        align={align}
        open={isControlled ? open : isOpenInternal}
        onOpenChange={(nextOpen: boolean) => {
          isControlled || setIsOpenInternal(nextOpen);
          onOpenChange?.(nextOpen);
        }}
        items={items.map((action) => {
          let hasDisabledReason =
            action.disabledReason !== undefined && action.disabledReason !== "";
          return {
            label: action.label,
            onSelect: action.onSelect,
            disabled: action.disabled === true || hasDisabledReason,
            disabledReason: hasDisabledReason ? action.disabledReason : undefined,
            description: action.description,
          };
        })}
      />
    );
  return dataTestid === undefined ? (
    menuElement
  ) : (
    <span data-testid={dataTestid} className={"inline-flex"}>
      {menuElement}
    </span>
  );
}
interface PropertyColorWellProps extends React.ComponentPropsWithoutRef<"span"> {
  background?: string;
}

function PropertyColorWell({
  background: background,
  className: className,
  children: children,
  ...props
}: PropertyColorWellProps) {
  useUiLocale();
  return (
    <span
      aria-hidden={"true"}
      {...props}
      className={joinClassNames(
        colorSwatchClassName,
        className,
      )}
    >
      {background !== undefined ? (<span
          className={"absolute inset-0"}
          style={{
            background: background,
          }}
        />) : (null)}
      {children}
    </span>
  );
}
const joinClassNamesValue = joinClassNames(
  "h-control min-w-0 px-md text-body pointer-coarse:h-10",
  PropertiesPrimitivesClassNames,
);
const propertyPickerButtonClassName = joinClassNames(
  "flex h-control min-w-0 items-center gap-sm pr-md pl-1 text-left text-body pointer-coarse:h-10",
  PropertiesPrimitivesClassNames,
);
export {
  EditorIcon,
  isNestedPropertyControl,
  joinClassNamesValue,
  propertyPickerButtonClassName,
  PropertiesPrimitivesClassNames,
  colorSwatchClassName,
  propertyGutterClassName,
  secondaryIconButtonClassName,
  PropertiesPrimitivesLabel,
  PropertyActions,
  PropertyColorWell,
  PropertyPickerButton,
  ZoomToolIcon,
};

// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 reactForPropertyRow）
export function installEditorPropertiesPrimitives(): () => void {
  return () => {
    PropertyPickerButton = (0, reactForPropertyRow.forwardRef)(propertyPickerButtonRender);
  };
}
