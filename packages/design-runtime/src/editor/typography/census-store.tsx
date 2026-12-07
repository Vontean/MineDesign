/** Restored application module; prepare first, initialize in original order. */
import { load_react } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";

/** 文字普查快照：字号、字号角色与字号字族统计。 */
export interface TypographyCensusData {
  sizes: string[];
  sizeRoles: Record<string, Record<string, number>>;
  sizeFamilies: Record<string, unknown>;
}
var reactTypographyCensusStore: typeof import("react");
const TypographyCensusStoreSizesSizeRolesSizeFamiliesConfig: TypographyCensusData = {
  sizes: [],
  sizeRoles: {},
  sizeFamilies: {},
};
let TypographyCensusStoreResolvedValue: TypographyCensusData = TypographyCensusStoreSizesSizeRolesSizeFamiliesConfig;
var TypographyCensusStoreAlias: string;
const TypographyCensusStoreSubscribers = new Set<() => void>();
function updateTypographyCensus(census: TypographyCensusData): void {
  let value = JSON.stringify(census);
  if (value !== TypographyCensusStoreAlias) {
    TypographyCensusStoreAlias = value;
    TypographyCensusStoreResolvedValue =
      census.sizes.length === 0 &&
      Object.keys(census.sizeRoles).length === 0 &&
      Object.keys(census.sizeFamilies).length === 0
        ? TypographyCensusStoreSizesSizeRolesSizeFamiliesConfig
        : census;
    for (let subscriber of TypographyCensusStoreSubscribers) subscriber();
  }
}
function getTypographyCensus(): TypographyCensusData {
  return TypographyCensusStoreResolvedValue;
}
function subscribeTypographyCensus(listener: () => void): () => void {
  TypographyCensusStoreSubscribers.add(listener);
  return (): void => {
    TypographyCensusStoreSubscribers.delete(listener);
  };
}
function useTypographyCensus(): TypographyCensusData {
  return (0, reactTypographyCensusStore.useSyncExternalStore)(
    subscribeTypographyCensus,
    getTypographyCensus,
    getTypographyCensus,
  );
}
export {
  getTypographyCensus,
  reactTypographyCensusStore,
  subscribeTypographyCensus,
  TypographyCensusStoreAlias,
  TypographyCensusStoreResolvedValue,
  TypographyCensusStoreSizesSizeRolesSizeFamiliesConfig,
  TypographyCensusStoreSubscribers,
  updateTypographyCensus,
  useTypographyCensus,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorTypographyCensusStore(): () => void {
  return () => {
    reactTypographyCensusStore = toModuleNamespace(
      load_react(),
      1,
    );
    TypographyCensusStoreAlias = JSON.stringify(
      TypographyCensusStoreSizesSizeRolesSizeFamiliesConfig,
    );
  };
}
