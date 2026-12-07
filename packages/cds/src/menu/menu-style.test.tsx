// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Menu } from "./menu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

it("Menu 的 style 函数交给触发器，收到的是触发器状态", () => {
  const style = vi.fn((state: { open: boolean; disabled: boolean }) => ({ opacity: state.disabled ? 0.5 : 1 }));
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(
    <Menu items={[]} disabled renderTrigger={<button type="button" data-testid="trigger" />} style={style} />,
  ));
  expect(style).toHaveBeenCalled();
  const state = style.mock.calls.at(-1)![0];
  expect(state).toMatchObject({ open: false, disabled: true });
  expect(state).not.toHaveProperty("side");
  expect(host.querySelector<HTMLElement>("[data-testid=trigger]")!.style.opacity).toBe("0.5");
});
