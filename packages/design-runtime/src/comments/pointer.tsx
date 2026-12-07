import { useUiLocale } from '../ui-locale.ts';
import { joinClassNames } from "../editor/chrome/overlay-state";

// MineDesign：形状不变，尖角按 Codex 原生评论光标翻到左下（热点就是尖角），填充改用 Codex 的蓝
const commentPointerTip = { x: 2, y: 26 };
const commentPointerPath = "M 2 26 L 2 14 A 12 12 0 1 1 14 26 Z";
const commentPointerFill = "#339cff";
const commentPointerStroke = "#fff";
const commentPointerStrokeWidth = 2;
const commentPointerSvg = `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'><path d='${commentPointerPath}' fill='${commentPointerFill}' stroke='${commentPointerStroke}' stroke-width='${commentPointerStrokeWidth}'/></svg>`;
const commentPointerCursorUrl = commentPointerSvg.replace(
  /[ '<>#]/g,
  (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase(),
);

/** 评论模式下的鼠标光标（CSS cursor 值），热点在尖角。 */
export const commentPointerCursor = `url("data:image/svg+xml,${commentPointerCursorUrl}") ${commentPointerTip.x} ${commentPointerTip.y}, crosshair`;

/** 把尖角对到 size 上：数值直接相减，其余按 calc 表达式。 */
function subtractCssPixels(size: number | string, pixelOffset: number): number | string {
  return typeof size == "number" ? size - pixelOffset : `calc(${size} - ${pixelOffset}px)`;
}

/** 评论指针图钉：at 是尖角所在的图层位置。 */
export function CommentPointer({ at, className, "data-testid": dataTestid }: {
  at: { x: number | string; y: number | string };
  className?: string;
  "data-testid"?: string;
}) {
  useUiLocale();
  return (
    <svg
      aria-hidden={true}
      data-testid={dataTestid}
      className={joinClassNames(
        "pointer-events-none absolute",
        className,
      )}
      width={28}
      height={28}
      viewBox={`0 0 ${28} ${28}`}
      style={{
        left: subtractCssPixels(at.x, commentPointerTip.x),
        top: subtractCssPixels(at.y, commentPointerTip.y),
      }}
    >
      <path
        d={commentPointerPath}
        fill={commentPointerFill}
        stroke={commentPointerStroke}
        strokeWidth={commentPointerStrokeWidth}
      />
    </svg>
  );
}
