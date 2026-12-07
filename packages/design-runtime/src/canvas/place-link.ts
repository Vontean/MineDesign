/** Restored application module; prepare first, initialize in original order. */
import { getDocumentStashKey } from "../platform/document-stash";
import { isTrustedHostOrigin, postToFrameHost } from "../platform/frame-host-bridge";

/** 上报给宿主的当前锚点消息。 */
export interface PlaceLinkMessage {
  type: "current_anchor";
  fragment: string;
}
/** 位置链接上报器可替换的依赖。 */
export interface PlaceLinkReporterOptions {
  post?: (message: PlaceLinkMessage) => void;
  enabled?: boolean;
  scope?: string;
  store?: Storage | null;
}
/** 位置链接上报器：报告、应答宿主询问与停止。 */
export interface PlaceLinkReporter {
  report(fragment: string): void;
  answer(fragment: string): void;
  stop(): void;
}
/** 分类结果：当前片段与它相对本页历史的位置。 */
export interface PlaceLinkClassification {
  place: string;
  why: "here" | "known" | "new";
}

var defaultPlaceLinkReportingEnabled: boolean;
var placeLinkReportDebounceMs: number;
var placeLinkReportRetryDelays: number[];
var placeFragmentPattern: RegExp;
var reservedPlaceFragments: Set<string>;
var getPlaceLinkStorage: () => Storage | null;
var placeLinkStorageFields: string[];
var schedulePlaceLinkReport: (task: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
var cancelPlaceLinkReport: (timerId: ReturnType<typeof setTimeout>) => void;
var placeLinkReportingEnabled: boolean;
function isValidPlaceFragment(fragment?: unknown): fragment is string {
  return (
    typeof fragment == "string" &&
    placeFragmentPattern.test(fragment) &&
    !fragment.startsWith("comment-") &&
    !reservedPlaceFragments.has(fragment)
  );
}
function placeLinkStorageKey(scope: string = ""): string {
  let pathname: string =
    typeof location === "undefined" ? "/" : location.pathname;
  return (
    "place-link/" +
    getDocumentStashKey(pathname).slice(
      getDocumentStashKey("").length,
    ) +
    (scope ? "/" + scope : "")
  );
}
function readPlaceLinkHistory(scope?: string, storage?: Storage | null): string[] {
  try {
    return (storage?.getItem(placeLinkStorageKey(scope)) ?? "").split("|");
  } catch {
    return [];
  }
}
function rememberPlaceLink(
  field: string,
  fragment: string,
  scope?: string,
  storage: Storage | null = getPlaceLinkStorage(),
): void {
  let storedFields = readPlaceLinkHistory(scope, storage),
    isNewLink: boolean = field === "link" && storedFields[0] !== fragment;
  try {
    storage?.setItem(
      placeLinkStorageKey(scope),
      placeLinkStorageFields
        .map(
          (fieldName: string, fieldIndex: number): string =>
            fieldName === field
              ? fragment
              : isNewLink && fieldName === "goto"
                ? ""
                : (storedFields[fieldIndex] ?? ""),
        )
        .join("|"),
    );
  } catch {}
}
function classifyPlaceLink(
  scope?: string,
  hash: string = typeof location === "undefined" ? "" : location.hash,
  storage: Storage | null = getPlaceLinkStorage(),
): PlaceLinkClassification | null {
  let fragment: string = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!isValidPlaceFragment(fragment)) return null;
  let [linkFragment, gotoFragment, sentFragment, atFragment] = readPlaceLinkHistory(
    scope,
    storage,
  );
  return {
    place: fragment,
    why:
      fragment === atFragment
        ? "here"
        : [linkFragment, gotoFragment, sentFragment].includes(fragment)
          ? "known"
          : "new",
  };
}
function createPlaceLinkReporter(reporterOptions: PlaceLinkReporterOptions = {}): PlaceLinkReporter {
  let postMessage: (message: PlaceLinkMessage) => void = reporterOptions.post ?? postToFrameHost,
    isEnabled: boolean = reporterOptions.enabled ?? placeLinkReportingEnabled,
    getStorage: () => Storage | null = (): Storage | null =>
      reporterOptions.store === undefined ? getPlaceLinkStorage() : reporterOptions.store,
    lastSentFragment: string | null = null,
    debounceTimer: ReturnType<typeof setTimeout> | null = null,
    retryTimers: ReturnType<typeof setTimeout>[] = [],
    cancelDebounce: () => void = (): void => {
      debounceTimer !== null && cancelPlaceLinkReport(debounceTimer);
      debounceTimer = null;
    },
    sendFragment: (fragment: string) => void = (fragment: string): void => {
      let isFirstSend: boolean = lastSentFragment === null;
      lastSentFragment = fragment;
      rememberPlaceLink("sent", fragment, reporterOptions.scope, getStorage());
      postMessage({
        type: "current_anchor",
        fragment: fragment,
      });
      isFirstSend &&
        (retryTimers = placeLinkReportRetryDelays.map(
          (retryDelay: number): ReturnType<typeof setTimeout> =>
            schedulePlaceLinkReport(
              (): unknown =>
                lastSentFragment !== null &&
                postMessage({
                  type: "current_anchor",
                  fragment: lastSentFragment,
                }),
              retryDelay,
            ),
        ));
    };
  return {
    report(fragment: string): void {
      !isEnabled ||
        !isValidPlaceFragment(fragment) ||
        (rememberPlaceLink("at", fragment, reporterOptions.scope, getStorage()),
        cancelDebounce(),
        (debounceTimer = schedulePlaceLinkReport((): void => {
          debounceTimer = null;
          fragment !== lastSentFragment && sendFragment(fragment);
        }, placeLinkReportDebounceMs)));
    },
    answer(fragment: string): void {
      !isEnabled ||
        !isValidPlaceFragment(fragment) ||
        (rememberPlaceLink("at", fragment, reporterOptions.scope, getStorage()),
        cancelDebounce(),
        sendFragment(fragment));
    },
    stop(): void {
      cancelDebounce();
      retryTimers.forEach(cancelPlaceLinkReport);
    },
  };
}
function parseGotoAnchorMessage(
  event: MessageEvent,
  parentWindow: Window | null,
  allowedOrigin: (origin: string) => boolean,
): string | null {
  if (
    parentWindow === null ||
    event.source !== parentWindow ||
    !allowedOrigin(event.origin)
  )
    return null;
  let data: { type?: unknown; fragment?: unknown } | null = event.data;
  return data !== null &&
    typeof data == "object" &&
    data.type === "goto_anchor" &&
    isValidPlaceFragment(data.fragment)
    ? data.fragment
    : null;
}
function observeGotoAnchorMessages(
  onGoto: (fragment: string) => void,
  targetWindow: Window = window,
): () => void {
  if (targetWindow.parent === targetWindow) return (): void => {};
  let handleMessage: (messageEvent: MessageEvent) => void = (messageEvent: MessageEvent): void => {
    if (
      messageEvent.source !== targetWindow.parent ||
      !isTrustedHostOrigin(messageEvent.origin)
    )
      return;
    let gotoFragment: string | null = parseGotoAnchorMessage(
      messageEvent,
      targetWindow.parent,
      isTrustedHostOrigin,
    );
    gotoFragment !== null && onGoto(gotoFragment);
  };
  targetWindow.addEventListener("message", handleMessage);
  return (): void => targetWindow.removeEventListener("message", handleMessage);
}
export {
  cancelPlaceLinkReport,
  classifyPlaceLink,
  createPlaceLinkReporter,
  defaultPlaceLinkReportingEnabled,
  getPlaceLinkStorage,
  isValidPlaceFragment,
  observeGotoAnchorMessages,
  parseGotoAnchorMessage,
  placeFragmentPattern,
  placeLinkReportDebounceMs,
  placeLinkReportingEnabled,
  placeLinkReportRetryDelays,
  placeLinkStorageFields,
  placeLinkStorageKey,
  readPlaceLinkHistory,
  rememberPlaceLink,
  reservedPlaceFragments,
  schedulePlaceLinkReport,
};
export function installCanvasPlaceLink(): () => void {
  return () => {
    defaultPlaceLinkReportingEnabled = true;
    placeLinkReportDebounceMs = 250;
    placeLinkReportRetryDelays = [1500, 6e3];
    placeFragmentPattern = /^[A-Za-z0-9._~-]{1,128}$/;
    reservedPlaceFragments = new Set([
      "sidebar",
      "settings",
      "customize",
      "upgrade",
      "downloads",
    ]);
    getPlaceLinkStorage = (): Storage | null => {
      try {
        return sessionStorage;
      } catch {
        return null;
      }
    };
    placeLinkStorageFields = ["link", "goto", "sent", "at"];
    schedulePlaceLinkReport = (task: () => void, delayMs: number): ReturnType<typeof setTimeout> =>
      setTimeout(task, delayMs);
    cancelPlaceLinkReport = (timerId: ReturnType<typeof setTimeout>): void => clearTimeout(timerId);
    placeLinkReportingEnabled = defaultPlaceLinkReportingEnabled;
  };
}
