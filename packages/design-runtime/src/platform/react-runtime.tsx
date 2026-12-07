/** Restored application module; prepare first, initialize in original order. */
import { dcSupportSource, load_react_dom_client, react18UmdSource, reactDom18UmdSource } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

var reactDomClientPlatformReactRuntime: typeof import("react-dom/client");
var runtimeEmbeddedReact: { reactUmd: string; reactDomUmd: string; supportJs: string; };
export {
  reactDomClientPlatformReactRuntime,
  runtimeEmbeddedReact,
};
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
