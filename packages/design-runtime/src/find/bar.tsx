import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { FindBarProps, FindStatus } from "../contracts/find";
import { Surface } from "@minedesign/cds/components/surface";
import { TextInput } from "@minedesign/cds/components/text-input";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { CdsRoot } from "@minedesign/cds/theme/root";
import { TooltipGroup } from "@minedesign/cds/tooltip/tooltip";
import { load_react, load_react_jsx_runtime } from "../dependencies";
import { editableElementSelector } from "../editor/chrome/focus";
import { findDirectionShortcut, isFindShortcut, McFindAttribute, registerFindOwner } from "../editor/keyboard/find";
import { ToolbarPrimitivesComponent } from "../editor/toolbar/primitives";
import { toModuleNamespace } from "../module-helpers";
import { PanelValue } from "../platform/frame-host-bridge";

var react_Kw: typeof import("react");
var findInPageLabel: string;
var previousFindMatchLabel: string;
var nextFindMatchLabel: string;
var closeFindBarLabel: string;
var findFieldPlaceholder: string;
var noFindMatchesLabel: string;
var jsx_tv: typeof import("react/jsx-runtime");
var findBarStyle: React.CSSProperties;
var findFieldStyle: React.CSSProperties;
var findCountStyle: React.CSSProperties;
var findLiveAnnouncementStyle: React.CSSProperties;
function findMatchAriaStatus(
  current: number,
  total: number,
  capped: boolean | undefined,
  description: string | undefined,
): string {
  return total === 0
    ? noFindMatchesLabel
    : String(current) +
        " of " +
        String(total) +
        (capped ? " or more" : "") +
        (description === undefined ? "" : ", " + description);
}
function findMatchCountText(status: FindStatus): string {
  return status.query === "" || status.searching
    ? ""
    : String(status.current) +
        "/" +
        String(status.total) +
        (status.capped ? "+" : "");
}
function FindBar(props: FindBarProps): React.ReactElement | null {
  useUiLocale();
  let { onMounted: value } = props;
  (0, react_Kw.useEffect)(
    (): (() => void) => (value(true), (): void => value(false)),
    [value],
  );
  return props.open ? <FindBarContents {...props} /> : null;
}
function createStableFindStatusReader(
  getStatus: () => FindStatus,
): () => FindStatus {
  let value: FindStatus | null = null;
  return (): FindStatus => {
    let status = getStatus();
    status.query === ""
      ? (value = null)
      : status.searching || (value = status);
    return status.searching && value !== null ? value : status;
  };
}
function FindBarContents({
  subscribe: subscribe,
  getStatus: getStatus,
  fieldRef: fieldRef,
  onQuery: onQuery,
  onStep: onStep,
  onClose: onClose,
}: FindBarProps): React.ReactElement {
  useUiLocale();
  let value = (0, react_Kw.useMemo)(
      (): (() => FindStatus) => createStableFindStatusReader(getStatus),
      [getStatus],
    ),
    findState: FindStatus = (0, react_Kw.useSyncExternalStore)(subscribe, value),
    [query, setQuery] = (0, react_Kw.useState)(""),
    inputRef: React.RefObject<HTMLDivElement | null> = (0, react_Kw.useRef)(null),
    compositionHandler: React.RefObject<(event: KeyboardEvent) => boolean> = (0, react_Kw.useRef)((): boolean => false);
  compositionHandler.current = (event: KeyboardEvent): boolean => {
    if (event.isComposing || event.keyCode === 229) return false;
    let current = fieldRef.current,
      stepResult: number | undefined =
        event.key === "Enter" && event.target === current
          ? event.shiftKey
            ? -1
            : 1
          : findDirectionShortcut(event);
    if (event.key === "Escape") onClose();
    else if (stepResult !== undefined) onStep(stepResult);
    else if (isFindShortcut(event)) {
      current?.focus();
      current?.select();
    } else return false;
    event.preventDefault();
    return true;
  };
  (0, react_Kw.useEffect)(
    (): (() => void) | undefined =>
      inputRef.current === null
        ? undefined
        : registerFindOwner(
            inputRef.current,
            (event: KeyboardEvent): boolean => compositionHandler.current(event),
          ),
    [],
  );
  let callback = (event: React.MouseEvent<HTMLDivElement>): void => {
      // 鼠标事件的目标落在 Surface 内的元素上。
      (event.target as Element).closest(editableElementSelector) === null &&
        event.preventDefault();
    },
    isEmpty = findState.total === 0,
    disabledTip: string | undefined =
      findState.query === ""
        ? findFieldPlaceholder
        : findState.searching
          ? undefined
          : noFindMatchesLabel;
  return (
    <CdsRoot
      density={"compact"}
      render={
        <Surface
          elevation={PanelValue}
          role={"search"}
          aria-label={findInPageLabel}
          data-mc-chrome={""}
          {...{
            [McFindAttribute]: "",
          }}
          style={findBarStyle}
          ref={inputRef}
          onMouseDown={callback}
        />
      }
    >
      <TooltipGroup>
        <TextInput
          ref={fieldRef}
          value={query}
          onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
            setQuery(event.target.value);
            // React 输入框的原生事件是 InputEvent，带 isComposing。
            (event.nativeEvent as InputEvent).isComposing || onQuery(event.target.value);
          }}
          onCompositionEnd={(compositionEvent: React.CompositionEvent<HTMLInputElement>): void =>
            onQuery(compositionEvent.currentTarget.value)
          }
          placeholder={findInPageLabel}
          aria-label={findInPageLabel}
          autoComplete={"off"}
          spellCheck={false}
          maxLength={200}
          className={"pointer-coarse:h-10"}
          style={findFieldStyle}
        />
        <span
          role={"status"}
          aria-atomic={"true"}
          className={"text-muted text-caption"}
          style={findCountStyle}
        >
          <span aria-hidden={"true"}>{findMatchCountText(findState)}</span>
          <span style={findLiveAnnouncementStyle}>
            {findMatchCountText(findState) === "" ? ("") : (findMatchAriaStatus(
                  findState.current,
                  findState.total,
                  findState.capped,
                  findState.place,
                ))}
          </span>
        </span>
        <ToolbarPrimitivesComponent
          iconOnly={true}
          icon={"ArrowUp"}
          label={previousFindMatchLabel}
          disabled={isEmpty}
          disabledTip={disabledTip}
          onClick={(): void => onStep(-1)}
        />
        <ToolbarPrimitivesComponent
          iconOnly={true}
          icon={"ArrowDown"}
          label={nextFindMatchLabel}
          disabled={isEmpty}
          disabledTip={disabledTip}
          onClick={(): void => onStep(1)}
        />
        <ToolbarPrimitivesComponent
          iconOnly={true}
          icon={"X"}
          label={closeFindBarLabel}
          onClick={onClose}
        />
      </TooltipGroup>
    </CdsRoot>
  );
}
export {
  closeFindBarLabel,
  createStableFindStatusReader,
  FindBar,
  FindBarContents,
  findBarStyle,
  findCountStyle,
  findFieldPlaceholder,
  findFieldStyle,
  findInPageLabel,
  findLiveAnnouncementStyle,
  findMatchAriaStatus,
  findMatchCountText,
  jsx_tv,
  nextFindMatchLabel,
  noFindMatchesLabel,
  previousFindMatchLabel,
  react_Kw,
};
export function installFindBar(): () => void {
  return () => {
    react_Kw = toModuleNamespace(load_react(), 1);
    initializeCdsIndex();
    findInPageLabel = "Find in page";
    previousFindMatchLabel = "Previous match";
    nextFindMatchLabel = "Next match";
    closeFindBarLabel = "Close find bar";
    findFieldPlaceholder = "Type to search";
    noFindMatchesLabel = "No matches";
    jsx_tv = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    findBarStyle = {
      position: "absolute",
      top: "max(var(--tb-overlay-h, 0px), 8px)",
      insetInlineEnd: 12,
      zIndex: 49,
      display: "flex",
      alignItems: "center",
      gap: 4,
      padding: 5,
      width: 320,
      maxWidth: "calc(100% - 24px)",
    };
    findFieldStyle = {
      flex: "1 1 0",
      minWidth: 0,
    };
    findCountStyle = {
      minWidth: "3.5em",
      textAlign: "end",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
    };
    findLiveAnnouncementStyle = {
      position: "absolute",
      width: 1,
      height: 1,
      overflow: "hidden",
      clipPath: "inset(50%)",
      whiteSpace: "nowrap",
    };
  };
}
