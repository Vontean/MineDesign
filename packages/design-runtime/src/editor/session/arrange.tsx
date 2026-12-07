import { COPY_MINEDESIGN_REF_HOTKEY } from "@minedesign/contracts/minedesign-ref";
import { ADrawnLineOrPathCannotMessage } from "../outline/annotations";
import { CouldnTDetachThisInstanceRightNowMessage } from "../components/detach";
import { CouldnTFindThisComponentSArtboardOnMessage } from "../components/detach";
import { CutValue } from "../accessibility/announcements";
import { downloadsWithheldMessage } from "../../platform/host-downloads";
import { FinishEditingThisDrawingSPointsToMessage } from "../geometry/flip-elements";
import { finishCroppingToFlipMessage as cropFlipRefusal } from "../geometry/flip-elements";
import { sameTidList } from "../inspector/editor";
import { selectOneElementForPngMessage } from "../inspector/editor";
import { selectOneElementForSvgMessage } from "../inspector/editor";
import { KeyboardEditActionsCutCopyPasteConfig } from "../keyboard/edit-actions";
import { OutlineAnnotationsLabel } from "../outline/annotations";
import { PartsOfThisComponentCanTBeMessage } from "../components/detach";
import { SelectionStackingEvery } from "../selection/stacking";
import { ThisInstanceCanTBeDetachedWhereMessage } from "../components/detach";
import { ThisInstanceIsnTShownOnTheMessage } from "../components/detach";
import { ViewOnlyYouCanInspectThisMessage } from "../outline/annotations";
import { activeCropElement } from "./element-state";
import { announce } from "../accessibility/announcer";
import { canFlipSelection } from "../geometry/flip-elements";
import { canMovePositionedSelection } from "../selection/nudge";
import { commonSelectedAncestor } from "../layout/grouping";
import { detachComponentRefusal } from "../components/detach";
import { detachImportedComponent } from "../components/detach";
import { detachableComponentProps } from "../components/detach";
import { emptyArtboardDropTarget } from "../insert/drop-targets";
import { flipDirectionAnnouncement } from "../accessibility/announcements";
import { flipModelSelection } from "../geometry/flip-elements";
import { getPickerComponentScript } from "../picker/inspection";
import { groupModelElements } from "../layout/grouping";
import { importedComponentName } from "../components/detach";
import { inspectFlipSelection } from "../geometry/flip-elements";
import { inspectGroupLayout } from "../layout/grouping";
import { inspectPickerSelection } from "../picker/bridge";
import { isDetachableDcImport } from "../components/detach";
import { isEditableComponentName } from "../media/object-crop";
import { normalizeComputedStyleCarry } from "../clipboard/layout-snapshots";
import { parseDcHtmlDocument } from "../html/dc-document";
import { partialFlipMessage } from "../geometry/flip-elements";
import { promoteSvgShapeToRoot } from "../selection/element-order";
import { promotedSvgSelection } from "../selection/tree-navigation";
import { selectInstanceMessage } from "../components/detach";
import { selectedElementsInDocumentOrder } from "../selection/element-order";
import { selectedRootElementIds } from "../selection/element-order";
import { selectionDetachRefusal } from "../components/detach";
import { selectionUngroupRefusal } from "../layout/ungrouping";
import { setPickerSelection } from "../picker/bridge";
import { stackingAnnouncement } from "../accessibility/announcements";
import { supportsClipboardImages } from "../clipboard/png-copy";
import type { PreviewTarget, Ref } from "./selection-state";
import type { SessionSelection } from "../../contracts/canvas";
import type { PreviewHandle } from "../../contracts/geometry";
import type { GroupLayoutCapture } from "../../contracts/layout-group";
import type { SelectionModel } from "../selection/selection-model";
import type { DetachContentModel } from "../components/detach";
import type { FlipInspection } from "../geometry/flip-elements";
import type {
  ArrangeModel,
  ArrangeModelStore,
  ArrangeTemplateState,
  ContextActionView,
  DetachCheck,
  DetachScriptInfo,
  InspectionView,
} from "../../contracts/session-editor";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { ungroupElementRefusal } from "../layout/ungrouping";
import { ungroupModelElement } from "../layout/ungrouping";







interface DuplicateSelectionContext {
  readonly view: {
    incrementSessionEpoch(): void;
    getPreviewFrame(): PreviewTarget | null | undefined;
  };
  readonly model: {
    markModelDirty(templateName: string): void;
    readonly modelRef: Ref<ArrangeModelStore>;
    pushLiveModel(templateName: string, state: unknown): void;
    readonly readOnlyRef: Ref<boolean>;
    readonly rootName: string;
    readonly lastEditedTemplateRef: Ref<string | null>;
  };
  readonly history: {
    pushUndoEdit(templateName: string, key: string, state: unknown): unknown;
    revokeUndoEdit(state: unknown, didPushUndo: unknown, previousRedoEntries: unknown): unknown;
  };
  readonly selection: {
    selectElements(templateName: string, tids: number[]): unknown;
    retargetSelection(state: unknown, tids: number[]): boolean;
    readonly selectionRef: Ref<SessionSelection | null>;
    notePendingHighlight(): void;
  };
}

