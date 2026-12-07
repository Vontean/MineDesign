import { DcTplAttribute } from "../html/authoring";
import { LayoutMoveElementsLeftRightTopConfig } from "../layout/move-elements";
import { ModelModelStateDataDcDraggingDataDcDragParentDataDcDragFollowerValues } from "../model/model-state";
import { claimLateGesture } from "./element-state";
import { containsUneditableSelection } from "../selection/element-order";
import { copySvgStrokeProperties } from "../svg/layout";
import { dispatchElementSessionGesture } from "./element-state";
import { displacedDropFollowers } from "../layout/move-elements";
import { elementMoveRefusal } from "../layout/move-elements";
import { freezeInheritedTextStyle } from "../layout/move-elements";
import { frozenInheritedStyleEdits } from "../css/edit-validation";
import { inspectPickerSelection } from "../picker/bridge";
import { inspectSvgArrow } from "../svg/arrows";
import { markBlockedDragElements } from "../inspector/editor";
import { moveModelElement } from "../layout/move-elements";
import { normalizePasteScale } from "../clipboard/layout-snapshots";
import { normalizeSvgElementSizing } from "../svg/layout";
import { normalizeSvgStrokeProperties } from "../clipboard/layout-snapshots";
import { parseCssTransform } from "../css/transforms";
import { resizeSvgArrow } from "../svg/layout";
import { restoreGroupPosition } from "../insert/targets";
import { sameParentDropGroup } from "../layout/move-elements";
import { serializeCssTransform } from "../css/transforms";
import { setModelElementRect } from "../svg/layout";
import { setPickerSelection } from "../picker/bridge";
import { setSvgLineEndpoints } from "../svg/layout";
import type { PreviewTarget, Ref } from "./selection-state";
import type { SessionSelection } from "../../contracts/canvas";
import type { SelectionModel } from "../selection/selection-model";

/** 尺寸与位置；缩放、线段端点与组变换共用。 */
interface GestureRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** 预览帧发来的手势消息；字段由消息类型决定，使用前逐项读取。 */
interface GestureMessage {
  readonly name?: string;
  readonly crop?: boolean;
  readonly tid: number;
  readonly gestureKey: string;
  readonly width?: number;
  readonly height?: number;
  readonly left?: number;
  readonly top?: number;
  readonly right?: number;
  readonly bottom?: number;
  readonly d: string;
  readonly unitScale?: number;
  readonly isArrow?: boolean;
  readonly paint?: unknown;
  readonly svgPaint?: unknown;
  readonly follower?: boolean;
  readonly styles: Record<string, string>;
}

/** 手势会读写的元素模型。 */
interface GestureModel extends SelectionModel {
  attribute(tid: number, name: string): string | null | undefined;
  inlineStyleAttr(tid: number): string;
  setInlineStyleAttr(tid: number, value: string): unknown;
  effectiveStyleValue(tid: number, property: string): string;
  childTids(tid: number): number[];
}

interface GestureTemplateState {
  model: GestureModel;
  readonly undo: unknown[];
}

/** 冻结样式缓存里本模块用到的方法。 */
interface FrozenStyleCacheView {
  forget(key: string): unknown;
  tids(key: string): readonly number[];
  baselineFor(key: string, tid: number): string | undefined;
  capture(key: string, tid: number, read: () => string): unknown;
}

interface UndoEditGroupView {
  name?: string;
  key?: string;
  at?: number;
}

/** 组变换成员：样式、角度或线段端点。 */
interface GroupTransformMember {
  readonly tid: number;
  readonly styles?: Record<string, string>;
  readonly fixed?: boolean;
  readonly angle?: number;
  readonly stroke?: GestureRect & {
    readonly d: string;
    readonly unitScale?: number;
    readonly paint?: unknown;
    readonly svgPaint?: unknown;
  };
}

interface CommitElementResizeGestureDependencies {
  incrementSessionEpoch(): void;
  markModelDirty(templateName: string): void;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  pushUndoEdit(templateName: string, key: string, state: unknown): unknown;
  selectElements(templateName: string, tids: number[]): unknown;
  settleMoveAndRecoverTemplate(): void;
  readonly frozenStyleCache: FrozenStyleCacheView;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly undoEditGroupRef: Ref<UndoEditGroupView | null>;
  readonly lastEditedTemplateRef: Ref<string | null>;
}

