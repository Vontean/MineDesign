import { uiMessage } from '@minedesign/contracts/ui-messages';
import { styleFieldBoundsValue, transformFieldBounds, StyleSchemaShadowXYBlurConfig } from "../style-schema/shadow";
import { styleSchema } from "../style-schema/validation";

/** 一组可写回画板的样式属性。 */
export type StyleBag = Record<string, unknown>;

/** style-schema 里的字段校验器；字段按类型使用。 */
export interface StyleValidator {
  kind?: string;
  lo?: unknown;
  hi?: unknown;
  step?: unknown;
  values?: unknown;
  shapeValue?: StyleValidator;
  slidesValue?: StyleValidator;
  value?: StyleValidator;
  [key: string]: unknown;
}

/** 属性面板里一个可拖动 / 输入的范围字段。 */
export interface StyleRangeField {
  field: string;
  readonly label: string;
  min: number;
  max: number;
  step: number;
  kind: string;
  unit?: string;
}

export interface StyleBagEditorOptions {
  kind: string;
  bag: StyleBag;
  onCommit(bag: StyleBag | undefined, patch: Record<string, unknown>): void;
  onLive?: (bag: StyleBag | undefined, patch: Record<string, unknown>) => void;
  onLiveEnd?: () => void;
  disabled?: boolean;
  disabledKeys?: Set<string>;
  swatches?: readonly unknown[];
  clearKeys?: Set<string>;
  mixedKeys?: Set<string>;
  unifiedColorPopover?: boolean;
}

export interface StyleBagEditor {
  kind: string;
  bag: StyleBag;
  disabled: boolean;
  disabledKeys?: Set<string>;
  swatches?: readonly unknown[];
  clearKeys?: Set<string>;
  mixedKeys?: Set<string>;
  unifiedColorPopover: boolean;
  clear(keys: readonly string[]): void;
  commit(key: string, newValue: unknown): void;
  live?: (key: string, newValue: unknown) => void;
  liveEnd?: () => void;
}

