/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

var reactHooksLatestCallback: typeof import("react") & { default: typeof import("react") };
var reactForCanvasShape: typeof import("react") & { default: typeof import("react") };
var reactForVectorPathEditor: typeof import("react") & { default: typeof import("react") };
var reactForUseVectorEditor: typeof import("react") & { default: typeof import("react") };
var jsxHooksLatestCallback: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
// 返回类型保持动态边界：画布侧的 quick props 与帧回调参数尚未收窄，具体签名会让
// 那些未补类型的调用处报错（见最终汇报）。
function useLatestCallback<Args extends unknown[], Result>(
  callback?: (...args: Args) => Result,
): Dynamic {
  let callbackRef = (0, reactHooksLatestCallback.useRef)(callback);
  (0, reactHooksLatestCallback.useInsertionEffect)((): void => {
    callbackRef.current = callback;
  });
  return (0, reactHooksLatestCallback.useCallback)(
    // useInsertionEffect 已在提交阶段写入同一回调；首次渲染的调用与原来一样会抛错。
    (...callbackArgs: Args): Result => callbackRef.current!(...callbackArgs),
    [],
  );
}
export {
  jsxHooksLatestCallback,
  reactHooksLatestCallback,
  reactForCanvasShape,
  reactForVectorPathEditor,
  reactForUseVectorEditor,
  useLatestCallback,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorHooksLatestCallback(): () => void {
  return () => {
    reactHooksLatestCallback = toModuleNamespace(
      load_react(),
      1,
    );
    reactForCanvasShape = toModuleNamespace(
      load_react(),
      1,
    );
    reactForVectorPathEditor = toModuleNamespace(
      load_react(),
      1,
    );
    reactForUseVectorEditor = toModuleNamespace(
      load_react(),
      1,
    );
    jsxHooksLatestCallback = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
