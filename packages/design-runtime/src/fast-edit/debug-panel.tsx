// 保留动态类型（spec 例外 T5：fast-edit 整体锁定，功能开关关闭，经用户确认）
import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_dom, load_react_jsx_runtime } from "../dependencies";
import { classifyFastEditDebugCall, describeFastEditDebugCompletion, fastEditDebugStore, splitFastEditMessageSections } from "./debug-store";
import { toModuleNamespace } from "../module-helpers";
import { CdsIsland, initializePlatformCdsIsland } from "../platform/cds-island";

var ReactFastEditDebug: Dynamic;
var fastEditDebugPortal: Dynamic;
var fastEditDebugJsxRuntime: Dynamic;
var padTwoDigits: Dynamic;
var formatFastEditDebugTime: Dynamic;
var compactDebugText: Dynamic;
var formatDebugCharacterCount: Dynamic;
var formatDebugDuration: Dynamic;
var FAST_EDIT_DEBUG_OUTCOME_LABELS: Dynamic;
var FAST_EDIT_DEBUG_TIER_LABELS: Dynamic;
var FAST_EDIT_DEBUG_POSITION: Dynamic;
function FastEditDebugDisclosure({
  head: head,
  note: note,
  open0: openInitially,
  strong: strong,
  children: children,
}: Dynamic): Dynamic {
  useUiLocale();
  let [open, setOpen]: Dynamic = (0, ReactFastEditDebug.useState)(
    openInitially,
  );
  return (
    <div
      className={
        strong === true
          ? "mb-2 rounded-[6px] border border-[var(--t-border)]"
          : "border-t border-[var(--t-border)] first:border-t-0"
      }
    >
      <button
        type={"button"}
        aria-expanded={open}
        onClick={(): Dynamic => setOpen(!open)}
        className={
          "flex w-full cursor-pointer items-baseline gap-2 border-0 px-2 py-1 text-left text-[12px] text-[var(--t-fg)] " +
          (strong === true ? "bg-[var(--t-strip)]" : "bg-transparent")
        }
      >
        <span className={"w-[10px] shrink-0 text-[var(--t-fg-muted)]"}>
          <Icon
            name={open ? "CaretDown" : "CaretRight"}
            size={"xs"}
          />
        </span>
        <span className={"font-semibold [overflow-wrap:anywhere]"}>
          {head}
        </span>
        <span
          className={"ml-auto shrink-0 text-[11px] text-[var(--t-fg-muted)]"}
        >
          {note}
        </span>
      </button>
      {open && (<div className={strong === true ? "" : "px-2 pb-2 pl-[26px]"}>
          {children}
        </div>)}
    </div>
  );
}
function FastEditDebugMessage({
  n: number,
  role: role,
  what: what,
  text: text,
  open0: openInitially,
}: Dynamic): Dynamic {
  useUiLocale();
  let sections: Dynamic = splitFastEditMessageSections(text);
  return (
    <FastEditDebugDisclosure
      strong={true}
      head={[number, role, what]
        .filter((input?: Dynamic): Dynamic => input !== "")
        .join(" \xB7 ")}
      note={formatDebugCharacterCount(text.length)}
      open0={openInitially}
    >
      {sections.length < 2 ? (<pre className={FAST_EDIT_DEBUG_TIER_LABELS + " p-2"}>{text}</pre>) : (sections.map(
          (input?: Dynamic, options?: Dynamic): Dynamic => (
            <FastEditDebugDisclosure
              key={options}
              head={
                input.head === ""
                  ? "(before the first head)"
                  : input.head === "[artboard]"
                    ? compactDebugText(
                        input.text.split(`
`)[0],
                        80,
                      )
                    : input.head
              }
              note={formatDebugCharacterCount(input.text.length)}
              open0={input.head !== "[artboard]"}
            >
              <pre className={FAST_EDIT_DEBUG_TIER_LABELS}>{input.text}</pre>
            </FastEditDebugDisclosure>
          ),
        ))}
    </FastEditDebugDisclosure>
  );
}
function FastEditDebugCallDetail({ c: call }: Dynamic): Dynamic {
  useUiLocale();
  let lastMessageIndex: Dynamic = call.messages.length - 1;
  return (
    <div data-testid={"fast-edit-debug-detail"}>
      {call.messages.map(
        (input?: Dynamic, options?: Dynamic): Dynamic => (
          <FastEditDebugMessage
            key={options}
            n={String(options + 1)}
            role={input.role}
            text={input.content}
            open0={options === lastMessageIndex}
            what={
              options === 0
                ? "rules (the page sends no system field: these rules are message 1)"
                : options === lastMessageIndex
                  ? "newest"
                  : (/^\[t\d+\]/.exec(input.content)?.[0] ?? "")
            }
          />
        ),
      )}
      <FastEditDebugMessage
        n={""}
        role={"reply"}
        what={
          call.error !== undefined
            ? "failed: " +
              call.error.code +
              (call.error.message !== "" ? ": " + call.error.message : "")
            : call.ms === null
              ? "still arriving"
              : ""
        }
        text={call.reply}
        open0={true}
      />
    </div>
  );
}
function FastEditDebugCallRow({ c: call, onOpen: onOpen }: Dynamic): Dynamic {
  useUiLocale();
  if (call.ended !== undefined)
    return (
      <div
        data-testid={"fast-edit-debug-end"}
        className={
          "border-0 border-b border-solid border-[var(--t-border)] px-3 py-1.5 font-mono text-[11px] leading-[17px] text-[var(--t-fg-muted)]"
        }
      >
        {((((String(call.n)) + (" ")) + (formatFastEditDebugTime(call.at))) + (" ")) + (describeFastEditDebugCompletion(call))}
      </div>
    );
  let value: Dynamic = classifyFastEditDebugCall(call);
  return (
    <button
      type={"button"}
      data-testid={"fast-edit-debug-row"}
      onClick={onOpen}
      className={
        "block w-full cursor-pointer border-0 border-b border-solid border-[var(--t-border)] bg-transparent px-3 py-1.5 text-left text-[12px] leading-[17px] hover:bg-[var(--t-wash-1)] " +
        (call.error !== undefined
          ? "text-[var(--t-bad)]"
          : "text-[var(--t-fg)]")
      }
    >
      <div className={"flex gap-2"}>
        <span className={"font-semibold"}>{String(call.n)}</span>
        <span>{formatFastEditDebugTime(call.at)}</span>
        <span className={"font-semibold"}>{value.road}</span>
        {value.later && (<span>{uiMessage("canvas.debugPanel.call2")}</span>)}
        <span className={"ml-auto shrink-0 text-[var(--t-fg-muted)]"}>
          {(((formatDebugDuration(call.msFirst)) + (" / ")) + (formatDebugDuration(call.ms))) + (" ms")}
        </span>
      </div>
      <div className={"[overflow-wrap:anywhere]"}>
        {compactDebugText(value.prompt)}
      </div>
      <div className={"flex gap-2 text-[var(--t-fg-muted)]"}>
        <span className={"font-mono text-[11px] [overflow-wrap:anywhere]"}>
          {call.error !== undefined ? (((call.error.code) + (" ")) + (compactDebugText(call.reply, 50))) : (compactDebugText(call.reply))}
        </span>
        <span className={"ml-auto shrink-0"}>
          {uiMessage("canvas.debugPanel.turns", { count: String(String(call.messages.length)), size: String(formatDebugCharacterCount(value.chars)) })}
        </span>
      </div>
    </button>
  );
}
function FastEditDebugPanel(): Dynamic {
  useUiLocale();
  let [, rerender]: Dynamic = (0, ReactFastEditDebug.useReducer)(
    (input?: Dynamic): Dynamic => input + 1,
    0,
  );
  (0, ReactFastEditDebug.useEffect)(
    (): Dynamic => fastEditDebugStore.subscribe(rerender),
    [],
  );
  let [open, setOpen]: Dynamic = (0, ReactFastEditDebug.useState)(false),
    [activeCall, setActiveCall]: Dynamic = (0, ReactFastEditDebug.useState)(
      null,
    );
  (0, ReactFastEditDebug.useEffect)((): Dynamic => {
    if (!open) return;
    let callback: Dynamic = (input?: Dynamic): Dynamic => {
      input.key === "Escape" && setOpen(false);
    };
    (window as Dynamic).addEventListener("keydown", callback, {
      capture: true,
    });
    return (): Dynamic =>
      (window as Dynamic).removeEventListener("keydown", callback, {
        capture: true,
      });
  }, [open]);
  let value: Dynamic = fastEditDebugStore.all(),
    selectedCall: Dynamic =
      activeCall === null
        ? undefined
        : value.find((input?: Dynamic): Dynamic => input.n === activeCall),
    scrollRef: Dynamic = (0, ReactFastEditDebug.useRef)(null);
  (0, ReactFastEditDebug.useEffect)((): Dynamic => {
    open &&
      selectedCall === undefined &&
      scrollRef.current !== null &&
      (scrollRef.current.scrollTop = scrollRef.current.scrollHeight);
  }, [open, selectedCall === undefined, value.length]);
  let summary: Dynamic = (
    <div
      className={
        "pointer-events-auto fixed z-[61] " + FAST_EDIT_DEBUG_POSITION.icon
      }
    >
      <CdsIsland density={"compact"} className={"contents"}>
        <Button
          variant={"secondary"}
          size={"sm"}
          data-testid={"fast-edit-debug"}
          aria-label={uiMessage("canvas.debugPanel.fastEditCalls")}
          aria-expanded={open}
          onClick={(): Dynamic => setOpen(!open)}
        >
          <svg
            width={"16"}
            height={"16"}
            viewBox={"0 0 16 16"}
            fill={"none"}
            stroke={"currentColor"}
            strokeWidth={"1.3"}
            strokeLinecap={"round"}
            aria-hidden={"true"}
          >
            <ellipse cx={"8"} cy={"9.5"} rx={"3.2"} ry={"4"} />
            <path d={"M6 5.8a2 2 0 0 1 4 0"} />
            <path d={"M8 5.5v8"} />
            <path
              d={
                "M4.8 8H2.5M4.8 10.5H2.2M5.3 12.6 3.4 14M11.2 8h2.3M11.2 10.5h2.6M10.7 12.6l1.9 1.4M6.2 4.2 5 2.6M9.8 4.2 11 2.6"
              }
            />
          </svg>
          <span
            data-testid={"fast-edit-debug-count"}
            className={"ml-1 text-[11px]"}
          >
            {String(value.length)}
          </span>
        </Button>
      </CdsIsland>
    </div>
  );
  return (
    <fastEditDebugJsxRuntime.Fragment>
      {summary}
      {open && ((0, fastEditDebugPortal.createPortal)(
          <div
            data-testid={"fast-edit-debug-panel"}
            role={"dialog"}
            aria-label={uiMessage("canvas.debugPanel.fastEditCalls")}
            className={
              "pointer-events-auto fixed z-[1000] flex max-h-[80vh] w-[560px] max-w-[calc(100vw_-_32px)] flex-col overflow-hidden rounded-[10px] border border-solid border-[var(--t-border)] bg-[var(--t-panel)] text-[var(--t-fg)] shadow-panel-sm " +
              FAST_EDIT_DEBUG_POSITION.panel
            }
          >
            <CdsIsland density={"compact"} className={"contents"}>
              <div
                className={
                  "flex shrink-0 items-center gap-2 border-0 border-b border-solid border-[var(--t-border)] px-3 py-2 text-[12px]"
                }
              >
                {selectedCall !== undefined && (<Button
                    variant={"secondary"}
                    size={"xs"}
                    aria-label={uiMessage("canvas.debugPanel.backToTheList")}
                    data-testid={"fast-edit-debug-back"}
                    onClick={(): Dynamic => setActiveCall(null)}
                  >
                    <Icon name={"ArrowLeft"} size={"xs"} />
                  </Button>)}
                <span className={"font-semibold"}>
                  {selectedCall !== undefined ? (uiMessage("canvas.debugPanel.callMs", { number: String(String(selectedCall.n)), time: String(formatFastEditDebugTime(selectedCall.at)), tier: String(selectedCall.tier), firstDuration: String(formatDebugDuration(selectedCall.msFirst)), duration: String(formatDebugDuration(selectedCall.ms)) })) : (uiMessage("canvas.debugPanel.fastEditCalls"))}
                </span>
                <span className={"ml-auto flex gap-1"}>
                  {selectedCall !== undefined ? (<Button
                      variant={"secondary"}
                      size={"xs"}
                      data-testid={"fast-edit-debug-copy"}
                      onClick={(): Dynamic =>
                        FAST_EDIT_DEBUG_OUTCOME_LABELS(selectedCall)
                      }
                    >
                      {uiMessage("canvas.debugPanel.copyCall")}
                    </Button>) : (<fastEditDebugJsxRuntime.Fragment>
                      <Button
                        variant={"secondary"}
                        size={"xs"}
                        data-testid={"fast-edit-debug-copy-all"}
                        onClick={(): Dynamic =>
                          FAST_EDIT_DEBUG_OUTCOME_LABELS(value)
                        }
                      >
                        {uiMessage("canvas.debugPanel.copyAll")}
                      </Button>
                      <Button
                        variant={"secondary"}
                        size={"xs"}
                        data-testid={"fast-edit-debug-clear"}
                        onClick={(): Dynamic =>
                          fastEditDebugStore.clear()
                        }
                      >
                        {uiMessage("canvas.debugPanel.clear")}
                      </Button>
                    </fastEditDebugJsxRuntime.Fragment>)}
                </span>
              </div>
            </CdsIsland>
            <div
              ref={scrollRef}
              className={
                "min-h-0 flex-1 overflow-y-auto overflow-x-hidden " +
                (selectedCall !== undefined ? "p-2" : "")
              }
            >
              {selectedCall !== undefined ? ((() => {
                  const _Component = FastEditDebugCallDetail;
                  const _props = {
                    c: selectedCall,
                  } as const;
                  const _key = selectedCall.n;
                  return <_Component key={_key} {..._props} />;
                })()) : (value.length === 0 ? (<div
                  className={"px-3 py-4 text-[12px] text-[var(--t-fg-muted)]"}
                >
                  {uiMessage("canvas.debugPanel.noCallsYet")}
                </div>) : (value.map(
                  (input?: Dynamic): Dynamic =>
                    (() => {
                      const CallRow = FastEditDebugCallRow;
                      const rowProps = {
                        c: input,
                        onOpen: (): Dynamic => setActiveCall(input.n),
                      } as const;
                      const rowKey = input.n;
                      return <CallRow key={rowKey} {...rowProps} />;
                    })(),
                )))}
            </div>
            <div
              className={
                "shrink-0 border-0 border-t border-solid border-[var(--t-border)] px-3 py-1 text-[11px] text-[var(--t-fg-muted)]"
              }
            >
              {uiMessage("canvas.debugPanel.inMemoryAReloadClears")}
            </div>
          </div>,
          (document as Dynamic).body,
        ))}
    </fastEditDebugJsxRuntime.Fragment>
  );
}
export {
  compactDebugText,
  FAST_EDIT_DEBUG_OUTCOME_LABELS,
  FAST_EDIT_DEBUG_POSITION,
  FAST_EDIT_DEBUG_TIER_LABELS,
  FastEditDebugCallDetail,
  FastEditDebugCallRow,
  FastEditDebugDisclosure,
  fastEditDebugJsxRuntime,
  FastEditDebugMessage,
  FastEditDebugPanel,
  fastEditDebugPortal,
  formatDebugCharacterCount,
  formatDebugDuration,
  formatFastEditDebugTime,
  padTwoDigits,
  ReactFastEditDebug,
};
// 保留 install（spec 例外 T5：fast-edit 整体锁定，经用户确认）
export function installFastEditDebugPanel(): () => void {
  return () => {
    ReactFastEditDebug = toModuleNamespace(
      load_react(),
      1,
    );
    fastEditDebugPortal = toModuleNamespace(
      load_react_dom(),
      1,
    );
    initializeCdsIndex();
    initializePlatformCdsIsland();
    fastEditDebugJsxRuntime = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    padTwoDigits = (input?: Dynamic): Dynamic => String(input).padStart(2, "0");
    formatFastEditDebugTime = (input?: Dynamic): Dynamic => {
      let date: Dynamic = new Date(input);
      return (
        padTwoDigits(date.getHours()) +
        ":" +
        padTwoDigits(date.getMinutes()) +
        ":" +
        padTwoDigits(date.getSeconds())
      );
    };
    compactDebugText = (input?: Dynamic, options: Dynamic = 60): Dynamic => {
      let value: Dynamic = input.replace(/\s+/g, " ").trim();
      return value.length > options
        ? value.slice(0, options - 1) + "\u2026"
        : value;
    };
    formatDebugCharacterCount = (input?: Dynamic): Dynamic =>
      input.toLocaleString("en-US") + " chars";
    formatDebugDuration = (input?: Dynamic): Dynamic =>
      input === null ? "\u2013" : String(input);
    FAST_EDIT_DEBUG_OUTCOME_LABELS = (input?: Dynamic): Dynamic => {
      navigator.clipboard
        ?.writeText(JSON.stringify(input, null, 2))
        .catch((): Dynamic => {});
    };
    FAST_EDIT_DEBUG_TIER_LABELS =
      "m-0 whitespace-pre-wrap break-words font-mono text-[11px] leading-[16px] [overflow-wrap:anywhere]";
    FAST_EDIT_DEBUG_POSITION = {
      icon: "bottom-[88px] right-[16px]",
      panel: "bottom-[116px] right-[16px]",
    };
  };
}
