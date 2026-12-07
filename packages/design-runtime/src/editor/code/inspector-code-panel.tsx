import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { initializeNpm_usehooks_ts_p0, load_react } from "../../dependencies";
import { discardedCodeChangesAnnouncement, sourceLineErrorAnnouncement } from "../accessibility/announcements";
import { announce } from "../accessibility/announcer";
import { ChromeScrollbarLabel, FloatingScrollbar } from "../chrome/scrollbar";
import { CodePropertyCodeDiscardDelayMs as discardAnnouncementDelayMs, CodePropertyCodeResolvedValue, getSelectionCodeEntries, parseInspectorCode, selectionCodeText, serializeSelectionCode, useCodeErrorAnnouncement } from "./property-code";
import { reactInspectorAnnotation } from "../inspector/annotation";
import { ClassStyleTargets, findInspectorOutlineNode, isTextStyleProperty, sharedInheritedTextStyle } from "../inspector/class-targets";
import type { InspectorInheritedTextDeclaration, InspectorInheritedTextGroup, InspectorOutlineNode } from "../inspector/class-targets";
import type { DcEditorModelInstance } from "../model/dc-editor-model";
import { toModuleNamespace } from "../../module-helpers";

/** 大纲节点在本面板额外读取的字段。 */
type CodeOutlineNode = InspectorOutlineNode & { detail?: string };
/** 代码面板的一条错误。 */
interface CodePanelError {
  line: number;
  message: string;
}
/** 待播报的提示。 */
interface PendingAnnouncement {
  sentence: string;
  timer: number;
}
/** 代码面板接收的编辑。 */
interface CodePanelEdit {
  prop: string;
  value: string | null;
}

export interface InspectorCodePanelProps {
  selKey: string;
  tids: number[];
  model: DcEditorModelInstance;
  modelSig?: string;
  readOnly?: boolean;
  textareaRef?: { current: HTMLTextAreaElement | null } | ((element: HTMLTextAreaElement | null) => void);
  outline?: InspectorOutlineNode[];
  onSelectTid?(tid: number | undefined): void;
  onHoverTid?(tid: number | null | undefined): void;
  onEdits(edits: CodePanelEdit[], options?: { live?: boolean }): void;
}

