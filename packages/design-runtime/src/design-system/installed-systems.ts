/** Restored application module; prepare first, initialize in original order. */
import type {
  DesignSystemProjectConfig,
  DesignSystemRecord,
  DesignSystemTokensBundle,
  InstalledDesignSystem,
} from "../contracts/design-system";
import { DesignSystemPathsConstant, maxDisplayTextLength, maxArtifactTextLength, strictControlCharPattern, titleControlCharPattern, maxTokensFileBytes, designSystemProjectPrefix, isDesignSystemNamespace } from "./paths";

const normalizeDisplayText = (
  text: unknown,
  maxLength: number,
  forbiddenPattern: RegExp = strictControlCharPattern,
): string | undefined =>
  typeof text == "string" &&
  text.trim() !== "" &&
  text.length <= maxLength &&
  !forbiddenPattern.test(text)
    ? text.trim()
    : undefined;
function parseInstalledDesignSystems(
  projectConfig?: DesignSystemProjectConfig,
): InstalledDesignSystem[] {
  let rawSystems = projectConfig?.designSystems,
    systemList: unknown[] = Array.isArray(rawSystems)
      ? rawSystems
      : typeof rawSystems == "object" && rawSystems !== null
        ? Object.values(rawSystems)
        : [],
    entries: Map<string, InstalledDesignSystem> = new Map();
  for (let rawSystem of systemList) {
    if (typeof rawSystem != "object" || rawSystem === null || Array.isArray(rawSystem))
      continue;
    // 上一行已确认 rawSystem 是非空对象，可按安装记录字段读取。
    let record: DesignSystemRecord = rawSystem,
      title = normalizeDisplayText(
        record.title,
        maxDisplayTextLength,
        titleControlCharPattern,
      ),
      artifact = normalizeDisplayText(
        record.artifact,
        maxArtifactTextLength,
      );
    !isDesignSystemNamespace(record.namespace) ||
      title === undefined ||
      artifact === undefined ||
      entries.set(record.namespace, {
        title: title,
        namespace: record.namespace,
        artifact: artifact,
        version:
          normalizeDisplayText(
            record.version,
            maxDisplayTextLength,
          ) ?? null,
        copiedAt: normalizeDisplayText(record.copiedAt, 40) ?? "",
        ...(record.unpinned === true
          ? {
              unpinned: true,
            }
          : {}),
      });
  }
  return [...entries.values()].slice(0, DesignSystemPathsConstant);
}
function designSystemTokensPath(namespaceId: string): string {
  return designSystemProjectPrefix(namespaceId) + "tokens.json";
}
function readInstalledDesignSystemTokens(
  projectConfig: DesignSystemProjectConfig | undefined,
  readFileText: (path: string) => string | undefined,
  carriedTokens?: unknown,
): DesignSystemTokensBundle | undefined {
  let items: Array<{ title: string; tokens: unknown }> = [];
  for (let system of parseInstalledDesignSystems(projectConfig)) {
    let tokensText = readFileText(designSystemTokensPath(system.namespace));
    if (
      !(
        tokensText === undefined ||
        tokensText.length > maxTokensFileBytes
      )
    )
      try {
        let parsedTokens: unknown = JSON.parse(tokensText);
        typeof parsedTokens == "object" &&
          parsedTokens !== null &&
          items.push({
            title: system.title,
            tokens: parsedTokens,
          });
      } catch {
        continue;
      }
  }
  if (items.length === 0) return;
  // 上一行已确认 carriedTokens 是非空对象，可按字段读取。
  let carriedConfig = (
      typeof carriedTokens == "object" && carriedTokens !== null ? carriedTokens : {}
    ) as { systems?: unknown; color?: unknown; type?: unknown },
    callback = (candidate: unknown): boolean =>
      typeof candidate == "object" && candidate !== null,
    carriedSystems: Array<{ title?: unknown; tokens?: unknown }> | undefined = Array.isArray(carriedConfig.systems)
      ? carriedConfig.systems
      : carriedConfig.systems === undefined &&
          (callback(carriedConfig.color) || callback(carriedConfig.type))
        ? [
            {
              tokens: carriedTokens,
            },
          ]
        : undefined,
    remainingCarriedSystems: Array<{ title?: unknown; tokens?: unknown }> = Array.isArray(carriedSystems)
      ? carriedSystems.filter(
          (carriedSystem: { title?: unknown }): boolean =>
            !items.some(
              (installedItem: { title: string }): boolean => installedItem.title === carriedSystem?.title,
            ),
        )
      : [];
  return {
    v: 1,
    systems: [...items, ...remainingCarriedSystems],
  };
}
export {
  designSystemTokensPath,
  normalizeDisplayText,
  parseInstalledDesignSystems,
  readInstalledDesignSystemTokens,
};
