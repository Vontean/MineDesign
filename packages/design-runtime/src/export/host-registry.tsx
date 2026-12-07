import { useEffect, useRef } from "react";
import { saveThroughHost, type HostSaveData, type HostSaveResult } from "../platform/host-downloads";
import { declineFrameExport, setFrameExportHandler, setFrameExports } from "../platform/frame-host-bridge";
import { exportFormatPattern, exportVariantIdPattern } from "../platform/frame-host-validation";

/** 宿主请求导出时交给生成函数的参数。`signal` 在被新请求取代或页面卸载时中止。 */
export interface ExportProduceRequest {
  interactive: boolean;
  bundle: boolean;
  windowMs: number;
  /** 仅非交互请求带：谁发起的 */
  sender?: "viewer" | "claude";
  signal: AbortSignal;
}

/** 生成函数的产物：交给宿主保存的文件。 */
export interface ExportFile {
  filename: string;
  data: HostSaveData;
}

/** 页面登记给宿主的一种导出格式（可带变体）。 */
export interface RegisteredExportFormat {
  format: string;
  variant?: string;
  disabled?: boolean;
  interactive?: boolean;
  bundle?: boolean;
  handoff?: boolean;
  /** 交互导出超过这段毫秒数还没产出时，先向宿主释放请求，产物晚到后再保存 */
  releaseRequestAfterMs?: number;
  produce(request: ExportProduceRequest): Promise<ExportFile>;
}

/** 一次导出请求的结果，交给 `onResult`。 */
export interface ExportResultEvent {
  format: string;
  variant?: string;
  outcome: "delivered" | "declined" | "failed" | "unsupported" | "withheld";
  code: string;
  filename?: string;
  /** 请求已释放后才保存的产物 */
  late?: { saved: HostSaveResult; file: ExportFile };
}

export interface ExportRegistryOptions {
  onResult?: (result: ExportResultEvent) => void;
}

/** 告诉宿主某种格式支持什么（不含生成函数）。 */
export interface ExportCapability {
  format: string;
  interactive?: true;
  bundle?: true;
  handoff?: true;
  disabled?: true;
  variants?: { id: string; disabled?: true }[];
}

interface ExportRequestShape {
  interactive: boolean;
  bundle: boolean;
  windowMs: number;
  sender?: "viewer" | "claude";
  variant?: string;
}
interface QueuedExportRequest extends ExportRequestShape {
  /** 宿主给的请求 id */
  request: string;
  releaseTimer?: ReturnType<typeof setTimeout>;
  released?: boolean;
}
interface ActiveExportRequest extends ExportRequestShape {
  abort: AbortController;
}

export const noninteractiveExportWindowMs = 6e4;
export const interactiveExportWindowMs = 5 * 6e4;

/** 导出被用户取消、被新请求取代或页面卸载时抛出。 */
export class ExportCancelled extends Error {
  constructor() {
    super("export cancelled");
    this.name = "ExportCancelled";
  }
}

let registeredExportFormats: RegisteredExportFormat[] | null = null;
let registeredExportOptions: ExportRegistryOptions = {};
const queuedExportRequests = new Map<string, QueuedExportRequest>();
const activeExportRequests = new Map<string, ActiveExportRequest>();

function exportRequestsCompatible(first: ExportRequestShape, second: ExportRequestShape): boolean {
  return (
    first.interactive === second.interactive &&
    first.bundle === second.bundle &&
    first.sender === second.sender &&
    first.variant === second.variant &&
    first.windowMs <= second.windowMs
  );
}

