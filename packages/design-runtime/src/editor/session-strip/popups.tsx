import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import type * as React from "react";
import { Icon } from "@minedesign/cds/components/icon";
import { load_react_jsx_runtime } from "../../dependencies";
import { announce } from "../accessibility/announcer";
import { editableElementSelector, preventInputEnterSubmit } from "../chrome/focus";
import { EditorMenuItem, getFocusableElements } from "../chrome/menu-item";
import { blockingOverlaySelector, isClosedOverlay, joinClassNames } from "../chrome/overlay-state";
import { EditorPopover } from "../chrome/popover";
import { ColorContrastCopyNoMatchesLabel as noMatchesLabel, ColorContrastCopySearchStylesLabel as searchStylesLabel } from "../color/contrast-copy";
import { summarizeContrastResults } from "../color/contrast-ui";
import { evaluateColorContrast } from "../color/contrast";
import { PickerListHeader } from "../color/picker-primitives";
import { ColorHexInput, ColorPickerConstant, ColorPickerLabel } from "../color/picker";
import { reactForSessionTypographyPopup } from "../inspector/artboard-radius";
import { ColorSwatchPicker, colorWellStyle } from "../properties/color-swatches";
import type { CustomTypographyView, SessionActionsPopoverProps, SessionChoiceOption, SessionPopupProps, SessionTypographyOption, SessionTypographyPopupProps } from "../../contracts/session-strip-popups";
import { NumericInput, PropertiesNumericInputLimit } from "../properties/numeric-input";
import { pickerSearchInitialIndex, PickerSearchInput, pickerSearchKeyHandler, pickerSearchMatches } from "../properties/picker-search";
import { EditorIcon } from "../properties/primitives";
import { PropertySelect } from "../properties/select";
import { PropertyOptionIcon } from "../properties/tool-options";
import { LineHeightValue } from "../properties/tooltip";
import { SessionStripButton, SessionStripButton as SessionStripButton_r } from "./session-strip";
import { fontVariantKey, includeCurrentFontVariant, parseFontVariantKey } from "../typography/font-variants";
import { toModuleNamespace } from "../../module-helpers";

var jsxSessionStripPopups: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const SessionStripPopupsClassNames = "bg-fill-ghost-hover";
const SessionStripPopupsConstant = 180;
const SessionStripPopupsClosest = (target?: EventTarget | null): boolean =>
  target instanceof Element &&
  target.closest(editableElementSelector) !== null;
const SessionStripPopupsDataSessionStripConfig = {
  "data-session-strip": "popup",
};
const SessionStripPopupsItems = [
  '[data-kit="MenuItem"]',
  "[data-swatch]",
  "[data-icon-row] button",
];
var SessionStripPopupsJoinValue: string;
var enabledPopupControlSelector: string;
const SessionStripPopupsHandler = (root?: HTMLElement | null): HTMLElement | null =>
  root?.querySelector(SessionStripPopupsJoinValue) ??
  root?.querySelector(enabledPopupControlSelector) ??
  null;
