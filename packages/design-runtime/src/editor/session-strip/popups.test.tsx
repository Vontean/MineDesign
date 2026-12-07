// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createDesignRuntime } from "../../app-runtime";
import {
  SessionActionsPopover,
  SessionPopup,
} from "./popups";
import { cornerRadiusIcon } from "../properties/tooltip";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
createDesignRuntime({ boot: false });

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

describe("SessionPopup 图标渲染", () => {
  it("支持 React 元素图标、CDS 自定义图标数据与图标名字符串", () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => {
      root!.render(
        <div>
          <SessionPopup
            testid="popup-react-icon"
            title="React icon"
            icon={<span data-testid="custom-react-glyph">R</span>}
          >
            <div>Body</div>
          </SessionPopup>
          <SessionPopup
            testid="popup-cds-custom"
            title="CDS custom icon"
            icon={cornerRadiusIcon}
          >
            <div>Body</div>
          </SessionPopup>
          <SessionPopup
            testid="popup-cds-name"
            title="CDS icon name"
            icon="ListBullet"
          >
            <div>Body</div>
          </SessionPopup>
        </div>,
      );
    });

    const reactBtn = host.querySelector('[data-testid="popup-react-icon"]');
    expect(reactBtn).not.toBeNull();
    expect(reactBtn?.querySelector('[data-testid="custom-react-glyph"]')?.textContent).toBe("R");

    const cdsCustomBtn = host.querySelector('[data-testid="popup-cds-custom"]');
    expect(cdsCustomBtn).not.toBeNull();
    expect(cdsCustomBtn?.querySelector("svg")).not.toBeNull();

    const cdsNameBtn = host.querySelector('[data-testid="popup-cds-name"]');
    expect(cdsNameBtn).not.toBeNull();
    expect(cdsNameBtn?.querySelector("svg")).not.toBeNull();
  });
});

describe("SessionActionsPopover 背景编辑与色板弹层", () => {
  it("接收 React 元素 face 时能正常渲染触发色块并展开自定义面板", () => {
    const onSwatch = vi.fn();
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => {
      root!.render(
        <SessionActionsPopover
          testid="bg-popover"
          title="Background color"
          paint="linear-gradient(90deg, #ff0000, #0000ff)"
          swatches={[
            { name: "none", label: "No fill", color: "transparent", empty: true },
            { name: "ink", label: "Ink", color: "#111111" },
          ]}
          value={null}
          kind={{
            value: "gradient",
            options: [
              { value: "color", label: "Color" },
              { value: "gradient", label: "Gradient" },
            ],
            onChange: vi.fn(),
          }}
          custom={{
            seed: "#ff0000",
            onChange: vi.fn(),
          }}
          face={<div data-testid="gradient-editor-face">Gradient face</div>}
          onSwatch={onSwatch}
        />,
      );
    });

    const trigger = host.querySelector<HTMLButtonElement>('[data-testid="bg-popover"]');
    expect(trigger).not.toBeNull();
    expect(trigger?.querySelector("[data-swatch-dot]")).not.toBeNull();

    act(() => {
      trigger?.click();
    });
    expect(document.body.querySelector('[data-testid="gradient-editor-face"]')?.textContent).toBe(
      "Gradient face",
    );
  });
});
