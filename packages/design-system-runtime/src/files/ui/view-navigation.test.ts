// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { type ActiveDesignSystemView, useViewNavigation } from "./view-navigation";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Navigation = ReturnType<typeof useViewNavigation>;

const docs = [{ path: "docs/a.md", id: "a", title: "A", markdown: "# A\n\n## Part" }];
const components = [{ name: "Button", previewHeight: 100 }];
let nav: Navigation;
let container: HTMLElement;
let root: ReturnType<typeof createRoot>;
let view = { docs, components } as never;
const scroller = { current: { scrollTop: 120 } as HTMLElement };
const section = { current: "colors" };

function Harness() {
  nav = useViewNavigation(view, scroller, section);
  return null;
}

beforeEach(() => {
  container = document.createElement("div");
  root = createRoot(container);
  view = { docs, components } as never;
  act(() => root.render(createElement(Harness)));
});
afterEach(() => act(() => root.unmount()));

const kind = (): ActiveDesignSystemView["kind"] => nav.activeView.kind;

it("打开文档后进入文档视图，并记住返回的章节与滚动位置", () => {
  act(() => nav.openDoc("docs/a.md", "part"));
  expect(nav.activeView).toEqual({ kind: "doc", path: "docs/a.md", returnSection: "colors", returnScrollTop: 120 });
  expect(nav.activeDoc?.title).toBe("A");
  expect(nav.pendingDocHashRef.current).toBe("part");
});

it("从文档返回主页面时，安排恢复原来的滚动位置", () => {
  act(() => nav.openDoc("docs/a.md"));
  act(() => nav.goBack());
  expect(kind()).toBe("main");
  expect(nav.pendingMainJumpRef.current).toEqual({ type: "scrollTop", top: 120, section: "colors" });
});

it("在文档与组件之间跳转后，返回按走过的路径一步步退回", () => {
  act(() => nav.openDoc("docs/a.md"));
  act(() => nav.openComponent("Button"));
  expect(nav.activeView).toMatchObject({ kind: "components", selected: "Button" });
  act(() => nav.goBack());
  expect(nav.activeView).toMatchObject({ kind: "doc", path: "docs/a.md" });
});

it("进入组件走查前所在的位置记入返回栈，返回时回到那里", () => {
  act(() => nav.openComponentsOverview());
  expect(nav.activeView).toMatchObject({ kind: "components", selected: null });
  act(() => nav.goBack());
  expect(kind()).toBe("main");
  expect(nav.pendingMainJumpRef.current).toEqual({ type: "scrollTop", top: 120, section: "colors" });
});

it("当前文档从作品里消失时自动回到主页面", () => {
  act(() => nav.openDoc("docs/a.md"));
  view = { docs: [], components } as never;
  act(() => root.render(createElement(Harness)));
  expect(kind()).toBe("main");
});