/** 把登记的格式整理成宿主要的能力清单：同一格式的变体合并，变体全部禁用时整体禁用。 */
export function exportCapabilitiesByFormat(formats: readonly RegisteredExportFormat[]): ExportCapability[] {
  const items: ExportCapability[] = [];
  for (const value of formats) {
    const formatIndex = items.findIndex((candidate) => candidate.format === value.format);
    const state: ExportCapability = {
      format: value.format,
      ...(value.interactive === true && { interactive: true as const }),
      ...(value.bundle === true && { bundle: true as const }),
      ...(value.handoff === true && { handoff: true as const }),
    };
    if (value.variant === undefined) {
      formatIndex === -1 &&
        items.push({
          ...state,
          ...(value.disabled === true && { disabled: true as const }),
        });
      continue;
    }
    const variantEntry = value.disabled === true ? { id: value.variant, disabled: true as const } : { id: value.variant };
    if (formatIndex === -1) items.push({ ...state, variants: [variantEntry] });
    else {
      const formatEntry = items[formatIndex];
      formatEntry.variants !== undefined &&
        (items[formatIndex] = {
          ...formatEntry,
          variants: [...formatEntry.variants, variantEntry],
        });
    }
  }
  return items.map((formatEntry) =>
    formatEntry.variants === undefined
      ? formatEntry
      : formatEntry.variants.every((variant) => variant.disabled === true)
        ? {
            ...formatEntry,
            disabled: true as const,
            variants: formatEntry.variants.map((variant) => ({ id: variant.id })),
          }
        : formatEntry,
  );
}

function scheduleInteractiveExportRelease(request: QueuedExportRequest, format: RegisteredExportFormat): void {
  !request.interactive ||
    format.releaseRequestAfterMs === undefined ||
    (request.releaseTimer = setTimeout(() => {
      request.releaseTimer = undefined;
      request.released = true;
      declineFrameExport(request.request, true);
    }, format.releaseRequestAfterMs));
}

function clearExportReleaseTimer(request: QueuedExportRequest | undefined): void {
  request?.releaseTimer !== undefined && (clearTimeout(request.releaseTimer), (request.releaseTimer = undefined));
}

/** 取出这种格式排队中的最新请求；排队的请求与当前请求不兼容时沿用当前请求。 */
function takeQueuedExportRequest(format: string, request: QueuedExportRequest): QueuedExportRequest {
  const entry = queuedExportRequests.get(format);
  const value = entry === undefined || !exportRequestsCompatible(request, entry) ? request : entry;
  value === entry && queuedExportRequests.delete(format);
  clearExportReleaseTimer(value);
  return value;
}

/** 保存结果是否已经定局（不必再向宿主补发拒绝）。 */
function isExportOutcomeFinal(result: HostSaveResult): boolean {
  switch (result.outcome) {
    case "saved":
    case "declined":
      return true;
    case "withheld":
      return false;
    case "unsupported":
      return result.code !== "no_shell_save" && result.code !== "";
  }
}

async function runExportProducer(
  format: RegisteredExportFormat,
  request: QueuedExportRequest,
  signal: AbortSignal,
): Promise<ExportResultEvent> {
  const { format: value, variant } = format;
  const producerOptions = variant === undefined ? {} : { variant };
  let result: ExportFile;
  try {
    result = await format.produce({
      interactive: request.interactive,
      bundle: request.bundle,
      windowMs: request.windowMs,
      ...(request.sender !== undefined && { sender: request.sender }),
      signal,
    });
  } catch (error: unknown) {
    const cancelled = error instanceof Error && error.name === "ExportCancelled";
    const requestState = signal.aborted ? request : takeQueuedExportRequest(value, request);
    clearExportReleaseTimer(requestState);
    requestState.released !== true && declineFrameExport(requestState.request, cancelled);
    return cancelled
      ? { format: value, ...producerOptions, outcome: "declined", code: "cancelled" }
      : { format: value, ...producerOptions, outcome: "failed", code: "producer_failed" };
  }
  const queuedRequest = takeQueuedExportRequest(value, request);
  if (queuedRequest.released === true && signal.aborted)
    return {
      format: value,
      ...producerOptions,
      outcome: "unsupported",
      code: "request_unknown",
      filename: result.filename,
    };
  let wasReleased = queuedRequest.released === true;
  let saveResult = wasReleased
    ? await saveThroughHost(result.data, result.filename)
    : await saveThroughHost(result.data, result.filename, { request: queuedRequest.request });
  if (
    !wasReleased &&
    !signal.aborted &&
    request.interactive &&
    format.releaseRequestAfterMs !== undefined &&
    saveResult.outcome === "unsupported" &&
    saveResult.code === "request_unknown"
  ) {
    saveResult = await saveThroughHost(result.data, result.filename);
    wasReleased = true;
  }
  !wasReleased && !isExportOutcomeFinal(saveResult) && declineFrameExport(queuedRequest.request);
  const outcome = saveResult.outcome === "saved" ? "delivered" : saveResult.outcome;
  return {
    format: value,
    ...producerOptions,
    outcome,
    code: saveResult.code,
    filename: result.filename,
    ...(wasReleased && { late: { saved: saveResult, file: result } }),
  };
}

