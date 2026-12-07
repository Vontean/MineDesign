/** Restored application module; prepare first, initialize in original order. */
import type { FrameHostOwnWindow, HostCommandInput, HostDestination, HostExport, HostExportHandler, HostExportInput, HostFrameBridge, HostFrameOptions, HostIncomingData, HostSaveReport, HostSaveStatus, HostSnapshot, ProtocolGlobal } from "../contracts/frame-host";
import { exportRequestIdPattern as EXPORT_REQUEST_ID_PATTERN, maxExportFormats as MAX_EXPORT_FORMATS, maxExportVariants as MAX_EXPORT_VARIANTS, maxExportDestinations as MAX_DESTINATIONS, maxFooterInset as MAX_FOOT_INSET, normalizeExportWindowMs, exportFormatPattern as EXPORT_FORMAT_PATTERN, exportVariantIdPattern as EXPORT_VARIANT_ID_PATTERN, exportDestinationIdPattern as DESTINATION_ID_PATTERN, footerGroundColorPattern as FOOT_GROUND_PATTERN, hostFindActionId, hostReact as React, hostSaveActionId } from "./frame-host-validation";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

var DEFAULT_HOST_ORIGINS: never[];
var allowedFrameHostOrigins: string[];
var cachedFrameHostBridge: HostFrameBridge | null;
const PanelValue = "panel";
const PopoverValue = "popover";
var reactPlatformFrameHostBridge: typeof import("react");
function hostSaveStatus(status?: string | undefined): HostSaveStatus | null | undefined {
  switch (status) {
    case "loading":
      return null;
    case "cached":
      return "reconnecting";
    case "ready":
    case "saved":
      return "saved";
    case "dirty":
    case "saving":
      return "saving";
    case "readonly":
      return "readonly";
    case "error":
      return "unsaved";
  }
}
function getHostOrigins(hostWindow?: ProtocolGlobal): string[] {
  // hostWindow 在调用处始终是 window，保持原属性访问写法。
  let origins: unknown = hostWindow!.__FRAME_PREAMBLE?.origins;
  return Array.isArray(origins)
    ? origins.filter((origin: unknown): origin is string => typeof origin == "string")
    : DEFAULT_HOST_ORIGINS;
}
function isAllowedHostOrigin(origin: string, allowedOrigins: readonly string[]): boolean {
  for (let allowedOrigin of allowedOrigins)
    if (allowedOrigin.endsWith(":*"))
      try {
        let url = new URL(origin);
        if (`${url.protocol}//${url.hostname}:*` === allowedOrigin) return true;
      } catch {}
    else if (origin === allowedOrigin) return true;
  return false;
}
function normalizeHostExports(formats: readonly HostExportInput[]): HostExport[] {
  let normalizedFormats: HostExport[] = [],
    seenFormats: Set<string> = new Set();
  for (let entry of formats) {
    if (
      typeof entry.format != "string" ||
      !EXPORT_FORMAT_PATTERN.test(entry.format) ||
      seenFormats.has(entry.format)
    )
      continue;
    seenFormats.add(entry.format);
    let isHandoff: boolean = entry.handoff === true,
      format: HostExport = {
        format: entry.format,
        ...(entry.disabled === true && {
          disabled: true,
        }),
        ...(!isHandoff &&
          entry.interactive === true && {
            interactive: true,
          }),
        ...(!isHandoff &&
          entry.bundle === true && {
            bundle: true,
          }),
        ...(isHandoff && {
          handoff: isHandoff,
        }),
      },
      variants: HostDestination[] =
        !isHandoff && Array.isArray(entry.variants)
          ? normalizeHostFindCommands(entry.variants)
          : [];
    variants.length > 0 && (format.variants = variants);
    normalizedFormats.push(format);
    if (normalizedFormats.length === MAX_EXPORT_FORMATS) break;
  }
  return normalizedFormats;
}
function normalizeHostFindCommands(commands: readonly HostCommandInput[]): HostDestination[] {
  let normalizedCommands: HostDestination[] = [],
    seenIds: Set<string> = new Set();
  for (let command of commands)
    if (
      !(
        typeof command?.id != "string" ||
        !EXPORT_VARIANT_ID_PATTERN.test(command.id) ||
        seenIds.has(command.id)
      ) &&
      (seenIds.add(command.id),
      normalizedCommands.push(
        command.disabled === true
          ? {
              id: command.id,
              disabled: true,
            }
          : {
              id: command.id,
            },
      ),
      normalizedCommands.length === MAX_EXPORT_VARIANTS)
    )
      break;
  return normalizedCommands;
}
function normalizeHostCanvasCommands(commands: readonly HostCommandInput[]): HostDestination[] {
  let normalizedCommands: HostDestination[] = [],
    seenIds: Set<string> = new Set();
  for (let command of commands)
    if (
      !(
        typeof command.id != "string" ||
        !DESTINATION_ID_PATTERN.test(command.id) ||
        seenIds.has(command.id)
      ) &&
      (seenIds.add(command.id),
      normalizedCommands.push(
        command.disabled === true
          ? {
              id: command.id,
              disabled: true,
            }
          : {
              id: command.id,
            },
      ),
      normalizedCommands.length === MAX_DESTINATIONS)
    )
      break;
  return normalizedCommands;
}
function normalizeHostSelectionPaths(paths?: unknown): string[] {
  return Array.isArray(paths) &&
    paths.length <= 8 &&
    paths.every((path: unknown): path is string => typeof path == "string")
    ? paths
    : [];
}
function createFrameHostBridge(bridgeOptions: HostFrameOptions): HostFrameBridge {
  let parentWindow: Window | null = bridgeOptions.parentWindow,
    // MineDesign: trustParent (from __FRAME_PREAMBLE) trusts window.parent itself instead of an origin list.
    // The desktop parent page is file:// (opaque origin "null", which postMessage cannot target), so replies go to "*".
    trustParent: boolean = bridgeOptions.trustParent === true,
    replyOrigin: string | null = null,
    hostShowsRows = false,
    hostFeatures: Set<string> = new Set(),
    canOpenFind: boolean | undefined = false,
    openFindHandler: (() => void) | null = null,
    saveState: HostSaveReport | null = null,
    exportFormats: HostExport[] | null = null,
    destinations: HostDestination[] | null = null,
    foot: { footInset?: number; ground?: string } | null = null,
    leaveWorkHolds = 0,
    snapshot: HostSnapshot | null = null,
    serializedSnapshot: string | undefined,
    saveNowHandler: (() => void) | null = null,
    destinationHandler: ((id: string) => void) | null = null,
    exportHandler: HostExportHandler | null | undefined = null,
    chromeListeners: Set<() => void> = new Set(),
    showsSave: () => boolean = (): boolean => hostShowsRows && snapshot?.saved !== undefined,
    showsReadOnly: () => boolean = (): boolean =>
      hostShowsRows && hostFeatures.has("readonly") && snapshot?.saved === "readonly",
    showsClaudeTips: () => boolean = (): boolean => hostShowsRows && hostFeatures.has("claude_tips"),
    handlesRetry: () => boolean = (): boolean =>
      showsSave() &&
      saveNowHandler !== null &&
      snapshot?.actions?.some(
        (action: { id: string }) => action.id === hostSaveActionId,
      ) === true,
    chromeStateKey: () => string = (): string =>
      String(showsSave()) +
      String(handlesRetry()) +
      String(showsReadOnly()) +
      String(showsClaudeTips()),
    lastChromeStateKey: string = chromeStateKey(),
    notifyChromeListeners: () => void = (): void => {
      let nextChromeStateKey: string = chromeStateKey();
      if (nextChromeStateKey !== lastChromeStateKey) {
        lastChromeStateKey = nextChromeStateKey;
        for (let listener of chromeListeners)
          try {
            listener();
          } catch {}
      }
    },
    buildSnapshot: () => HostSnapshot | null = (): HostSnapshot | null => {
      if (
        saveState === null &&
        exportFormats === null &&
        destinations === null &&
        foot === null &&
        leaveWorkHolds === 0
      )
        return null;
      let state: HostSnapshot = {
        v: 1,
      };
      saveState !== null &&
        ((state.saved = saveState.saved),
        (state.actions = saveState.saveNow
          ? [
              {
                id: hostSaveActionId,
              },
            ]
          : []));
      leaveWorkHolds > 0 && (state.leaveLosesWork = true);
      let exports: HostExport[] =
          exportFormats?.filter(
            (format: HostExport) => format.handoff !== true,
          ) ?? [],
        handoffs: HostExport[] =
          exportFormats
            ?.filter((format: HostExport) => format.handoff === true)
            .map(
              ({ handoff: _handoff, ...props }: HostExport): HostExport => props,
            ) ?? [];
      exports.length > 0 && (state.exports = exports);
      handoffs.length > 0 && (state.handoffs = handoffs);
      destinations !== null && (state.destinations = destinations);
      foot?.footInset !== undefined && (state.footInset = foot.footInset);
      foot?.ground !== undefined && (state.ground = foot.ground);
      return state;
    },
    refreshSnapshot: () => void = (): void => {
      let baseSnapshot: HostSnapshot | null = buildSnapshot(),
        snapshotWithDefaults: HostSnapshot = baseSnapshot ?? {
          v: 1,
        },
        nextSnapshot: HostSnapshot | null = canOpenFind
          ? {
              ...snapshotWithDefaults,
              actions: [
                ...(snapshotWithDefaults.actions ?? []),
                {
                  id: hostFindActionId,
                },
              ],
            }
          : baseSnapshot,
        nextSerializedSnapshot = JSON.stringify(nextSnapshot);
      nextSerializedSnapshot !== serializedSnapshot &&
        ((snapshot = nextSnapshot),
        (serializedSnapshot = nextSerializedSnapshot),
        replyOrigin !== null && postSnapshot(nextSnapshot, replyOrigin),
        notifyChromeListeners());
    },
    canExport: (format: string, variantId?: string) => boolean = (format?: string, variantId?: string): boolean => {
      let exportFormat: HostExport | undefined = [
        ...(snapshot?.exports ?? []),
        ...(snapshot?.handoffs ?? []),
      ].find(
        (entry: HostExport) =>
          entry.format === format && entry.disabled !== true,
      );
      return exportFormat === undefined
        ? false
        : variantId === undefined ||
            exportFormat.variants?.some(
              (variant: HostDestination) =>
                variant.id === variantId && variant.disabled !== true,
            ) === true;
    },
    postSnapshot: (snapshotToPost: HostSnapshot | null, targetOrigin: string) => void = (snapshotToPost: HostSnapshot | null, targetOrigin: string): void => {
      try {
        parentWindow?.postMessage(
          {
            __frame_chrome_report: true,
            snapshot: snapshotToPost,
          },
          targetOrigin,
        );
      } catch {}
    },
    handleHostMessage: (event: MessageEvent) => void = (event: MessageEvent): void => {
      if (
        parentWindow === null ||
        event.source !== parentWindow ||
        (!trustParent && !isAllowedHostOrigin(event.origin, bridgeOptions.origins))
      )
        return;
      let data: HostIncomingData = event.data,
        isHandshake = data?.__frame_chrome_poke === true,
        isCommand = data?.__frame_chrome_cmd === true;
      if (!(!isHandshake && !isCommand)) {
        replyOrigin = trustParent ? "*" : event.origin;
        data?.rows !== false && (hostShowsRows = true);
        isHandshake &&
          (hostFeatures = new Set(normalizeHostSelectionPaths(data?.words)));
        isHandshake && snapshot !== null && postSnapshot(snapshot, replyOrigin);
        notifyChromeListeners();
        if (
          isCommand &&
          data?.cmd === "action" &&
          data.id === hostFindActionId &&
          snapshot?.actions?.some(
            (action: { id: string }) =>
              action.id === hostFindActionId,
          )
        )
          try {
            openFindHandler?.();
          } catch (error) {
            typeof reportError == "function"
              ? reportError(error)
              : console.error(error);
          }
        if (
          isCommand &&
          data?.cmd === "action" &&
          data.id === hostSaveActionId &&
          snapshot?.actions?.some(
            (action: { id: string }) => action.id === hostSaveActionId,
          )
        )
          try {
            saveNowHandler?.();
          } catch (error) {
            typeof reportError == "function"
              ? reportError(error)
              : console.error(error);
          }
        if (isCommand && data?.cmd === "action" && typeof data.id == "string") {
          let destination: HostDestination | undefined = snapshot?.destinations?.find(
            (entry: HostDestination) => entry.id === data.id,
          );
          if (destination !== undefined && destination.disabled !== true)
            try {
              destinationHandler?.(data.id);
            } catch (error) {
              typeof reportError == "function"
                ? reportError(error)
                : console.error(error);
            }
        }
        if (isCommand && data?.cmd === "export") {
          let {
            format: format,
            request: requestId,
            interactive: interactive,
            variant: variant,
            bundle: bundle,
            windowMs: windowMs,
            sender: sender,
          }: HostIncomingData = data;
          if (
            typeof format == "string" &&
            EXPORT_FORMAT_PATTERN.test(format) &&
            (variant === undefined ||
              (typeof variant == "string" &&
                EXPORT_VARIANT_ID_PATTERN.test(variant))) &&
            canExport(format, variant) &&
            typeof requestId == "string" &&
            EXPORT_REQUEST_ID_PATTERN.test(requestId)
          )
            try {
              exportHandler?.(
                format,
                requestId,
                interactive === true,
                variant,
                interactive === true && bundle === true,
                normalizeExportWindowMs(windowMs),
                interactive !== true &&
                  (sender === "viewer" || sender === "claude")
                  ? sender
                  : undefined,
              );
            } catch (error) {
              typeof reportError == "function"
                ? reportError(error)
                : console.error(error);
            }
        }
      }
    };
  if (parentWindow !== null) {
    bridgeOptions.ownWindow.addEventListener("message", handleHostMessage);
    for (let origin of (trustParent ? ["*"] : bridgeOptions.origins))
      if (!origin.endsWith(":*"))
        try {
          parentWindow.postMessage(
            {
              __frame_chrome_hello: true,
            },
            origin,
          );
        } catch {}
  }
  return {
    report(status: string | null | undefined, canSaveNow = false) {
      parentWindow !== null &&
        ((saveState =
          status === null
            ? null
            : {
                saved: status,
                saveNow: canSaveNow,
              }),
        refreshSnapshot());
    },
    setSaveNowHandler(handler: (() => void) | null) {
      saveNowHandler = handler;
      notifyChromeListeners();
    },
    setDestinations(entries: readonly HostDestination[] | null) {
      if (parentWindow === null) return;
      let normalizedDestinations: HostDestination[] =
        entries === null ? [] : normalizeHostCanvasCommands(entries);
      destinations = normalizedDestinations.length === 0 ? null : normalizedDestinations;
      refreshSnapshot();
    },
    setDestinationHandler(handler: ((id: string) => void) | null) {
      destinationHandler = handler;
    },
    setFoot(layout: { inset?: number; ground?: string } | null) {
      if (parentWindow === null) return;
      let normalizedFoot: { footInset?: number; ground?: string } = {};
      layout !== null &&
        typeof layout.inset == "number" &&
        Number.isFinite(layout.inset) &&
        (normalizedFoot.footInset = Math.min(
          Math.max(0, Math.round(layout.inset)),
          MAX_FOOT_INSET,
        ));
      let ground: string | null =
        typeof layout?.ground == "string"
          ? layout.ground.toLowerCase()
          : null;
      ground !== null &&
        FOOT_GROUND_PATTERN.test(ground) &&
        (normalizedFoot.ground = ground);
      foot =
        normalizedFoot.footInset === undefined && normalizedFoot.ground === undefined
          ? null
          : normalizedFoot;
      refreshSnapshot();
    },
    setExports(formats: readonly HostExport[] | null | undefined) {
      if (parentWindow === null) return;
      let normalizedFormats: HostExport[] =
        // 调用方可能传 undefined，保持原有 normalize 行为。
        formats === null ? [] : normalizeHostExports(formats as readonly HostExport[]);
      exportFormats = normalizedFormats.length === 0 ? null : normalizedFormats;
      refreshSnapshot();
    },
    setExportHandler(handler: HostExportHandler | null | undefined) {
      exportHandler = handler;
    },
    setFind(enabled: boolean | undefined, handler: (() => void) | null) {
      openFindHandler = handler;
      !(parentWindow === null || canOpenFind === enabled) &&
        ((canOpenFind = enabled), refreshSnapshot());
    },
    declineExport(requestId: string | undefined, cancelled = false) {
      if (
        !(
          parentWindow === null ||
          replyOrigin === null ||
          // 保持原行为：undefined 会由正则转成字符串再测试。
          !EXPORT_REQUEST_ID_PATTERN.test(requestId as string)
        )
      )
        try {
          parentWindow.postMessage(
            {
              __frame_chrome_decline: true,
              request: requestId,
              ...(cancelled && {
                cancelled: cancelled,
              }),
            },
            replyOrigin,
          );
        } catch {}
    },
    holdLeaveLosesWork(): () => void {
      if (parentWindow === null) return () => {};
      let released = false;
      leaveWorkHolds += 1;
      refreshSnapshot();
      return () => {
        released || ((released = true), (leaveWorkHolds -= 1), refreshSnapshot());
      };
    },
    witnessed: (): boolean => hostShowsRows,
    hostDrawsSave: showsSave,
    hostDrawsReadOnly: showsReadOnly,
    hostDrawsClaudeTips: showsClaudeTips,
    hostTakesRetry: handlesRetry,
    subscribeHostDrawsSave(listener: () => void): () => void {
      chromeListeners.add(listener);
      return () => {
        chromeListeners.delete(listener);
      };
    },
    dispose() {
      parentWindow !== null &&
        bridgeOptions.ownWindow.removeEventListener("message", handleHostMessage);
      chromeListeners.clear();
    },
  };
}
function isTrustedHostOrigin(origin: string) {
  return isAllowedHostOrigin(origin, allowedFrameHostOrigins);
}
function postToFrameHost(
  message?: unknown,
  ownWindow: FrameHostOwnWindow = window,
  allowedOrigins: readonly string[] = allowedFrameHostOrigins,
) {
  if (ownWindow.parent === ownWindow) return;
  let ancestorOrigin = ownWindow.location.ancestorOrigins?.[0];
  for (let origin of (ancestorOrigin !== undefined &&
  isAllowedHostOrigin(ancestorOrigin, allowedOrigins)
    ? [ancestorOrigin]
    : allowedOrigins))
    if (!origin.endsWith(":*"))
      try {
        ownWindow.parent.postMessage(message, origin);
      } catch {}
}
function getFrameHostBridge(): HostFrameBridge {
  if (cachedFrameHostBridge === null) {
    let hasParentFrame =
      typeof window == "object" && (window).parent !== window;
    cachedFrameHostBridge = createFrameHostBridge({
      ownWindow: window,
      parentWindow: hasParentFrame ? (window).parent : null,
      origins: allowedFrameHostOrigins,
      // MineDesign: set by packages/design/src/editor before the runtime starts (docs/design/canvas §5).
      // 运行时保证：宿主会在 window 上注入 __FRAME_PREAMBLE。
      trustParent: (window as ProtocolGlobal).__FRAME_PREAMBLE?.trustParent === true,
    });
  }
  return cachedFrameHostBridge;
}
function reportFrameSaveState(status?: string | null | undefined, canSaveNow?: boolean | undefined) {
  getFrameHostBridge().report(status, canSaveNow);
}
function setFrameExports(formats?: readonly HostExport[] | null): void {
  getFrameHostBridge().setExports(formats);
}
function setFrameExportHandler(handler?: HostExportHandler | null) {
  getFrameHostBridge().setExportHandler(handler);
}
function declineFrameExport(requestId: string, cancelled?: boolean | undefined) {
  getFrameHostBridge().declineExport(requestId, cancelled);
}
function useFrameSaveState(status?: string | null, onSaveNow?: (() => void) | undefined) {
  let lastWasError: { current: boolean } = (0, React.useRef)(false),
    isRetrying: boolean = status === "loading" && lastWasError.current;
  status !== "loading" && (lastWasError.current = status === "error");
  let hostStatus =
      status === null ? null : isRetrying ? "saving" : hostSaveStatus(status),
    canSaveNow =
      onSaveNow !== undefined && (status === "error" || status === "dirty"),
    onSaveNowRef: { current: (() => void) | undefined } = (0, React.useRef)(onSaveNow);
  onSaveNowRef.current = onSaveNow;
  (0, React.useEffect)(() => {
    reportFrameSaveState(hostStatus, canSaveNow);
  }, [hostStatus, canSaveNow]);
  (0, React.useEffect)(
    () => (
      getFrameHostBridge().setSaveNowHandler(
        (): void => onSaveNowRef.current?.(),
      ),
      () => {
        getFrameHostBridge().setSaveNowHandler(null);
        reportFrameSaveState(null);
      }
    ),
    [],
  );
}
function useFrameFind(enabled?: boolean, onOpenFind?: () => void) {
  let onOpenFindRef: { current: (() => void) | undefined } = (0, React.useRef)(onOpenFind);
  onOpenFindRef.current = onOpenFind;
  (0, React.useEffect)(
    (): (() => void) => (
      // 运行时保证：setFind 回调登记后才会被宿主调用，此时 current 已赋值。
      getFrameHostBridge().setFind(enabled, (): void => onOpenFindRef.current!()),
      (): void => getFrameHostBridge().setFind(false, null)
    ),
    [enabled],
  );
}
function hostDrawsSave(): boolean {
  return getFrameHostBridge().hostDrawsSave();
}
function hostDrawsReadOnly(): boolean {
  return getFrameHostBridge().hostDrawsReadOnly();
}
function useHostDrawsClaudeTips(): boolean {
  return (0, React.useSyncExternalStore)(
    subscribeHostChrome,
    (): boolean => getFrameHostBridge().hostDrawsClaudeTips(),
    () => false,
  );
}
function hostHandlesRetry(): boolean {
  return getFrameHostBridge().hostTakesRetry();
}
function subscribeHostChrome(listener: () => void): () => void {
  return getFrameHostBridge().subscribeHostDrawsSave(listener);
}
export {
  allowedFrameHostOrigins,
  createFrameHostBridge,
  cachedFrameHostBridge as createFrameHostBridgeValue,
  declineFrameExport,
  getFrameHostBridge,
  getHostOrigins,
  hostDrawsReadOnly,
  hostDrawsSave,
  hostHandlesRetry,
  hostSaveStatus,
  isAllowedHostOrigin,
  isTrustedHostOrigin,
  normalizeHostCanvasCommands,
  normalizeHostExports,
  normalizeHostFindCommands,
  normalizeHostSelectionPaths,
  PanelValue,
  DEFAULT_HOST_ORIGINS as PlatformFrameHostBridgeItems,
  PopoverValue,
  postToFrameHost,
  reactPlatformFrameHostBridge,
  reportFrameSaveState,
  setFrameExportHandler,
  setFrameExports,
  subscribeHostChrome,
  useFrameFind,
  useFrameSaveState,
  useHostDrawsClaudeTips,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 命名空间，并在启动时读取 window 宿主来源、初始化 CDS 索引）
export function installPlatformFrameHostBridge(): () => void {
  return () => {
    // MineDesign: no host frame is trusted by default; the editor talks to MineDesign through its own shim
    // (packages/design/src/editor). A page that needs this bridge declares origins in __FRAME_PREAMBLE,
    // or trustParent: the design editor does, so MineDesign can drive whole-design export (createFrameHostBridge).
    DEFAULT_HOST_ORIGINS = [];
    allowedFrameHostOrigins = (() => {
      try {
        return typeof window == "object"
          ? getHostOrigins(window)
          : DEFAULT_HOST_ORIGINS;
      } catch {
        return DEFAULT_HOST_ORIGINS;
      }
    })();
    cachedFrameHostBridge = null;
    reactPlatformFrameHostBridge = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
  };
}
