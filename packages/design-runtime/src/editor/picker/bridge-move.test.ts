import { describe, expect, it, vi } from "vitest";
import {
  cancelPickerMove,
  clearPickerDropPlan,
  pickerMoveHold,
  planPickerDrop,
} from "./bridge";
import type { PreviewHandle } from "../../contracts/geometry";
import type { PickerDropItem } from "../../contracts/picker-bridge";

const VALID_MOVE_ID = "0123456789abcdef";
const SAMPLE_ITEMS: PickerDropItem[] = [
  { tid: 1, tag: "div", w: 120, h: 48, dx: 0, dy: 0 },
];

function makePreview(result: unknown = true) {
  const executeJavaScript = vi.fn(async () => result);
  const executeJavaScriptUnchecked = vi.fn();
  const preview: PreviewHandle = {
    executeJavaScript,
    executeJavaScriptUnchecked,
  };
  return { preview, executeJavaScript, executeJavaScriptUnchecked };
}

describe("picker move session bridge", () => {
  it("非法 moveId 时拒绝打开移动宿主且不执行预览脚本", async () => {
    const { preview, executeJavaScript } = makePreview(true);
    await expect(pickerMoveHold(preview, "not-a-hex-id", "open")).resolves.toBe(false);
    await expect(pickerMoveHold(preview, "[object Object]", "open")).resolves.toBe(false);
    expect(executeJavaScript).not.toHaveBeenCalled();
  });

  it("同一合法 16 位十六进制移动会话可完成预览打开、落点规划、关闭与清理", async () => {
    const planPayload = { container: 10, landing: [{ tid: 1, x: 20, y: 30 }], refused: [] };
    const { preview, executeJavaScript, executeJavaScriptUnchecked } = makePreview(true);

    await expect(pickerMoveHold(preview, VALID_MOVE_ID, "open")).resolves.toBe(true);
    expect(executeJavaScript).toHaveBeenLastCalledWith(
      expect.stringContaining(`moveHost('${VALID_MOVE_ID}', 'open')`),
      1e4,
    );

    executeJavaScript.mockResolvedValueOnce(planPayload);
    await expect(
      planPickerDrop(preview, VALID_MOVE_ID, 20, 30, SAMPLE_ITEMS, "flow"),
    ).resolves.toEqual(planPayload);
    expect(executeJavaScript).toHaveBeenLastCalledWith(
      expect.stringContaining(`dropPlanAt('${VALID_MOVE_ID}',20,30,`),
      1500,
    );

    clearPickerDropPlan(preview, VALID_MOVE_ID, true);
    expect(executeJavaScriptUnchecked).toHaveBeenCalledWith(
      expect.stringContaining(`dropPlanClear('${VALID_MOVE_ID}',true)`),
    );

    await expect(pickerMoveHold(preview, VALID_MOVE_ID, "close")).resolves.toBe(true);
    expect(executeJavaScript).toHaveBeenLastCalledWith(
      expect.stringContaining(`moveHost('${VALID_MOVE_ID}', 'close')`),
      1e4,
    );
  });

  it("无效落点、非法坐标或取消移动时不触发落点规划并安全清理会话", async () => {
    const { preview, executeJavaScript, executeJavaScriptUnchecked } = makePreview(null);

    await expect(
      planPickerDrop(preview, "invalid-move-id", 10, 20, SAMPLE_ITEMS, "flow"),
    ).resolves.toBeNull();
    await expect(
      planPickerDrop(preview, VALID_MOVE_ID, Number.NaN, 20, SAMPLE_ITEMS, "flow"),
    ).resolves.toBeNull();
    await expect(
      planPickerDrop(preview, VALID_MOVE_ID, 10, 20, [], "flow"),
    ).resolves.toBeNull();
    expect(executeJavaScript).not.toHaveBeenCalled();

    cancelPickerMove(preview, VALID_MOVE_ID);
    clearPickerDropPlan(preview, VALID_MOVE_ID, false);
    expect(executeJavaScriptUnchecked).toHaveBeenCalledWith(
      expect.stringContaining(`moveCancel('${VALID_MOVE_ID}')`),
    );
    expect(executeJavaScriptUnchecked).toHaveBeenCalledWith(
      expect.stringContaining(`dropPlanClear('${VALID_MOVE_ID}',false)`),
    );
  });
});