const PropertiesStyleBagBorderWidthBorderRadiusConfig: Record<string, string[]> = {
  borderWidth: [
    "borderTopWidth",
    "borderRightWidth",
    "borderBottomWidth",
    "borderLeftWidth",
  ],
  get borderRadius() { return ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"]; },
};
const PropertiesStyleBagTextAlignTextDecorationLineTextDecorationStyleConfig: Record<string, string> = {
  get textAlign() { return uiMessage("inspector.styleBag.align"); },
  textDecorationLine: "Decoration",
  textDecorationStyle: "Line style",
  textDecorationColor: "Line color",
  textTransform: "Case",
  fontFamily: "Family",
  fontVariantNumeric: "Numerals",
  letterSpacing: "Letter space",
  textStrokeWidth: "Stroke width",
  get textStrokeColor() { return uiMessage("inspector.styleBag.strokeColor"); },
  get backgroundColor() { return uiMessage("inspector.styleBag.background"); },
  get backgroundGradient() { return uiMessage("inspector.styleBag.gradient"); },
  get boxShadow() { return uiMessage("inspector.styleBag.dropShadow"); },
  backdropFilter: "Backdrop",
  mixBlendMode: "Blend mode",
};
const PropertiesStyleBagFilterBackdropFilterConfig: Record<string, string> = {
  filter: "Layer blur",
  backdropFilter: "Background blur",
};
const PropertiesStyleBagConstant = 4;

var PropertiesStyleBagItems: StyleRangeField[] | undefined;
var styleRangeFieldValue: StyleRangeField | undefined;
var filterRangeFields: StyleRangeField[] | undefined;
var transformRangeFields: StyleRangeField[] | undefined;

const InnerShadowNeedsAFillOrMessage = (): string => uiMessage("inspector.styleBag.innerShadowNeedsAFill");
const NotOnDiamondOrArrowShapesMessage = (): string => uiMessage("inspector.styleBag.notOnDiamondOrArrow");
function styleValidatorKind(source: StyleValidator): string {
  let kind = source.kind;
  return typeof kind == "string" ? kind : "";
}
function styleFiniteField(
  bag: StyleValidator | StyleBag | undefined,
  field: string,
  fallback: number,
): number {
  let fieldValue = bag?.[field];
  return typeof fieldValue == "number" && Number.isFinite(fieldValue) ? fieldValue : fallback;
}
function styleStringListField(bag: StyleValidator | StyleBag | undefined, field: string): string[] {
  let fieldValue = bag?.[field];
  return Array.isArray(fieldValue)
    ? fieldValue.filter((entry) => typeof entry == "string")
    : [];
}
/** 按节点类型取属性对应的校验器；形状与幻灯片可覆盖默认校验。 */
function propertyValidatorForNode(
  propKey: string,
  nodeKind: string,
): StyleValidator {
  let schemaEntry = styleSchema[propKey] as StyleValidator;
  return nodeKind === "slides-shape" && schemaEntry.shapeValue !== undefined
    ? schemaEntry.shapeValue
    : nodeKind.startsWith("slides-") && schemaEntry.slidesValue !== undefined
      ? schemaEntry.slidesValue
      : schemaEntry.value!;
}
function setStyleBagValue(
  bag: StyleBag | undefined,
  key: string,
  newValue: unknown,
): StyleBag {
  return {
    ...bag,
    [key]: newValue,
  };
}
function removeStyleBagValue(bag: StyleBag | undefined, key: string): StyleBag | undefined {
  if (bag === undefined) return;
  let { [key]: removedValue, ...remainingBag } = bag;
  return Object.keys(remainingBag).length === 0 ? undefined : remainingBag;
}
function replaceStyleBagValue(
  bag: StyleBag | undefined,
  key: string,
  newValue: unknown,
): StyleBag | undefined {
  let updatedBag = bag;
  for (let relatedKey of PropertiesStyleBagBorderWidthBorderRadiusConfig[
    key
  ] ?? [])
    updatedBag = removeStyleBagValue(updatedBag, relatedKey);
  return newValue === undefined
    ? removeStyleBagValue(updatedBag, key)
    : setStyleBagValue(updatedBag, key, newValue);
}
function propertyResetPatch(propKey: string, newValue: unknown): Record<string, unknown> {
  let patch: Record<string, unknown> = {};
  for (let relatedKey of PropertiesStyleBagBorderWidthBorderRadiusConfig[propKey] ??
    [])
    patch[relatedKey] = undefined;
  patch[propKey] = newValue;
  return patch;
}
function normalizeNegativeZero(numericValue: number): number {
  return numericValue === 0 ? 0 : numericValue;
}
/** 把原始数值夹到校验器范围并按类型取整。 */
function clampStyleField(validator: StyleValidator, rawValue?: number): number {
  let validatorKind = styleValidatorKind(validator),
    lowest = styleFiniteField(validator, "lo", -1e9),
    highest = styleFiniteField(validator, "hi", 1e9),
    clamped = Number.isFinite(rawValue as number) ? (rawValue as number) : lowest;
  if (validatorKind === "int") {
    let step = Math.max(1e-9, styleFiniteField(validator, "step", 1));
    clamped = Math.round(clamped / step) * step;
  }
  clamped = Math.min(highest, Math.max(lowest, clamped));
  validatorKind === "len"
    ? (clamped = Math.round(clamped * 10) / 10)
    : validatorKind === "num" && (clamped = Math.round(clamped * 1e4) / 1e4);
  return normalizeNegativeZero(clamped);
}
function numericStyleValidator(
  kind: string,
  lo: number,
  hi: number,
): StyleValidator {
  return {
    kind: kind,
    lo: lo,
    hi: hi,
  };
}
function styleRangeField(
  validators: Record<string, { min: number; max: number }>,
  field: string,
  label: string | (() => string),
  kind: string,
  step: number,
  unit?: string,
): StyleRangeField {
  let range = validators[field];
  if (range === undefined)
    throw new Error(`style panel: no validator range for field ${field}`);
  return unit === undefined
    ? {
        field: field,
        get label() { return typeof label == "function" ? label() : label; },
        min: range.min,
        max: range.max,
        step: step,
        kind: kind,
      }
    : {
        field: field,
        get label() { return typeof label == "function" ? label() : label; },
        min: range.min,
        max: range.max,
        step: step,
        unit: unit,
        kind: kind,
      };
}
function clampStyleRangeField(
  source: StyleRangeField,
  rawValue?: number,
): number {
  return clampStyleField(
    numericStyleValidator(source.kind, source.min, source.max),
    rawValue,
  );
}
/** 属性没有作者值时，按校验类型给出一个可编辑的默认值。 */
function propertyDefaultEditorValue(
  propKey: string,
  nodeKind: string,
): unknown {
  let validator = propertyValidatorForNode(propKey, nodeKind);
  switch (styleValidatorKind(validator)) {
    case "len":
    case "num":
    case "int": {
      let lowest = styleFiniteField(validator, "lo", 0),
        highest = styleFiniteField(validator, "hi", 100);
      return clampStyleField(validator, lowest + (highest - lowest) / 2);
    }
    case "enum":
      return styleStringListField(validator, "values")[0];
    case "color":
      return "#445566";
    case "fontFamily":
      return "sans";
    case "str":
      return "sample";
    case "size":
      return {
        px: 240,
      };
    case "shadow":
      return [defaultShadowValue(propKey, false)];
    case "gradient":
      return {
        angle: 180,
        stops: [
          {
            color: "#ffffff",
            pos: 0,
          },
          {
            color: "#000000",
            pos: 100,
          },
        ],
      };
    case "filter":
      return {
        blur: 0,
      };
    case "transform":
      return {
        rotate: 0,
      };
    default:
      return;
  }
}
function defaultShadowValue(propKey?: string, isInset?: boolean): StyleBag {
  return propKey !== "boxShadow"
    ? {
        x: 0,
        y: 1,
        blur: 3,
        color: "#00000033",
      }
    : isInset
      ? {
          x: 0,
          y: 1,
          blur: 2,
          spread: 0,
          inset: true,
          color: "#00000033",
        }
      : {
          x: 0,
          y: 2,
          blur: 8,
          spread: 0,
          color: "#00000033",
        };
}
function ownStyleBagValue(bag: StyleBag | undefined, key: string): unknown {
  return bag !== undefined && Object.hasOwn(bag, key)
    ? bag[key]
    : undefined;
}
function asFiniteStyleNumber(candidate: unknown): number | undefined {
  return typeof candidate == "number" && Number.isFinite(candidate)
    ? candidate
    : undefined;
}
function asStyleString(candidate: unknown): string | undefined {
  return typeof candidate == "string" ? candidate : undefined;
}
function asStyleRecord(candidate: unknown): StyleBag | undefined {
  return candidate !== null && typeof candidate == "object" && !Array.isArray(candidate)
    ? candidate as StyleBag
    : undefined;
}
function styleRecordList(items: unknown): StyleBag[] {
  return (
    Array.isArray(items) ? items : items === undefined ? [] : [items]
  ).flatMap(
    (item) =>
      asStyleRecord(item) !== undefined ? [item as StyleBag] : [],
  );
}
function shadowEffectLabel(propKey: string, effect: unknown): string {
  return propKey === "boxShadow" && asStyleRecord(effect)?.inset === true
    ? uiMessage("inspector.styleBag.innerShadow")
    : propertyEffectLabel(propKey);
}
function propertyEffectLabel(propKey: string): string {
  let knownLabel = Object.hasOwn(
    PropertiesStyleBagTextAlignTextDecorationLineTextDecorationStyleConfig,
    propKey,
  )
    ? PropertiesStyleBagTextAlignTextDecorationLineTextDecorationStyleConfig[
        propKey
      ]
    : undefined;
  if (knownLabel !== undefined) return knownLabel;
  let spacedName = propKey
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase();
  return spacedName.charAt(0).toUpperCase() + spacedName.slice(1);
}
/** 递归比较两组样式值，数组按顺序逐项比较。 */
function equalStyleBags(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (
    left === null ||
    right === null ||
    typeof left != "object" ||
    typeof right != "object"
  )
    return false;
  let isArray = Array.isArray(left);
  if (isArray !== Array.isArray(right)) return false;
  if (isArray) {
    let leftList = left as unknown[],
      rightList = right as unknown[];
    return (
      leftList.length === rightList.length &&
      leftList.every(
        (leftItem: unknown, index: number): boolean =>
          equalStyleBags(leftItem, rightList[index]),
      )
    );
  }
  let leftRecord = left as Record<string, unknown>,
    rightRecord = right as Record<string, unknown>,
    leftKeys = Object.keys(leftRecord);
  return (
    leftKeys.length === Object.keys(rightRecord).length &&
    leftKeys.every(
      (key) =>
        Object.hasOwn(rightRecord, key) &&
        equalStyleBags(leftRecord[key], rightRecord[key]),
    )
  );
}
function changedStyleBag(
  bag: StyleBag | undefined,
  key: string,
  newValue: unknown,
): { next: StyleBag | undefined } | undefined {
  let updatedBag = replaceStyleBagValue(bag, key, newValue);
  return equalStyleBags(updatedBag, bag)
    ? undefined
    : {
        next: updatedBag,
      };
}
/** 创建绑定到一组样式值的编辑器：清除、提交与实时预览都只改这一组值。 */
function createStyleBagEditor({
  kind: kind,
  bag: bag,
  onCommit: onCommit,
  onLive: onLive,
  onLiveEnd: onLiveEnd,
  disabled: isDisabled = false,
  disabledKeys: disabledKeys,
  swatches: swatches,
  clearKeys: clearKeys,
  mixedKeys: mixedKeys,
  unifiedColorPopover = false,
}: StyleBagEditorOptions): StyleBagEditor {
  return {
    kind: kind,
    bag: bag,
    disabled: isDisabled,
    disabledKeys: disabledKeys,
    swatches: swatches,
    clearKeys: clearKeys,
    mixedKeys: mixedKeys,
    unifiedColorPopover: unifiedColorPopover,
    clear: (keys: readonly string[]): void => {
      let updatedBag: StyleBag | undefined = bag,
        resetPatch: Record<string, unknown> = {};
      for (let key of keys) {
        updatedBag = replaceStyleBagValue(updatedBag, key, undefined);
        resetPatch = {
          ...resetPatch,
          ...propertyResetPatch(key, undefined),
        };
      }
      (!equalStyleBags(updatedBag, bag) ||
        keys.some((key: string): boolean => mixedKeys?.has(key) ?? false)) &&
        onCommit(updatedBag, resetPatch);
    },
    commit: (key: string, newValue: unknown): void => {
      let change = changedStyleBag(bag, key, newValue);
      change
        ? onCommit(change.next, propertyResetPatch(key, newValue))
        : mixedKeys?.has(key) &&
          onCommit(bag, propertyResetPatch(key, newValue));
    },
    live: onLive
      ? (key: string, newValue: unknown): void =>
          onLive(
            replaceStyleBagValue(bag, key, newValue),
            propertyResetPatch(key, newValue),
          )
      : undefined,
    liveEnd: onLiveEnd,
  };
}
export {
  asFiniteStyleNumber,
  asStyleRecord,
  asStyleString,
  changedStyleBag,
  clampStyleField,
  clampStyleRangeField,
  createStyleBagEditor,
  defaultShadowValue,
  equalStyleBags,
  InnerShadowNeedsAFillOrMessage,
  normalizeNegativeZero,
  NotOnDiamondOrArrowShapesMessage,
  numericStyleValidator,
  ownStyleBagValue,
  PropertiesStyleBagBorderWidthBorderRadiusConfig,
  PropertiesStyleBagConstant,
  PropertiesStyleBagFilterBackdropFilterConfig,
  PropertiesStyleBagItems,
  filterRangeFields,
  transformRangeFields,
  PropertiesStyleBagTextAlignTextDecorationLineTextDecorationStyleConfig,
  propertyDefaultEditorValue,
  propertyEffectLabel,
  propertyResetPatch,
  propertyValidatorForNode,
  removeStyleBagValue,
  replaceStyleBagValue,
  setStyleBagValue,
  shadowEffectLabel,
  styleFiniteField,
  styleRangeField,
  styleRangeFieldValue,
  styleRecordList,
  styleStringListField,
  styleValidatorKind,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 uiMessage；并读取 StyleSchemaShadowXYBlurConfig、styleFieldBoundsValue 等）
export function installEditorPropertiesStyleBag(): () => void {
  return () => {
    
    
    
    
    
    PropertiesStyleBagItems = [
      styleRangeField(
        StyleSchemaShadowXYBlurConfig,
        "x",
        "X",
        "len",
        1,
        "px",
      ),
      styleRangeField(
        StyleSchemaShadowXYBlurConfig,
        "y",
        "Y",
        "len",
        1,
        "px",
      ),
      styleRangeField(
        StyleSchemaShadowXYBlurConfig,
        "blur",
        "Blur",
        "len",
        1,
        "px",
      ),
    ];
    styleRangeFieldValue = styleRangeField(
      StyleSchemaShadowXYBlurConfig,
      "spread",
      "Spread",
      "len",
      1,
      "px",
    );
    filterRangeFields = [
      styleRangeField(
        styleFieldBoundsValue,
        "blur",
        "Blur",
        "len",
        0.5,
        "px",
      ),
      styleRangeField(
        styleFieldBoundsValue,
        "brightness",
        "Brightness",
        "num",
        0.05,
      ),
      styleRangeField(
        styleFieldBoundsValue,
        "contrast",
        "Contrast",
        "num",
        0.05,
      ),
      styleRangeField(
        styleFieldBoundsValue,
        "saturate",
        "Saturate",
        "num",
        0.05,
      ),
      styleRangeField(
        styleFieldBoundsValue,
        "grayscale",
        "Grayscale",
        "num",
        0.05,
      ),
      styleRangeField(
        styleFieldBoundsValue,
        "sepia",
        "Sepia",
        "num",
        0.05,
      ),
      styleRangeField(
        styleFieldBoundsValue,
        "invert",
        "Invert",
        "num",
        0.05,
      ),
      styleRangeField(
        styleFieldBoundsValue,
        "hueRotate",
        "Hue",
        "num",
        1,
        "\xB0",
      ),
    ];
    transformRangeFields = [
      styleRangeField(
        transformFieldBounds,
        "translateX",
        () => uiMessage("inspector.styleBag.moveX"),
        "len",
        1,
        "px",
      ),
      styleRangeField(
        transformFieldBounds,
        "translateY",
        () => uiMessage("inspector.styleBag.moveY"),
        "len",
        1,
        "px",
      ),
      styleRangeField(
        transformFieldBounds,
        "scale",
        "Scale",
        "num",
        0.05,
      ),
      styleRangeField(
        transformFieldBounds,
        "rotate",
        "Rotate",
        "num",
        1,
        "\xB0",
      ),
      styleRangeField(
        transformFieldBounds,
        "skewX",
        () => uiMessage("inspector.styleBag.skewX"),
        "num",
        1,
        "\xB0",
      ),
      styleRangeField(
        transformFieldBounds,
        "skewY",
        () => uiMessage("inspector.styleBag.skewY"),
        "num",
        1,
        "\xB0",
      ),
    ];
    
    
    
  };
}
