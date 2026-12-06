import * as reactHooksMediaQuery from "react";
import type { MediaQueryStore } from "@minedesign/cds/contracts/ui";

export const mobileSheetMediaQuery =
  "(pointer: coarse) and (max-width: 639.98px)";
export const mediaQueryStores = new WeakMap<Window, Map<string, MediaQueryStore>>();
export const HooksMediaQueryHandler: MediaQueryStore["subscribe"] = () => () => {};
export const getMediaQueryFallbackSnapshot = (): boolean => false;
export const coarsePointerMediaQuery = "(pointer: coarse)";

/** 媒体查询状态已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeHooksMediaQuery(): void {}

function getMediaQueryStore(
  view: Window,
  query: string,
): MediaQueryStore | null {
  if (typeof view.matchMedia != "function") return null;
  let storesByQuery = mediaQueryStores.get(view);
  storesByQuery === undefined &&
    ((storesByQuery = new Map()), mediaQueryStores.set(view, storesByQuery));
  let store = storesByQuery.get(query);
  if (store === undefined) {
    let mediaQueryList = view.matchMedia(query);
    store = {
      subscribe: (listener) => (
        mediaQueryList.addEventListener("change", listener),
        () => mediaQueryList.removeEventListener("change", listener)
      ),
      getSnapshot: () => mediaQueryList.matches,
    };
    storesByQuery.set(query, store);
  }
  return store;
}

function useWindowMediaQuery(
  view: Window | null | undefined,
  query: string,
): boolean {
  let store = view == null ? null : getMediaQueryStore(view, query);
  return (0, reactHooksMediaQuery.useSyncExternalStore)(
    store === null ? HooksMediaQueryHandler : store.subscribe,
    store === null ? getMediaQueryFallbackSnapshot : store.getSnapshot,
    getMediaQueryFallbackSnapshot,
  );
}

export { getMediaQueryStore, useWindowMediaQuery };
