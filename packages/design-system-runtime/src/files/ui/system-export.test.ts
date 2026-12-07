import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setUiLocale } from "@minedesign/contracts/ui-locale";

const saved: Array<{ name: string; contents: string | Uint8Array; mime: string }> = [];
const notices: string[] = [];
vi.mock("../../editor/asset-upload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../editor/asset-upload")>()),
  saveDownloadFile: async (name: string, contents: string | Uint8Array, mime: string) => {
    saved.push({ name, contents, mime });
    return { outcome: "saved" } as never;
  },
}));
vi.mock("../../editor/editable-name", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../editor/editable-name")>()),
  showEditorNotification: (message: string) => { notices.push(message); },
}));

import { artifactDownloadResultMessage, exportDesignSystem } from "./system-export";

beforeEach(() => { saved.length = 0; notices.length = 0; });
afterEach(() => setUiLocale("en"));

const snapshot = { title: "Demo", files: { "tokens.json": '{"a":1}' }, readme: "# Demo", tokens: {} } as never;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

it("下载结果文案：取消随语言切换，成功带文件名和后缀", () => {
  const english = artifactDownloadResultMessage("a.zip", { outcome: "declined" } as never);
  setUiLocale("zh-Hans");
  expect(artifactDownloadResultMessage("a.zip", { outcome: "declined" } as never)).not.toBe(english);
  setUiLocale("en");
  expect(artifactDownloadResultMessage("a.zip", { outcome: "saved" } as never, " — 3 files")).toMatch(/a\.zip — 3 files$/);
});

it("README 按原文保存并提示结果，不触发忙碌状态", async () => {
  const busy: boolean[] = [];
  exportDesignSystem(snapshot, "readme", (value) => busy.push(value));
  await flush();
  expect(saved).toEqual([{ name: "README.md", contents: "# Demo", mime: "text/markdown" }]);
  expect(notices).toHaveLength(1);
  expect(busy).toEqual([]);
});