/** 画板内拖动缩放手柄结束时（收到 resize 消息）运行：把新的宽高与位置样式写入元素（裁剪模式下作用于裁剪目标），合并到本次手势的撤销记录并标脏。 */
export function commitElementResizeGesture(deps: CommitElementResizeGestureDependencies, message: unknown): void {
        // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
        if (((message as GestureMessage).name ?? deps.rootName) !== deps.rootName) return;
        // 入口的 SessionModel 只声明了部分模型方法，实际模型具备手势所需成员。
        let modelState = deps.modelRef.current.state(deps.rootName) as GestureTemplateState | null | undefined;
        if (!modelState) return void deps.settleMoveAndRecoverTemplate();
        let targetTid: number | null =
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            (message as GestureMessage).crop === true
              ? dispatchElementSessionGesture(
                  deps.rootName,
                  // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
                  message as GestureMessage,
                  modelState.model,
                  true,
                )
              // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
              : (message as GestureMessage).tid,
          targetElement: Element | null =
            targetTid === null ? null : modelState.model.element(targetTid);
        // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
        if (!targetElement && (message as GestureMessage).crop !== true) return;
        let lateEdits: unknown = claimLateGesture(
          deps.rootName,
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          (message as GestureMessage).tid,
          // 裁剪手势里目标元素可能为空，claimLateGesture 只做引用比较。
          targetElement!,
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          (message as GestureMessage).crop === true,
        );
        if (lateEdits === undefined || targetTid === null) {
          deps.pushLiveModel(deps.rootName, modelState);
          return;
        }
        let lastUndoMark = deps.undoEditGroupRef.current,
          isSameGesture: boolean =
            !!lastUndoMark &&
            lastUndoMark.name === deps.rootName &&
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            lastUndoMark.key === (message as GestureMessage).gestureKey;
        deps.frozenStyleCache.forget((message as GestureMessage).gestureKey ?? "");
        isSameGesture ||
          deps.pushUndoEdit(
            deps.rootName,
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            (message as GestureMessage).gestureKey ?? `resize-${(message as GestureMessage).tid}`,
            modelState,
          );
        // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
        (message as GestureMessage).width != null &&
          modelState.model.setStyleProperty(
            targetTid,
            "width",
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            `${(message as GestureMessage).width}px`,
          );
        (message as GestureMessage).height != null &&
          modelState.model.setStyleProperty(
            targetTid,
            "height",
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            `${(message as GestureMessage).height}px`,
          );
        (message as GestureMessage).left != null &&
          modelState.model.setStyleProperty(
            targetTid,
            "left",
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            `${(message as GestureMessage).left}px`,
          );
        (message as GestureMessage).top != null &&
          modelState.model.setStyleProperty(targetTid, "top", `${(message as GestureMessage).top}px`);
        (message as GestureMessage).right != null &&
          modelState.model.setStyleProperty(
            targetTid,
            "right",
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            `${(message as GestureMessage).right}px`,
          );
        (message as GestureMessage).bottom != null &&
          modelState.model.setStyleProperty(
            targetTid,
            "bottom",
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            `${(message as GestureMessage).bottom}px`,
          );
        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
        for (let [property, styleValue] of (lateEdits ?? []) as Array<[string, string]>)
          modelState.model.setStyleProperty(targetTid, property, styleValue);
        deps.lastEditedTemplateRef.current = deps.rootName;
        deps.pushLiveModel(deps.rootName, modelState);
        deps.markModelDirty(deps.rootName);
        deps.incrementSessionEpoch();
        let selection = deps.selectionRef.current;
        selection?.name === deps.rootName && deps.selectElements(deps.rootName, selection.tids);
      }

