import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import { shadowControlRanges as shadowBounds, useEditorColorSwatches } from "./css-effects";
import { ColorEffectButton, PropertyEditorPopover, RemovePropertyButton, ShadowEditor } from "./effect-popup";
import { PropertyRow } from "./row";
import * as reactComponentsPropsPanel from "react";

interface ShadowFields {
  x: number;
  y: number;
  blur: number;
  color: string;
}

/** 判断颜色是否可直接写进 text-shadow；变量与系统颜色返回 false。 */
const PropertiesDropShadowEditorTest = (colorValue?: string): boolean =>
  !/\b(var|env|attr|calc|color-mix)\(|^\s*(currentcolor|inherit|initial|unset|revert|revert-layer)\s*$/i.test(
    colorValue as string,
  ) &&
  (typeof CSS === "undefined" ||
    typeof CSS.supports != "function" ||
    CSS.supports("color", colorValue as string));

interface DropShadowEditorProps {
  value: ShadowFields;
  open: boolean;
  onOpenChange(open: boolean): void;
  disabled?: boolean;
  onChange(value: ShadowFields | null): void;
  onLive(value: ShadowFields): void;
  onLiveEnd?(): void;
}

function DropShadowEditor({
  value: shadow,
  open: open,
  onOpenChange: onOpenChange,
  disabled: isDisabled,
  onChange: onChange,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
}: DropShadowEditorProps): React.ReactNode {
  useUiLocale();
  let colorSwatches = useEditorColorSwatches(),
    [shouldFocusOnOpen, setShouldFocusOnOpen] = (0,
    reactComponentsPropsPanel.useState)(false) as [
      boolean,
      React.Dispatch<React.SetStateAction<boolean>>,
    ],
    rowRef = (0, reactComponentsPropsPanel.useRef)(null) as React.MutableRefObject<HTMLSpanElement | null>,
    shadowState: ShadowFields = {
      x: shadow.x,
      y: shadow.y,
      blur: shadow.blur,
      color: shadow.color,
    },
    toShadowFields = (shadowFields: ShadowFields): ShadowFields => ({
      x: shadowFields.x,
      y: shadowFields.y,
      blur: shadowFields.blur,
      color: shadowFields.color,
    });
  return (
    <PropertyRow
      label={uiMessage("inspector.dropShadowEditor.textShadow")}
      disabled={isDisabled}
      data-testid={"dc-prop-text-shadow"}
      trailing={
        <RemovePropertyButton
          label={uiMessage("inspector.dropShadowEditor.textShadow")}
          disabled={isDisabled}
          onClick={(): void => {
            onOpenChange(false);
            onChange(null);
          }}
        />
      }
    >
      <span ref={rowRef} className={"relative flex min-w-0 flex-1"}>
        <PropertyEditorPopover
          open={open}
          onOpenChange={onOpenChange}
          trigger={
            <ColorEffectButton
              label={uiMessage("inspector.dropShadowEditor.textShadow")}
              color={shadow.color}
              text={`${shadow.x}, ${shadow.y} \xB7 ${shadow.blur}px`}
              disabled={isDisabled}
              onClick={(clickEvent: React.MouseEvent<HTMLElement>): void =>
                setShouldFocusOnOpen(clickEvent.detail === 0)
              }
            />
          }
          anchor={(): Element | null =>
            rowRef.current?.closest("[data-property-row]") ?? null
          }
          focusOnOpen={shouldFocusOnOpen}
        >
          <ShadowEditor
            title={uiMessage("inspector.dropShadowEditor.textShadow")}
            value={shadowState}
            spread={false}
            bounds={shadowBounds}
            disabled={isDisabled}
            unifiedPopover={true}
            swatches={colorSwatches}
            onChange={(nextShadow: ShadowFields): void => onChange(toShadowFields(nextShadow))}
            onLive={(liveShadow: ShadowFields): void => onLive(toShadowFields(liveShadow))}
            onLiveEnd={onLiveEnd}
            onClose={(): void => onOpenChange(false)}
          />
        </PropertyEditorPopover>
      </span>
    </PropertyRow>
  );
}
export {
  DropShadowEditor,
  PropertiesDropShadowEditorTest,
};
