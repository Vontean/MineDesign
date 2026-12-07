/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import type { PreviewHandle, Point, Rectangle } from "../../contracts/geometry";
import type { CommentArea } from "../../contracts/comment-anchor";
import type {
  PickerCommentAnchor,
  PickerCoverage,
  PickerCoveredElement,
  PickerDropItem,
  PickerDragModifiers,
  PickerEditResult,
  PickerElementTarget,
  PickerGestureSource,
  PickerInspection,
  PickerInspectFlags,
  PickerMoveEndResult,
  PickerPickResult,
  PickerRawAnchor,
  PickerRawCoverage,
  PickerRawElement,
  PickerRawPeerRect,
  PickerRawPick,
  PickerRawRect,
  PickerRectQuery,
  PickerTemplateRef,
  PickerTextTarget,
} from "../../contracts/picker-bridge";
import { PickerHiddenTagsPattern } from "./hidden-tags";
import { buildPickerRuntimeScript } from "./runtime-script";

var PickerBridgePattern: RegExp;
const PickerBridgeHandler = (numericValue?: number | null): string =>
  numericValue != null && Number.isFinite(numericValue) ? String(numericValue) : "null";
const PickerBridgeStringify = (modifiers: PickerDragModifiers): string =>
  JSON.stringify({
    alt: modifiers.alt === true,
    ctrl: modifiers.ctrl === true,
    meta: modifiers.meta === true,
    shift: modifiers.shift === true,
  });
