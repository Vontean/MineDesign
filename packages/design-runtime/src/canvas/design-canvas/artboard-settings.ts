import { backgroundEditAnnouncement, propertyEditAnnouncement, stackingAnnouncement } from "../../editor/accessibility/announcements";
import { announce } from "../../editor/accessibility/announcer";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { getArtboardPaperSize, isFlowExport } from "../../editor/capture/paper-and-scale";
import type { FlowExportOptions, PrintableArtboard } from "../../editor/capture/paper-and-scale";
import type { BackgroundEdit } from "../artboard-style-commands";
import { artboardOrderHistoryStep, updateArtboardGuides } from "../manifest-history";
import type { CanvasArtboard, CanvasHistoryStep } from "../manifest-history";
import type { Artboard } from "../../contracts/canvas";
import type { Dynamic } from "../../runtime-types";
import type { ArtboardManifest as StrictArtboardManifest } from "./artboards";
import { structurallyEqual } from "../../platform/document-values";
import { artboardRadiusCss, normalizeArtboardRadius, PlatformFileContentSlice, reorderArtboardsOnPages, updateArtboardRadius } from "../../platform/file-content";
import type { ArtboardGuideRecord } from "../../platform/file-content";
import type { ArtboardRadius } from "../../contracts/canvas";
import { resizeArtboardFromInput } from "./artboards";

type Ref<T> = { current: T };
type ArtboardManifest = { artboards: (CanvasArtboard & PrintableArtboard & { guides?: ArtboardGuideRecord[] })[] };
type PageFill = { background: string; backgroundColor: string; vars: Record<string, string> };
type InspectedFill = (PageFill & { file: string }) | null;
type FillUpdate = InspectedFill | ((previous: InspectedFill) => InspectedFill);

interface ArtboardFillOptions {
  frames: Ref<Map<string, {
    pageFill(): Promise<PageFill | null>;
    setPageFill(edits: BackgroundEdit[]): Promise<boolean>;
  }>>;
  activeEditorFile: Ref<string | null>;
  selectionRevision: number;
  modelRevision: number;
  historyRevision: number;
}

function useArtboardFill(file: string | null, options: ArtboardFillOptions) {
  const { useState, useRef, useCallback, useEffect } = React;
  const inspectedFile: Ref<string | null> = useRef(file);
  inspectedFile.current = file;
  const pending: Ref<{
    timer: ReturnType<typeof setTimeout> | null;
    edit: { file: string; changes: BackgroundEdit[] } | null;
  }> = useRef({ timer: null, edit: null });
  const [fill, setFill]: [InspectedFill, (next: FillUpdate) => void] = useState(null);
  const generation: Ref<number> = useRef(0);
  const activeWrites: Ref<number> = useRef(0);
  const { frames, activeEditorFile, selectionRevision, modelRevision, historyRevision } = options;

  const refresh = useCallback((target: string | null) => {
    const frame = target == null ? undefined : frames.current.get(target);
    if (target == null || !frame) {
      setFill(null);
      return;
    }
    if (activeWrites.current > 0 || pending.current.edit?.file === target) return;
    const before = generation.current;
    frame.pageFill().then((result) => {
      if (inspectedFile.current === target && generation.current === before) {
        setFill(result ? { file: target, ...result } : null);
      }
    }, () => {});
  }, []);
  useEffect(() => {
    refresh(file);
  }, [file, selectionRevision, modelRevision, historyRevision, refresh]);

  const update = useCallback((target: string, changes: BackgroundEdit[]) => {
    generation.current++;
    setFill((previous) => {
      const current = previous?.file === target ? previous : null;
      const next = {
        file: target,
        background: current ? current.background : "",
        backgroundColor: current ? current.backgroundColor : "",
        vars: current ? current.vars : {},
      };
      for (const { prop, value } of changes) {
        if (prop === "background") next.background = value ?? "";
        if (prop === "background-color") next.backgroundColor = value ?? "";
      }
      return next;
    });

    function write(file: string, edits: BackgroundEdit[]) {
      activeWrites.current++;
      function finish() {
        activeWrites.current--;
        if (activeWrites.current === 0 && pending.current.edit == null) refresh(inspectedFile.current);
      }
      (frames.current.get(file)?.setPageFill(edits) ?? Promise.resolve(false)).then((applied) => {
        if (applied) announce(backgroundEditAnnouncement(edits));
        finish();
      }, finish);
    }
    if (target === activeEditorFile.current) {
      write(target, changes);
      return;
    }

    const queue = pending.current;
    queue.edit = { file: target, changes };
    if (queue.timer != null) return;
    function flush() {
      queue.timer = null;
      const edit = queue.edit;
      queue.edit = null;
      if (!edit) return;
      write(edit.file, edit.changes);
      queue.timer = setTimeout(flush, 150);
    }
    flush();
  }, [refresh]);

  return { fill, update };
}

