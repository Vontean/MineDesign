import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import { Button } from "@minedesign/cds/button/button";
import { CssGradientsXYBlurConfig, parseCssBoxShadow, serializeCssBoxShadow } from "../css/gradients";
import { classifyStyleValue } from "../css/values";
import { useInspectorContext } from "../inspector/context-part-2";
import { PropertyAssetPopup, PropertyPopupField } from "./asset-picker";
import { AuthoredColorPicker, CssColorWell, CssNumericPopupInput, CssNumericPopupRow, PropertySelectTrigger } from "./background-editor";
import { PropertyRow } from "./row";
import * as reactForUseBackgroundEditor from "react";
import * as jsxForUseBackgroundEditor from "react/jsx-runtime";

interface ShadowValue {
  x: number;
  y: number;
  blur: number;
  spread?: number;
  color: string;
  [key: string]: unknown;
}

export interface PropertyShadowRowProps {
  label?: string;
  prop?: string;
  value?: string | null;
  fallback?: string | null;
  disabled?: boolean;
  mixed?: boolean;
  inherited?: boolean;
  onCommitMany(commits: Array<{ prop: string; value: unknown }>): void;
}

function PropertyShadowRow({
  label: label,
  prop = "box-shadow",
  value: shadowValue,
  disabled: isDisabled,
  mixed: mixed,
  inherited: inherited,
  onCommitMany: onCommitMany,
}: PropertyShadowRowProps) {
  useUiLocale();
  let isTextShadow = prop === "text-shadow",
    [isOpen, setIsOpen] = (0,
    reactForUseBackgroundEditor.useState)(false),
    { setOverlayHidden: setOverlayHidden } = useInspectorContext() as {
      setOverlayHidden(hidden: boolean): void;
    };
  (0, reactForUseBackgroundEditor.useEffect)(() => {
    if (isOpen) {
      setOverlayHidden(true);
      return () => setOverlayHidden(false);
    }
  }, [isOpen, setOverlayHidden]);
  let parsedShadow = parseCssBoxShadow(shadowValue) as ShadowValue | null | undefined,
    summaryText = mixed
      ? "Mixed"
      : parsedShadow
        ? `${parsedShadow.x} ${parsedShadow.y} ${parsedShadow.blur}`
        : shadowValue && classifyStyleValue(shadowValue).kind !== "literal"
          ? shadowValue
          : "None",
    commitShadow = (shadow?: ShadowValue | null): void =>
      onCommitMany([
        {
          prop: prop,
          value: shadow
            ? isTextShadow
              ? `${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.color}`
              : serializeCssBoxShadow(shadow)
            : null,
        },
      ]),
    editableShadow = parsedShadow ?? CssGradientsXYBlurConfig;
  return (
    <PropertyAssetPopup
      open={isOpen}
      onOpenChange={(nextOpen: boolean): void => {
        nextOpen &&
          !shadowValue &&
          !mixed &&
          commitShadow(CssGradientsXYBlurConfig);
        setIsOpen(nextOpen);
      }}
      title={label}
      removeLabel={"Remove shadow"}
      removeDisabled={isDisabled || (!shadowValue && !mixed) || !!inherited}
      onRemove={() => commitShadow(null)}
      data-testid={"dc-shadow-popover"}
      trigger={
        <PropertySelectTrigger
          aria-label={uiMessage("inspector.shadowRow.shadowValue", { label: String(label), value: String(summaryText) })}
          disabled={isDisabled}
          chip={
            <CssColorWell
              css={
                parsedShadow
                  ? `radial-gradient(circle at 35% 35%, ${parsedShadow.color}, transparent)`
                  : undefined
              }
            />
          }
          muted={mixed}
        >
          {summaryText}
        </PropertySelectTrigger>
      }
    >
      {!parsedShadow && (shadowValue || mixed) && (<PropertyRow>
          <Button
            variant={"secondary"}
            size={"sm"}
            disabled={isDisabled}
            onClick={() =>
              commitShadow(CssGradientsXYBlurConfig)
            }
          >
            {uiMessage("inspector.shadowRow.addShadow")}
          </Button>
        </PropertyRow>)}
      {parsedShadow && (<jsxForUseBackgroundEditor.Fragment>
          <PropertyRow label={uiMessage("inspector.shadowRow.offset")}>
            <div className={"flex min-w-0 flex-1 items-center gap-2"}>
              <CssNumericPopupInput
                name={"Horizontal offset"}
                prefix={"X"}
                unit={""}
                value={editableShadow.x}
                steppers={false}
                disabled={isDisabled}
                onChange={(nextX: number): void =>
                  commitShadow({
                    ...editableShadow,
                    x: nextX,
                  })
                }
              />
              <CssNumericPopupInput
                name={"Vertical offset"}
                prefix={"Y"}
                unit={""}
                value={editableShadow.y}
                steppers={false}
                disabled={isDisabled}
                onChange={(nextY: number): void =>
                  commitShadow({
                    ...editableShadow,
                    y: nextY,
                  })
                }
              />
            </div>
          </PropertyRow>
          <CssNumericPopupRow
            label={uiMessage("inspector.shadowRow.blur")}
            value={editableShadow.blur}
            disabled={isDisabled}
            min={0}
            onChange={(nextBlur: number): void =>
              commitShadow({
                ...editableShadow,
                blur: nextBlur,
              })
            }
          />
          {!isTextShadow && (<CssNumericPopupRow
              label={uiMessage("inspector.shadowRow.spread")}
              value={editableShadow.spread!}
              disabled={isDisabled}
              onChange={(nextSpread: number): void =>
                commitShadow({
                  ...editableShadow,
                  spread: nextSpread,
                })
              }
            />)}
          <PropertyPopupField label={uiMessage("inspector.shadowRow.color")}>
            <AuthoredColorPicker
              value={editableShadow.color}
              disabled={isDisabled}
              plain={true}
              onChange={(nextColor: string): void =>
                commitShadow({
                  ...editableShadow,
                  color: nextColor,
                })
              }
            />
          </PropertyPopupField>
        </jsxForUseBackgroundEditor.Fragment>)}
    </PropertyAssetPopup>
  );
}
export {
  PropertyShadowRow,
};

