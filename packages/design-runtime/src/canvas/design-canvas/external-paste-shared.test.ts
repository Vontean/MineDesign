import { describe, expect, it } from "vitest";
import type { ExternalPasteOptions, ExternalPasteView } from "./external-paste-shared";
import { getPasteCancelMessage } from "./external-paste-shared";

function options(isEditing: boolean, pages: { id: string; name: string }[]): ExternalPasteOptions {
  return {
    document: {
      readManifest: () => ({ artboards: [], pages }),
    },
    view: { isEditing: () => isEditing },
  } as unknown as ExternalPasteOptions;
}

const controller = new AbortController();

describe("getPasteCancelMessage", () => {
  it("中断后不再粘贴", () => {
    const aborted = new AbortController();
    aborted.abort();
    expect(getPasteCancelMessage(options(true, []), aborted.signal)).toContain("cancelled");
  });

  it("离开编辑状态后不再粘贴", () => {
    expect(getPasteCancelMessage(options(false, []), controller.signal)).toContain("cancelled");
  });

  it("目标页已删除后不再粘贴", () => {
    const withPages = options(true, [{ id: "page-1", name: "Page 1" }]);
    expect(getPasteCancelMessage(withPages, controller.signal, "page-1")).toBeNull();
    expect(getPasteCancelMessage(withPages, controller.signal, "page-2")).toContain("cancelled");
    expect(getPasteCancelMessage(withPages, controller.signal, "")).toBeNull();
  });
});