interface ArtboardSettingsOptions extends ArtboardFillOptions {
  selection: { artboards: Set<string>; annotations: Set<string> };
  manifest: ArtboardManifest;
  currentManifest: Ref<ArtboardManifest>;
  exportRules: FlowExportOptions;
  setPrint(file: string, mode: string): void;
  setPaper(file: string, paper: string): void;
  setSize(file: string, size: Record<string, number | undefined>, recordHistory?: boolean): void;
  setRadius(file: string, radius: ArtboardRadius | undefined, preview?: boolean): void;
  setGuides(file: string, guides: ArtboardGuideRecord[], preview: boolean): void;
  canFit(file: string): boolean;
  fitHeight(files: string[]): void;
}

/** 一张画板被选中时，合成属性面板需要的值和对应的更新入口。 */
export function useCanvasArtboardSettings(options: ArtboardSettingsOptions) {
  const { selection, manifest, exportRules, currentManifest, setPrint, setPaper, setSize, setRadius, setGuides, canFit, fitHeight } = options;
  const { artboards, annotations } = selection;
  const selected = React.useMemo(() => {
    if (artboards.size !== 1 || annotations.size > 0) return null;
    const file = [...artboards][0];
    return manifest.artboards.find((candidate) => candidate.file === file) ?? null;
  }, [artboards, annotations, manifest]);
  const { fill, update } = useArtboardFill(selected?.file ?? null, options);

  return React.useMemo(() => {
    if (!selected) return null;
    const { file, w, h, print, expand, guides, radius, frameless, title, paper } = selected;
    return {
      file, w, h,
      print: print === "flow" ? "flow" : "fixed",
      ...(isFlowExport({ expand }, exportRules) ? { fillPaginates: true } : {}),
      paper: getArtboardPaperSize(selected),
      paperSet: paper,
      guides: guides ?? [],
      radius,
      ...(frameless ? { frameless: true, label: title } : {}),
      fill: fill?.file === file ? fill : null,
      onSetPrint: (mode: string) => setPrint(file, mode),
      onSetPaper: (paper: string) => setPaper(file, paper),
      onSetSize: (size: Record<string, number | undefined>, recordHistory?: boolean) => setSize(file, size, recordHistory),
      ...(canFit(file) ? { onFitHeight: () => { fitHeight([file]); } } : {}),
      onSetFill: (edits: BackgroundEdit[]) => update(file, edits),
      onSetRadius: (radius: ArtboardRadius | undefined, preview?: boolean) => setRadius(file, radius, preview),
      onSetGuides: (guides: ArtboardGuideRecord[]) => setGuides(file, guides, false),
      onLiveGuides: (guides: ArtboardGuideRecord[]) => setGuides(file, guides, true),
      onLiveEnd: () => setGuides(file, currentManifest.current.artboards.find((candidate) => candidate.file === file)?.guides ?? [], false),
    };
  }, [selected, fill, exportRules, fitHeight, canFit, setPrint, setPaper, setSize, update, setGuides, setRadius]);
}

interface ArtboardManifestEdits {
  manifest: StrictArtboardManifest;
  current: Ref<StrictArtboardManifest>;
  saved: Ref<StrictArtboardManifest | null>;
  record: Ref<(step: CanvasHistoryStep, excluded: Set<string>) => void>;
  setPreview(manifest: StrictArtboardManifest): void;
  persist(manifest: StrictArtboardManifest): void;
}

function replaceArtboard(manifest: StrictArtboardManifest, file: string, update: (artboard: Artboard) => Artboard): StrictArtboardManifest {
  return { artboards: manifest.artboards.map((artboard) => artboard.file === file ? update(artboard) : artboard) };
}

