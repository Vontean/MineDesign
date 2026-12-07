import { uiMessage } from '@minedesign/contracts/ui-messages';
import { reactChromeTheme as React } from '../../editor/chrome/theme';
import { emitEditorEvent } from '../../editor/events/runtime';
import { artboardStorePath } from "../../platform/file-content";
import { currentEditingArtboardPath, SessionArtboardStateConstant, setArtboardWritableCheck, setCurrentEditingArtboard } from '../../editor/session/artboard-state';
import { canvasMetadataFile } from '../../platform/file-content';
import { remoteFilesEventName } from '../../platform/frame-environment';
import { setFilePublishHandler } from '../working-state';
import type { Artboard } from "../../contracts/canvas";

/** 编辑占用跟踪只读取文档的内容订阅与占用释放能力。 */
interface DocumentActivityDocument {
  content(): { readonly files: Record<string, string | undefined> };
  subscribe(listener: (documentEvent?: { remote?: boolean }) => void): () => void;
  releaseHold?(file: string): void;
  theirsOnItsWay?(file: string): boolean;
}

/** 跟踪当前画板的编辑占用，并向预览转发文件变化。 */
export function useCanvasDocumentActivity({ doc, supportsLoadState, editing, selectedFile, documentStateRef, focusedFileRef, markArtboardDropped, showToast }: {
  doc: DocumentActivityDocument;
  supportsLoadState: boolean;
  editing: boolean;
  selectedFile: string | null;
  documentStateRef: { readonly current: { artboards: Artboard[] } };
  focusedFileRef: { readonly current: string | null };
  markArtboardDropped: (file: string) => void;
  showToast: (message: string) => void;
}) {
  let [activityRevision, setActivityRevision]: [number, (update: (previous: number) => number) => void] = (0, React.useState)(0),
    recentActivityRef: { current: { file: string | undefined; at: number } | null } = (0, React.useRef)(null),
    trackActivityRef: { current: boolean } = (0, React.useRef)(false);
  trackActivityRef.current = supportsLoadState && editing;
  let recordArtboardActivity = (0, React.useCallback)(
      (input: string): void => {
        documentStateRef.current.artboards.some(
          (artboard: Artboard) =>
            artboard.file === input && artboard.frameless,
        ) && markArtboardDropped(input);
        input === focusedFileRef.current &&
          ((recentActivityRef.current = {
            file: input,
            at: Date.now(),
          }),
          trackActivityRef.current &&
            currentEditingArtboardPath() !==
              artboardStorePath(input) &&
            setActivityRevision((revision: number): number => revision + 1));
      },
      [],
    ),
    refreshArtboardActivity = (0, React.useCallback)(
      (input: string): void => {
        input !== focusedFileRef.current ||
          currentEditingArtboardPath() !==
            artboardStorePath(input) ||
          (recentActivityRef.current = {
            file: input,
            at: Date.now(),
          });
      },
      [],
    );
  (0, React.useEffect)((): (() => void) => {
    let changed: number | undefined,
      expireActivity = (): void => {
        let previous: { file: string | undefined; at: number } | null = recentActivityRef.current,
          remaining: number =
            previous !== null && previous.file === selectedFile
              ? SessionArtboardStateConstant -
                (Date.now() - previous.at)
              : 0,
          active: boolean =
            supportsLoadState && editing && selectedFile !== null && remaining > 0;
        active || (recentActivityRef.current = null);
        let released: string | null = setCurrentEditingArtboard(
          active ? selectedFile : null,
        );
        released !== null && doc.releaseHold?.(released);
            active &&
          (changed = window.setTimeout(expireActivity, remaining));
      };
    expireActivity();
    return (): void => window.clearTimeout(changed);
  }, [supportsLoadState, editing, selectedFile, activityRevision, doc]);
  (0, React.useEffect)(
    (): (() => void) => (): void => {
      let changed: string | null = setCurrentEditingArtboard(null);
      changed !== null && doc.releaseHold?.(changed);
    },
    [doc],
  );
  (0, React.useEffect)((): (() => void) => {
    let changed = doc;
    setArtboardWritableCheck(
      changed.theirsOnItsWay
        // 运行时保证：上面的条件已确认 theirsOnItsWay 存在。
        ? (input: string): boolean => changed.theirsOnItsWay!(input)
        : changed.releaseHold
          ? uiMessage("canvas.designCanvas.cannotTell")
          : null,
    );
    return (): void => setArtboardWritableCheck(null);
  }, [doc]);
  let previousFilesRef: { current: Readonly<Record<string, string | undefined>> } = (0, React.useRef)(
    doc.content().files,
  );
  (0, React.useEffect)(
    (): (() => void) =>
      doc.subscribe((input?: { remote?: boolean }): void => {
        let files: Readonly<Record<string, string | undefined>> = doc.content().files,
          previous: Readonly<Record<string, string | undefined>> = previousFilesRef.current;
        previousFilesRef.current = files;
        if (previous === files) return;
        let changed: string[] = Object.keys(files).filter(
          (file: string): boolean =>
            file !== canvasMetadataFile &&
            files[file] !== previous[file],
        );
        for (let remaining of Object.keys(previous))
          remaining !== canvasMetadataFile &&
            !(remaining in files) &&
            changed.push(remaining);
        if (changed.length !== 0) {
          if (input?.remote !== true) {
            let focused: string | null = focusedFileRef.current;
            focused !== null &&
              changed.includes(focused) &&
              recordArtboardActivity(focused);
            return;
          }
          emitEditorEvent("files-changed", {
            projectPath: "appifact",
            paths: changed,
          });
                window.dispatchEvent(
            new CustomEvent(remoteFilesEventName, {
              detail: {
                paths: changed,
              },
            }),
          );
        }
      }),
    [doc, recordArtboardActivity],
  );
  (0, React.useEffect)(
    (): (() => void) => (
      setFilePublishHandler((input?: string): void => {
        showToast(
          uiMessage("canvas.designCanvas.storedACompressedCopyOf") +
            (input === "unavailable"
              ? uiMessage("canvas.designCanvas.uploadsAreUnavailableHere")
              : input === "unsupported_type" || input === "too_large"
                ? uiMessage("canvas.designCanvas.thisFileTypeOrSize")
                : uiMessage("canvas.designCanvas.theUploadDidNotGo")) +
            ").",
        );
      }),
      (): void => setFilePublishHandler(null)
    ),
    [showToast],
  );
  return { recordArtboardActivity, refreshArtboardActivity };
}
