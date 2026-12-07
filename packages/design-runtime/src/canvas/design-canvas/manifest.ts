import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { CanvasArtboard, CanvasAnnotation as ManifestAnnotation, CanvasManifest } from '../manifest-history';
import { reactChromeTheme as React } from '../../editor/chrome/theme';
import { structurallyEqual } from '../../platform/document-values';
import { canvasMetadataFile, designArtboardsMatchFiles, getKvClient, parseCanvasMetadata, projectFileKey, serializeCanvasMetadata } from '../../platform/file-content';
import { mergeMissingCanvasManifestMetadata, reconcileCanvasManifestHistory } from '../manifest-history';
import type { Artboard, CanvasAnnotation } from "../../contracts/canvas";
import type { CommentNote } from "../../comments/types";
import type { DesignNoteSpec } from "../../platform/design-notes";

/** 画布清单所在的实时文档：读取全部文件内容并订阅变更。 */
interface CanvasManifestDocument {
  content(): { readonly files: Record<string, string | undefined> };
  subscribe(listener: (documentEvent?: { remote?: boolean }) => void): () => void;
  /** 编辑器确认已看到的清单状态；宿主不支持时缺省。 */
  editorSaw?(documentState: CanvasManifest): void;
}

/** 画板同时满足历史清单与契约的字段要求。 */
type ManifestArtboard = CanvasArtboard & Artboard;
/** 批注同时满足历史清单与契约的字段要求。 */
export type ManifestAnnotationState = ManifestAnnotation & CanvasAnnotation & Omit<CommentNote, "spec" | "text"> & { spec?: DesignNoteSpec; text: string };
/** 画布清单状态：历史模块的清单结构，画板与批注带契约里的完整字段。 */
export interface CanvasManifestState extends CanvasManifest {
  artboards: ManifestArtboard[];
  annotations?: ManifestAnnotationState[];
}

/** 只要求画板带完整几何的清单形状（其它领域模块的清单视图）。 */
type ArtboardLikeManifest = { artboards: Artboard[]; [key: string]: unknown };
type ManifestSetter = (next: CanvasManifest | ArtboardLikeManifest | ((previous: CanvasManifestState) => CanvasManifestState)) => void;
/** 对外读取完整画板字段，写入时接受历史模块的清单结构。 */
interface ManifestStateRef {
  get current(): CanvasManifestState;
  set current(next: CanvasManifest | ArtboardLikeManifest);
}
interface ManifestStateOrNullRef {
  get current(): CanvasManifestState;
  set current(next: CanvasManifest | ArtboardLikeManifest | null);
}

