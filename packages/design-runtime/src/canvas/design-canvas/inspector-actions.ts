import { addContrastToAnnouncement, propertyEditAnnouncement } from "../../editor/accessibility/announcements";
import { announce } from "../../editor/accessibility/announcer";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { routeStyleEditsByElementKind } from "../../editor/css/edit-validation";
import {
  CropIsNotAvailableHereForMessage,
  SessionElementStateUnloadedTurnedAutoConfig,
} from "../../editor/session/element-state";
import { pickReplacementImage, pickReplacementVideo } from "./inspector-media";
import type { CanvasArtboardEntry, CanvasStyleEdit } from "../../contracts/canvas-artboard-entry";
import type { ElementSelectionEntry } from "../../editor/selection/canvas-selection";
import type { SelectionInspectorProbe } from "./selection-inspector";
import type { ElementSessionState } from "../../editor/session/element-state";

/** 对比度预览回调；实现由属性面板在需要时写入。 */
interface ContrastPreviewRef {
  current: { check?: unknown; resolve?(color: unknown): unknown } | undefined;
}

export function useCanvasInspectorEdits(
  readSelection: () => [string, { tids: number[] }][],
  artboardEntriesRef: { current: Map<string, CanvasArtboardEntry> },
  contrastRef: ContrastPreviewRef,
) {
  const { useCallback, useRef } = React;
  const applyPropertyEdit = useCallback(
    (edits: ReadonlyArray<CanvasStyleEdit>, options?: { live?: boolean }) => {
      const undo = !options?.live;
      const selectedKinds = new Set();
      const targets = [...readSelection()].map(([file, selection]) => {
        const entry = artboardEntriesRef.current.get(file);
        const nodes = entry ? entry.describeTids(selection.tids) : [];
        for (const node of nodes) selectedKinds.add(node.kind);
        return { entry, nodes };
      });
      const mixedKinds = selectedKinds.size > 1;
      const contrast = contrastRef.current;
      const updates = targets.map(({ entry, nodes }) =>
        entry ? entry.setStylePropsPerTid(
          routeStyleEditsByElementKind(edits, nodes, mixedKinds),
          { undo },
        ) : Promise.resolve(false),
      );
      return Promise.all(updates).then((results) => {
        const applied = results.some(Boolean);
        if (applied && undo) {
          const properties = edits.map(([prop, value]) => ({ prop, value: value ?? null }));
          announce(addContrastToAnnouncement(
            propertyEditAnnouncement(properties),
            properties,
            contrast?.check,
            contrast?.resolve,
          ));
        }
        return applied;
      });
    },
    [readSelection],
  );

  const gestureFiles = useRef<string[] | null>(null);
  const handleStyleGesture = useCallback((phase: string) => {
    if (phase === "start") {
      const files = readSelection().map(([file]) => file);
      gestureFiles.current = files;
      for (const file of files) artboardEntriesRef.current.get(file)?.beginStyleGesture();
      return;
    }
    const files = gestureFiles.current ?? [];
    gestureFiles.current = null;
    for (const file of files) artboardEntriesRef.current.get(file)?.endStyleGesture();
  }, [readSelection]);

  return { applyPropertyEdit, handleStyleGesture };
}

export function createCanvasQuickProperties({
  selectionProbe,
  seed,
  elementSessionState,
  contrastRef,
  acrossFiles,
  artboardEntriesRef,
  selectionSource,
  canvasActionsRef,
  onApply,
  onGesture,
  showRejection,
  framePickState,
  framePickStateRef,
  dropTargetRef,
}: {
  selectionProbe: SelectionInspectorProbe | null;
  seed: SelectionInspectorProbe["seed"] | null;
  elementSessionState: ElementSessionState;
  contrastRef: ContrastPreviewRef;
  acrossFiles: boolean;
  artboardEntriesRef: { current: Map<string, CanvasArtboardEntry> };
  selectionSource: (file: string) => string;
  canvasActionsRef: { current: { setElementLink(tid: number, href: string | null): void } | null };
  onApply: (edits: ReadonlyArray<CanvasStyleEdit>, options?: { live?: boolean }) => Promise<boolean>;
  onGesture: (phase: string) => void;
  showRejection: Parameters<typeof pickReplacementImage>[0]["showRejection"];
  framePickState: Parameters<typeof pickReplacementImage>[0]["framePickState"];
  framePickStateRef: Parameters<typeof pickReplacementImage>[0]["framePickStateRef"];
  dropTargetRef: Parameters<typeof pickReplacementVideo>[0]["dropTargetRef"];
}) {
  if (!selectionProbe) return null;

  const { text, shape, box, image, other, line, primaryTag, primaryText, primaryEditable, probeEl } =
    selectionProbe;
  const allowImage = probeEl?.kind === "image" && !acrossFiles;
  const allowVideo = primaryTag === "video" && probeEl != null && !acrossFiles;
  const { cropping, target } = elementSessionState;
  return {
    text, shape, box, image, other, line, primaryTag, seed, contrastRef, onApply, onGesture,
    onEditText: primaryText && primaryEditable && !acrossFiles
      ? () => {
          artboardEntriesRef.current.get(primaryText.file)?.startTextEdit(
            selectionSource(primaryText.file), primaryText.tid,
          );
        }
      : null,
    onElementLink: primaryTag === "a" && primaryText && !acrossFiles
      // 运行时保证：链接编辑回调只接收 href 一个参数。
      ? ((href: string | null) => { canvasActionsRef.current?.setElementLink(primaryText.tid, href); }) as (...args: unknown[]) => unknown
      : undefined,
    onCrop: (allowImage || allowVideo) && probeEl != null
      ? () => { artboardEntriesRef.current.get(probeEl.file)?.toggleCrop(probeEl.tid); }
      : undefined,
    cropping: cropping !== null && cropping === probeEl?.tid,
    cropReason: target !== null && "off" in target
      ? SessionElementStateUnloadedTurnedAutoConfig[target.off]
      : target?.tid === probeEl?.tid ? undefined : CropIsNotAvailableHereForMessage(),
    onReplaceImage: allowImage
      ? () => pickReplacementImage({
          artboardEntriesRef, showRejection, selectionProbe, framePickState, framePickStateRef,
        })
      : undefined,
    findVideo: allowVideo
      ? () => artboardEntriesRef.current.get(probeEl.file)?.videoEl(probeEl.tid) ?? null
      : undefined,
    onReplaceVideo: allowVideo
      ? () => pickReplacementVideo({ artboardEntriesRef, showRejection, selectionProbe, dropTargetRef })
      : undefined,
  };
}
