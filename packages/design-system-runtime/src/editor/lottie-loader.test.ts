// @vitest-environment happy-dom
import { deflateRawSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { createDesignSystemRuntime } from "../runtime";
import { bytesToFileDataUrl } from "./asset-resources";
import { loadLottieAsset } from "./lottie-loader";
import { isLottieJson } from "../model/lottie-detect";

beforeAll(() => {
  createDesignSystemRuntime({ boot: false });
});

function createZip(entries: Array<{ name: string; data: Uint8Array; deflate?: boolean }>): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  const encoder = new TextEncoder();

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const compressed = entry.deflate ? new Uint8Array(deflateRawSync(entry.data)) : entry.data;
    const method = entry.deflate ? 8 : 0;

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, compressed.length, true);
    lv.setUint32(22, entry.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, compressed.length, true);
    cv.setUint32(24, entry.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    localParts.push(local, compressed);
    centralParts.push(central);
    offset += local.length + compressed.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + eocd.length);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

describe("offline lottie & dotLottie loader", () => {
  const sampleJson = JSON.stringify({
    v: "5.9.0",
    fr: 60,
    ip: 0,
    op: 120,
    w: 240,
    h: 120,
    assets: [{ id: "img_0", u: "images/", p: "poster.png", e: 0 }],
    layers: [{ ty: 4, nm: "shape" }],
  });

  it("validates Lottie JSON and rejects arbitrary JSON configs", () => {
    expect(isLottieJson(sampleJson)).toBe(true);
    expect(isLottieJson(JSON.stringify({ fr: 60, op: 100 }))).toBe(false);
    expect(isLottieJson("not json")).toBe(false);
  });

  it("loads inline Lottie JSON and clones animationData to protect the cache", async () => {
    const files = { "assets/Motion/pulse.json": sampleJson };
    const first = await loadLottieAsset(
      { path: "assets/Motion/pulse.json", ext: "json" },
      files,
      { files: {} },
    );
    expect(first).not.toBeNull();
    expect(first!.meta).toEqual({
      width: 240,
      height: 120,
      frameRate: 60,
      totalFrames: 120,
      durationSeconds: 2,
    });
    (first!.animationData.layers as unknown[]).pop();

    const second = await loadLottieAsset(
      { path: "assets/Motion/pulse.json", ext: "json" },
      files,
      { files: {} },
    );
    expect((second!.animationData.layers as unknown[]).length).toBe(1);
  });

  it("reads dotLottie v1 (STORED) and v2 (DEFLATE + embedded image inlining)", async () => {
    const encoder = new TextEncoder();
    const v1Zip = createZip([
      {
        name: "animations/loader.json",
        data: encoder.encode(
          JSON.stringify({ v: "5.7.0", fr: 30, ip: 0, op: 45, w: 80, h: 80, layers: [] }),
        ),
      },
    ]);
    const v1Result = await loadLottieAsset(
      { path: "assets/Motion/v1.lottie", ext: "lottie" },
      {
        "assets/Motion/v1.lottie": bytesToFileDataUrl("application/zip+dotlottie", v1Zip),
      },
      { files: {} },
    );
    expect(v1Result?.meta).toEqual({
      width: 80,
      height: 80,
      frameRate: 30,
      totalFrames: 45,
      durationSeconds: 1.5,
    });

    const v2Zip = createZip([
      {
        name: "manifest.json",
        data: encoder.encode(JSON.stringify({ animations: [{ id: "hero" }] })),
        deflate: true,
      },
      {
        name: "a/hero.json",
        data: encoder.encode(sampleJson),
        deflate: true,
      },
      {
        name: "i/poster.png",
        data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        deflate: false,
      },
    ]);
    const v2Result = await loadLottieAsset(
      { path: "assets/Motion/v2.lottie", ext: "lottie" },
      {
        "assets/Motion/v2.lottie": bytesToFileDataUrl("application/zip+dotlottie", v2Zip),
      },
      { files: {} },
    );
    expect(v2Result).not.toBeNull();
    const embeddedAsset = (v2Result!.animationData.assets as Array<Record<string, unknown>>)[0];
    expect(String(embeddedAsset.p).startsWith("data:image/png;base64,")).toBe(true);
    expect(embeddedAsset.e).toBe(1);
  });
});
