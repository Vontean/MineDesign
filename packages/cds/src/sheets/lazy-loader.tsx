import * as React from "react";
import { coarsePointerMediaQuery, initializeHooksMediaQuery, useWindowMediaQuery } from "../hooks/media-query";
import { initializePlatformFeatureLoader, loadApplicationFeature } from "../platform/feature-loader";
import { initializeSheetPopupHostHook, MobileSheetsSheetPopupHost } from "./chrome";
import { initializeMenuSheetPopupComponent, initializeSheetPopupPresentationJsx, initializeSheetPopupMotionJsx, MenuSheetPopup, MobileSheetsComboboxSheetBackdrop, MobileSheetsPopoverSheetBackdrop, MobileSheetsPopoverSheetContent } from "./menu-popup";

interface MobileSheetsExportsValue {
  SheetPopupHost: typeof MobileSheetsSheetPopupHost;
  MenuSheetPopup: typeof MenuSheetPopup;
  PopoverSheetContent: typeof MobileSheetsPopoverSheetContent;
  PopoverSheetBackdrop: typeof MobileSheetsPopoverSheetBackdrop;
  ComboboxSheetBackdrop: typeof MobileSheetsComboboxSheetBackdrop;
}

const MobileSheetsExports: MobileSheetsExportsValue = {
  get SheetPopupHost() {
    return MobileSheetsSheetPopupHost;
  },
  get MenuSheetPopup() {
    return MenuSheetPopup;
  },
  get PopoverSheetContent() {
    return MobileSheetsPopoverSheetContent;
  },
  get PopoverSheetBackdrop() {
    return MobileSheetsPopoverSheetBackdrop;
  },
  get ComboboxSheetBackdrop() {
    return MobileSheetsComboboxSheetBackdrop;
  },
};
const reactSheetsLazyLoader = React;
const reactForUseMobileSheetPreload = React;
let SheetsLazyLoaderCurrentState: MobileSheetsExportsValue | null = null;
let mobileSheetsFailed: boolean = false;
let SheetsLazyLoaderConstant: number = 0;
let loadGeneration: number = 0;
let mobileSheetsLoadPromise: Promise<MobileSheetsExportsValue | null> | null =
  null;
const SheetsLazyLoaderSubscribers: Set<() => void> = new Set();
const SheetsLazyLoaderHandler = (): MobileSheetsExportsValue | null =>
  SheetsLazyLoaderCurrentState;
const getMobileSheetsLoadedSnapshot = (): boolean =>
  SheetsLazyLoaderCurrentState !== null;
const getMobileSheetsFailedSnapshot = (): boolean => mobileSheetsFailed;
const getMobileSheetComponentsServerSnapshot =
  (): MobileSheetsExportsValue | null => null;
const getMobileSheetsFlagServerSnapshot = (): boolean => false;
function isMobileSheetsExportsValue(
  loadedModule: unknown,
): loadedModule is MobileSheetsExportsValue {
  return (
    typeof loadedModule == "object" &&
    loadedModule !== null &&
    "SheetPopupHost" in loadedModule
  );
}
function subscribeMobileSheets(listener: () => void): () => void {
  SheetsLazyLoaderSubscribers.add(listener);
  return (): void => {
    SheetsLazyLoaderSubscribers.delete(listener);
  };
}
function loadMobileSheets(): Promise<MobileSheetsExportsValue | null> {
  let startedGeneration = loadGeneration;
  mobileSheetsLoadPromise ??= (loadApplicationFeature(
    "cds_mobile_sheets",
    (): Promise<MobileSheetsExportsValue> =>
      Promise.resolve().then(
        (): MobileSheetsExportsValue => (
          initializeSheetsLazyLoader(), MobileSheetsExports
        ),
      ),
  )
    .then(
      (loadedModule?: unknown): MobileSheetsExportsValue | null =>
        isMobileSheetsExportsValue(loadedModule) ? loadedModule : null,
      (): MobileSheetsExportsValue | null => null,
    )
    .then((resolvedModule: MobileSheetsExportsValue | null) => {
      if (startedGeneration !== loadGeneration) return resolvedModule;
      resolvedModule === null
        ? (mobileSheetsFailed = true)
        : (SheetsLazyLoaderCurrentState = resolvedModule);
      for (let notifySubscriber of SheetsLazyLoaderSubscribers)
        notifySubscriber();
      return resolvedModule;
    })) as Promise<MobileSheetsExportsValue | null>;
  return mobileSheetsLoadPromise;
}
function preloadMobileSheets(): void {
  SheetsLazyLoaderCurrentState !== null ||
    mobileSheetsFailed ||
    ((SheetsLazyLoaderConstant += 1), loadMobileSheets());
}
function areMobileSheetsLoaded(): boolean {
  return SheetsLazyLoaderCurrentState !== null;
}
function useMobileSheetsLoaded(): boolean {
  return React.useSyncExternalStore(
    subscribeMobileSheets,
    getMobileSheetsLoadedSnapshot,
    getMobileSheetsFlagServerSnapshot,
  );
}
function useMobileSheetsUnavailable(): boolean {
  return React.useSyncExternalStore(
    subscribeMobileSheets,
    getMobileSheetsFailedSnapshot,
    getMobileSheetsFlagServerSnapshot,
  );
}
function useMobileSheetComponents(): MobileSheetsExportsValue | null {
  return React.useSyncExternalStore(
    subscribeMobileSheets,
    SheetsLazyLoaderHandler,
    getMobileSheetComponentsServerSnapshot,
  );
}
function useMobileSheetPreload(
  shouldPreload?: boolean,
  preloadWindow?: Window | null,
): void {
  let isCoarsePointer: boolean = useWindowMediaQuery(
    shouldPreload ? preloadWindow : undefined,
    coarsePointerMediaQuery,
  );
  React.useEffect((): void => {
    shouldPreload && isCoarsePointer && preloadMobileSheets();
  }, [shouldPreload, isCoarsePointer]);
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeSheetsLazyLoader(): void {
  initializeSheetPopupHostHook();
  initializeMenuSheetPopupComponent();
  initializeSheetPopupPresentationJsx();
  initializeSheetPopupMotionJsx();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeMobileSheetLoader(): void {
  initializePlatformFeatureLoader();
}
/** 保留给调用方在各自初始化阶段调用。 */
function initializeMobileSheetPreload(): void {
  initializeMobileSheetLoader();
  initializeHooksMediaQuery();
}
export {
  areMobileSheetsLoaded,
  initializeMobileSheetLoader,
  initializeSheetsLazyLoader,
  initializeMobileSheetPreload,
  loadMobileSheets,
  MobileSheetsExports,
  mobileSheetsFailed,
  preloadMobileSheets,
  reactSheetsLazyLoader,
  reactForUseMobileSheetPreload,
  SheetsLazyLoaderConstant,
  SheetsLazyLoaderCurrentState,
  SheetsLazyLoaderHandler,
  getMobileSheetsLoadedSnapshot,
  getMobileSheetsFailedSnapshot,
  getMobileSheetComponentsServerSnapshot,
  getMobileSheetsFlagServerSnapshot,
  SheetsLazyLoaderSubscribers,
  subscribeMobileSheets,
  useMobileSheetComponents,
  useMobileSheetPreload,
  useMobileSheetsLoaded,
  useMobileSheetsUnavailable,
};