interface MoveStrokeEndpointInModelDependencies {
  incrementSessionEpoch(): void;
  markModelDirty(templateName: string): void;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  pushUndoEdit(templateName: string, key: string, state: unknown): unknown;
  selectElements(templateName: string, tids: number[]): unknown;
  settleMoveAndRecoverTemplate(): void;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly lastEditedTemplateRef: Ref<string | null>;
  getPreviewFrame(): PreviewTarget | null | undefined;
}

/** 拖动线条或箭头端点时（收到 strokeEndpoint 消息）运行：重新计算 SVG 线段端点、箭头和外框尺寸并写回模型，标脏后重新选中该图形。 */
export function moveStrokeEndpointInModel(deps: MoveStrokeEndpointInModelDependencies, message: unknown): void {
        // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
        if (((message as GestureMessage).name ?? deps.rootName) !== deps.rootName) return;
        // 入口的 SessionModel 只声明了部分模型方法，实际模型具备手势所需成员。
        let modelState = deps.modelRef.current.state(deps.rootName) as GestureTemplateState | null | undefined;
        if (!modelState) return void deps.settleMoveAndRecoverTemplate();
        if (
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          !modelState.model.element((message as GestureMessage).tid) ||
          modelState.model.tagName((message as GestureMessage).tid) !== "svg" ||
          !/^[MLCZE\d\s.,-]+$/i.test((message as GestureMessage).d)
        )
          return;
        // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
        let svgElement = modelState.model.element((message as GestureMessage).tid),
          arrow = svgElement
            ? inspectSvgArrow(svgElement)
            : null,
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          childTids = modelState.model.childTids((message as GestureMessage).tid),
          bareShaftTid: number | null =
            !arrow &&
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            (message as GestureMessage).unitScale === undefined &&
            (message as GestureMessage).isArrow !== true &&
            childTids.length === 1 &&
            modelState.model.tagName(childTids[0]) === "path" &&
            modelState.model.attribute(childTids[0], "transform") == null &&
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            modelState.model.attributes((message as GestureMessage).tid).preserveAspectRatio ===
              "none"
              ? childTids[0]
              : null;
        if (!svgElement || (!arrow && bareShaftTid == null)) {
          deps.pushLiveModel(deps.rootName, modelState);
          return;
        }
        let clampCoordinate = (coordinate?: unknown): number =>
            Number.isFinite(coordinate)
              // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
              ? Math.max(-1e6, Math.min(1e6, coordinate as number))
              : 0,
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          left = clampCoordinate((message as GestureMessage).left),
          top = clampCoordinate((message as GestureMessage).top),
          width = Math.max(1, clampCoordinate((message as GestureMessage).width)),
          height = Math.max(1, clampCoordinate((message as GestureMessage).height)),
          unitScale = normalizePasteScale(
            (message as GestureMessage).unitScale,
          );
        if (unitScale == null) {
          deps.pushLiveModel(deps.rootName, modelState);
          return;
        }
        deps.pushUndoEdit(
          deps.rootName,
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          (message as GestureMessage).gestureKey ?? `endpoint-${(message as GestureMessage).tid}`,
          modelState,
        );
        // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
        setModelElementRect(modelState.model, (message as GestureMessage).tid, {
          left: left,
          top: top,
          width: width,
          height: height,
        });
        let remappedTids: number[] | null = null,
          selectedElements: Element[] =
            deps.selectionRef.current?.name === deps.rootName
              ? deps.selectionRef.current.tids
                  .map(
                    (tid: number): Element | null | undefined =>
                      modelState.model.element(tid),
                  )
                  .filter((element: Element | null | undefined): element is Element => element != null)
              : [];
        if (bareShaftTid != null)
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          modelState.model.setAttribute(bareShaftTid, "d", (message as GestureMessage).d);
        else if (
          resizeSvgArrow(
            modelState.model,
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            (message as GestureMessage).tid,
            (message as GestureMessage).d,
            unitScale,
            normalizeSvgStrokeProperties((message as GestureMessage).paint),
            normalizeSvgStrokeProperties((message as GestureMessage).svgPaint),
          )?.restamped
        ) {
          let shaftElement: Element | null = null;
          for (let child of svgElement.children)
            child.tagName.toLowerCase() === "path" &&
              (shaftElement = child);
          remappedTids = [
            ...new Set(
              selectedElements
                .map((element: Element): number => {
                  let tid = parseInt(
                      element.getAttribute(DcTplAttribute) ?? "-1",
                      10,
                    ),
                    anchorElement: Element | null =
                      tid >= 0 &&
                      modelState.model.element(tid) === element
                        ? element
                        : shaftElement;
                  return anchorElement
                    ? parseInt(
                        anchorElement.getAttribute(DcTplAttribute) ?? "-1",
                        10,
                      )
                    : -1;
                })
                .filter((tid: number): boolean => tid >= 0),
            ),
          ];
        }
        deps.lastEditedTemplateRef.current = deps.rootName;
        deps.pushLiveModel(deps.rootName, modelState);
        deps.markModelDirty(deps.rootName);
        deps.incrementSessionEpoch();
        let selection = deps.selectionRef.current;
        if (selection?.name === deps.rootName) {
          let nextTids: number[] =
            remappedTids && remappedTids.length > 0 ? remappedTids : selection.tids;
          deps.selectElements(deps.rootName, nextTids);
          if (
            nextTids.length !== selection.tids.length ||
            nextTids.some(
              (tid?: number, index?: number): boolean =>
                // 保持原实现：缺失时与原来一样抛错。
                tid !== selection.tids[index!],
            )
          ) {
            let pickerTarget = deps.getPreviewFrame();
            pickerTarget &&
              setTimeout(
                (): void =>
                  setPickerSelection(
                    pickerTarget,
                    nextTids,
                    deps.rootName,
                  ),
                60,
              );
          }
        }
      }

