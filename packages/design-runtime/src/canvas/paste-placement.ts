import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { Point, Rectangle } from "../contracts/geometry";
import { ClipboardHtmlSanitizationScriptDataDcScriptPattern } from "../editor/clipboard/html-sanitization";
import { escapeHtmlAttributeValue } from "../editor/html/escaping";
import { truncateUtf16Safely } from "../platform/comments";
import { PlatformFileContentSlice } from "../platform/file-content";

const pasteCascadePixels = 24;
const maxPlacedImageWidth = 1200;

/** 粘贴级联的横向与纵向间距，按画布缩放换算成屏幕坐标。 */
function pasteCascadeStep(scale: number): number {
  return scale > 0 && Number.isFinite(scale)
    ? Math.max(pasteCascadePixels, Math.round(pasteCascadePixels / scale))
    : pasteCascadePixels;
}

/**
 * 新粘贴内容相对粘贴点的左上角：让整组内容的中心落在粘贴点上。
 * objects 使用粘贴剪贴板里的相对坐标（dx/dy 加尺寸）。
 */
function pastedObjectsOrigin(
  objects: readonly { dx: number; dy: number; w: number; h: number }[],
  point: Point,
): Point {
  const groupWidth = Math.max(
    0,
    ...objects.map((pastedObject) => pastedObject.dx + pastedObject.w),
  );
  const groupHeight = Math.max(
    0,
    ...objects.map((pastedObject) => pastedObject.dy + pastedObject.h),
  );
  return {
    x: point.x - groupWidth / 2,
    y: point.y - groupHeight / 2,
  };
}

/** 指针坐标的纯位置副本；没有指针时为 null。 */
function pointerCoordinates(
  pointer?: (Point & { file?: string | null; stale?: boolean; inFrame?: boolean; frameFile?: string | null; overAnnotation?: boolean }) | null,
): Point | null {
  return pointer
    ? {
        x: pointer.x,
        y: pointer.y,
      }
    : null;
}

/**
 * 决定插入落点指针：过期的指针直接作废；画板内指针只在同一个画板或允许画布时生效。
 * 同一画板已有缓存指针时复用缓存，避免拖动期间落点抖动。
 */
function resolveInsertionPointer<
  T extends Point & { file?: string | null; stale?: boolean; inFrame?: boolean; frameFile?: string | null },
>(pointer: T | null | undefined, cachedPointer: T | null | undefined, file: string | null, allowCanvas: boolean): T | null {
  return !pointer ||
    pointer.stale ||
    file == null ||
    !(pointer.inFrame ? pointer.frameFile === file : allowCanvas)
    ? null
    : cachedPointer?.file === file
      ? cachedPointer
      : pointer;
}

/** 缓存指针是否仍指向当前画板或刚进入的画板。 */
function insertionPointerMatchesContent(
  kind: string | null | undefined,
  file: string | null,
  currentFile: string | null | undefined,
  enteredFile: string | null | undefined,
): boolean {
  return kind === "content" && (file === currentFile || file === enteredFile);
}

/** 把点限制在矩形内。 */
function clampPointToRect(point: Point, box: Rectangle): Point {
  return {
    x: Math.min(box.x + box.w, Math.max(box.x, point.x)),
    y: Math.min(box.y + box.h, Math.max(box.y, point.y)),
  };
}

/**
 * 粘贴点已占用时按级联步长向右下移动，最多尝试 40 次；超过后保持最后一次位置。
 * objects 使用粘贴内容的相对坐标。
 */
function avoidPastedObjectCollisions(
  origin: Point,
  objects: readonly { dx: number; dy: number }[],
  existingPositions: readonly Point[],
  step: number = pasteCascadePixels,
): Point {
  const minGap = step / 2;
  const collidesAt = (candidate: Point): boolean =>
    objects.some((pastedObject) =>
      existingPositions.some(
        (existingPosition) =>
          Math.abs(existingPosition.x - (candidate.x + pastedObject.dx)) < minGap &&
          Math.abs(existingPosition.y - (candidate.y + pastedObject.dy)) < minGap,
      ),
    );
  let position = origin;
  for (let index = 0; index < 40 && collidesAt(position); index++)
    position = {
      x: position.x + step,
      y: position.y + step,
    };
  return position;
}

/** 一组对象的整体包围盒（用绝对坐标 x/y/w/h）。 */
function pastedObjectsBounds(
  objects: readonly Rectangle[],
): Rectangle {
  const [minX, minY] = [
    Math.min(...objects.map((pastedObject) => pastedObject.x)),
    Math.min(...objects.map((pastedObject) => pastedObject.y)),
  ];
  return {
    x: minX,
    y: minY,
    w:
      Math.max(
        ...objects.map((pastedObject) => pastedObject.x + pastedObject.w),
      ) - minX,
    h:
      Math.max(
        ...objects.map((pastedObject) => pastedObject.y + pastedObject.h),
      ) - minY,
  };
}

/** 在空白画板的空 stage 里插入标记；源文件缺少空 stage 时抛错。 */
function insertBlankArtboardMarkup(
  source: string,
  markup: string,
): string {
  const stageIndex = source.indexOf("></section>");
  if (stageIndex < 0) throw new Error("blank artboard source has no empty stage");
  return (
    source.slice(0, stageIndex + 1) +
    `
` +
    markup +
    `
` +
    source.slice(stageIndex + 1)
  );
}

