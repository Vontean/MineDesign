import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { ColorEffectButton, PropertyEditorPopover, RemovePropertyButton, ShadowEditor } from "./effect-popup";
import { PropertyNumberRow, PropertyTextRow } from "./rows";
import { asFiniteStyleNumber, asStyleString, clampStyleRangeField, PropertiesStyleBagItems, filterRangeFields as effectRangeFields, propertyDefaultEditorValue, propertyValidatorForNode, shadowEffectLabel, styleRangeField, styleRangeFieldValue, type StyleBag, type StyleBagEditor, type StyleRangeField } from "./style-bag";
import { validateStyleColor } from "../style-schema/color-and-font";
import { shadowFieldBounds } from "../style-schema/shadow";
import * as reactPropertiesStyleBag from "react";

interface ShadowEditorBounds {
  min: number;
  max: number;
  step?: number;
}

interface ShadowEditorValue {
  x: number;
  y: number;
  blur: number;
  spread?: number;
  inset?: boolean;
  color: string;
  [key: string]: unknown;
}

interface EffectEditorState extends StyleBagEditor {
  openEditor?: { key: string; index: number };
  setOpenEditor?: (
    update: (current: { key: string; index: number } | undefined) => { key: string; index: number } | undefined,
  ) => void;
  whyDisabled?: string;
}

interface EffectPopover {
  open: boolean;
  setOpen(shouldOpen?: boolean): void;
  removed(): void;
  byKeyboard: boolean;
  setByKeyboard(open: boolean): void;
  wrapRef: React.MutableRefObject<HTMLSpanElement | null>;
  anchor(): Element | null;
}

var PropertiesShadowEffectsFromEntriesValue: Record<string, ShadowEditorBounds>;

/** 把颜色文本规范成可写回的值；无效颜色返回 undefined。 */
function canonicalStyleColor(colorText?: string): string | undefined {
  let validation = validateStyleColor(colorText);
  return typeof validation == "string"
    ? validation
    : validation === true
      ? colorText!.trim().toLowerCase()
      : undefined;
}
function setOptionalEffectField(
  effect: StyleBag | undefined,
  fieldName: string,
  fieldValue: unknown,
): StyleBag | undefined {
  if (fieldValue !== undefined)
    return {
      ...effect,
      [fieldName]: fieldValue,
    };
  let { [fieldName]: removedValue, ...remainingFields } = effect ?? {};
  return Object.keys(remainingFields).length === 0 ? undefined : remainingFields;
}
/** 阴影或模糊效果弹层的开关状态；未提供外部状态时自己保管。 */
function useEffectPopover(
  propKey: string,
  editor: EffectEditorState,
  index: number = 0,
): EffectPopover {
  let [localOpenEditor, setLocalOpenEditor] = (0,
    reactPropertiesStyleBag.useState)(undefined) as [
    { key: string; index: number } | undefined,
    React.Dispatch<React.SetStateAction<{ key: string; index: number } | undefined>>,
  ],
    openEditor =
      editor.setOpenEditor !== undefined ? editor.openEditor : localOpenEditor,
    setOpenEditor = editor.setOpenEditor ?? setLocalOpenEditor,
    isOpen: boolean = openEditor?.key === propKey && openEditor.index === index,
    [openedByKeyboard, setOpenedByKeyboard] = (0, reactPropertiesStyleBag.useState)(
      false,
    ) as [boolean, React.Dispatch<React.SetStateAction<boolean>>],
    setOpen = (shouldOpen?: boolean): void =>
      setOpenEditor(
        (currentEditor) =>
          shouldOpen
            ? {
                key: propKey,
                index: index,
              }
            : currentEditor?.key === propKey && currentEditor.index === index
              ? undefined
              : currentEditor,
      ),
    closeAfterRemove = (): void =>
      setOpenEditor(
        (currentEditor) =>
          currentEditor?.key !== propKey
            ? currentEditor
            : currentEditor.index === index
              ? undefined
              : currentEditor.index > index
                ? {
                    key: propKey,
                    index: currentEditor.index - 1,
                  }
                : currentEditor,
      ),
    wrapRef = (0, reactPropertiesStyleBag.useRef)(null) as React.MutableRefObject<HTMLSpanElement | null>;
  return {
    open: isOpen,
    setOpen: setOpen,
    removed: closeAfterRemove,
    byKeyboard: openedByKeyboard,
    setByKeyboard: setOpenedByKeyboard,
    wrapRef: wrapRef,
    anchor: (): Element | null =>
      wrapRef.current?.closest("[data-property-row]") ?? null,
  };
}
function shadowEditorValue(shadow: StyleBag, hasSpread: boolean): ShadowEditorValue {
  return {
    x: asFiniteStyleNumber(shadow.x) ?? 0,
    y: asFiniteStyleNumber(shadow.y) ?? 0,
    blur: asFiniteStyleNumber(shadow.blur) ?? 0,
    ...(hasSpread
      ? {
          spread: asFiniteStyleNumber(shadow.spread) ?? 0,
        }
      : {}),
    color: asStyleString(shadow.color) ?? "#000000",
  };
}
function normalizeShadowEditorValue(
  shadow: ShadowEditorValue,
  previous: StyleBag | undefined,
  hasSpread: boolean,
  blurBounds?: StyleRangeField,
): ShadowEditorValue {
  let [xBounds, yBounds, defaultBlurBounds]: StyleRangeField[] = PropertiesStyleBagItems!,
    normalized: ShadowEditorValue = {
      x: clampStyleRangeField(xBounds, shadow.x),
      y: clampStyleRangeField(yBounds, shadow.y),
      blur: clampStyleRangeField(blurBounds ?? defaultBlurBounds, shadow.blur),
      color: canonicalStyleColor(shadow.color) ?? asStyleString(previous?.color) ?? "#000000",
    };
  hasSpread &&
    (normalized.spread = clampStyleRangeField(
      styleRangeFieldValue!,
      shadow.spread ?? 0,
    ));
  previous?.inset === true && (normalized.inset = true);
  return normalized;
}