const SessionStripPopupsTarget = (event: React.MouseEvent<HTMLElement>): void => {
  !SessionStripPopupsClosest(event.target) &&
    !isScrollbarPointer(event) &&
    event.preventDefault();
};
const SessionStripPopupsLabel = "repeating-conic-gradient(#a8a6a0 0% 25%, #d2d0ca 0% 50%) 0 / 8px 8px padding-box";
function useSessionPopupFocus(
  isOpen: boolean,
  openPopup: () => void,
): {
  byKey: boolean;
  body: { current: HTMLDivElement | null };
  initialFocus: () => HTMLElement | null;
  keyed: {
    onKeyDown(event: React.KeyboardEvent<HTMLElement>): void;
    onPointerDown(): void;
  };
} {
  let [isByKey, setIsByKey] = (0,
    reactForSessionTypographyPopup.useState)(false),
    bodyRef: { current: HTMLDivElement | null } = (0, reactForSessionTypographyPopup.useRef)(
      null,
    ),
    findInitialFocus = (): HTMLElement | null =>
      SessionStripPopupsHandler(bodyRef.current);
  return {
    byKey: isByKey,
    body: bodyRef,
    initialFocus: findInitialFocus,
    keyed: {
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>): void => {
        if (event.key === "Enter" || event.key === " ") setIsByKey(true);
        else if (
          event.key === "ArrowDown" &&
          !event.defaultPrevented &&
          !event.altKey &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey
        ) {
          let currentTarget: HTMLElement = event.currentTarget;
          for (let overlay of (document).querySelectorAll(
            blockingOverlaySelector,
          ))
            if (
              !(
                overlay.matches("[data-mc-scrim]") ||
                isClosedOverlay(overlay)
              ) &&
              !(
                currentTarget instanceof Node &&
                overlay.contains(currentTarget)
              ) &&
              !(
                isOpen &&
                bodyRef.current !== null &&
                overlay.contains(bodyRef.current)
              )
            )
              return;
          if (isOpen) {
            let popoverElement: Element | null =
                bodyRef.current?.closest("[data-mc-popover]") ?? null,
              focusTarget: HTMLElement | null =
                findInitialFocus() ??
                (popoverElement !== null
                  // 可聚焦元素来自 DOM 查询，运行时是 HTMLElement。
                  ? ((getFocusableElements(popoverElement)[0] as HTMLElement | undefined) ?? null)
                  : null);
            if (focusTarget === null) return;
            event.preventDefault();
            setIsByKey(true);
            focusTarget.focus();
            return;
          }
          event.preventDefault();
          setIsByKey(true);
          openPopup();
        }
      },
      onPointerDown: (): void => setIsByKey(false),
    },
  };
}
function SessionPopup({
  testid: testid,
  title: title,
  icon: icon,
  readout: readout,
  disabled: isDisabled,
  align = "left",
  popoverClassName: popoverClassName,
  editsAreUndoSteps: editsAreUndoSteps,
  children: children,
}: SessionPopupProps) {
  useUiLocale();
  let [isOpen, setIsOpen] = (0,
    reactForSessionTypographyPopup.useState)(false),
    {
      byKey: usesKeyboard,
      body: bodyRef,
      initialFocus: initialFocus,
      keyed: keyedProps,
    } = useSessionPopupFocus(isOpen, (): void => setIsOpen(true)),
    iconElement: React.ReactNode =
      typeof icon == "string" ? (
        icon
      ) : (
        <Icon
          customIcon={icon}
          size={"auto"}
          className={"shrink-0"}
        />
      ),
    trigger =
      readout === undefined ? (
        <SessionStripButton
          data-testid={testid}
          icon={iconElement}
          title={title}
          aria-label={title}
          className={isOpen ? SessionStripPopupsClassNames : undefined}
          disabled={isDisabled}
          {...keyedProps}
        />
      ) : (
        <SessionStripButton
          data-testid={testid}
          icon={iconElement}
          title={title}
          aria-label={title}
          className={isOpen ? SessionStripPopupsClassNames : undefined}
          disabled={isDisabled}
          chevron={true}
          {...keyedProps}
        >
          <span className={"tabular-nums"}>{readout}</span>
        </SessionStripButton>
      );
  return (
    <span className={"relative inline-flex"}>
      <EditorPopover
        open={isOpen}
        onOpen={(): void => setIsOpen(true)}
        onClose={(): void => setIsOpen(false)}
        trigger={trigger}
        align={align}
        focusOnOpen={usesKeyboard}
        initialFocus={initialFocus}
        keepFocus={true}
        padding={"none"}
        className={joinClassNames("p-2", popoverClassName)}
        editsAreUndoSteps={editsAreUndoSteps}
      >
        <div
          ref={bodyRef}
          data-session-strip={""}
          onKeyDownCapture={preventInputEnterSubmit}
        >
          {typeof children == "function" ? (children((): void => setIsOpen(false))) : (children)}
        </div>
      </EditorPopover>
    </span>
  );
}
function SessionChoicePopup({
  testid: testid,
  title: title,
  face: face,
  value: selectedValue,
  options: choices,
  onChange: onChange,
  disabled: isDisabled,
}: {
  testid?: string;
  title: string;
  face: string;
  value?: string | null;
  options: SessionChoiceOption[];
  onChange(value: string): void;
  disabled?: boolean;
}) {
  useUiLocale();
  return (
    <SessionPopup
      testid={testid}
      title={title}
      icon={face}
      popoverClassName={"min-w-0!"}
      disabled={isDisabled}
    >
      {(closePopup: () => void) => (
        <div
          role={"group"}
          aria-label={title}
          data-icon-row={""}
          className={"flex items-center gap-1"}
          onKeyDown={pickerSearchKeyHandler("button", {
            across: true,
          })}
        >
          {choices.map(
            (choice: SessionChoiceOption) =>
              (() => {
                const ChoiceButton = SessionStripButton_r;
                const choiceProps = {
                  "data-testid": testid
                    ? testid + "-" + choice.value
                    : undefined,
                  icon:
                    typeof choice.icon == "string" ? (
                      choice.icon
                    ) : (
                      <Icon
                        customIcon={choice.icon}
                        size={"auto"}
                        className={"shrink-0"}
                      />
                    ),
                  title: choice.disabledReason ?? choice.label,
                  "aria-label": choice.label,
                  "aria-pressed":
                    choice.disabledReason !== undefined
                      ? undefined
                      : choice.value === selectedValue,
                  disabled: choice.disabledReason !== undefined,
                  onClick: () => {
                    closePopup();
                    choice.value !== selectedValue && onChange(choice.value);
                  },
                } as const;
                const choiceKey = choice.value;
                return <ChoiceButton key={choiceKey} {...choiceProps} />;
              })(),
          )}
        </div>
      )}
    </SessionPopup>
  );
}
function SessionTypographyPopup({
  testid: testid,
  value: selectedValue,
  chipText: chipText,
  options: typographyOptions,
  onChange: onChange,
  custom: custom,
  systemHeader: systemHeader,
}: SessionTypographyPopupProps) {
  useUiLocale();
  let [isOpen, setIsOpen] = (0,
    reactForSessionTypographyPopup.useState)(false),
    {
      byKey: usesKeyboard,
      body: bodyRef,
      initialFocus: initialFocus,
      keyed: keyedProps,
    } = useSessionPopupFocus(isOpen, (): void => setIsOpen(true)),
    hasStylePicker: boolean = typographyOptions.length > 0 || systemHeader != null,
    [styleMode, setStyleMode] = (0,
    reactForSessionTypographyPopup.useState)("system"),
    activeMode: string = hasStylePicker ? styleMode : "custom",
    isSearchable: boolean =
      typographyOptions.some((option: SessionTypographyOption): boolean => option.group !== undefined) ||
      typographyOptions.length > PropertiesNumericInputLimit,
    [searchText, setSearchText] = (0,
    reactForSessionTypographyPopup.useState)("");
  !isOpen && searchText !== "" && setSearchText("");
  let searchQuery: string = isSearchable ? searchText.trim().toLowerCase() : "",
    filteredOptions: SessionTypographyOption[] = typographyOptions.filter(
      (option: SessionTypographyOption): boolean =>
        pickerSearchMatches(
          searchQuery,
          option.text,
          option.hint,
          option.subgroup,
          option.group,
        ),
    ),
    rowCount: number = typographyOptions.reduce(
      (count: number, option: SessionTypographyOption, index: number): number => {
        let startsGroup =
          option.group !== undefined &&
          option.group !== typographyOptions[index - 1]?.group;
        return (
          count +
          1 +
          (startsGroup ? 1 : 0) +
          (option.subgroup !== undefined &&
          (startsGroup || option.subgroup !== typographyOptions[index - 1]?.subgroup)
            ? 1
            : 0)
        );
      },
      0,
    ),
    planHeight = hasStylePicker
      ? Math.max(
          SessionStripPopupsConstant,
          52 +
            (systemHeader != null ? 40 : 0) +
            (isSearchable ? 36 : 0) +
            Math.min(384, 32 * rowCount),
        )
      : undefined,
    trigger = (
      <SessionStripButton
        data-testid={testid}
        data-mc-bordered={""}
        title={uiMessage("inspector.popups.textStyle")}
        chevron={true}
        className={joinClassNames(
          "rounded-lg border border-border-line px-2",
          isOpen && SessionStripPopupsClassNames,
        )}
        {...keyedProps}
      >
        <span className={"inline-flex items-center gap-1.5"}>
          <EditorIcon
            name={"TextAa"}
            size={13}
            className={"text-muted"}
          />
          <span className={"min-w-14 max-w-40 truncate text-left"}>
            {chipText}
          </span>
        </span>
      </SessionStripButton>
    );
  return (
    <span className={"relative inline-flex"}>
      <EditorPopover
        open={isOpen}
        onOpen={(): void => setIsOpen(true)}
        onClose={(): void => setIsOpen(false)}
        trigger={trigger}
        align={"left"}
        focusOnOpen={usesKeyboard}
        initialFocus={initialFocus}
        keepFocus={true}
        padding={"none"}
        planHeight={planHeight}
        className={"w-60 p-2 pointer-coarse:w-auto pointer-coarse:min-w-60"}
      >
        <div
          ref={bodyRef}
          data-session-strip={""}
          onKeyDownCapture={preventInputEnterSubmit}
        >
          {hasStylePicker ? (<ColorHexInput value={activeMode} onChange={setStyleMode} />) : (null)}
          {activeMode === "system" ? (<div role={"group"} aria-label={uiMessage("inspector.popups.textStyle")}>
              {systemHeader}
              <div
                data-search-scope={""}
                onKeyDown={pickerSearchKeyHandler(
                  '[data-kit="MenuItem"]',
                )}
              >
                {isSearchable ? (<PickerSearchInput
                    value={searchText}
                    onChange={setSearchText}
                    label={searchStylesLabel()}
                    rowSelector={'[data-kit="MenuItem"]'}
                    onEnterIndex={() =>
                      pickerSearchInitialIndex(
                        searchQuery,
                        filteredOptions.map((option: SessionTypographyOption): string => option.text),
                      )
                    }
                    data-testid={testid ? testid + "-search" : undefined}
                  />) : (null)}
                {filteredOptions.length === 0 ? (<p
                    role={"status"}
                    className={"px-2 py-1 text-footnote text-muted"}
                  >
                    {noMatchesLabel()}
                  </p>) : (null)}
                <div
                  className={
                    "kit-scrollbar max-h-[min(24rem,max(6rem,calc(var(--available-height,100vh)_-_8rem)))] overflow-y-auto"
                  }
                >
                  {filteredOptions.map(
                    (option: SessionTypographyOption, index: number) => {
                      let startsGroup =
                          option.group !== undefined &&
                          option.group !== filteredOptions[index - 1]?.group,
                        startsSubgroup =
                          option.subgroup !== undefined &&
                          (startsGroup ||
                            option.subgroup !==
                              filteredOptions[index - 1]?.subgroup);
                      return (() => {
                        const OptionFragment =
                          reactForSessionTypographyPopup.Fragment;
                        const optionProps = {
                          children: [
                            startsGroup ? (
                              <PickerListHeader
                                text={option.group}
                                title={true}
                              />
                            ) : null,
                            startsSubgroup ? (
                              <PickerListHeader
                                text={option.subgroup}
                              />
                            ) : null,
                            <EditorMenuItem
                              checked={option.value === selectedValue}
                              title={option.title}
                              data-testid={
                                testid
                                  ? testid + "-" + option.value
                                  : undefined
                              }
                              onClick={() => {
                                setIsOpen(false);
                                option.value !== selectedValue &&
                                  onChange(option.value);
                              }}
                            >
                              <span
                                className={
                                  "flex min-w-0 flex-1 items-center gap-0.5"
                                }
                                style={{
                                  lineHeight: "27px",
                                }}
                              >
                                <span
                                  className={
                                    "flex min-w-0 overflow-x-clip pe-1 [font-variation-settings:normal]"
                                  }
                                >
                                  {option.label}
                                </span>
                                {option.hint !== undefined ? (<span
                                    className={
                                      "shrink-0 text-footnote text-muted"
                                    }
                                  >
                                    {option.hint}
                                  </span>) : (null)}
                              </span>
                            </EditorMenuItem>,
                          ],
                        } as const;
                        const optionKey = option.value;
                        return <OptionFragment key={optionKey} {...optionProps} />;
                      })();
                    },
                  )}
                </div>
              </div>
            </div>) : ("body" in custom ? (<div
              className={"flex flex-col gap-2"}
              aria-label={uiMessage("inspector.popups.customTextStyle")}
            >
              {custom.body}
            </div>) : (<CustomTypographyEditor c={custom} />))}
        </div>
      </EditorPopover>
    </span>
  );
}
function CustomTypographyEditor({ c: c }: { c: CustomTypographyView }) {
  useUiLocale();
  return (
    <div className={"flex flex-col gap-2"} aria-label={uiMessage("inspector.popups.customTextStyle")}>
      <div className={"flex"}>
        <PropertySelect
          aria-label={uiMessage("inspector.popups.font")}
          items={c.family.options}
          value={c.family.value}
          onChange={c.family.onChange}
          searchable={c.family.searchable}
          searchLabel={"Search fonts"}
          onOpenChange={c.family.onOpenChange}
          popupAttrs={SessionStripPopupsDataSessionStripConfig}
        />
      </div>
      <div className={"grid grid-cols-2 gap-2"}>
        <PropertySelect
          aria-label={uiMessage("inspector.popups.weight")}
          items={includeCurrentFontVariant(c.face.faces, c.face)}
          value={fontVariantKey(c.face.weight, c.face.italic)}
          onOpenChange={c.face.onOpenChange}
          onChange={(variantKey: string) => {
            let variant = parseFontVariantKey(variantKey);
            variant !== undefined &&
              c.face.onChange(variant.weight, variant.italic);
          }}
          popupAttrs={SessionStripPopupsDataSessionStripConfig}
        />
        <NumericInput
          aria-label={uiMessage("inspector.popups.fontSize")}
          unit={"px"}
          title={uiMessage("inspector.popups.fontSizePxClearItForTheStyleSOwn")}
          clearable={true}
          {...c.size}
        />
        <NumericInput
          prefix={
            <PropertyOptionIcon icon={LineHeightValue} />
          }
          aria-label={uiMessage("inspector.popups.lineHeight")}
          title={uiMessage("inspector.popups.lineHeightTheFontSize")}
          clearable={true}
          {...c.lineHeight}
          step={c.lineHeight.step ?? 0.05}
        />
        <NumericInput
          prefix={<PropertyOptionIcon icon={"LetterSpacing"} />}
          aria-label={uiMessage("inspector.popups.letterSpacing")}
          unit={"px"}
          title={uiMessage("inspector.popups.letterSpacingPx")}
          clearable={true}
          {...c.letterSpacing}
          step={c.letterSpacing.step ?? 0.5}
        />
      </div>
    </div>
  );
}
// face 在调用方是 React 元素（背景编辑器的自定义图标），而 SessionPopup 把非字符串值当 CustomIconData
// 传给 CDS Icon，两者无法同时成立（既有缺陷，本批不修）；保持动态边界并记录原因。
function SessionActionsPopover(source?: Dynamic) {
  useUiLocale();
  let [isOpen, setIsOpen] = (0,
    reactForSessionTypographyPopup.useState)(false),
    onOpenChangeRef = (0, reactForSessionTypographyPopup.useRef)(
      source.onOpenChange,
    );
  onOpenChangeRef.current = source.onOpenChange;
  (0, reactForSessionTypographyPopup.useEffect)(
    (): void => onOpenChangeRef.current?.(isOpen),
    [isOpen],
  );
  let {
      byKey: usesKeyboard,
      body: bodyRef,
      initialFocus: initialFocus,
      keyed: keyedProps,
    } = useSessionPopupFocus(isOpen, (): void => setIsOpen(true)),
    hasCustomSwatches: boolean =
      source.custom !== undefined &&
      source.swatches.some(
        (swatch: { name: string; empty?: boolean }): boolean =>
          swatch.empty !== true && swatch.name !== "default",
      ),
    trigger = (
      <SessionStripButton
        data-testid={source.testid}
        title={source.title}
        aria-label={source.title}
        icon={<SessionColorSwatch css={source.paint} />}
        className={isOpen ? SessionStripPopupsClassNames : undefined}
        {...keyedProps}
      />
    );
  return (
    <span className={"relative inline-flex"}>
      <EditorPopover
        open={isOpen}
        onOpen={(): void => setIsOpen(true)}
        onClose={(): void => setIsOpen(false)}
        trigger={trigger}
        align={"left"}
        focusOnOpen={usesKeyboard}
        initialFocus={initialFocus}
        keepFocus={true}
        padding={"none"}
        planHeight={
          hasCustomSwatches || source.kind !== undefined
            ? ColorPickerConstant
            : undefined
        }
        className={ColorPickerLabel}
        editsAreUndoSteps={source.editsAreUndoSteps}
      >
        <div
          ref={bodyRef}
          data-session-strip={""}
          onKeyDownCapture={preventInputEnterSubmit}
          onMouseDown={SessionStripPopupsTarget}
        >
          <ColorSwatchPicker
            testid={source.testid}
            title={source.title}
            swatches={source.swatches}
            current={source.value}
            onSwatch={(swatchName?: string): void => {
              source.onSwatch(swatchName);
              let contrastBase: unknown = source.custom?.contrast;
              if (
                contrastBase === undefined ||
                source.custom?.quietSwatch === true
              )
                return;
              let swatchColor: string | undefined = source.swatches.find(
                (swatch: { name: string; color: string }): boolean => swatch.name === swatchName,
              )?.color;
              swatchColor !== undefined &&
                announce((): string | null => {
                  let contrastResults = evaluateColorContrast(
                    swatchColor,
                    contrastBase,
                  );
                  return contrastResults === undefined
                    ? null
                    : summarizeContrastResults(contrastResults).spoken;
                });
            }}
            onPicked={(): void => setIsOpen(false)}
            fold={true}
            color={
              source.custom !== undefined
                ? {
                    value: source.custom.seed,
                    unset: source.custom.unset,
                    opaque: source.custom.opaque,
                    onChange: source.custom.onChange,
                    onPickEnd: source.custom.onPickEnd,
                    contrast: source.custom.contrast,
                  }
                : undefined
            }
            kind={source.kind}
            face={source.face}
          />
        </div>
      </EditorPopover>
    </span>
  );
}
function SessionColorSwatch({ css: css }: { css?: string }) {
  useUiLocale();
  return (
    <span
      aria-hidden={"true"}
      data-swatch-dot={""}
      className={joinClassNames(
        "inline-block h-4 w-4 shrink-0 rounded-[4px] border border-border-strong pointer-coarse:h-5 pointer-coarse:w-5",
        css === undefined && "border-dashed",
      )}
      style={colorWellStyle(css)}
    />
  );
}
function isScrollbarPointer(event: React.MouseEvent<HTMLElement>): boolean {
  // 原实现直接把事件目标按元素读取；缺失时与原来一样抛错。
  let target: HTMLElement = event.target as HTMLElement;
  return (
    target.scrollHeight > target.clientHeight &&
    event.nativeEvent.offsetX >= target.clientWidth
  );
}
function SessionImageReplaceButton({
  src: src,
  title: title,
  onClick: onClick,
  disabled: isDisabled,
}: {
  src?: string;
  title: string;
  onClick?(event: React.MouseEvent<HTMLElement>): void;
  disabled?: boolean;
}) {
  useUiLocale();
  return (
    <SessionStripButton
      data-testid={"frame-image-replace"}
      title={title}
      aria-label={title}
      disabled={isDisabled}
      onClick={onClick}
      className={"px-1"}
    >
      {src !== undefined ? (<img
          alt={""}
          aria-hidden={"true"}
          src={src}
          draggable={false}
          style={{
            background: SessionStripPopupsLabel,
          }}
          className={
            "h-5 w-5 shrink-0 rounded-[4px] border border-border-strong object-cover pointer-coarse:h-7 pointer-coarse:w-7"
          }
        />) : (<span
          aria-hidden={"true"}
          className={
            "inline-block h-5 w-5 rounded-[4px] border border-dashed border-border-strong pointer-coarse:h-7 pointer-coarse:w-7"
          }
        />)}
    </SessionStripButton>
  );
}
export {
  CustomTypographyEditor,
  isScrollbarPointer,
  jsxSessionStripPopups,
  SessionActionsPopover,
  SessionChoicePopup,
  SessionColorSwatch,
  SessionImageReplaceButton,
  SessionPopup,
  SessionStripPopupsClassNames,
  SessionStripPopupsClosest,
  SessionStripPopupsConstant,
  SessionStripPopupsDataSessionStripConfig,
  SessionStripPopupsHandler,
  SessionStripPopupsItems,
  SessionStripPopupsJoinValue,
  enabledPopupControlSelector,
  SessionStripPopupsLabel,
  SessionStripPopupsTarget,
  SessionTypographyPopup,
  useSessionPopupFocus,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorSessionStripPopups(): () => void {
  return () => {
    jsxSessionStripPopups = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    SessionStripPopupsJoinValue = SessionStripPopupsItems.map(
      (selector: string): string =>
        selector + '[aria-pressed="true"]:not(:disabled)',
    ).join(", ");
    enabledPopupControlSelector = SessionStripPopupsItems.map(
      (selector: string): string => selector + ":not(:disabled)",
    ).join(", ");
  };
}
