import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { ContrastResult, ContrastSummary, RgbaColor, SummarizedContrastState } from "../../contracts/color";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { load_react_jsx_runtime } from "../../dependencies";
import { AccessibilityAnnouncerLimit } from "../accessibility/announcer";
import { joinClassNames } from "../chrome/overlay-state";
import { ColorContrastCopyPoorContrastLabel as poorContrastLabel, ColorContrastCopyUseReadableShadeLabel as readableShadeLabel, ColorContrastCopyGoodContrastLabel as goodContrastLabel, detailedContrastSentence, OnValue, reactColorContrastCopy, readableShadeDescription, summarizedContrastSentence } from "./contrast-copy";
import { formatContrastRatio, formatSpokenContrastRatio, parseRgbaColor, worstContrastResult } from "./contrast";
import { toModuleNamespace } from "../../module-helpers";

var jsxColorContrastUi: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const withoutAlpha = (rgba?: RgbaColor): RgbaColor | undefined =>
  rgba === undefined
    ? undefined
    : {
        ...rgba,
        a: 1,
      };
const contrastVerdictClassName = (passes: boolean): string =>
  passes ? "text-secondary" : "text-warning";
function summarizeContrastResults(results: unknown): ContrastSummary {
  // 运行时保证：调用方传入 evaluateColorContrast 的结果清单。
  let worst: ContrastResult = worstContrastResult(results as ContrastResult[]),
    others: ContrastResult[] = (results as ContrastResult[]).filter(
      (result: ContrastResult): boolean => result !== worst,
    ),
    ordered: ContrastResult[] = [
      worst,
      ...others.sort(
        (result: ContrastResult, otherResult: ContrastResult): number =>
          result.ratio - otherResult.ratio,
      ),
    ],
    state: SummarizedContrastState = {
      ratio: formatSpokenContrastRatio(worst.ratio),
      ground: worst.ground.label,
      passes: worst.passes,
      min: formatSpokenContrastRatio(worst.min),
      alsoPassing: others.filter((result: ContrastResult): boolean => result.passes)
        .length,
    },
    failing: ContrastResult[] = others.filter(
      (result: ContrastResult): boolean => !result.passes,
    ),
    spoken = summarizedContrastSentence({
      ...state,
      alsoFailing: failing.length,
    }),
    overflow = spoken.length - AccessibilityAnnouncerLimit;
  if (overflow > 0) {
    let truncatedGround: string = state.ground
      .slice(0, Math.max(1, state.ground.length - overflow - 1))
      .replace(/[\uD800-\uDBFF]$/, "");
    spoken = summarizedContrastSentence({
      ...state,
      ground: truncatedGround + "\u2026",
      alsoFailing: failing.length,
    });
  }
  return {
    worst: worst,
    title: ordered
      .map(
        (result: ContrastResult): string =>
          formatContrastRatio(result.ratio) +
          " " +
          OnValue +
          " " +
          result.ground.label,
      )
      .join(" \xB7 "),
    sentence: detailedContrastSentence({
      ...state,
      alsoFailing: failing.map(
        (result: ContrastResult): string => result.ground.label,
      ),
    }),
    spoken: spoken,
  };
}
function rgbaCssValue(rgba?: RgbaColor): string | undefined {
  if (rgba === undefined) return;
  let callback = (channel: number): number =>
    Math.round(channel * 255);
  return (
    "rgb(" +
    String(callback(rgba.r)) +
    " " +
    String(callback(rgba.g)) +
    " " +
    String(callback(rgba.b)) +
    " / " +
    String(Math.round(rgba.a * 1e3) / 1e3) +
    ")"
  );
}
/** 对比度标记：显示最差底色的判定与比值。 */
interface ContrastMarkProps {
  results: unknown;
  sentence?: boolean;
  className?: string;
}
function ContrastMark({
  results: results,
  sentence = true,
  className: className,
}: ContrastMarkProps) {
  useUiLocale();
  let summary: ContrastSummary = summarizeContrastResults(results),
    worst: ContrastResult = summary.worst;
  return (
    <span
      data-kit={"contrast-mark"}
      data-verdict={worst.passes ? "pass" : "fail"}
      title={summary.title}
      aria-hidden={sentence ? undefined : true}
      className={joinClassNames(
        "inline-flex shrink-0 items-center gap-0.5 text-caption",
        contrastVerdictClassName(worst.passes),
        className,
      )}
    >
      <span aria-hidden={"true"} className={"flex items-center gap-0.5"}>
        <Icon name={worst.passes ? "Check" : "Warning"} size={"xs"} />
        <span className={"tabular-nums"}>
          {formatContrastRatio(worst.ratio)}
        </span>
      </span>
      {sentence ? (<span className={"sr-only"}>{summary.sentence}</span>) : (null)}
    </span>
  );
}
/** 对比度色块与判定文案；fg 是前景色。 */
interface ContrastLockupProps {
  fg: string | RgbaColor | undefined;
  results: unknown;
  className?: string;
}
function ContrastLockup({
  fg: fg2,
  results: results,
  className: className,
}: ContrastLockupProps) {
  useUiLocale();
  let summary: ContrastSummary = summarizeContrastResults(results),
    worst: ContrastResult = summary.worst;
  return (
    <span
      data-kit={"contrast-lockup"}
      data-verdict={worst.passes ? "pass" : "fail"}
      aria-hidden={"true"}
      title={summary.title}
      className={joinClassNames(
        "inline-flex min-w-0 items-center gap-1.5 text-caption leading-4",
        className,
      )}
    >
      <span
        data-kit={"contrast-swatch"}
        className={
          "inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] shadow-card-ring"
        }
        style={{
          backgroundColor: rgbaCssValue(
            withoutAlpha(parseRgbaColor(worst.ground.css)),
          ),
          color: rgbaCssValue(
            typeof fg2 == "string" ? parseRgbaColor(fg2) : fg2,
          ),
        }}
      >
        <Icon name={"TextAa"} size={"xs"} />
      </span>
      <span className={worst.passes ? "text-primary" : "text-warning"}>
        {worst.passes ? (goodContrastLabel()) : (poorContrastLabel())}
      </span>
    </span>
  );
}
/** 可读色阶修正建议的数据。 */
interface ContrastFix {
  css: string;
  ratio: number;
  ground: string;
  onUse(restore?: boolean): void;
}

