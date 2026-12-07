/** Restored application module; prepare first, initialize in original order. */
import type {
  ElementMove,
  ElementMoveHost,
  ElementMoveMember,
  ElementMovePin,
  ElementMoveResult,
  LayoutModel,
} from "../../contracts/layout-group";
import { normalizeTextStyleSnapshot } from "../css/edit-validation";
import { restoreGroupPosition } from "../insert/targets";
import { containsUneditableSelection } from "../selection/element-order";

const overriddenPositionProps: Record<string, string[]> = {
  left: ["right"],
  right: ["left"],
  top: ["bottom"],
  bottom: ["top"],
  margin: ["margin-top", "margin-right", "margin-bottom", "margin-left"],
  "grid-area": [
    "grid-row",
    "grid-column",
    "grid-row-start",
    "grid-row-end",
    "grid-column-start",
    "grid-column-end",
  ],
};
const readTemplateId = (element: Element): number =>
  parseInt(element.getAttribute("data-dc-tpl") ?? "-1", 10);
function freezeInheritedTextStyle(
  model: LayoutModel,
  tid: number,
  sourceStyles?: Record<string, unknown> | null,
): Map<string, string> {
  let entries = new Map<string, string>();
  // 运行时保证：normalizeTextStyleSnapshot 只返回 [属性, 字符串值] 对，值不是字符串的条目被过滤。
  for (let [property, propertyValue] of normalizeTextStyleSnapshot(
    sourceStyles,
  ) as Array<[string, string]>)
    model.hasAuthoredStyle(tid, property) ||
      (model.setStyleProperty(tid, property, propertyValue),
      entries.set(property, propertyValue));
  return entries;
}
function displacedDropFollowers(
  model: LayoutModel,
  followers: ElementMoveMember[],
  draggedTid: number,
  newParentTid?: number | null,
  shouldMarkFollowers?: boolean,
): Array<{ el: Element; pinned: Map<string, string>; freezeStyle: Record<string, unknown> | null | undefined }> {
  let displacedItems: Array<{ el: Element; pinned: Map<string, string>; freezeStyle: Record<string, unknown> | null | undefined }> = [];
  for (let follower of followers) {
    let followerEl = model.element(follower.tid);
    if (
      !followerEl ||
      follower.tid === draggedTid ||
      containsUneditableSelection(model, [follower.tid]) ||
      model.isWithin(draggedTid, follower.tid)
    )
      continue;
    let oldParentTid = model.parentTid(follower.tid);
    if (newParentTid == null) {
      if (oldParentTid != null && !model.moveRelative(follower.tid, null, "root-end"))
        continue;
    } else if (
      oldParentTid !== newParentTid &&
      (model.isWithin(follower.tid, newParentTid) ||
        !model.moveRelative(follower.tid, newParentTid, "into"))
    )
      continue;
    let positionValue = model.inlineStyleValue(follower.tid, "position");
    positionValue !== "absolute" &&
      positionValue !== "fixed" &&
      model.setStyleProperty(follower.tid, "position", "absolute");
    // 运行时保证：跟随元素来自拖动计划，计划里总是带上绝对定位样式；保持原实现，缺失时与原来一样抛错。
    for (let [property, propertyValue] of Object.entries(follower.absStyles!))
      if (property !== "position") {
        model.setStyleProperty(follower.tid, property, propertyValue);
        for (let resetProperty of (overriddenPositionProps[property] ??
          []))
          model.setStyleProperty(follower.tid, resetProperty, null);
      }
    let pinnedStyles: Map<string, string> =
      model.parentTid(follower.tid) !== oldParentTid
        ? freezeInheritedTextStyle(model, follower.tid, follower.freezeStyle)
        : new Map();
    shouldMarkFollowers &&
      model.setAttribute(
        follower.tid,
        "data-dc-drag-follower",
        String(follower.tid),
      );
    displacedItems.push({
      el: followerEl,
      pinned: pinnedStyles,
      freezeStyle: follower.freezeStyle,
    });
  }
  return displacedItems;
}
function sameParentDropGroup(
  model: LayoutModel,
  tid: number,
  group?: ElementMoveMember[],
): number[] | null {
  let parentTid = model.parentTid(tid);
  if (!group?.length || parentTid == null) return null;
  let siblingTids = group
    .map((member: ElementMoveMember): number => member.tid)
    .filter(
      (siblingTid: number): boolean =>
        siblingTid !== tid &&
        model.parentTid(siblingTid) === parentTid &&
        !model.isUneditable(siblingTid) &&
        !containsUneditableSelection(model, [siblingTid]),
    );
  return siblingTids.length > 0 ? [tid, ...siblingTids] : null;
}
function elementMoveRefusal(model: LayoutModel, move: ElementMove): string | null {
  if (
    move.absolute &&
    move.breakout !== true &&
    !move.alt &&
    move.previewBlock === true
  )
    return "preview-block";
  let element = model.element(move.tid);
  if (!element) return "missing";
  if (move.targetTid != null && !model.element(move.targetTid))
    return "target-missing";
  if (
    containsUneditableSelection(model, [move.tid]) ||
    (move.targetTid != null &&
      containsUneditableSelection(model, [move.targetTid]))
  )
    return "loop-driven";
  if (model.targetParentLocked(move.targetTid, move.position))
    return "locked-parent";
  if (
    move.targetTid != null &&
    !move.alt &&
    model.isWithin(move.tid, move.targetTid) &&
    move.position === "into"
  )
    return "no-op";
  if (move.alt && !element.parentNode) return "no-parent";
  if (!move.absolute && !move.alt) {
    if (
      move.block
        ? model.isBlockInPlace(
            move.block,
            move.targetTid,
            move.position,
          )
        : model.isInPlace(move.tid, move.targetTid, move.position)
    )
      return "in-place";
    if (
      !(move.block
        ? model.canMoveBlockRelative(
            move.block,
            move.targetTid,
            move.position,
          )
        : model.canMoveRelative(
            move.tid,
            move.targetTid,
            move.position,
          ))
    )
      return "model-refused";
  }
  return null;
}
function moveModelElement(host: ElementMoveHost, move: ElementMove): ElementMoveResult | null {
  if (elementMoveRefusal(host.model, move) !== null) return null;
  let targetEl =
      move.targetTid != null
        ? host.model.element(move.targetTid)
        : null,
    tid = move.tid;
  if (move.alt) {
    let duplicate = host.model.duplicateElement(move.tid);
    host.model.restamp();
    // 运行时保证：duplicateElement 成功时返回副本元素；缺失时与原来一样抛错。
    tid = readTemplateId(duplicate!);
  }
  let targetTid = targetEl ? readTemplateId(targetEl) : null,
    movingEl = host.model.element(tid),
    originalParentTid = host.model.parentTid(tid),
    groupTids: number[] = [],
    displacedFollowers: Array<{ el: Element; pinned: Map<string, string>; freezeStyle: Record<string, unknown> | null | undefined }> = [],
    blockMembers: Array<{ el: Element; tid: number; frozen: Record<string, unknown> | null | undefined }> = [];
  if (move.absolute) {
    targetTid != null && host.model.parentTid(tid) !== targetTid
      ? host.model.moveRelative(tid, targetTid, "into")
      : targetTid == null &&
        move.position === "root-end" &&
        host.model.parentTid(tid) != null &&
        host.model.moveRelative(tid, null, "root-end");
    let positionValue = host.model.inlineStyleValue(tid, "position");
    if (positionValue !== "absolute" && positionValue !== "fixed") {
      let shouldUseFixed =
        move.fixed === true &&
        targetTid == null &&
        move.position === "into";
      host.model.setStyleProperty(
        tid,
        "position",
        shouldUseFixed ? "fixed" : "absolute",
      );
    }
    for (let [property, propertyValue] of Object.entries(
      move.absStyles ?? {},
    ))
      if (property !== "position") {
        host.model.setStyleProperty(tid, property, propertyValue);
        for (let resetProperty of (overriddenPositionProps[property] ??
          []))
          host.model.setStyleProperty(tid, resetProperty, null);
      }
    (move.parentNeedsPositioning === true ||
      (move.targetTid != null &&
        move.previewPositioned?.has(move.targetTid) === true)) &&
      targetTid != null &&
      !host.model.inlineStyleValue(targetTid, "position") &&
      host.model.setStyleProperty(targetTid, "position", "relative");
    move.flatten &&
      !move.alt &&
      restoreGroupPosition(
        host.model,
        move.flatten,
        tid,
        originalParentTid,
      );
    if (
      move.followers &&
      targetTid == null &&
      move.position === "into" &&
      !move.alt
    ) {
      let sharedParentTid = host.model.parentTid(tid);
      for (let follower of move.followers) {
        if (
          follower.tid === tid ||
          !host.model.element(follower.tid) ||
          host.model.parentTid(follower.tid) !== sharedParentTid ||
          containsUneditableSelection(host.model, [follower.tid])
        )
          continue;
        let followerPosition = host.model.inlineStyleValue(
          follower.tid,
          "position",
        );
        followerPosition !== "absolute" &&
          followerPosition !== "fixed" &&
          host.model.setStyleProperty(
            follower.tid,
            "position",
            follower.fixed ? "fixed" : "absolute",
          );
        // 运行时保证：跟随元素来自拖动计划，计划里总是带上绝对定位样式；保持原实现，缺失时与原来一样抛错。
        for (let [property, propertyValue] of Object.entries(
          follower.absStyles!,
        ))
          if (property !== "position") {
            host.model.setStyleProperty(follower.tid, property, propertyValue);
            for (let resetProperty of (overriddenPositionProps[
              property
            ] ?? []))
              host.model.setStyleProperty(follower.tid, resetProperty, null);
          }
        groupTids.push(follower.tid);
      }
    } else
      move.followers &&
        move.breakout === true &&
        !move.alt &&
        (displacedFollowers = displacedDropFollowers(
          host.model,
          move.followers,
          tid,
          targetTid,
          false,
        ));
  } else {
    let otherBlockTids = (move.block ?? []).filter(
        (blockTid: number): boolean => blockTid !== tid,
      ),
      blockEls = otherBlockTids.map(
        (blockTid: number): Element | null => host.model.element(blockTid),
      );
    (move.block
      ? host.model.moveBlockRelative(move.block, targetTid, move.position)
      : host.model.moveRelative(tid, targetTid, move.position)) &&
      otherBlockTids.forEach((blockTid: number, blockIndex: number): void => {
        let blockEl = blockEls[blockIndex];
        blockEl &&
          blockMembers.push({
            el: blockEl,
            tid: blockTid,
            frozen: move.group?.find(
              (member: ElementMoveMember): boolean => member.tid === blockTid,
            )?.freezeStyle,
          });
      });
    if (move.clearPositioning === true)
      for (let property of [
        "position",
        "left",
        "top",
        "right",
        "bottom",
      ])
        host.model.setStyleProperty(tid, property, null);
  }
  let reparented = host.model.parentTid(tid) !== originalParentTid,
    pinnedStyles: Map<string, string> = reparented
      ? freezeInheritedTextStyle(host.model, tid, move.freezeStyle)
      : new Map(),
    blockPins = reparented
      ? blockMembers.map(
          (member): { el: Element; pinned: Map<string, string>; frozen: Record<string, unknown> | null | undefined } => ({
            el: member.el,
            pinned: freezeInheritedTextStyle(
              host.model,
              member.tid,
              member.frozen,
            ),
            frozen: member.frozen,
          }),
        )
      : [];
  host.model.restamp();
  // 运行时保证：移动后的元素仍在模型里；缺失时与原来一样抛错。
  let newTid = readTemplateId(movingEl!);
  for (let displaced of displacedFollowers) {
    let displacedTid = readTemplateId(displaced.el);
    displacedTid >= 0 && groupTids.push(displacedTid);
  }
  for (let member of blockMembers)
    groupTids.push(readTemplateId(member.el));
  let pins: ElementMovePin[] = [];
  // 运行时保证：移动完成后元素仍在模型里；缺失时与原来一样按空元素处理。
  pinnedStyles.size > 0 &&
    newTid >= 0 &&
    pins.push({
      tid: newTid,
      el: movingEl!,
      pinned: pinnedStyles,
      freeze: move.freezeStyle,
    });
  for (let displaced of displacedFollowers) {
    let displacedTid = readTemplateId(displaced.el);
    displaced.pinned.size > 0 &&
      displacedTid >= 0 &&
      pins.push({
        tid: displacedTid,
        el: displaced.el,
        pinned: displaced.pinned,
        freeze: displaced.freezeStyle,
      });
  }
  for (let blockPin of blockPins) {
    let pinTid = readTemplateId(blockPin.el);
    blockPin.pinned.size > 0 &&
      pinTid >= 0 &&
      pins.push({
        tid: pinTid,
        el: blockPin.el,
        pinned: blockPin.pinned,
        freeze: blockPin.frozen,
      });
  }
  return {
    newTid: newTid,
    movingEl: movingEl,
    groupTids: groupTids,
    reparented: reparented,
    pins: pins,
    kind: move.alt
      ? "duplicate-drag"
      : move.breakout === true
        ? "breakout-drag"
        : "move-drag",
  };
}
export {
  displacedDropFollowers,
  elementMoveRefusal,
  freezeInheritedTextStyle,
  readTemplateId as LayoutMoveElementsGetAttribute,
  overriddenPositionProps as LayoutMoveElementsLeftRightTopConfig,
  moveModelElement,
  sameParentDropGroup,
};