var reactCodeInspectorCodePanel: typeof import("react");
function InspectorCodePanel({
  selKey: selKey,
  tids: tids,
  model: model,
  modelSig = "",
  readOnly = false,
  textareaRef: textareaRef,
  outline: outline,
  onSelectTid: onSelectTid,
  onHoverTid: onHoverTid,
  onEdits: onEdits,
}: InspectorCodePanelProps): React.ReactElement {
  useUiLocale();
  let [codeText, setCodeText]: [string, (next: string) => void] = (0,
    reactInspectorAnnotation.useState)(
      (): string => selectionCodeText(model, tids),
    ),
    [inheritedGroups, setInheritedGroups]: [InspectorInheritedTextGroup[], (groups: InspectorInheritedTextGroup[]) => void] = (0,
    reactInspectorAnnotation.useState)<InspectorInheritedTextGroup[]>([]),
    [codeError, setCodeError]: [CodePanelError | null, (error: CodePanelError | null) => void] = (0,
    reactInspectorAnnotation.useState)<CodePanelError | null>(null),
    textareaElementRef: { current: HTMLTextAreaElement | null } = (0, reactInspectorAnnotation.useRef)(null),
    setTextareaRef: (element: HTMLTextAreaElement | null) => void = (0, reactInspectorAnnotation.useCallback)(
      (element: HTMLTextAreaElement | null): void => {
        textareaElementRef.current = element;
        typeof textareaRef == "function"
          ? textareaRef(element)
          : textareaRef && (textareaRef.current = element);
      },
      [textareaRef],
    ),
    appliedPropsRef: { current: Map<string, string | null> } = (0, reactInspectorAnnotation.useRef)(new Map()),
    isFocusedRef: { current: boolean } = (0, reactInspectorAnnotation.useRef)(false),
    hasPendingEditRef: { current: boolean } = (0, reactInspectorAnnotation.useRef)(false),
    resetFromModel: () => void = (0, reactInspectorAnnotation.useMemo)(
      (): (() => void) => (): void => {
        let selectionCode = getSelectionCodeEntries(
          model,
          tids,
        );
        appliedPropsRef.current = new Map(
          selectionCode.entries.map(
            (entry): [string, string] => [entry.key, entry.value],
          ),
        );
        setCodeText(
          serializeSelectionCode(selectionCode.entries, selectionCode.mixed),
        );
        setInheritedGroups(sharedInheritedTextStyle(
          // 模型声明里 from 可能为 null，面板分组只用有来源的记录；保持原实现。
          model as DcEditorModelInstance & { inheritedTextStyle?(tid: number): InspectorInheritedTextDeclaration[] },
          tids,
        ));
        setCodeError(null);
        hasPendingEditRef.current = false;
      },
      [model, tids],
    ),
    pendingAnnouncementRef: { current: PendingAnnouncement | null } = (0, reactInspectorAnnotation.useRef)(null),
    scheduleAnnouncement: (sentence: string, delayMs: number) => void = (sentence: string, delayMs: number): void => {
      pendingAnnouncementRef.current &&
        (window).clearTimeout(pendingAnnouncementRef.current.timer);
      let timer = (window).setTimeout((): void => {
        pendingAnnouncementRef.current = null;
        announce(sentence);
      }, delayMs);
      pendingAnnouncementRef.current = {
        sentence: sentence,
        timer: timer,
      };
    },
    flushPendingAnnouncement: () => void = (0, reactInspectorAnnotation.useEffectEvent)(
      (): void => {
        pendingAnnouncementRef.current &&
          scheduleAnnouncement(
            pendingAnnouncementRef.current.sentence,
            CodePropertyCodeResolvedValue,
          );
      },
    );
  (0, reactInspectorAnnotation.useEffect)((): void => {
    resetFromModel();
    flushPendingAnnouncement();
  }, [selKey]);
  (0, reactInspectorAnnotation.useEffect)((): void => {
    isFocusedRef.current || resetFromModel();
  }, [modelSig, model]);
  let commitTimerRef: { current: number | null } = (0, reactInspectorAnnotation.useRef)(null);
  (0, reactInspectorAnnotation.useEffect)(
    (): (() => void) => (): void => {
      commitTimerRef.current != null &&
        (window).clearTimeout(commitTimerRef.current);
    },
    [],
  );
  let applyCode: (codeSource: string, isLive?: boolean) => void = (codeSource: string, isLive?: boolean): void => {
      let parsed = parseInspectorCode(codeSource);
      if (!parsed.ok) {
        setCodeError({
          line: parsed.line,
          message: parsed.message,
        });
        return;
      }
      setCodeError(null);
      hasPendingEditRef.current = false;
      let items: CodePanelEdit[] = [];
      for (let [property, propertyValue] of parsed.map)
        appliedPropsRef.current.get(property) !== propertyValue &&
          items.push({
            prop: property,
            value: propertyValue,
          });
      for (let property of appliedPropsRef.current.keys())
        parsed.map.has(property) ||
          items.push({
            prop: property,
            value: null,
          });
      items.length !== 0 &&
        ((appliedPropsRef.current = parsed.map),
        onEdits(items, {
          live: isLive,
        }));
    },
    errorAnnouncement: string | undefined = codeError
      ? sourceLineErrorAnnouncement(codeError.line, codeError.message)
      : undefined,
    errorId: string = (0, reactInspectorAnnotation.useId)();
  useCodeErrorAnnouncement(errorAnnouncement, codeText);
  let handleCodeChange: (nextText: string) => void = (nextText: string): void => {
      setCodeText(nextText);
      !readOnly &&
        ((hasPendingEditRef.current = true),
        commitTimerRef.current != null &&
          (window).clearTimeout(commitTimerRef.current),
        (commitTimerRef.current = (window).setTimeout(
          (): void => applyCode(nextText, true),
          220,
        )));
    },
    hasManyElements = tids.length > 1,
    subjectLabel: string = hasManyElements ? uiMessage("inspector.inspectorCodePanel.theseElements") : uiMessage("inspector.inspectorCodePanel.thisElement"),
    getLockReason: (property: string, propertyValue: string) => string | undefined = (property: string, propertyValue: string): string | undefined => {
      if (readOnly)
        return (
          (hasManyElements ? uiMessage("inspector.inspectorCodePanel.theseElementsAre") : uiMessage("inspector.inspectorCodePanel.thisElementIs")) +
          " read-only here."
        );
      if (isTextStyleProperty(property, propertyValue))
        return uiMessage("inspector.inspectorCodePanel.thisValueIsRelativeTo");
      if (/var\(|\{\{/i.test(propertyValue))
        return uiMessage("inspector.inspectorCodePanel.thisValueDependsOnWhere");
      let parsedCode = parseInspectorCode(codeText);
      if (!parsedCode.ok) return uiMessage("inspector.inspectorCodePanel.fixTheMarkedLineIn");
      if (parsedCode.map.has(property))
        return uiMessage("inspector.inspectorCodePanel.theFieldAlreadyHasA") + property + ".";
      if (!parseInspectorCode(property + ": " + propertyValue + ";").ok)
        return uiMessage("inspector.inspectorCodePanel.thisValueCanTBe");
    },
    inheritedPanelRef: { current: HTMLDivElement | null } = (0, reactInspectorAnnotation.useRef)(null),
    focusIndexRef: { current: number | null } = (0, reactInspectorAnnotation.useRef)(null),
    lastSetAtRef: { current: number } = (0, reactInspectorAnnotation.useRef)(0),
    getSetButtons: () => HTMLElement[] = (): HTMLElement[] => [
      ...(inheritedPanelRef.current?.querySelectorAll<HTMLElement>(
        "[data-inherited-set]:not(:disabled)",
      ) ?? []),
    ],
    handleInheritedSet: (property: string, propertyValue: string) => void = (property: string, propertyValue: string): void => {
      if (getLockReason(property, propertyValue) !== undefined) return;
      let now = Date.now();
      if (now - lastSetAtRef.current < 400) return;
      lastSetAtRef.current = now;
      commitTimerRef.current != null &&
        (window).clearTimeout(commitTimerRef.current);
      let lines = codeText.split(`
`),
        atRuleIndex = lines.findIndex(
          (line: string): boolean => line.trim().startsWith("@"),
        ),
        declarations: string = (atRuleIndex < 0 ? lines : lines.slice(0, atRuleIndex))
          .join(
            `
`,
          )
          .trimEnd(),
        atRuleText: string =
          atRuleIndex < 0
            ? ""
            : lines.slice(atRuleIndex).join(`
`);
      focusIndexRef.current = getSetButtons().findIndex(
        (button: HTMLElement): boolean =>
          button === document.activeElement,
      );
      applyCode(
        [declarations, property + ": " + propertyValue + ";"].filter(
          (part: string): boolean => part !== "",
        ).join(`
`) +
          (atRuleText === ""
            ? ""
            : `

` + atRuleText),
        false,
      );
      resetFromModel();
    };
  (0, reactInspectorAnnotation.useLayoutEffect)((): void => {
    let current = focusIndexRef.current;
    focusIndexRef.current = null;
    if (current == null || current < 0) return;
    let buttons = getSetButtons();
    buttons[Math.min(current, buttons.length - 1)]?.focus();
  }, [inheritedGroups]);
  let scrollContainerRef: { current: HTMLDivElement | null } = (0, reactInspectorAnnotation.useRef)(null),
    [containerWidth, setContainerWidth]: [number, (width: number) => void] = (0,
    reactInspectorAnnotation.useState)(0);
  (0, reactInspectorAnnotation.useEffect)((): (() => void) | void => {
    let current = scrollContainerRef.current;
    if (!current || typeof ResizeObserver === "undefined") return;
    let observer = new ResizeObserver(
      (): void => setContainerWidth(current.clientWidth),
    );
    observer.observe(current);
    return (): void => observer.disconnect();
  }, []);
  let supportsFieldSizing =
    typeof CSS !== "undefined" &&
    CSS.supports?.("field-sizing", "content") === true;
  (0, reactInspectorAnnotation.useLayoutEffect)((): void => {
    let current = textareaElementRef.current;
    if (!current || supportsFieldSizing) return;
    let scrollTop = scrollContainerRef.current?.scrollTop ?? 0;
    current.style.height = "auto";
    current.style.height = String(current.scrollHeight) + "px";
    scrollContainerRef.current && (scrollContainerRef.current.scrollTop = scrollTop);
  }, [codeText, containerWidth, supportsFieldSizing]);
  let outlineNode: CodeOutlineNode | null =
      tids.length === 1
        // 大纲节点带 detail 字段，契约类型里没有声明。
        ? findInspectorOutlineNode(outline, tids[0]) as CodeOutlineNode | null
        : null,
    tagName: string | null | undefined = tids.length === 1 ? model.tagName?.(tids[0]) : null,
    emptyHint: string = uiMessage("inspector.inspectorCodePanel.nothingSetOn") + subjectLabel;
  return (
    <div
      data-testid={"dc-code-pane"}
      className={"relative flex min-h-[10rem] flex-1 flex-col"}
    >
      <div
        ref={scrollContainerRef}
        className={
          "flex min-h-0 flex-1 flex-col overflow-y-auto bg-surface-2 " +
          ChromeScrollbarLabel
        }
        onMouseDown={(event: React.MouseEvent<HTMLDivElement>): void => {
          event.target !== event.currentTarget ||
            !textareaElementRef.current ||
            (event.preventDefault(),
            textareaElementRef.current.focus(),
            textareaElementRef.current.setSelectionRange(codeText.length, codeText.length));
        }}
      >
        {tagName && (<div
            data-testid={"dc-code-subject"}
            className={
              "truncate px-3.5 pt-2.5 font-mono text-[12px] text-muted select-none"
            }
          >
            {(("<") + (tagName)) + (">")}
            {outlineNode?.detail ? (<span className={"ml-2 font-sans"}>{outlineNode.detail}</span>) : (null)}
          </div>)}
        <textarea
          ref={setTextareaRef}
          data-testid={"dc-code-text"}
          value={codeText}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize={"off"}
          autoCorrect={"off"}
          aria-label={uiMessage("inspector.inspectorCodePanel.cSSAndAttributes")}
          aria-invalid={codeError != null}
          aria-describedby={errorAnnouncement === undefined ? undefined : errorId}
          title={
            codeError ? (uiMessage("inspector.inspectorCodePanel.line", { line: String(String(codeError.line)), message: String(codeError.message) })) : (undefined)
          }
          onChange={(event: React.ChangeEvent<HTMLTextAreaElement>): void =>
            handleCodeChange(event.target.value)
          }
          onFocus={(): void => {
            isFocusedRef.current = true;
          }}
          onBlur={(): void => {
            isFocusedRef.current = false;
            commitTimerRef.current != null &&
              ((window).clearTimeout(commitTimerRef.current),
              (commitTimerRef.current = null));
            applyCode(codeText, false);
            let parsedCode = parseInspectorCode(codeText);
            !parsedCode.ok &&
              hasPendingEditRef.current &&
              scheduleAnnouncement(
                discardedCodeChangesAnnouncement(parsedCode.line),
                discardAnnouncementDelayMs,
              );
            resetFromModel();
          }}
          onKeyDown={(event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
            event.stopPropagation();
            event.key === "Escape" && event.currentTarget.blur();
          }}
          className={
            "block min-h-[6rem] w-full shrink-0 resize-none overflow-hidden border-0 bg-transparent px-3.5 py-3 [field-sizing:content] supports-[field-sizing:content]:min-h-[4.5rem] font-mono text-[12px] leading-[1.55] whitespace-pre-wrap [overflow-wrap:anywhere] text-primary outline-none [tab-size:2] " +
            (codeError ? "shadow-[inset_-3px_0_0_#b42318]" : "")
          }
          placeholder={
            tids.length === 0 ? (uiMessage("inspector.inspectorCodePanel.selectAnElementToSee")) : (readOnly ? ((emptyHint) + (".")) : (emptyHint +
                  ` yet.
Type  color: red;  to style ` + (hasManyElements ? (uiMessage("inspector.inspectorCodePanel.them")) : (uiMessage("inspector.inspectorCodePanel.it"))) + "."))
          }
        />
        <div ref={inheritedPanelRef} className={"contents"}>
          <ClassStyleTargets
            groups={inheritedGroups}
            outline={outline}
            many={hasManyElements}
            lockFor={getLockReason}
            onSet={handleInheritedSet}
            onSelectTid={onSelectTid}
            onHoverTid={onHoverTid}
          />
        </div>
      </div>
      <FloatingScrollbar target={scrollContainerRef} />
      {errorAnnouncement !== undefined && (<span id={errorId} hidden={true}>
          {errorAnnouncement}
        </span>)}
    </div>
  );
}
export {
  InspectorCodePanel,
  reactCodeInspectorCodePanel,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeNpm_usehooks_ts_p0）
export function installEditorCodeInspectorCodePanel(): () => void {
  return () => {
    initializeNpm_usehooks_ts_p0();
    reactCodeInspectorCodePanel = toModuleNamespace(
      load_react(),
      1,
    );
  };
}
