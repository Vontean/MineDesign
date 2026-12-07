import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { CSSProperties } from "react";
import { Button } from "@minedesign/cds/button/button";
import { joinClassNames } from "../chrome/overlay-state";
import { EditorPopover } from "../chrome/popover";
import { ColorValue } from "../color/contrast-copy";
import { hsvaToRgbHex, parseHsvaColor } from "../color/picker-primitives";
import { NumericInput, type NumericInputProps } from "./numeric-input";
import { PropertyPickerButton } from "./primitives";
import { PropertyRow } from "./row";
import { ColorWellFace, PropertyHexRow, PropertyNumberRow } from "./rows";
import { reactSessionStripPopover } from "../session-strip/popover";

export interface ColorEffectButtonProps
  extends Omit<React.ComponentPropsWithoutRef<"button">, "color"> {
  label: string;
  color?: string | null;
  text: string;
  open?: boolean;
}

var ColorEffectButton: React.ForwardRefExoticComponent<
  ColorEffectButtonProps & React.RefAttributes<HTMLButtonElement>
>;

interface PropertyPopupBodyProps {
  title: React.ReactNode;
  onClose: () => void;
  labelWidth?: string;
  children?: React.ReactNode;
}

function PropertyPopupBody({
  title: title,
  onClose: onClose,
  labelWidth = "3rem",
  children: children,
}: PropertyPopupBodyProps) {
  useUiLocale();
  return (
    <div
      role={"dialog"}
      aria-label={typeof title == "string" ? (title) : (undefined)}
      className={"flex flex-col py-sm"}
      style={
        {
          "--pp-label-w": labelWidth,
          "--pp-gutter-l": "var(--cds-pad-md)",
        } as CSSProperties
      }
      data-kit={"effect-editor"}
    >
      <div className={"flex items-center pr-xs pb-xs pl-md"}>
        <h3
          className={
            "min-w-0 flex-1 truncate text-body-semibold text-primary"
          }
        >
          {title}
        </h3>
        <Button
          variant={"ghost"}
          size={"sm"}
          iconOnly={true}
          icon={"X"}
          aria-label={uiMessage("inspector.effectPopup.close")}
          tooltip={uiMessage("inspector.effectPopup.close")}
          onClick={onClose}
        />
      </div>
      {children}
    </div>
  );
}
interface ShadowFields {
  x: number;
  y: number;
  blur: number;
  spread?: number;
  color: string;
}

interface ShadowBounds {
  x?: Partial<NumericInputProps>;
  y?: Partial<NumericInputProps>;
  blur?: Partial<NumericInputProps>;
  spread?: Partial<NumericInputProps>;
}

interface ShadowEditorProps {
  title: React.ReactNode;
  value: ShadowFields;
  onChange(value: ShadowFields): void;
  onLive?(value: ShadowFields): void;
  onLiveEnd?(): void;
  onClose(): void;
  spread?: boolean;
  bounds?: ShadowBounds;
  disabled?: boolean;
  swatches?: readonly unknown[];
  unifiedPopover?: boolean;
  editsAreUndoSteps?: boolean;
}

function ShadowEditor({
  title: title,
  value: shadow,
  onChange: onChange,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
  onClose: onClose,
  spread = true,
  bounds = {},
  disabled: isDisabled,
  swatches: swatches,
  unifiedPopover: unifiedPopover,
  editsAreUndoSteps: editsAreUndoSteps,
}: ShadowEditorProps) {
  useUiLocale();
  let commitShadowPatch = (patch: Partial<ShadowFields>): void =>
      onChange({
        ...shadow,
        ...patch,
      }),
    scrubHandlers = (field: keyof ShadowFields): Record<string, unknown> =>
      onLive && onLiveEnd
        ? {
            onScrub: (fieldValue?: number): void =>
              onLive({
                ...shadow,
                [field]: fieldValue,
              }),
            onScrubEnd: onLiveEnd,
          }
        : {};
  return (
    <PropertyPopupBody title={title} onClose={onClose}>
      <PropertyRow
        label={uiMessage("inspector.effectPopup.offset")}
        disabled={isDisabled}
        onPress={(element: Element) =>
          element.querySelector("input")?.focus()
        }
      >
        <div className={"flex min-w-0 flex-1 items-center gap-2"}>
          <NumericInput
            aria-label={uiMessage("inspector.effectPopup.horizontalOffset")}
            prefix={"X"}
            steppers={false}
            value={shadow.x}
            onValue={(offsetX?: number): void => {
              offsetX !== undefined &&
                commitShadowPatch({
                  x: offsetX,
                });
            }}
            disabled={isDisabled}
            {...bounds.x}
            {...scrubHandlers("x")}
          />
          <NumericInput
            aria-label={uiMessage("inspector.effectPopup.verticalOffset")}
            prefix={"Y"}
            steppers={false}
            value={shadow.y}
            onValue={(offsetY?: number): void => {
              offsetY !== undefined &&
                commitShadowPatch({
                  y: offsetY,
                });
            }}
            disabled={isDisabled}
            {...bounds.y}
            {...scrubHandlers("y")}
          />
        </div>
      </PropertyRow>
      <PropertyNumberRow
        label={uiMessage("inspector.effectPopup.blur")}
        unit={"px"}
        value={shadow.blur}
        onValue={(blurRadius?: number): void => {
          blurRadius !== undefined &&
            commitShadowPatch({
              blur: blurRadius,
            });
        }}
        disabled={isDisabled}
        min={0}
        {...bounds.blur}
        {...scrubHandlers("blur")}
      />
      {spread && (<PropertyNumberRow
          label={uiMessage("inspector.effectPopup.spread")}
          unit={"px"}
          value={shadow.spread ?? 0}
          onValue={(spreadRadius?: number): void => {
            spreadRadius !== undefined &&
              commitShadowPatch({
                spread: spreadRadius,
              });
          }}
          disabled={isDisabled}
          {...bounds.spread}
          {...scrubHandlers("spread")}
        />)}
      <PropertyHexRow
        label={uiMessage("inspector.effectPopup.color")}
        value={shadow.color}
        disabled={isDisabled}
        swatches={swatches}
        popoverTitle={unifiedPopover ? ColorValue : undefined}
        editsAreUndoSteps={editsAreUndoSteps}
        onChange={(colorHex?: string): void => {
          colorHex !== undefined &&
            commitShadowPatch({
              color: colorHex,
            });
        }}
        {...(onLive && onLiveEnd
          ? {
              onLive: (liveColor?: string): void =>
                onLive({
                  ...shadow,
                  color: liveColor as string,
                }),
              onLiveEnd: () => onLiveEnd(),
            }
          : {})}
      />
    </PropertyPopupBody>
  );
}
interface PropertyEditorPopoverProps {
  open?: boolean;
  onOpenChange(open: boolean): void;
  trigger: React.ReactElement;
  anchor?: () => Element | null;
  side?: string;
  focusOnOpen?: boolean;
  className?: string;
  editsAreUndoSteps?: boolean;
  children?: React.ReactNode;
}

