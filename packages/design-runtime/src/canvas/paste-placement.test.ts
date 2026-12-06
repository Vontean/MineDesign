import { beforeAll, describe, expect, it } from "vitest";
import { installEditorClipboardHtmlSanitization } from "../editor/clipboard/html-sanitization";
import { installPlatformFileContent } from "../platform/file-content";
import {
  avoidPastedObjectCollisions,
  clampPointToRect,
  defaultPlacedImageSize,
  droppedImageLabel,
  droppedImageMarkup,
  droppedImagePlacement,
  hasMalformedUnicode,
  insertBlankArtboardMarkup,
  insertionPointerMatchesContent,
  nextArtboardPlacementPoint,
  pasteCascadeStep,
  pastedObjectsBounds,
  pastedObjectsOrigin,
  pointerCoordinates,
  resolveInsertionPointer,
  safeDroppedImageAltText,
  visibleArtboardCenter,
} from "./paste-placement";

beforeAll(() => {
  installPlatformFileContent()();
  installEditorClipboardHtmlSanitization()();
});

const board = { x: 100, y: 50, w: 300, h: 200 };

describe("新内容落点", () => {
  it("新画板放在最右画板右侧 80px、与最上方画板对齐", () => {
    expect(nextArtboardPlacementPoint([])).toEqual({ x: 0, y: 0 });
    expect(nextArtboardPlacementPoint([board, { x: -10, y: 80, w: 20 }])).toEqual({ x: 480, y: 50 });
  });

  it("整组内容以粘贴点为中心", () => {
    expect(pastedObjectsOrigin([{ dx: 0, dy: 0, w: 100, h: 50 }], { x: 300, y: 200 })).toEqual({ x: 250, y: 175 });
    expect(pastedObjectsOrigin([], { x: 10, y: 20 })).toEqual({ x: 10, y: 20 });
  });

  it("包围盒覆盖全部对象", () => {
    expect(pastedObjectsBounds([
      { x: 10, y: 20, w: 30, h: 40 },
      { x: -5, y: 60, w: 10, h: 10 },
    ])).toEqual({ x: -5, y: 20, w: 45, h: 50 });
  });

  it("与已有对象重叠时按级联步长移动，最多 40 次", () => {
    const origin = { x: 0, y: 0 };
    const objects = [{ dx: 0, dy: 0 }];
    expect(avoidPastedObjectCollisions(origin, objects, [{ x: 10, y: 10 }], 24)).toEqual({ x: 24, y: 24 });
    expect(avoidPastedObjectCollisions(origin, objects, [], 24)).toEqual(origin);
  });

  it("级联步长随画布缩放缩小，但不小于 24", () => {
    expect(pasteCascadeStep(1)).toBe(24);
    expect(pasteCascadeStep(0.5)).toBe(48);
    expect(pasteCascadeStep(4)).toBe(24);
    expect(pasteCascadeStep(0)).toBe(24);
    expect(pasteCascadeStep(Number.NaN)).toBe(24);
  });
});

