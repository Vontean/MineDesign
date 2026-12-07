import { beforeAll, describe, expect, it } from "vitest";
import { installPlatformDesignIndex, normalizeDesignIndex, updateDesignIndexFromDocument } from "./design-index";

beforeAll(() => installPlatformDesignIndex()());

describe("updateDesignIndexFromDocument：设计说明", () => {
  const manifest = (spec: unknown) => ({
    artboards: [],
    annotations: [{ id: "n1", x: 0, y: 400, w: 240, text: "接口 POST /orders", fill: "blue", spec }],
  });

  it("新建的说明连同空的关联一起写进 canvas.json 的 notes", () => {
    const index = normalizeDesignIndex({});
    updateDesignIndexFromDocument(index, manifest({ boards: [] }), "");
    expect(index.notes.n1.spec).toEqual({ boards: [] });
  });

  it("改关联画板会写回；不再是说明时去掉 spec", () => {
    const index = normalizeDesignIndex({});
    updateDesignIndexFromDocument(index, manifest({ boards: [] }), "");
    updateDesignIndexFromDocument(index, manifest({ boards: ["Main.dc.html"] }), "");
    expect(index.notes.n1.spec).toEqual({ boards: ["Main.dc.html"] });
    updateDesignIndexFromDocument(index, manifest(undefined), "");
    expect("spec" in index.notes.n1).toBe(false);
  });
});