var PickerBridgeJoin: (
  id: string | undefined,
  tid: number | null | undefined,
  clientX: number | null | undefined,
  clientY: number | null | undefined,
  modifiers: PickerDragModifiers,
) => string;
const PickerBridgeLimit = 500;
const PickerBridgeTagPattern = /^[a-z][a-z0-9-]{0,30}$/;
const PickerBridgeConstant = 120;
const PickerBridgeFingerprintPattern = /^x[0-9a-z]{7}$/;
const PickerBridgeBoldItalicUnderlineSet = new Set([
  "bold",
  "italic",
  "underline",
  "ul",
  "ol",
  "link",
]);
const PickerBridgeLabel = "window.__dcEditorPicker&&window.__dcEditorPicker.afterPush&&window.__dcEditorPicker.afterPush()";
const PickerBridgeInspectTimeoutMs = 4e3;
function isPickerInstalled(webContents: PreviewHandle): Promise<boolean> {
  return webContents.executeJavaScript("!!window.__dcEditorPicker", 5e3).then(
    (result: unknown): boolean => result === true,
    (): boolean => false,
  );
}
function installPicker(webContents: PreviewHandle, theme?: string): void {
  webContents.executeJavaScriptUnchecked(buildPickerRuntimeScript());
  theme && setPickerTheme(webContents, theme);
}
function setPickerTheme(webContents: PreviewHandle, theme?: string): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setAppTheme && window.__dcEditorPicker.setAppTheme(${JSON.stringify(theme)})`,
  );
}
function enablePicker(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.enable()",
  );
}
function disablePicker(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.disable()",
  );
}
function enablePickerPanZoom(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.enablePanZoomOnly()",
  );
}
function setPickerInteractive(webContents: PreviewHandle, mode?: string | boolean | null): void {
  let value: string =
    mode === "scroll" || mode === "play"
      ? "'" + mode + "'"
      : mode
        ? "true"
        : "false";
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setHostPanZoom && window.__dcEditorPicker.setHostPanZoom(${value})`,
  );
}
function setPickerHostScale(webContents: PreviewHandle, scale?: number): void {
  let value: number = Number(scale);
  !isFinite(value) ||
    value <= 0 ||
    webContents.executeJavaScriptUnchecked(
      `window.__dcEditorPicker && window.__dcEditorPicker.setHostScale && window.__dcEditorPicker.setHostScale(${value})`,
    );
}
function resizePickerSelection(webContents: PreviewHandle, resizeOptions?: unknown): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.resizeWith && window.__dcEditorPicker.resizeWith(${JSON.stringify(resizeOptions)})`,
  );
}
function pickerGesturePhase(
  // 调用方 artboard-pointer-gestures.ts 传入了可能为 null 的预览句柄（见汇报）；无法与 PreviewHandle 同时成立，此参数暂不标注具体类型。
  webContents: Dynamic,
  source: PickerGestureSource,
): void {
  let callback = (numericValue?: number): string =>
      String(Number.isFinite(numericValue) ? numericValue : 0),
    value: string =
      source.phase === "start"
        ? (source.kind === "endpoint"
            ? source.which === 1
              ? "1"
              : "0"
            : JSON.stringify(
                source.kind === "resize" ? source.dir : source.corner,
              )) +
          "," +
          callback(source.x) +
          "," +
          callback(source.y)
        : source.phase === "move"
          ? callback(source.x) +
            "," +
            callback(source.y) +
            (source.shift ? ",true" : ",false")
          : source.commit
            ? "true"
            : "false",
    methodName: string =
      source.kind + source.phase[0].toUpperCase() + source.phase.slice(1);
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.${methodName} && window.__dcEditorPicker.${methodName}(${value})`,
  );
}
function pickerPenPreview(
  webContents: PreviewHandle,
  // 调用方 artboard-frame.tsx 把 point、penOptions 标成 unknown 后传入（见汇报）；函数体要求 token 是数值，此处暂不标注具体类型。
  token: Dynamic,
  items: Dynamic,
): void {
  (items !== null && items.length > 1e5) ||
    webContents.executeJavaScriptUnchecked(
      `window.__dcEditorPicker && window.__dcEditorPicker.penPreview && window.__dcEditorPicker.penPreview(${String(Math.trunc(token))},${items === null ? "null" : JSON.stringify(items)})`,
    );
}
function pickerVectorPreview(
  webContents: PreviewHandle,
  // 调用方 artboard-frame.tsx 把 point、penOptions、gestureContext 标成 unknown 后传入（见汇报）；函数体要求数值 token 与矩形，此处暂不标注具体类型。
  token: Dynamic,
  bounds: Dynamic,
  items: Dynamic,
): void {
  if (items.length > 1e5) return;
  let callback = (numericValue: number): string =>
    String(Number.isFinite(numericValue) ? Math.round(numericValue * 100) / 100 : 0);
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.penCommit && window.__dcEditorPicker.penCommit(${String(Math.trunc(token))},${callback(bounds.x)},${callback(bounds.y)},${callback(bounds.w)},${callback(bounds.h)},${JSON.stringify(items)})`,
  );
}
function pickerContextMenuAt(
  webContents: PreviewHandle,
  clientX: number,
  clientY: number,
): void {
  let callback = (numericValue?: number): string =>
    String(Number.isFinite(numericValue) ? numericValue : 0);
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.contextMenuAt && window.__dcEditorPicker.contextMenuAt(" +
      callback(clientX) +
      "," +
      callback(clientY) +
      ")",
  );
}
function pickerContextMenuBySelection(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.contextMenuBySelection && window.__dcEditorPicker.contextMenuBySelection()",
  );
}
function pickerDragModifiers(
  webContents: PreviewHandle,
  altKey?: boolean,
  ctrlKey?: boolean,
  metaKey?: boolean,
): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.dragModifiers && window.__dcEditorPicker.dragModifiers(" +
      [altKey, ctrlKey, metaKey]
        .map((isHeld?: boolean): string => String(isHeld === true))
        .join(",") +
      ")",
  );
}
function cancelPickerDrag(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.cancelDrag && window.__dcEditorPicker.cancelDrag()",
  );
}
function cancelPickerBox(webContents: PreviewHandle, gestureToken: string): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.cancelBox && window.__dcEditorPicker.cancelBox(${JSON.stringify(gestureToken)})`,
  );
}
function armPickerByClick(
  webContents: PreviewHandle,
  armedTool: string,
  armedOptions: unknown,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.armedByClick && window.__dcEditorPicker.armedByClick(${JSON.stringify(armedTool)},${JSON.stringify(armedOptions)})`,
  );
}
function finishExitedPickerDrag(
  webContents: PreviewHandle,
  mode: string,
  dragId: string,
  shouldCommit?: boolean,
): void {
  if (!/^[0-9a-f]{16}$/.test(dragId)) return;
  let methodName: string =
    mode === "exit"
      ? "exitDrag"
      : mode === "finish"
        ? "finishExitedDrag"
        : "abortDrag";
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker." +
      methodName +
      " && window.__dcEditorPicker." +
      methodName +
      "('" +
      dragId +
      "'," +
      (shouldCommit ? "true" : "false") +
      ")",
  );
}
async function beginPickerMove(
  webContents: PreviewHandle,
  moveId: string,
  tid: number,
  clientX: number | null | undefined,
  clientY: number | null | undefined,
  modifiers: PickerDragModifiers,
): Promise<unknown> {
  if (
    !PickerBridgePattern.test(moveId) ||
    !Number.isInteger(tid) ||
    tid < 0
  )
    return null;
  try {
    return await webContents.executeJavaScript(
      "window.__dcEditorPicker && window.__dcEditorPicker.moveStart ? window.__dcEditorPicker.moveStart(" +
        PickerBridgeJoin(moveId, tid, clientX, clientY, modifiers) +
        ") : null",
      4e3,
    );
  } catch {
    return null;
  }
}
function updatePickerMove(
  webContents: PreviewHandle,
  moveId: string,
  clientX: number,
  clientY: number,
  modifiers: PickerDragModifiers,
): void {
  PickerBridgePattern.test(moveId) &&
    webContents.executeJavaScriptUnchecked(
      "window.__dcEditorPicker && window.__dcEditorPicker.moveMove && window.__dcEditorPicker.moveMove(" +
        PickerBridgeJoin(moveId, null, clientX, clientY, modifiers) +
        ")",
    );
}
async function finishPickerMove(
  webContents: PreviewHandle,
  moveId: string,
  clientX: number,
  clientY: number,
  modifiers: PickerDragModifiers,
): Promise<PickerMoveEndResult | null> {
  if (!PickerBridgePattern.test(moveId)) return null;
  try {
    // 注入脚本 moveEnd 返回 PickerMoveEndResult 或 null；plan 由调用方解析。
    return (await webContents.executeJavaScript(
      "window.__dcEditorPicker && window.__dcEditorPicker.moveEnd ? window.__dcEditorPicker.moveEnd(" +
        PickerBridgeJoin(moveId, null, clientX, clientY, modifiers) +
        ") : null",
      4e3,
    )) as PickerMoveEndResult | null;
  } catch {
    return null;
  }
}
function cancelPickerMove(webContents: PreviewHandle, moveId: string): void {
  PickerBridgePattern.test(moveId) &&
    webContents.executeJavaScriptUnchecked(
      "window.__dcEditorPicker && window.__dcEditorPicker.moveCancel && window.__dcEditorPicker.moveCancel('" +
        moveId +
        "')",
    );
}
function pickerMoveHold(
  webContents: PreviewHandle,
  // 调用方 artboard-picker-move.ts 把 SessionSelection 对象当作 moveId 传入（见汇报）；无法与 string 同时成立，此参数暂不标注具体类型。
  moveId: Dynamic,
  action?: string,
): Promise<boolean> {
  return !PickerBridgePattern.test(moveId) ||
    (action !== "open" && action !== "close")
    ? Promise.resolve(false)
    : webContents
        .executeJavaScript(
          "window.__dcEditorPicker && window.__dcEditorPicker.moveHost ? window.__dcEditorPicker.moveHost('" +
            moveId +
            "', '" +
            action +
            "') : false",
          1e4,
        )
        .then(
          (item: unknown): boolean => item === true,
          (): boolean => false,
        );
}
function exitPickerMove(webContents: PreviewHandle, moveId: string): void {
  PickerBridgePattern.test(moveId) &&
    webContents.executeJavaScriptUnchecked(
      "window.__dcEditorPicker && window.__dcEditorPicker.moveExit && window.__dcEditorPicker.moveExit('" +
        moveId +
        "')",
    );
}
function returnPickerMove(webContents: PreviewHandle, moveId: string): void {
  PickerBridgePattern.test(moveId) &&
    webContents.executeJavaScriptUnchecked(
      "window.__dcEditorPicker && window.__dcEditorPicker.moveReturn && window.__dcEditorPicker.moveReturn('" +
        moveId +
        "')",
    );
}
function touchPickerMove(webContents: PreviewHandle, moveId: string): void {
  PickerBridgePattern.test(moveId) &&
    webContents.executeJavaScriptUnchecked(
      "window.__dcEditorPicker && window.__dcEditorPicker.moveTouch && window.__dcEditorPicker.moveTouch('" +
        moveId +
        "')",
    );
}
async function planPickerDrop(
  webContents: PreviewHandle,
  // 调用方 artboard-picker-move.ts 把 SessionSelection 对象当作 moveId 传入（见汇报）；无法与 string 同时成立，此参数暂不标注具体类型。
  moveId: Dynamic,
  clientX: number,
  clientY: number,
  dragItems: PickerDropItem[],
  flowMode?: string,
): Promise<unknown> {
  if (
    !PickerBridgePattern.test(moveId) ||
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY)
  )
    return null;
  let sanitizedItems: PickerDropItem[] = dragItems
    .filter(
      (item: PickerDropItem): boolean =>
        Number.isInteger(item.tid) &&
        /^[a-z][a-z0-9-]{0,63}$/.test(item.tag) &&
        [item.w, item.h, item.dx, item.dy].every(Number.isFinite),
    )
    .map(
      (item: PickerDropItem): PickerDropItem => ({
        tid: item.tid,
        tag: item.tag,
        w: item.w,
        h: item.h,
        dx: item.dx,
        dy: item.dy,
      }),
    );
  if (sanitizedItems.length === 0) return null;
  try {
    return await webContents.executeJavaScript(
      "window.__dcEditorPicker && window.__dcEditorPicker.dropPlanAt ? window.__dcEditorPicker.dropPlanAt('" +
        moveId +
        "'," +
        JSON.stringify(clientX) +
        "," +
        JSON.stringify(clientY) +
        "," +
        JSON.stringify(sanitizedItems) +
        "," +
        JSON.stringify(flowMode === "keep" ? "keep" : "flow") +
        ") : null",
      1500,
    );
  } catch {
    return null;
  }
}
function clearPickerDropPlan(
  webContents: PreviewHandle,
  moveId: string,
  isFinal: boolean = false,
): void {
  PickerBridgePattern.test(moveId) &&
    webContents.executeJavaScriptUnchecked(
      "window.__dcEditorPicker && window.__dcEditorPicker.dropPlanClear && window.__dcEditorPicker.dropPlanClear('" +
        moveId +
        "'," +
        (isFinal ? "true" : "false") +
        ")",
    );
}
function settlePickerMove(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.moveSettle && window.__dcEditorPicker.moveSettle()",
  );
}
function repostPickerChrome(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.repostChrome && window.__dcEditorPicker.repostChrome()",
  );
}
function setPickerPanZoomArmed(webContents: PreviewHandle, isArmed?: boolean): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setPanZoomArmed(${isArmed ? "true" : "false"})`,
  );
}
function setPickerReadOnly(webContents: PreviewHandle, isReadOnly?: boolean): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setReadOnly && window.__dcEditorPicker.setReadOnly(${isReadOnly ? "true" : "false"})`,
  );
}
function setPickerMeasure(webContents: PreviewHandle, isEnabled?: boolean): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setMeasure && window.__dcEditorPicker.setMeasure(${isEnabled ? "true" : "false"})`,
  );
}
// 调用方 artboard-frame.tsx 把返回值直接交给 measureKey(ChromeMeasure)，不接受 null；无法与 ChromeMeasure|null 同时成立，返回值暂不标注具体类型。
async function remeasurePickerSpacing(
  webContents: PreviewHandle,
  pair?: [number, number | null],
): Promise<Dynamic> {
  if (!webContents || !pair) return null;
  try {
    return await webContents.executeJavaScript(
      `window.__dcEditorPicker && window.__dcEditorPicker.remeasure ? window.__dcEditorPicker.remeasure(${JSON.stringify(pair)}) : null`,
    );
  } catch {
    return null;
  }
}
function setPickerDeepSelection(webContents: PreviewHandle, isDeep?: boolean): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setDeep && window.__dcEditorPicker.setDeep(${isDeep ? "true" : "false"})`,
  );
}
function setPickerRingsOnly(webContents: PreviewHandle, isEnabled?: boolean): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.${isEnabled ? "enableRingsOnly" : "disableRingsOnly"} && window.__dcEditorPicker.${isEnabled ? "enableRingsOnly" : "disableRingsOnly"}()`,
  );
}
function setPickerHiddenTags(webContents: PreviewHandle, tagNames: string[]): void {
  let value: string = JSON.stringify(
    tagNames
      .filter(
        (tagName: string): boolean =>
          PickerHiddenTagsPattern.test(tagName),
      )
      .slice(0, 32),
  );
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setBusyDrops && window.__dcEditorPicker.setBusyDrops(${value})`,
  );
}
async function pickAtPoint(
  webContents: PreviewHandle,
  clientX: number,
  clientY: number,
  mode: string = "plain",
  templateTids: number[] = [],
  textTids: number[] = [],
): Promise<PickerPickResult | null> {
  try {
    // 注入脚本 pickAt 返回该形状的对象或 null；各字段在下面逐项校验。
    let rawResult = (await webContents.executeJavaScript(
      `window.__dcEditorPicker && window.__dcEditorPicker.pickAt ? window.__dcEditorPicker.pickAt(${JSON.stringify(clientX)},${JSON.stringify(clientY)},${JSON.stringify(mode)},${JSON.stringify(templateTids.filter((tid: number): boolean => Number.isInteger(tid)))},${JSON.stringify(textTids.filter((tid: number): boolean => Number.isInteger(tid)))}) : null`,
      4e3,
    )) as PickerRawPick | null;
    if (rawResult == null || typeof rawResult != "object") return null;
    if (rawResult.empty === true)
      return {
        empty: true,
      };
    let callback = (numericValue?: unknown): number | null =>
        typeof numericValue == "number" &&
        Number.isFinite(numericValue) &&
        Math.abs(numericValue) < 1e6
          ? numericValue
          : null,
      sanitizePickedElement = (picked: PickerRawElement | null | undefined): PickerElementTarget | null => {
        if (picked == null || typeof picked != "object") return null;
        let tid: number = Number(picked.tid);
        if (
          !Number.isInteger(tid) ||
          tid < 0 ||
          tid > 1e6 ||
          typeof picked.tag != "string" ||
          !/^[a-z][a-z0-9-]{0,63}$/.test(picked.tag)
        )
          return null;
        let x = callback(picked.rect?.x),
          y = callback(picked.rect?.y),
          width = callback(picked.rect?.w),
          height = callback(picked.rect?.h);
        return {
          tid: tid,
          tag: picked.tag,
          rect:
            x != null &&
            y != null &&
            width != null &&
            height != null
              ? {
                  x: x,
                  y: y,
                  w: width,
                  h: height,
                }
              : null,
        };
      },
      pickedElement = sanitizePickedElement(rawResult);
    if (!pickedElement) return null;
    let textElement = sanitizePickedElement(rawResult.text),
      textTarget: PickerTextTarget | null =
        textElement && textElement.rect
          ? {
              tid: textElement.tid,
              tag: textElement.tag,
              rect: textElement.rect,
            }
          : null;
    return {
      tid: pickedElement.tid,
      tag: pickedElement.tag,
      rect: pickedElement.rect ?? {
        x: 0,
        y: 0,
        w: 0,
        h: 0,
      },
      root: rawResult.root === true,
      page: rawResult.root === true && rawResult.page === true,
      text: textTarget,
    };
  } catch {
    return null;
  }
}
async function pickInBox(
  webContents: PreviewHandle,
  box: CommentArea,
  rootName?: string | null,
): Promise<PickerTemplateRef[] | null> {
  try {
    let value: string = [box.x0, box.y0, box.x1, box.y1]
        .map((coordinate: number): string => JSON.stringify(Number(coordinate)))
        .join(","),
      rawResults = await webContents.executeJavaScript(
        `window.__dcEditorPicker && window.__dcEditorPicker.pickIn ? window.__dcEditorPicker.pickIn(${value},${JSON.stringify(rootName)}) : []`,
        4e3,
      );
    if (!Array.isArray(rawResults)) return null;
    let items: PickerTemplateRef[] = [];
    // 注入脚本 pickIn 返回数组；每个条目在下面逐项校验 tid 与 tag。
    for (let entry of rawResults.slice(0, 512) as PickerRawElement[]) {
      if (entry == null || typeof entry != "object") continue;
      let tid: number = Number(entry.tid),
        tag = entry.tag;
      !Number.isInteger(tid) ||
        tid < 0 ||
        tid > 1e6 ||
        typeof tag != "string" ||
        !/^[a-z][a-z0-9-]{0,63}$/.test(tag) ||
        items.push({
          tid: tid,
          tag: tag,
        });
    }
    return items;
  } catch {
    return null;
  }
}
function normalizePickerRect(rect?: unknown): Rectangle | null {
  // 预览回报的矩形字段未受信，下面逐项校验数值。
  let value = rect as PickerRawRect | null | undefined;
  if (!value || typeof value != "object") return null;
  let callback = (numericValue?: unknown): number | null =>
      typeof numericValue == "number" &&
      Number.isFinite(numericValue) &&
      Math.abs(numericValue) < 1e6
        ? numericValue
        : null,
    x = callback(value.x),
    y = callback(value.y),
    width = callback(value.w),
    height = callback(value.h);
  return x != null &&
    y != null &&
    width != null &&
    height != null &&
    width >= 0 &&
    height >= 0
    ? {
        x: x,
        y: y,
        w: width,
        h: height,
      }
    : null;
}
function normalizeCommentAnchor(anchor: unknown): PickerCommentAnchor | null {
  // 预览回报的锚点字段未受信，下面逐项校验类型后再生成本模块的锚点。
  let value = anchor as PickerRawAnchor | null | undefined;
  if (!value || typeof value != "object") return null;
  let path: string | null | undefined =
    typeof value.path == "string" &&
    value.path !== "" &&
    value.path.length <= PickerBridgeLimit
      ? value.path
      : value.path == null
        ? null
        : undefined;
  if (path === undefined) return null;
  let rect = normalizePickerRect(value.rect);
  if (!rect) return null;
  let callback = (fraction?: unknown): number =>
      typeof fraction == "number" && Number.isFinite(fraction)
        ? Math.min(1, Math.max(0, fraction))
        : 0.5,
    tid: number | null =
      typeof value.tid == "number" &&
      Number.isInteger(value.tid) &&
      value.tid >= 0 &&
      value.tid < 1e6
        ? value.tid
        : null,
    tag: string | null =
      typeof value.tag == "string" && PickerBridgeTagPattern.test(value.tag)
        ? value.tag
        : null,
    text: string | null =
      (typeof value.text == "string" &&
        value.text
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, PickerBridgeConstant)) ||
      null,
    fingerprint: string | null =
      tid != null &&
      typeof value.fp == "string" &&
      PickerBridgeFingerprintPattern.test(value.fp)
        ? value.fp
        : null;
  return {
    path: path,
    tid: tid,
    fp: fingerprint,
    rect: rect,
    fx: callback(value.fx),
    fy: callback(value.fy),
    tag: tag,
    text: text,
    page: normalizePickerRect(value.page),
  };
}
async function pickerCommentAt(
  webContents: PreviewHandle,
  clientX: number,
  clientY: number,
  timeoutMs: number = 3e3,
): Promise<PickerCommentAnchor | null> {
  try {
    return normalizeCommentAnchor(
      await webContents.executeJavaScript(
        `window.__dcEditorPicker && window.__dcEditorPicker.commentAt ? window.__dcEditorPicker.commentAt(${JSON.stringify(clientX)},${JSON.stringify(clientY)}) : null`,
        timeoutMs,
      ),
    );
  } catch {
    return null;
  }
}
async function pickerCommentIn(
  webContents: PreviewHandle,
  left: number,
  top: number,
  right: number,
  bottom: number,
  timeoutMs: number = 3e3,
): Promise<PickerCoverage | null> {
  try {
    // 注入脚本 commentIn 返回该形状的对象或 null；covered 条目逐项校验。
    let rawResult = (await webContents.executeJavaScript(
      `window.__dcEditorPicker && window.__dcEditorPicker.commentIn ? window.__dcEditorPicker.commentIn(${JSON.stringify(left)},${JSON.stringify(top)},${JSON.stringify(right)},${JSON.stringify(bottom)}) : null`,
      timeoutMs,
    )) as PickerRawCoverage | null;
    if (!rawResult || typeof rawResult != "object") return null;
    let items: PickerCoveredElement[] = [];
    if (Array.isArray(rawResult.covered))
      // 注入脚本 commentIn 的 covered 是数组；每个条目在下面逐项校验。
      for (let coveredEntry of rawResult.covered.slice(0, 16) as PickerRawElement[]) {
        let rect = normalizePickerRect(coveredEntry?.rect),
          tid: number | null =
            typeof coveredEntry?.tid == "number" &&
            Number.isInteger(coveredEntry.tid) &&
            coveredEntry.tid >= 0 &&
            coveredEntry.tid < 1e6
              ? coveredEntry.tid
              : null,
          tag: string | null =
            typeof coveredEntry?.tag == "string" &&
            PickerBridgeTagPattern.test(coveredEntry.tag)
              ? coveredEntry.tag
              : null;
        rect &&
          tid != null &&
          tag != null &&
          items.push({
            tid: tid,
            tag: tag,
            rect: rect,
          });
      }
    let total: number =
      typeof rawResult.total == "number" && Number.isInteger(rawResult.total)
        ? Math.max(items.length, Math.min(1e4, rawResult.total))
        : items.length;
    return {
      enclosing:
        rawResult.enclosing == null
          ? null
          : normalizeCommentAnchor(rawResult.enclosing),
      covered: items,
      total: total,
    };
  } catch {
    return null;
  }
}
async function pickerCommentFor(
  webContents: PreviewHandle,
  tid: number,
  rootName?: string | null,
): Promise<PickerCommentAnchor | null> {
  try {
    return normalizeCommentAnchor(
      await webContents.executeJavaScript(
        `window.__dcEditorPicker && window.__dcEditorPicker.commentFor ? window.__dcEditorPicker.commentFor(${JSON.stringify(tid)},${JSON.stringify(rootName)}) : null`,
        4e3,
      ),
    );
  } catch {
    return null;
  }
}
async function pickerCommentRects(
  webContents: PreviewHandle,
  anchors: PickerRectQuery[],
): Promise<(Rectangle | null)[] | null> {
  try {
    let value: unknown = await webContents.executeJavaScript(
      `window.__dcEditorPicker && window.__dcEditorPicker.commentRects ? window.__dcEditorPicker.commentRects(${JSON.stringify(anchors.slice(0, 256))}) : null`,
      3e3,
    );
    return Array.isArray(value)
      ? anchors.map(
          (anchor: PickerRectQuery, index: number): Rectangle | null =>
            normalizePickerRect(value[index]),
        )
      : null;
  } catch {
    return null;
  }
}
async function pickerPeerRects(
  webContents: PreviewHandle,
  tids: number[],
  isActiveFile: boolean = false,
): Promise<Rectangle[][] | null> {
  let value: number[] = tids.slice(0, 64);
  try {
    let rawRects = await webContents.executeJavaScript(
      `window.__dcEditorPicker && window.__dcEditorPicker.peerRects ? window.__dcEditorPicker.peerRects(${JSON.stringify(value)}, ${isActiveFile ? "true" : "false"}) : null`,
      3e3,
    );
    if (!Array.isArray(rawRects)) return null;
    let rectsByTid: Rectangle[][] = value.map((): Rectangle[] => []);
    // 注入脚本 peerRects 返回数组；每个条目在下面按 i 与矩形字段校验。
    for (let entry of rawRects.slice(0, 256) as PickerRawPeerRect[]) {
      let tidIndex: number = typeof entry?.i == "number" ? entry.i : -1,
        rect = normalizePickerRect(entry);
      rect &&
        Number.isInteger(tidIndex) &&
        tidIndex >= 0 &&
        tidIndex < rectsByTid.length &&
        rectsByTid[tidIndex].push(rect);
    }
    return rectsByTid;
  } catch {
    return null;
  }
}
function repaintPickerSelection(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.repaintSelected && window.__dcEditorPicker.repaintSelected()",
  );
}
function setPickerSelection(
  // 调用方 link-edit.ts、property-edits.ts、text-edit.tsx 把 getPreviewFrame 的 HTMLIFrameElement 标注传进来（见汇报）；无法与 PreviewHandle 同时成立，此参数暂不标注具体类型。
  webContents: Dynamic,
  tids?: number[] | null,
  rootName?: string | null,
  anchorTid?: number | string | null,
  sessionEpoch?: number,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.select(${JSON.stringify(tids)},${JSON.stringify(rootName)},${JSON.stringify(anchorTid ?? null)},${Number.isSafeInteger(sessionEpoch) ? String(sessionEpoch) : "null"})`,
  );
}
function pickerHoverAt(
  webContents: PreviewHandle,
  point?: Point | null,
  templateTids: number[] = [],
  isPassthrough: boolean = false,
  textTids: number[] = [],
): void {
  webContents.executeJavaScriptUnchecked(
    point
      ? `window.__dcEditorPicker && window.__dcEditorPicker.hoverAt && window.__dcEditorPicker.hoverAt(${Number(point.x)},${Number(point.y)},${JSON.stringify(templateTids.filter((tid: number): boolean => Number.isInteger(tid)))},${isPassthrough ? "true" : "false"},${JSON.stringify(textTids.filter((tid: number): boolean => Number.isInteger(tid)))})`
      : "window.__dcEditorPicker && window.__dcEditorPicker.hover(null,null)",
  );
}
function pickerHover(
  webContents: PreviewHandle,
  tid?: number | null,
  rootName?: string | null,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.hover(${JSON.stringify(tid)},${JSON.stringify(rootName)})`,
  );
}
function setPickerDirectiveMap(
  webContents: PreviewHandle,
  directiveMap: unknown,
  rootName?: string | null,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setDirectiveMap && window.__dcEditorPicker.setDirectiveMap(${JSON.stringify(directiveMap)},${JSON.stringify(rootName)})`,
  );
}
function formatPickerText(
  webContents: PreviewHandle,
  format: string,
  textValue?: number,
): void {
  PickerBridgeBoldItalicUnderlineSet.has(format) &&
    ((textValue !== undefined && !Number.isInteger(textValue)) ||
      webContents.executeJavaScriptUnchecked(
        `window.__dcEditorPicker && window.__dcEditorPicker.format && window.__dcEditorPicker.format(${JSON.stringify(format)}${textValue === undefined ? "" : "," + String(textValue)})`,
      ));
}
function setPickerTool(webContents: PreviewHandle, tool: string): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setTool(${JSON.stringify(tool === "vector" ? "select" : tool)}, ${tool === "vector" ? "true" : "false"})`,
  );
}
function setPickerOverlayHidden(webContents: PreviewHandle, isHidden?: boolean): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setOverlayHidden(${isHidden ? "true" : "false"})`,
  );
}
function patchPickerStyle(
  webContents: PreviewHandle,
  rootName: string | null,
  tids: (number | undefined)[],
  styles: unknown,
  styleOptions?: unknown,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.patchStyle(${JSON.stringify(rootName)},${JSON.stringify(tids)},${JSON.stringify(styles)},${JSON.stringify(styleOptions ?? null)})`,
  );
}
function holdPickerStyle(
  webContents: PreviewHandle,
  rootName: string | null,
  tids: number[],
  styles: unknown,
  styleOptions?: unknown,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.holdStyle && window.__dcEditorPicker.holdStyle(${JSON.stringify(rootName)},${JSON.stringify(tids)},${JSON.stringify(styles)},${JSON.stringify(styleOptions)})`,
  );
}
function unpatchPickerStyle(
  webContents: PreviewHandle,
  rootName: string | null,
  tids: number[],
  // 调用方 artboard-crop.ts 在这一位传的是样式令牌（注入脚本的 unpatchStyle(component, ids, token)），不是属性名数组。
  propNames?: unknown,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.unpatchStyle && window.__dcEditorPicker.unpatchStyle(${JSON.stringify(rootName)},${JSON.stringify(tids)},${JSON.stringify(propNames)})`,
  );
}
function setPickerScrubbing(webContents: PreviewHandle, isScrubbing?: boolean): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setScrubbing && window.__dcEditorPicker.setScrubbing(${isScrubbing ? "true" : "false"})`,
  );
}
function setPickerTextEditable(
  webContents: PreviewHandle,
  editables: unknown,
  rootName: string | null,
  textValues?: unknown,
  editState?: unknown,
  importTexts?: unknown,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.setTextEditable(${JSON.stringify(editables)},${JSON.stringify(rootName)},${JSON.stringify(textValues ?? [])},${JSON.stringify(editState ?? {})},${JSON.stringify(importTexts ?? [])})`,
  );
}
async function getPickerFirstTextFont(webContents: PreviewHandle): Promise<unknown> {
  try {
    return (
      (await webContents.executeJavaScript(
        "window.__dcEditorPicker && window.__dcEditorPicker.firstTextFont ? window.__dcEditorPicker.firstTextFont() : null",
        2e3,
      )) || null
    );
  } catch {
    return null;
  }
}
function startPickerTextEdit(
  webContents: PreviewHandle,
  // 调用方 artboard-picker-selection.ts 按 (name, tid) 顺序传入（见汇报）；无法与 number/string 同时成立，此参数暂不标注具体类型。
  tid: Dynamic,
  rootName: Dynamic,
  mode: string = "all",
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.startTextEdit(${JSON.stringify(tid)},${JSON.stringify(rootName)},${JSON.stringify(mode)})`,
  );
}
function beginPickerTextPlacing(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.textPlacing && window.__dcEditorPicker.textPlacing()",
  );
}
function notePickerTextInsert(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.noteTextInsert && window.__dcEditorPicker.noteTextInsert()",
  );
}
function startPickerInsertedTextEdit(
  webContents: PreviewHandle,
  tid?: number,
  rootName?: string | null,
  typedText?: unknown,
  // 调用方可能省略 untilTimestamp，而函数体直接 Math.round 它；无法与 number 同时成立，此参数暂不标注具体类型。
  untilTimestamp?: Dynamic,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.startInsertedTextEdit && window.__dcEditorPicker.startInsertedTextEdit(${JSON.stringify(tid)},${JSON.stringify(rootName)},${JSON.stringify(typedText)},${String(Math.round(untilTimestamp))})`,
  );
}
function pickerHeldTextKey(webContents: PreviewHandle, key?: unknown): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.heldTextKey && window.__dcEditorPicker.heldTextKey(${JSON.stringify(key)})`,
  );
}
function dropPickerInsertedTextEdit(
  webContents: PreviewHandle,
  shouldKeep?: boolean,
): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.dropInsertedTextEdit && window.__dcEditorPicker.dropInsertedTextEdit(${shouldKeep ? "true" : "false"})`,
  );
}
function repostPickerTextEditState(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.repostTextEditState && window.__dcEditorPicker.repostTextEditState()",
  );
}
function startPickerTextEditAt(
  webContents: PreviewHandle,
  clientX: number,
  clientY: number,
  tid?: number | null,
  rootName?: string | null,
): void {
  !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    webContents.executeJavaScriptUnchecked(
      `window.__dcEditorPicker && window.__dcEditorPicker.startTextEditAt && window.__dcEditorPicker.startTextEditAt(${String(clientX)},${String(clientY)},${JSON.stringify(tid)},${JSON.stringify(rootName)})`,
    );
}
function applyPickerLink(webContents: PreviewHandle, link?: string | null): void {
  webContents.executeJavaScriptUnchecked(
    `window.__dcEditorPicker && window.__dcEditorPicker.applyLink && window.__dcEditorPicker.applyLink(${JSON.stringify(link)})`,
  );
}
function clearPickerPart(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.clearPart && window.__dcEditorPicker.clearPart()",
  );
}
function dropPickerLeftCopy(webContents: PreviewHandle): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.dropLeftCopy && window.__dcEditorPicker.dropLeftCopy()",
  );
}
function cancelPickerLinkEdit(
  // 调用方 link-edit.ts 把 getPreviewFrame 的 HTMLIFrameElement 标注传进来（见汇报）；无法与 PreviewHandle 同时成立，此参数暂不标注具体类型。
  webContents: Dynamic,
): void {
  webContents.executeJavaScriptUnchecked(
    "window.__dcEditorPicker && window.__dcEditorPicker.cancelLinkEdit && window.__dcEditorPicker.cancelLinkEdit()",
  );
}
async function verifyPickerSelection(
  webContents: PreviewHandle,
  tids: number[],
  rootName: string | null,
  expectedState?: unknown,
): Promise<unknown> {
  try {
    return (
      (await webContents.executeJavaScript(
        `window.__dcEditorPicker ? window.__dcEditorPicker.verify(${JSON.stringify(tids)},${JSON.stringify(rootName)},${JSON.stringify(expectedState)}) : null`,
        4e3,
      )) ?? null
    );
  } catch {
    return null;
  }
}
async function finishPickerEdit(webContents: PreviewHandle): Promise<PickerEditResult | null> {
  try {
    let value: unknown = await webContents.executeJavaScript(
      "window.__dcEditorPicker && window.__dcEditorPicker.finishEdit ? window.__dcEditorPicker.finishEdit() : null",
      2e3,
    );
    // 注入脚本 finishEdit 返回 { tid, foreign } 或 null；下游按字段读取。
    return typeof value == "object" ? (value as PickerEditResult) : null;
  } catch {
    return null;
  }
}
async function inspectPickerSelection(
  webContents: PreviewHandle,
  tids: number | number[] | null | undefined,
  rootName: string | null | undefined,
  properties: string[],
  flags?: PickerInspectFlags,
): Promise<PickerInspection | null> {
  let inspectExpression: string = `window.__dcEditorPicker ? window.__dcEditorPicker.inspect(${JSON.stringify(tids)},${JSON.stringify(rootName)},${JSON.stringify(properties)},${flags?.srgb ? "true" : "false"},${flags?.unpinned ? "true" : "false"},${flags?.ground ? "true" : "false"},${flags?.pose ? "true" : "false"}) : null`,
    script: string = flags?.afterPaint
      ? `new Promise(function(r){var d=false,go=function(){if(!d){d=true;r(${inspectExpression})}};requestAnimationFrame(function(){requestAnimationFrame(go)});setTimeout(go,250)})`
      : inspectExpression;
  try {
    // 注入脚本 inspect 固定返回 PickerInspection 或 null；下游按字段读取。
    return (
      ((await webContents.executeJavaScript(script, PickerBridgeInspectTimeoutMs)) as PickerInspection | null) ?? null
    );
  } catch {
    return null;
  }
}
export {
  applyPickerLink,
  armPickerByClick,
  beginPickerMove,
  beginPickerTextPlacing,
  cancelPickerBox,
  cancelPickerDrag,
  cancelPickerLinkEdit,
  cancelPickerMove,
  clearPickerDropPlan,
  clearPickerPart,
  disablePicker,
  dropPickerInsertedTextEdit,
  dropPickerLeftCopy,
  enablePicker,
  enablePickerPanZoom,
  exitPickerMove,
  finishExitedPickerDrag,
  finishPickerEdit,
  finishPickerMove,
  formatPickerText,
  getPickerFirstTextFont,
  holdPickerStyle,
  inspectPickerSelection,
  installPicker,
  isPickerInstalled,
  normalizeCommentAnchor,
  normalizePickerRect,
  notePickerTextInsert,
  patchPickerStyle,
  pickAtPoint,
  PickerBridgeBoldItalicUnderlineSet,
  PickerBridgeConstant,
  PickerBridgeInspectTimeoutMs,
  PickerBridgeHandler,
  PickerBridgeJoin,
  PickerBridgeLabel,
  PickerBridgeLimit,
  PickerBridgePattern,
  PickerBridgeTagPattern,
  PickerBridgeFingerprintPattern,
  PickerBridgeStringify,
  pickerCommentAt,
  pickerCommentFor,
  pickerCommentIn,
  pickerCommentRects,
  pickerContextMenuAt,
  pickerContextMenuBySelection,
  pickerDragModifiers,
  pickerGesturePhase,
  pickerHeldTextKey,
  pickerHover,
  pickerHoverAt,
  pickerMoveHold,
  pickerPeerRects,
  pickerPenPreview,
  pickerVectorPreview,
  pickInBox,
  planPickerDrop,
  repaintPickerSelection,
  repostPickerChrome,
  remeasurePickerSpacing,
  repostPickerTextEditState,
  resizePickerSelection,
  returnPickerMove,
  setPickerDeepSelection,
  setPickerDirectiveMap,
  setPickerHiddenTags,
  setPickerHostScale,
  setPickerInteractive,
  setPickerMeasure,
  setPickerOverlayHidden,
  setPickerPanZoomArmed,
  setPickerReadOnly,
  setPickerRingsOnly,
  setPickerScrubbing,
  setPickerSelection,
  setPickerTextEditable,
  setPickerTheme,
  setPickerTool,
  settlePickerMove,
  startPickerInsertedTextEdit,
  startPickerTextEdit,
  startPickerTextEditAt,
  touchPickerMove,
  unpatchPickerStyle,
  updatePickerMove,
  verifyPickerSelection,
};
export function installEditorPickerBridge(): () => void {
  return () => {
    PickerBridgePattern = /^[0-9a-f]{16}$/;
    PickerBridgeJoin = (
      id: string | undefined,
      tid: number | null | undefined,
      clientX: number | null | undefined,
      clientY: number | null | undefined,
      modifiers: PickerDragModifiers,
    ): string =>
      [
        "'" + id + "'",
        ...(tid == null ? [] : [String(tid)]),
        PickerBridgeHandler(clientX),
        PickerBridgeHandler(clientY),
        PickerBridgeStringify(modifiers),
      ].join(",");
  };
}
