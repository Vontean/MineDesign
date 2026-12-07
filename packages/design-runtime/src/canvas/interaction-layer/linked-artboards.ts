import type { Dispatch, SetStateAction } from "react";
import { npm_useEventListener_bc } from "../../dependencies";
import { vectorToolStateReact as React } from "../../editor/vector/tool-state";
import { getLinkedArtboards, resolveComponentFile } from "../../preview/dependency-graph";
import type { ProjectFiles } from "../../preview/asset-rewriting";
import { samePreviewFiles } from "../preview-mounting";

/** 作品文档句柄：读当前文件并订阅变更。 */
interface LinkedArtboardsDoc {
  content(): { files: ProjectFiles };
  subscribe(listener: () => void): () => void;
}

/** 合并文档和未落盘更新，延迟刷新被引用的画板组件。 */
export function useLinkedArtboards(doc: { content(): { files: ProjectFiles } }, headerThemeRequestedRef: { current: Set<string> }) {
  let [linkedArtboards, setLinkedArtboards]: [Set<string>, Dispatch<SetStateAction<Set<string>>>] = (0,
    React.useState)(
      (): Set<string> => getLinkedArtboards(doc.content().files),
    ),
    pendingContentRef: { current: Record<string, string> } = (0, React.useRef)({}),
    linkedRefreshTimerRef: { current: ReturnType<typeof setTimeout> | undefined } = (0, React.useRef)(undefined),
    scheduleLinkedRefresh: () => void = (): void => {
      clearTimeout(linkedRefreshTimerRef.current);
      linkedRefreshTimerRef.current = setTimeout((): void => {
        linkedRefreshTimerRef.current = undefined;
        let nextLinked: Set<string> = getLinkedArtboards({
          ...doc.content().files,
          ...pendingContentRef.current,
        });
        setLinkedArtboards(
          (current: Set<string>): Set<string> =>
            samePreviewFiles(current, nextLinked) ? current : nextLinked,
        );
      }, 150);
    };
  (0, React.useEffect)((): (() => void) => {
    pendingContentRef.current = {};
    scheduleLinkedRefresh();
    // 上级声明的 doc 只列了 content；实际传入的文档句柄还提供 subscribe。
    let unsubscribeDoc: () => void = (doc as LinkedArtboardsDoc).subscribe((): void => {
      pendingContentRef.current = {};
      headerThemeRequestedRef.current.clear();
      scheduleLinkedRefresh();
    });
    return (): void => {
      unsubscribeDoc();
      clearTimeout(linkedRefreshTimerRef.current);
      linkedRefreshTimerRef.current = undefined;
    };
  }, [doc]);
  npm_useEventListener_bc(
    "dc-update",
    (event: WindowEventMap["dc-update"]): void => {
      let componentFile: string | undefined = resolveComponentFile(
        doc.content().files,
        event.detail,
      );
      componentFile != null &&
        ((pendingContentRef.current[componentFile] = event.detail.content), scheduleLinkedRefresh());
    },
  );
  return linkedArtboards;
}
