import type { DcEditorModelInstance } from "../contracts/editor-model";
import { extractVisibleElementText } from "./content-snapshots";
import { reactCanvasShape } from "./shape";
import { getDesignSystemColorVariables } from "../design-system/store";
import { isTextCapableElement } from "../editor/insert/element-kinds";
import { collectColorTokens, collectFontFamilies, collectFontSizeFamilyUsage, collectFontSizes, collectGoogleFontFamilies, collectTypographyRoles } from "../editor/typography/census";

/** 画板组件的编辑会话状态：本模块只读模型与 stamp 代次。 */
interface ComponentContentState {
  model: DcEditorModelInstance;
  stampGen?: number;
}

/** 一个可描述元素的视图条目；words 接收快照字数上限。 */
interface ElementDescription {
  path: string;
  kind: string;
  words(visits?: number): string;
}

/** 元素选择描述：模板序号、元素种类与可编辑标记。 */
interface ElementDescriptionEntry {
  tid: number;
  kind: string;
  tag: string;
  editable: boolean;
}

/** 页面排版统计：字体、字号、颜色与角色。 */
interface PageCensus {
  fonts: string[];
  webfonts: string[];
  sizes: string[];
  colors: Map<string, number>;
  roles: Map<string, Map<string, number>>;
  families: Map<string, string>;
}

/** 缓存的页面统计及其失效依据。 */
interface PageCensusEntry {
  model: DcEditorModelInstance;
  stamp: number;
  gen: number;
  tokens: Set<string>;
  census: PageCensus;
}

interface ArtboardContentOptions {
  artboardComponentId: string;
  iframeRef: { current: HTMLIFrameElement | null };
  frameUpdateCountRef: { current: number };
  resolveComponentState(component: string): ComponentContentState | null | undefined;
}

/** Read selection descriptions, preview content and the current typography/color census. */
export function useArtboardContentReaders({
  artboardComponentId, iframeRef, frameUpdateCountRef, resolveComponentState,
}: ArtboardContentOptions) {
  const describeSelectionTids: (tids: number[]) => ElementDescription[] = (0, reactCanvasShape.useCallback)(
      (tids: number[]): ElementDescription[] => {
        let componentState = resolveComponentState(artboardComponentId);
        if (!componentState) return [];
        let descriptions: ElementDescription[] = [];
        for (let tid of tids) {
          let describedElement: Element | null = componentState.model.element(tid);
          if (!describedElement) continue;
          let ancestorPath: number[] = [];
          for (let ancestorTid: number | null = tid; ancestorTid !== null; ) {
            let parentTid: number | null = componentState.model.parentTid(ancestorTid);
            ancestorPath.unshift(
              componentState.model.childTids(parentTid).indexOf(ancestorTid),
            );
            ancestorTid = parentTid;
          }
          let tagName: string =
              componentState.model.tagName(tid)?.toLowerCase() ?? "",
            extractText: (visits?: number) => string = (element?: number): string =>
              tagName === "img"
                ? (describedElement.getAttribute("alt") ?? "")
                : extractVisibleElementText(describedElement, {
                    visits: element,
                  }),
            elementKind = isTextCapableElement(
              describedElement,
              componentState.model.isTextEditable(tid),
            );
          descriptions.push({
            path: String(tid) + ":" + ancestorPath.join("/"),
            kind: elementKind === "box" ? "shape" : elementKind,
            words: extractText,
          });
        }
        return descriptions;
      },
      [resolveComponentState, artboardComponentId],
    ),
    describeTids: (tids: number[]) => ElementDescriptionEntry[] = (0, reactCanvasShape.useCallback)(
      (tids: number[]): ElementDescriptionEntry[] => {
        let componentState = resolveComponentState(artboardComponentId);
        return componentState
          ? tids
              .filter(
                (tid: number): boolean =>
                  componentState.model.element(tid) != null,
              )
              .map((tid: number): ElementDescriptionEntry => {
                // filter 已保证同一 tid 的元素存在。
                let element: Element = componentState.model.element(tid)!,
                  isTextEditable: boolean = componentState.model.isTextEditable(tid);
                return {
                  tid: tid,
                  kind: isTextCapableElement(
                    element,
                    isTextEditable,
                  ),
                  tag: element.tagName.toLowerCase(),
                  editable: isTextEditable,
                };
              })
          : [];
      },
      [resolveComponentState, artboardComponentId],
    ),
  holdsDeck: () => boolean = (0,
    reactCanvasShape.useCallback)((): boolean => {
      if (resolveComponentState(artboardComponentId)?.model.findDeckStage() != null) return true;
      try {
        return (
          iframeRef.current?.contentDocument?.querySelector("deck-stage") !=
          null
        );
      } catch {
        return false;
      }
    }, [resolveComponentState, artboardComponentId]),
    pageFonts: () => string[] = (0,
    reactCanvasShape.useCallback)((): string[] => {
      let componentState = resolveComponentState(artboardComponentId);
      return componentState
        ? collectFontFamilies(componentState.model.serialize())
        : [];
    }, [resolveComponentState, artboardComponentId]),
    pageCensusRef: { current: PageCensusEntry | null } = (0, reactCanvasShape.useRef)(null),
    pageCensus: () => PageCensus = (0,
    reactCanvasShape.useCallback)((): PageCensus => {
      let componentState = resolveComponentState(artboardComponentId),
        cachedCensus = pageCensusRef.current,
        stampGeneration: number = componentState?.stampGen ?? -1,
        colorVariables = getDesignSystemColorVariables();
      if (
        cachedCensus &&
        componentState &&
        cachedCensus.model === componentState.model &&
        cachedCensus.stamp === stampGeneration &&
        cachedCensus.gen === frameUpdateCountRef.current &&
        cachedCensus.tokens === colorVariables
      )
        return cachedCensus.census;
      let serializedModel: string = componentState ? componentState.model.serialize() : "",
        censusState: PageCensus = {
          fonts: componentState ? collectFontFamilies(serializedModel) : [],
          webfonts: componentState
            ? collectGoogleFontFamilies(serializedModel)
            : [],
          sizes: componentState ? collectFontSizes(serializedModel) : [],
          colors: componentState
            ? collectColorTokens(serializedModel, colorVariables)
            : new Map(),
          roles: componentState
            ? collectFontSizeFamilyUsage(serializedModel)
            : new Map(),
          families: componentState
            ? collectTypographyRoles(serializedModel)
            : new Map(),
        };
      pageCensusRef.current = componentState
        ? {
            model: componentState.model,
            stamp: stampGeneration,
            gen: frameUpdateCountRef.current,
            tokens: colorVariables,
            census: censusState,
          }
        : null;
      return censusState;
    }, [resolveComponentState, artboardComponentId]);

  return { describeSelectionTids, describeTids, holdsDeck, pageFonts, pageCensus };
}
