/** Restored application module; prepare first, initialize in original order. */
import { initializeNpm_usehooks_ts_p0, load_react, npm_useEventListener_bc } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

var reactHooksElementAndDismissal: typeof import("react") & { default: typeof import("react") };
var reactForUseLiveDismissalGuard: typeof import("react") & { default: typeof import("react") };
const HooksElementAndDismissalSubscribers = new Set<() => unknown>();
function useElementById(elementId: string): HTMLElement | null {
  let [element, setElement] = (0, reactHooksElementAndDismissal.useState)(
    (): HTMLElement | null => document.getElementById(elementId),
  );
  (0, reactHooksElementAndDismissal.useLayoutEffect)((): void => {
    let foundElement: HTMLElement | null = document.getElementById(elementId);
    setElement(
      (previousElement?: HTMLElement | null): HTMLElement | null => (previousElement === foundElement ? previousElement : foundElement),
    );
  });
  return element;
}
function useLiveDismissalGuard(
  dismissalGuard?: boolean | (() => unknown),
): void {
  let guardRef = (0, reactForUseLiveDismissalGuard.useRef)(dismissalGuard);
  guardRef.current = dismissalGuard;
  (0, reactForUseLiveDismissalGuard.useEffect)((): () => void => {
    let callback: () => unknown = (): unknown =>
      typeof guardRef.current == "function" ? guardRef.current() : guardRef.current;
    HooksElementAndDismissalSubscribers.add(callback);
    return (): void => {
      HooksElementAndDismissalSubscribers.delete(callback);
    };
  }, []);
  npm_useEventListener_bc(
    "beforeunload",
    (event: BeforeUnloadEvent): void => {
      (typeof dismissalGuard == "function" ? dismissalGuard() : dismissalGuard) &&
        (event.preventDefault(), (event.returnValue = ""));
    },
  );
}
export {
  HooksElementAndDismissalSubscribers,
  reactHooksElementAndDismissal,
  reactForUseLiveDismissalGuard,
  useElementById,
  useLiveDismissalGuard,
};
export function installEditorHooksElementAndDismissal(): () => void {
  return () => {
    reactHooksElementAndDismissal = toModuleNamespace(
      load_react(),
      1,
    );
    reactForUseLiveDismissalGuard = toModuleNamespace(
      load_react(),
      1,
    );
    initializeNpm_usehooks_ts_p0();
  };
}
