/** Restored application module; prepare first, initialize in original order. */
import type {
  GroupLayoutCapture,
  GroupLayoutConstraints,
  LayoutModel,
  UngroupedElementRect,
} from "../../contracts/layout-group";

import { CssEditValidationFontSizeFontFamilyFontWeightValues, normalizeStyleEdits, normalizeTextStyleSnapshot } from "../css/edit-validation";
import { captureGroupLayout, LayoutGroupCaptureBackgroundColorBorderStyleBorderColorValues } from "./group-capture";
import { computedTextMetrics, computedWidth, emptyElementHeight } from "../picker/runtime-script";

const finiteOrNull = (candidate?: unknown): number | null =>
  typeof candidate == "number" &&
  Number.isFinite(candidate) &&
  Math.abs(candidate) < 1e6
    ? candidate
    : null;
const toPx = (pixels: number): string =>
  String(Math.round(pixels)) + "px";
const marginProperties: string[] = [
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "margin-inline",
  "margin-block",
  "margin-inline-start",
  "margin-inline-end",
  "margin-block-start",
  "margin-block-end",
];
const insetShorthandProperties: string[] = [
  "inset-inline",
  "inset-block",
  "inset-inline-start",
  "inset-inline-end",
  "inset-block-start",
  "inset-block-end",
];
function normalizeGroupedLayoutConstraints(rawConstraints?: unknown): GroupLayoutConstraints | null {
  if (rawConstraints === null || typeof rawConstraints != "object") return null;
  // 运行时保证：上面已排除 null 与非对象值，这里是捕获脚本交付的普通对象。
  let source = rawConstraints as Record<string, unknown>,
    keys = [
      "widthAuto",
      "heightAuto",
      "widthPercent",
      "heightPercent",
      "left",
      "right",
      "top",
      "bottom",
      "marginAuto",
    ];
  // 运行时保证：上面的 every 已确认这九个键都是布尔值，fromEntries 的输出正好具备这些键。
  return keys.every(
    (key: string): boolean => typeof source[key] == "boolean",
  )
    ? Object.fromEntries(
        keys.map(
          (key: string): [string, boolean] => [key, source[key] === true],
        ),
      ) as GroupLayoutConstraints
    : null;
}
function normalizeGroupLayoutCapture(
  captures?: unknown,
  expectedCount?: number,
): Array<GroupLayoutCapture | null> | null {
  return !Array.isArray(captures) || captures.length !== expectedCount
    ? null
    : captures.map((entry?: unknown): GroupLayoutCapture | null => {
        if (entry === null || typeof entry != "object") return null;
        // 运行时保证：上面已排除 null 与非对象值，这里是捕获脚本交付的普通对象。
        let source = entry as Record<string, unknown>,
          [left, top, width, height] = [
            finiteOrNull(source.left),
            finiteOrNull(source.top),
            finiteOrNull(source.width),
            finiteOrNull(source.height),
          ];
        if (
          left === null ||
          top === null ||
          width === null ||
          height === null ||
          width < 0 ||
          height < 0
        )
          return null;
        let position: "absolute" | "fixed" | "flow" =
            source.position === "absolute" || source.position === "fixed"
              ? source.position
              : "flow",
          // 运行时保证：下面的判断已确认 freeze 是非数组对象，捕获脚本只写入样式字符串。
          freeze: Record<string, unknown> | null =
            source.freeze !== null &&
            typeof source.freeze == "object" &&
            !Array.isArray(source.freeze)
              ? source.freeze as Record<string, unknown>
              : null,
          changed: string[] = Array.isArray(source.changed)
            ? source.changed.filter(
                (property: string): boolean =>
                  typeof property == "string" &&
                  CssEditValidationFontSizeFontFamilyFontWeightValues.includes(
                    property,
                  ),
              )
            : [],
          carry: Record<string, string> = {};
        // 运行时保证：下面的判断已确认 carry 是非数组对象。
        if (
          source.carry !== null &&
          typeof source.carry == "object" &&
          !Array.isArray(source.carry)
        )
          for (let carryProperty of LayoutGroupCaptureBackgroundColorBorderStyleBorderColorValues) {
            let carryValue = (source.carry as Record<string, unknown>)[carryProperty];
            typeof carryValue == "string" && (carry[carryProperty] = carryValue);
          }
        let zIndex: number =
          typeof source.zIndex == "number" &&
          Number.isInteger(source.zIndex) &&
          source.zIndex > 0 &&
          source.zIndex <= 2147483647
            ? source.zIndex
            : 0;
        return {
          left: left,
          top: top,
          width: width,
          height: height,
          marginLeft: finiteOrNull(source.marginLeft) ?? 0,
          marginTop: finiteOrNull(source.marginTop) ?? 0,
          marginRight: finiteOrNull(source.marginRight) ?? 0,
          marginBottom: finiteOrNull(source.marginBottom) ?? 0,
          cssWidth: Math.max(0, finiteOrNull(source.cssWidth) ?? 0),
          cssHeight: Math.max(0, finiteOrNull(source.cssHeight) ?? 0),
          position: position,
          pinWidth: Math.max(0, finiteOrNull(source.pinWidth) ?? 0),
          pinHeight: Math.max(0, finiteOrNull(source.pinHeight) ?? 0),
          freeze: freeze,
          changed: changed,
          carry: carry,
          lostPosition: source.lostPosition === true,
          lostWidth: source.lostWidth === true,
          lostHeight: source.lostHeight === true,
          lostBoxSizing:
            source.lostBoxSizing === "border-box" ||
            source.lostBoxSizing === "content-box"
              ? source.lostBoxSizing
              : "",
          rendered: normalizeGroupedLayoutConstraints(source.rendered),
          transformed: source.transformed === true,
          sameSpace: source.sameSpace === true,
          zIndex: zIndex,
          localZ: source.localZ === true,
          liftable: source.liftable !== false,
          positioned: source.positioned === true || position !== "flow",
          wraps: source.wraps === true,
          opaque: source.opaque === true,
        };
      });
}
async function inspectGroupLayout(
  webview: { executeJavaScript(script: string, timeout: number): Promise<unknown> } | null,
  rootName: string,
  tids: number[],
  ancestorTids: number[],
  shouldCaptureTextStyles = true,
): Promise<Array<GroupLayoutCapture | null> | null | undefined> {
  let script: string =
    "(" +
    captureGroupLayout.toString() +
    ")(" +
    [
      rootName,
      tids,
      ancestorTids,
      shouldCaptureTextStyles
        ? CssEditValidationFontSizeFontFamilyFontWeightValues
        : null,
      LayoutGroupCaptureBackgroundColorBorderStyleBorderColorValues,
    ]
      .map((captureArgument: unknown): string | undefined => JSON.stringify(captureArgument))
      .join(",") +
    ",{capture:" +
    computedTextMetrics.toString() +
    ",width:" +
    computedWidth.toString() +
    ",height:" +
    emptyElementHeight.toString() +
    "})";
  try {
    return normalizeGroupLayoutCapture(
      await webview!.executeJavaScript(script, 4e3),
      tids.length,
    );
  } catch {
    return;
  }
}
function commonSelectedAncestor(model: LayoutModel, tids: number[]): number[] {
  let ancestorTid: number | null = tids.length > 0 ? model.parentTid(tids[0]) : null;
  // 运行时保证：循环条件里的 ancestorTid !== null 保证闭包只在有祖先时读取它。
  for (
    ;
    ancestorTid !== null &&
    !tids.every(
      (tid: number): boolean => model.isWithin(ancestorTid!, tid),
    );

  )
    ancestorTid = model.parentTid(ancestorTid);
  let chain: number[] = [];
  for (
    let cursor: number | null = ancestorTid;
    cursor !== null;
    cursor = model.parentTid(cursor)
  )
    chain.push(cursor);
  return chain;
}
function freezeTextStyleForLayout(
  model: LayoutModel,
  tid: number,
  layout: GroupLayoutCapture,
): void {
  if (!(!layout.freeze || layout.changed.length === 0))
    // 运行时保证：normalizeTextStyleSnapshot 只返回 [属性, 字符串值] 对，值不是字符串的条目被过滤。
    for (let [property, propertyValue] of normalizeTextStyleSnapshot(
      layout.freeze,
    ) as Array<[string, string]>)
      layout.changed.includes(property) &&
        !model.hasAuthoredStyle(tid, property) &&
        model.setStyleProperty(tid, property, propertyValue);
}
function resetPositioningProperty(
  model: LayoutModel,
  tid: number,
  property: string,
  renderedValue: boolean | null | undefined,
  hadInlineInset: boolean,
): void {
  let hadAuthoredValue: boolean =
    hadInlineInset || model.inlineStyleValue(tid, property) !== "";
  model.setStyleProperty(tid, property, null);
  (model.hasAuthoredStyle(tid, property) || (renderedValue === true && !hadAuthoredValue)) &&
    model.setStyleProperty(tid, property, "auto");
}
function layoutCarryStyle(layout: GroupLayoutCapture): Array<[string, string]> {
  let entries: Map<string, string> = new Map(
    normalizeStyleEdits(Object.entries(layout.carry)).flatMap(
      ([property, propertyValue]: [string, string | null]): Array<[string, string]> =>
        propertyValue === null ? [] : [[property, propertyValue]],
    ),
  );
  for (let group of ["border-", "radius"]) {
    let groupProperties: string[] = Object.keys(layout.carry).filter(
      (property: string): boolean =>
        group === "radius"
          ? property.endsWith("-radius")
          : property.startsWith(group) && !property.endsWith("-radius"),
    );
    if (groupProperties.some((property: string): boolean => !entries.has(property)))
      for (let property of groupProperties) entries.delete(property);
  }
  return [...entries];
}
function ungroupedElementRect(
  model: LayoutModel,
  tid: number,
  layout: GroupLayoutCapture,
): UngroupedElementRect {
  if (layout.position === "flow")
    return {
      left: layout.left,
      top: layout.top,
      zeroMargins: true,
      width: layout.pinWidth > 0 ? layout.pinWidth : null,
      height: layout.pinHeight > 0 ? layout.pinHeight : null,
      autoWidth: false,
    };
  let rendered = layout.rendered,
    effectiveStyle = (property: string): string =>
      model.effectiveStyleValue(tid, property),
    hasAuthoredStyle = (property: string): boolean =>
      model.hasAuthoredStyle(tid, property),
    hasInsetOnAxis = (axis: string): boolean =>
      effectiveStyle("inset-" + axis) !== "" ||
      (effectiveStyle("inset-" + axis + "-start") !== "" &&
        effectiveStyle("inset-" + axis + "-end") !== ""),
    isWidthAuto = rendered ? rendered.widthAuto : !hasAuthoredStyle("width"),
    isHeightAuto = rendered ? rendered.heightAuto : !hasAuthoredStyle("height"),
    isHorizontallyPinned = rendered
      ? rendered.left && rendered.right
      : (hasAuthoredStyle("left") && hasAuthoredStyle("right")) || hasInsetOnAxis("inline"),
    isVerticallyPinned = rendered
      ? rendered.top && rendered.bottom
      : (hasAuthoredStyle("top") && hasAuthoredStyle("bottom")) || hasInsetOnAxis("block"),
    hasRelativeWidth: boolean =
      layout.lostWidth ||
      (isWidthAuto
        ? isHorizontallyPinned || layout.wraps
        : rendered
          ? rendered.widthPercent
          : effectiveStyle("width").includes("%")),
    hasRelativeHeight: boolean =
      layout.lostHeight ||
      (isHeightAuto
        ? isVerticallyPinned
        : rendered
          ? rendered.heightPercent
          : effectiveStyle("height").includes("%")),
    hasAutoMargin = rendered
      ? rendered.marginAuto
      : [
          "margin",
          ...marginProperties,
        ].some(
          (property: string): boolean => effectiveStyle(property).includes("auto"),
        );
  return {
    left: hasAutoMargin ? layout.left : layout.left - layout.marginLeft,
    top: hasAutoMargin ? layout.top : layout.top - layout.marginTop,
    zeroMargins: hasAutoMargin,
    width: hasRelativeWidth && layout.cssWidth > 0 ? layout.cssWidth : null,
    height: hasRelativeHeight && layout.cssHeight > 0 ? layout.cssHeight : null,
    autoWidth: isWidthAuto && !hasRelativeWidth,
  };
}
function restoreUngroupedLayout(
  model: LayoutModel,
  tid: number,
  layout: GroupLayoutCapture,
  rect: UngroupedElementRect,
  offsetX: number,
  offsetY: number,
): void {
  layout.position === "flow"
    ? model.setStyleProperty(tid, "position", "absolute")
    : (layout.lostPosition ||
        !model.hasAuthoredStyle(tid, "position")) &&
      model.setStyleProperty(tid, "position", layout.position);
  layout.opaque &&
    !model.hasAuthoredStyle(tid, "width") &&
    !model.hasAuthoredStyle(tid, "height") &&
    (rect.width === null &&
      layout.cssWidth > 0 &&
      model.setStyleProperty(
        tid,
        "width",
        String(layout.cssWidth) + "px",
      ),
    rect.height === null &&
      layout.cssHeight > 0 &&
      model.setStyleProperty(
        tid,
        "height",
        String(layout.cssHeight) + "px",
      ));
  layout.lostBoxSizing !== "" &&
    model.setStyleProperty(tid, "box-sizing", layout.lostBoxSizing);
  for (let [property, propertyValue] of layoutCarryStyle(layout))
    model.inlineStyleValue(tid, property) === "" &&
      model.setStyleProperty(tid, property, propertyValue);
  if (rect.zeroMargins) {
    for (let property of marginProperties)
      model.setStyleProperty(tid, property, null);
    model.setStyleProperty(tid, "margin", "0px");
  }
  rect.width !== null &&
    model.setStyleProperty(tid, "width", String(rect.width) + "px");
  rect.height !== null &&
    model.setStyleProperty(tid, "height", String(rect.height) + "px");
  let hadInsetShorthand = false;
  for (let property of insetShorthandProperties)
    model.inlineStyleValue(tid, property) &&
      (model.setStyleProperty(tid, property, null), (hadInsetShorthand = true));
  model.setStyleProperty(
    tid,
    "left",
    toPx(rect.left - offsetX),
  );
  model.setStyleProperty(
    tid,
    "top",
    toPx(rect.top - offsetY),
  );
  resetPositioningProperty(
    model,
    tid,
    "right",
    layout.rendered ? layout.rendered.right : null,
    hadInsetShorthand,
  );
  resetPositioningProperty(
    model,
    tid,
    "bottom",
    layout.rendered ? layout.rendered.bottom : null,
    hadInsetShorthand,
  );
}
function groupModelElements(
  model: LayoutModel,
  tids: number[],
  layouts: GroupLayoutCapture[],
): Element | null {
  let elements = tids
    .map((tid: number): Element | null => model.element(tid))
    .filter((element): element is Element => element !== null);
  if (
    elements.length === 0 ||
    elements.length !== layouts.length ||
    layouts.some((layout: GroupLayoutCapture): boolean => layout.position === "fixed")
  )
    return null;
  let parentNode: Node | null = elements[0].parentNode;
  // 运行时保证：循环条件里的 parentNode 判断保证闭包只在有父节点时读取它。
  for (
    ;
    parentNode &&
    !elements.every((element: Element): boolean => parentNode!.contains(element));

  )
    parentNode = parentNode.parentNode;
  let lastElement: Node = elements[elements.length - 1];
  for (
    ;
    parentNode && lastElement.parentNode && lastElement.parentNode !== parentNode;

  )
    lastElement = lastElement.parentNode;
  let nextSibling: ChildNode | null = lastElement.nextSibling,
    placed = layouts.map(
      (layout: GroupLayoutCapture, index: number): { b: GroupLayoutCapture; p: UngroupedElementRect } => ({
        b: layout,
        p: ungroupedElementRect(model, tids[index], layout),
      }),
    ),
    groupLeft = Math.floor(
      Math.min(...placed.map((entry): number => entry.b.left)),
    ),
    groupTop = Math.floor(
      Math.min(...placed.map((entry): number => entry.b.top)),
    ),
    farEdge = (entry: { b: GroupLayoutCapture; p: UngroupedElementRect }, axis: string): number =>
      axis === "x"
        ? Math.round(entry.p.left - groupLeft) +
          entry.b.width +
          (entry.p.zeroMargins
            ? 0
            : entry.b.marginLeft +
              (entry.p.autoWidth ? Math.max(0, entry.b.marginRight) : 0))
        : Math.round(entry.p.top - groupTop) +
          entry.b.height +
          (entry.p.zeroMargins ? 0 : entry.b.marginTop),
    groupWidth = Math.ceil(
      Math.max(
        ...placed.map((entry): number => farEdge(entry, "x")),
      ),
    ),
    groupHeight = Math.ceil(
      Math.max(
        ...placed.map((entry): number => farEdge(entry, "y")),
      ),
    ),
    maxZIndex = Math.max(
      0,
      ...layouts.map((layout: GroupLayoutCapture): number => layout.zIndex),
    ),
    zIndexStyle: string =
      maxZIndex > 0
        ? "; z-index: " + String(maxZIndex)
        : layouts.some((layout: GroupLayoutCapture): boolean => layout.localZ)
          ? "; z-index: 0"
          : "",
    groupElement = model.wrapElements(
      [...tids],
      '<div data-dc-group style="box-sizing: border-box; position: absolute; margin: 0px; left: ' +
        toPx(groupLeft) +
        "; top: " +
        toPx(groupTop) +
        "; width: " +
        toPx(groupWidth) +
        "; height: " +
        toPx(groupHeight) +
        zIndexStyle +
        '"></div>',
    );
  return groupElement
    ? (parentNode &&
        groupElement.parentNode === parentNode &&
        nextSibling !== groupElement &&
        parentNode.insertBefore(groupElement, nextSibling),
      tids.forEach((tid: number, index: number): void => {
        restoreUngroupedLayout(
          model,
          tid,
          placed[index].b,
          placed[index].p,
          groupLeft,
          groupTop,
        );
        freezeTextStyleForLayout(model, tid, placed[index].b);
      }),
      groupElement)
    : null;
}
export {
  commonSelectedAncestor,
  freezeTextStyleForLayout,
  groupModelElements,
  inspectGroupLayout,
  layoutCarryStyle,
  finiteOrNull as LayoutGroupingAbs,
  toPx as LayoutGroupingHandler,
  insetShorthandProperties as LayoutGroupingInsetInlineInsetBlockInsetInlineStartValues,
  marginProperties as LayoutGroupingMarginTopMarginRightMarginBottomValues,
  normalizeGroupedLayoutConstraints,
  normalizeGroupLayoutCapture,
  resetPositioningProperty,
  restoreUngroupedLayout,
  ungroupedElementRect,
};
