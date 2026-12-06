import * as reactHooksLayoutEffect from "react";

export const useIsomorphicLayoutEffect =
  typeof window !== "undefined"
    ? reactHooksLayoutEffect.useLayoutEffect
    : reactHooksLayoutEffect.useEffect;

/** React 命名空间已改为直接 import，保留空初始化供旧调用方使用。 */
export function initializeHooksLayoutEffect(): void {}

export { reactHooksLayoutEffect };
