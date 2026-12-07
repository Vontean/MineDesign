import { describe, expect, it, vi } from "vitest";
import type { DragHoverSession } from "./drag-types";
import { requestDropPlanPreview } from "./drag-hover";

function hoverSession(patch: Partial<DragHoverSession> = {}): DragHoverSession {
  return {
    gestureKey: "g",
    token: "t",
    html: "<div></div>",
    member: { tid: 0, tag: "div", w: 10, h: 10, dx: 0, dy: 0 },
    laidOut: new Map(),
    target: null,
    closing: new Map(),
    inFlight: null,
    pending: null,
    ...patch,
  };
}

const deps = {
  artboardEntries: { current: new Map() },
  hoverSession: { current: null },
  requestPreview: vi.fn(),
  pageContents: { current: { artboards: [{ file: "a.dc.html", x: 0, y: 0 }] } },
};

describe("requestDropPlanPreview", () => {
  it("请求进行中时只保留最新坐标", () => {
    const event = hoverSession({ inFlight: Promise.resolve() });
    requestDropPlanPreview(deps, event, { file: "a.dc.html", opened: Promise.resolve(true) }, 12, 34, "flow");
    requestDropPlanPreview(deps, event, { file: "a.dc.html", opened: Promise.resolve(true) }, 56, 78, "keep");
    expect(event.pending).toEqual({ cx: 56, cy: 78, mode: "keep" });
  });

  it("还没有对象标记时不发起落点请求", async () => {
    const dropPlanAt = vi.fn();
    deps.artboardEntries.current = new Map([["a.dc.html", {
      isFreeCanvas: async () => true,
      dropPlanAt,
      dropPlanClear: () => {},
      moveHost: async () => true,
    }]]);
    requestDropPlanPreview(deps, hoverSession({ html: null, member: null }), { file: "a.dc.html", opened: Promise.resolve(true) }, 1, 2, "flow");
    await Promise.resolve();
    expect(dropPlanAt).not.toHaveBeenCalled();
  });
});