/** 按 Cmd+D 或选择“复制一份”时运行：在模型中逐个复制选中的顶层元素，记录撤销、推送实时模型并选中新副本。 */
export function duplicateSelectedModelElements(deps: DuplicateSelectionContext): void {
      let current = deps.selection.selectionRef.current;
      if (
        !current ||
        deps.model.readOnlyRef.current ||
        current.name !== deps.model.rootName ||
        current.tids.length === 0
      )
        return;
      let modelState = deps.model.modelRef.current.state(deps.model.rootName);
      if (!modelState) return;
      let rootTids: number[] = selectedRootElementIds(
        modelState.model,
        [
          ...new Set<number>(
            current.tids
              .filter(
                (tid: number): boolean =>
                  modelState.model.element(tid) != null,
              )
              .map(
                (tid: number): number =>
                  promoteSvgShapeToRoot(modelState.model, tid),
              ),
          ),
        ],
      );
      if (rootTids.length === 0) return;
      let redo = modelState.redo,
        undoMark = deps.history.pushUndoEdit(
          deps.model.rootName,
          `duplicate-${Date.now()}`,
          modelState,
        ),
        duplicateElements = rootTids
          .map(
            (tid: number): Element | null | undefined =>
              modelState.model.duplicateElement(tid),
          )
          .filter((element: Element | null | undefined): element is Element => element != null);
      if (duplicateElements.length === 0) {
        deps.history.revokeUndoEdit(modelState, undoMark, redo);
        return;
      }
      modelState.model.restamp();
      let duplicateTids: number[] = duplicateElements
        .map(
          (element: Element): number =>
            parseInt(element.getAttribute("data-dc-tpl") ?? "-1", 10),
        )
        .filter((tid: number): boolean => tid >= 0);
      deps.model.lastEditedTemplateRef.current = deps.model.rootName;
      deps.model.pushLiveModel(deps.model.rootName, modelState);
      deps.model.markModelDirty(deps.model.rootName);
      deps.view.incrementSessionEpoch();
      if (duplicateTids.length > 0) {
        let pickerTarget = deps.view.getPreviewFrame(),
          pushResult: boolean = deps.selection.retargetSelection(modelState, duplicateTids);
        deps.selection.selectElements(deps.model.rootName, duplicateTids);
        pushResult && deps.selection.notePendingHighlight();
        pickerTarget &&
          setTimeout((): void => {
            let latestSelection = deps.selection.selectionRef.current;
            latestSelection?.name === deps.model.rootName &&
              sameTidList(latestSelection.tids, duplicateTids) &&
              setPickerSelection(pickerTarget, duplicateTids, deps.model.rootName);
          }, 60);
      }
    }









interface StructuralEditContext {
  readonly modelRef: Ref<ArrangeModelStore>;
  readonly readOnlyRef: Ref<boolean>;
  readonly rootName: string;
  showToast(message: string, variant?: string): void;
  pushUndoEdit(templateName: string, key: string, state: unknown): unknown;
  revokeUndoEdit(state: unknown, didPushUndo: unknown, previousRedoEntries: unknown): unknown;
  commitStructuralEdit(state: unknown, elements: unknown, message?: string): unknown;
  readonly selectionRef: Ref<SessionSelection | null>;
  getPreviewFrame(): PreviewTarget | null | undefined;
}

