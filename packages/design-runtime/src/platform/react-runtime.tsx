/** Restored application module; prepare first, initialize in original order. */
import { dcSupportSource, load_react_dom_client, react18UmdSource, reactDom18UmdSource } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

var reactDomClientPlatformReactRuntime: typeof import("react-dom/client");
var runtimeEmbeddedReact: { reactUmd: string; reactDomUmd: string; supportJs: string; };
export {
  reactDomClientPlatformReactRuntime,
  runtimeEmbeddedReact,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_dom_client 取得 ReactDOM；并读取其他模块的内嵌 React 源码常量）
export function installPlatformReactRuntime(): () => void {
  return () => {
    reactDomClientPlatformReactRuntime = toModuleNamespace(
      load_react_dom_client(),
      1,
    );
    runtimeEmbeddedReact = {
      reactUmd: react18UmdSource,
      reactDomUmd: reactDom18UmdSource,
      supportJs: dcSupportSource,
    };
  };
}