/** 对比度建议：标记、读屏句子与可选的修正按钮。 */
interface ContrastAdviceProps {
  fg: string | RgbaColor;
  results: unknown;
  sentenceId: string;
  fix?: ContrastFix;
  fixHeld?: boolean;
  fixRef?: { current: Element | null } | ((element: Element | null) => void);
  onFixGoneFocused?(): void;
}
function ContrastAdvice({
  fg: fg2,
  results: results,
  sentenceId: sentenceId,
  fix: fix,
  fixHeld = false,
  fixRef: fixRef,
  onFixGoneFocused: onFixGoneFocused,
}: ContrastAdviceProps) {
  useUiLocale();
  let summary: ContrastSummary = summarizeContrastResults(results),
    worst: ContrastResult = summary.worst;
  return (
    <div
      className={
        "mt-1.5 flex min-h-4 min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
      }
    >
      <span
        data-kit={"contrast-readout"}
        data-verdict={worst.passes ? "pass" : "fail"}
        className={"inline-flex min-w-0 items-center"}
      >
        <ContrastLockup fg={fg2} results={results} />
        <span id={sentenceId} className={"sr-only"}>
          {summary.sentence}
        </span>
      </span>
      {fix !== undefined ? (<ReadableShadeButton
          fix={fix}
          held={fixHeld}
          rootRef={fixRef}
          onGoneFocused={onFixGoneFocused}
        />) : (null)}
    </div>
  );
}
/** 修正按钮：套用可读色阶并在移走后把焦点交回输入框。 */
interface ReadableShadeButtonProps {
  fix: ContrastFix;
  held?: boolean;
  rootRef?: { current: Element | null } | ((element: Element | null) => void);
  onGoneFocused?(): void;
}
function ReadableShadeButton({
  fix: fix,
  held = false,
  rootRef: rootRef,
  onGoneFocused: onGoneFocused,
}: ReadableShadeButtonProps) {
  useUiLocale();
  let descriptionId: string = (0, reactColorContrastCopy.useId)(),
    isTouchRef: { current: boolean } = (0, reactColorContrastCopy.useRef)(false),
    rootElementRef: { current: Element | null } = (0, reactColorContrastCopy.useRef)(null),
    setRootRef = (0, reactColorContrastCopy.useCallback)(
      (element: Element | null): void => {
        rootElementRef.current = element;
        typeof rootRef == "function"
          ? rootRef(element)
          : rootRef && (rootRef.current = element);
      },
      [rootRef],
    ),
    wasClickedRef: { current: boolean } = (0, reactColorContrastCopy.useRef)(false),
    heldRef: { current: boolean } = (0, reactColorContrastCopy.useRef)(held);
  heldRef.current = held;
  let onGoneFocusedRef: { current: (() => void) | undefined } = (0, reactColorContrastCopy.useRef)(
    onGoneFocused,
  );
  onGoneFocusedRef.current = onGoneFocused;
  (0, reactColorContrastCopy.useLayoutEffect)(
    () => () => {
      wasClickedRef.current ||
        heldRef.current ||
        rootElementRef.current === null ||
        (rootElementRef.current.contains((document).activeElement) &&
          onGoneFocusedRef.current?.());
    },
    [],
  );
  return (
    <span
      ref={setRootRef}
      data-kit={"contrast-fix"}
      data-shade={fix.css}
      aria-hidden={held ? true : undefined}
      className={joinClassNames(
        "inline-flex min-w-0 items-center",
        held && "invisible",
      )}
    >
      <Button
        variant={"secondary"}
        title={
          ((((((fix.css) + (" \xB7 ")) + (formatContrastRatio(fix.ratio))) + (" ")) + (OnValue)) + (" ")) + (fix.ground)
        }
        aria-describedby={descriptionId}
        disabled={held}
        onPointerDown={(event: React.PointerEvent<HTMLButtonElement>) => {
          isTouchRef.current = event.pointerType === "touch";
        }}
        onClick={() => {
          let current: boolean = isTouchRef.current;
          isTouchRef.current = false;
          wasClickedRef.current = current;
          fix.onUse(current);
        }}
      >
        {readableShadeLabel()}
      </Button>
      <span id={descriptionId} className={"sr-only"}>
        {readableShadeDescription({
          hex: fix.css,
          ratio: formatSpokenContrastRatio(fix.ratio),
          ground: fix.ground,
        })}
      </span>
    </span>
  );
}
export {
  ContrastAdvice,
  ContrastLockup,
  ContrastMark,
  contrastVerdictClassName,
  jsxColorContrastUi,
  ReadableShadeButton,
  rgbaCssValue,
  summarizeContrastResults,
  withoutAlpha,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorColorContrastUi(): () => void {
  return () => {
    jsxColorContrastUi = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