/** 选择“编组”时运行：检查选中元素是否同属一个可编组的父级，把它们包进一个新容器并按原有布局计算容器尺寸与定位，无法编组时提示原因。 */
export async function groupSelectedModelElements(deps: StructuralEditContext): Promise<void> {
      let current = deps.selectionRef.current;
      if (
        !current ||
        deps.readOnlyRef.current ||
        current.name !== deps.rootName ||
        current.tids.length === 0
      )
        return;
      let modelState = deps.modelRef.current.state(deps.rootName);
      if (!modelState) return;
      let orderedTids: number[] = selectedElementsInDocumentOrder(
          modelState.model,
          selectedRootElementIds(modelState.model, [
            ...new Set<number>(
              current.tids.map(
                (tid: number): number =>
                  promoteSvgShapeToRoot(modelState.model, tid),
              ),
            ),
          ]),
        ),
        hasSingleParent: boolean =
          new Set(
            orderedTids.map(
              (tid: number): number | null => modelState.model.parentTid(tid),
            ),
          ).size === 1,
        model = modelState.model,
        elements: Array<Element | null | undefined> = orderedTids.map(
          (tid: number): Element | null | undefined => model.element(tid),
        ),
        pickerTarget = deps.getPreviewFrame(),
        parentTid: number | null = hasSingleParent
          ? modelState.model.parentTid(orderedTids[0])
          : null,
        inspections: Array<InspectionView | null> = pickerTarget
          ? await Promise.all(
              orderedTids.map(
                (tid: number): Promise<InspectionView | null> =>
                  inspectPickerSelection(
                    pickerTarget,
                    tid,
                    deps.rootName,
                    ["position", "left", "top", "width", "height"],
                  ),
              ),
            )
          : [],
        parentInspection: InspectionView | null =
          pickerTarget && parentTid != null
            ? await inspectPickerSelection(
                pickerTarget,
                parentTid,
                deps.rootName,
                [
                  "display",
                  "flexDirection",
                  "gap",
                  "justifyContent",
                  "alignItems",
                ],
              )
            : null,
        toCleanString = (text: string | undefined): string =>
          (typeof text == "string" ? text : "").replace(/"/g, "'"),
        carriedStyle: Record<string, string> = normalizeComputedStyleCarry({
          display: toCleanString(parentInspection?.computed.display),
          "flex-direction": toCleanString(parentInspection?.computed.flexDirection),
          gap: toCleanString(parentInspection?.computed.gap),
          "justify-content": toCleanString(parentInspection?.computed.justifyContent),
          "align-items": toCleanString(parentInspection?.computed.alignItems),
        }),
        parentDisplay: string = carriedStyle.display ?? "",
        parentLayoutStyle: string = parentDisplay.includes("flex")
          ? `; display: ${parentDisplay}; flex-direction: ${carriedStyle["flex-direction"] || "row"}; gap: ${carriedStyle.gap || "0px"}; justify-content: ${carriedStyle["justify-content"] || "flex-start"}; align-items: ${carriedStyle["align-items"] || "stretch"}`
          : "",
        toNumber = (text: string | undefined): number => {
          let parsedNumber: number = parseFloat(text ?? "");
          return Number.isFinite(parsedNumber) ? parsedNumber : 0;
        },
        isOutOfFlow = (inspection?: InspectionView | null): boolean =>
          !!inspection &&
          (inspection.computed.position === "absolute" ||
            inspection.computed.position === "fixed");
      if (!hasSingleParent && inspections.some(isOutOfFlow)) {
        let groupLayout: Array<GroupLayoutCapture | null> | null | undefined = pickerTarget
            ? await inspectGroupLayout(
                pickerTarget,
                deps.rootName,
                orderedTids,
                commonSelectedAncestor(modelState.model, orderedTids),
              )
            : null,
          latestSelection = deps.selectionRef.current;
        if (
          latestSelection?.name !== current.name ||
          latestSelection.tids.join() !== current.tids.join() ||
          deps.readOnlyRef.current ||
          deps.modelRef.current.state(deps.rootName) !== modelState ||
          modelState.model !== model ||
          orderedTids.some(
            (tid?: number, elementIndex?: number): boolean =>
              // 保持原实现：缺失时与原来一样抛错。
              model.element(tid!) !== elements[elementIndex!],
          )
        )
          return;
        if (groupLayout === undefined) {
          deps.showToast(uiMessage("inspector.session.couldnTGroupTheseRight"));
          return;
        }
        let layouts: GroupLayoutCapture[] =
          groupLayout?.filter((layout: GroupLayoutCapture | null): layout is GroupLayoutCapture => layout !== null) ??
          [];
        if (layouts.length !== orderedTids.length) {
          deps.showToast(uiMessage("inspector.session.canTGroupTheseElements"));
          return;
        }
        if (layouts.some((layout: GroupLayoutCapture): boolean => !layout.liftable)) {
          deps.showToast(uiMessage("inspector.session.listItemsAndTableCells"));
          return;
        }
        if (
          layouts.some(
            (layout: GroupLayoutCapture): boolean => layout.position === "fixed",
          )
        ) {
          deps.showToast(uiMessage("inspector.session.canTGroupTheseOne"));
          return;
        }
        if (layouts.some((layout: GroupLayoutCapture): unknown => layout.transformed)) {
          deps.showToast(
            uiMessage("inspector.session.canTGroupTheseOne2"),
          );
          return;
        }
        let savedRedo = modelState.redo,
          nestedUndoMark = deps.pushUndoEdit(
            deps.rootName,
            `group-${Date.now()}`,
            modelState,
          ),
          groupTid: Element | null = groupModelElements(
            modelState.model,
            orderedTids,
            layouts,
          );
        if (!groupTid) {
          deps.revokeUndoEdit(modelState, nestedUndoMark, savedRedo);
          deps.showToast(uiMessage("inspector.session.canTGroupTheseElements"));
          return;
        }
        deps.commitStructuralEdit(modelState, [groupTid]);
        return;
      }
      if (
        deps.readOnlyRef.current ||
        deps.modelRef.current.state(deps.rootName) !== modelState ||
        modelState.model !== model ||
        orderedTids.some(
          (tid: number, elementIndex: number): boolean =>
            model.element(tid) !== elements[elementIndex],
        )
      ) {
        deps.readOnlyRef.current ||
          deps.showToast(uiMessage("inspector.session.couldnTGroupTheseRight"));
        return;
      }
      let isAllAbsolute: boolean =
          inspections.length === orderedTids.length && inspections.every(isOutOfFlow),
        redo = modelState.redo,
        undoMark = deps.pushUndoEdit(
          deps.rootName,
          `group-${Date.now()}`,
          modelState,
        ),
        wrapperHtml: string = `<div data-dc-group style="box-sizing: border-box${parentLayoutStyle}"></div>`,
        minLeft = 0,
        minTop = 0;
      if (isAllAbsolute) {
        minLeft = Math.min(
          ...inspections.map(
            (inspection?: InspectionView | null): number => toNumber(inspection?.computed.left),
          ),
        );
        minTop = Math.min(
          ...inspections.map(
            (inspection?: InspectionView | null): number => toNumber(inspection?.computed.top),
          ),
        );
        let maxRight = Math.max(
            ...inspections.map(
              (inspection?: InspectionView | null): number =>
                toNumber(inspection?.computed.left) +
                toNumber(inspection?.computed.width),
            ),
          ),
          maxBottom = Math.max(
            ...inspections.map(
              (inspection?: InspectionView | null): number =>
                toNumber(inspection?.computed.top) +
                toNumber(inspection?.computed.height),
            ),
          );
        wrapperHtml = `<div data-dc-group style="box-sizing: border-box; position: absolute; left: ${Math.round(minLeft)}px; top: ${Math.round(minTop)}px; width: ${Math.round(maxRight - minLeft)}px; height: ${Math.round(maxBottom - minTop)}px"></div>`;
      }
      let wrapperTid = modelState.model.wrapElements(orderedTids, wrapperHtml);
      if (!wrapperTid) {
        deps.revokeUndoEdit(modelState, undoMark, redo);
        deps.showToast(uiMessage("inspector.session.canTGroupTheseElements"));
        return;
      }
      isAllAbsolute &&
        orderedTids.forEach((tid: number, elementIndex: number): void => {
          let inspection = inspections[elementIndex];
          inspection &&
            (modelState.model.setStyleProperty(
              tid,
              "left",
              `${Math.round(toNumber(inspection.computed.left) - minLeft)}px`,
            ),
            modelState.model.setStyleProperty(
              tid,
              "top",
              `${Math.round(toNumber(inspection.computed.top) - minTop)}px`,
            ),
            modelState.model.setStyleProperty(tid, "right", null),
            modelState.model.setStyleProperty(tid, "bottom", null));
        });
      deps.commitStructuralEdit(modelState, [wrapperTid]);
    }

/** 选择“解除组件实例”时运行：确认选中的是可解除的组件实例并读取组件源文件，把实例替换为展开后的普通标记，必要时带上依赖资源，无法解除时提示原因。 */
export async function detachSelectedComponentInstances(deps: StructuralEditContext): Promise<void> {
      let current = deps.selectionRef.current;
      if (
        !current ||
        deps.readOnlyRef.current ||
        current.name !== deps.rootName ||
        current.tids.length === 0
      )
        return;
      let modelState = deps.modelRef.current.state(deps.rootName);
      if (!modelState) return;
      let model = modelState.model,
        orderedTids: number[] = selectedElementsInDocumentOrder(
          model,
          selectedRootElementIds(model, current.tids),
        ),
        detachableTids: number[] = orderedTids.filter(
          (tid: number): boolean =>
            isDetachableDcImport(model, tid),
        );
      if (detachableTids.length === 0)
        return void deps.showToast(
          selectionDetachRefusal(model, orderedTids) ??
            selectInstanceMessage(),
        );
      let elements: Array<Element | null | undefined> = detachableTids.map(
          (tid: number): Element | null | undefined => model.element(tid),
        ),
        pickerTarget = deps.getPreviewFrame(),
        componentChecks = await Promise.all(
          detachableTids.map(async (tid: number): Promise<DetachCheck> => {
            let componentName: string = importedComponentName(
              model.attributes(tid),
            );
            if (
              !isEditableComponentName(componentName) ||
              componentName === deps.rootName
            )
              return {
                blocked: CouldnTFindThisComponentSArtboardOnMessage(),
              };
            let outcome: string = (
                await deps.modelRef.current.entryCheck(componentName)
              ).outcome,
              componentState = deps.modelRef.current.state(componentName);
            if (
              !componentState ||
              componentState.path.replace(/[^/]*$/, "") !==
                modelState.path.replace(/[^/]*$/, "")
            )
              return {
                blocked: CouldnTFindThisComponentSArtboardOnMessage(),
              };
            if (
              ![
                "cold",
                "fresh",
                "rebuilt",
                "self-write",
                "src-advanced",
              ].includes(outcome)
            )
              return {
                blocked: CouldnTDetachThisInstanceRightNowMessage(),
              };
            let componentModel = componentState.model,
              componentScript: string =
                parseDcHtmlDocument(componentState.src)?.js ?? "";
            if (/componentDidMount|this\.state\b/.test(componentScript))
              return {
                blocked: PartsOfThisComponentCanTBeMessage(),
              };
            let scriptInfo: DetachScriptInfo | "missing" | "big" | null = pickerTarget
              ? await getPickerComponentScript(
                  pickerTarget,
                  componentName,
                  detachableComponentProps(
                    model.attributes(tid),
                  ),
                )
              : null;
            return scriptInfo === "missing"
              ? {
                  blocked: ThisInstanceIsnTShownOnTheMessage(),
                }
              : scriptInfo === "big"
                ? {
                    blocked: PartsOfThisComponentCanTBeMessage(),
                  }
                : !scriptInfo ||
                    (!scriptInfo.hasLogic && componentScript.trim() !== "") ||
                    deps.modelRef.current.state(componentName) !== componentState ||
                    componentState.model !== componentModel
                  ? {
                      blocked:
                        CouldnTDetachThisInstanceRightNowMessage(),
                    }
                  : {
                      // 组件模型在运行时具备解除组件实例所需的文档方法。
                      model: componentModel as DetachContentModel,
                      // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                      vals: scriptInfo.vals as Record<string, unknown>,
                      // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                      held: scriptInfo.held as string[],
                    };
          }),
        ),
        latestSelection = deps.selectionRef.current;
      if (
        latestSelection?.name !== current.name ||
        latestSelection.tids.join() !== current.tids.join() ||
        deps.readOnlyRef.current ||
        deps.modelRef.current.state(deps.rootName) !== modelState ||
        modelState.model !== model ||
        detachableTids.some(
          (tid: number, elementIndex: number): boolean =>
            model.element(tid) !== elements[elementIndex],
        )
      )
        return;
      let hasComponentChanged = (
        check: DetachCheck,
        tid: number,
      ): boolean =>
        !("blocked" in check) &&
        deps.modelRef.current.state(
          importedComponentName(model.attributes(tid)),
        )?.model !== check.model;
      if (
        componentChecks.some(
          (check: DetachCheck, elementIndex: number): boolean =>
            hasComponentChanged(check, detachableTids[elementIndex]),
        )
      )
        return void deps.showToast(
          CouldnTDetachThisInstanceRightNowMessage(),
        );
      let redo = modelState.redo,
        undoMark = deps.pushUndoEdit(
          deps.rootName,
          `detach-${Date.now()}`,
          modelState,
        ),
        detachedElements: Array<Element | null | undefined> = [],
        survivedReparseBefore: boolean = model.survivesReparse(),
        blockedImport: number | undefined = orderedTids.find(
          (tid: number): boolean =>
            model.tagName(tid) === "dc-import" &&
            !isDetachableDcImport(model, tid),
        ),
        firstRefusal: string | undefined =
          blockedImport != null
            ? detachComponentRefusal(model, blockedImport)
            : undefined;
      detachableTids.forEach((tid: number, elementIndex: number): void => {
        let check = componentChecks[elementIndex],
          detachResult: DetachCheck =
            "blocked" in check
              ? check
              : detachImportedComponent(model, tid, check as { model: DetachContentModel; vals: Record<string, unknown>; held: string[] }),
          insertedElements: Array<Element | null | undefined> | null =
            detachResult.blocked === undefined
              // 保持原实现：缺失时与原来一样抛错。
              ? model.insertHtml(detachResult.html!, tid, "before")
              : null;
        if (detachResult.blocked !== undefined || !insertedElements) {
          firstRefusal ??=
            detachResult.blocked ??
            CouldnTDetachThisInstanceRightNowMessage();
          return;
        }
        let breaksReparse: boolean = survivedReparseBefore && !model.survivesReparse();
        if (breaksReparse || !model.carryHelmet(detachResult.assets)) {
          // 保持原实现：缺失时与原来一样抛错。
          for (let element of insertedElements) element!.remove();
          firstRefusal ??= breaksReparse
            ? ThisInstanceCanTBeDetachedWhereMessage()
            : PartsOfThisComponentCanTBeMessage();
          return;
        }
        model.removeElement(tid);
        detachResult.atomics && model.ensureHelmetAtomics();
        detachedElements.push(...insertedElements);
      });
      firstRefusal !== undefined &&
        deps.showToast(
          detachedElements.length === 0
            ? firstRefusal
            : `${firstRefusal.replace(/\.?$/, ".")} ${detachedElements.length} of ${orderedTids.filter((tid: number): boolean => model.tagName(tid) === "dc-import").length} instances ${detachedElements.length === 1 ? "was" : "were"} detached.`,
        );
      if (detachedElements.length === 0) {
        deps.revokeUndoEdit(modelState, undoMark, redo);
        return;
      }
      deps.commitStructuralEdit(
        modelState,
        detachedElements,
        detachedElements.length === 1
          ? uiMessage("inspector.session.detachedAComponentInstanceInto")
          : `detached ${detachedElements.length} component instances into plain markup`,
      );
    }

/** 选择“取消编组”时运行：检查选中的容器可以拆开，把子元素提升到父级并移除容器，记录撤销；无法取消编组时提示。 */
export async function ungroupSelectedModelElements(deps: StructuralEditContext): Promise<void> {
      let current = deps.selectionRef.current;
      if (
        !current ||
        deps.readOnlyRef.current ||
        current.name !== deps.rootName ||
        current.tids.length === 0
      )
        return;
      let modelState = deps.modelRef.current.state(deps.rootName);
      if (!modelState) return;
      let model = modelState.model,
        refusal: string | undefined = selectionUngroupRefusal(
          model,
          current.tids,
        );
      if (refusal !== undefined)
        return void deps.showToast(
          refusal.endsWith(".") ? refusal : refusal + ".",
        );
      let ungroupableTids: number[] = selectedRootElementIds(
          model,
          current.tids,
        ).filter(
          (tid: number): boolean =>
            ungroupElementRefusal(model, tid) === undefined,
        ),
        elementPairs: Array<[number, Element | null | undefined]> = ungroupableTids
          .flatMap(
            (tid: number): number[] => [tid, ...model.childTids(tid)],
          )
          .map((tid: number): [number, Element | null | undefined] => [tid, model.element(tid)]),
        pickerTarget = deps.getPreviewFrame(),
        childLayouts: Array<Map<number, GroupLayoutCapture> | undefined> = await Promise.all(
          ungroupableTids.map(async (tid: number): Promise<Map<number, GroupLayoutCapture> | undefined> => {
            let childTids = model.childTids(tid),
              layouts: Array<GroupLayoutCapture | null> | null | undefined =
                pickerTarget && childTids.length > 0
                  ? await inspectGroupLayout(
                      pickerTarget,
                      deps.rootName,
                      childTids,
                      commonSelectedAncestor(model, [tid]),
                      false,
                    )
                  : null;
            return layouts === undefined
              ? undefined
              : new Map(
                  childTids.flatMap(
                    (childTid: number, elementIndex: number): Array<[number, GroupLayoutCapture]> =>
                      layouts?.[elementIndex]
                        // 前置已判断该下标的布局存在，取值时与原实现一样直接读取。
                        ? [[childTid, layouts[elementIndex]!]]
                        : [],
                  ),
                );
          }),
        ),
        latestSelection = deps.selectionRef.current;
      if (
        latestSelection?.name !== current.name ||
        latestSelection.tids.join() !== current.tids.join() ||
        deps.readOnlyRef.current ||
        deps.modelRef.current.state(deps.rootName) !== modelState ||
        modelState.model !== model ||
        elementPairs.some(
          ([tid, element]: [number, Element | null | undefined]): boolean =>
            model.element(tid) !== element,
        )
      )
        return;
      if (childLayouts.some((layout?: Map<number, GroupLayoutCapture>): boolean => layout === undefined)) {
        deps.showToast(uiMessage("inspector.session.couldnTUngroupTheseRight"));
        return;
      }
      let redo = modelState.redo,
        undoMark = deps.pushUndoEdit(
          deps.rootName,
          `ungroup-${Date.now()}`,
          modelState,
        ),
        resultTids: Element[] = [],
        flag: boolean = false;
      ungroupableTids.forEach((tid: number, elementIndex: number): void => {
        let liftedTids = ungroupModelElement(
          model,
          tid,
          childLayouts[elementIndex] ?? null,
        );
        liftedTids && (resultTids.push(...liftedTids), (flag = true));
      });
      if (!flag) {
        deps.revokeUndoEdit(modelState, undoMark, redo);
        return;
      }
      deps.commitStructuralEdit(modelState, resultTids);
    }

interface FlipSelectionContext {
  readonly modelRef: Ref<ArrangeModelStore>;
  readonly readOnlyRef: Ref<boolean>;
  readonly rootName: string;
  showToast(message: string): void;
  readonly toolRef: Ref<string>;
  pushUndoEdit(templateName: string, key: string, state: unknown): unknown;
  revokeUndoEdit(state: unknown, didPushUndo: unknown, previousRedoEntries: unknown): unknown;
  selectElements(templateName: string, tids: number[]): unknown;
  applyModelStyleChanges(selection: SessionSelection | null, state: unknown): unknown;
  readonly selectionRef: Ref<SessionSelection | null>;
  getPreviewFrame(): PreviewTarget | null | undefined;
  cacheFeedbackLabel(label: string, key?: string): unknown;
}

/** 水平或垂直翻转选中元素时运行：排除矢量编辑与裁剪中的情况，读取当前姿态后在模型中翻转，部分元素无法翻转时提示并播报翻转方向。 */
export async function flipSelectedModelElements(deps: FlipSelectionContext, axis: "horizontal" | "vertical"): Promise<void> {
        let current = deps.selectionRef.current;
        if (
          !current ||
          deps.readOnlyRef.current ||
          current.name !== deps.rootName ||
          current.tids.length === 0
        )
          return;
        let blockReason: string | undefined =
          deps.toolRef.current === "vector"
            ? FinishEditingThisDrawingSPointsToMessage()
            : activeCropElement() !== null
              ? cropFlipRefusal()
              : undefined;
        if (blockReason !== undefined) return void deps.showToast(blockReason + ".");
        let modelState = deps.modelRef.current.state(deps.rootName);
        if (!modelState) return;
        let model = modelState.model,
          elements: Array<Element | null | undefined> = current.tids.map(
            (tid: number): Element | null | undefined => model.element(tid),
          ),
          pickerTarget = deps.getPreviewFrame(),
          poses: ReadonlyMap<number, FlipInspection> = await inspectFlipSelection(
            model,
            current.tids,
            (
              tid: number,
              properties: string[],
              isAfterPaint: boolean,
            ): Promise<unknown> =>
              pickerTarget
                ? inspectPickerSelection(
                    pickerTarget,
                    tid,
                    deps.rootName,
                    properties,
                    {
                      pose: true,
                      afterPaint: isAfterPaint,
                    },
                  )
                : Promise.resolve(null),
          ),
          latestSelection = deps.selectionRef.current;
        if (
          deps.readOnlyRef.current ||
          deps.toolRef.current === "vector" ||
          activeCropElement() !== null ||
          latestSelection?.name !== current.name ||
          latestSelection.tids.join() !== current.tids.join() ||
          deps.modelRef.current.state(deps.rootName) !== modelState ||
          modelState.model !== model ||
          current.tids.some(
            (tid?: number, elementIndex?: number): boolean =>
              // 保持原实现：缺失时与原来一样抛错。
              model.element(tid!) !== elements[elementIndex!],
          )
        )
          return;
        let redo = modelState.redo,
          undoMark = deps.pushUndoEdit(
            deps.rootName,
            `flip-${Date.now()}`,
            modelState,
          ),
          { flipped: flippedTids, refused: refusal }: { flipped: number[]; refused?: string } = flipModelSelection(model, current.tids, axis, poses);
        refusal !== undefined &&
          deps.showToast(
            partialFlipMessage(refusal, flippedTids.length > 0),
          );
        if (flippedTids.length === 0)
          return void deps.revokeUndoEdit(modelState, undoMark, redo);
        deps.applyModelStyleChanges(latestSelection, modelState);
        deps.selectElements(deps.rootName, latestSelection.tids);
        announce(flipDirectionAnnouncement(axis));
        deps.cacheFeedbackLabel(
          `${modelState.path}: flipped ${flippedTids.length > 1 ? `${flippedTids.length} elements` : (model.tagName(flippedTids[0]) ?? "element")} ${axis === "horizontal" ? "horizontally" : "vertically"}`,
        );
      }

/** 选择“包进 Flex/Grid”时运行：把选中元素包进一个自动布局容器（flex 或 grid），按元素原位置推断方向、排序与间距，记录撤销；无法包裹时提示。 */
export async function wrapSelectionInAutoLayout(deps: StructuralEditContext, layoutKind: string = "flex"): Promise<void> {
        let current = deps.selectionRef.current;
        if (
          !current ||
          deps.readOnlyRef.current ||
          current.name !== deps.rootName ||
          current.tids.length === 0
        )
          return;
        let modelState = deps.modelRef.current.state(deps.rootName);
        if (!modelState) return;
        let rootTids: number[] = [
            ...new Set(
              current.tids.map(
                (tid: number): number =>
                  promoteSvgShapeToRoot(modelState.model, tid),
              ),
            ),
          ],
          hasPromotedShapes: boolean =
            rootTids.length !== current.tids.length ||
            rootTids.some(
              (tid: number, elementIndex: number): boolean =>
                tid !== current.tids[elementIndex],
            ),
          orderedTids: number[] = selectedElementsInDocumentOrder(
            modelState.model,
            selectedRootElementIds(modelState.model, rootTids),
          ),
          hasSingleParent: boolean =
            new Set(
              orderedTids.map(
                (tid: number): number | null =>
                  modelState.model.parentTid(tid),
              ),
            ).size === 1,
          singleElement: Element | null | undefined =
            orderedTids.length === 1
              ? modelState.model.element(orderedTids[0])
              : null;
        if (
          !hasPromotedShapes &&
          singleElement &&
          modelState.model.childTids(orderedTids[0]).length > 0
        ) {
          let savedRedo = modelState.redo,
            nestedUndoMark = deps.pushUndoEdit(
              deps.rootName,
              `autolayout-${Date.now()}`,
              modelState,
            ),
            layoutStyles: Array<[string, string]> =
              layoutKind === "grid"
                ? [
                    ["display", "grid"],
                    ["grid-template-columns", "repeat(2, minmax(0, 1fr))"],
                    ["gap", "12px"],
                  ]
                : [
                    ["display", "flex"],
                    ["flex-direction", "column"],
                    ["gap", "12px"],
                  ],
            flag: boolean = false;
          for (let [property, styleValue] of layoutStyles)
            flag =
              modelState.model.setStyleProperty(
                orderedTids[0],
                property,
                styleValue,
              ) || flag;
          flag
            ? deps.commitStructuralEdit(modelState, [singleElement])
            : deps.revokeUndoEdit(modelState, nestedUndoMark, savedRedo);
          return;
        }
        let pickerTarget = deps.getPreviewFrame(),
          inspections: Array<InspectionView | null> =
            pickerTarget && hasSingleParent
              ? await Promise.all(
                  orderedTids.map(
                    (tid: number): Promise<InspectionView | null> =>
                      inspectPickerSelection(
                        pickerTarget,
                        tid,
                        deps.rootName,
                        ["position", "left", "top", "width", "height"],
                      ),
                  ),
                )
              : [],
          toNumber = (text: string | undefined): number => {
            let parsedNumber: number = parseFloat(text ?? "");
            return Number.isFinite(parsedNumber) ? parsedNumber : 0;
          },
          hasAllInspections: boolean =
            inspections.length === orderedTids.length && inspections.every(Boolean),
          isAllAbsolute: boolean =
            hasAllInspections &&
            inspections.every(
              (inspection: InspectionView | null): unknown =>
                inspection &&
                (inspection.computed.position === "absolute" ||
                  inspection.computed.position === "fixed"),
            ),
          direction: string = "column";
        if (hasAllInspections && isAllAbsolute) {
          let centerXs: number[] = inspections.map(
              (inspection?: InspectionView | null): number =>
                toNumber(inspection?.computed.left) +
                toNumber(inspection?.computed.width) / 2,
            ),
            centerYs: number[] = inspections.map(
              (inspection?: InspectionView | null): number =>
                toNumber(inspection?.computed.top) +
                toNumber(inspection?.computed.height) / 2,
            );
          direction =
            Math.max(...centerXs) - Math.min(...centerXs) >
            Math.max(...centerYs) - Math.min(...centerYs)
              ? "row"
              : "column";
        }
        let count: number = 2;
        if (layoutKind === "grid" && isAllAbsolute) {
          let sortedBoxes: Array<{ t: number; l: number; tp: number; b: number }> = orderedTids
              .map(
                (tid: number, elementIndex: number): { t: number; l: number; tp: number; b: number } => ({
                  t: tid,
                  l: toNumber(inspections[elementIndex]?.computed.left),
                  tp: toNumber(inspections[elementIndex]?.computed.top),
                  b:
                    toNumber(inspections[elementIndex]?.computed.top) +
                    toNumber(inspections[elementIndex]?.computed.height),
                }),
              )
              .sort(
                (first: { tp: number }, second: { tp: number }): number =>
                  first.tp - second.tp,
              ),
            rowGroups: Array<Array<{ t: number; l: number; tp: number; b: number }>> = [],
            currentRowBottom: number = -1 / 0;
          for (let box of sortedBoxes)
            rowGroups.length === 0 || box.tp >= currentRowBottom
              ? (rowGroups.push([box]), (currentRowBottom = box.b))
              : (rowGroups[rowGroups.length - 1].push(box),
                (currentRowBottom = Math.max(currentRowBottom, box.b)));
          count = Math.max(
            1,
            ...rowGroups.map((row): number => row.length),
          );
        }
        let redo = modelState.redo,
          undoMark = deps.pushUndoEdit(
            deps.rootName,
            `autolayout-${Date.now()}`,
            modelState,
          ),
          layoutCss: string =
            layoutKind === "grid"
              ? `display: grid; grid-template-columns: repeat(${count}, minmax(0, 1fr)); gap: 12px`
              : `display: flex; flex-direction: ${direction}; gap: 12px`,
          wrapperHtml: string = `<div style="box-sizing: border-box; ${layoutCss}"></div>`;
        if (isAllAbsolute) {
          let minLeft = Math.min(
              ...inspections.map(
                (inspection?: InspectionView | null): number =>
                  toNumber(inspection?.computed.left),
              ),
            ),
            minTop = Math.min(
              ...inspections.map(
                (inspection?: InspectionView | null): number =>
                  toNumber(inspection?.computed.top),
              ),
            );
          wrapperHtml = `<div style="box-sizing: border-box; position: absolute; left: ${Math.round(minLeft)}px; top: ${Math.round(minTop)}px; ${layoutCss}"></div>`;
        }
        let wrapperTid = modelState.model.wrapElements(
          orderedTids,
          wrapperHtml,
        );
        if (!wrapperTid) {
          deps.revokeUndoEdit(modelState, undoMark, redo);
          deps.showToast(uiMessage("inspector.session.canTAutoLayoutThese"));
          return;
        }
        for (let tid of orderedTids) {
          modelState.model.setStyleProperty(tid, "position", null);
          modelState.model.setStyleProperty(tid, "left", null);
          modelState.model.setStyleProperty(tid, "top", null);
          modelState.model.setStyleProperty(tid, "right", null);
          modelState.model.setStyleProperty(tid, "bottom", null);
        }
        deps.commitStructuralEdit(modelState, [wrapperTid]);
      }



interface ElementContextActionsDependencies {
  readonly canvasTools: boolean;
  readonly insertAtPoint: unknown;
  readonly modelRef: Ref<ArrangeModelStore>;
  readonly readOnly: boolean;
  readonly rootName: string;
  readonly toolRef: Ref<string>;
  deleteSelectionAndAnnounce(verb: string): unknown;
  deleteSelection(): unknown;
  copySelectionHtml(options?: { inTabOnly?: boolean }): unknown;
  copyReference(templateId: number): void;
  pasteClipboardElements(options: { menu: boolean }): unknown;
  pasteElementsAtPoint(point: unknown): unknown;
  copySelectionAsPng(tids: number[]): unknown;
  copySelectionAsSvg(tids: number[]): unknown;
  duplicateSelection(): unknown;
  reorderSelection(direction: number, toEnd?: boolean): unknown;
  flipSelection(axis: "horizontal" | "vertical"): unknown;
  groupSelection(): unknown;
  detachSelection(): unknown;
  ungroupSelection(): unknown;
  applyAutoLayoutToSelection(kind?: string): unknown;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly areDownloadsWithheld: boolean | undefined;
  readonly isClipboardFeatureEnabled: boolean;
}

/** 打开选中元素的右键菜单时运行：按只读、选中类型与可用能力生成菜单项（层级前后移动、剪切复制、复制为 PNG/SVG、粘贴、复制一份、编组与取消编组、翻转、解除实例、包进 Flex/Grid、删除）及其禁用原因。 */
export function buildElementContextActions(deps: ElementContextActionsDependencies, contextTid?: number | null, clickPoint?: unknown): ContextActionView[] {
        let current = deps.selectionRef.current,
          hasSelection: boolean =
            contextTid != null ||
            (!!current &&
              current.name === deps.rootName &&
              current.tids.length > 0),
          readOnlyState: { disabled: boolean; disabledReason: string } | null = deps.readOnly
            ? {
                disabled: true,
                disabledReason: ViewOnlyYouCanInspectThisMessage(),
              }
            : null,
          model = deps.modelRef.current.state(deps.rootName)?.model,
          selectedTids: number[] = current?.name === deps.rootName ? current.tids : [],
          targetTids: number[] =
            contextTid != null && !selectedTids.includes(contextTid) ? [contextTid] : selectedTids,
          detachRefusal: string | undefined =
            model && hasSelection
              ? selectionDetachRefusal(
                  model,
                  selectedElementsInDocumentOrder(
                    model,
                    selectedRootElementIds(model, [
                      ...targetTids,
                    ]),
                  ),
                )
              : undefined,
          flipRefusal: string | undefined =
            contextTid != null && !selectedTids.includes(contextTid)
              ? undefined
              : deps.toolRef.current === "vector"
                ? FinishEditingThisDrawingSPointsToMessage()
                : activeCropElement() !== null
                  ? cropFlipRefusal()
                  : undefined,
          noSelectionState: { disabled: boolean; disabledReason: string } | null = hasSelection
            ? null
            : {
                disabled: true,
                disabledReason: OutlineAnnotationsLabel(),
              },
          canMove: boolean =
            !!model &&
            hasSelection &&
            canMovePositionedSelection(model, targetTids),
          isSoleSvgPart: boolean =
            !!model &&
            promotedSvgSelection(model, targetTids).promoted &&
            targetTids.every(
              (tid: number): boolean =>
                model
                  .childTids(model.parentTid(tid))
                  .filter(
                    (siblingTid: number): boolean =>
                      model.isOutlineRow(siblingTid) &&
                      model.tagName(siblingTid) !== "defs",
                  ).length === 1,
            ),
          stackAction = (direction: number): ContextActionView => ({
            get label() { return canMove ? (KeyboardEditActionsCutCopyPasteConfig[
                  direction > 0 ? "front" : "back"
                ].label) : (direction > 0 ? (uiMessage("inspector.session.moveToLast")) : (uiMessage("inspector.session.moveToFirst"))); },
            hotkey:
              KeyboardEditActionsCutCopyPasteConfig[
                direction > 0 ? "front" : "back"
              ].shortcut,
            get disabledReason() { return !model || !hasSelection ? (undefined) : (isSoleSvgPart ? (ADrawnLineOrPathCannotMessage()) : (SelectionStackingEvery(
                        model,
                        targetTids,
                        direction,
                      ) ? (canMove ? (stackingAnnouncement(
                          direction > 0 ? "front" : "back",
                          false,
                        )) : (direction > 0 ? (uiMessage("inspector.session.alreadyLast")) : (uiMessage("inspector.session.alreadyFirst")))) : (undefined))); },
            onClick: (): unknown => deps.reorderSelection(direction, true),
            ...noSelectionState,
            ...readOnlyState,
          }),
          editAction = (
            actionKey: string,
            onClick?: () => void,
          ): ContextActionView => ({
            label:
              KeyboardEditActionsCutCopyPasteConfig[actionKey].label,
            hotkey:
              KeyboardEditActionsCutCopyPasteConfig[actionKey].shortcut,
            onClick: onClick,
          });
        return [
          {
            ...editAction("cut", (): void => {
              deps.copySelectionHtml() != null && deps.deleteSelectionAndAnnounce(CutValue);
            }),
            ...noSelectionState,
            ...readOnlyState,
          },
          {
            ...editAction("copy", (): void => {
              deps.copySelectionHtml();
            }),
            ...noSelectionState,
          },
          ...(targetTids.length === 1 ? [{
            get label() { return uiMessage("canvas.references.copyLink"); },
            hotkey: COPY_MINEDESIGN_REF_HOTKEY,
            onClick: () => deps.copyReference(targetTids[0]),
          }] : []),
          ...(deps.isClipboardFeatureEnabled && supportsClipboardImages()
            ? [
                {
                  get label() { return uiMessage("inspector.session.copyAsPNG"); },
                  disabledReason: deps.areDownloadsWithheld
                    ? downloadsWithheldMessage
                    : targetTids.length > 1
                      ? selectOneElementForPngMessage()
                      : undefined,
                  onClick: (): unknown => deps.copySelectionAsPng(targetTids),
                  ...noSelectionState,
                },
                {
                  get label() { return uiMessage("inspector.session.copyAsSVG"); },
                  disabledReason: deps.areDownloadsWithheld
                    ? downloadsWithheldMessage
                    : targetTids.length > 1
                      ? selectOneElementForSvgMessage()
                      : undefined,
                  onClick: (): unknown => deps.copySelectionAsSvg(targetTids),
                  ...noSelectionState,
                },
              ]
            : []),
          {
            ...editAction("paste", (): void => {
              deps.pasteClipboardElements({
                menu: true,
              });
            }),
            ...readOnlyState,
          },
          ...(deps.isClipboardFeatureEnabled &&
          clickPoint &&
          deps.insertAtPoint &&
          deps.canvasTools &&
          model &&
          emptyArtboardDropTarget(model) != null
            ? [
                {
                  get label() { return uiMessage("inspector.session.pasteHere"); },
                  onClick: (): void => {
                    deps.pasteElementsAtPoint(clickPoint);
                  },
                  ...readOnlyState,
                },
              ]
            : []),
          {
            ...editAction("duplicate", (): unknown => deps.duplicateSelection()),
            ...noSelectionState,
            ...readOnlyState,
          },
          {
            ...stackAction(1),
            separatorBefore: true,
          },
          stackAction(-1),
          {
            get label() { return uiMessage("inspector.session.group"); },
            hotkey: "cmd+g",
            onClick: (): void => {
              deps.groupSelection();
            },
            ...noSelectionState,
            ...readOnlyState,
          },
          {
            get label() { return uiMessage("inspector.session.ungroup"); },
            hotkey: "shift+cmd+g",
            disabledReason: model
              ? selectionUngroupRefusal(model, targetTids)
              : undefined,
            onClick: (): void => {
              deps.ungroupSelection();
            },
            ...noSelectionState,
            ...readOnlyState,
          },
          // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
          ...(["horizontal", "vertical"] as const).map(
            (axis: "horizontal" | "vertical"): ContextActionView => ({
              get label() { return uiMessage(axis === "horizontal" ? "inspector.session.flipHorizontal" : "inspector.session.flipVertical"); },
              hotkey: axis === "horizontal" ? "shift+h" : "shift+v",
              disabledReason:
                flipRefusal ??
                (model
                  ? canFlipSelection(model, targetTids, axis)
                  : undefined),
              onClick: (): unknown => deps.flipSelection(axis),
              ...noSelectionState,
              ...readOnlyState,
            }),
          ),
          {
            get label() { return uiMessage("inspector.session.detachInstance"); },
            separatorBefore: true,
            disabled: !model,
            ...(detachRefusal != null
              ? {
                  disabled: true,
                  disabledReason: detachRefusal,
                }
              : null),
            onClick: (): void => {
              deps.detachSelection();
            },
            ...noSelectionState,
            ...readOnlyState,
          },
          {
            get label() { return uiMessage("inspector.session.wrapInFlex"); },
            hotkey: "shift+a",
            onClick: (): void => {
              deps.applyAutoLayoutToSelection();
            },
            ...noSelectionState,
            ...readOnlyState,
          },
          {
            get label() { return uiMessage("inspector.session.wrapInGrid"); },
            onClick: (): void => {
              deps.applyAutoLayoutToSelection("grid");
            },
            ...noSelectionState,
            ...readOnlyState,
          },
          {
            ...editAction("delete", deps.deleteSelection),
            separatorBefore: true,
            danger: true,
            ...noSelectionState,
            ...readOnlyState,
          },
        ];
      }
