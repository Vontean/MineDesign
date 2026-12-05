import { beforeAll, expect, it } from "vitest";
import {
  assignImplicitFirstCanvasPage,
  canvasPageDeleteConfirmation,
  canvasPageDeleteSnapshot,
  isCanvasPageMatch,
  neighboringCanvasPageId,
  planCanvasPageAddition,
  remainingCanvasPageObjects,
  restoreCanvasPageSpec,
  retargetCanvasPageHistory,
} from "./page-operations";
import type { ArtboardDeleteStep, CanvasManifest } from "./manifest-history";
import { installPlatformDocumentValues } from "../platform/document-values";
import { installPlatformFileContent } from "../platform/file-content";

// 页数上限由 file-content 的初始化函数提供
beforeAll(() => {
  installPlatformDocumentValues()();
  installPlatformFileContent()();
});

const board = (file: string, page?: string) => ({ file, x: 0, y: 0, w: 100, h: 100, ...(page ? { page } : {}) });
const note = (id: string, page?: string) => ({ id, kind: "note", x: 0, y: 0, ...(page ? { page } : {}) });
const pages = [
  { id: "p1", name: "Page 1" },
  { id: "p2", name: "Page 2" },
  { id: "p3", name: "Page 3" },
];
const manifest = (): CanvasManifest => ({
  artboards: [board("a.dc.html"), board("b.dc.html", "p2"), board("c.dc.html", "p2")],
  annotations: [note("n1", "p2"), note("n2")],
  pages,
});

it("删除页面的快照记下页内的画板与批注；没有这一页或只剩一页时没有快照", () => {
  const snapshot = canvasPageDeleteSnapshot(manifest(), "p2");
  expect(snapshot).toMatchObject({ spec: pages[1], index: 1 });
  expect([...snapshot!.files]).toEqual(["b.dc.html", "c.dc.html"]);
  expect([...snapshot!.notes]).toEqual(["n1"]);
  expect(canvasPageDeleteSnapshot(manifest(), "missing")).toBeNull();
  expect(canvasPageDeleteSnapshot({ artboards: [], pages: [pages[0]] }, "p1")).toBeNull();
});

it("第一页的对象不标页面时也算第一页", () => {
  const snapshot = canvasPageDeleteSnapshot(manifest(), "p1");
  expect([...snapshot!.files]).toEqual(["a.dc.html"]);
  expect([...snapshot!.notes]).toEqual(["n2"]);
});

it("等确认期间新出现的对象会被找出来，已带走的不算", () => {
  const current = manifest();
  current.artboards.push(board("late.dc.html", "p2"));
  const remaining = remainingCanvasPageObjects(current, "p2", new Set(["b.dc.html", "c.dc.html"]), new Set());
  expect(remaining.artboards.map((artboard) => artboard.file)).toEqual(["late.dc.html"]);
  expect(remaining.notes).toEqual(["n1"]);
  expect(remainingCanvasPageObjects(current, "gone", new Set(), new Set())).toEqual({ artboards: [], notes: [] });
});

it("删除页面后优先切到前一页，没有前一页就切后一页", () => {
  expect(neighboringCanvasPageId(pages, "p2")).toBe("p1");
  expect(neighboringCanvasPageId(pages, "p1")).toBe("p2");
  expect(neighboringCanvasPageId(pages, "gone")).toBeUndefined();
});

it("恢复页面按原位置放回，已经在列表里则不动", () => {
  const without = pages.filter((page) => page.id !== "p2");
  expect(restoreCanvasPageSpec(without, { spec: pages[1], index: 1 }).map((page) => page.id)).toEqual(["p1", "p2", "p3"]);
  expect(restoreCanvasPageSpec(pages, { spec: pages[1], index: 0 })).toEqual(pages);
  expect(restoreCanvasPageSpec(undefined, { spec: pages[0], index: 5 })).toEqual([pages[0]]);
});

it("换新页面 id 恢复时，页面、画板、批注与启动视图都改指新页面", () => {
  const step: ArtboardDeleteStep = {
    kind: "delete",
    entries: [{ file: "b.dc.html", src: "", spec: board("b.dc.html", "p2"), index: 1 }],
    anns: [{ spec: note("n1", "p2"), index: 0 }],
    page: { spec: pages[1], index: 1 },
    launch: { view: "canvas", page: "p2" },
  };
  retargetCanvasPageHistory(step, "p9");
  expect(step.page?.spec.id).toBe("p9");
  expect(step.entries[0].spec.page).toBe("p9");
  expect(step.anns?.[0].spec.page).toBe("p9");
  expect(step.launch).toEqual({ view: "canvas", page: "p9" });
});

it("不带页面的删除步骤不会被改动", () => {
  const step: ArtboardDeleteStep = { kind: "delete", entries: [{ file: "a", src: "", spec: board("a"), index: 0 }] };
  retargetCanvasPageHistory(step, "p9");
  expect(step.entries[0].spec.page).toBeUndefined();
});

it("给没标页面的第一页对象补上第一页 id", () => {
  const assigned = assignImplicitFirstCanvasPage(manifest().artboards, pages);
  expect(assigned.map((artboard) => artboard.page)).toEqual(["p1", "p2", "p2"]);
});

it("页面匹配：第一页同时匹配空标记", () => {
  const onlyEmpty = (id: string) => id === "";
  expect(isCanvasPageMatch(onlyEmpty, "p1", "p1")).toBe(true);
  expect(isCanvasPageMatch(onlyEmpty, "p2", "p1")).toBe(false);
  expect(isCanvasPageMatch((id) => id === "p2", "p2", "p1")).toBe(true);
});

it("新增页面：没有页面列表时补上默认第一页，并记下它供撤销还原", () => {
  const plan = planCanvasPageAddition({ artboards: [] }, false);
  if (!plan.ok) throw new Error("expected ok");
  expect(plan.manifest.pages?.map((page) => page.id)).toEqual(["page-1", "page-2"]);
  expect(plan.history).toMatchObject({ kind: "page-add", first: { id: "page-1" } });
  const second = planCanvasPageAddition(plan.manifest, false);
  if (!second.ok) throw new Error("expected ok");
  expect(second.manifest.pages?.map((page) => page.id)).toEqual(["page-1", "page-2", "page-3"]);
  expect(second.history.first).toBeUndefined();
});

it("页数到达上限时拒绝新增", () => {
  const full = Array.from({ length: 40 }, (_, index) => ({ id: "x" + String(index), name: "P" + String(index) }));
  expect(planCanvasPageAddition({ artboards: [], pages: full }, false)).toEqual({ ok: false, limit: 40 });
});

it("删除确认说明会带走的画板和批注，以及撤销快捷键", () => {
  const both = canvasPageDeleteConfirmation("Page 2", 2, 1, "Cmd+Z");
  expect(both.message).toContain("2 artboards");
  expect(both.message).toContain("Undo (Cmd+Z) brings them back");
  expect(both.danger).toBe(true);
  expect(canvasPageDeleteConfirmation("Page 2", 1, 0, "Cmd+Z").message).toContain("Its artboard will be deleted too");
  expect(canvasPageDeleteConfirmation("Page 2", 1, 0, "Cmd+Z").message).toContain("brings it back");
  expect(canvasPageDeleteConfirmation("Page 2", 0, 3, "Cmd+Z").message).toContain("3 objects");
});
