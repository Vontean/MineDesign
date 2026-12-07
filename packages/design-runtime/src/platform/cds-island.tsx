import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";
import { CdsRoot, type CdsRootProps } from "@minedesign/cds/theme/root";
import { load_react_jsx_runtime } from "../dependencies";
import { initializeOnce, toModuleNamespace } from "../module-helpers";
import { initializePlatformTheme, useDocumentTheme } from "./theme";

var jsxPlatformCdsIsland: typeof import("react/jsx-runtime");
var cdsIslandClassName: string;
var initializePlatformCdsIsland: () => void;
type CdsIslandProps = CdsRootProps & { hidden?: boolean };
function CdsIsland({ className: className, ...props }: CdsIslandProps) {
  useUiLocale();
  let { resolved: value } = useDocumentTheme();
  return (
    <CdsRoot
      mode={value}
      className={
        className ? cdsIslandClassName + " " + className : cdsIslandClassName
      }
      {...props}
    />
  );
}
export {
  CdsIsland,
  cdsIslandClassName,
  initializePlatformCdsIsland,
  jsxPlatformCdsIsland,
};
// 保留 install（spec 例外 ① 懒加载：initializeOnce 包装的延迟初始化，首次使用时才加载 JSX 运行时）
export function installPlatformCdsIsland(): () => void {
  return () => {
    initializePlatformCdsIsland = initializeOnce(() => {
      "use strict";

      initializeCdsIndex();
      initializePlatformTheme();
      jsxPlatformCdsIsland = toModuleNamespace(
        load_react_jsx_runtime(),
        1,
      );
      cdsIslandClassName = "cds-island";
    });
  };
}