function enabledExportFormat(format: string, variant: string | undefined): RegisteredExportFormat | undefined {
  const value =
    variant === undefined
      ? registeredExportFormats?.find((candidate) => candidate.format === format)
      : registeredExportFormats?.find((candidate) => candidate.format === format && candidate.variant === variant);
  return value !== undefined && value.disabled !== true ? value : undefined;
}

async function receiveExportRequest(
  format: string,
  request: string,
  interactive: boolean,
  variant: string | undefined,
  bundle: boolean,
  windowMs: number,
  sender: "viewer" | "claude" | undefined,
): Promise<void> {
  const value = enabledExportFormat(format, variant);
  if (value === undefined) {
    variant === undefined &&
      registeredExportFormats?.some((candidate) => candidate.format === format && candidate.variant !== undefined) === true &&
      declineFrameExport(request);
    return;
  }
  const state: QueuedExportRequest = {
    request,
    interactive,
    bundle,
    windowMs,
    ...(sender !== undefined && { sender }),
    ...(value.variant !== undefined && { variant: value.variant }),
  };
  clearExportReleaseTimer(queuedExportRequests.get(format));
  queuedExportRequests.set(format, state);
  scheduleInteractiveExportRelease(state, value);
  const entry = activeExportRequests.get(format);
  if (entry !== undefined) {
    exportRequestsCompatible(entry, state) || entry.abort.abort();
    return;
  }
  try {
    for (;;) {
      const nextQueuedEntry = queuedExportRequests.get(format);
      const enabledVariant = nextQueuedEntry === undefined ? undefined : enabledExportFormat(format, nextQueuedEntry.variant);
      if (nextQueuedEntry === undefined || enabledVariant === undefined) break;
      const controller = new AbortController();
      activeExportRequests.set(format, {
        interactive: nextQueuedEntry.interactive,
        bundle: nextQueuedEntry.bundle,
        windowMs: nextQueuedEntry.windowMs,
        ...(nextQueuedEntry.sender !== undefined && { sender: nextQueuedEntry.sender }),
        ...(nextQueuedEntry.variant !== undefined && { variant: nextQueuedEntry.variant }),
        abort: controller,
      });
      const result = await runExportProducer(enabledVariant, nextQueuedEntry, controller.signal);
      try {
        registeredExportOptions.onResult?.(result);
      } catch (error: unknown) {
        typeof reportError == "function" ? reportError(error) : console.error(error);
      }
    }
    const queuedEntry = queuedExportRequests.get(format);
    queuedEntry !== undefined &&
      (queuedExportRequests.delete(format),
      clearExportReleaseTimer(queuedEntry),
      queuedEntry.released !== true && declineFrameExport(queuedEntry.request));
  } finally {
    activeExportRequests.delete(format);
  }
}

function onHostExportRequest(
  format: string,
  request: string,
  interactive: boolean,
  variant: string | undefined,
  bundle = false,
  windowMs: number = interactive ? interactiveExportWindowMs : noninteractiveExportWindowMs,
  sender?: "viewer" | "claude",
): void {
  void receiveExportRequest(format, request, interactive, variant, bundle, windowMs, sender);
}