interface ApplyLiveStylePreviewDependencies {
  readonly delegatedFileRef: Ref<string | null>;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  pushUndoEdit(templateName: string, key: string, state: unknown): unknown;
  readonly isStylePreviewPushScheduledRef: Ref<boolean>;
  readonly gestureBaselineRef: Ref<unknown>;
  readonly frozenStyleCache: FrozenStyleCacheView;
  readonly undoEditGroupRef: Ref<UndoEditGroupView | null>;
  readonly lastEditedTemplateRef: Ref<string | null>;
}

/** 画板内手势进行中（收到 stylePreview 消息）运行：首次变化时记下撤销点和元素原有的内联样式，把预览样式写入模型，并在下一帧把实时模型推送给代理画板。 */
export function applyLiveStylePreview(deps: ApplyLiveStylePreviewDependencies, message: unknown): void {
        // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
        if (((message as GestureMessage).name || deps.rootName) !== deps.rootName) return;
        // 入口的 SessionModel 只声明了部分模型方法，实际模型具备手势所需成员。
        let modelState = deps.modelRef.current.state(deps.rootName) as GestureTemplateState | null | undefined;
        if (
          !modelState ||
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          ((message as GestureMessage).crop === true &&
            dispatchElementSessionGesture(
              deps.rootName,
              // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
              message as GestureMessage,
              modelState.model,
            ) !== (message as GestureMessage).tid)
        )
          return;
        let gesture = deps.gestureBaselineRef.current as {
          gestureKey?: string;
          movingTid: number;
          movingCurrentTid: number;
          followerCurrent?: Map<number, number>;
        } | null,
          activeGesture =
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            gesture !== null && gesture.gestureKey === (message as GestureMessage).gestureKey
              ? gesture
              : null,
          followerTid: number | undefined =
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            activeGesture !== null && (message as GestureMessage).follower === true
              ? activeGesture.followerCurrent?.get((message as GestureMessage).tid)
              : undefined;
        if (
          activeGesture !== null &&
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          (message as GestureMessage).follower === true &&
          followerTid === undefined
        )
          return;
        let isMovingTarget: boolean =
            activeGesture !== null &&
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            ((message as GestureMessage).tid === activeGesture.movingTid || followerTid !== undefined),
          targetTid: number =
            activeGesture === null || !isMovingTarget
              // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
              ? (message as GestureMessage).tid
              : (followerTid ?? activeGesture.movingCurrentTid);
        if (
          !modelState.model.element(targetTid) ||
          containsUneditableSelection(modelState.model, [targetTid])
        )
          return;
        if (!isMovingTarget) {
          let undoMark = deps.undoEditGroupRef.current;
          undoMark &&
            undoMark.name === deps.rootName &&
            // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
            undoMark.key === (message as GestureMessage).gestureKey &&
            (undoMark.at = Date.now());
          deps.pushUndoEdit(deps.rootName, (message as GestureMessage).gestureKey, modelState);
          deps.frozenStyleCache.capture(
            (message as GestureMessage).gestureKey,
            targetTid,
            (): string => modelState.model.inlineStyleAttr(targetTid),
          );
        }
        let didChange: boolean = false;
        for (let [property, styleValue] of Object.entries(
          // 预览帧消息从入口按 unknown 透传，运行时是手势消息。
          (message as GestureMessage).styles,
        ))
          modelState.model.setStyleProperty(targetTid, property, styleValue) &&
            (didChange = true);
        didChange &&
          ((deps.lastEditedTemplateRef.current = deps.rootName),
          deps.delegatedFileRef.current &&
            !deps.isStylePreviewPushScheduledRef.current &&
            ((deps.isStylePreviewPushScheduledRef.current = true),
            requestAnimationFrame((): void => {
              deps.isStylePreviewPushScheduledRef.current = false;
              // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
              let latestState = deps.modelRef.current.state(deps.rootName) as GestureTemplateState | null | undefined;
              latestState && deps.pushLiveModel(deps.rootName, latestState);
            })));
      }

