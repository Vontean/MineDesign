import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from "../hooks/use-ui-locale";
import * as React from "react";
import * as jsxToastToast from "react/jsx-runtime";
import type { ToastObject } from "@base-ui/react/toast";
import { Icon, initializeIconSizeMetrics, popupSurfaceClassName } from "../components/icon";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { CdsLayer, GLOBAL_LAYER_BASE, initializeOverlaysLayers } from "../overlays/layers";
import { initializeRootFontSizeHooks, PopupSurface } from "../platform/root-font-size";
import { initializeLabelsProviderContext, useLabel } from "../sheets/styles";
import { cn, initializeClassNames } from "../theme/class-names";
import { initializeThemeSurfaces, surfaceBackgroundTokens } from "../theme/surfaces";
import { Toast as npm_Toast_Ty } from "@base-ui/react";

type ToastVariant = "neutral" | "warning" | "danger";
interface ToastData {
  variant?: ToastVariant;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  titleNode?: React.ReactNode;
  baseTitle?: React.ReactNode;
  count?: number;
  dedupeKey?: string;
  expiresAt?: number;
}
interface PinnedToastState {
  variant?: ToastVariant;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  dismissible?: boolean;
  dismissLabel?: string;
  onClose?: () => void;
}
interface ToastMoveState {
  allocId(): string;
  movingIds: Set<string>;
  userDismissAt: Map<string, number>;
}
interface ToastContextValue extends ToastMoveState {
  pinned: PinnedToastState | null;
  setPinned(pinned: PinnedToastState | null): void;
  slotRef: React.RefObject<HTMLDivElement | null>;
  focusWasInsideRef: React.RefObject<boolean>;
  liveToasts: React.RefObject<ToastObject<ToastData>[]>;
  syncLiveToasts(toasts: ToastObject<ToastData>[]): void;
  defaultTimeout?: number;
  emptyActionHidden?: boolean;
}
interface AddToastOptions {
  title?: React.ReactNode;
  description?: React.ReactNode;
  variant?: ToastVariant;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  timeout?: number;
  onClose?: (details: { byUser: boolean }) => void;
  dedupe?: boolean;
  dedupeKey?: string;
}
interface ToastManagerApi {
  add(options: AddToastOptions): string;
  close(toastId?: string): void;
  setPinned(pinned: PinnedToastState | null): void;
}
const reactToastToast = React;
const ToastToastConstant: number = 6e3;
const ToastToastLimit: number = 1e3;
let popupSurfaceClassNameValue: string;
const ToastToastNeutralWarningDangerConfig: Record<ToastVariant, string> = {
  neutral: "shadow-panel-md",
  warning:
    "shadow-ring-warning [background-image:linear-gradient(0deg,var(--cds-bg-warning),var(--cds-bg-warning))]",
  danger:
    "shadow-ring-danger [background-image:linear-gradient(0deg,var(--cds-bg-danger),var(--cds-bg-danger))]",
};
const toastVariantTextClasses: Record<ToastVariant, string> = {
  neutral: "text-primary",
  warning: "text-warning",
  danger: "text-danger",
};
const toastVariantIconNames: Record<ToastVariant, string> = {
  neutral: "Info",
  get warning() { return uiMessage("canvas.toast.warning"); },
  danger: "WarningCircle",
};
const toastVariantIconClasses: Record<ToastVariant, string> = {
  neutral: "text-secondary",
  warning: "",
  danger: "",
};
const toastViewportClasses: string =
  "absolute w-full bottom-0 right-0 origin-bottom [--ty:calc(var(--toast-index)_*_-14px)] [--ts:calc(1_-_var(--toast-index)_*_0.04)] [transform:translateY(var(--ty))_scale(var(--ts))] transition-[transform,opacity] duration-base ease-out motion-reduce:transition-none data-[starting-style]:opacity-0 data-[starting-style]:[--ty:100%] data-[ending-style]:opacity-0 data-[ending-style]:[--ts:0.85] data-[limited]:opacity-0";
const ToastToastClassNames: string =
  "flex items-start gap-sm px-lg py-md overflow-hidden rounded-[inherit] text-body font-normal transition-[opacity,visibility] duration-base ease-out motion-reduce:transition-none data-[behind]:invisible data-[behind]:opacity-0";
