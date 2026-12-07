import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { ToolbarSaveState } from "../../contracts/toolbar";
import { reactCanvasMeasurements } from "../../canvas/measurements";
import { Icon } from "@minedesign/cds/components/icon";
import { Tooltip } from "@minedesign/cds/tooltip/tooltip";
import { hostDrawsReadOnly, hostDrawsSave, hostHandlesRetry, subscribeHostChrome } from "../../platform/frame-host-bridge";

function ToolbarSaveStatus({ state: state }: { state: ToolbarSaveState }): React.JSX.Element {
  useUiLocale();
  if (state.status === "error" || state.status === "readonly")
    return <ToolbarSaveFailure state={state} />;
  let value = state.status === "saving",
    hasUnsavedChanges = state.status === "dirty";
  return (
    <span
      role={"status"}
      title={
        value ? (uiMessage("inspector.saveStatus.saving")) : (hasUnsavedChanges ? (uiMessage("inspector.saveStatus.editsAreHeldInThe")) : (uiMessage("inspector.saveStatus.everyChangeSavesAutomatically")))
      }
      className={
        "inline-flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-fg-muted"
      }
    >
      <span
        className={
          "h-1.5 w-1.5 shrink-0 rounded-full " +
          (value || hasUnsavedChanges ? "bg-fill-warning" : "bg-fill-success")
        }
      />
      <span className={"tb-status-text truncate"}>
        {value ? (uiMessage("inspector.saveStatus.saving")) : (hasUnsavedChanges ? (uiMessage("inspector.saveStatus.unsavedEdits")) : (uiMessage("inspector.saveStatus.savedAutomatically")))}
      </span>
    </span>
  );
}
/** 同步状态点的属性。 */
interface ToolbarSyncStatusProps {
  state: ToolbarSaveState;
  onRetry?: () => void;
  tipSide?: React.ComponentProps<typeof Tooltip>["side"];
}
function ToolbarSyncStatus({
  state: state,
  onRetry: onRetry,
  tipSide = "bottom",
}: ToolbarSyncStatusProps): React.JSX.Element | null {
  useUiLocale();
  let value: boolean = (0,
    reactCanvasMeasurements.useSyncExternalStore)(
      subscribeHostChrome,
      hostDrawsSave,
      () => false,
    ),
    hostRetryAvailable: boolean = (0,
    reactCanvasMeasurements.useSyncExternalStore)(
      subscribeHostChrome,
      hostHandlesRetry,
      () => false,
    ),
    [isFocused, setFocused]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = (0, reactCanvasMeasurements.useState)(
      false,
    ),
    [isHovered, setHovered]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = (0, reactCanvasMeasurements.useState)(
      false,
    ),
    [isRetrying, setRetrying]: [boolean, React.Dispatch<React.SetStateAction<boolean>>] = (0, reactCanvasMeasurements.useState)(
      false,
    ),
    status: string = state.status,
    isTransient: boolean =
      status === "saving" || status === "dirty" || status === "loading";
  isRetrying && !isTransient && status !== "error" && setRetrying(false);
  let isBusy: boolean = isFocused || isHovered || (isRetrying && isTransient);
  if (value && (status !== "error" || hostRetryAvailable) && !isBusy) return null;
  let syncState: string =
      status === "loading" || status === "cached"
        ? "loading"
        : status === "error"
          ? "error"
          : status === "dirty" || status === "saving"
            ? "pending"
            : "synced",
    isQuiet: boolean = syncState === "synced" && !isBusy,
    statusMessage: string =
      state.message ??
      (syncState === "pending"
        ? "Syncing\u2026"
        : syncState === "error"
          ? uiMessage("inspector.saveStatus.couldnTSyncClickTo")
          : uiMessage("inspector.saveStatus.allChangesSynced")),
    canRetry: boolean = status === "error" || status === "dirty";
  return (
    <Tooltip
      content={statusMessage}
      side={tipSide}
      align={"end"}
      multiline={true}
      hoverable={false}
      closeOnClick={false}
    >
      <button
        type={"button"}
        aria-disabled={canRetry ? undefined : true}
        onClick={() => {
          // 保持原实现：调用方在可重试时传入回调，缺失时与原来一样抛错。
          canRetry && (status === "error" && setRetrying(true), onRetry!());
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        aria-label={statusMessage}
        data-sync={syncState}
        data-quiet={isQuiet ? "" : undefined}
        data-testid={"sync-dot"}
        className={"tb-sync-dot"}
      >
        <span aria-hidden={"true"} className={"tb-sync-dot-mark"} />
      </button>
    </Tooltip>
  );
}
function ToolbarSaveFailure({ state: state }: { state: ToolbarSaveState }): React.JSX.Element | null {
  useUiLocale();
  let value: boolean = (0,
  reactCanvasMeasurements.useSyncExternalStore)(
    subscribeHostChrome,
    hostDrawsReadOnly,
    () => false,
  );
  if (state.status === "error") {
    let errorMessage: string = state.message ?? uiMessage("inspector.saveStatus.couldnTSave");
    return (
      <span
        role={"status"}
        title={errorMessage}
        className={
          "inline-flex max-w-80 shrink-0 items-center gap-1.5 truncate rounded-full bg-bad/10 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-bad"
        }
      >
        <span
          className={"h-1.5 w-1.5 shrink-0 rounded-full bg-fill-danger"}
        />
        <span className={"tb-status-text truncate"}>{errorMessage}</span>
      </span>
    );
  }
  return state.status === "readonly" ? (
    value ? null : (
      <span
        role={"status"}
        title={state.message ?? (uiMessage("inspector.saveStatus.readOnly"))}
        className={
          "tb-lock inline-flex shrink-0 items-center gap-1.5 px-1 text-body whitespace-nowrap text-fg-muted"
        }
      >
        <Icon name={"Lock"} size={"auto"} className={"shrink-0"} />
        <span className={"tb-lock-words truncate"}>{uiMessage("inspector.saveStatus.readOnly")}</span>
      </span>
    )
  ) : null;
}
export {
  ToolbarSaveFailure,
  ToolbarSaveStatus,
  ToolbarSyncStatus,
};
