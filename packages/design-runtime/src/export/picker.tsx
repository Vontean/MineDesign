import { useCallback, useEffect, useRef, useState } from "react";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { initializeButtonButton, Button } from "@minedesign/cds/button/button";
import { initializeIconSizeMetrics } from "@minedesign/cds/components/icon";
import { initializeSelectionRingComponent } from "@minedesign/cds/components/selection-ring";
import { announce } from "../editor/accessibility/announcer";
import type { FlowExportOptions } from "../editor/capture/paper-and-scale";
import { SessionStrip, SessionStripButton, SessionStripDivider, SessionStripGroup } from "../editor/session-strip/session-strip";
import { useUiLocale } from "../ui-locale.ts";
import { ExportCancelled } from "./host-registry";
import {
  canvasExportMaxDurationMs,
  describeExportScaleOption,
  exportPickedArtboardsLabel,
  exportPickerAriaLabels,
  exportPickerInstructions,
  exportSupportsMultipleArtboards,
  exportSupportsScale,
  pickedExportArtboards,
  toggleExportPickedFile,
  validExportSessionScale,
  type ExportPickChoice,
  type ExportPickKind,
  type ExportPickSession,
  type PickableArtboard,
} from "./picker-selection";

/** 选择条占用的顶部高度（px），画布据此给画板让出位置。 */
export const exportPickerChromeHeight = 48;

/** 选择过程中的阶段事件，交给 `onStage` 上报。 */
export type ExportPickStage = "opened" | "chosen" | "dropped" | "left" | "lapsed" | "cancelled";

export interface ExportPickerOptions {
  /** 当前页可选的画板 */
  artboards: readonly PickableArtboard[];
  /** 进入选择状态（整理画布、收起播放等）；返回的函数在选择结束时调用以恢复 */
  enter(): (() => void) | null | undefined;
  /** 选择超时作废时提示用户 */
  onLapse(): void;
  onStage?(stage: ExportPickStage): void;
  /** 选择结束后焦点回到哪里（原焦点失效时） */
  homeFocus?(): HTMLElement | null;
}

/** `useExportPicker` 返回的句柄。 */
export interface ExportPicker {
  /** 选择中的状态；没在选择时为 null */
  session: ExportPickSession | null;
  /**
   * 进入选择：用户确认后得到画板文件与倍率，取消或被取代则抛 `ExportCancelled`；已在选择中则抛普通错误。
   * `abortSignal` 中止时等同取消；超过 `maxDurationMs` 仍未确认则作废并调用 `onLapse`。
   */
  choose(
    kind: ExportPickKind,
    selection: { picked: Set<string>; scale: number },
    abortSignal: AbortSignal,
    maxDurationMs?: number,
  ): Promise<ExportPickChoice>;
  /** 是否在选择或导出中（含刚确认还没结束） */
  isUp(): boolean;
  /** 结束选择并恢复现场；确认后的导出完成时调用 */
  end(): void;
  /** 点选画板；单选种类或 `toggleSingle` 且只有一张时切换，否则追加 */
  pick(files: Iterable<string>, toggleSingle?: boolean): void;
  setScale(scale: number): void;
  selectAll(): void;
  confirm(): void;
  /** 取消选择；返回是否真有选择被取消 */
  cancel(): boolean;
  /** 离开当前视图时取消选择；返回是否真有选择被取消 */
  leave(): boolean;
}

/** 正在进行的一次选择：结果的 promise 句柄、中止控制与恢复现场所需的信息。 */
interface CurrentPick {
  resolve(choice: ExportPickChoice): void;
  reject(error: Error): void;
  run: AbortController;
  timer: ReturnType<typeof setTimeout>;
  offSignal(): void;
  focusWas: Element | null;
  undoEnter: (() => void) | null | undefined;
}

/**
 * 选择要导出的画板：打开选择条与画板上的勾选目标，把用户的确认结果交给导出流程。
 * 状态在这个 hook 内部保管；`choose` 开始一次选择，`end` 结束并恢复焦点与相机。
 */
