import { describe, expect, it } from "vitest";
import {
  collectExportUploadedAssets,
  findExportBlobReferences,
  mapWithConcurrency,
  parentDirectoryOfExportPath,
} from "./uploaded-assets";

const blobId = "0123456789abcdef0123456789abcdef";

describe("findExportBlobReferences", () => {
  it("收集项目内的上传文件引用", () => {
    const references = findExportBlobReferences(
      'src="' + blobId + '.png" and url(/_blob/' + blobId + ")",
      false,
    );
    expect([...references]).toEqual([["_blob/" + blobId, blobId]]);
  });

  it("开启后同时收集模拟器的 blob 地址", () => {
    const url = "blob:https://example.test/123e4567-e89b-12d3-a456-426614174000";
    expect([...findExportBlobReferences(url, true)]).toEqual([
      [url, "123e4567-e89b-12d3-a456-426614174000"],
    ]);
    expect(findExportBlobReferences(url, false).size).toBe(0);
  });
});

describe("parentDirectoryOfExportPath", () => {
  it("返回上一级目录，没有目录时为空串", () => {
    expect(parentDirectoryOfExportPath("boards/a.dc.html")).toBe("boards");
    expect(parentDirectoryOfExportPath("boards/nested/a.dc.html")).toBe("boards/nested");
    expect(parentDirectoryOfExportPath("a.dc.html")).toBe("");
  });
});

describe("mapWithConcurrency", () => {
  it("保持输入顺序并限制并发", async () => {
    let running = 0;
    let peak = 0;
    const result = await mapWithConcurrency([1, 2, 3, 4, 5], 2, async (item: number) => {
      running += 1;
      peak = Math.max(peak, running);
      await Promise.resolve();
      running -= 1;
      return item * 2;
    });
    expect(result).toEqual([2, 4, 6, 8, 10]);
    expect(peak).toBe(2);
  });
});

describe("collectExportUploadedAssets", () => {
  it("下载引用的上传文件并把引用改写成相对路径", async () => {
    const files = new Map([
      ["boards/a.dc.html", '<img src="/_blob/' + blobId + '">'],
    ]);
    const result = await collectExportUploadedAssets(files, "boards/a.dc.html", async () => ({
      data: new Uint8Array([1, 2, 3]),
      type: "image/png",
    }));
    expect(result.entries).toEqual([
      { name: "assets/" + blobId + ".png", data: new Uint8Array([1, 2, 3]) },
    ]);
    expect(result.sources.get("boards/a.dc.html")).toBe(
      '<img src="../assets/' + blobId + '.png">',
    );
    expect(result.missing).toEqual([]);
    expect(result.mentionsUploads).toBe(true);
  });

  it("下载失败时记录缺失引用及使用它的文件", async () => {
    const files = new Map([
      ["a.dc.html", '<img src="/_blob/' + blobId + '">'],
    ]);
    const result = await collectExportUploadedAssets(
      files,
      "a.dc.html",
      async () => {
        throw new Error("the server did not return the file");
      },
    );
    expect(result.entries).toEqual([]);
    expect(result.missing).toEqual([
      {
        ref: "_blob/" + blobId,
        why: "the server did not return the file",
        usedIn: ["a.dc.html"],
      },
    ]);
  });

  it("没有上传引用时保持文件不变", async () => {
    const files = new Map([["a.dc.html", "<p>hello</p>"]]);
    const result = await collectExportUploadedAssets(files, "a.dc.html", async () => {
      throw new Error("should not be called");
    });
    expect(result.sources.get("a.dc.html")).toBe(files.get("a.dc.html"));
    expect(result.mentionsUploads).toBe(false);
  });
});
