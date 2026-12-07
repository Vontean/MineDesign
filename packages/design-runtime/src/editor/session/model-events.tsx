import { pickerFollowedSelectionKey } from "../inspector/editor";
import { deferSelectionClear } from "../model/selection-relocation";
import { relocateModelElementIds } from "../model/selection-relocation";
import { relocateSelectionRef } from "../model/selection-relocation";
import { setPickerSelection } from "../picker/bridge";
import type { SessionSelection } from "../../contracts/canvas";
import type { PreviewTarget, Ref } from "./selection-state";
import { verifyPickerSelection } from "../picker/bridge";

/** 模板大纲节点：标签、tid 与子节点。 */
interface OutlineNode {
  readonly tag: string;
  readonly tid: number;
  readonly children: readonly OutlineNode[];
}

/** 画板校验返回的不一致项。 */
interface SelectionVerification {
  readonly parentMismatches: unknown[];
  readonly unknownTids: unknown[];
  readonly orderMismatches: unknown[];
  readonly missingTids: unknown[];
}

interface LiveDomSyncContext {
  readonly delegatedFileRef: Ref<boolean>;
  readonly modelRef: Ref<{
    state(templateName?: string): { model: { outline(): readonly OutlineNode[] } } | null | undefined;
  }>;
  readonly getPreviewFrame: () => PreviewTarget | null | undefined;
  readonly liveDomCheckTimeoutRef: Ref<ReturnType<typeof setTimeout> | null>;
}

/** 每次向画板推送实时模型后运行：防抖 250ms，把模板大纲与画板中实际渲染的元素逐一比对，发现缺失、父子或顺序不一致时只在控制台告警，不改动作品。 */
export function scheduleLiveDomSyncCheck(deps: LiveDomSyncContext, templateName?: string): void {
        deps.delegatedFileRef.current ||
          (deps.liveDomCheckTimeoutRef.current && clearTimeout(deps.liveDomCheckTimeoutRef.current),
          (deps.liveDomCheckTimeoutRef.current = setTimeout((): void => {
            deps.liveDomCheckTimeoutRef.current = null;
            (async (): Promise<void> => {
              let templateState = deps.modelRef.current.state(templateName),
                previewFrame = deps.getPreviewFrame();
              if (!templateState || !previewFrame) return;
              let parentByTid: Record<number, number | null | undefined> = {},
                childTidsByTid: Record<number, number[]> = {},
                values = new Set(["sc-for", "sc-if"]),
                collectChildTids = (nodes: readonly OutlineNode[]): number[] =>
                  nodes.flatMap(
                    (node: OutlineNode): number[] =>
                      values.has(node.tag)
                        ? collectChildTids(node.children)
                        : [node.tid],
                  ),
                recordParents = (
                  nodes: readonly OutlineNode[],
                  parentTid: number | null,
                ): void => {
                  for (let node of nodes) {
                    if (values.has(node.tag)) {
                      recordParents(node.children, parentTid);
                      continue;
                    }
                    parentByTid[node.tid] = parentTid;
                    let childTids = collectChildTids(node.children);
                    childTids.length > 0 && (childTidsByTid[node.tid] = childTids);
                    recordParents(node.children, node.tid);
                  }
                };
              recordParents(templateState.model.outline(), null);
              // 注入的 verifyPreviewStructure 实参是 (component, parents, order)；bridge 的形参名与类型有误，
              // 运行时第二个参数就是模板名；templateName 缺失时与原实现一样抛错。
              // 断言只改声明：句柄类型复用 PreviewTarget，后两个参数按注入脚本的原始结构接收。
              let verification: SelectionVerification | null = await (verifyPickerSelection as (
                frame: PreviewTarget,
                component: string | number[],
                parents: unknown,
                order: unknown,
              // 保持原实现：缺失时与原来一样抛错。
              ) => Promise<SelectionVerification | null>)(previewFrame, templateName!, parentByTid, childTidsByTid);
              if (!verification) return;
              let {
                parentMismatches: parentMismatches,
                unknownTids: unknownTids,
                orderMismatches: orderMismatches,
                missingTids: missingTids,
              }: SelectionVerification = verification;
              missingTids.length > 0 &&
                console.warn(
                  "[dc-editor] template tids with no rendered instance:",
                  missingTids,
                );
              (parentMismatches.length > 0 ||
                unknownTids.length > 0 ||
                orderMismatches.length > 0) &&
                console.error(
                  `[dc-editor] live DOM is out of sync with the ${templateName} template after an edit`,
                  {
                    parentMismatches: parentMismatches,
                    unknownTids: unknownTids,
                    orderMismatches: orderMismatches,
                  },
                );
            })();
          }, 250)));
      }

