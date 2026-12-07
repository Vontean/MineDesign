/** Restored application module; prepare first, initialize in original order. */
import type { Point } from "../../contracts/geometry";
import type {
  VectorAnchor,
  VectorContour,
  VectorPath,
  VectorPointSelection,
  VectorSegment,
  VectorTangentKind,
} from "../../contracts/vector";

/** 锚点两侧的切线控制点，以及相邻锚点的下标。 */
interface VectorTangentDirections {
  arriving: Point | undefined;
  departing: Point | undefined;
  nextI: number;
}

const VectorPathEditingConstant = 10;
const TOUCH_HIT_RADIUS_PX = 20;
const VectorPathEditingLimit = 4;
function constrainVectorPointAngle(
  anchorPoint: Point,
  targetPoint: Point,
): Point {
  let value = targetPoint.x - anchorPoint.x,
    deltaY = targetPoint.y - anchorPoint.y,
    distance = Math.hypot(value, deltaY);
  if (distance === 0)
    return {
      x: anchorPoint.x,
      y: anchorPoint.y,
    };
  let angleStep = Math.PI / 4,
    snappedAngle = Math.round(Math.atan2(deltaY, value) / angleStep) * angleStep;
  return {
    x: anchorPoint.x + distance * Math.cos(snappedAngle),
    y: anchorPoint.y + distance * Math.sin(snappedAngle),
  };
}
function previousContourAnchor(
  contour: VectorContour,
  anchorIndex: number,
): VectorAnchor | undefined {
  if (anchorIndex > 0) return contour.anchors[anchorIndex - 1];
  if (contour.closed) return contour.anchors[contour.anchors.length - 1];
}
function moveVectorPart(
  vectorPath: VectorPath,
  selection: VectorPointSelection,
  position: Point,
): VectorPath {
  let value = vectorPath.contours[selection.contour];
  if (!value) return vectorPath;
  let anchor = value.anchors[selection.anchor];
  if (!anchor) return vectorPath;
  let anchors = value.anchors.slice(),
    length = anchors.length;
  if (selection.part === "anchor") {
    let deltaX = position.x - anchor.x,
      deltaY = position.y - anchor.y,
      updatedSegment: VectorSegment =
        anchor.seg.kind === "quad"
          ? {
              kind: "quad",
              c: {
                x: anchor.seg.c.x + deltaX,
                y: anchor.seg.c.y + deltaY,
              },
            }
          : anchor.seg.kind === "cubic"
            ? {
                kind: "cubic",
                c1: anchor.seg.c1,
                c2: {
                  x: anchor.seg.c2.x + deltaX,
                  y: anchor.seg.c2.y + deltaY,
                },
              }
            : anchor.seg;
    anchors[selection.anchor] = {
      ...anchor,
      x: position.x,
      y: position.y,
      seg: updatedSegment,
    };
    let nextAnchorIndex =
      selection.anchor + 1 < length
        ? selection.anchor + 1
        : value.closed
          ? 0
          : -1;
    if (nextAnchorIndex >= 0) {
      let nextAnchor = anchors[nextAnchorIndex];
      (nextAnchor && nextAnchor.seg.kind === "quad") ||
        (nextAnchor &&
          nextAnchor.seg.kind === "cubic" &&
          (anchors[nextAnchorIndex] = {
            ...nextAnchor,
            seg: {
              kind: "cubic",
              c1: {
                x: nextAnchor.seg.c1.x + deltaX,
                y: nextAnchor.seg.c1.y + deltaY,
              },
              c2: nextAnchor.seg.c2,
            },
          }));
    }
  } else {
    let seg = anchor.seg;
    if (selection.part === "c" && seg.kind === "quad")
      anchors[selection.anchor] = {
        ...anchor,
        seg: {
          kind: "quad",
          c: position,
        },
      };
    else if (selection.part === "c" && seg.kind === "cubic")
      anchors[selection.anchor] = {
        ...anchor,
        seg: {
          kind: "cubic",
          c1: position,
          c2: seg.c2,
        },
      };
    else if (selection.part === "c2" && seg.kind === "cubic")
      anchors[selection.anchor] = {
        ...anchor,
        seg: {
          kind: "cubic",
          c1: seg.c1,
          c2: position,
        },
      };
    else return vectorPath;
  }
  let updatedContours = vectorPath.contours.slice();
  updatedContours[selection.contour] = {
    ...value,
    anchors: anchors,
  };
  let state: VectorPath = {
    contours: updatedContours,
  };
  if (selection.part !== "anchor") state = insertVectorAnchor(state, selection);
  else {
    let contourState = state.contours[selection.contour];
    if (contourState && contourState.anchors.length > 1) {
      let anchorCount = contourState.anchors.length,
        followingAnchorIndex =
          selection.anchor + 1 < anchorCount ? selection.anchor + 1 : 0,
        nextSegmentKind = contourState.anchors[followingAnchorIndex]?.seg.kind;
      state = setVectorTangentKind(
        state,
        selection.contour,
        selection.anchor,
        "arriving",
        nextSegmentKind === "quad"
          ? {
              x: anchor.x,
              y: anchor.y,
            }
          : undefined,
      );
      let previousAnchorIndex =
          selection.anchor > 0
            ? selection.anchor - 1
            : contourState.closed
              ? anchorCount - 1
              : -1,
        nextAnchorIndex =
          selection.anchor + 1 < anchorCount ? selection.anchor + 1 : 0;
      previousAnchorIndex >= 0 &&
        previousAnchorIndex !== nextAnchorIndex &&
        (state = setVectorTangentKind(
          state,
          selection.contour,
          previousAnchorIndex,
          "departing",
        ));
    }
  }
  return state;
}
function insertVectorAnchor(vectorPath: VectorPath, selection: VectorPointSelection): VectorPath {
  let value = vectorPath.contours[selection.contour];
  if (!value) return vectorPath;
  let anchor = value.anchors[selection.anchor];
  if (!anchor) return vectorPath;
  let length = value.anchors.length,
    previousAnchorIndex =
      selection.anchor > 0
        ? selection.anchor - 1
        : value.closed
          ? length - 1
          : -1;
  if (length === 1) return vectorPath;
  let state = vectorPath,
    seg = anchor.seg;
  if (selection.part === "c" && seg.kind === "quad") {
    state = setVectorTangentKind(
      state,
      selection.contour,
      selection.anchor,
      "arriving",
    );
    let nextAnchorIndex =
      selection.anchor + 1 < length ? selection.anchor + 1 : 0;
    previousAnchorIndex >= 0 &&
      previousAnchorIndex !== nextAnchorIndex &&
      (state = setVectorTangentKind(
        state,
        selection.contour,
        previousAnchorIndex,
        "departing",
      ));
  } else
    selection.part === "c" && seg.kind === "cubic"
      ? previousAnchorIndex >= 0 &&
        (state = setVectorTangentKind(
          state,
          selection.contour,
          previousAnchorIndex,
          "departing",
        ))
      : selection.part === "c2" &&
        seg.kind === "cubic" &&
        (state = setVectorTangentKind(
          state,
          selection.contour,
          selection.anchor,
          "arriving",
        ));
  return state;
}
function contourTangentDirections(
  contour: VectorContour,
  anchorIndex: number,
): VectorTangentDirections {
  let length = contour.anchors.length,
    value =
      anchorIndex + 1 < length ? anchorIndex + 1 : contour.closed ? 0 : -1,
    segment = contour.anchors[anchorIndex]?.seg,
    previousSegment = value >= 0 ? contour.anchors[value]?.seg : undefined,
    arrivingControl: Point | undefined =
      (anchorIndex > 0 || contour.closed) && segment && segment.kind !== "line"
        ? segment.kind === "quad"
          ? segment.c
          : segment.c2
        : undefined,
    departingControl: Point | undefined =
      previousSegment && previousSegment.kind !== "line"
        ? previousSegment.kind === "quad"
          ? previousSegment.c
          : previousSegment.c1
        : undefined;
  return {
    arriving: arrivingControl,
    departing: departingControl,
    nextI: value,
  };
}
function setVectorTangentKind(
  vectorPath: VectorPath,
  anchorIndex: number,
  contourIndex: number,
  tangentSide?: "arriving" | "departing",
  fallbackControl?: Point,
): VectorPath {
  let contour = vectorPath.contours[anchorIndex];
  if (!contour) return vectorPath;
  let anchor = contour.anchors[contourIndex];
  if (!anchor) return vectorPath;
  // 切线类型含旧数据里的 "symmetric"，两种取值都要能参与比较。
  let tangentKind: VectorTangentKind = anchor.tangent ?? "corner";
  if (tangentKind === "corner") return vectorPath;
  let {
    arriving: arrivingControl,
    departing: departingControl,
    nextI: nextAnchorIndex,
  }: VectorTangentDirections = contourTangentDirections(contour, contourIndex);
  if (!arrivingControl || !departingControl) return vectorPath;
  let primaryControl = tangentSide === "arriving" ? arrivingControl : departingControl,
    secondaryControl = tangentSide === "arriving" ? departingControl : arrivingControl,
    deltaX = anchor.x - primaryControl.x,
    deltaY = anchor.y - primaryControl.y,
    distance = Math.hypot(deltaX, deltaY);
  if (distance === 0) return vectorPath;
  let referenceControl = fallbackControl ?? anchor,
    controlDistance =
      tangentKind === "symmetric"
        ? distance
        : Math.hypot(secondaryControl.x - referenceControl.x, secondaryControl.y - referenceControl.y),
    unitX = deltaX / distance,
    unitY = deltaY / distance,
    state = {
      x: anchor.x + unitX * controlDistance,
      y: anchor.y + unitY * controlDistance,
    },
    anchors = contour.anchors.slice();
  if (tangentSide === "arriving") {
    let targetAnchor = anchors[nextAnchorIndex];
    if (!targetAnchor) return vectorPath;
    let seg = targetAnchor.seg;
    anchors[nextAnchorIndex] = {
      ...targetAnchor,
      seg:
        seg.kind === "quad"
          ? {
              kind: "quad",
              c: state,
            }
          : seg.kind === "cubic"
            ? {
                kind: "cubic",
                c1: state,
                c2: seg.c2,
              }
            : seg,
    };
  } else {
    let seg = anchor.seg;
    anchors[contourIndex] = {
      ...anchor,
      seg:
        seg.kind === "quad"
          ? {
              kind: "quad",
              c: state,
            }
          : seg.kind === "cubic"
            ? {
                kind: "cubic",
                c1: seg.c1,
                c2: state,
              }
            : seg,
    };
  }
  let updatedContours = vectorPath.contours.slice();
  updatedContours[anchorIndex] = {
    ...contour,
    anchors: anchors,
  };
  return {
    contours: updatedContours,
  };
}
function resetVectorControl(vectorPath: VectorPath, selection: VectorPointSelection): VectorPath {
  if (selection.part === "anchor") return vectorPath;
  let value = vectorPath.contours[selection.contour];
  if (!value) return vectorPath;
  let anchor = value.anchors[selection.anchor];
  if (!anchor || anchor.seg.kind === "line") return vectorPath;
  let anchors = value.anchors.slice();
  anchors[selection.anchor] = {
    ...anchor,
    seg: {
      kind: "line",
    },
  };
  let updatedContours = vectorPath.contours.slice();
  updatedContours[selection.contour] = {
    ...value,
    anchors: anchors,
  };
  return {
    contours: updatedContours,
  };
}
function deleteVectorAnchor(vectorPath: VectorPath, selection: VectorPointSelection): VectorPath {
  let value = vectorPath.contours[selection.contour];
  if (!value || !value.anchors[selection.anchor]) return vectorPath;
  let minimumAnchors = value.closed ? 3 : 2,
    remainingContours = vectorPath.contours.slice();
  if (value.anchors.length <= minimumAnchors) {
    remainingContours.splice(selection.contour, 1);
    return {
      contours: remainingContours,
    };
  }
  let remainingAnchors = value.anchors.slice();
  remainingAnchors.splice(selection.anchor, 1);
  if (value.closed || selection.anchor < remainingAnchors.length) {
    let replacementIndex = selection.anchor % remainingAnchors.length,
      replacementAnchor = remainingAnchors[replacementIndex];
    replacementAnchor &&
      (remainingAnchors[replacementIndex] = {
        ...replacementAnchor,
        seg: {
          kind: "line",
        },
      });
  }
  remainingContours[selection.contour] = {
    ...value,
    anchors: remainingAnchors,
  };
  return {
    contours: remainingContours,
  };
}
function vectorHitRadius(pointerEvent: { pointerType: string }): number {
  return pointerEvent.pointerType === "touch"
    ? TOUCH_HIT_RADIUS_PX
    : VectorPathEditingConstant;
}
function captureVectorPointer(element: Element, pointerId: number): void {
  try {
    element.setPointerCapture(pointerId);
  } catch {}
}
/** document.activeElement 可被 blur 的最小形状，供 INPUT/TEXTAREA 判断后使用。 */
interface ActiveElementLike {
  tagName: string;
  blur?(): void;
}
function blurVectorInput(): void {
  let activeElement: ActiveElementLike | null = (document).activeElement;
  activeElement &&
    (activeElement.tagName === "INPUT" ||
      activeElement.tagName === "TEXTAREA") &&
    activeElement.blur?.();
}
function vectorUsesCoarsePointer(): boolean {
  return (
    typeof matchMedia !== "undefined" &&
    matchMedia("(pointer: coarse)").matches
  );
}
function showVectorControls(
  selectionPart: string,
  contour: VectorContour,
  contourIndex: number,
  requestedPart: number,
  extraPart: string | undefined,
  selection: VectorPointSelection | undefined,
): boolean {
  if (selectionPart !== "selected") return true;
  if (!selection || selection.contour !== contourIndex) return false;
  let length = contour.anchors.length,
    callback = (anchorIndex: number): number =>
      anchorIndex > 0 ? anchorIndex - 1 : contour.closed ? length - 1 : -1,
    getControlIndices = (anchorIndex: number, part?: string): number[] => {
      let segment = contour.anchors[anchorIndex]?.seg;
      return part === "anchor" || part === "c2"
        ? [anchorIndex]
        : segment?.kind === "quad"
          ? [anchorIndex, callback(anchorIndex)]
          : [callback(anchorIndex)];
    },
    controlIndex = getControlIndices(selection.anchor, selection.part)[0];
  return (
    controlIndex !== undefined &&
    controlIndex >= 0 &&
    getControlIndices(requestedPart, extraPart).includes(controlIndex)
  );
}
function sameVectorPath(leftPath: VectorPath, rightPath: VectorPath): boolean {
  if (leftPath.contours.length !== rightPath.contours.length) return false;
  for (let index = 0; index < leftPath.contours.length; index += 1) {
    let value = leftPath.contours[index],
      rightContour = rightPath.contours[index];
    if (
      !value ||
      !rightContour ||
      value.closed !== rightContour.closed ||
      value.anchors.length !== rightContour.anchors.length
    )
      return false;
    for (
      let anchorIndex = 0;
      anchorIndex < value.anchors.length;
      anchorIndex += 1
    ) {
      let leftAnchor = value.anchors[anchorIndex],
        rightAnchor = rightContour.anchors[anchorIndex];
      if (
        !leftAnchor ||
        !rightAnchor ||
        leftAnchor.x !== rightAnchor.x ||
        leftAnchor.y !== rightAnchor.y ||
        (leftAnchor.tangent ?? "corner") !== (rightAnchor.tangent ?? "corner")
      )
        return false;
      let seg = leftAnchor.seg,
        rightSegment = rightAnchor.seg;
      if (seg.kind !== rightSegment.kind) return false;
      if (seg.kind === "quad" && rightSegment.kind === "quad") {
        if (seg.c.x !== rightSegment.c.x || seg.c.y !== rightSegment.c.y) return false;
      } else if (
        seg.kind === "cubic" &&
        rightSegment.kind === "cubic" &&
        (seg.c1.x !== rightSegment.c1.x ||
          seg.c1.y !== rightSegment.c1.y ||
          seg.c2.x !== rightSegment.c2.x ||
          seg.c2.y !== rightSegment.c2.y)
      )
        return false;
    }
  }
  return true;
}
function vectorPartPoint(vectorPath: VectorPath, selection: VectorPointSelection): Point | undefined {
  let value =
    vectorPath.contours[selection.contour]?.anchors[selection.anchor];
  if (!value) return;
  if (selection.part === "anchor")
    return {
      x: value.x,
      y: value.y,
    };
  let seg = value.seg;
  if (seg.kind === "quad" && selection.part === "c") return seg.c;
  if (seg.kind === "cubic" && selection.part === "c") return seg.c1;
  if (seg.kind === "cubic" && selection.part === "c2") return seg.c2;
}
export {
  blurVectorInput,
  captureVectorPointer,
  constrainVectorPointAngle,
  contourTangentDirections,
  deleteVectorAnchor,
  insertVectorAnchor,
  moveVectorPart,
  previousContourAnchor,
  resetVectorControl,
  sameVectorPath,
  setVectorTangentKind,
  showVectorControls,
  vectorHitRadius,
  vectorPartPoint,
  VectorPathEditingConstant,
  TOUCH_HIT_RADIUS_PX,
  VectorPathEditingLimit,
  vectorUsesCoarsePointer,
};
