import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { ComponentsSkeletonAssignValue } from "@minedesign/cds/components/skeleton";
import { Spinner } from "@minedesign/cds/components/spinner";
import { TextLink } from "@minedesign/cds/components/text-link";
import { defaultClearMs as announcerClearMs } from "../accessibility/announcer";
import { joinClassNames } from "./overlay-state";
import { jsxForDocumentLoadGate, reactForDocumentLoadGate } from "../session-strip/reveal";

/** 文档加载状态：live 表示已就绪。 */
type ChromeLoadState = "loading" | "failed" | "live";

/** 文档加载门控需要的最小文档接口。 */
interface LoadableDocument {
  loadState?(): string;
  subscribeLoad?(listener: () => void): () => void;
  save?(): void;
}

interface DocumentLoadGateProps {
  doc: LoadableDocument;
  skeleton?: React.ReactNode;
  skeletonFlush?: boolean;
  children?: React.ReactNode;
}

const ChromeLoadingLabel = (): string => uiMessage("inspector.loading.theLatestContentFailedTo");
const ChromeLoadingDelayMs = 100;
function ChromeSkeleton({ className: className }: { className?: string }) {
  useUiLocale();
  return (
    <span aria-hidden={"true"} className={"contents"}>
      <ComponentsSkeletonAssignValue
        className={joinClassNames("block", className)}
      />
    </span>
  );
}
function ChromeTextSkeleton({ chars = 12 }: { chars?: number }) {
  useUiLocale();
  return (
    <span aria-hidden={"true"} className={"contents"}>
      <ComponentsSkeletonAssignValue
        width={String(chars) + "ch"}
        className={"inline-block align-baseline"}
      />
    </span>
  );
}
function ChromeLoadingSpinner({ className: className }: { className?: string }) {
  useUiLocale();
  return (
    <span className={joinClassNames("inline-flex", className)}>
      <Spinner label={uiMessage("inspector.loading.loading")} />
    </span>
  );
}
function DocumentLoadGate({
  doc: doc,
  skeleton: skeleton,
  skeletonFlush: skeletonFlush,
  children: children,
}: DocumentLoadGateProps) {
  useUiLocale();
  let readLoadState = (): ChromeLoadState => {
      let state =
        typeof doc.loadState == "function" ? doc.loadState() : "live";
      return state === "loading" || state === "failed" ? state : "live";
    },
    [loadState, setLoadState]: [ChromeLoadState, (next: ChromeLoadState) => void] = (0,
    reactForDocumentLoadGate.useState)(readLoadState),
    [statusMessage, setStatusMessage]: [string, (next: string) => void] = (0,
    reactForDocumentLoadGate.useState)(""),
    retryLinkRef: { current: HTMLAnchorElement | null } = (0, reactForDocumentLoadGate.useRef)(null),
    hadRetryFocusRef: { current: boolean } = (0, reactForDocumentLoadGate.useRef)(false),
    shouldAnnounceRef: { current: boolean } = (0, reactForDocumentLoadGate.useRef)(true);
  (0, reactForDocumentLoadGate.useEffect)(
    () => (
      (hadRetryFocusRef.current = false),
      (shouldAnnounceRef.current = true),
      setLoadState(readLoadState()),
      doc.subscribeLoad?.(() => {
        let nextState = readLoadState();
        nextState === "loading" &&
          retryLinkRef.current !== null &&
          (hadRetryFocusRef.current =
            document.activeElement === retryLinkRef.current);
        setLoadState(nextState);
      })
    ),
    [doc],
  );
  (0, reactForDocumentLoadGate.useEffect)(() => {
    if (loadState !== "failed") {
      loadState === "live" && ((hadRetryFocusRef.current = false), (shouldAnnounceRef.current = true));
      setStatusMessage("");
      return;
    }
    let activeElement = document.activeElement,
      isFocusLost =
        document.hasFocus() &&
        (activeElement === null ||
          activeElement === document.body ||
          activeElement === document.documentElement);
    hadRetryFocusRef.current &&
      isFocusLost &&
      retryLinkRef.current?.focus({
        preventScroll: true,
      });
    if (!shouldAnnounceRef.current) return;
    let announceTimer = setTimeout(() => {
        shouldAnnounceRef.current = false;
        setStatusMessage(ChromeLoadingLabel());
      }, ChromeLoadingDelayMs),
      clearTimer = setTimeout(
        (): void => setStatusMessage(""),
        ChromeLoadingDelayMs + announcerClearMs,
      );
    return () => {
      clearTimeout(announceTimer);
      clearTimeout(clearTimer);
    };
  }, [loadState]);
  return loadState === "live" ? (
    <jsxForDocumentLoadGate.Fragment>
      {children}
    </jsxForDocumentLoadGate.Fragment>
  ) : (
    <div
      className={joinClassNames(
        "mc-loadgate relative h-full min-h-40 w-full",
        !(skeletonFlush && skeleton != null) &&
          "pt-[var(--tb-overlay-h,0px)]",
      )}
      aria-busy={loadState === "loading"}
    >
      {skeleton ?? (<ChromeSkeleton className={"m-6 h-48 rounded-lg"} />)}
      <span
        className={"sr-only"}
        role={"status"}
        aria-live={"polite"}
        aria-atomic={"true"}
        data-kit={"load-status"}
      >
        {statusMessage}
      </span>
      <div
        className={
          "pointer-events-none absolute inset-x-0 top-[calc(var(--tb-overlay-h,0px)+1rem)] flex justify-center"
        }
      >
        {loadState === "loading" ? (<ChromeLoadingSpinner />) : (<span
            className={
              "pointer-events-auto inline-flex items-center gap-2 rounded-md border border-border-line bg-panel px-3 py-1.5 text-xs text-fg-muted shadow-sm"
            }
          >
            {ChromeLoadingLabel()}
            <TextLink
              ref={retryLinkRef}
              onClick={() => {
                shouldAnnounceRef.current = true;
                doc.save?.();
              }}
            >
              {uiMessage("inspector.loading.retry")}
            </TextLink>
          </span>)}
      </div>
    </div>
  );
}
export {
  ChromeLoadingDelayMs,
  ChromeLoadingLabel,
  ChromeLoadingSpinner,
  ChromeSkeleton,
  ChromeTextSkeleton,
  DocumentLoadGate,
};