/** 处理画板清单中的属性变更。拖动中的值只更新预览，提交时记录撤销步骤。 */
export function useArtboardManifestEdits(options: ArtboardManifestEdits) {
  const { useCallback, useRef } = React;
  const { manifest, current, saved, record, setPreview, persist } = options;

  const rename = useCallback((file: string, requestedTitle: string) => {
    const defaultTitle = file.replace(/\.dc\.html$/, "");
    const normalized = PlatformFileContentSlice(requestedTitle);
    if (normalized === undefined) return;
    const target = manifest.artboards.find((artboard) => artboard.file === file);
    const title = normalized === defaultTitle ? undefined : normalized;
    if (!target || (target.title ?? undefined) === title) return;
    // 运行时保证：画板标题经 PlatformFileContentSlice 规范化，存在时必为字符串。
    record.current({ kind: "rename", file, from: target.title as string | undefined, to: title }, new Set());
    persist(replaceArtboard(manifest, file, ({ title: _previous, ...artboard }) =>
      title ? { ...artboard, title } : artboard));
  }, [manifest, persist]);

  const setPrint = useCallback((file: string, mode: string) => {
    const target = manifest.artboards.find((artboard) => artboard.file === file);
    const previous = target?.print === "flow" ? "flow" : "fixed";
    if (!target || previous === mode) return;
    record.current({ kind: "print", file, from: previous, to: mode }, new Set());
    persist(replaceArtboard(manifest, file, ({ print: _previous, ...artboard }) =>
      mode === "flow" ? { ...artboard, print: "flow" } : artboard));
  }, [manifest, persist]);

  const setPaper = useCallback((file: string, paper: string) => {
    const target = manifest.artboards.find((artboard) => artboard.file === file);
    if (!target || target.paper === paper) return;
    record.current({ kind: "paper", file, from: target.paper, to: paper }, new Set());
    // 运行时保证：纸张选择来自面板的固定选项。
    persist(replaceArtboard(manifest, file, (artboard) => ({ ...artboard, paper: paper as Artboard["paper"] })));
  }, [manifest, persist]);

  const resize = useCallback((file: string, size: Record<string, number | undefined>, recordHistory?: boolean) => resizeArtboardFromInput(
    { record, setPreview, saved, current, persist }, file, size, recordHistory,
  ), [persist]);

  const updatePreviewableProperty = useCallback((
    file: string, kind: "guides" | "radius", value: ArtboardRadius | ArtboardGuideRecord[] | undefined, preview: boolean,
  ) => {
    const manifest = current.current;
    if (!manifest.artboards.some((artboard) => artboard.file === file)) return;
    // 没补：参考线更新入口按宽松清单返回，本模块按带几何清单继续使用；两边画板元素类型因索引签名无法互赋。
    const next: StrictArtboardManifest = kind === "guides" ? updateArtboardGuides(manifest as Dynamic, file, value) as Dynamic : updateArtboardRadius(manifest, file, value);
    if (preview) {
      current.current = next;
      setPreview(next);
      return;
    }
    const previous = (saved.current ?? manifest).artboards.find((artboard) => artboard.file === file)?.[kind];
    if (structurallyEqual(previous, value)) {
      setPreview(next);
      return;
    }
    record.current({ kind, file, from: previous, to: value }, new Set());
    persist(next);
    if (kind === "radius") {
      announce(propertyEditAnnouncement([{ prop: "border-radius", value: artboardRadiusCss(value) ?? "0px" }]));
    }
  }, [persist]);

  const setGuides = useCallback((file: string, guides: ArtboardGuideRecord[], preview: boolean) => {
    updatePreviewableProperty(file, "guides", guides.length > 0 ? [...guides] : undefined, preview);
  }, [updatePreviewableProperty]);

  const setRadius = useCallback((file: string, radius: ArtboardRadius | undefined, preview = false) => {
    updatePreviewableProperty(file, "radius", normalizeArtboardRadius(radius), preview);
  }, [updatePreviewableProperty]);

  const reorder = useCallback((files: ReadonlySet<string>, position: "front" | "back") => {
    const manifest = current.current;
    // 运行时保证：重排返回传入画板的重新排列结果，元素仍是完整画板。
    const artboards: Artboard[] | null = reorderArtboardsOnPages(manifest.artboards, files, position, manifest.pages) as Dynamic;
    if (artboards !== null) {
      // 运行时保证：清单画板就是完整画板，历史步骤按宽松画板形状记录。
      record.current(artboardOrderHistoryStep(manifest.artboards as Dynamic, artboards as Dynamic), new Set());
      persist({ ...manifest, artboards });
    }
    announce(stackingAnnouncement(position, artboards !== null));
  }, [persist]);
  const reorderRef = useRef(reorder);
  reorderRef.current = reorder;

  return { rename, setPrint, setPaper, resize, setGuides, setRadius, reorder, reorderRef };
}