/** 画板可见部分的中心；画板在镜头外时退回画板中心。 */
function visibleArtboardCenter(
  artboard: Rectangle,
  camera?: { x: number; y: number; width: number; height: number; scale: number } | null,
): Point {
  if (camera) {
    const overlapLeft = Math.max(artboard.x, camera.x);
    const overlapRight = Math.min(
      artboard.x + artboard.w,
      camera.x + camera.width / camera.scale,
    );
    const overlapTop = Math.max(artboard.y, camera.y);
    const overlapBottom = Math.min(
      artboard.y + artboard.h,
      camera.y + camera.height / camera.scale,
    );
    if (overlapRight > overlapLeft && overlapBottom > overlapTop)
      return {
        x: (overlapLeft + overlapRight) / 2,
        y: (overlapTop + overlapBottom) / 2,
      };
  }
  return {
    x: artboard.x + artboard.w / 2,
    y: artboard.y + artboard.h / 2,
  };
}

/**
 * 新图片在画布上的默认尺寸：按图片物理密度缩小，宽度不超过 1200，高度按比例且不小于 48。
 * naturalSize 缺失或无效时用 320×240。
 */
function defaultPlacedImageSize(
  naturalSize: { width: number; height: number } | null | undefined,
  pixelDensity?: number | null,
): { w: number; h: number } {
  const imageSize =
    naturalSize && naturalSize.width > 0 && naturalSize.height > 0
      ? naturalSize
      : {
          width: 320,
          height: 240,
        };
  const densityScale =
    pixelDensity != null && pixelDensity >= 5600
      ? Math.min(3, Math.round(pixelDensity / 2835))
      : 1;
  const placedWidth = Math.max(
    48,
    Math.min(maxPlacedImageWidth, Math.round(imageSize.width / densityScale)),
  );
  return {
    w: placedWidth,
    h: Math.max(48, Math.ceil((placedWidth * imageSize.height) / imageSize.width)),
  };
}

/** 图片放进画板时以落点为中心、限制在画板内，并按序号向右下偏移形成级联。 */
function droppedImagePlacement(
  point: Point,
  artboard: Rectangle,
  naturalSize: { width: number; height: number },
  index: number,
): Rectangle {
  const placedWidth = Math.round(
    Math.min(naturalSize.width, Math.max(48, artboard.w * 0.6)),
  );
  const placedHeight = Math.round(
    (placedWidth * naturalSize.height) / naturalSize.width,
  );
  return {
    x:
      Math.max(
        0,
        Math.min(
          Math.round(point.x - artboard.x - placedWidth / 2),
          artboard.w - placedWidth,
        ),
      ) +
      index * 24,
    y:
      Math.max(
        0,
        Math.min(
          Math.round(point.y - artboard.y - placedHeight / 2),
          artboard.h - placedHeight,
        ),
      ) +
      index * 24,
    w: placedWidth,
    h: placedHeight,
  };
}

/** 文字里含有不成对的代理项或替换字符时，不能作为可读替代文本。 */
function hasMalformedUnicode(text: string): boolean {
  return (
    /\p{Cs}/u.test(text) ||
    [...text].some((character) => character.codePointAt(0) === 65533)
  );
}

/** 生成图片替代文本；名称空白、含标记字符或编码异常时用回退文案。 */
function safeDroppedImageAltText(
  name: string,
  fallback: string,
): string {
  const altText: string | undefined = PlatformFileContentSlice(name);
  return altText === undefined ||
    /[{}<]/.test(altText) ||
    hasMalformedUnicode(altText) ||
    ClipboardHtmlSanitizationScriptDataDcScriptPattern.test(altText)
    ? fallback
    : altText;
}

/** 拖入图片在画板里的初始标记：预览地址、替代文本、编辑标记与绝对定位尺寸。 */
function droppedImageMarkup(image: {
  src: string;
  alt: string;
  mark: string;
  natural: { width: number; height: number };
  left: number;
  top: number;
  w: number;
}): string {
  const styleText = `position: absolute; left: ${String(image.left)}px; top: ${String(image.top)}px; width: ${String(image.w)}px; height: auto`;
  return `<img src="${escapeHtmlAttributeValue(image.src)}" alt="${escapeHtmlAttributeValue(image.alt)}" data-dc-drop="${image.mark}" width="${String(image.natural.width)}" height="${String(image.natural.height)}" style="${styleText}">`;
}

/** 图片说明的名称：优先文件主名，占位名按来源显示“粘贴的图片/拖入的图片”。 */
function droppedImageLabel(file: { name: string }, origin: "pasted" | "dropped"): string {
  const baseName = file.name.replace(/\.[^.]*$/, "").trim();
  return baseName && baseName.toLowerCase() !== "image"
    ? truncateUtf16Safely(baseName, 60)
    : origin === "pasted"
      ? uiMessage("canvas.pastePlacement.pastedImage")
      : uiMessage("canvas.pastePlacement.droppedImage");
}

/** 新画板放在现有画板右侧 80px、与最上方画板对齐。 */
function nextArtboardPlacementPoint(artboards: { x: number; y: number; w: number }[]): Point {
  if (artboards.length === 0) return { x: 0, y: 0 };
  return {
    x: Math.max(...artboards.map((board) => board.x + board.w)) + 80,
    y: Math.min(...artboards.map((board) => board.y)),
  };
}

export {
  avoidPastedObjectCollisions,
  clampPointToRect,
  defaultPlacedImageSize,
  droppedImageLabel,
  droppedImageMarkup,
  droppedImagePlacement,
  hasMalformedUnicode,
  insertBlankArtboardMarkup,
  insertionPointerMatchesContent,
  maxPlacedImageWidth,
  nextArtboardPlacementPoint,
  pasteCascadePixels,
  pasteCascadeStep,
  pastedObjectsBounds,
  pastedObjectsOrigin,
  pointerCoordinates,
  resolveInsertionPointer,
  safeDroppedImageAltText,
  visibleArtboardCenter,
};
