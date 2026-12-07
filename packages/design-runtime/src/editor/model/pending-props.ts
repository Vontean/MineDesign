/** Restored application module; prepare first, initialize in original order. */
import { getDcPropsJson, setDcPropsJson } from "../html/dc-props";
import type { EditorModelEntry } from "../../contracts/editor-model";

function getPendingPropKeys(source: string, defaultValues: Record<string, string>): string | null {
  let propsJson: string | null = getDcPropsJson(source);
  if (propsJson == null) return null;
  let parsedProps: Record<string, unknown>;
  try {
    parsedProps = JSON.parse(propsJson);
  } catch {
    return null;
  }
  if (parsedProps == null || typeof parsedProps != "object" || Array.isArray(parsedProps))
    return null;
  let propsWithDefaults: Record<string, unknown> = parsedProps;
  for (let [propName, defaultValue] of Object.entries(defaultValues)) {
    // 上面的类型判断确认这是普通对象。
    let existingEntry = propsWithDefaults[propName],
      existingEntryObject: Record<string, unknown> =
        existingEntry && typeof existingEntry == "object" && !Array.isArray(existingEntry)
// 上面的判断保证这是普通对象。
          ? existingEntry as Record<string, unknown>
          : {};
    propsWithDefaults[propName] = {
      ...existingEntryObject,
      default: defaultValue,
    };
  }
  return setDcPropsJson(source, JSON.stringify(propsWithDefaults));
}
function getSavedPendingProps(source: string, pendingProps: Record<string, string> | undefined): Record<string, string> | undefined {
  if (pendingProps === undefined) return;
  let propsJson: string | null = getDcPropsJson(source);
  if (propsJson == null) return;
  let parsedProps: Record<string, unknown>;
  try {
    parsedProps = JSON.parse(propsJson);
  } catch {
    return;
  }
  if (parsedProps == null || typeof parsedProps != "object" || Array.isArray(parsedProps))
    return;
  let propDefinitions: Record<string, unknown> = parsedProps,
    savedDefaults: Record<string, string> = {};
  for (let propName of Object.keys(pendingProps)) {
    // 已确认 data-props 是普通对象。
    let propDefinition: Record<string, unknown> | undefined = Object.hasOwn(propDefinitions, propName)
// 上面的判断保证这是普通对象。
        ? propDefinitions[propName] as Record<string, unknown>
        : undefined,
      savedDefault: unknown =
        propDefinition != null && typeof propDefinition == "object" && !Array.isArray(propDefinition)
          ? propDefinition.default
          : undefined;
    typeof savedDefault == "string" && (savedDefaults[propName] = savedDefault);
  }
  return Object.keys(savedDefaults).length > 0 ? savedDefaults : undefined;
}
function clearSavedPendingProps(artboard: EditorModelEntry) {
  let pendingProps = artboard.pendingProps,
    savedDefaults = getSavedPendingProps(artboard.src, pendingProps);
  if (pendingProps === undefined || savedDefaults === undefined) return;
  let remainingProps = Object.fromEntries(
      Object.entries(pendingProps).filter(
        ([propName, propValue]) =>
          !(Object.hasOwn(savedDefaults, propName) && savedDefaults[propName] === propValue),
      ),
    ),
    length = Object.keys(remainingProps).length;
  if (length === 0) {
    artboard.pendingProps = undefined;
    artboard.pendingPropsBase = undefined;
    return;
  }
  length < Object.keys(pendingProps).length && (artboard.pendingProps = remainingProps);
  artboard.pendingPropsBase =
    getDcPropsJson(artboard.src) ?? artboard.pendingPropsBase;
}
export {
  clearSavedPendingProps,
  getPendingPropKeys,
  getSavedPendingProps,
};
