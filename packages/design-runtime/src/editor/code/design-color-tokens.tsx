/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { useDesignSystems } from "../../design-system/store";
import { colorTokenGroupLabels } from "../../design-system/type-declarations";
import { reactCodeScriptLiterals } from "./script-literals";
import { toModuleNamespace } from "../../module-helpers";
import { initializePlatformCdsIsland } from "../../platform/cds-island";

/** 代码面板用的一条颜色 token。 */
interface CodeColorToken {
  name: string;
  value: string;
  group?: string;
  subgroup?: string;
  scope?: string;
}
/** 代码面板的颜色 token 集合。 */
interface CodeColorTokenSet {
  tokens: CodeColorToken[];
  themes: unknown[];
}

var reactCodeDesignColorTokens: typeof import("react");
var jsxCodeDesignColorTokens: typeof import("react/jsx-runtime");
function useDesignColorTokens(unusedOptions?: string): CodeColorTokenSet {
  let designSystems = useDesignSystems();
  return (0, reactCodeScriptLiterals.useMemo)((): CodeColorTokenSet => {
    let seenNames = new Set<string>(),
      items: CodeColorToken[] = [];
    for (let designSystem of designSystems)
      for (let color of designSystem.colors)
        seenNames.has(color.name) ||
          (seenNames.add(color.name),
          items.push({
            name: "--" + color.name,
            value: color.value,
            ...colorTokenGroupLabels(designSystem, color),
          }));
    return {
      tokens: items,
      themes: [],
    };
  }, [designSystems]);
}
export {
  jsxCodeDesignColorTokens,
  reactCodeDesignColorTokens,
  useDesignColorTokens,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex、initializePlatformCdsIsland）
export function installEditorCodeDesignColorTokens(): () => void {
  return () => {
    initializeCdsIndex();
    reactCodeDesignColorTokens = toModuleNamespace(
      load_react(),
      1,
    );
    initializePlatformCdsIsland();
    jsxCodeDesignColorTokens = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
