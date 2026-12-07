/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { initializeNpm_usehooks_ts_p0, load_react, load_react_dom } from "../../dependencies";
import { toModuleNamespace, type ModuleNamespace } from "../../module-helpers";

var reactVectorToolState: typeof import("react");
var React: ModuleNamespace<typeof import("react")>;
var reactDomVectorToolState: typeof import("react-dom");
function useVectorToolReset(
  toolKind: string,
  selection: string,
  resetToolState: (value: number | ((previous: number) => number)) => void,
): void {
  let value: ReactTypes.RefObject<string | null> = (0, reactVectorToolState.useRef)(null);
  (0, reactVectorToolState.useEffect)((): void => {
    toolKind !== "vector"
      ? (value.current = null)
      : value.current == null
        ? (value.current = selection)
        : value.current !== selection &&
          resetToolState((resetCount: number): number => resetCount + 1);
  }, [toolKind, selection, resetToolState]);
}
export {
  reactDomVectorToolState,
  reactVectorToolState,
  React as vectorToolStateReact,
  useVectorToolReset,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_dom 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeNpm_usehooks_ts_p0）
export function installEditorVectorToolState(): () => void {
  return () => {
    reactVectorToolState = toModuleNamespace(
      load_react(),
      1,
    );
    React = toModuleNamespace(
      load_react(),
      1,
    );
    reactDomVectorToolState = toModuleNamespace(
      load_react_dom(),
      1,
    );
    initializeNpm_usehooks_ts_p0();
  };
}
