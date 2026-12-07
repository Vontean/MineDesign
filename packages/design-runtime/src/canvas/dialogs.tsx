import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type { ChangeEvent, FocusEvent, KeyboardEvent, ReactElement, ReactNode } from "react";
import { Button } from "@minedesign/cds/button/button";
import { TextInput } from "@minedesign/cds/components/text-input";
import { ConfirmationDialog, DialogDialogRootTriggerPopupConfig } from "@minedesign/cds/dialog/dialog";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { DisabledReasonTooltip } from "@minedesign/cds/tooltip/tooltip";
import { load_react, load_react_jsx_runtime } from "../dependencies";
import { usePanelClose } from "../editor/chrome/panel-close";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";

interface ConfirmCanvasDialogOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}
interface PromptCanvasDialogOptions {
  title: string;
  message?: string;
  initialValue?: string;
  inputLabel?: string;
  placeholder?: string;
  maxLength?: number;
  confirmLabel?: string;
  cancelLabel?: string;
}
interface CanvasConfirmDialog {
  id: number;
  kind: "confirm";
  opts: ConfirmCanvasDialogOptions;
  resolve(result: boolean): void;
}
interface CanvasPromptDialog {
  id: number;
  kind: "prompt";
  opts: PromptCanvasDialogOptions;
  resolve(result: string | null): void;
}
type CanvasDialog = CanvasConfirmDialog | CanvasPromptDialog;
var react_M6: ModuleNamespace<typeof import("react")>;
var jsx_Af: ModuleNamespace<typeof import("react/jsx-runtime")>;
var activeCanvasDialog: CanvasDialog | null;
let nextCanvasDialogId: number = 1;
const canvasDialogSubscribers: Set<(dialog: CanvasDialog | null) => void> = new Set();
function publishCanvasDialog(): void {
  for (let subscriber of canvasDialogSubscribers)
    subscriber(activeCanvasDialog);
}
function rejectCanvasDialog(dialog: CanvasDialog): void {
  dialog.kind === "confirm" ? dialog.resolve(false) : dialog.resolve(null);
}
function openCanvasDialog(dialog: CanvasDialog): void {
  let previousDialog: CanvasDialog | null = activeCanvasDialog;
  activeCanvasDialog = dialog;
  previousDialog && rejectCanvasDialog(previousDialog);
  if (canvasDialogSubscribers.size === 0) {
    activeCanvasDialog = null;
    rejectCanvasDialog(dialog);
    return;
  }
  publishCanvasDialog();
}
function confirmCanvasAction(confirmOptions: ConfirmCanvasDialogOptions): Promise<boolean> {
  return new Promise((resolvePromise: (result: boolean) => void): void => {
    openCanvasDialog({
      id: nextCanvasDialogId++,
      kind: "confirm",
      opts: confirmOptions,
      resolve: resolvePromise,
    });
  });
}
function promptCanvasValue(promptOptions: PromptCanvasDialogOptions): Promise<string | null> {
  return new Promise((resolvePromise: (result: string | null) => void): void => {
    openCanvasDialog({
      id: nextCanvasDialogId++,
      kind: "prompt",
      opts: promptOptions,
      resolve: resolvePromise,
    });
  });
}
function dismissCanvasDialog(): void {
  let dialog: CanvasDialog | null = activeCanvasDialog;
  dialog &&
    ((activeCanvasDialog = null),
    rejectCanvasDialog(dialog),
    publishCanvasDialog());
}
function resolveCanvasDialog(dialog: CanvasDialog, result: unknown): void {
  activeCanvasDialog === dialog &&
    ((activeCanvasDialog = null),
    dialog.kind === "confirm"
      ? dialog.resolve(result === true)
      : dialog.resolve(typeof result == "string" ? result : null),
    publishCanvasDialog());
}
function dismissMatchingCanvasDialog(dialog: CanvasDialog): void {
  activeCanvasDialog === dialog && dismissCanvasDialog();
}
interface CanvasPromptDialogShellProps {
  title: ReactNode;
  onDismiss(): void;
  footer: ReactNode;
  children: ReactNode;
}
function CanvasPromptDialogShell({
  title: title,
  onDismiss: onDismiss,
  footer: footer,
  children: children,
}: CanvasPromptDialogShellProps): ReactElement {
  useUiLocale();
  return (
    <DialogDialogRootTriggerPopupConfig.Root
      open={true}
      onOpenChange={(isOpen: boolean): void => {
        isOpen || onDismiss();
      }}
    >
      <DialogDialogRootTriggerPopupConfig.Popup size={"sm"}>
        <DialogDialogRootTriggerPopupConfig.Header showClose={true}>
          {title}
        </DialogDialogRootTriggerPopupConfig.Header>
        <div className={"mt-3 text-sm"}>{children}</div>
        <DialogDialogRootTriggerPopupConfig.Footer align={"end"}>
          {footer}
        </DialogDialogRootTriggerPopupConfig.Footer>
      </DialogDialogRootTriggerPopupConfig.Popup>
    </DialogDialogRootTriggerPopupConfig.Root>
  );
}
function CanvasConfirmationDialog({ p: dialog }: { p: CanvasConfirmDialog }): ReactElement {
  useUiLocale();
  let { opts: dialogOptions }: { opts: ConfirmCanvasDialogOptions } = dialog,
    dismiss: () => void = (): void => dismissMatchingCanvasDialog(dialog);
  return (
    <ConfirmationDialog
      open={true}
      initialFocus={"cancel"}
      onOpenChange={(isOpen: boolean): void => {
        isOpen || dismiss();
      }}
      title={dialogOptions.title}
      description={dialogOptions.message}
      confirmLabel={dialogOptions.confirmLabel ?? (dialogOptions.danger ? (uiMessage("canvas.dialogs.delete")) : (uiMessage("canvas.dialogs.oK")))}
      cancelLabel={dialogOptions.cancelLabel ?? "Cancel"}
      confirmVariant={dialogOptions.danger ? "danger" : "primary"}
      size={"sm"}
      onConfirm={(): void => resolveCanvasDialog(dialog, true)}
    />
  );
}
function CanvasValuePromptDialog({ p: dialog }: { p: CanvasPromptDialog }): ReactElement {
  useUiLocale();
  let { opts: dialogOptions }: { opts: PromptCanvasDialogOptions } = dialog,
    [text, setText] = (0, react_M6.useState)(
      dialogOptions.initialValue ?? "",
    ),
    trimmedText: string = text.trim(),
    isEmpty: boolean = trimmedText.length === 0,
    confirm: () => void = (): void => {
      isEmpty || resolveCanvasDialog(dialog, trimmedText);
    },
    dismiss: () => void = (): void => dismissMatchingCanvasDialog(dialog);
  return (
    <CanvasPromptDialogShell
      title={dialogOptions.title}
      onDismiss={dismiss}
      footer={
        <jsx_Af.Fragment>
          <Button onClick={dismiss}>
            {dialogOptions.cancelLabel ?? (uiMessage("canvas.dialogs.cancel"))}
          </Button>
          <DisabledReasonTooltip
            wrapperClassName={"grid"}
            reason={isEmpty ? "Type something first" : undefined}
          >
            <Button
              variant={"primary"}
              disabled={isEmpty}
              data-testid={"mc-alert-confirm"}
              onClick={confirm}
            >
              {dialogOptions.confirmLabel ?? (uiMessage("canvas.dialogs.oK"))}
            </Button>
          </DisabledReasonTooltip>
        </jsx_Af.Fragment>
      }
    >
      {dialogOptions.message ? (<p className={"text-fg-secondary"}>{dialogOptions.message}</p>) : (null)}
      <TextInput
        className={dialogOptions.message ? "mt-2" : undefined}
        data-testid={"mc-alert-input"}
        aria-label={dialogOptions.inputLabel ?? (dialogOptions.title)}
        autoFocus={true}
        value={text}
        placeholder={dialogOptions.placeholder}
        maxLength={dialogOptions.maxLength}
        onChange={(changeEvent: ChangeEvent<HTMLInputElement>): void =>
          setText(changeEvent.currentTarget.value)
        }
        onFocus={(focusEvent: FocusEvent<HTMLInputElement>): void => focusEvent.currentTarget.select()}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
          event.key === "Enter" &&
            (event.nativeEvent.isComposing ||
              event.keyCode === 229 ||
              (event.preventDefault(), !event.repeat && confirm()));
        }}
      />
    </CanvasPromptDialogShell>
  );
}
function CanvasDialogHost(): ReactElement | null {
  useUiLocale();
  let [currentDialog, setCurrentDialog] = (0, react_M6.useState)(activeCanvasDialog);
  usePanelClose(
    currentDialog,
    (): boolean => activeCanvasDialog !== null,
  );
  (0, react_M6.useEffect)(
    (): (() => void) => (
      canvasDialogSubscribers.add(setCurrentDialog),
      (): void => {
        canvasDialogSubscribers.delete(setCurrentDialog);
        canvasDialogSubscribers.size === 0 && dismissCanvasDialog();
      }
    ),
    [],
  );
  return currentDialog
    ? currentDialog.kind === "confirm"
      ? (() => {
          const ConfirmComponent = CanvasConfirmationDialog;
          const confirmProps = {
            p: currentDialog,
          } as const;
          const confirmKey = currentDialog.id;
          return <ConfirmComponent key={confirmKey} {...confirmProps} />;
        })()
      : (() => {
          const PromptComponent = CanvasValuePromptDialog;
          const promptProps = {
            p: currentDialog,
          } as const;
          const promptKey = currentDialog.id;
          return <PromptComponent key={promptKey} {...promptProps} />;
        })()
    : null;
}
export {
  activeCanvasDialog,
  CanvasConfirmationDialog,
  CanvasDialogHost,
  canvasDialogSubscribers,
  CanvasPromptDialogShell,
  CanvasValuePromptDialog,
  confirmCanvasAction,
  dismissCanvasDialog,
  dismissMatchingCanvasDialog,
  jsx_Af,
  nextCanvasDialogId,
  openCanvasDialog,
  promptCanvasValue,
  publishCanvasDialog,
  react_M6,
  rejectCanvasDialog,
  resolveCanvasDialog,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installCanvasDialogs(): () => void {
  return () => {
    react_M6 = toModuleNamespace(load_react(), 1);
    initializeCdsIndex();
    jsx_Af = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    activeCanvasDialog = null;
  };
}
