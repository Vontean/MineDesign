import { useSyncExternalStore } from "react";
import { getUiLocale, subscribeUiLocale } from "@minedesign/contracts/ui-locale";

/** 订阅共享语言状态；订阅函数与快照直接来自 @minedesign/contracts/ui-locale。 */
export function useUiLocale(): ReturnType<typeof getUiLocale> {
  return useSyncExternalStore(subscribeUiLocale, getUiLocale, getUiLocale);
}
