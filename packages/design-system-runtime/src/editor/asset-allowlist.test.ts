import { describe, expect, it } from "vitest";
import { hasAllowedAssetType, isLottieJson, isSupportedAssetFile } from "./asset-allowlist";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const file = (name: string, content: BlobPart, type = "") => new File([content], name, { type });
const lottie = JSON.stringify({ v: "5.7.0", fr: 30, ip: 0, op: 60, w: 100, h: 100, layers: [] });

describe("素材白名单", () => {
  it("接受白名单内的类型，扩展名大小写不敏感", async () => {
    expect(await isSupportedAssetFile(file("a.png", new Uint8Array(PNG), "image/png"))).toBe(true);
    expect(await isSupportedAssetFile(file("A.PNG", new Uint8Array(PNG)))).toBe(true);
    expect(await isSupportedAssetFile(file("a.JPG", new Uint8Array([0xff, 0xd8, 0xff, 0xe0])))).toBe(true);
    expect(await isSupportedAssetFile(file("a.svg", '<?xml version="1.0"?><svg xmlns="x"/>', "image/svg+xml"))).toBe(true);
    expect(await isSupportedAssetFile(file("a.pdf", "%PDF-1.7"))).toBe(true);
    expect(await isSupportedAssetFile(file("a.WOFF2", "wOF2....", "font/woff2"))).toBe(true);
    expect(await isSupportedAssetFile(file("a.mov", new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74])))).toBe(true);

  });

  it("接受内容确实是 Lottie 的 JSON，拒绝其他 JSON", async () => {
    expect(await isSupportedAssetFile(file("anim.json", lottie, "application/json"))).toBe(true);
    expect(await isSupportedAssetFile(file("ANIM.JSON", lottie))).toBe(true);
    expect(await isSupportedAssetFile(file("config.json", '{"name":"x"}'))).toBe(false);
    expect(await isSupportedAssetFile(file("package.json", '{"name":"x","version":"1.0.0"}'))).toBe(false);
    expect(await isSupportedAssetFile(file("broken.json", "{"))).toBe(false);
    expect(isLottieJson('{"v":"5","fr":30,"ip":0,"op":10}')).toBe(false);
    expect(isLottieJson("[]")).toBe(false);
  });

  it("拒绝白名单之外的类型", async () => {
    for (const name of ["virus.exe", ".env", "notes.md", "a.zip", "a.html", "a.docx", "noext", "a.mp3"]) {
      expect(await isSupportedAssetFile(file(name, "x"))).toBe(false);
    }
  });

  it("不能只靠扩展名放行：内容或 MIME 不符即拒绝", async () => {
    expect(await isSupportedAssetFile(file("virus.png", "MZ\x90\x00 not an image"))).toBe(false);
    expect(await isSupportedAssetFile(file("virus.pdf", "MZ\x90\x00"))).toBe(false);
    expect(await isSupportedAssetFile(file("virus.woff2", "MZ\x90\x00"))).toBe(false);
    expect(await isSupportedAssetFile(file("fake.svg", "plain text"))).toBe(false);
    expect(await isSupportedAssetFile(file("fake.lottie", "not a zip"))).toBe(false);
    expect(await isSupportedAssetFile(file("fake.lottie", new Uint8Array([0x50, 0x4b, 0x03, 0x04])))).toBe(false);
    expect(await isSupportedAssetFile(file("a.constructor", "x"))).toBe(false);
    expect(await isSupportedAssetFile(file("fake.svg", "MZ<html><svg /></html>"))).toBe(false);
    expect(hasAllowedAssetType("a.png", "application/x-msdownload")).toBe(false);
    expect(hasAllowedAssetType("a.png", "image/png")).toBe(true);
    expect(hasAllowedAssetType("a.png", "application/octet-stream")).toBe(true);
  });
});