interface ShadowEffectRowProps {
  propKey: string;
  list: StyleBag[];
  index: number;
  rec?: StyleBag;
  ed: EffectEditorState;
  label?: string;
}

function ShadowEffectRow({
  propKey: propKey,
  list: list,
  index: index,
  rec: rec,
  ed: editor,
  label: label,
}: ShadowEffectRowProps) {
  useUiLocale();
  let {
      open: isOpen,
      setOpen: setOpen,
      removed: removeEffect,
      byKeyboard: openedByKeyboard,
      setByKeyboard: setOpenedByKeyboard,
      wrapRef: wrapRef,
      anchor: getAnchor,
    } = useEffectPopover(propKey, editor, index),
    isBoxShadow: boolean = propKey === "boxShadow",
    effectLabel: string = label ?? shadowEffectLabel(propKey, rec),
    shadowState =
      rec !== undefined ? shadowEditorValue(rec, isBoxShadow) : undefined,
    blurBounds = styleRangeField(
      shadowFieldBounds(
        propertyValidatorForNode(propKey, editor.kind),
      ),
      "blur",
      "Blur",
      "len",
      1,
      "px",
    ),
    editorBounds: Record<string, ShadowEditorBounds> =
      blurBounds.max === PropertiesShadowEffectsFromEntriesValue.blur?.max
        ? PropertiesShadowEffectsFromEntriesValue
        : {
            ...PropertiesShadowEffectsFromEntriesValue,
            blur: {
              min: blurBounds.min,
              max: blurBounds.max,
              step: blurBounds.step,
            },
          },
    commitList = (updatedEffect?: StyleBag): StyleBag[] | undefined => {
      let nextList =
        updatedEffect === undefined
          ? list.filter(
              (item, itemIndex) =>
                itemIndex !== index,
            )
          : list.map(
              (item, itemIndex) =>
                itemIndex === index ? updatedEffect : item,
            );
      return nextList.length === 0 ? undefined : nextList;
    },
    live = editor.live;
  return (
    <PropertyTextRow
      label={effectLabel}
      disabled={editor.disabled}
      title={editor.whyDisabled}
      trailing={
        <RemovePropertyButton
          label={effectLabel}
          disabled={editor.disabled || rec === undefined}
          onClick={() => {
            removeEffect();
            editor.commit(propKey, commitList(undefined));
          }}
        />
      }
    >
      <span ref={wrapRef} className={"relative flex min-w-0 flex-1"}>
        <PropertyEditorPopover
          open={isOpen && rec !== undefined}
          onOpenChange={setOpen}
          trigger={
            <ColorEffectButton
              label={effectLabel}
              color={shadowState?.color ?? null}
              text={
                shadowState !== undefined
                  ? `${shadowState.x}, ${shadowState.y} \xB7 ${shadowState.blur}px`
                  : "None"
              }
              disabled={editor.disabled}
              onClick={(event: React.MouseEvent<HTMLElement>): void => {
                rec === undefined &&
                  editor.commit(
                    propKey,
                    propertyDefaultEditorValue(
                      propKey,
                      editor.kind,
                    ),
                  );
                setOpenedByKeyboard(event.detail === 0);
              }}
            />
          }
          anchor={getAnchor}
          focusOnOpen={openedByKeyboard}
        >
          <ShadowEditor
            title={effectLabel}
            value={shadowState ?? shadowEditorValue({}, isBoxShadow)}
            spread={isBoxShadow}
            bounds={editorBounds}
            disabled={editor.disabled}
            swatches={editor.swatches}
            unifiedPopover={editor.unifiedColorPopover}
            onChange={(nextShadow: ShadowEditorValue): void =>
              editor.commit(
                propKey,
                commitList(
                  normalizeShadowEditorValue(nextShadow, rec, isBoxShadow, blurBounds),
                ),
              )
            }
            {...(live && editor.liveEnd
              ? {
                  onLive: (liveShadow: ShadowEditorValue): void =>
                    live(
                      propKey,
                      commitList(
                        normalizeShadowEditorValue(
                          liveShadow,
                          rec,
                          isBoxShadow,
                          blurBounds,
                        ),
                      ),
                    ),
                  onLiveEnd: editor.liveEnd,
                }
              : {})}
            onClose={() => setOpen(false)}
          />
        </PropertyEditorPopover>
      </span>
    </PropertyTextRow>
  );
}