export function useExportPicker(pickerOptions: ExportPickerOptions): ExportPicker {
  const [value, setPickerState] = useState<ExportPickSession | null>(null);
  const pickerStateRef = useRef<ExportPickSession | null>(null);
  const currentPickerRef = useRef<CurrentPick | null>(null);
  const pickerOptionsRef = useRef(pickerOptions);
  pickerOptionsRef.current = pickerOptions;
  const callback = (pickerState: ExportPickSession | null): void => {
    pickerStateRef.current = pickerState;
    setPickerState(pickerState);
  };
  const resetPickerState = (pickerState: CurrentPick): void => {
    const undoEnter = pickerState.undoEnter;
    pickerState.undoEnter = null;
    undoEnter?.();
    if (!pickerStateRef.current || (callback(null), !document.hasFocus())) return;
    const activeElement = document.activeElement;
    if (!(activeElement === null || activeElement === document.body || activeElement.closest("[data-artboard-pick]") !== null)) return;
    const focusWas = pickerState.focusWas;
    const hasFocus = focusWas instanceof HTMLElement && focusWas.isConnected && focusWas !== document.body && focusWas.tagName !== "IFRAME";
    const restoreFocus = (): void => {
      (pickerOptionsRef.current.homeFocus?.() ?? null)?.focus({ preventScroll: true });
    };
    if (!hasFocus) return restoreFocus();
    const retryFocus = (attempts: number): void => {
      focusWas.isConnected && focusWas.focus({ preventScroll: true });
      if (document.activeElement === focusWas) return;
      const activeElementNode = document.activeElement;
      (activeElementNode !== null && activeElementNode !== document.body && activeElementNode.closest("[data-artboard-pick]") === null) ||
        (attempts > 0 ? requestAnimationFrame(() => retryFocus(attempts - 1)) : restoreFocus());
    };
    retryFocus(2);
  };
  const finishExport = useCallback((): void => {
    const current = currentPickerRef.current;
    currentPickerRef.current = null;
    current
      ? (clearTimeout(current.timer), current.offSignal(), resetPickerState(current))
      : pickerStateRef.current && callback(null);
  }, []);
  const handleExportEvent = useCallback((event: ExportPickStage): void => {
    try {
      pickerOptionsRef.current.onStage?.(event);
    } catch {}
  }, []);
  const cancelExport = useCallback(
    (reason: "cancel" | "leave" | "signal" | "lapse"): boolean => {
      const current = currentPickerRef.current;
      const currentPicker = pickerStateRef.current;
      return !current || !currentPicker
        ? false
        : (currentPicker.busy
            ? (current.run.abort(new ExportCancelled()), resetPickerState(current), handleExportEvent("dropped"))
            : (current.reject(new ExportCancelled()),
              finishExport(),
              handleExportEvent(reason === "leave" ? "left" : reason === "lapse" ? "lapsed" : "cancelled")),
          true);
    },
    [finishExport, handleExportEvent],
  );
  const cancelPicker = useCallback((): boolean => cancelExport("cancel"), [cancelExport]);
  const leavePicker = useCallback((): boolean => cancelExport("leave"), [cancelExport]);
  const isPointerUp = useCallback((): boolean => currentPickerRef.current !== null || pickerStateRef.current !== null, []);
  const chooseArtboard = useCallback(
    (
      kind: ExportPickKind,
      selection: { picked: Set<string>; scale: number },
      abortSignal: AbortSignal,
      maxDurationMs: number = canvasExportMaxDurationMs,
    ): Promise<ExportPickChoice> =>
      currentPickerRef.current
        ? Promise.reject(new Error("An export is already choosing artboards."))
        : abortSignal.aborted
          ? Promise.reject(new ExportCancelled())
          : new Promise<ExportPickChoice>((resolve, reject) => {
              const previousFocus = pickerOptionsRef.current.enter();
              const onAbort = (): void => {
                cancelExport("signal");
              };
              abortSignal.addEventListener("abort", onAbort);
              const abortTimer = setTimeout(() => {
                pickerStateRef.current?.busy || (pickerOptionsRef.current.onLapse(), cancelExport("lapse"));
              }, maxDurationMs);
              currentPickerRef.current = {
                resolve,
                reject,
                run: new AbortController(),
                undoEnter: previousFocus,
                focusWas: document.activeElement,
                timer: abortTimer,
                offSignal: () => abortSignal.removeEventListener("abort", onAbort),
              };
              callback({ kind, picked: selection.picked, scale: selection.scale, busy: false });
              handleExportEvent("opened");
              const artboards = pickerOptionsRef.current.artboards;
              const { hint: instructionHint } = exportPickerInstructions(kind, selection.picked.size, artboards.length);
              const pickedArtboards = pickedExportArtboards(artboards, selection.picked);
              announce(
                pickedArtboards.length > 0
                  ? instructionHint + ". " + exportPickedArtboardsLabel(kind, pickedArtboards, artboards.length)
                  : instructionHint,
              );
            }),
    [cancelExport, handleExportEvent],
  );
  const updatePickerSelection = useCallback((source: (current: ExportPickSession) => ExportPickSession): void => {
    const current = pickerStateRef.current;
    current && !current.busy && callback(source(current));
  }, []);
  const updatePickerScale = useCallback(
    (selectedFiles: (current: ExportPickSession) => Set<string>): void =>
      updatePickerSelection((source) => {
        const nextSelection = selectedFiles(source);
        if (nextSelection.size === source.picked.size && [...nextSelection].every((file) => source.picked.has(file))) return source;
        const artboards = pickerOptionsRef.current.artboards;
        announce(exportPickedArtboardsLabel(source.kind, pickedExportArtboards(artboards, nextSelection), artboards.length));
        return { ...source, picked: nextSelection };
      }),
    [updatePickerSelection],
  );
  const pickFiles = useCallback(
    (files: Iterable<string>, toggleSingle = false): void =>
      updatePickerScale((source) => {
        const artboards = pickerOptionsRef.current.artboards;
        const matchingFiles = [...files].filter((file) => artboards.some((candidate) => candidate.file === file));
        return matchingFiles.length === 0
          ? source.picked
          : !exportSupportsMultipleArtboards(source.kind) || (toggleSingle && matchingFiles.length === 1)
            ? toggleExportPickedFile(source.kind, source.picked, matchingFiles[0])
            : new Set([...source.picked, ...matchingFiles]);
      }),
    [updatePickerScale],
  );
  const setExportScale = useCallback(
    (scale: number): void => updatePickerSelection((previousState) => ({ ...previousState, scale })),
    [updatePickerSelection],
  );
  const selectAllArtboards = useCallback(
    (): void =>
      updatePickerScale((source) =>
        exportSupportsMultipleArtboards(source.kind)
          ? new Set(pickerOptionsRef.current.artboards.map((artboard) => artboard.file))
          : source.picked,
      ),
    [updatePickerScale],
  );
  const confirmExport = useCallback((): void => {
    const current = currentPickerRef.current;
    const currentSession = pickerStateRef.current;
    if (!current || !currentSession || currentSession.busy) return;
    const artboards = pickerOptionsRef.current.artboards;
    const pickedFiles = pickedExportArtboards(artboards, currentSession.picked).map((artboard) => artboard.file);
    pickedFiles.length !== 0 &&
      (clearTimeout(current.timer),
      callback({ ...currentSession, busy: true }),
      handleExportEvent("chosen"),
      current.resolve({
        files: pickedFiles,
        scale: validExportSessionScale(currentSession, artboards),
        signal: current.run.signal,
      }));
  }, [handleExportEvent]);
  const hasSession = value !== null;
  useEffect(() => {
    if (!hasSession) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const target = event.target;
      (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) ||
        (event.preventDefault(), cancelPicker());
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasSession, cancelPicker]);
  useEffect(
    () => () => {
      const current = currentPickerRef.current;
      current &&
        ((currentPickerRef.current = null),
        clearTimeout(current.timer),
        current.offSignal(),
        current.run.abort(new ExportCancelled()),
        current.reject(new ExportCancelled()));
    },
    [],
  );
  return {
    session: value,
    choose: chooseArtboard,
    isUp: isPointerUp,
    end: finishExport,
    pick: pickFiles,
    setScale: setExportScale,
    selectAll: selectAllArtboards,
    confirm: confirmExport,
    cancel: cancelPicker,
    leave: leavePicker,
  };
}

