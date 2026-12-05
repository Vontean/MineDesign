import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  applyCanvasHistoryStep,
  applyUndoRedoStep,
  createManifestHistoryStacks,
  recordCanvasHistoryStep,
  type ApplyHistoryHost,
  type ManifestHistoryEntry,
  type UndoRedoHost,
} from "./history";
import type { ArtboardAddStep, ArtboardDeleteStep, CanvasHistoryOp, CanvasManifest } from "../manifest-history";
import { installPlatformDocumentValues } from "../../platform/document-values";
import { installPlatformFileContent, setKvClient } from "../../platform/file-content";

// 文字编辑的计数与共享空集合属于别的模块，用最小替身
vi.mock("../working-state", () => ({
  isTextEditHistoryKind: () => false,
  updateTextEditHistoryCounts: () => {},
}));
vi.mock("./shared", () => ({ emptyCanvasSelectionFiles: new Set<string>() }));

beforeAll(() => {
  installPlatformDocumentValues()();
  installPlatformFileContent()();
});

const board = (file: string, extra: Record<string, unknown> = {}) => ({ file, x: 0, y: 0, w: 100, h: 100, ...extra });
const kv = new Map<string, string>();
beforeEach(() => {
  kv.clear();
  setKvClient({
    get: async (key: string) => kv.get(key),
    set: async (key: string, value: string) => void kv.set(key, value),
    delete: async (key: string) => void kv.delete(key),
  });
});

/** 一个最小的作品：保存的清单可被 persist 改写。 */
function setup(initial: CanvasManifest) {
  const saved = { current: initial };
  const persisted: Partial<CanvasManifest>[] = [];
  const switched: string[] = [];
  const host: ApplyHistoryHost = {
    doc: { content: () => ({ files: {} }) },
    frames: { current: new Map() },
    savedManifest: saved,
    activePage: { current: "page-1" },
    switchPage: (page) => void switched.push(page),
    persist: (next) => {
      persisted.push(next);
      saved.current = next as CanvasManifest;
    },
  };
  return { host, saved, persisted, switched };
}

function recorder(manifest: CanvasManifest) {
  const stacks = createManifestHistoryStacks();
  const notify = vi.fn();
  const record = (step: CanvasHistoryOp, excluded: Set<string> = new Set(), extras?: string[]) =>
    recordCanvasHistoryStep(stacks, {
      pendingRecords: { current: new Map() },
      boundRecordMergers: { current: new Map() },
      textEdit: { current: null },
      manifest,
      notify,
      invalidateRedo: () => {
        stacks.redo = [];
        return () => {};
      },
    }, step, excluded, extras);
  return { stacks, notify, record };
}

it("记录一步：带上各画板此刻的深度，新建的画板不在排除表里才记，并清空重做栈", () => {
  const manifest = { artboards: [board("a.dc.html"), board("b.dc.html")] };
  const { stacks, record } = recorder(manifest);
  stacks.localDepths.set("a.dc.html", 2);
  stacks.redo = [{ op: { kind: "cover", from: 1, to: 2 }, at: 0, depths: [] }];
  record({ kind: "add", entries: [{ file: "c.dc.html", src: "", spec: board("c.dc.html") }] }, new Set(["b.dc.html"]));
  expect(stacks.redo).toEqual([]);
  expect(stacks.undo).toHaveLength(1);
  expect(stacks.undo[0].depths).toEqual([["a.dc.html", 2], ["c.dc.html", 0]]);
});

it("历史最多保留 50 步，被挤出的步数计入 trimmedUndoCount", () => {
  const { stacks, record } = recorder({ artboards: [] });
  for (let index = 0; index < 52; index++) record({ kind: "cover", from: index, to: index + 1 });
  expect(stacks.undo).toHaveLength(50);
  expect(stacks.trimmedUndoCount).toBe(2);
});

it("撤销与重做新增画板：撤销删文件和清单项，重做写回", async () => {
  const added = board("new.dc.html");
  const { host, saved } = setup({ artboards: [board("a.dc.html"), added] });
  const step: ArtboardAddStep = { kind: "add", entries: [{ file: "new.dc.html", src: "<x/>", spec: added }] };
  kv.set("file/new.dc.html", "<x/>");
  await applyCanvasHistoryStep(host, step, "undo");
  expect(saved.current.artboards.map((artboard) => artboard.file)).toEqual(["a.dc.html"]);
  expect(kv.has("file/new.dc.html")).toBe(false);
  await applyCanvasHistoryStep(host, step, "redo");
  expect(saved.current.artboards.map((artboard) => artboard.file)).toEqual(["a.dc.html", "new.dc.html"]);
  expect(kv.get("file/new.dc.html")).toBe("<x/>");
});

it("撤销删除画板：按原位置写回，并带回随之删掉的批注", async () => {
  const { host, saved } = setup({ artboards: [board("a.dc.html"), board("c.dc.html")], annotations: [] });
  const step: ArtboardDeleteStep = {
    kind: "delete",
    entries: [{ file: "b.dc.html", src: "<b/>", spec: board("b.dc.html"), index: 1 }],
    anns: [{ spec: { id: "n1", kind: "note" }, index: 0 }],
  };
  await applyCanvasHistoryStep(host, step, "undo");
  expect(saved.current.artboards.map((artboard) => artboard.file)).toEqual(["a.dc.html", "b.dc.html", "c.dc.html"]);
  expect(saved.current.annotations?.map((annotation) => annotation.id)).toEqual(["n1"]);
  expect(kv.get("file/b.dc.html")).toBe("<b/>");
});

