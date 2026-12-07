import { LayoutMoveElementsLeftRightTopConfig } from "../layout/move-elements";
import { ModelModelStateDataDcDraggingDataDcDragParentDataDcDragFollowerValues } from "../model/model-state";
import { containsUneditableSelection } from "../selection/element-order";
import { displacedDropFollowers } from "../layout/move-elements";
import { elementMoveRefusal } from "../layout/move-elements";
import { freezeInheritedTextStyle } from "../layout/move-elements";
import { frozenInheritedStyleEdits } from "../css/edit-validation";
import { inspectPickerSelection } from "../picker/bridge";
import { markBlockedDragElements } from "../inspector/editor";
import { moveModelElement } from "../layout/move-elements";
import { restoreGroupPosition } from "../insert/targets";
import { sameParentDropGroup } from "../layout/move-elements";
import { setPickerSelection } from "../picker/bridge";
import type { PreviewTarget, Ref } from "./selection-state";
import type { SelectionModel } from "../selection/selection-model";

/** 拖动消息里组内成员的最小信息。 */
interface MoveGroupMember {
  readonly tid: number;
  readonly freezeStyle?: unknown;
}

/** 模型拒绝或记录上次落点用的目标描述。 */
interface MoveGestureFlow {
  readonly targetTid: number | null | undefined;
  readonly position: string;
}

/** 拖动过程中保存的手势基线。 */
interface MoveGestureBaseline {
  gestureKey?: string;
  baseline: string;
  movingTid: number;
  movingCurrentTid: number;
  currentToBaseline: number[] | null;
  lastFlow: MoveGestureFlow | null;
  lastRefused: MoveGestureFlow | null;
  epoch: number;
  maps: Array<number[] | null | undefined>;
  block: number[] | undefined;
  positioned?: Set<number>;
  followerCurrent?: Map<number, number>;
}

/** 预览帧发来的拖动事件字段。 */
interface MoveGestureMessage {
  readonly name?: string;
  readonly gestureKey?: string;
  readonly tid: number;
  readonly targetTid?: number | null;
  readonly epoch: number;
  readonly position: string;
  readonly group?: MoveGroupMember[];
  readonly absolute?: boolean;
  readonly alt?: boolean;
  readonly breakout?: unknown;
  readonly fixed?: unknown;
  readonly absStyles?: Record<string, string>;
  readonly parentNeedsPositioning?: boolean;
  readonly followers?: unknown[];
  readonly flatten: {
    readonly parentStatic?: boolean;
    readonly siblings: Array<{ readonly static?: boolean; readonly tid: number }>;
  };
  readonly freezeStyle?: unknown;
  readonly markFollowers?: number[];
  readonly clearPositioning?: boolean;
}

/** 拖动会用到的元素模型能力。 */
interface MoveModel extends SelectionModel {
  elementCount(): number;
  serialize(): string;
  rebuild(snapshot: string): MoveModel;
  takeMarkerAttr(attribute: string): unknown;
  targetParentLocked(targetTid: number | null | undefined, position: string): boolean;
  isBlockInPlace(block: number[], targetTid: number | null | undefined, position: string): boolean;
  isInPlace(tid: number, targetTid: number | null | undefined, position: string): boolean;
  isRenderedInPlace(tid: number, targetTid: number | null | undefined, position: string): boolean;
  moveBlockRelative(block: number[], targetTid: number | null | undefined, position: string): boolean;
  moveRelative(tid: number, targetTid: number | null | undefined, position: string): boolean;
  restamp(): void;
}

/** 拖动会读写的模板状态。 */
interface MoveTemplateState {
  model: MoveModel;
  previewBaseline?: string;
  readonly redo: unknown[];
}

/** 模型移动后的新 tid、组与需清理的冻结样式。 */
interface MoveModelResult {
  readonly newTid: number;
  readonly groupTids: number[];
  readonly pins: Array<{
    readonly tid: number;
    readonly el: Element;
    readonly pinned: Map<string, string>;
    readonly freeze?: unknown;
  }>;
}

interface PreviewElementMoveGestureDependencies {
  baselineTemplateId(templateId?: number | null, requestedEpoch?: number): number | null | undefined;
  readonly clearScheduledTextWork: () => void;
  readonly maxBaselineMaps: number;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  readonly gestureBaselineRef: Ref<MoveGestureBaseline | null>;
  readonly pendingMovePreviewRef: Ref<MoveGestureBaseline | null>;
}