/** 保持本地画布清单与远端文件同步，并在保存前合并并发的元数据。 */
export function useCanvasManifest({ doc, markLocalWrite, showToast }: {
  doc: CanvasManifestDocument;
  markLocalWrite: () => void;
  showToast: (message: string, variant: 'error') => unknown;
}) {
  let [canvasDocumentState, setCanvasDocumentState]: [CanvasManifestState, ManifestSetter] = (0, React.useState)<CanvasManifestState>(
      // 运行时保证：parseCanvasMetadata 返回的清单已带画板几何与批注字段。
      (): CanvasManifestState =>
        parseCanvasMetadata(
          doc.content().files[canvasMetadataFile],
          doc.content().files,
        ) as CanvasManifestState,
    // 运行时保证：调用方传入的清单同样带画板几何与批注字段，React 只替换状态对象，不读取额外字段。
    ) as [CanvasManifestState, ManifestSetter],
    remoteMetadataHashRef: { current: string | undefined } = (0, React.useRef)(
      doc.content().files[canvasMetadataFile],
    ),
    // 运行时保证：清单在首次渲染前已写入完整画板字段；React 只替换 ref.current，不读取额外字段。
    previousDocumentStateRef: ManifestStateOrNullRef = (0, React.useRef)<CanvasManifestState | null>(null) as ManifestStateOrNullRef;
  previousDocumentStateRef.current === null && (previousDocumentStateRef.current = canvasDocumentState);
  // 运行时保证：读到空值前只赋完整清单；React 只替换 ref.current，不读取额外字段。
  let latestDocumentStateRef: ManifestStateOrNullRef = (0, React.useRef)<CanvasManifestState | null>(null) as ManifestStateOrNullRef,
    serializeDocumentState: (documentState: CanvasManifest | ArtboardLikeManifest) => CanvasManifestState = (0, React.useCallback)(
      (documentState: CanvasManifest | ArtboardLikeManifest): CanvasManifestState =>
        latestDocumentStateRef.current
          // 运行时保证：reconcileCanvasManifestHistory 原样保留画板字段与作品元数据结构。
          // 运行时保证：画板带完整几何的清单与历史清单同形。
          ? reconcileCanvasManifestHistory(
              documentState as CanvasManifest,
              latestDocumentStateRef.current,
              // 运行时保证：previousDocumentStateRef 在首次读取前已写入当前清单。
              previousDocumentStateRef.current!,
            ) as CanvasManifestState
          // 运行时保证：传入的清单就带画板几何，只是静态类型来自历史模块。
          : documentState as CanvasManifestState,
      [],
    );
  (0, React.useEffect)(
    (): (() => void) =>
      doc.subscribe((documentEvent?: { remote?: boolean }): void => {
        let files: Readonly<Record<string, string | undefined>> = doc.content().files,
          metadataFileContent: string | undefined = files[canvasMetadataFile],
          metadataMatchesArtboards: boolean =
            documentEvent?.remote === true && metadataFileContent !== remoteMetadataHashRef.current;
        remoteMetadataHashRef.current = metadataFileContent;
        let serializedMetadata: CanvasManifestState | undefined,
          updateDocumentState = (nextState: CanvasManifestState): CanvasManifestState =>
            designArtboardsMatchFiles(nextState, files) && !metadataMatchesArtboards
              ? nextState
              : metadataFileContent === undefined
                ? parseCanvasMetadata(
                    // 运行时保证：解析后的清单带完整画板与批注字段。
                    serializeCanvasMetadata(nextState),
                    files,
                  ) as CanvasManifestState
                : (serializedMetadata ??= parseCanvasMetadata(
                    // 运行时保证：解析后的清单带完整画板与批注字段。
                    metadataFileContent,
                    files,
                  ) as CanvasManifestState),
          previousState: CanvasManifestState | null = previousDocumentStateRef.current;
        previousDocumentStateRef.current = updateDocumentState(previousState!);
        documentEvent?.remote === true &&
          previousDocumentStateRef.current !== previousState &&
          (latestDocumentStateRef.current ??= previousState);
        setCanvasDocumentState(updateDocumentState);
      }),
    [doc],
  );
  // 运行时保证：状态始终是完整清单；React 只替换 ref.current，不读取额外字段。
  let documentStateRef: ManifestStateRef = (0, React.useRef)<CanvasManifestState>(canvasDocumentState) as ManifestStateRef,
    getArtboardTitle = (fileKey: string): string =>
      documentStateRef.current.artboards.find(
        (artboard: Artboard) => artboard.file === fileKey,
      )?.title ?? fileKey.replace(/\.dc\.html$/, "");
  documentStateRef.current = canvasDocumentState;
  (0, React.useLayoutEffect)((): void => {
    doc.editorSaw?.(canvasDocumentState);
  }, [doc, canvasDocumentState]);
  (0, React.useLayoutEffect)((): void => {
    let manifestState: CanvasManifestState | null = latestDocumentStateRef.current;
    latestDocumentStateRef.current = null;
    if (!manifestState) return;
    // 运行时保证：reconcileCanvasManifestHistory 原样保留画板字段与作品元数据结构。
    let reconciledState: CanvasManifestState = reconcileCanvasManifestHistory(
      canvasDocumentState,
      manifestState,
      // 运行时保证：previousDocumentStateRef 在首次读取前已写入当前清单。
      previousDocumentStateRef.current!,
    ) as CanvasManifestState;
    structurallyEqual(reconciledState, canvasDocumentState) || setCanvasDocumentState(reconciledState);
  }, [canvasDocumentState]);
  let persistCanvasState = (0, React.useCallback)(
      (nextState?: Partial<CanvasManifest> | ArtboardLikeManifest | { artboards: readonly object[] }, baseState?: CanvasManifest): void => {
        // 运行时保证：调用方传入的清单来自当前文档，画板与批注字段完整。
        // 运行时保证：mergeMissingCanvasManifestMetadata 只补齐缺省字段，保留画板结构。
        let mergedState: CanvasManifestState = mergeMissingCanvasManifestMetadata(
            // 运行时保证：调用方传入的清单来自当前文档，画板字段完整。
            nextState! as CanvasManifest,
            baseState ?? documentStateRef.current,
          ) as CanvasManifestState,
          serializedState: CanvasManifestState =
            baseState === undefined ? serializeDocumentState(mergedState) : mergedState;
        previousDocumentStateRef.current = serializedState;
        documentStateRef.current = serializedState;
        setCanvasDocumentState(serializedState);
        markLocalWrite();
        getKvClient()
          .set(
            projectFileKey(
              canvasMetadataFile,
            ),
            serializeCanvasMetadata(serializedState),
          )
          .catch(
            (error: unknown): unknown =>
              showToast(
                uiMessage("canvas.designCanvas.couldnTSaveTheLayout") + String(error),
                "error",
              ),
          );
      },
      [showToast, serializeDocumentState],
    );
  return {
    canvasDocumentState, setCanvasDocumentState, documentStateRef, previousDocumentStateRef,
    serializeDocumentState, persistCanvasState, getArtboardTitle,
  };
}
