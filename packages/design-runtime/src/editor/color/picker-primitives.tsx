import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { HsvaColor } from "../../contracts/color";
import { Icon } from "@minedesign/cds/components/icon";
import { load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

var jsxColorPickerPrimitives: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const alphaCheckerboardBackground = "repeating-conic-gradient(#ccc 0% 25%, #fff 0% 50%) 0 / 8px 8px";
const ColorPickerPrimitivesClassNames = "flex h-8 w-full min-w-0 shrink-0 items-center gap-2 rounded-md px-2 text-left outline-none pointer-coarse:h-10";
function joinPickerClasses(...classNames: Array<string | false | null | undefined>): string {
  return classNames.filter(Boolean).join(" ");
}
function rgbToHsva(
  red: number,
  green: number,
  blue: number,
  alpha: number,
): HsvaColor {
  let max = Math.max(red, green, blue),
    min = Math.min(red, green, blue),
    delta = max - min,
    hue = 0;
  delta !== 0 &&
    (max === red
      ? (hue = ((green - blue) / delta) % 6)
      : max === green
        ? (hue = (blue - red) / delta + 2)
        : (hue = (red - green) / delta + 4),
    (hue *= 60),
    hue < 0 && (hue += 360));
  let saturation = max === 0 ? 0 : delta / max;
  return {
    h: hue,
    s: saturation,
    v: max,
    a: alpha,
  };
}
function parseHsvaColor(cssColor: string | undefined): HsvaColor {
  // 保持原实现：调用方通过校验后才传入颜色，缺失时与原来一样抛错。
  let hex: string | undefined = cssColor!.match(/^#([0-9a-f]{3,8})$/i)?.[1];
  if (hex && hex.length !== 5 && hex.length !== 7) {
    let expandedHex: string =
        hex.length <= 4
          ? hex.replace(
              /[0-9a-f]/gi,
              (char: string): string => char + char,
            )
          : hex.padEnd(8, "f"),
      channelAt = (index: number): number =>
        parseInt(expandedHex.slice(index * 2, index * 2 + 2), 16) / 255;
    return rgbToHsva(
      channelAt(0),
      channelAt(1),
      channelAt(2),
      hex.length === 4 || hex.length === 8 ? channelAt(3) : 1,
    );
  }
  // 保持原实现：缺失颜色时与原来一样抛错。
  let rgbMatch: RegExpMatchArray | null = cssColor!.match(
    /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/,
  );
  if (rgbMatch) {
    let clampUnitInterval = (channel: number): number =>
      Math.min(1, Math.max(0, channel));
    return rgbToHsva(
      clampUnitInterval(+(rgbMatch[1] ?? 0) / 255),
      clampUnitInterval(+(rgbMatch[2] ?? 0) / 255),
      clampUnitInterval(+(rgbMatch[3] ?? 0) / 255),
      rgbMatch[4] != null ? clampUnitInterval(+rgbMatch[4]) : 1,
    );
  }
  if (
    typeof document === "undefined" ||
    typeof getComputedStyle === "undefined"
  )
    return {
      h: 0,
      s: 0,
      v: 0,
      a: 1,
    };
  let probeElement = (document).createElement("div");
  // 保持原实现：缺失颜色时与原来一样抛错。
  probeElement.style.color = cssColor!;
  (document).body.appendChild(probeElement);
  let color = getComputedStyle(probeElement).color;
  (document).body.removeChild(probeElement);
  let computedMatch = color.match(
    /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/,
  );
  return computedMatch
    ? rgbToHsva(
        +(computedMatch[1] ?? 0) / 255,
        +(computedMatch[2] ?? 0) / 255,
        +(computedMatch[3] ?? 0) / 255,
        computedMatch[4] != null ? +computedMatch[4] : 1,
      )
    : {
        h: 0,
        s: 0,
        v: 0,
        a: 1,
      };
}
function hsvaToRgbaCss(color: HsvaColor): string {
  let { h: hue, s: saturation, v: brightness, a: alpha }: HsvaColor = color,
    chroma = brightness * saturation,
    secondary = chroma * (1 - Math.abs(((hue / 60) % 2) - 1)),
    matchOffset = brightness - chroma,
    redBase = 0,
    greenBase = 0,
    blueBase = 0;
  hue < 60
    ? ((redBase = chroma), (greenBase = secondary))
    : hue < 120
      ? ((redBase = secondary), (greenBase = chroma))
      : hue < 180
        ? ((greenBase = chroma), (blueBase = secondary))
        : hue < 240
          ? ((greenBase = secondary), (blueBase = chroma))
          : hue < 300
            ? ((redBase = secondary), (blueBase = chroma))
            : ((redBase = chroma), (blueBase = secondary));
  let red = Math.round((redBase + matchOffset) * 255),
    green = Math.round((greenBase + matchOffset) * 255),
    blue = Math.round((blueBase + matchOffset) * 255);
  return alpha < 1
    ? `rgba(${red}, ${green}, ${blue}, ${+alpha.toFixed(3)})`
    : `rgb(${red}, ${green}, ${blue})`;
}
function hsvaToRgbHex(color: HsvaColor): string {
  let rgbMatch = hsvaToRgbaCss({
    ...color,
    a: 1,
  }).match(/(\d+),\s*(\d+),\s*(\d+)/);
  return rgbMatch
    ? "#" +
        [+(rgbMatch[1] ?? 0), +(rgbMatch[2] ?? 0), +(rgbMatch[3] ?? 0)]
          .map(
            (channel: number): string => channel.toString(16).padStart(2, "0"),
          )
          .join("")
          .toUpperCase()
    : "#000000";
}
function hsvaToRgbaHex(color: HsvaColor): string {
  let rgbHex = hsvaToRgbHex(color);
  return color.a >= 1
    ? rgbHex
    : rgbHex +
        Math.round(color.a * 255)
          .toString(16)
          .padStart(2, "0")
          .toUpperCase();
}
function supportsEyeDropper(): boolean {
  return typeof EyeDropper !== "undefined";
}
async function pickEyeDropperColor(): Promise<string | null> {
  if (typeof EyeDropper === "undefined") return null;
  try {
    return (await new EyeDropper().open()).sRGBHex;
  } catch {
    return null;
  }
}
function trackColorPickerDrag(
  event: React.PointerEvent<Element>,
  onMove: (clientX: number, clientY: number, bounds: DOMRect) => unknown,
  onEnd?: () => void,
): () => void {
  event.preventDefault();
  let currentTarget: Element = event.currentTarget,
    bounds: DOMRect = currentTarget.getBoundingClientRect(),
    pointerId: number = event.pointerId;
  try {
    currentTarget.setPointerCapture(pointerId);
  } catch {}
  onMove(event.clientX, event.clientY, bounds);
  let handleMove = (moveEvent: PointerEvent): void => {
      moveEvent.pointerId === pointerId &&
        onMove(moveEvent.clientX, moveEvent.clientY, bounds);
    },
    stopTracking = (): void => {
      (window).removeEventListener("pointermove", handleMove);
      (window).removeEventListener("pointerup", handleUp);
      (window).removeEventListener("pointercancel", handleUp);
    },
    handleUp = (upEvent: PointerEvent): void => {
      upEvent.pointerId === pointerId && (stopTracking(), onEnd?.());
    };
  (window).addEventListener("pointermove", handleMove);
  (window).addEventListener("pointerup", handleUp);
  (window).addEventListener("pointercancel", handleUp);
  return stopTracking;
}
function colorSliderPosition(clientX: number, bounds: DOMRect): number {
  return Math.max(
    0,
    Math.min(1, (clientX - bounds.left - 7) / (bounds.width - 14)),
  );
}
/** 取色器里的一行文字。 */
interface PickerRowTextProps {
  text?: string;
  title?: boolean;
}
function PickerRowText({ text: text, title = false }: PickerRowTextProps) {
  useUiLocale();
  return (
    <div
      className={joinPickerClasses(
        "w-full truncate text-footnote",
        title ? "font-medium text-primary" : "text-muted",
      )}
      title={text}
    >
      {text}
    </div>
  );
}
/** 取色器列表分组。 */
interface PickerListGroupProps {
  label?: React.ReactNode;
  className?: string;
  role?: string;
  scroll?: boolean;
  children?: React.ReactNode;
}
function PickerListGroup({
  label: label,
  className: className,
  role = "group",
  scroll = true,
  children: children,
}: PickerListGroupProps) {
  useUiLocale();
  return (
    <div
      role={role}
      // 运行时保证：调用方传入字符串标题，HTML 属性会转成字符串。
      aria-label={label as string}
      className={joinPickerClasses(
        "flex flex-col",
        scroll &&
          "kit-scrollbar max-h-[min(18rem,max(6rem,calc(var(--available-height,100vh)_-_7.5rem)))] overflow-y-auto",
        className,
      )}
    >
      {children}
    </div>
  );
}
/** 取色器列表的组标题。 */
interface PickerListHeaderProps {
  text?: string;
  title?: boolean;
}
function PickerListHeader({ text: text, title: title }: PickerListHeaderProps) {
  useUiLocale();
  return (
    <div
      role={"presentation"}
      className={"flex h-8 shrink-0 items-center px-2"}
    >
      <PickerRowText text={text} title={title} />
    </div>
  );
}
/** 色板小方块。 */
interface ColorSwatchDotProps {
  paint?: React.CSSProperties;
  current?: boolean;
}
function ColorSwatchDot({ paint: paint, current = false }: ColorSwatchDotProps) {
  useUiLocale();
  return (
    <span
      aria-hidden={"true"}
      data-swatch-dot={""}
      className={joinPickerClasses(
        "inline-block h-4 w-4 shrink-0 rounded-[4px] border border-border-strong",
        paint === undefined && "border-dashed",
        current && "outline outline-2 outline-offset-1 outline-border-strong",
      )}
      style={paint}
    />
  );
}
/** 一行可选色板；其余属性透传给行容器。 */
interface ColorSwatchRowProps {
  label?: string;
  paint?: React.CSSProperties;
  current?: boolean;
  onClick?: React.MouseEventHandler<HTMLElement>;
  readOnly?: boolean;
  disabled?: boolean;
  title?: string;
  onMouseDown?: React.MouseEventHandler<HTMLElement>;
  "data-testid"?: string;
  "data-swatch"?: string;
}
function ColorSwatchRow({
  label: label,
  paint: paint,
  current = false,
  onClick: onClick,
  readOnly = false,
  disabled: isDisabled = false,
  title: title,
  ...props
}: ColorSwatchRowProps) {
  useUiLocale();
  let rowContent = (
    <jsxColorPickerPrimitives.Fragment>
      <ColorSwatchDot paint={paint} current={current} />
      <span className={"min-w-0 flex-1 truncate text-footnote text-primary"}>
        {label}
      </span>
      {current ? (<span
          data-swatch-check={""}
          aria-hidden={"true"}
          className={
            "-mr-1 flex size-icon shrink-0 items-center justify-center"
          }
          style={{
            color: "var(--cds-fill-accent)",
          }}
        >
          <Icon name={"Check"} size={"auto"} bold={true} />
        </span>) : (null)}
    </jsxColorPickerPrimitives.Fragment>
  );
  return readOnly ? (
    <div
      role={"listitem"}
      title={title ?? (label)}
      aria-label={label}
      className={joinPickerClasses(
        ColorPickerPrimitivesClassNames,
        "cursor-default",
      )}
      {...props}
    >
      {rowContent}
    </div>
  ) : (
    <button
      type={"button"}
      title={isDisabled ? (undefined) : (title ?? (label))}
      aria-label={label}
      aria-pressed={current}
      disabled={isDisabled}
      onClick={onClick}
      className={joinPickerClasses(
        ColorPickerPrimitivesClassNames,
        isDisabled
          ? "pointer-events-none opacity-50"
          : "cursor-default hover:bg-fill-ghost-hover focus-visible:outline-hidden focus-visible:shadow-focus forced-colors:focus-visible:-outline-offset-2",
        current && "bg-fill-ghost-hover",
      )}
      {...props}
    >
      {rowContent}
    </button>
  );
}
export {
  alphaCheckerboardBackground,
  ColorPickerPrimitivesClassNames,
  colorSliderPosition,
  ColorSwatchDot,
  ColorSwatchRow,
  hsvaToRgbaCss,
  hsvaToRgbaHex,
  hsvaToRgbHex,
  joinPickerClasses,
  jsxColorPickerPrimitives,
  parseHsvaColor,
  PickerListGroup,
  PickerListHeader,
  PickerRowText,
  pickEyeDropperColor,
  rgbToHsva,
  supportsEyeDropper,
  trackColorPickerDrag,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorColorPickerPrimitives(): () => void {
  return () => {
    jsxColorPickerPrimitives = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
