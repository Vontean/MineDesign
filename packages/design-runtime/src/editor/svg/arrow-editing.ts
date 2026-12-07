/** Restored application module; prepare first, initialize in original order. */
import type { LayoutModel } from "../../contracts/layout-group";
import type { PropertyEditModel } from "../session/property-edits";
import { HooksAlternateCursorHandler, HooksAlternateCursorSubscribers, HooksAlternateCursorTest } from "../hooks/alternate-cursor";
import { arrowHeadFillAttribute, arrowHeadFillStyle, arrowHeadKindFromId, arrowHeadMarkerHtml, arrowMarkerLength, createArrowHeadId, inspectSvgArrow, inspectSvgArrowHeads, normalizeSvgPaint, OpenValue, recognizeArrowHeadPath, regenerateArrowHeadIds, shortenLineEnds, SvgArrowsExec, SvgArrowsRefX, type SvgArrowGeometry, type SvgArrowHeads } from "./arrows";
import { resizeSvgArrow, setSvgLineEndpoints } from "./layout";

/** 箭头写回时用到的端点样式。 */
interface SvgArrowDetails {
  stroke?: string;
  strokeWidth?: string | number | null;
}

/** 箭头在模型里的位置。 */
interface SvgArrowState {
  svgTid: number;
  svg: Element;
  shaft: Element;
  shaftTid: number;
  ends: SvgArrowHeads;
}

/** 箭头轴线的笔画状态。 */
interface SvgArrowShaft {
  svgTid: number;
  width: number | null;
  stroke: string;
  ruled: boolean;
}

/** 延长后的线段端点。 */
interface SvgArrowEndpoints {
  p: { x: number; y: number };
  q: { x: number; y: number };
}

const SvgArrowEditingElement = (
  model: LayoutModel,
  arrow: SvgArrowState,
  elementId: number,
  head: SvgArrowDetails,
): SvgArrowDetails =>
  model.element(elementId) === arrow.shaft
    ? head
    : {
        stroke: head.stroke,
      };