interface BlurEffectRowProps {
  label: string;
  propKey: string;
  rec: StyleBag;
  ed: EffectEditorState;
}

function BlurEffectRow({
  label: label,
  propKey: propKey,
  rec: rec,
  ed: editor,
}: BlurEffectRowProps) {
  useUiLocale();
  let blurField = effectRangeFields!.find(
      (field) => field.field === "blur",
    )!,
    commitBlur = (blurValue?: number): StyleBag | undefined =>
      setOptionalEffectField(rec, blurField.field, blurValue),
    live = editor.live;
  return (
    <PropertyNumberRow
      label={label}
      value={asFiniteStyleNumber(rec[blurField.field])}
      placeholder={"0"}
      min={blurField.min}
      max={blurField.max}
      step={blurField.step}
      unit={blurField.unit}
      disabled={editor.disabled}
      onValue={(enteredValue?: number): void => {
        enteredValue !== undefined &&
        editor.commit(
          propKey,
          commitBlur(clampStyleRangeField(blurField, enteredValue)),
        );
      }}
      {...(live && editor.liveEnd
        ? {
            onScrub: (scrubValue?: number): void =>
              live(
                propKey,
                commitBlur(clampStyleRangeField(blurField, scrubValue)),
              ),
            onScrubEnd: editor.liveEnd,
          }
        : {})}
      trailing={
        <RemovePropertyButton
          label={label}
          disabled={editor.disabled}
          onClick={() => editor.commit(propKey, commitBlur(undefined))}
        />
      }
    />
  );
}
export {
  BlurEffectRow,
  canonicalStyleColor,
  normalizeShadowEditorValue,
  PropertiesShadowEffectsFromEntriesValue,
  setOptionalEffectField,
  shadowEditorValue,
  ShadowEffectRow,
  useEffectPopover,
};
// 保留 install（spec 例外 ② 跨模块读取：读取其他模块的 PropertiesStyleBagItems、styleRangeFieldValue）
export function installEditorPropertiesShadowEffects(): () => void {
  return () => {
    PropertiesShadowEffectsFromEntriesValue = Object.fromEntries(
      [...PropertiesStyleBagItems!, styleRangeFieldValue!].map(
        (field) => [
          field.field,
          {
            min: field.min,
            max: field.max,
            step: field.step,
          },
        ],
      ),
    );
    
  };
}
