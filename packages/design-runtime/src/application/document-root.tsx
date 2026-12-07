import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import { DesignCanvas } from "../canvas/design-canvas";
import { CanvasDialogHost } from "../canvas/dialogs";
import { CanvasLoadFailure, useCanvasLoadState } from "../canvas/load-state";
import { ScreenReaderAnnouncer } from "../editor/accessibility/announcer";
import { PendingEditorToasts } from "../editor/chrome/pending-toasts";
import { EditorChromeRoot } from "../editor/chrome/root";
import { reactChromeTheme as React } from "../editor/chrome/theme";
import { EditorToastProvider } from "../editor/chrome/toast";
import { CodePasteTrustDialog } from "../editor/clipboard/trust-dialog";
import { blurTextOutsideFind } from "../editor/keyboard/find";
import { NotesLinkEditingLabel } from "../editor/notes/link-editing";
import { useExportDeliveries as R_useExportDeliveries } from "../export/delivery-ui";
import type { ApplicationBootDocument } from "../contracts/application-boot";
import type { RuntimeAssets } from "../preview/runtime-loading";

/** 画布入口的输入：作品文档、入口文件与预览素材。 */
interface DesignDocumentRootProps {
  doc: ApplicationBootDocument;
  filePath: string;
  assets: RuntimeAssets;
}

function initializeDesignKeyboardBindings(): void {
  blurTextOutsideFind(
    document,
    undefined,
    document.querySelector("[data-note-typing-strip]") !== null
      ? NotesLinkEditingLabel
      : undefined,
  );
}
function DesignDocumentRoot(props: DesignDocumentRootProps): React.ReactElement {
  useUiLocale();
  let loadState: string = useCanvasLoadState(props.doc),
    [restoreCount, setRestoreCount] = (0,
    React.useState)(
      (): number => props.doc.restoreCount(),
    );
  (0, React.useEffect)((): (() => void) => {
    let callback = (): void => {
      setRestoreCount(props.doc.restoreCount());
      let value: string = props.doc.title();
      value !== "" &&
        value !== document.title &&
        (document.title = value);
    };
    callback();
    return props.doc.subscribe(callback);
  }, [props.doc]);
  return (
    <EditorChromeRoot>
      <EditorToastProvider>
        {loadState === "live" ? (<DesignCanvas key={restoreCount} {...props} />) : (<CanvasLoadFailure
            doc={props.doc}
            filePath={props.filePath}
          />)}
        <R_useExportDeliveries />
        <PendingEditorToasts />
        <ScreenReaderAnnouncer />
        <CanvasDialogHost />
        <CodePasteTrustDialog />
      </EditorToastProvider>
    </EditorChromeRoot>
  );
}
export {
  DesignDocumentRoot,
  initializeDesignKeyboardBindings,
};
