import { afterEach, expect, it, vi } from "vitest";
import { setUiLocale } from "@minedesign/contracts/ui-locale";
// 运行时常量由启动流程初始化，这里只需要字节单位
vi.mock("./file-table", () => ({ KIBIBYTE: 1024, MEBIBYTE: 1024 * 1024, DESIGN_SYSTEM_INLINE_LIMITS: { total: 0 } }));
import {
  assetStorageUsageMessage,
  reclaimAssetsButtonLabel,
  reclaimAssetsConfirmation,
  reclaimAssetsResultMessage,
} from "./asset-store";

afterEach(() => setUiLocale("en"));

const KB = 1024;
const MB = 1024 * 1024;
const result = (freed: number[], kept: string[] = [], flags: { unavailable?: boolean; rateLimited?: boolean } = {}) => ({
  freed: new Map(freed.map((bytes, index) => [`id${index}`, bytes])),
  kept,
  unavailable: false,
  rateLimited: false,
  ...flags,
});

it("用量行只显示文件数与已用大小，没有存储上限", () => {
  const listed = { state: "listed", byId: new Map(), usage: { files: 12, bytes: 3.4 * MB, maxFiles: 500, maxBytes: 100 * MB } } as never;
  expect(assetStorageUsageMessage(listed, { files: 0, bytes: 0 })).toBe("Asset files: 12 · 3.4 MB");
  setUiLocale("zh-Hans");
  expect(assetStorageUsageMessage(listed, { files: 12, bytes: 0 })).toBe("素材文件 12 个 · 3.4 MB");
  expect(assetStorageUsageMessage({ state: "unknown" } as never, { files: 0, bytes: 0 })).toBe("");
});

it("清理链接：有可清理的文件才出现；分组文件过多时给不带大小的入口；删除不可用时不出现", () => {
  expect(reclaimAssetsButtonLabel(1.2 * MB, 3, false)).toBe("Clean up unused files (1.2 MB)");
  expect(reclaimAssetsButtonLabel(0, 0, false)).toBe("");
  expect(reclaimAssetsButtonLabel(0, 0, false, true)).toBe("Clean up unused files");
  expect(reclaimAssetsButtonLabel(1.2 * MB, 3, true)).toBe("");
  setUiLocale("zh-Hans");
  expect(reclaimAssetsButtonLabel(1.2 * MB, 3, false)).toBe("清理未使用的文件（1.2 MB）");
});

it("确认框正文：英文按数量用单复数，中英都不提早期版本", () => {
  expect(reclaimAssetsConfirmation(1, 100 * KB)).toBe(
    "This permanently deletes 1 unused file (100 KB), such as assets you removed or whose import you undid. Files this design system uses are not affected. After cleanup, you can’t undo earlier edits.",
  );
  expect(reclaimAssetsConfirmation(3, 1.2 * MB)).toContain("deletes 3 unused files (1.2 MB)");
  setUiLocale("zh-Hans");
  const zh = reclaimAssetsConfirmation(3, 1.2 * MB);
  expect(zh).toBe("将永久删除 3 个未使用的文件（1.2 MB），例如已移除或撤销导入的素材。当前设计系统用到的文件不受影响。清理后，之前的编辑将不能撤销。");
  expect(zh).not.toContain("早期版本");
});

it("完成与部分完成：单复数按实际数量；未轮到的文件也算没删掉；不出现限流", () => {
  expect(reclaimAssetsResultMessage(result([1.2 * MB]))).toBe("Cleaned up 1 file and freed 1.2 MB.");
  expect(reclaimAssetsResultMessage(result([0.4 * MB, 0.4 * MB, 0.4 * MB]))).toBe("Cleaned up 3 files and freed 1.2 MB.");
  expect(reclaimAssetsResultMessage(result([MB, 0.5 * MB], ["x"]))).toBe(
    "Cleaned up 2 files and freed 1.5 MB. 1 file couldn’t be deleted yet. Try again in a moment.",
  );
  // 被限流中途停下：尝试 4 个、删了 1 个，另外 3 个算没删掉
  expect(reclaimAssetsResultMessage(result([2 * MB], [], { rateLimited: true }), 4)).toBe(
    "Cleaned up 1 file and freed 2 MB. 3 files couldn’t be deleted yet. Try again in a moment.",
  );
  expect(reclaimAssetsResultMessage(result([], ["x", "y"]))).toBe("2 files couldn’t be deleted yet. Try again in a moment.");
  setUiLocale("zh-Hans");
  expect(reclaimAssetsResultMessage(result([MB, 0.5 * MB], ["x"]))).toBe("已清理 2 个文件，释放 1.5 MB。1 个文件暂时无法删除，请稍后再试。");
  expect(reclaimAssetsResultMessage(result([1.2 * MB, 0]))).toBe("已清理 2 个文件，释放 1.2 MB。");
});