/** 丢弃格式不合法的条目，以及与已登记条目冲突的变体。 */
export function normalizeExportFormats(formats: readonly RegisteredExportFormat[]): RegisteredExportFormat[] {
  const items: RegisteredExportFormat[] = [];
  for (const value of formats) {
    if (
      !exportFormatPattern.test(value.format) ||
      (value.variant !== undefined && (value.handoff === true || !exportVariantIdPattern.test(value.variant)))
    )
      continue;
    const formatEntry = items.find((candidate) => candidate.format === value.format);
    (formatEntry !== undefined &&
      (formatEntry.variant === undefined ||
        value.variant === undefined ||
        (formatEntry.interactive === true) != (value.interactive === true) ||
        (formatEntry.bundle === true) != (value.bundle === true) ||
        items.some((candidate) => candidate.format === value.format && candidate.variant === value.variant))) ||
      items.push(value);
  }
  return items;
}

/**
 * 向宿主登记可导出的格式并开始接收宿主的导出请求；同一时刻只有一份登记有效。
 * 返回注销函数：仅当登记未被更新的一份取代时才生效，会拒绝排队中的请求并中止进行中的导出。
 */
export function registerExportFormats(
  formats: readonly RegisteredExportFormat[],
  formatOptions: ExportRegistryOptions = {},
): () => void {
  const value = normalizeExportFormats(formats);
  registeredExportFormats = value;
  registeredExportOptions = formatOptions;
  setFrameExportHandler(onHostExportRequest);
  setFrameExports(exportCapabilitiesByFormat(value));
  return () => {
    if (registeredExportFormats === value) {
      registeredExportFormats = null;
      registeredExportOptions = {};
      for (const request of queuedExportRequests.values()) {
        clearExportReleaseTimer(request);
        request.released !== true && declineFrameExport(request.request);
      }
      queuedExportRequests.clear();
      for (const request of activeExportRequests.values()) request.abort.abort();
      setFrameExports(null);
      setFrameExportHandler(null);
    }
  };
}

/**
 * 画布用：随渲染登记可导出的格式。`formats` 为 null 时撤销登记（例如宿主不提供下载）。
 * 能力清单（格式、变体、交互、打包、禁用状态）变化才重新登记；`produce` 与 `onResult` 总是取最新一次渲染的。
 */
export function useExportFormats(
  formats: readonly RegisteredExportFormat[] | null,
  hookOptions?: ExportRegistryOptions,
): void {
  const value = useRef<{ entries: readonly RegisteredExportFormat[] | null; opts: ExportRegistryOptions | undefined }>({
    entries: formats,
    opts: hookOptions,
  });
  value.current = { entries: formats, opts: hookOptions };
  const cleanupRef = useRef<(() => void) | null>(null);
  const registeredFormats =
    formats === null
      ? ""
      : JSON.stringify([exportCapabilitiesByFormat(formats), formats.map((format) => format.releaseRequestAfterMs ?? null)]);
  useEffect(() => {
    const { entries: current } = value.current;
    if (current === null) {
      cleanupRef.current?.();
      cleanupRef.current = null;
      return;
    }
    const formatOptions: RegisteredExportFormat[] = current.map((format) => ({
      format: format.format,
      ...(format.variant !== undefined && { variant: format.variant }),
      disabled: format.disabled,
      interactive: format.interactive,
      bundle: format.bundle,
      handoff: format.handoff,
      ...(format.releaseRequestAfterMs !== undefined && { releaseRequestAfterMs: format.releaseRequestAfterMs }),
      produce: (request) =>
        (value.current.entries?.find((candidate) => candidate.format === format.format && candidate.variant === format.variant) ?? format).produce(
          request,
        ),
    }));
    cleanupRef.current = registerExportFormats(formatOptions, {
      onResult: (result) => value.current.opts?.onResult?.(result),
    });
  }, [registeredFormats]);
  useEffect(
    () => () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    },
    [],
  );
}
