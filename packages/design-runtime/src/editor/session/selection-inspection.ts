import { InspectorStyleMetadataItems } from "../inspector/style-metadata";
import { getCssVariableNames } from "../css/values";
import { inspectPickerSelection } from "../picker/bridge";
import { normalizeContrastGround } from "../inspector/computed-data";
import { textContrastGround } from "../inspector/editor";
import type { SessionSelection } from "../../contracts/canvas";
import type { PreviewFrame, Ref } from "./selection-state";

/** 检查器读取的计算样式、渲染状态、父级布局与实例数。 */
interface PickerInspection {
  readonly tag?: string;
  readonly computed?: Record<string, string | undefined>;
  readonly rendered?: boolean;
  readonly parent?: { readonly display?: string };
  readonly instances?: number;
  readonly ground?: { readonly behind?: unknown; readonly ink?: unknown };
}

/** 文字对比度背景：不透明底色与正文颜色。 */
interface ContrastGround {
  readonly behind: string;
  readonly ink: string;
}

/** 写入会话的选中信息：选区之外还带标签与实例数。 */
interface InspectedSelection extends SessionSelection {
  readonly tag: string;
  readonly instances: number;
}

/** 检查器读到的模型状态，只声明本模块用到的成员。 */
interface InspectedModelState {
  readonly model: {
    element(tid: number): Element | null | undefined;
    effectiveStyleAttr(tid: number, propertyName?: string): string;
    tagName(tid: number): string | null;
  };
}

interface SelectionInspectionDependencies {
  readonly ensureModel: (templateName?: string) => Promise<InspectedModelState | null | undefined>;
  readonly selectionSequenceRef: Ref<number>;
  readonly advanceSelectionSequence: () => number;
  readonly clearSelectionRef: () => void;
  readonly storeSelection: (selection: SessionSelection | null) => void;
  readonly setSelection: (selection: SessionSelection | null) => void;
  readonly setComputedSelectionStyle: (style: Record<string, unknown>) => void;
  readonly setIsSelectionRendered: (rendered: boolean) => void;
  readonly setSelectionParentDisplay: (display: string | undefined) => void;
  readonly setSelectionBackgroundLayers: (
    update:
      | ContrastGround
      | null
      | ((previousGround: ContrastGround | null) => ContrastGround | null),
  ) => void;
  readonly getPreviewFrame: () => PreviewFrame | null | undefined;
  readonly refreshPickerFontFaces: (previewFrame: PreviewFrame) => void;
}

/** 选中元素变化时运行：确认元素仍在模型中，向画板读取计算样式、渲染状态、父级布局与文字对比度背景，写入属性面板的选中状态；过期的请求会被丢弃。 */
export async function loadSelectionInspectorState(deps: SelectionInspectionDependencies, templateName?: string,
        tids?: number[],
        tagOverride?: string,
        instanceCountOverride?: number,
        afterPaint: boolean = false): Promise<unknown> {
        let requestEpoch = deps.advanceSelectionSequence(),
          docState = await deps.ensureModel(templateName);
        if (requestEpoch !== deps.selectionSequenceRef.current) return;
        // docState 存在时调用方必传 tids；否则下列 filter 就该在运行时抛错，与原实现一致。
        let validTids: number[] = docState
          // 保持原实现：缺失时与原来一样抛错。
          ? tids!.filter(
              (tid: number): boolean =>
                docState.model.element(tid) != null,
            )
          : [];
        if (!docState || validTids.length === 0) {
          deps.clearSelectionRef();
          deps.setSelection(null);
          deps.setSelectionBackgroundLayers(null);
          return null;
        }
        let cssVariableNames: string[] = [
            ...new Set(
              validTids.flatMap(
                (tid: number): string[] =>
                  getCssVariableNames(
                    docState.model.effectiveStyleAttr(tid),
                  ),
              ),
            ),
          ],
          previewFrame = deps.getPreviewFrame(),
          isSingleSelection = validTids.length === 1,
          styleNames: string[] = [
            ...InspectorStyleMetadataItems,
            ...cssVariableNames,
          ],
          inspection: PickerInspection | null = previewFrame
            ? await inspectPickerSelection(
                previewFrame,
                validTids[0],
                templateName,
                styleNames,
                {
                  ground: isSingleSelection,
                  afterPaint: afterPaint,
                },
              )
            : null;
        if (
          requestEpoch !== deps.selectionSequenceRef.current ||
          (previewFrame &&
            afterPaint &&
            inspection === null &&
            ((inspection = await inspectPickerSelection(
              previewFrame,
              validTids[0],
              templateName,
              styleNames,
              {
                ground: isSingleSelection,
              },
            )),
            requestEpoch !== deps.selectionSequenceRef.current))
        )
          return;
        let tag: string =
          tagOverride ??
          docState.model.tagName(validTids[validTids.length - 1]) ??
          inspection?.tag ??
          "div";
        deps.setComputedSelectionStyle(inspection?.computed ?? {});
        deps.setIsSelectionRendered(inspection?.rendered ?? false);
        deps.setSelectionParentDisplay(inspection?.parent?.display);
        let contrastGround: ContrastGround | null = isSingleSelection
          ? normalizeContrastGround(inspection)
          : null;
        deps.setSelectionBackgroundLayers(
          (previousGround: ContrastGround | null): ContrastGround | null =>
            previousGround !== null &&
            contrastGround !== null &&
            previousGround.behind === contrastGround.behind &&
            previousGround.ink === contrastGround.ink
              ? previousGround
              : contrastGround,
        );
        previewFrame && deps.refreshPickerFontFaces(previewFrame);
        let selection: InspectedSelection = {
          // 调用方总以具体模板名调用；非空由原实现的读写契约保证。
          name: templateName as string,
          tids: validTids,
          tag: tag,
          instances: instanceCountOverride ?? inspection?.instances ?? validTids.length,
        };
        deps.storeSelection(selection);
        deps.setSelection(selection);
        return textContrastGround(
          contrastGround,
          inspection?.computed ?? {},
        );
      }