/** 模型替换时读取的元素模型。 */
interface ReplacementModel {
  element(tid: number): Element | null | undefined;
  tagName(tid: number): string | null;
}

interface ModelReplacementContext {
  readonly incrementSessionEpoch: () => void;
  readonly modelRef: Ref<{
    state(templateName?: string): { model: ReplacementModel } | null | undefined;
  }>;
  readonly rootName: string;
  readonly textEditRef: Ref<number | null>;
  readonly pendingTextTargetTidRef: Ref<number | null>;
  readonly setSelection: (selection: SessionSelection | null) => void;
  readonly typingQuietScheduler: { shown(): unknown };
  readonly deferredSelectionSyncRef: Ref<unknown>;
  readonly setRenameCloseVersion: (update: (count: number) => number) => void;
  readonly selectionRef: Ref<SessionSelection | null>;
  readonly setTextEditTargetTid: (tid: number | null) => void;
  readonly selectionSequenceRef: Ref<number>;
  readonly advanceSelectionSequence: () => number;
  readonly pendingSelectionRef: Ref<{ readonly name?: string } | null>;
  readonly getPreviewFrame: () => PreviewTarget | null | undefined;
  readonly selectElementsRef: Ref<
    | ((templateName: string, tids?: number[], tag?: string, instanceCount?: number, afterPaint?: boolean) => Promise<unknown>)
    | null
  >;
}

/** 画板模型被替换或外部重新解析后运行：递增会话代次，把文字编辑目标和当前选中元素的 id 迁移到新模型，选中失效时清空，否则稍后在画板里重新高亮选中。 */
export function remapSelectionAfterModelSwap(deps: ModelReplacementContext, templateName?: string,
      previousModel?: ReplacementModel,
      shouldDelayClear?: boolean): void {
      let nextModel = deps.modelRef.current.state(templateName)?.model;
      if (!nextModel || nextModel === previousModel) return;
      deps.incrementSessionEpoch();
      deps.setRenameCloseVersion((count: number): number => count + 1);
      templateName === deps.rootName && (deps.pendingTextTargetTidRef.current = null);
      (deps.selectionRef.current?.name === templateName || deps.pendingSelectionRef.current?.name === templateName) &&
        deps.advanceSelectionSequence();
      let previewFrame = deps.getPreviewFrame();
      templateName === deps.rootName &&
        deps.textEditRef.current != null &&
        ((deps.textEditRef.current =
          (previousModel &&
            relocateModelElementIds(previousModel, nextModel, [
              deps.textEditRef.current,
            ])[0]) ??
          null),
        deps.setTextEditTargetTid(deps.textEditRef.current));
      let current = deps.selectionRef.current,
        relocatedSelection: SessionSelection | null | undefined = relocateSelectionRef(
          deps.selectionRef,
          templateName,
          previousModel,
          nextModel,
          // 重定位返回的选区带 name/tids，与原实现写回的对象一致。
        ) as SessionSelection | null | undefined;
      if (relocatedSelection === undefined) return;
      deps.setSelection(relocatedSelection);
      deps.deferredSelectionSyncRef.current = null;
      if (relocatedSelection === null) {
        previewFrame &&
          setPickerSelection(
            previewFrame,
            null,
            null,
            pickerFollowedSelectionKey,
          );
        return;
      }
      let { tids: selectedTids }: { readonly tids: number[] } = relocatedSelection;
      deps.typingQuietScheduler.shown() ||
        // 运行时保证：模型替换事件总带模板名。
        deps.selectElementsRef.current?.(templateName!, selectedTids, undefined, undefined, true);
      if (
        !previewFrame ||
        (templateName === deps.rootName && selectedTids.join() !== current?.tids.join())
      )
        return;
      let highlightEpoch = deps.selectionSequenceRef.current;
      deferSelectionClear(
        deps.deferredSelectionSyncRef,
        templateName,
        (): void => {
          setTimeout((): void => {
            deps.selectionSequenceRef.current === highlightEpoch &&
              setPickerSelection(
                previewFrame,
                selectedTids,
                templateName,
                pickerFollowedSelectionKey,
              );
          }, 60);
        },
        shouldDelayClear ? 600 : null,
      );
    }
