import { afterEach, expect, it, vi } from "vitest";
import { downloadsWithheld, isSavableDownloadName, saveThroughHost } from "./host-downloads";

type Host = { downloads?: unknown; use?: unknown };
const setHost = (host: Host | undefined) => {
  (globalThis as { designHost?: Host }).designHost = host;
};
afterEach(() => setHost(undefined));

it("文件名：去掉不可见字符后，扩展名在宿主白名单内才可保存", () => {
  expect(isSavableDownloadName("design.png")).toBe(true);
  expect(isSavableDownloadName("report.PDF")).toBe(true);
  expect(isSavableDownloadName("design.png​")).toBe(true);
  expect(isSavableDownloadName("tool.exe")).toBe(false);
  expect(isSavableDownloadName("noextension")).toBe(false);
});

it("宿主有保存方法：交出字节并返回 saved，带请求 id", async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  setHost({ downloads: { save } });
  const result = await saveThroughHost(new Uint8Array([1, 2, 3]), "a.png", { request: "req1" });
  expect(result).toEqual({ outcome: "saved", code: "" });
  expect(save).toHaveBeenCalledOnce();
  const arg = save.mock.calls[0][0];
  expect(arg.filename).toBe("a.png");
  expect(arg.request).toBe("req1");
  expect([...new Uint8Array(arg.data)]).toEqual([1, 2, 3]);
});

it("没有请求 id 时不带 request 字段；宿主拒绝时区分取消与不支持", async () => {
  const save = vi.fn().mockRejectedValueOnce({ code: "declined" }).mockRejectedValueOnce({ code: "too_large" });
  setHost({ downloads: { save } });
  expect(await saveThroughHost(new Uint8Array(1), "a.png")).toEqual({ outcome: "declined", code: "declined" });
  expect(await saveThroughHost(new Uint8Array(1), "a.png")).toEqual({ outcome: "unsupported", code: "too_large" });
  expect("request" in save.mock.calls[0][0]).toBe(false);
});

it("宿主没有保存方法：返回 unsupported（no_shell_save）；没声明下载能力不算被拒绝", async () => {
  setHost(undefined);
  expect(await saveThroughHost(new Uint8Array(1), "a.png")).toEqual({ outcome: "unsupported", code: "no_shell_save" });
  expect(await downloadsWithheld(10)).toBe(false);
});