function PropertyEditorPopover({
  open: open,
  onOpenChange: onOpenChange,
  trigger: trigger,
  anchor: anchor,
  side = "left",
  focusOnOpen: focusOnOpen,
  className: className,
  editsAreUndoSteps: editsAreUndoSteps,
  children: children,
}: PropertyEditorPopoverProps) {
  useUiLocale();
  return (
    <EditorPopover
      open={open}
      onOpen={() => onOpenChange(true)}
      onClose={() => onOpenChange(false)}
      trigger={trigger}
      side={side}
      positionAnchor={anchor}
      focusOnOpen={focusOnOpen}
      padding={"none"}
      className={joinClassNames(
        "w-[14.5rem] pointer-coarse:w-[17rem]",
        className,
      )}
      editsAreUndoSteps={editsAreUndoSteps}
    >
      {children}
    </EditorPopover>
  );
}
interface RemovePropertyButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: string;
}

function RemovePropertyButton({
  label: label,
  onClick: onClick,
  disabled: isDisabled,
  disabledReason: disabledReason,
}: RemovePropertyButtonProps) {
  useUiLocale();
  let removeLabel = uiMessage("inspector.effectPopup.remove") + label.toLowerCase();
  return (
    <Button
      variant={"ghost"}
      iconOnly={true}
      icon={"Minus"}
      aria-label={removeLabel}
      tooltip={removeLabel}
      disabled={isDisabled}
      disabledReason={disabledReason}
      onClick={onClick}
      className={"shrink-0"}
    />
  );
}
export {
  ColorEffectButton,
  PropertyEditorPopover,
  PropertyPopupBody,
  RemovePropertyButton,
  ShadowEditor,
};
function colorEffectButtonRender(
        {
          label: label,
          color: color,
          text: text,
          open: open,
          onClick: onClick,
          disabled: isDisabled,
          ...props
        }: ColorEffectButtonProps,
        forwardedRef: React.ForwardedRef<HTMLButtonElement>,
      ) {
        let parsedColor = (0, reactSessionStripPopover.useMemo)(
          () =>
            typeof color == "string"
              ? parseHsvaColor(color)
              : undefined,
          [color],
        );
        return (
          <PropertyPickerButton
            {...(open !== undefined
              ? {
                  "aria-haspopup": "dialog",
                  "aria-expanded": open,
                }
              : undefined)}
            {...props}
            ref={forwardedRef}
            aria-label={((label) + (": ")) + (text)}
            disabled={isDisabled}
            onClick={onClick}
            chip={
              color !== undefined ? (
                <ColorWellFace
                  hex={parsedColor ? hsvaToRgbHex(parsedColor) : null}
                  alpha={(parsedColor?.a ?? 1) * 100}
                />
              ) : undefined
            }
            caption={
              parsedColor !== undefined ? Math.round(parsedColor.a * 100) + "%" : undefined
            }
          >
            {text}
          </PropertyPickerButton>
        );
}

// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 reactSessionStripPopover）
export function installEditorPropertiesEffectPopup(): () => void {
  return () => {
    ColorEffectButton = (0, reactSessionStripPopover.forwardRef)(colorEffectButtonRender);
  };
}
