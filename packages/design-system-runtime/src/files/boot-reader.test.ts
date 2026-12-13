import { describe, expect, it } from "vitest";
import { readFilesBootState } from "./boot-reader";

// #117：索引没有记录分组顺序时，首次组装按启动文件表的插入顺序排列分组。
// 按引用应答的素材不经网络，逐个读取时最先进入文件表；批量读取必须保持同一顺序。
const INDEX = "project/design-system.json";
const listing = [
  { path: INDEX, sha256: "i", size: 1 },
  { path: "project/assets/Icons/README.md", sha256: "a", size: 1 },
  { path: "project/assets/Logos/huge-preview.png", sha256: "b", size: 1 },
  { path: "project/layout.md", sha256: "c", size: 1 },
];
const sha = Object.fromEntries(listing.map((row) => [row.path, row.sha256]));
const byReference = (path: string) => path.endsWith(".png");

function port(withBatch: boolean) {
  return {
    version: () => ({ version: "v1" }),
    list: async () => listing,
    // 网络读取要等一个宏任务；按引用应答立即返回指针
    readText: async (path: string) => {
      if (!byReference(path)) await new Promise((resolve) => setTimeout(resolve, 1));
      return { text: byReference(path) ? "pointer" : path, sha256: sha[path] };
    },
    answersByReference: byReference,
    ...(withBatch
      ? {
          readTextBatch: async (paths: readonly string[]) =>
            new Map(paths.filter((path) => !byReference(path)).map((path) => [path, { text: path, sha256: sha[path] }])),
        }
      : {}),
  };
}

async function bootFileOrder(withBatch: boolean) {
  const result = await readFilesBootState({
    port: port(withBatch) as never,
    indexPath: INDEX,
    wants: () => true,
    early: null as never,
  });
  return [...result.files.keys()];
}

describe("readFilesBootState", () => {
  it("批量读取与逐个读取的文件表顺序一致，按引用应答的素材在前", async () => {
    const perFile = await bootFileOrder(false);
    const batched = await bootFileOrder(true);
    expect(perFile[0]).toBe("project/assets/Logos/huge-preview.png");
    expect(batched).toEqual(perFile);
  });
});
