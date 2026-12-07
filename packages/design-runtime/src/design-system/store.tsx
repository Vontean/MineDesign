/** Restored application module; prepare first, initialize in original order. */
import type {
  DesignSystemColorOption,
  DesignSystemModel,
  DesignSystemTypographyOption,
} from "../contracts/design-system";
import { load_react } from "../dependencies";
import { colorTokenGroupLabels, parseDesignSystems, typographyGroupLabels } from "./type-declarations";
import { typographyStyleSubtitle } from "./typography-parsing";
import { toModuleNamespace } from "../module-helpers";

var reactDesignSystemStore: typeof import("react");
var DesignSystemStoreItems: DesignSystemModel[];
var DesignSystemStoreResolvedValue: DesignSystemModel[];
var DesignSystemStoreAlias: unknown;
var serializedDesignSystems: string;
var DesignSystemStoreSubscribers: Set<() => void>;
var DesignSystemStoreResolvedValueAlias: DesignSystemModel[];
var colorVariableNames: Set<string>;
function setDesignSystems(rawDesignSystems?: unknown): void {
  if (rawDesignSystems === DesignSystemStoreAlias) return;
  DesignSystemStoreAlias = rawDesignSystems;
  let parsedSystems = parseDesignSystems(rawDesignSystems),
    serializedSystems = JSON.stringify(parsedSystems);
  if (serializedSystems !== serializedDesignSystems) {
    serializedDesignSystems = serializedSystems;
    DesignSystemStoreResolvedValue =
      parsedSystems.length === 0 ? DesignSystemStoreItems : parsedSystems;
    for (let notifyListener of DesignSystemStoreSubscribers) notifyListener();
  }
}
function getDesignSystems(): DesignSystemModel[] {
  return DesignSystemStoreResolvedValue;
}
function getDesignSystemColorVariables(): Set<string> {
  DesignSystemStoreResolvedValueAlias !== DesignSystemStoreResolvedValue &&
    ((DesignSystemStoreResolvedValueAlias = DesignSystemStoreResolvedValue),
    (colorVariableNames = new Set(
      DesignSystemStoreResolvedValue.flatMap(
        (system: DesignSystemModel): string[] =>
          system.colors.map((color): string => "--" + color.name),
      ),
    )));
  return colorVariableNames;
}
function subscribeDesignSystems(listener: () => void): () => void {
  DesignSystemStoreSubscribers.add(listener);
  return (): void => {
    DesignSystemStoreSubscribers.delete(listener);
  };
}
function useDesignSystems(): DesignSystemModel[] {
  return (0, reactDesignSystemStore.useSyncExternalStore)(
    subscribeDesignSystems,
    getDesignSystems,
    getDesignSystems,
  );
}
function hasDesignSystems(items?: ReadonlyArray<unknown>): boolean {
  // 保持原实现：缺失时与原来一样抛错。
  return items!.length > 0;
}
function designSystemColorOptions(
  systems: unknown,
): DesignSystemColorOption[] {
  // 调用方传入 useDesignSystems 返回的数组；保持原实现，非数组时与原来一样抛错。
  return (systems as DesignSystemModel[]).flatMap(
    (system: DesignSystemModel): DesignSystemColorOption[] =>
      system.colors.map(
        (color): DesignSystemColorOption => ({
          name: color.name,
          value: color.value,
          label: color.name,
          ...colorTokenGroupLabels(system, color),
        }),
      ),
  );
}
function designSystemTypographyOptions(
  systems: unknown,
): DesignSystemTypographyOption[] {
  // 调用方传入设计系统数组；保持原实现，非数组时与原来一样抛错。
  return (systems as DesignSystemModel[]).flatMap(
    (system: DesignSystemModel, systemIndex: number): DesignSystemTypographyOption[] =>
      (system.type ?? []).map(
        (style): DesignSystemTypographyOption => ({
          id: "ds-" + String(systemIndex) + "-" + style.name,
          system: systemIndex,
          style: style,
          subtitle: typographyStyleSubtitle(style),
          ...typographyGroupLabels(system, style),
        }),
      ),
  );
}
export {
  designSystemColorOptions,
  DesignSystemStoreAlias,
  DesignSystemStoreItems,
  DesignSystemStoreResolvedValue,
  DesignSystemStoreResolvedValueAlias,
  DesignSystemStoreSubscribers,
  designSystemTypographyOptions,
  getDesignSystemColorVariables,
  getDesignSystems,
  hasDesignSystems,
  reactDesignSystemStore,
  setDesignSystems,
  subscribeDesignSystems,
  useDesignSystems,
};
export function installDesignSystemStore(): () => void {
  return () => {
    reactDesignSystemStore = toModuleNamespace(
      load_react(),
      1,
    );
    DesignSystemStoreItems = [];
    DesignSystemStoreResolvedValue = DesignSystemStoreItems;
    serializedDesignSystems = "[]";
    DesignSystemStoreSubscribers = new Set();
    colorVariableNames = new Set();
  };
}