function getModelSvgArrow(model: LayoutModel, elementId: number): SvgArrowState | null {
  let value = model.element(elementId),
    shaftElement: Element | null =
      value?.tagName.toLowerCase() === "svg"
        ? value
        : value?.parentElement?.tagName.toLowerCase() === "svg"
          ? value.parentElement
          : null,
    arrowParts = shaftElement
      ? inspectSvgArrowHeads(shaftElement)
      : null;
  if (!shaftElement || !arrowParts || (value !== shaftElement && value !== arrowParts.shaft))
    return null;
  let svgTid: number = HooksAlternateCursorHandler(shaftElement),
    shaftTid: number = HooksAlternateCursorHandler(arrowParts.shaft);
  return svgTid >= 0 && shaftTid >= 0
    ? {
        svgTid: svgTid,
        svg: shaftElement,
        shaft: arrowParts.shaft,
        shaftTid: shaftTid,
        ends: arrowParts,
      }
    : null;
}
function getModelArrowShaft(model: LayoutModel, elementId: number): SvgArrowShaft | null {
  let value = getModelSvgArrow(model, elementId);
  if (!value) return null;
  let callback = (attributeName: string): string =>
      model.inlineStyleValue(value.shaftTid, attributeName) ||
      model.attribute(value.shaftTid, attributeName) ||
      model.inlineStyleValue(value.svgTid, attributeName) ||
      model.attribute(value.svgTid, attributeName) ||
      "",
    strokeWidth = callback("stroke-width").trim(),
    hasClassMarker = [value.shaftTid, value.svgTid].some(
      (child: number): boolean =>
        model.attribute(child, "class") != null ||
        model.attribute(child, "id") != null,
    );
  return {
    svgTid: value.svgTid,
    width:
      strokeWidth === ""
        ? hasClassMarker
          ? null
          : 1
        : HooksAlternateCursorTest(strokeWidth),
    stroke: callback("stroke").trim(),
    ruled: hasClassMarker,
  };
}
function extendedArrowEndpoints(
  element: Element,
  startPoint: SvgArrowGeometry,
  startExtension: number,
  endExtension: number,
): SvgArrowEndpoints {
  let length = Math.hypot(
    startPoint.ex - startPoint.sx,
    startPoint.ey - startPoint.sy,
  );
  if (!(length > 0))
    return {
      p: {
        x: startPoint.sx,
        y: startPoint.sy,
      },
      q: {
        x: startPoint.ex,
        y: startPoint.ey,
      },
    };
  let directionX = (startPoint.ex - startPoint.sx) / length,
    directionY = (startPoint.ey - startPoint.sy) / length,
    state: SvgArrowEndpoints = {
      p: {
        x: startPoint.sx - directionX * startExtension,
        y: startPoint.sy - directionY * startExtension,
      },
      q: {
        x: startPoint.ex + directionX * endExtension,
        y: startPoint.ey + directionY * endExtension,
      },
    },
    center: number[] = (
      element.getAttribute("viewBox") ??
      element.getAttribute("sc-camel-view-box") ??
      ""
    )
      .trim()
      .split(/[\s,]+/)
      .map(Number);
  if (
    !(
      center.length === 4 &&
      center[0] === 0 &&
      center[1] === 0 &&
      center[2] > 0 &&
      center[3] > 0 &&
      parseFloat(element.getAttribute("width") ?? "") === center[2] &&
      parseFloat(element.getAttribute("height") ?? "") === center[3] &&
      (element.getAttribute("preserveAspectRatio") ??
        element.getAttribute("sc-camel-preserve-aspect-ratio")) === "none"
    ) ||
    startExtension + endExtension === 0
  )
    return state;
  let centerX = center[2],
    centerY = center[3],
    isDegenerate = length <= 0.5 + 4 * 0.005,
    callback = (x: number, y: number): number =>
      (x - startPoint.sx) * directionX + (y - startPoint.sy) * directionY;
  if (
    ((x: number, y: number): number =>
      Math.abs(
        (x - startPoint.sx) * directionY - (y - startPoint.sy) * directionX,
      ))(centerX / 2, centerY / 2) >= 0.75
  )
    return state;
  if (startExtension === 0 || endExtension === 0) {
    let [endpointX, endpointY] =
        startExtension === 0
          ? [centerX - startPoint.sx, centerY - startPoint.sy]
          : [centerX - startPoint.ex, centerY - startPoint.ey],
      projection =
        startExtension === 0
          ? callback(endpointX, endpointY) - length
          : -callback(endpointX, endpointY);
    return projection < 0 ||
      !(isDegenerate || Math.abs(projection - startExtension - endExtension) < 0.75)
      ? state
      : startExtension === 0
        ? {
            p: state.p,
            q: {
              x: endpointX,
              y: endpointY,
            },
          }
        : {
            p: {
              x: endpointX,
              y: endpointY,
            },
            q: state.q,
          };
  }
  if (!isDegenerate) return state;
  let extension =
    Math.abs(directionX) >= Math.abs(directionY)
      ? centerX / Math.abs(directionX)
      : centerY / Math.abs(directionY);
  return extension >= length
    ? {
        p: {
          x: centerX / 2 - (directionX * extension) / 2,
          y: centerY / 2 - (directionY * extension) / 2,
        },
        q: {
          x: centerX / 2 + (directionX * extension) / 2,
          y: centerY / 2 + (directionY * extension) / 2,
        },
      }
    : state;
}
function updateArrowShaftMarkers(
  model: LayoutModel,
  arrowOptions: SvgArrowShaft,
): boolean {
  let value = getModelSvgArrow(model, arrowOptions.svgTid),
    arrowModel = value
      ? getModelArrowShaft(model, arrowOptions.svgTid)
      : null;
  if (!value || !arrowModel) return false;
  let flag = false,
    // 运行时保证：getModelSvgArrow 只在该 svg 有唯一可解析轴元素时返回结果，几何必然存在。
    geometry = inspectSvgArrow(value.svg)!,
    state: { start: number; end: number } = {
      start: arrowMarkerLength(value.svg, value.shaft, "start"),
      end: arrowMarkerLength(value.svg, value.shaft, "end"),
    };
  if (
    state.start + state.end > 0 &&
    arrowOptions.width != null &&
    arrowModel.width != null &&
    arrowOptions.width !== arrowModel.width &&
    Math.hypot(geometry.ex - geometry.sx, geometry.ey - geometry.sy) > 0
  ) {
    let { p: startPoint, q: endPoint } = extendedArrowEndpoints(
        value.svg,
        geometry,
        state.start * arrowOptions.width,
        state.end * arrowOptions.width,
      ),
      shortenedLine = shortenLineEnds(
        startPoint.x,
        startPoint.y,
        endPoint.x,
        endPoint.y,
        state.start * arrowModel.width,
        state.end * arrowModel.width,
      );
    setSvgLineEndpoints(
      model,
      value.shaftTid,
      shortenedLine.sx,
      shortenedLine.sy,
      shortenedLine.ex,
      shortenedLine.ey,
    );
    flag = true;
  }
  let fillColor: string | null =
      arrowModel.stroke === "" && arrowModel.ruled
        ? null
        : normalizeSvgPaint(
            arrowModel.stroke === "" ? "none" : arrowModel.stroke,
          ),
    values: Set<string | null> = new Set(
      ["start", "end"].map(
        (markerSide: string): string | null =>
          SvgArrowsExec(
            value.shaft.getAttribute("marker-" + markerSide),
          ),
      ),
    );
  for (let markerElement of value.svg.getElementsByTagName("marker")) {
    let markerId = markerElement.getAttribute("id") ?? "",
      markerPath = markerElement.getElementsByTagName("path")[0];
    if (
      !(
        !(
          values.has(markerId) &&
          arrowHeadKindFromId(markerId) != null &&
          markerPath &&
          recognizeArrowHeadPath(
            markerPath.getAttribute("d") ?? "",
          ) != null &&
          (/(^|;)\s*fill\s*:\s*context-stroke/.test(
            markerPath.getAttribute("style") ?? "",
          ) ||
            markerPath.hasAttribute("fill"))
        ) || !markerPath
      )
    ) {
      if (arrowModel.stroke !== arrowOptions.stroke && fillColor != null) {
        let markerTid: number = HooksAlternateCursorHandler(
          markerPath,
        );
        flag =
          model.setInlineStyleAttr(
            markerTid,
            arrowHeadFillStyle(
              fillColor,
              markerPath.getAttribute("style") ?? "",
            ),
          ) || flag;
        flag =
          model.setAttribute(
            markerTid,
            "fill",
            / fill="([^"]*)"/.exec(
              arrowHeadFillAttribute(fillColor),
            )?.[1] ?? null,
          ) || flag;
      }
      // 运行时保证：元素的根节点是文档或 shadow root，都实现了 ParentNode。
      flag =
        regenerateArrowHeadIds(value.svg.getRootNode() as ParentNode, [
          markerElement,
        ]) || flag;
    }
  }
  return flag;
}
function arrowSnapshotsForPropertyChange(
  model: PropertyEditModel,
  elementIds: Iterable<number>,
  snapshots: Iterable<string>,
): SvgArrowShaft[] {
  if (
    ![...snapshots].some(
      (elementId: string): boolean =>
        HooksAlternateCursorSubscribers.has(elementId),
    )
  )
    return [];
  let entries = new Map<number, SvgArrowShaft>();
  // 运行时保证：属性面板拿到的是完整编辑模型，PropertyEditModel 只是它暴露的子集。
  for (let value of elementIds) {
    let arrowEnds = getModelSvgArrow(model as LayoutModel, value)?.ends,
      arrowModel =
        arrowEnds &&
        !arrowEnds.legacy &&
        (arrowEnds.start !== "none" || arrowEnds.end !== "none")
          ? getModelArrowShaft(model as LayoutModel, value)
          : null;
    arrowModel &&
      !entries.has(arrowModel.svgTid) &&
      entries.set(arrowModel.svgTid, arrowModel);
  }
  return [...entries.values()];
}
function restoreArrowSnapshots(model: PropertyEditModel, snapshots: unknown): boolean {
  let flag = false;
  // 运行时保证：快照来自 arrowSnapshotsForPropertyChange 的返回值，调用方按 unknown 暂存。
  for (let value of snapshots as SvgArrowShaft[])
    // 运行时保证：属性面板拿到的是完整编辑模型，PropertyEditModel 只是它暴露的子集。
    flag = updateArrowShaftMarkers(model as LayoutModel, value) || flag;
  return flag;
}
function getArrowHeadState(
  model: LayoutModel,
  elementId: number,
  details: SvgArrowDetails = {},
): { start: string; end: string; width: number | null } | null {
  let value = getModelSvgArrow(model, elementId);
  if (!value) return null;
  let strokeWidth: number | null =
    getModelArrowShaft(model, elementId)?.width ??
    HooksAlternateCursorTest(
      SvgArrowEditingElement(model, value, elementId, details).strokeWidth,
    );
  return {
    start: value.ends.start,
    end: value.ends.end,
    width: strokeWidth,
  };
}
function removeUnusedSvgMarker(
  model: LayoutModel,
  svgRoot: Element,
  markerId: string,
): void {
  let value = [...svgRoot.getElementsByTagName("marker")].find(
      (element: Element): boolean => element.getAttribute("id") === markerId,
    ),
    // 运行时保证：元素的根节点是文档或 shadow root，都实现了 ParentNode。
    rootNode = svgRoot.getRootNode() as ParentNode,
    markerPattern = new RegExp(
      "#" + markerId.replace(/[^\w-]/g, "\\$&") + "(?![\\w-])",
    ),
    markerAttributes = [
      ...rootNode.querySelectorAll(
        '[marker-start], [marker-mid], [marker-end], [style*="marker"], style',
      ),
    ].some(
      (element: Element): boolean =>
        element.tagName.toLowerCase() === "style"
          ? markerPattern.test(element.textContent ?? "")
          : ["marker-start", "marker-mid", "marker-end", "style"].some(
              (attributeName: string): boolean =>
                markerPattern.test(element.getAttribute(attributeName) ?? ""),
            ),
    );
  if (!value || markerAttributes) return;
  let parentElement = value.parentElement;
  model.removeElement(HooksAlternateCursorHandler(value));
  parentElement &&
    parentElement !== svgRoot &&
    parentElement.tagName.toLowerCase() === "defs" &&
    parentElement.children.length === 0 &&
    model.removeElement(
      HooksAlternateCursorHandler(parentElement),
    );
}
function setArrowHead(
  model: LayoutModel,
  arrowOptions: SvgArrowState,
  head: "start" | "end",
  headKind: string,
  details: SvgArrowDetails,
): Element | null {
  let shaft = getModelArrowShaft(model, arrowOptions.svgTid),
    geometry = inspectSvgArrow(arrowOptions.svg),
    strokeWidth: number | null =
      shaft?.width ??
      HooksAlternateCursorTest(details.strokeWidth);
  if (arrowOptions.ends[head] === headKind || !shaft || strokeWidth == null || !geometry)
    return null;
  if (arrowOptions.ends.legacy) {
    let headState: Record<string, string> = {
        start: "none",
        end: OpenValue,
        [head]: headKind,
      },
      lineGeometry = shortenLineEnds(
        geometry.sx,
        geometry.sy,
        geometry.ex,
        geometry.ey,
        SvgArrowsRefX(headState.start) * strokeWidth,
        SvgArrowsRefX(headState.end) * strokeWidth,
      ),
      stroke: Record<string, string> = details.stroke
        ? {
            stroke: details.stroke,
          }
        : {};
    resizeSvgArrow(
      model,
      arrowOptions.svgTid,
      `M ${lineGeometry.sx} ${lineGeometry.sy} L ${lineGeometry.ex} ${lineGeometry.ey}`,
      1,
      stroke,
      stroke,
      {
        heads: headState,
        restamp: false,
      },
    );
    return (
      [...arrowOptions.svg.children]
        .filter(
          (child: Element): boolean =>
            child.tagName.toLowerCase() === "path",
        )
        .pop() ?? null
    );
  }
  let state: { start: number; end: number } = {
      start:
        arrowMarkerLength(arrowOptions.svg, arrowOptions.shaft, "start") *
        strokeWidth,
      end:
        arrowMarkerLength(arrowOptions.svg, arrowOptions.shaft, "end") *
        strokeWidth,
    },
    { p: startPoint, q: endPoint } = extendedArrowEndpoints(
      arrowOptions.svg,
      geometry,
      state.start,
      state.end,
    ),
    markerMarkup = SvgArrowsExec(
      arrowOptions.shaft.getAttribute("marker-" + head),
    );
  for (let elementId of [arrowOptions.shaftTid, arrowOptions.svgTid]) {
    let markerValue = model.inlineStyleValue(elementId, "marker"),
      oppositeMarkerProperty = head === "start" ? "marker-end" : "marker-start";
    markerValue &&
      !model.inlineStyleValue(arrowOptions.shaftTid, oppositeMarkerProperty) &&
      !model.inlineStyleValue(arrowOptions.svgTid, oppositeMarkerProperty) &&
      model.setStyleProperty(arrowOptions.shaftTid, oppositeMarkerProperty, markerValue);
    for (let markerProperty of ["marker", "marker-" + head])
      model.inlineStyleValue(elementId, markerProperty) &&
        model.setStyleProperty(elementId, markerProperty, null);
  }
  model.setAttribute(arrowOptions.shaftTid, "marker-" + head, null);
  markerMarkup != null && removeUnusedSvgMarker(model, arrowOptions.svg, markerMarkup);
  if (headKind !== "none") {
    let markerId = createArrowHeadId(headKind),
      markerPath =
        [shaft.stroke, details.stroke].find(
          (paint?: string): boolean =>
            normalizeSvgPaint(paint) != null,
        ) ?? "",
      defsElement = [...arrowOptions.svg.children].find(
        (child: Element): boolean =>
          child.tagName.toLowerCase() === "defs",
      );
    defsElement
      ? model.insertHtml(
          arrowHeadMarkerHtml(markerId, headKind, head, markerPath),
          HooksAlternateCursorHandler(defsElement),
          "into",
        )
      : model.insertHtml(
          `<defs>${arrowHeadMarkerHtml(markerId, headKind, head, markerPath)}</defs>`,
          arrowOptions.shaftTid,
          "before",
        );
    model.setAttribute(
      arrowOptions.shaftTid,
      "marker-" + head,
      `url(#${markerId})`,
    );
  }
  let updatedEnds: Record<string, number> = {
      ...state,
      [head]: SvgArrowsRefX(headKind) * strokeWidth,
    },
    shortenedLine = shortenLineEnds(
      startPoint.x,
      startPoint.y,
      endPoint.x,
      endPoint.y,
      updatedEnds.start,
      updatedEnds.end,
    );
  setSvgLineEndpoints(
    model,
    arrowOptions.shaftTid,
    shortenedLine.sx,
    shortenedLine.sy,
    shortenedLine.ex,
    shortenedLine.ey,
  );
  return arrowOptions.shaft;
}
function changeSelectedArrowHeads(
  model: PropertyEditModel,
  elementIds: Iterable<number>,
  head: "start" | "end",
  newKind: string,
  details: SvgArrowDetails = {},
): { replaced: Map<Element, Element>; changed: number } | null {
  let entries = new Map<Element, { a: SvgArrowState; tid: number }>();
  // 运行时保证：属性面板拿到的是完整编辑模型，PropertyEditModel 只是它暴露的子集。
  for (let elementId of elementIds) {
    let arrow = getModelSvgArrow(model as LayoutModel, elementId);
    arrow &&
      !entries.has(arrow.svg) &&
      entries.set(arrow.svg, {
        a: arrow,
        tid: elementId,
      });
  }
  let replacementMap = new Map<Element, Element>(),
    index = 0;
  for (let { a: shaft, tid: shaftId } of entries.values()) {
    // 运行时保证：属性面板拿到的是完整编辑模型，PropertyEditModel 只是它暴露的子集。
    let replacement = setArrowHead(
      model as LayoutModel,
      shaft,
      head,
      newKind,
      SvgArrowEditingElement(model as LayoutModel, shaft, shaftId, details),
    );
    replacement && replacement !== shaft.shaft && replacementMap.set(shaft.shaft, replacement);
    replacement && index++;
  }
  index > 0 && model.restamp();
  return index > 0
    ? {
        replaced: replacementMap,
        changed: index,
      }
    : null;
}
export {
  arrowSnapshotsForPropertyChange,
  changeSelectedArrowHeads,
  extendedArrowEndpoints,
  getArrowHeadState,
  getModelArrowShaft,
  getModelSvgArrow,
  removeUnusedSvgMarker,
  restoreArrowSnapshots,
  setArrowHead,
  SvgArrowEditingElement,
  updateArrowShaftMarkers,
};
