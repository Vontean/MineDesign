import { beforeEach, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  handler: null as null | ((...args: unknown[]) => void),
  exports: null as unknown,
  declined: [] as unknown[][],
}));
vi.mock("../platform/frame-host-bridge", () => ({
  setFrameExportHandler: (handler: typeof bridge.handler) => (bridge.handler = handler),
  setFrameExports: (formats: unknown) => (bridge.exports = formats),
  declineFrameExport: (...args: unknown[]) => bridge.declined.push(args),
}));
vi.mock("../platform/frame-host-validation", () => ({
  exportFormatPattern: /^[a-z0-9]{1,8}$/,
  exportVariantIdPattern: /^[a-z][a-z0-9_-]{0,31}$/,
}));
const save = vi.hoisted(() => vi.fn());
vi.mock("../platform/host-downloads", () => ({ saveThroughHost: save }));

import { exportCapabilitiesByFormat, normalizeExportFormats, registerExportFormats, type ExportResultEvent } from "./host-registry";

const produce = async () => ({ filename: "a.html", data: new Uint8Array([1]) });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  bridge.handler = null;
  bridge.exports = null;
  bridge.declined = [];
  save.mockReset();
});

it("登记时丢弃格式不合法的条目，变体合并成一个能力", () => {
  const formats = normalizeExportFormats([
    { format: "HTML", produce },
    { format: "pdf", produce },
    { format: "png", variant: "a", produce },
    { format: "png", variant: "b", disabled: true, produce },
  ]);
  expect(formats.map((format) => format.format)).toEqual(["pdf", "png", "png"]);
  expect(exportCapabilitiesByFormat(formats)).toEqual([
    { format: "pdf" },
    { format: "png", variants: [{ id: "a" }, { id: "b", disabled: true }] },
  ]);
});

it("变体全部禁用时整个格式标为禁用", () => {
  const capabilities = exportCapabilitiesByFormat([{ format: "png", variant: "a", disabled: true, produce }]);
  expect(capabilities).toEqual([{ format: "png", disabled: true, variants: [{ id: "a" }] }]);
});

it("宿主请求导出：生成文件并交给宿主保存，结果交给 onResult，注销后撤回登记", async () => {
  save.mockResolvedValue({ outcome: "saved", code: "" });
  const results: ExportResultEvent[] = [];
  const unregister = registerExportFormats([{ format: "html", produce }], { onResult: (result) => results.push(result) });
  expect(bridge.exports).toEqual([{ format: "html" }]);
  bridge.handler?.("html", "req1", false, undefined, false, 6e4, undefined);
  await flush();
  expect(results).toEqual([{ format: "html", outcome: "delivered", code: "", filename: "a.html" }]);
  expect(save).toHaveBeenCalledWith(expect.anything(), "a.html", { request: "req1" });
  unregister();
  expect(bridge.exports).toBeNull();
  expect(bridge.handler).toBeNull();
});

it("生成失败：结果为 failed，并向宿主拒绝该请求；被取消则标为 cancelled", async () => {
  const results: ExportResultEvent[] = [];
  registerExportFormats(
    [
      { format: "html", produce: async () => Promise.reject(new Error("boom")) },
      {
        format: "pdf",
        produce: async () => {
          const error = new Error("export cancelled");
          error.name = "ExportCancelled";
          throw error;
        },
      },
    ],
    { onResult: (result) => results.push(result) },
  );
  bridge.handler?.("html", "r1", false, undefined, false, 6e4, undefined);
  await flush();
  bridge.handler?.("pdf", "r2", false, undefined, false, 6e4, undefined);
  await flush();
  expect(results.map((result) => [result.format, result.outcome, result.code])).toEqual([
    ["html", "failed", "producer_failed"],
    ["pdf", "declined", "cancelled"],
  ]);
  expect(bridge.declined).toEqual([["r1", false], ["r2", true]]);
});

it("被禁用的格式：直接忽略，不调用生成函数", async () => {
  const run = vi.fn(produce);
  registerExportFormats([{ format: "html", disabled: true, produce: run }]);
  bridge.handler?.("html", "r1", false, undefined, false, 6e4, undefined);
  await flush();
  expect(run).not.toHaveBeenCalled();
});
