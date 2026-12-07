/** Restored application module; prepare first, initialize in original order. */
import { loadReactNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

const DesignSystemReactRuntime: typeof import("react") = toModuleNamespace(
  loadReactNamespace(),
  1,
);
export {
  DesignSystemReactRuntime,
};
