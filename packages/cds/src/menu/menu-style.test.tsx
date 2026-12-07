// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { initializeCdsIndex } from "../index";
import { Menu } from "./menu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
initializeCdsIndex();

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

it.each([
  ["自定义按钮", { renderTrigger: <button type="button" /> }],
  ["默认按钮", { label: "菜单" }],
  ["纯图标按钮", { iconOnly: true, tooltip: false, "aria-label": "菜单" }],
])("Menu 的 style 函数收到%s的触发器状态", (_label, triggerProps) => {
  const style = vi.fn((state: { open: boolean; disabled: boolean }) => ({ opacity: state.disabled ? 0.5 : 1 }));
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(
    <Menu items={[]} disabled style={style} {...triggerProps} />,
  ));
  expect(style).toHaveBeenCalled();
  const state = style.mock.calls.at(-1)![0];
  expect(state).toMatchObject({ open: false, disabled: true });
  expect(state).not.toHaveProperty("side");
  expect(host.querySelector("button")?.style.opacity).toBe("0.5");
});