describe("指针与画板落点", () => {
  it("指针坐标只保留位置", () => {
    expect(pointerCoordinates({ x: 3, y: 4, file: "a" })).toEqual({ x: 3, y: 4 });
    expect(pointerCoordinates(null)).toBeNull();
  });

  it("过期指针作废，画板内指针必须在同一画板", () => {
    const pointer = { x: 1, y: 2, file: "a.dc.html", inFrame: true, frameFile: "a.dc.html" };
    expect(resolveInsertionPointer(pointer, null, "a.dc.html", false)).toBe(pointer);
    expect(resolveInsertionPointer(pointer, null, "b.dc.html", false)).toBeNull();
    expect(resolveInsertionPointer({ ...pointer, stale: true }, null, "a.dc.html", false)).toBeNull();
  });

  it("同一画板的缓存指针优先", () => {
    const pointer = { x: 1, y: 2, file: "a.dc.html" };
    const cached = { x: 9, y: 8, file: "a.dc.html" };
    expect(resolveInsertionPointer(pointer, cached, "a.dc.html", true)).toBe(cached);
    expect(resolveInsertionPointer(pointer, { ...cached, file: "b.dc.html" }, "a.dc.html", true)).toBe(pointer);
  });

  it("内容指针匹配当前或刚进入的画板", () => {
    expect(insertionPointerMatchesContent("content", "a", "a", null)).toBe(true);
    expect(insertionPointerMatchesContent("content", "b", "a", "b")).toBe(true);
    expect(insertionPointerMatchesContent("canvas", "a", "a", null)).toBe(false);
  });

  it("点被限制在画板内", () => {
    expect(clampPointToRect({ x: 0, y: 400 }, board)).toEqual({ x: 100, y: 250 });
    expect(clampPointToRect({ x: 200, y: 100 }, board)).toEqual({ x: 200, y: 100 });
  });

  it("可见部分中心在镜头外时退回画板中心", () => {
    expect(visibleArtboardCenter(board)).toEqual({ x: 250, y: 150 });
    expect(visibleArtboardCenter(board, { x: 100, y: 50, width: 100, height: 100, scale: 1 })).toEqual({ x: 150, y: 100 });
    expect(visibleArtboardCenter(board, { x: 1000, y: 1000, width: 100, height: 100, scale: 1 })).toEqual({ x: 250, y: 150 });
  });
});

describe("图片尺寸与标记", () => {
  it("默认尺寸保持比例并按像素密度缩小", () => {
    expect(defaultPlacedImageSize(null)).toEqual({ w: 320, h: 240 });
    expect(defaultPlacedImageSize({ width: 1600, height: 900 })).toEqual({ w: 1200, h: 675 });
    expect(defaultPlacedImageSize({ width: 5660, height: 2830 })).toEqual({ w: 1200, h: 600 });
  });

  it("图片落点居中且不越出画板，按序号级联", () => {
    expect(droppedImagePlacement({ x: 150, y: 100 }, board, { width: 120, height: 80 }, 0)).toEqual({ x: 0, y: 10, w: 120, h: 80 });
    expect(droppedImagePlacement({ x: 380, y: 240 }, board, { width: 120, height: 80 }, 1)).toEqual({ x: 204, y: 144, w: 120, h: 80 });
  });

  it("替代文本遇标记字符或坏编码时回退", () => {
    expect(safeDroppedImageAltText("photo.png", "fallback")).toBe("photo.png");
    expect(safeDroppedImageAltText("a<b.png", "fallback")).toBe("fallback");
    expect(safeDroppedImageAltText("bad\uFFFD.png", "fallback")).toBe("fallback");
    expect(hasMalformedUnicode("ok")).toBe(false);
  });

  it("缺失名称按来源显示占位文案", () => {
    expect(droppedImageLabel({ name: "cover.png" }, "dropped")).toBe("cover");
    expect(droppedImageLabel({ name: "image.png" }, "pasted")).toBe("Pasted image");
    expect(droppedImageLabel({ name: "image.png" }, "dropped")).toBe("Dropped image");
  });

  it("标记包含预览地址、替代文本与编辑标记", () => {
    expect(droppedImageMarkup({
      src: "./a.png", alt: "A & B", mark: "mark-1",
      natural: { width: 800, height: 600 }, left: 10, top: 20, w: 400,
    })).toBe(
      '<img src="./a.png" alt="A &amp; B" data-dc-drop="mark-1" width="800" height="600" style="position: absolute; left: 10px; top: 20px; width: 400px; height: auto">',
    );
  });

  it("空白画板缺空 stage 时抛错，否则插入标记", () => {
    expect(insertBlankArtboardMarkup("<section></section>", "<p>x</p>")).toBe("<section>\n<p>x</p>\n</section>");
    expect(() => insertBlankArtboardMarkup("<section></section", "")).toThrow("no empty stage");
  });
});
