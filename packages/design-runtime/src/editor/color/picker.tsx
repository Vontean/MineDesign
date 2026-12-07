import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { ContrastResult, HsvaColor, ReadableShade } from "../../contracts/color";
import { Icon } from "@minedesign/cds/components/icon";
import { TabsTabsRootListTabConfig } from "@minedesign/cds/tabs/tabs";
import { announce, reactAccessibilityAnnouncer } from "../accessibility/announcer";
import { ContrastAdvice, summarizeContrastResults } from "./contrast-ui";
import { evaluateColorContrast } from "./contrast";
import { findReadableShade } from "./oklch";
import { alphaCheckerboardBackground, colorSliderPosition, hsvaToRgbaCss, hsvaToRgbaHex, hsvaToRgbHex, jsxColorPickerPrimitives, parseHsvaColor, pickEyeDropperColor, supportsEyeDropper, trackColorPickerDrag } from "./picker-primitives";

const ColorPickerConstant = 440;
const ColorPickerLabel = "w-64 p-4";
/** 颜色来源切换：主题或自定义。 */
interface ColorHexInputProps {
  value?: string;
  onChange: (value: string) => void;
  className?: string;
}
function ColorHexInput({
  value: source,
  onChange: onChange,
  className = "mb-2",
}: ColorHexInputProps): React.JSX.Element {
  useUiLocale();
  let containerRef: { current: HTMLDivElement | null } = (0, reactAccessibilityAnnouncer.useRef)(null),
    handleValueChange = (nextValue: string): void => {
      let activeElement = (document).activeElement,
        popoverElement: Element | null | undefined =
          containerRef.current?.closest('[data-mc-popover], [role="dialog"]') ??
          containerRef.current?.parentElement;
      activeElement instanceof HTMLElement &&
        popoverElement &&
        popoverElement.contains(activeElement) &&
        // 保持原实现：容器已挂载，缺失时与原来一样抛错。
        !containerRef.current!.contains(activeElement) &&
        activeElement.blur();
      onChange(nextValue);
    };
  return (
    <TabsTabsRootListTabConfig.Root
      ref={containerRef}
      value={source}
      onValueChange={(nextValue: string): void => handleValueChange(nextValue)}
    >
      <TabsTabsRootListTabConfig.List
        aria-label={uiMessage("inspector.picker.source")}
        className={className}
        onMouseDown={(event: React.MouseEvent<Element>): void => event.preventDefault()}
      >
        <TabsTabsRootListTabConfig.Tab value={"system"}>
          {uiMessage("inspector.picker.theme")}
        </TabsTabsRootListTabConfig.Tab>
        <TabsTabsRootListTabConfig.Tab value={"custom"}>
          {uiMessage("inspector.picker.custom")}
        </TabsTabsRootListTabConfig.Tab>
      </TabsTabsRootListTabConfig.List>
    </TabsTabsRootListTabConfig.Root>
  );
}
/** 取色器属性：当前颜色、是否不透明与提交回调。 */
interface ColorPickerProps {
  value?: string;
  unset?: boolean;
  opaque?: boolean;
  onChange: (value: string) => void;
  onPickEnd?: (value: string) => void;
  contrast?: unknown;
}
/** 拖动中的色阶建议。 */
interface ColorPickerDragState {
  shade: ReadableShade | undefined;
}
function ColorPicker({
  value: colorValue,
  unset: unset,
  opaque: opaque,
  onChange: onChange,
  onPickEnd: onPickEnd,
  contrast: contrast,
}: ColorPickerProps): React.JSX.Element {
  useUiLocale();
  let applyOpaque = (color: HsvaColor): HsvaColor =>
      opaque
        ? {
            ...color,
            a: 1,
          }
        : color,
    [hsva, setHsva]: [HsvaColor, React.Dispatch<React.SetStateAction<HsvaColor>>] = (0,
    reactAccessibilityAnnouncer.useState)(
      (): HsvaColor => applyOpaque(parseHsvaColor(colorValue)),
    ),
    hsvaRef: { current: HsvaColor } = (0, reactAccessibilityAnnouncer.useRef)(hsva);
  hsvaRef.current = hsva;
  let isCancelingRef: { current: boolean } = (0, reactAccessibilityAnnouncer.useRef)(
      false,
    ),
    [hexText, setHexText]: [string, React.Dispatch<React.SetStateAction<string>>] = (0,
    reactAccessibilityAnnouncer.useState)(
      () => hsvaToRgbHex(hsva),
    ),
    [alphaText, setAlphaText]: [string, React.Dispatch<React.SetStateAction<string>>] = (0,
    reactAccessibilityAnnouncer.useState)(
      () => Math.round(hsva.a * 100).toString(),
    ),
    hexInputRef: { current: HTMLInputElement | null } = (0, reactAccessibilityAnnouncer.useRef)(null),
    alphaInputRef: { current: HTMLInputElement | null } = (0, reactAccessibilityAnnouncer.useRef)(null),
    isUnsetRef: { current: boolean } = (0, reactAccessibilityAnnouncer.useRef)(
      unset ?? false,
    );
  isUnsetRef.current = unset ?? false;
  let isOpaqueRef: { current: boolean } = (0, reactAccessibilityAnnouncer.useRef)(
    opaque ?? false,
  );
  isOpaqueRef.current = opaque ?? false;
  let onPickEndRef: { current: ((value: string) => void) | undefined } = (0, reactAccessibilityAnnouncer.useRef)(
    onPickEnd,
  );
  onPickEndRef.current = onPickEnd;
  let contrastRef: { current: unknown } = (0, reactAccessibilityAnnouncer.useRef)(
    contrast,
  );
  contrastRef.current = contrast;
  let commitPick = (0, reactAccessibilityAnnouncer.useCallback)(
      (hexColor: string, shouldAnnounce?: boolean): void => {
        onPickEndRef.current?.(hexColor);
        let current: unknown = contrastRef.current;
        !shouldAnnounce ||
          current === undefined ||
          announce((): string | null => {
            let results = evaluateColorContrast(
              hexColor,
              current,
            );
            return results === undefined
              ? null
              : summarizeContrastResults(results).spoken;
          });
      },
      [],
    ),
    isHexEditedRef: { current: boolean } = (0, reactAccessibilityAnnouncer.useRef)(false),
    lastEmittedRef: { current: string | undefined } = (0, reactAccessibilityAnnouncer.useRef)(colorValue),
    syncFromValue = (0, reactAccessibilityAnnouncer.useCallback)(
      (cssColor: string | undefined): void => {
        lastEmittedRef.current = cssColor;
        let parsed: HsvaColor = applyOpaque(parseHsvaColor(cssColor));
        hsvaToRgbaHex(parsed) !==
          hsvaToRgbaHex(hsvaRef.current) &&
          (setHsva(parsed),
          (hsvaRef.current = parsed),
          setHexText(hsvaToRgbHex(parsed)),
          setAlphaText(Math.round(parsed.a * 100).toString()));
      },
      [],
    );
  (0, reactAccessibilityAnnouncer.useEffect)(() => {
    if (colorValue === lastEmittedRef.current) return;
    let activeElement = (document).activeElement;
    activeElement === hexInputRef.current ||
      activeElement === alphaInputRef.current ||
      syncFromValue(colorValue);
  }, [colorValue, syncFromValue]);
  let handleBlur = (event: React.FocusEvent<HTMLInputElement>, didCommit?: boolean): void => {
      if (didCommit) return;
      let relatedTarget: EventTarget | null = event.relatedTarget;
      (relatedTarget !== null &&
        (relatedTarget === hexInputRef.current ||
          relatedTarget === alphaInputRef.current)) ||
        (colorValue !== lastEmittedRef.current && syncFromValue(colorValue));
    },
    applyColor = (0, reactAccessibilityAnnouncer.useCallback)(
      (color: HsvaColor): boolean => {
        let nextColor: HsvaColor = isOpaqueRef.current
            ? {
                ...color,
                a: 1,
              }
            : color,
          nextHex: string = hsvaToRgbaHex(nextColor),
          hasChanged: boolean =
            nextHex !== hsvaToRgbaHex(hsvaRef.current);
        setHsva(nextColor);
        hsvaRef.current = nextColor;
        setHexText(hsvaToRgbHex(nextColor));
        setAlphaText(Math.round(nextColor.a * 100).toString());
        return !hasChanged && !isUnsetRef.current
          ? false
          : ((lastEmittedRef.current = nextHex), onChange(nextHex), true);
      },
      [onChange],
    ),
    commitColor = (0, reactAccessibilityAnnouncer.useCallback)(
      (color: HsvaColor): boolean => {
        let nextColor: HsvaColor = isOpaqueRef.current
          ? {
              ...color,
              a: 1,
            }
          : color;
        return !isUnsetRef.current &&
          hsvaToRgbaHex(nextColor) ===
            hsvaToRgbaHex(hsvaRef.current)
          ? (setHexText(hsvaToRgbHex(hsvaRef.current)),
            setAlphaText(Math.round(hsvaRef.current.a * 100).toString()),
            false)
          : (applyColor(nextColor),
            commitPick(hsvaToRgbaHex(nextColor), true),
            true);
      },
      [applyColor, commitPick],
    ),
    createFinishPick = (0, reactAccessibilityAnnouncer.useCallback)(
      (): ((shouldAnnounce?: boolean) => void) =>
        (shouldAnnounce?: boolean): void => {
          commitPick(hsvaToRgbaHex(hsvaRef.current), shouldAnnounce);
        },
      [commitPick],
    ),
    cleanupsRef: { current: Set<() => void> } = (0, reactAccessibilityAnnouncer.useRef)(
      new Set(),
    ),
    [dragState, setDragState]: [ColorPickerDragState | undefined, React.Dispatch<React.SetStateAction<ColorPickerDragState | undefined>>] = (0,
    reactAccessibilityAnnouncer.useState)<ColorPickerDragState | undefined>(undefined),
    isDragging = dragState !== undefined,
    fixButtonRef: { current: HTMLButtonElement | null } = (0, reactAccessibilityAnnouncer.useRef)(null),
    fixAppliedRef: { current: boolean } = (0, reactAccessibilityAnnouncer.useRef)(false),
    restoreFocus = (shouldRestore?: boolean): void => {
      shouldRestore || hexInputRef.current?.focus();
    };
  (0, reactAccessibilityAnnouncer.useEffect)(
    () => () => {
      for (let cleanup of cleanupsRef.current) cleanup();
      cleanupsRef.current.clear();
    },
    [],
  );
  let startDrag = (event: React.PointerEvent<Element>, onMove: (clientX: number, clientY: number, bounds: DOMRect) => boolean): void => {
      if (event.button !== 0) return;
      fixButtonRef.current?.contains((document).activeElement) &&
        restoreFocus(event.pointerType === "touch");
      setDragState(
        (previousState: ColorPickerDragState | undefined): ColorPickerDragState =>
          previousState ?? {
            shade: readableShade,
          },
      );
      let finishPick = createFinishPick(),
        flag = false,
        stopTracking = (): void => {},
        finishDrag = (shouldCommit?: boolean): void => {
          cleanupsRef.current.delete(cancelDrag);
          cleanupsRef.current.size === 0 && setDragState(undefined);
          stopTracking();
          flag && ((flag = false), finishPick(shouldCommit));
        },
        cancelDrag = (): void => finishDrag(false);
      stopTracking = trackColorPickerDrag(
        event,
        (
          clientX: number,
          clientY: number,
          bounds: DOMRect,
        ): void => {
          onMove(clientX, clientY, bounds) && (flag = true);
        },
        () => finishDrag(true),
      );
      cleanupsRef.current.add(cancelDrag);
    },
    handleAreaPointerDown = (event: React.PointerEvent<Element>): void =>
      startDrag(
        event,
        (clientX: number, clientY: number, bounds: DOMRect): boolean =>
          applyColor({
            ...hsvaRef.current,
            s: colorSliderPosition(clientX, bounds),
            v:
              1 -
              Math.max(
                0,
                Math.min(
                  1,
                  (clientY - bounds.top - 7) / (bounds.height - 14),
                ),
              ),
          }),
      ),
    handleHuePointerDown = (event: React.PointerEvent<Element>): void =>
      startDrag(
        event,
        (clientX: number, clientY: number, bounds: DOMRect): boolean =>
          applyColor({
            ...hsvaRef.current,
            h: colorSliderPosition(clientX, bounds) * 360,
          }),
      ),
    handleAlphaPointerDown = (event: React.PointerEvent<Element>): void =>
      startDrag(
        event,
        (clientX: number, clientY: number, bounds: DOMRect): boolean =>
          applyColor({
            ...hsvaRef.current,
            a: colorSliderPosition(clientX, bounds),
          }),
      ),
    handleEyeDropper = async (): Promise<void> => {
      let pickedColor: string | null = await pickEyeDropperColor();
      pickedColor &&
        commitColor({
          ...parseHsvaColor(pickedColor),
          a: hsvaRef.current.a,
        });
    },
    commitHexText = (): boolean => {
      if (isCancelingRef.current) {
        isCancelingRef.current = false;
        return false;
      }
      if (isUnsetRef.current && !isHexEditedRef.current) return false;
      let trimmedHex: string = hexText.trim();
      if (
        /^#?(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(
          trimmedHex,
        )
      ) {
        let parsedHex: HsvaColor = parseHsvaColor(
            trimmedHex.startsWith("#") ? trimmedHex : "#" + trimmedHex,
          ),
          length: number = trimmedHex.replace(/^#/, "").length;
        return commitColor(
          length === 4 || length === 8
            ? parsedHex
            : {
                ...parsedHex,
                a: hsva.a,
              },
        );
      }
      setHexText(hsvaToRgbHex(hsva));
      return false;
    },
    commitAlphaText = (): boolean => {
      if (isCancelingRef.current) {
        isCancelingRef.current = false;
        return false;
      }
      let alphaPercent = parseFloat(alphaText);
      return isNaN(alphaPercent) ||
        Math.round(alphaPercent) === Math.round(hsva.a * 100)
        ? (setAlphaText(Math.round(hsva.a * 100).toString()), false)
        : commitColor({
            ...hsva,
            a: Math.max(0, Math.min(1, alphaPercent / 100)),
          });
    },
    opaqueCss = hsvaToRgbaCss({
      ...hsva,
      a: 1,
    }),
    hexWithAlpha = hsvaToRgbaHex(hsva),
    contrastKey =
      contrast === undefined ? undefined : JSON.stringify(contrast),
    stableContrast: unknown = (0, reactAccessibilityAnnouncer.useMemo)(
      (): unknown => contrast,
      [contrastKey],
    ),
    contrastResults: ContrastResult[] | undefined = (0, reactAccessibilityAnnouncer.useMemo)(
      (): ContrastResult[] | undefined =>
        stableContrast === undefined
          ? undefined
          : evaluateColorContrast(hexWithAlpha, stableContrast),
      [stableContrast, hexWithAlpha],
    ),
    readableShade: ReadableShade | undefined = (0, reactAccessibilityAnnouncer.useMemo)(
      (): ReadableShade | undefined =>
        stableContrast === undefined || isDragging
          ? undefined
          : findReadableShade(hexWithAlpha, stableContrast),
      [stableContrast, hexWithAlpha, isDragging],
    ),
    shownShade: ReadableShade | undefined = dragState !== undefined ? dragState.shade : readableShade,
    hasAdvice = contrastResults !== undefined && shownShade !== undefined;
  (0, reactAccessibilityAnnouncer.useLayoutEffect)(() => {
    fixAppliedRef.current &&
      ((fixAppliedRef.current = false), hasAdvice || hexInputRef.current?.focus());
  }, [hasAdvice]);
  let useReadableShade = (shouldRestore?: boolean): void => {
      readableShade !== undefined &&
        (commitColor(parseHsvaColor(readableShade.css)), restoreFocus(shouldRestore));
    },
    markFixGone = (): void => {
      fixAppliedRef.current = true;
    },
    sentenceId: string = (0, reactAccessibilityAnnouncer.useId)(),
    describedBy: string | undefined = contrastResults === undefined ? undefined : sentenceId;
  return (
    <div className={"flex w-full min-w-56 flex-col"}>
      <div
        className={"relative aspect-[3/2] w-full touch-none rounded-md"}
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsva.h}, 100%, 50%))`,
        }}
        onPointerDown={handleAreaPointerDown}
      >
        <div
          className={
            "pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.3)]"
          }
          style={{
            left: `calc(${hsva.s} * (100% - 14px) + 7px)`,
            top: `calc(${1 - hsva.v} * (100% - 14px) + 7px)`,
            background: opaqueCss,
          }}
        />
      </div>
      <div
        className={"relative touch-none pt-2 pb-1 pointer-coarse:py-3.5"}
        onPointerDown={handleHuePointerDown}
      >
        <div
          className={
            "relative h-3 w-full rounded-md bg-[linear-gradient(to_right,#f00_0%,#ff0_17%,#0f0_33%,#0ff_50%,#00f_67%,#f0f_83%,#f00_100%)]"
          }
        >
          <div
            className={
              "pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.3)]"
            }
            style={{
              left: `calc(${hsva.h / 360} * (100% - 14px) + 7px)`,
              background: `hsl(${hsva.h}, 100%, 50%)`,
            }}
          />
        </div>
      </div>
      {!opaque && (<div
          className={"relative touch-none py-1 pointer-coarse:py-3.5"}
          onPointerDown={handleAlphaPointerDown}
        >
          <div
            className={"relative h-3 w-full rounded-md"}
            style={{
              background: `linear-gradient(to right, transparent, ${opaqueCss}), ${alphaCheckerboardBackground}`,
            }}
          >
            <div
              className={
                "pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.3)]"
              }
              style={{
                left: `calc(${hsva.a} * (100% - 14px) + 7px)`,
                background: hsvaToRgbaCss(hsva),
              }}
            />
          </div>
        </div>)}
      <div className={"mt-1 flex items-center gap-2"}>
        {supportsEyeDropper() && (<button
            type={"button"}
            title={uiMessage("inspector.picker.pickColorFromScreen")}
            aria-label={uiMessage("inspector.picker.pickColorFromScreen")}
            onClick={handleEyeDropper}
            className={
              "flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted outline-none hover:bg-alpha-1 hover:text-primary focus-visible:outline-hidden focus-visible:shadow-focus pointer-coarse:h-10 pointer-coarse:w-10"
            }
          >
            <Icon name={"EyeDropper"} size={"sm"} />
          </button>)}
        <div
          className={
            "flex h-6 min-w-0 flex-1 items-center rounded bg-fill-field shadow-field-ring transition duration-fast hover:not-focus-within:shadow-field-hover has-[:focus-visible]:shadow-focus pointer-coarse:h-10"
          }
        >
          <input
            ref={hexInputRef}
            className={
              "h-full min-w-0 flex-1 bg-transparent px-1.5 font-mono text-[12px] text-primary outline-none focus-visible:outline-hidden"
            }
            value={hexText}
            aria-label={uiMessage("inspector.picker.hexColor")}
            aria-describedby={describedBy}
            onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
              isHexEditedRef.current = true;
              setHexText(event.target.value);
            }}
            onFocus={() => {
              isHexEditedRef.current = false;
            }}
            onBlur={(event: React.FocusEvent<HTMLInputElement>): void =>
              handleBlur(event, commitHexText())
            }
            onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
              event.key === "Enter"
                // 运行时保证：输入框的键盘事件目标是 HTMLInputElement。
                ? (event.target as HTMLInputElement).blur()
                : event.key === "Escape" &&
                  ((isCancelingRef.current = true),
                  setHexText(hsvaToRgbHex(hsva)),
                  (event.target as HTMLInputElement).blur());
              event.stopPropagation();
            }}
          />
          {!opaque && (<jsxColorPickerPrimitives.Fragment>
              <div className={"my-1 w-px shrink-0 self-stretch bg-alpha-2"} />
              <input
                ref={alphaInputRef}
                className={
                  "h-full w-[34px] bg-transparent pl-1.5 pr-1 text-right font-mono text-[12px] text-primary outline-none focus-visible:outline-hidden"
                }
                value={alphaText}
                aria-label={uiMessage("inspector.picker.alphaPercent")}
                aria-describedby={describedBy}
                onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
                  setAlphaText(event.target.value)
                }
                onBlur={(event: React.FocusEvent<HTMLInputElement>): void =>
                  handleBlur(event, commitAlphaText())
                }
                onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
                  event.key === "Enter"
                    // 运行时保证：输入框的键盘事件目标是 HTMLInputElement。
                    ? (event.target as HTMLInputElement).blur()
                    : event.key === "Escape" &&
                      ((isCancelingRef.current = true),
                      setAlphaText(Math.round(hsva.a * 100).toString()),
                      (event.target as HTMLInputElement).blur());
                  event.stopPropagation();
                }}
              />
              <span className={"pr-1.5 text-[10px] text-muted"}>{"%"}</span>
            </jsxColorPickerPrimitives.Fragment>)}
        </div>
      </div>
      {contrastResults !== undefined ? (<ContrastAdvice
          fg={hexWithAlpha}
          results={contrastResults}
          sentenceId={sentenceId}
          {...(hasAdvice
            ? {
                fix: {
                  // 运行时保证：hasAdvice 已表示 shownShade 与 contrastResults 都存在。
                  css: shownShade!.css,
                  ratio: shownShade!.ratio,
                  ground: shownShade!.ground.label,
                  onUse: useReadableShade,
                },
                fixHeld: isDragging,
                fixRef: fixButtonRef,
                onFixGoneFocused: markFixGone,
              }
            : {})}
        />) : (null)}
    </div>
  );
}
export {
  ColorHexInput,
  ColorPicker,
  ColorPickerConstant,
  ColorPickerLabel,
};