function focusExportPickerToolbar(toolbar: HTMLElement | null): void {
  toolbar?.querySelector<HTMLElement>('[role="toolbar"]')?.focus({ preventScroll: true });
}

/** 选择条：提示语、倍率、全选、取消与确认。没在选择时不渲染。 */
export function ExportPickerToolbar({
  picker,
  artboards,
  rules,
}: {
  picker: ExportPicker;
  artboards: readonly PickableArtboard[];
  /** 抓取方式（流式、已迁移），影响倍率按钮的提示 */
  rules?: FlowExportOptions;
}) {
  useUiLocale();
  const session = picker.session;
  if (!session) return null;
  const value = pickedExportArtboards(artboards, session.picked);
  const instructions = exportPickerInstructions(session.kind, value.length, artboards.length);
  const selectedScale = validExportSessionScale(session, artboards);
  return (
    <div ref={focusExportPickerToolbar} data-artboard-pick={""} className={"pointer-events-none absolute inset-x-0 top-3 z-40 flex justify-center"}>
      <SessionStrip
        tabIndex={-1}
        className={"pointer-events-auto outline-none [&_[data-mc-row]]:justify-center"}
        data-testid={"artboard-pick-bar"}
        aria-label={exportPickerAriaLabels[session.kind]}
        wrap={true}
        style={{
          overflow: "visible",
        }}
      >
        <span className={"px-2 text-xs text-fg-secondary"}>{instructions.hint}</span>
        <SessionStripDivider />
        {exportSupportsScale(session.kind) && (<SessionStripGroup role={"group"} aria-label={uiMessage("canvas.picker.scale")}>
            {[1, 2].map((scale) => {
              const { offered: isOffered, title } = describeExportScaleOption(value, scale, rules);
              return (
                <SessionStripButton
                  key={scale}
                  data-testid={"artboard-pick-scale-" + String(scale)}
                  aria-pressed={selectedScale === scale}
                  disabled={session.busy || !isOffered}
                  title={title}
                  onClick={() => picker.setScale(scale)}
                >
                  {(String(scale)) + ("\xD7")}
                </SessionStripButton>
              );
            })}
          </SessionStripGroup>)}
        {exportSupportsScale(session.kind) &&
          exportSupportsMultipleArtboards(session.kind) && (<SessionStripDivider />)}
        {exportSupportsMultipleArtboards(session.kind) && (<SessionStripButton
            data-testid={"artboard-pick-all"}
            className={
              "aria-disabled:opacity-disabled aria-disabled:[&_[data-cds-part=paint]]:bg-transparent!"
            }
            aria-disabled={
              session.busy || value.length === artboards.length || undefined
            }
            onClick={picker.selectAll}
          >
            {uiMessage("canvas.picker.selectAll")}
          </SessionStripButton>)}
        <SessionStripDivider />
        <SessionStripGroup>
          <SessionStripButton
            data-testid={"artboard-pick-cancel"}
            onClick={picker.cancel}
          >
            {uiMessage("canvas.picker.cancel")}
          </SessionStripButton>
          <Button
            variant={"primary"}
            data-testid={"artboard-pick-export"}
            disabled={value.length === 0}
            busy={session.busy}
            busyLabel={"Exporting…"}
            onMouseDown={(event: { preventDefault(): void }) => event.preventDefault()}
            onClick={picker.confirm}
          >
            {instructions.action}
          </Button>
        </SessionStripGroup>
      </SessionStrip>
    </div>
  );
}

// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 initializeButtonButton、initializeIconSizeMetrics、initializeSelectionRingComponent）
export function installExportPicker(): () => void {
  return () => {
    // 选择条与画板勾选目标用到的控件，按原有顺序在此初始化
    initializeButtonButton();
    initializeIconSizeMetrics();
    initializeSelectionRingComponent();
  };
}