it("撤销删除整页：页面回到原位，并切到这一页", async () => {
  const pages = [{ id: "page-1", name: "Page 1" }, { id: "page-3", name: "Page 3" }];
  const { host, saved, switched } = setup({ artboards: [board("a.dc.html")], pages });
  const step: ArtboardDeleteStep = {
    kind: "delete",
    entries: [{ file: "b.dc.html", src: "", spec: board("b.dc.html", { page: "page-2" }), index: 1 }],
    page: { spec: { id: "page-2", name: "Page 2" }, index: 1 },
  };
  await applyCanvasHistoryStep(host, step, "undo");
  expect(saved.current.pages?.map((page) => page.id)).toEqual(["page-1", "page-2", "page-3"]);
  expect(switched).toEqual(["page-2"]);
  expect(step.page?.relisted).toBe(true);
});

it("画板内 Tweaks 的步骤：画板没打开返回 false", async () => {
  const { host } = setup({ artboards: [] });
  expect(await applyCanvasHistoryStep(host, { kind: "tweak", file: "a.dc.html", from: {}, to: { x: 1 } }, "undo")).toBe(false);
  const setTweaks = vi.fn();
  host.frames.current.set("a.dc.html", { setTweaks, flushPending: () => {}, dropRedo: () => () => {} });
  await applyCanvasHistoryStep(host, { kind: "tweak", file: "a.dc.html", from: { x: 0 }, to: { x: 1 } }, "undo");
  expect(setTweaks).toHaveBeenCalledWith({ x: 0 });
});

/** 撤销、重做用的宿主：reachable 取对应栈顶。 */
function undoRedoHost(stacks: ReturnType<typeof createManifestHistoryStacks>, apply: UndoRedoHost["applyToDocument"]) {
  const said: string[] = [];
  const toasts: unknown[] = [];
  const host: UndoRedoHost = {
    showToast: (message) => void toasts.push(message),
    say: (message) => void said.push(message),
    hostGesturing: { current: false },
    notify: vi.fn(),
    applyToDocument: apply,
    reachable: (direction) => (direction === "undo" ? stacks.undo : stacks.redo).at(-1) ?? null,
    applyBound: vi.fn(),
    latestManifest: { current: { artboards: [] } },
  };
  return { host, said, toasts };
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const entry = (op: CanvasHistoryOp): ManifestHistoryEntry => ({ op, at: 0, depths: [] });

it("撤销成功：步骤移到重做栈并播报操作名；没有可达步骤时返回 false", async () => {
  const stacks = createManifestHistoryStacks();
  const { host, said } = undoRedoHost(stacks, async () => undefined);
  expect(applyUndoRedoStep(stacks, host, "undo")).toBe(false);
  stacks.undo.push(entry({ kind: "rename", file: "a.dc.html", from: "Old", to: "New" }));
  expect(applyUndoRedoStep(stacks, host, "undo")).toBe(true);
  expect(stacks.applying).not.toBeNull();
  await flush();
  expect(stacks.undo).toHaveLength(0);
  expect(stacks.redo).toHaveLength(1);
  expect(stacks.redo[0].sealed).toBe(true);
  expect(said).toEqual(["Artboard rename undone."]);
  expect(stacks.applying).toBeNull();
});

it("应用期间再次撤销被忽略", async () => {
  const stacks = createManifestHistoryStacks();
  const { host } = undoRedoHost(stacks, async () => undefined);
  stacks.undo.push(entry({ kind: "cover", from: 1, to: 2 }), entry({ kind: "cover", from: 0, to: 1 }));
  expect(applyUndoRedoStep(stacks, host, "undo")).toBe(true);
  expect(applyUndoRedoStep(stacks, host, "undo")).toBe(true);
  await flush();
  expect(stacks.undo).toHaveLength(1);
  expect(stacks.redo).toHaveLength(1);
});

it("应用失败：步骤放回原栈并提示错误", async () => {
  const stacks = createManifestHistoryStacks();
  const { host, toasts } = undoRedoHost(stacks, async () => {
    throw new Error("disk full");
  });
  stacks.undo.push(entry({ kind: "cover", from: 1, to: 2 }));
  applyUndoRedoStep(stacks, host, "undo");
  await flush();
  expect(stacks.undo).toHaveLength(1);
  expect(stacks.redo).toHaveLength(0);
  expect(String(toasts[0])).toContain("disk full");
  expect(stacks.applying).toBeNull();
});

it("批注已满：步骤放回原栈并以警告提示", async () => {
  const stacks = createManifestHistoryStacks();
  const { host, toasts } = undoRedoHost(stacks, async () => "full");
  stacks.undo.push(entry({ kind: "ann-delete", spec: { id: "n1", kind: "note" }, index: 0 }));
  applyUndoRedoStep(stacks, host, "undo");
  await flush();
  expect(stacks.undo).toHaveLength(1);
  expect(toasts).toHaveLength(1);
});

it("没有变化的步骤：不进对侧栈，也不留在原栈", async () => {
  const stacks = createManifestHistoryStacks();
  const { host, said } = undoRedoHost(stacks, async () => "nothing");
  stacks.undo.push(entry({ kind: "cover", from: 1, to: 2 }));
  applyUndoRedoStep(stacks, host, "undo", true);
  await flush();
  expect(stacks.undo).toHaveLength(0);
  expect(stacks.redo).toHaveLength(0);
  expect(said).toEqual([]);
});