interface CommitElementGroupTransformDependencies {
  incrementSessionEpoch(): void;
  markModelDirty(templateName: string): void;
  readonly modelRef: Ref<{ state(templateName: string): unknown }>;
  onHistoryDrop?(direction: "undo" | "redo"): void;
  pushLiveModel(templateName: string, state: unknown): void;
  readonly rootName: string;
  pushUndoEdit(templateName: string, key: string, state: unknown): unknown;
  selectElements(templateName: string, tids: number[]): unknown;
  settleMoveAndRecoverTemplate(): void;
  readonly frozenStyleCache: FrozenStyleCacheView;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly undoEditGroupRef: Ref<UndoEditGroupView | null>;
  readonly lastEditedTemplateRef: Ref<string | null>;
}

/** 多选元素整体旋转或缩放结束时（收到 groupTransform 消息）运行：先把未参与的元素恢复为基线样式，再把各成员的新尺寸、位置、旋转或线段端点写回模型；没有有效成员时撤销本次记录。 */
export function commitElementGroupTransform(deps: CommitElementGroupTransformDependencies, groupId?: string,
        gestureKey?: string,
        artboardName?: string,
        members?: unknown): void {
        if ((artboardName ?? deps.rootName) !== deps.rootName) return;
        // 入口的 SessionModel 只声明了部分模型方法，实际模型具备手势所需成员。
        let modelState = deps.modelRef.current.state(deps.rootName) as GestureTemplateState | null | undefined;
        if (!modelState) return void deps.settleMoveAndRecoverTemplate();
        let resolvedKey = gestureKey ?? "",
          // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
          validMembers: GroupTransformMember[] = (members as GroupTransformMember[]).filter(
            (member: GroupTransformMember): boolean | null =>
              modelState.model.element(member.tid) &&
              !containsUneditableSelection(modelState.model, [
                member.tid,
              ]),
          ),
          values: Set<number> = new Set(
            validMembers
              .filter((member: GroupTransformMember): boolean => !member.stroke)
              .map((member: GroupTransformMember): number => member.tid),
          );
        for (let tid of deps.frozenStyleCache.tids(resolvedKey)) {
          if (values.has(tid) || !modelState.model.element(tid))
            continue;
          let baselineStyle = deps.frozenStyleCache.baselineFor(resolvedKey, tid);
          baselineStyle !== undefined &&
            modelState.model.setInlineStyleAttr(tid, baselineStyle);
        }
        let undoMark = deps.undoEditGroupRef.current,
          isSameGesture: boolean =
            !!undoMark &&
            undoMark.name === deps.rootName &&
            undoMark.key === resolvedKey;
        if (validMembers.length === 0) {
          isSameGesture &&
            (modelState.undo.pop(),
            deps.onHistoryDrop?.("undo"),
            (deps.undoEditGroupRef.current = null));
          deps.frozenStyleCache.forget(resolvedKey);
          deps.pushLiveModel(deps.rootName, modelState);
          return;
        }
        isSameGesture || deps.pushUndoEdit(deps.rootName, gestureKey ?? `group-${groupId}`, modelState);
        for (let member of validMembers) {
          if (member.stroke) {
            let svgElement =
                modelState.model.tagName(member.tid) === "svg"
                  ? modelState.model.element(member.tid)
                  : null,
              arrow = svgElement
                ? inspectSvgArrow(svgElement)
                : null,
              shaftTid: number =
                arrow && !arrow.legacy
                  ? parseInt(
                      arrow.shaft.getAttribute(DcTplAttribute) ??
                        "-1",
                      10,
                    )
                  : -1,
              endpoints: number[] = (
                /^M ([-\d.]+) ([-\d.]+) L ([-\d.]+) ([-\d.]+)$/.exec(
                  member.stroke.d,
                ) ?? []
              )
                .slice(1)
                .map(Number);
            if (
              shaftTid < 0 ||
              endpoints.length !== 4 ||
              endpoints.some(
                (coordinate: number): boolean => !Number.isFinite(coordinate),
              )
            )
              continue;
            setModelElementRect(
              modelState.model,
              member.tid,
              member.stroke,
            );
            normalizeSvgElementSizing(
              modelState.model,
              member.tid,
            );
            copySvgStrokeProperties(
              modelState.model,
              shaftTid,
              member.tid,
              member.stroke.unitScale,
              member.stroke.paint,
              member.stroke.svgPaint,
            );
            setSvgLineEndpoints(
              modelState.model,
              shaftTid,
              endpoints[0],
              endpoints[1],
              endpoints[2],
              endpoints[3],
            );
            continue;
          }
          let styles = member.styles ?? {},
            oppositeSide: Record<string, string> = {
              left: "right",
              right: "left",
              top: "bottom",
              bottom: "top",
            };
          if (
            ["left", "top", "right", "bottom"].some(
              (side: string): boolean => styles[side] !== undefined,
            )
          ) {
            let position = modelState.model.inlineStyleValue(
              member.tid,
              "position",
            );
            position !== "absolute" &&
              position !== "fixed" &&
              modelState.model.setStyleProperty(
                member.tid,
                "position",
                member.fixed ? "fixed" : "absolute",
              );
          }
          for (let [property, styleValue] of Object.entries(
            styles,
          )) {
            modelState.model.setStyleProperty(member.tid, property, styleValue);
            oppositeSide[property] &&
              modelState.model.setStyleProperty(
                member.tid,
                oppositeSide[property],
                null,
              );
          }
          if (member.angle !== undefined) {
            let transform = parseCssTransform(
              modelState.model.effectiveStyleValue(member.tid, "transform"),
            );
            if (transform)
              modelState.model.setStyleProperty(
                member.tid,
                "transform",
                serializeCssTransform({
                  ...transform,
                  rotate: {
                    value: Math.round(member.angle),
                    unit: "deg",
                  },
                }) || null,
              );
            else {
              let baselineStyle = deps.frozenStyleCache.baselineFor(
                gestureKey ?? "",
                member.tid,
              );
              baselineStyle !== undefined &&
                modelState.model.setInlineStyleAttr(member.tid, baselineStyle);
            }
          }
        }
        deps.frozenStyleCache.forget(gestureKey ?? "");
        deps.lastEditedTemplateRef.current = deps.rootName;
        deps.pushLiveModel(deps.rootName, modelState);
        deps.markModelDirty(deps.rootName);
        deps.incrementSessionEpoch();
        let selection = deps.selectionRef.current;
        selection?.name === deps.rootName && deps.selectElements(deps.rootName, selection.tids);
      }
