/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { injected_E7t } from "../../dependencies";

const PickerRuntimeScriptTAppAccentConfig: Record<string, string> = {
  "--t-app-accent": "var(--cds-fill-accent, #2a78d6)",
};
const DcEditorEvtValue = "__dcEditorEvt";
const DcLinkNewAttribute = "data-dc-link-new";
const pickerCursorCss = "url('data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2216%22%20height=%2216%22%20viewBox=%220%200%2016%2016%22%3E%3Cpath%20d=%22M2%2014l1-4%208-8a2.1%202.1%200%200%201%203%203l-8%208-4%201z%22%20fill=%22%23333%22%20stroke=%22%23fff%22%20stroke-width=%221%22/%3E%3C/svg%3E') 1 15, crosshair";
const buildPickerRuntimeScript: () => string = (): string => injected_E7t;
type PickerDirectiveState = { on: boolean } | { count: number };
function parseDirectiveMap(rawMap?: unknown): Record<number, PickerDirectiveState> | null {
  if (typeof rawMap != "object" || rawMap == null) return null;
  // Object.entries 对已确认为 object 的值返回 [string, any][]，这里按运行时结构收窄。
  let value: [string, Record<string, unknown>][] = Object.entries(rawMap);
  if (value.length > 2048) return null;
  let state: Record<number, PickerDirectiveState> = {};
  for (let [indexKey, entry] of value) {
    let index = Number(indexKey);
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      typeof entry != "object" ||
      entry == null
    )
      continue;
    let { on: isOn, count: count } = entry;
    typeof isOn == "boolean"
      ? (state[index] = {
          on: isOn,
        })
      : typeof count == "number" &&
        Number.isFinite(count) &&
        count >= 0 &&
        (state[index] = {
          count: Math.floor(count),
        });
  }
  return state;
}
function pickerElementSignature(
  element: Element,
  // 运行时以标签名调用该谓词，调用方却统一标注为 (element: Element) => boolean；两者无法用同一个函数类型同时满足，
  // 故此处保留动态类型，待调用方修正标注后收紧（已记入汇报）。
  isReservedTag: Dynamic,
): boolean {
  let getTagName = (node: Element): string => {
      let tagName = (
        node.localName ||
        node.tagName ||
        ""
      ).toLowerCase();
      return tagName.indexOf("sc-raw-") === 0 ? tagName.slice(7) : tagName;
    },
    isOpaqueElement = (node: Element): boolean => {
      let tagName = getTagName(node);
      return (
        /^(svg|img|video|audio|canvas|picture|iframe|object|embed|input|textarea|select|button|hr|dc-import|x-import)$/.test(
          tagName,
        ) ||
        tagName.indexOf("-") > 0 ||
        node.hasAttribute("data-sc-name") ||
        !!(node.classList && node.classList.contains("sc-host-x"))
      );
    };
  if (
    isOpaqueElement(element) ||
    isReservedTag(getTagName(element)) ||
    element.querySelector("[data-dc-tpl]")
  )
    return false;
  let value = element.querySelectorAll("*");
  for (let index = 0; index < value.length; index++)
    if (isOpaqueElement(value[index])) return false;
  return !(element.textContent || "").trim();
}
function computedWidth(computedStyle: CSSStyleDeclaration): number {
  let value = parseFloat(computedStyle.width);
  return value > 0 ? Math.ceil(value * 100) / 100 : 0;
}
function emptyElementHeight(element: Element, computedStyle: CSSStyleDeclaration): number {
  let text = "img,svg,video,canvas,iframe,picture";
  if (
    (element.textContent || "").trim() !== "" ||
    element.matches(text) ||
    element.querySelector(text)
  )
    return 0;
  let value = parseFloat(computedStyle.height);
  return value > 0 ? Math.ceil(value * 100) / 100 : 0;
}
function computedTextMetrics(
  element: Element,
  computedStyle: CSSStyleDeclaration,
  items: string[],
): Record<string, string> | null {
  let value =
    computedStyle.display === "list-item" || element.tagName === "LI";
  if (!value && (element.textContent || "").trim() === "") return null;
  let state: Record<string, string> = {};
  for (let index = 0; index < items.length; index++) {
    let propertyName = items[index];
    if (
      (propertyName === "list-style-type" && !value) ||
      (propertyName === "text-align" && computedStyle.display === "inline")
    )
      continue;
    let propertyValue = computedStyle.getPropertyValue(propertyName);
    propertyValue && (state[propertyName] = propertyValue);
  }
  return state;
}
export {
  buildPickerRuntimeScript,
  computedTextMetrics,
  computedWidth,
  DcEditorEvtValue,
  DcLinkNewAttribute,
  emptyElementHeight,
  parseDirectiveMap,
  pickerCursorCss,
  pickerElementSignature,
  PickerRuntimeScriptTAppAccentConfig,
};
