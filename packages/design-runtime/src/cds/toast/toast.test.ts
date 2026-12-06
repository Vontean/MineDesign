import { describe, expect, it } from "vitest";
import { createToastMoveState, normalizeToastTimeout } from "./toast";

describe("通知超时", () => {
  it("保留不超时与过短超时的旧语义", () => {
    expect(normalizeToastTimeout(undefined)).toBeUndefined();
    expect(normalizeToastTimeout(0)).toBe(0);
    expect(normalizeToastTimeout(-1)).toBe(-1);
    expect(normalizeToastTimeout(1_000)).toBe(6_000);
    expect(normalizeToastTimeout(8_000)).toBe(8_000);
  });

  it("每次移动状态生成递增的独立标识", () => {
    const state = createToastMoveState();
    expect(state.allocId()).toBe("cds-toast-1");
    expect(state.allocId()).toBe("cds-toast-2");
    expect(createToastMoveState().allocId()).toBe("cds-toast-1");
  });
});
