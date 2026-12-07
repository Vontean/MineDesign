import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { Button } from "@minedesign/cds/button/button";
import { alertDialogParts as Dialog } from "@minedesign/cds/dialog/dialog";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

type ClipboardTrustDecision = "cancel" | "with-code" | "without-code";
interface ClipboardTrustRequest {
  id: number;
  n: number;
  settle(decision: ClipboardTrustDecision): void;
}
interface ClipboardTrustPasteRequest {
  p: ClipboardTrustRequest;
  open: boolean;
}
var reactClipboardTrustDialog: typeof import("react");
var jsxClipboardTrustDialog: typeof import("react/jsx-runtime");
const ClipboardTrustDialogTitleMessageKeepCodeConfig = {
  get title() { return uiMessage("inspector.trustDialog.pasteWithCode"); },
  message: (count: number): string =>
    count === 1
      ? uiMessage("inspector.trustDialog.onlyIfYouCopiedThis")
      : uiMessage("inspector.trustDialog.onlyIfYouCopiedThese"),
  keepCode: "Paste with code",
  dropCode: "Paste without code",
  dropped: (count: number): string =>
    count === 1 ? ", without its code" : ", without their code",
};
var ClipboardTrustDialogAlias: ClipboardTrustRequest | null;
let ClipboardTrustDialogConstant = 1;
const ClipboardTrustDialogSubscribers = new Set<(request: ClipboardTrustRequest | null) => void>();
const ClipboardTrustDialogHandler = (): void => {
  for (let subscriber of ClipboardTrustDialogSubscribers)
    subscriber(ClipboardTrustDialogAlias);
};
function askTrustForCodePaste(pasteCount: number, signal: AbortSignal): Promise<ClipboardTrustDecision> {
  return new Promise((resolve): void => {
    if (signal.aborted || ClipboardTrustDialogSubscribers.size === 0)
      return resolve("cancel");
    let cancelOnAbort = (): void => state.settle("cancel"),
      state: ClipboardTrustRequest = {
        id: ClipboardTrustDialogConstant++,
        n: pasteCount,
        settle: (decision: ClipboardTrustDecision): void => {
          signal.removeEventListener("abort", cancelOnAbort);
          ClipboardTrustDialogAlias === state &&
            ((ClipboardTrustDialogAlias = null),
            ClipboardTrustDialogHandler());
          resolve(decision);
        },
      };
    signal.addEventListener("abort", cancelOnAbort, {
      once: true,
    });
    let previousRequest = ClipboardTrustDialogAlias;
    ClipboardTrustDialogAlias = state;
    previousRequest?.settle("cancel");
    ClipboardTrustDialogHandler();
  });
}
function CodePasteTrustDialog(): import("react").ReactElement | null {
  useUiLocale();
  let [pasteRequest, setPasteRequest] = (0, reactClipboardTrustDialog.useState)(
    (): ClipboardTrustPasteRequest | null =>
      ClipboardTrustDialogAlias
        ? {
            p: ClipboardTrustDialogAlias,
            open: true,
          }
        : null,
  );
  (0, reactClipboardTrustDialog.useEffect)((): (() => void) | void => {
    let handleRequest = (incomingRequest: ClipboardTrustRequest | null): void =>
      setPasteRequest(
        (currentRequest): ClipboardTrustPasteRequest | null =>
          incomingRequest
            ? {
                p: incomingRequest,
                open: true,
              }
            : currentRequest && {
                ...currentRequest,
                open: false,
              },
      );
    ClipboardTrustDialogSubscribers.add(handleRequest);
    return (): void => {
      ClipboardTrustDialogSubscribers.delete(handleRequest);
      ClipboardTrustDialogSubscribers.size === 0 &&
        ClipboardTrustDialogAlias?.settle("cancel");
    };
  }, []);
  let initialFocusRef = (0, reactClipboardTrustDialog.useRef)<HTMLButtonElement>(null);
  if (!pasteRequest) return null;
  let { p: activeRequest, open: isDialogOpen } = pasteRequest;
  return (() => {
    const _Component = Dialog.Root;
    const _props = {
      open: isDialogOpen,
      onOpenChange: (isOpen: boolean): void => {
        isOpen || activeRequest.settle("cancel");
      },
      onOpenChangeComplete: (isOpen: boolean): void => {
        isOpen ||
          setPasteRequest(
            (currentRequest): ClipboardTrustPasteRequest | null =>
              currentRequest?.p === activeRequest ? null : currentRequest,
          );
      },
      children: (
        <Dialog.Popup
          size={"sm"}
          initialFocus={initialFocusRef}
          data-testid={"design-paste-code-dialog"}
        >
          <Dialog.Header
            description={ClipboardTrustDialogTitleMessageKeepCodeConfig.message(
              activeRequest.n,
            )}
          >
            {ClipboardTrustDialogTitleMessageKeepCodeConfig.title}
          </Dialog.Header>
          <Dialog.Footer>
            <Button
              ref={initialFocusRef}
              data-initial-focus={""}
              onClick={(): void => activeRequest.settle("without-code")}
            >
              {ClipboardTrustDialogTitleMessageKeepCodeConfig.dropCode}
            </Button>
            <Button
              variant={"primary"}
              onClick={(): void => activeRequest.settle("with-code")}
            >
              {ClipboardTrustDialogTitleMessageKeepCodeConfig.keepCode}
            </Button>
          </Dialog.Footer>
        </Dialog.Popup>
      ),
    } as const;
    const _key = activeRequest.id;
    return <_Component key={_key} {..._props} />;
  })();
}
export {
  askTrustForCodePaste,
  ClipboardTrustDialogAlias,
  ClipboardTrustDialogConstant,
  ClipboardTrustDialogHandler,
  ClipboardTrustDialogSubscribers,
  ClipboardTrustDialogTitleMessageKeepCodeConfig,
  CodePasteTrustDialog,
  jsxClipboardTrustDialog,
  reactClipboardTrustDialog,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex）
export function installEditorClipboardTrustDialog(): () => void {
  return () => {
    reactClipboardTrustDialog = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxClipboardTrustDialog = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    ClipboardTrustDialogAlias = null;
  };
}