/** 画板内拖动元素过程中（收到 movePreview 消息）运行：以手势开始时的模型为基线，在模型里预演重排、跟随元素或绝对定位后的位置并推送实时预览，被拒绝的目标会标记出来。 */
export function previewElementMoveGesture(deps: PreviewElementMoveGestureDependencies, message: unknown): void {
        // 预览帧提供事件对象，入口按 unknown 透传；下列断言恢复其载荷形状。
        if (((message as MoveGestureMessage).name || deps.rootName) !== deps.rootName) return;
        deps.clearScheduledTextWork();
        // 入口的 SessionModel 只声明了部分模型方法，实际模型具备拖动所需成员。
        let modelState = deps.modelRef.current.state(deps.rootName) as MoveTemplateState | null | undefined;
        if (!modelState) return;
        let gesture = deps.gestureBaselineRef.current;
        // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
        if (!gesture || gesture.gestureKey !== (message as MoveGestureMessage).gestureKey) {
          if (!modelState.model.element((message as MoveGestureMessage).tid)) return;
          for (let markerAttr of ModelModelStateDataDcDraggingDataDcDragParentDataDcDragFollowerValues)
            modelState.model.takeMarkerAttr(markerAttr);
          gesture = {
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            gestureKey: (message as MoveGestureMessage).gestureKey,
            baseline: modelState.model.serialize(),
            movingTid: (message as MoveGestureMessage).tid,
            movingCurrentTid: (message as MoveGestureMessage).tid,
            currentToBaseline: null,
            lastFlow: null,
            epoch: 0,
            maps: [],
            lastRefused: null,
            block: sameParentDropGroup(
              modelState.model,
              // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
              (message as MoveGestureMessage).tid,
              (message as MoveGestureMessage).group,
            ),
          };
          let savedGesture = deps.pendingMovePreviewRef.current;
          savedGesture &&
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            savedGesture.gestureKey === (message as MoveGestureMessage).gestureKey &&
            ((gesture.epoch = savedGesture.epoch),
            (gesture.maps = savedGesture.maps),
            (gesture.positioned = savedGesture.positioned));
          deps.pendingMovePreviewRef.current = null;
          deps.gestureBaselineRef.current = gesture;
        }
        let baselineTargetTid = deps.baselineTemplateId(
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            (message as MoveGestureMessage).targetTid,
            (message as MoveGestureMessage).epoch,
          ),
          movingTid = gesture.movingTid;
        // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
        if (!(message as MoveGestureMessage).absolute) {
          if (
            baselineTargetTid === movingTid ||
            (baselineTargetTid != null &&
              gesture.lastFlow !== null &&
              gesture.block?.includes(baselineTargetTid))
          )
            return;
          let lastDecision = gesture.lastFlow ?? gesture.lastRefused;
          if (
            lastDecision &&
            lastDecision.targetTid === baselineTargetTid &&
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            lastDecision.position === (message as MoveGestureMessage).position
          )
            return;
        }
        gesture.lastFlow = null;
        gesture.lastRefused = null;
        gesture.followerCurrent = undefined;
        modelState.model = modelState.model.rebuild(gesture.baseline);
        if (
          containsUneditableSelection(modelState.model, [
            movingTid,
          ]) ||
          (baselineTargetTid != null &&
            containsUneditableSelection(modelState.model, [
              baselineTargetTid,
            ]))
        ) {
          gesture.currentToBaseline = null;
          gesture.movingCurrentTid = movingTid;
          deps.pushLiveModel(deps.rootName, modelState);
          return;
        }
        let originalParentTid = modelState.model.parentTid(movingTid),
          dragParentTid = originalParentTid;
        for (
          ;
          dragParentTid != null &&
          /^sc-(if|for)$/.test(modelState.model.tagName(dragParentTid) ?? "");

        )
          dragParentTid = modelState.model.parentTid(dragParentTid);
        // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
        let dragBlock = (message as MoveGestureMessage).absolute ? null : gesture.block,
          isAlreadyInPlace: boolean = dragBlock
            ? modelState.model.isBlockInPlace(
                dragBlock,
                baselineTargetTid,
                // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
                (message as MoveGestureMessage).position,
              )
            : (message as MoveGestureMessage).absolute === true
              ? modelState.model.isInPlace(
                  movingTid,
                  baselineTargetTid,
                  // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
                  (message as MoveGestureMessage).position,
                ) ||
                ((message as MoveGestureMessage).position === "into" &&
                  baselineTargetTid != null &&
                  originalParentTid === baselineTargetTid)
              : modelState.model.isRenderedInPlace(
                  movingTid,
                  baselineTargetTid,
                  // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
                  (message as MoveGestureMessage).position,
                );
        if (
          !(
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            !modelState.model.targetParentLocked(baselineTargetTid, (message as MoveGestureMessage).position) &&
            (isAlreadyInPlace ||
              (dragBlock
                ? modelState.model.moveBlockRelative(
                    dragBlock,
                    baselineTargetTid,
                    // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
                    (message as MoveGestureMessage).position,
                  )
                : modelState.model.moveRelative(
                    movingTid,
                    baselineTargetTid,
                    // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
                    (message as MoveGestureMessage).position,
                  )))
          )
        ) {
          // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
          (message as MoveGestureMessage).absolute ||
            (gesture.lastRefused = {
              targetTid: baselineTargetTid,
              // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
              position: (message as MoveGestureMessage).position,
            });
          gesture.epoch += 1;
          gesture.maps[gesture.epoch] = null;
          gesture.epoch > deps.maxBaselineMaps &&
            (gesture.maps[gesture.epoch - deps.maxBaselineMaps] = undefined);
          modelState.model.setAttribute(
            movingTid,
            "data-dc-dragging",
            String(gesture.epoch),
          );
          dragParentTid != null &&
            modelState.model.setAttribute(
              dragParentTid,
              "data-dc-drag-parent",
              String(gesture.epoch),
            );
          markBlockedDragElements(
            modelState.model,
            gesture.block,
            movingTid,
          );
          gesture.currentToBaseline = null;
          gesture.movingCurrentTid = movingTid;
          deps.pushLiveModel(deps.rootName, modelState);
          modelState.previewBaseline = gesture.baseline;
          return;
        }
        // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
        (message as MoveGestureMessage).absolute ||
          (gesture.lastFlow = {
            targetTid: baselineTargetTid,
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            position: (message as MoveGestureMessage).position,
          });
        if (isAlreadyInPlace && !(message as MoveGestureMessage).absolute && gesture.epoch === 0) return;
        if ((message as MoveGestureMessage).clearPositioning)
          for (let property of [
            "position",
            "left",
            "top",
            "right",
            "bottom",
          ])
            modelState.model.setStyleProperty(movingTid, property, null);
        let followerElements: Element[] = [];
        // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
        if ((message as MoveGestureMessage).absolute) {
          let positionValue = modelState.model.inlineStyleValue(
            movingTid,
            "position",
          );
          positionValue !== "absolute" &&
            positionValue !== "fixed" &&
            modelState.model.setStyleProperty(
              movingTid,
              "position",
              "absolute",
            );
          for (let [property, styleValue] of Object.entries(
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            (message as MoveGestureMessage).absStyles ?? {},
          )) {
            modelState.model.setStyleProperty(movingTid, property, styleValue);
            for (let resetProperty of (LayoutMoveElementsLeftRightTopConfig[property] ??
              []))
              modelState.model.setStyleProperty(movingTid, resetProperty, null);
          }
          // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
          ((message as MoveGestureMessage).parentNeedsPositioning ||
            gesture.positioned?.has(baselineTargetTid ?? -1)) &&
            baselineTargetTid != null &&
            !modelState.model.inlineStyleValue(baselineTargetTid, "position") &&
            (modelState.model.setStyleProperty(
              baselineTargetTid,
              "position",
              "relative",
            ),
            (gesture.positioned ??= new Set()).add(baselineTargetTid));
          // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
          followerElements = (message as MoveGestureMessage).followers?.length
            ? displacedDropFollowers(
                modelState.model,
                // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
                (message as MoveGestureMessage).followers,
                movingTid,
                baselineTargetTid,
                true,
              ).map((follower: { readonly el: Element }): Element => follower.el)
            : [];
        }
        // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
        if ((message as MoveGestureMessage).flatten) {
          let staticTids: Array<number | null> = [
            ...((message as MoveGestureMessage).flatten.parentStatic === true ? [originalParentTid] : []),
            ...(Array.isArray((message as MoveGestureMessage).flatten.siblings)
              ? (message as MoveGestureMessage).flatten.siblings
                  .slice(0, 200)
                  .filter(
                    (sibling: { readonly static?: boolean }): boolean => sibling?.static === true,
                  )
                  .map((sibling: { readonly tid: number }): number => sibling.tid)
              : []),
          ].filter(
            (tid: number | null): boolean =>
              Number.isInteger(tid) &&
              // 保持原实现：缺失时与原来一样抛错。
              modelState.model.element(tid!) != null &&
              !modelState.model.inlineStyleValue(tid!, "position"),
          );
          restoreGroupPosition(
            modelState.model,
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            (message as MoveGestureMessage).flatten,
            movingTid,
            originalParentTid,
          );
          for (let tid of staticTids)
            // 保持原实现：缺失时与原来一样抛错。
            modelState.model.inlineStyleValue(tid!, "position") &&
              (gesture.positioned ??= new Set()).add(tid!);
        }
        if (modelState.model.parentTid(movingTid) !== originalParentTid) {
          freezeInheritedTextStyle(
            modelState.model,
            movingTid,
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            (message as MoveGestureMessage).freezeStyle,
          );
          for (let member of ((message as MoveGestureMessage).group ?? []))
            member.tid !== movingTid &&
              dragBlock?.includes(member.tid) &&
              freezeInheritedTextStyle(
                modelState.model,
                member.tid,
                member.freezeStyle,
              );
        }
        gesture.epoch += 1;
        modelState.model.setAttribute(
          movingTid,
          "data-dc-dragging",
          String(gesture.epoch),
        );
        dragParentTid != null &&
          modelState.model.setAttribute(
            dragParentTid,
            "data-dc-drag-parent",
            String(gesture.epoch),
          );
        // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
        for (let followerTid of ((message as MoveGestureMessage).markFollowers ?? []))
          followerTid !== movingTid &&
            modelState.model.element(followerTid) &&
            !containsUneditableSelection(modelState.model, [
              followerTid,
            ]) &&
            modelState.model.setAttribute(
              followerTid,
              "data-dc-drag-follower",
              String(followerTid),
            );
        markBlockedDragElements(
          modelState.model,
          gesture.block,
          movingTid,
        );
        let elementCount = modelState.model.elementCount(),
          baselineIndexByElement = new Map<Element, number>(),
          movingElement = modelState.model.element(movingTid);
        for (let index = 0; index < elementCount; index++) {
          let element = modelState.model.element(index);
          element && baselineIndexByElement.set(element, index);
        }
        modelState.model.restamp();
        let currentToBaseline: number[] = [];
        for (let index = 0; index < elementCount; index++) {
          let element = modelState.model.element(index);
          currentToBaseline[index] = element ? (baselineIndexByElement.get(element) ?? index) : index;
        }
        gesture.currentToBaseline = currentToBaseline;
        gesture.maps[gesture.epoch] = currentToBaseline;
        gesture.epoch > deps.maxBaselineMaps &&
          (gesture.maps[gesture.epoch - deps.maxBaselineMaps] = undefined);
        gesture.movingCurrentTid = movingElement
          ? parseInt(
              movingElement.getAttribute("data-dc-tpl") ?? String(movingTid),
              10,
            )
          : movingTid;
        gesture.followerCurrent = new Map();
        for (let followerElement of followerElements) {
          let baselineIndex = baselineIndexByElement.get(followerElement),
            currentTid = parseInt(
              followerElement.getAttribute("data-dc-tpl") ?? "-1",
              10,
            );
          baselineIndex !== undefined &&
            currentTid >= 0 &&
            gesture.followerCurrent.set(baselineIndex, currentTid);
        }
        deps.pushLiveModel(deps.rootName, modelState);
        modelState.previewBaseline = gesture.baseline;
      }