const toastMessageClassName: string = "min-w-0 flex-1 text-pretty break-words";
const toastCloseButtonClassName: string =
  "cds-reset -mx-1 -mb-1 -mt-0.5 shrink-0 rounded p-1 outline-none focus-visible:outline-hidden transition duration-fast hover:bg-fill-ghost-hover focus-visible:shadow-focus";
const ToastToastItems: string[] = [];
const ToastContext: React.Context<ToastContextValue | null> =
  React.createContext<ToastContextValue | null>(null);
const ToastToastHandler = (): void => {};
function normalizeToastTimeout(timeoutMs?: number): number | undefined {
  return timeoutMs === undefined || timeoutMs <= 0
    ? timeoutMs
    : Number.isFinite(timeoutMs)
      ? timeoutMs < 6e3
        ? ToastToastConstant
        : timeoutMs
      : 0;
}
function ToastCard({
  toast,
  front,
  frontHeight,
  zIndex,
}: {
  toast: ToastObject<ToastData>;
  front: boolean;
  frontHeight?: number;
  zIndex: number;
}): React.ReactElement {
  useUiLocale();
  let value: ToastVariant = (toast.data?.variant ?? toast.type ?? "neutral") as ToastVariant,
    icon = toast.data?.icon,
    hasCustomIcon: boolean = icon != null && typeof icon != "boolean",
    isBehind: boolean = !front,
    lockedHeightFromFront = isBehind && frontHeight ? frontHeight : undefined,
    dismissLabel = useLabel("dismiss", "Dismiss"),
    { update: updateToast } = npm_Toast_Ty.useToastManager(),
    toastContext = React.useContext(ToastContext),
    titleRef = React.useRef<HTMLSpanElement | null>(null),
    lastTitleRef = React.useRef<string>(""),
    titleNode = toast.data?.titleNode,
    count = toast.data?.count ?? 1,
    id = toast.id,
    callback = (): void => {
      let userDismissAt = toastContext?.userDismissAt,
        now = Date.now();
      for (let [dismissedId, dismissedAt] of userDismissAt ?? [])
        now - dismissedAt > ToastToastLimit && userDismissAt?.delete(dismissedId);
      userDismissAt?.set(id, now);
    };
  React.useLayoutEffect((): (() => void) | undefined => {
    let current = titleRef.current;
    if (titleNode === undefined || !current) return;
    let syncTitle = (): void => {
      let titleText = current.textContent ?? "";
      titleText !== lastTitleRef.current &&
        ((lastTitleRef.current = titleText),
        updateToast(id, {
          title: titleText,
        }));
    };
    syncTitle();
    let observer = new MutationObserver(syncTitle);
    observer.observe(current, {
      characterData: true,
      childList: true,
      subtree: true,
    });
    return (): void => observer.disconnect();
  }, [titleNode, id, updateToast]);
  let isEnding: boolean = toast.transitionStatus === "ending",
    [frozenState, setFrozenState] = React.useState<{
      behind: boolean;
      lockedHeight?: number;
    }>({
      behind: isBehind,
      lockedHeight: lockedHeightFromFront,
    });
  !isEnding &&
    (frozenState.behind !== isBehind || frozenState.lockedHeight !== lockedHeightFromFront) &&
    setFrozenState({
      behind: isBehind,
      lockedHeight: lockedHeightFromFront,
    });
  let effectiveBehind: boolean = isEnding ? frozenState.behind : isBehind,
    effectiveHeight = isEnding ? frozenState.lockedHeight : lockedHeightFromFront;
  return (
    <npm_Toast_Ty.Root
      toast={toast}
      swipeDirection={ToastToastItems as never}
      className={toastViewportClasses}
      style={{
        zIndex: zIndex,
      }}
      onKeyDown={(event): void => {
        event.key === "Escape" &&
          event.currentTarget.contains(
            event.currentTarget.ownerDocument.activeElement,
          ) &&
          callback();
      }}
    >
      <div
        className={`${popupSurfaceClassNameValue} ${ToastToastNeutralWarningDangerConfig[value]} ${toastVariantTextClasses[value]}`}
      >
        <div
          className={ToastToastClassNames}
          data-behind={effectiveBehind ? "" : undefined}
          style={
            effectiveHeight !== undefined
              ? {
                  height: effectiveHeight,
                }
              : undefined
          }
        >
          {icon !== null && (<span
              className={`shrink-0 ${toastVariantIconClasses[value]}`}
            >
              {hasCustomIcon ? (icon) : (<Icon
                  name={toastVariantIconNames[value]}
                  size={"md"}
                />)}
            </span>)}
          <div className={toastMessageClassName}>
            <npm_Toast_Ty.Title
              className={"font-medium"}
              aria-atomic={"true"}
            >
              <span ref={titleRef}>{titleNode ?? (toast.data?.baseTitle)}</span>
              {count > 1 && (<span
                  aria-live={count > 2 ? "off" : undefined}
                  data-cds-toast-count={""}
                >{` (\xD7${count})`}</span>)}
            </npm_Toast_Ty.Title>
            <npm_Toast_Ty.Description />
            {toast.data?.action && (<div className={cn("mt-pad-md", toastContext?.emptyActionHidden && "empty:hidden")}>{toast.data.action}</div>)}
          </div>
          <npm_Toast_Ty.Close
            aria-label={dismissLabel}
            className={toastCloseButtonClassName}
            onClick={callback}
          >
            <Icon name={"X"} size={"sm"} />
          </npm_Toast_Ty.Close>
        </div>
      </div>
    </npm_Toast_Ty.Root>
  );
}
function PinnedToastCard({
  pinned,
  onDismiss,
}: {
  pinned: PinnedToastState;
  onDismiss: () => void;
}): React.ReactElement {
  useUiLocale();
  let value: ToastVariant = pinned.variant ?? "neutral",
    dismissLabel = useLabel("dismiss", "Dismiss"),
    toastContext = React.useContext(ToastContext);
  return (
    <div
      data-pinned={""}
      className={`pointer-events-auto relative w-full ${popupSurfaceClassNameValue} ${ToastToastNeutralWarningDangerConfig[value]} ${toastVariantTextClasses[value]}`}
    >
      <div className={ToastToastClassNames}>
        <span
          className={`shrink-0 ${toastVariantIconClasses[value]}`}
        >
          <Icon
            name={toastVariantIconNames[value]}
            size={"md"}
          />
        </span>
        <div className={toastMessageClassName}>
          <div className={"font-medium"}>{pinned.title}</div>
          {pinned.description && (<div>{pinned.description}</div>)}
          {pinned.action && (<div className={cn("mt-pad-md", toastContext?.emptyActionHidden && "empty:hidden")}>{pinned.action}</div>)}
        </div>
        {pinned.dismissible && (<button
            type={"button"}
            aria-label={pinned.dismissLabel ?? (dismissLabel)}
            onClick={onDismiss}
            className={toastCloseButtonClassName}
          >
            <Icon name={"X"} size={"sm"} />
          </button>)}
      </div>
    </div>
  );
}
function isToastKeyboardFocused(slotElement?: HTMLElement | null): boolean {
  let value = slotElement?.ownerDocument.activeElement;
  if (!slotElement || !value || !slotElement.contains(value)) return false;
  try {
    return value.matches(":focus-visible");
  } catch {
    return true;
  }
}
function PinnedToastFocusManager({ ctx }: { ctx: ToastContextValue }): React.ReactElement {
  useUiLocale();
  let {
      pinned: value,
      setPinned,
      slotRef,
      focusWasInsideRef,
    } = ctx,
    lastExternalFocusRef = React.useRef<HTMLElement | null>(null);
  React.useEffect((): (() => void) | undefined => {
    let current = slotRef.current;
    if (!current) return;
    let ownerDocument = current.ownerDocument,
      callback = (event: FocusEvent): void => {
        let target = event.target as HTMLElement | null;
        target &&
          typeof target.focus == "function" &&
          !current.contains(target) &&
          (lastExternalFocusRef.current = target);
      };
    ownerDocument.addEventListener("focusin", callback);
    return (): void =>
      ownerDocument.removeEventListener("focusin", callback);
  }, [slotRef]);
  React.useLayoutEffect((): void => {
    let current = slotRef.current;
    if (
      !current ||
      !focusWasInsideRef.current ||
      ((focusWasInsideRef.current = false),
      current.contains(current.ownerDocument.activeElement))
    )
      return;
    let previousFocus = lastExternalFocusRef.current;
    previousFocus?.isConnected &&
      previousFocus.focus({
        preventScroll: true,
      });
  }, [value, slotRef, focusWasInsideRef]);
  return (
    <div
      ref={(element): void => {
        slotRef.current = element;
      }}
      role={"status"}
      className={value ? "w-full" : "sr-only"}
      onKeyDown={(event): void => {
        event.key === "Escape" &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          value?.dismissible &&
          event.currentTarget.contains(
            event.currentTarget.ownerDocument.activeElement,
          ) &&
          setPinned(null);
      }}
    >
      {value && (<PinnedToastCard
          pinned={value}
          onDismiss={(): void => setPinned(null)}
        />)}
    </div>
  );
}
function ToastViewport({ className }: { className?: string }): React.ReactElement {
  useUiLocale();
  let { toasts: value } = npm_Toast_Ty.useToastManager<ToastData>(),
    toastContext = React.useContext(ToastContext);
  useIsomorphicLayoutEffect((): void => {
    toastContext?.syncLiveToasts(value);
  }, [value, toastContext]);
  let frontToast = value.find(
    (toast) => toast.transitionStatus !== "ending",
  );
  return (
    <npm_Toast_Ty.Portal>
      <PopupSurface surface={surfaceBackgroundTokens.popover}>
        <CdsLayer
          base={GLOBAL_LAYER_BASE}
          render={
            <div
              data-cds={"Toast"}
              className={cn(
                "cds-reset pointer-events-none fixed right-4 bottom-4 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col-reverse gap-md",
                className,
              )}
            />
          }
        >
          {toastContext && (<PinnedToastFocusManager ctx={toastContext} />)}
          <npm_Toast_Ty.Viewport
            className={
              "pointer-events-auto relative outline-none focus-visible:outline-hidden"
            }
            style={{
              height: frontToast?.height,
            }}
          >
            {value.map(
              (toast, index) =>
                (() => {
                  const _Component = ToastCard;
                  const _props = {
                    toast: toast,
                    front: toast === frontToast,
                    frontHeight: frontToast?.height,
                    zIndex: value.length - index,
                  } as const;
                  const _key = toast.id;
                  return <_Component key={_key} {..._props} />;
                })(),
            )}
          </npm_Toast_Ty.Viewport>
        </CdsLayer>
      </PopupSurface>
    </npm_Toast_Ty.Portal>
  );
}
function createToastMoveState(): ToastMoveState {
  let index = 0;
  return {
    allocId: (): string => `cds-toast-${++index}`,
    movingIds: new Set(),
    userDismissAt: new Map(),
  };
}
function ToastProvider({
  children,
  timeout = ToastToastConstant,
  limit,
  viewportClassName,
  emptyActionHidden = false,
}: {
  children: React.ReactNode;
  timeout?: number;
  limit?: number;
  viewportClassName?: string;
  /** 操作区为空时收起外边距；默认关闭。 */
  emptyActionHidden?: boolean;
}): React.ReactElement {
  useUiLocale();
  let [value, setPinnedState] = React.useState<PinnedToastState | null>(null),
    pinnedRef = React.useRef(value),
    slotRef = React.useRef<HTMLDivElement | null>(null),
    focusWasInsideRef = React.useRef(false),
    setPinned = React.useCallback(
      (nextPinned: PinnedToastState | null): void => {
        let current = pinnedRef.current;
        pinnedRef.current = nextPinned;
        current !== nextPinned &&
          !focusWasInsideRef.current &&
          (focusWasInsideRef.current = isToastKeyboardFocused(slotRef.current));
        setPinnedState(nextPinned);
        current && current !== nextPinned && current.onClose?.();
      },
      [],
    ),
    liveToastsRef = React.useRef<ToastObject<ToastData>[]>([]),
    syncLiveToasts = React.useCallback(
      (toasts: ToastObject<ToastData>[]): void => {
        liveToastsRef.current = toasts;
      },
      [],
    ),
    [moveState] = React.useState(createToastMoveState),
    defaultTimeout = React.useMemo(
      (): number | undefined => normalizeToastTimeout(timeout),
      [timeout],
    ),
    contextValue: ToastContextValue = React.useMemo(
      (): ToastContextValue => ({
        pinned: value,
        setPinned: setPinned,
        slotRef: slotRef,
        focusWasInsideRef: focusWasInsideRef,
        liveToasts: liveToastsRef,
        syncLiveToasts: syncLiveToasts,
        defaultTimeout: defaultTimeout,
        emptyActionHidden: emptyActionHidden,
        ...moveState,
      }),
      [value, setPinned, syncLiveToasts, defaultTimeout, moveState, emptyActionHidden],
    );
  return (
    <npm_Toast_Ty.Provider timeout={defaultTimeout} limit={limit}>
      <ToastContext.Provider value={contextValue}>
        {children}
        <ToastViewport className={viewportClassName} />
      </ToastContext.Provider>
    </npm_Toast_Ty.Provider>
  );
}
function useToastManager(): ToastManagerApi {
  let value = npm_Toast_Ty.useToastManager<ToastData>(),
    toastContext = React.useContext(ToastContext);
  return {
    add: React.useCallback(
      ({
        title,
        description,
        variant,
        icon,
        action,
        timeout,
        onClose,
        dedupe = false,
        dedupeKey,
      }: AddToastOptions): string => {
        let toastVariant: ToastVariant = variant ?? "neutral",
          hasStringTitle: boolean = typeof title == "string",
          dedupeId = dedupeKey ?? (hasStringTitle ? (title as string) : undefined),
          state = {
            titleNode: hasStringTitle ? undefined : title,
            baseTitle: hasStringTitle ? title : undefined,
          },
          createdAt = Date.now(),
          callback = (timeoutMs?: number): number | undefined => {
            let effectiveTimeout = timeoutMs ?? toastContext?.defaultTimeout;
            return effectiveTimeout !== undefined && effectiveTimeout > 0
              ? createdAt + effectiveTimeout
              : undefined;
          };
        if (dedupe && dedupeId !== undefined) {
          let liveToasts = toastContext?.liveToasts.current ?? value.toasts,
            existingToast = liveToasts.find(
              (toast) =>
                toast.data?.dedupeKey === dedupeId &&
                toast.transitionStatus !== "ending",
            );
          if (existingToast) {
            let nextCount = (existingToast.data?.count ?? 1) + 1,
              nextAction = action ?? existingToast.data?.action,
              isPersistent: boolean =
                !!existingToast.data?.action ||
                (existingToast.timeout ?? toastContext?.defaultTimeout) === 0,
              normalizedTimeout =
                timeout === undefined
                  ? undefined
                  : normalizeToastTimeout(timeout),
              nextTimeout = nextAction ? 0 : isPersistent ? undefined : normalizedTimeout,
              updatedData: ToastData = {
                ...existingToast.data,
                ...state,
                variant: variant ?? existingToast.data?.variant,
                ...(icon !== undefined && {
                  icon: icon,
                }),
                action: nextAction,
                count: nextCount,
                ...(nextTimeout !== undefined && {
                  expiresAt: callback(nextTimeout),
                }),
              },
              baseTitle = hasStringTitle ? title : existingToast.title,
              nextTitle =
                nextCount === 2 && typeof baseTitle == "string"
                  ? `${baseTitle} (\xD72)`
                  : hasStringTitle && title !== existingToast.data?.baseTitle
                    ? title
                    : undefined,
              frontToast = liveToasts.find(
                (toast) => toast.transitionStatus !== "ending",
              ),
              isFocusInsideToast: boolean =
                typeof document !== "undefined" &&
                !!(document.activeElement?.closest(
                  '[data-cds="Toast"]',
                ));
            if (
              !toastContext ||
              isFocusInsideToast ||
              (frontToast?.id === existingToast.id && !existingToast.limited)
            ) {
              value.update(existingToast.id, {
                ...(nextTitle !== undefined && {
                  title: nextTitle,
                }),
                description: description,
                ...(nextTimeout !== undefined && {
                  timeout: nextTimeout,
                }),
                data: updatedData,
              });
              toastContext?.syncLiveToasts(
                liveToasts.map(
                  (toast) =>
                    toast.id === existingToast.id
                      ? {
                          ...toast,
                          data: updatedData,
                          timeout: nextTimeout ?? toast.timeout,
                        }
                      : toast,
                ),
              );
              return existingToast.id;
            }
            let remainingMs =
                updatedData.expiresAt === undefined
                  ? 0
                  : Math.max(updatedData.expiresAt - createdAt, 1),
              restartTimeout =
                nextTimeout ?? (isPersistent ? 0 : Math.max(remainingMs, 6e3)),
              restartedToast = {
                ...existingToast,
                title: nextTitle ?? existingToast.title,
                description: description,
                timeout: restartTimeout,
                limited: false,
                data: {
                  ...updatedData,
                  expiresAt: callback(restartTimeout),
                },
              };
            toastContext.movingIds.add(existingToast.id);
            value.close(existingToast.id);
            toastContext.movingIds.delete(existingToast.id);
            value.add({
              id: restartedToast.id,
              title: restartedToast.title,
              description: description,
              type: restartedToast.type,
              priority: restartedToast.priority,
              timeout: restartTimeout,
              onClose: restartedToast.onClose,
              data: restartedToast.data,
            });
            toastContext.syncLiveToasts([
              restartedToast,
              ...toastContext.liveToasts.current.filter(
                (toast) => toast.id !== existingToast.id,
              ),
            ]);
            return existingToast.id;
          }
        }
        let hasAction = !!action,
          toastId = toastContext?.allocId(),
          toastTimeout = hasAction ? 0 : normalizeToastTimeout(timeout),
          toastData: ToastData = {
            variant: toastVariant,
            icon: icon,
            action: action,
            ...state,
            dedupeKey: dedupeId,
            count: 1,
            expiresAt: callback(toastTimeout),
          },
          toastOptions = {
            id: toastId,
            title: hasStringTitle ? title : undefined,
            description: description,
            type: toastVariant,
            timeout: toastTimeout,
            onClose: (): void => {
              if (toastId === undefined || !toastContext) {
                onClose?.({
                  byUser: false,
                });
                return;
              }
              if (toastContext.movingIds.has(toastId)) return;
              toastContext.syncLiveToasts(
                toastContext.liveToasts.current.map(
                  (toast) =>
                    toast.id === toastId
                      ? {
                          ...toast,
                          transitionStatus: "ending" as const,
                        }
                      : toast,
                ),
              );
              let entry = toastContext.userDismissAt.get(toastId);
              toastContext.userDismissAt.delete(toastId);
              onClose?.({
                byUser:
                  entry !== undefined && Date.now() - entry < ToastToastLimit,
              });
            },
            priority: toastVariant === "danger" ? ("high" as const) : ("low" as const),
            data: toastData,
          },
          addedId = value.add(toastOptions);
        toastContext?.syncLiveToasts([
          {
            ...toastOptions,
            id: addedId,
          },
          ...toastContext.liveToasts.current,
        ]);
        return addedId;
      },
      [value, toastContext],
    ),
    close: value.close,
    setPinned: toastContext?.setPinned ?? ToastToastHandler,
  };
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeToastToast(): void {
  initializeHooksLayoutEffect();
  initializeClassNames();
  initializeLabelsProviderContext();
  initializeOverlaysLayers();
  initializeRootFontSizeHooks();
  initializeIconSizeMetrics();
  initializeThemeSurfaces();
  popupSurfaceClassNameValue = popupSurfaceClassName("popover");
}
export {
  createToastMoveState,
  initializeToastToast,
  isToastKeyboardFocused,
  jsxToastToast,
  normalizeToastTimeout,
  PinnedToastCard,
  PinnedToastFocusManager,
  popupSurfaceClassNameValue,
  reactToastToast,
  ToastCard,
  ToastContext,
  ToastProvider,
  ToastToastClassNames,
  toastMessageClassName,
  toastCloseButtonClassName,
  ToastToastConstant,
  ToastToastHandler,
  ToastToastItems,
  ToastToastLimit,
  ToastToastNeutralWarningDangerConfig,
  ToastViewport,
  toastViewportClasses,
  useToastManager,
};