interface CommitElementMoveGestureDependencies {
  clearScheduledTextWork(): void;
  epochBaselineMapping(gesture: unknown, requestedEpoch?: number): Record<number, number> | null;
  incrementSessionEpoch(): void;
  markModelDirty(templateName: string): void;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  pushUndoEdit(templateName: string, key: string, state: MoveTemplateState): unknown;
  revokeUndoEdit(state: MoveTemplateState, didPushUndo: unknown, previousRedoEntries: unknown): unknown;
  selectElements(templateName: string, tids: number[]): unknown;
  scheduleSelectionRepaint(): void;
  settleMoveAndRecoverTemplate(): void;
  readonly gestureBaselineRef: Ref<MoveGestureBaseline | null>;
  readonly frozenStyleCache: { forget(key: string): unknown };
  readonly pendingMovePreviewRef: Ref<MoveGestureBaseline | null>;
  readonly lastEditedTemplateRef: Ref<string | null>;
  getPreviewFrame(): PreviewTarget | null | undefined;
}

/** 画板内拖动元素松手时（收到 move 消息）运行：把元素移动到目标位置（重排或绝对定位，含同组与跟随元素），模型拒绝时回到基线，成功则记录撤销、标脏并重新选中移动后的元素。 */
export function commitElementMoveGesture(deps: CommitElementMoveGestureDependencies, message: unknown): void {
        // 预览帧提供事件对象，入口按 unknown 透传；下列断言恢复其载荷形状。
        if (((message as MoveGestureMessage).name || deps.rootName) !== deps.rootName) return;
        // 入口的 SessionModel 只声明了部分模型方法，实际模型具备拖动所需成员。
        let modelState = deps.modelRef.current.state(deps.rootName) as MoveTemplateState | null | undefined;
        if (!modelState) return void deps.settleMoveAndRecoverTemplate();
        // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
        deps.frozenStyleCache.forget((message as MoveGestureMessage).gestureKey ?? "");
        let gesture = deps.gestureBaselineRef.current,
          dragBlock: number[] | null | undefined =
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            (message as MoveGestureMessage).absolute || (message as MoveGestureMessage).alt
              ? null
              : gesture !== null && gesture.gestureKey === (message as MoveGestureMessage).gestureKey
                ? gesture.block
                : undefined,
          // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
          targetTid = (message as MoveGestureMessage).targetTid,
          position = (message as MoveGestureMessage).position,
          savedGesture = deps.pendingMovePreviewRef.current,
          positionedSet: Set<number> | undefined =
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            gesture !== null && gesture.gestureKey === (message as MoveGestureMessage).gestureKey
              ? gesture.positioned
              : savedGesture !== null && savedGesture.gestureKey === (message as MoveGestureMessage).gestureKey
                ? savedGesture.positioned
                : undefined;
        deps.pendingMovePreviewRef.current = null;
        if (
          !gesture &&
          savedGesture &&
          // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
          savedGesture.gestureKey === (message as MoveGestureMessage).gestureKey &&
          targetTid != null
        ) {
          // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
          let baselineMapping = deps.epochBaselineMapping(savedGesture, (message as MoveGestureMessage).epoch);
          baselineMapping && (targetTid = baselineMapping[targetTid] ?? targetTid);
        }
        if (gesture)
          if (
            ((modelState.previewBaseline = undefined),
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            !(message as MoveGestureMessage).absolute &&
              !(message as MoveGestureMessage).alt &&
              gesture.gestureKey === (message as MoveGestureMessage).gestureKey)
          ) {
            let lastFlow = gesture.lastFlow;
            modelState.model = modelState.model.rebuild(gesture.baseline);
            deps.gestureBaselineRef.current = null;
            if (
              !lastFlow ||
              (gesture.block
                ? modelState.model.isBlockInPlace(
                    gesture.block,
                    lastFlow.targetTid,
                    lastFlow.position,
                  )
                : modelState.model.isRenderedInPlace(
                    gesture.movingTid,
                    lastFlow.targetTid,
                    lastFlow.position,
                  ))
            ) {
              deps.pushLiveModel(deps.rootName, modelState);
              gesture.epoch > 0 && deps.scheduleSelectionRepaint();
              return;
            }
            targetTid = lastFlow.targetTid;
            position = lastFlow.position;
          } else {
            if (targetTid != null) {
              let baselineMapping = deps.epochBaselineMapping(
                gesture,
                // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
                (message as MoveGestureMessage).epoch,
              );
              baselineMapping && (targetTid = baselineMapping[targetTid] ?? targetTid);
            }
            modelState.model = modelState.model.rebuild(gesture.baseline);
            deps.gestureBaselineRef.current = null;
          }
        dragBlock === undefined &&
          (dragBlock = sameParentDropGroup(
            modelState.model,
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            (message as MoveGestureMessage).tid,
            (message as MoveGestureMessage).group,
          ));
        dragBlock && dragBlock[0] !== (message as MoveGestureMessage).tid && (dragBlock = null);
        let restoreLivePreview = (): void => {
            gesture &&
              (deps.pushLiveModel(deps.rootName, modelState),
              gesture.epoch > 0 && deps.scheduleSelectionRepaint());
          },
          moveRequest = {
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            tid: (message as MoveGestureMessage).tid,
            targetTid: targetTid,
            position: position,
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            alt: (message as MoveGestureMessage).alt === true,
            absolute: (message as MoveGestureMessage).absolute === true,
            breakout: (message as MoveGestureMessage).breakout,
            fixed: (message as MoveGestureMessage).fixed,
            absStyles: (message as MoveGestureMessage).absStyles,
            parentNeedsPositioning: (message as MoveGestureMessage).parentNeedsPositioning,
            previewPositioned: positionedSet,
            flatten: (message as MoveGestureMessage).flatten,
            followers: (message as MoveGestureMessage).followers,
            group: (message as MoveGestureMessage).group,
            block: dragBlock,
            previewBlock:
              gesture !== null &&
              // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
              gesture.gestureKey === (message as MoveGestureMessage).gestureKey &&
              !!gesture.block,
            clearPositioning: (message as MoveGestureMessage).clearPositioning,
            freezeStyle: (message as MoveGestureMessage).freezeStyle,
          },
          refusal: string | null = elementMoveRefusal(
            modelState.model,
            moveRequest,
          );
        if (
          refusal === "loop-driven" ||
          refusal === "model-refused" ||
          refusal === "in-place"
        ) {
          deps.pushLiveModel(deps.rootName, modelState);
          gesture && gesture.epoch > 0 && deps.scheduleSelectionRepaint();
          return;
        }
        if (refusal !== null) {
          restoreLivePreview();
          return;
        }
        let redo = modelState.redo,
          undoMark = deps.pushUndoEdit(
            deps.rootName,
            // 预览帧消息从入口按 unknown 透传，运行时是移动手势消息。
            (message as MoveGestureMessage).gestureKey ?? `move-${(message as MoveGestureMessage).tid}-${Date.now()}`,
            modelState,
          ),
          moveResult: MoveModelResult | null = moveModelElement(modelState, moveRequest);
        if (!moveResult) {
          deps.revokeUndoEdit(modelState, undoMark, redo);
          deps.pushLiveModel(deps.rootName, modelState);
          gesture && gesture.epoch > 0 && deps.scheduleSelectionRepaint();
          return;
        }
        let { newTid: newTid, groupTids: groupTids }: MoveModelResult = moveResult;
        deps.lastEditedTemplateRef.current = deps.rootName;
        deps.clearScheduledTextWork();
        deps.pushLiveModel(deps.rootName, modelState);
        deps.markModelDirty(deps.rootName);
        deps.incrementSessionEpoch();
        if (newTid >= 0) {
          let selectedTids: number[] = [
              newTid,
              ...groupTids.filter(
                (tid: number): boolean =>
                  tid !== newTid && tid >= 0,
              ),
            ],
            pickerTarget = deps.getPreviewFrame();
          pickerTarget &&
            setTimeout(
              (): void =>
                setPickerSelection(pickerTarget, selectedTids, deps.rootName),
              60,
            );
          deps.selectElements(deps.rootName, selectedTids);
        }
        let clearRedundantFrozenStyles = async (
          tid: number,
          element: Element,
          pinnedStyles: Map<string, string>,
          freezeStyle: unknown,
          isAfterPaint?: boolean,
        ): Promise<void> => {
          let pickerTarget = deps.getPreviewFrame(),
            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
            currentState = deps.modelRef.current.state(deps.rootName) as MoveTemplateState | null | undefined;
          if (
            !pickerTarget ||
            !currentState ||
            currentState.model.element(tid) !== element
          )
            return;
          let inspection: { readonly computed: Record<string, unknown> } | null = await inspectPickerSelection(
            pickerTarget,
            tid,
            deps.rootName,
            [...pinnedStyles.keys()],
            {
              unpinned: true,
              afterPaint: isAfterPaint,
            },
          );
          if (
            deps.modelRef.current.state(deps.rootName) !== currentState ||
            currentState.model.element(tid) !== element
          )
            return;
          if (!inspection) {
            isAfterPaint ||
              setTimeout((): void => {
                clearRedundantFrozenStyles(tid, element, pinnedStyles, freezeStyle, true);
              }, 300);
            return;
          }
          let propertiesToClear: string[] = frozenInheritedStyleEdits(
            pinnedStyles,
            inspection.computed,
            freezeStyle,
            (property: string): string =>
              // 保持原实现：缺失时与原来一样抛错。
              currentState.model.inlineStyleValue(tid!, property),
          );
          if (propertiesToClear.length !== 0) {
            for (let property of propertiesToClear)
              currentState.model.setStyleProperty(tid, property, null);
            deps.pushLiveModel(deps.rootName, currentState);
            deps.markModelDirty(deps.rootName);
            deps.incrementSessionEpoch();
          }
        };
        for (let pin of moveResult.pins)
          setTimeout((): void => {
            clearRedundantFrozenStyles(
              pin.tid,
              pin.el,
              pin.pinned,
              pin.freeze,
              false,
            );
          }, 120);
      }

