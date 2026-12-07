/** Restored application module; prepare first, initialize in original order. */
import type {
  DesignSystemProjectConfig,
  InstalledDesignSystem,
  PublishedFileOverlayCache,
  PublishedHtmlOverlayState,
} from "../contracts/design-system";
import { designSystemTokensPath, parseInstalledDesignSystems, readInstalledDesignSystemTokens } from "./installed-systems";
import { DesignSystemPublishedFilesFromEntriesValue, DesignSystemPublishedFilesSubscribers } from "./published-files";
import { ProjectValue } from "../platform/file-content";

var DesignSystemFileOverlayKeyCarriedTextsConfig: PublishedHtmlOverlayState | undefined;
var DesignSystemFileOverlayStoredOverlayOutConfig: PublishedFileOverlayCache | undefined;
function refreshDesignSystemFileOverlay(
  projectConfig: DesignSystemProjectConfig | undefined,
  storedFileTexts: Record<string, string>,
  carriedTokens?: unknown,
): unknown {
  let installedSystems = parseInstalledDesignSystems(projectConfig),
    entries: Map<string, string | undefined> = new Map(
      installedSystems.map((system: InstalledDesignSystem): [string, string | undefined] => {
        let tokensPath = designSystemTokensPath(
            system.namespace,
          ),
          relativeTokensPath = tokensPath.slice(ProjectValue.length);
        return [
          tokensPath,
          storedFileTexts[relativeTokensPath] ??
            DesignSystemPublishedFilesFromEntriesValue[relativeTokensPath],
        ];
      }),
    ),
    installedKey = JSON.stringify(installedSystems),
    cachedOverlay = DesignSystemFileOverlayKeyCarriedTextsConfig;
  if (
    cachedOverlay !== undefined &&
    cachedOverlay.key === installedKey &&
    cachedOverlay.carried === carriedTokens &&
    [...entries].every(
      ([path, text]: [string, string | undefined]): boolean =>
        cachedOverlay.texts.get(path) === text,
    )
  )
    return cachedOverlay.doc;
  let mergedTokens: unknown =
    readInstalledDesignSystemTokens(
      projectConfig,
      (path: string): string | undefined => entries.get(path),
      carriedTokens,
    ) ?? carriedTokens;
  DesignSystemFileOverlayKeyCarriedTextsConfig = {
    key: installedKey,
    carried: carriedTokens,
    texts: entries,
    doc: mergedTokens,
  };
  return mergedTokens;
}
function mergeDesignSystemFileOverlay(
  storedFiles: Record<string, string>,
): Record<string, string> {
  return Object.keys(DesignSystemPublishedFilesFromEntriesValue)
    .length === 0
    ? storedFiles
    : ((DesignSystemFileOverlayStoredOverlayOutConfig === undefined ||
        DesignSystemFileOverlayStoredOverlayOutConfig.stored !== storedFiles ||
        DesignSystemFileOverlayStoredOverlayOutConfig.overlay !==
          DesignSystemPublishedFilesFromEntriesValue) &&
        (DesignSystemFileOverlayStoredOverlayOutConfig = {
          stored: storedFiles,
          overlay: DesignSystemPublishedFilesFromEntriesValue,
          out: {
            ...DesignSystemPublishedFilesFromEntriesValue,
            ...storedFiles,
          },
        }),
      DesignSystemFileOverlayStoredOverlayOutConfig.out);
}
function subscribeDesignSystemFiles(listener: () => void): () => void {
  DesignSystemPublishedFilesSubscribers.add(listener);
  return (): void => {
    DesignSystemPublishedFilesSubscribers.delete(listener);
  };
}
export {
  DesignSystemFileOverlayKeyCarriedTextsConfig,
  DesignSystemFileOverlayStoredOverlayOutConfig,
  mergeDesignSystemFileOverlay,
  refreshDesignSystemFileOverlay,
  subscribeDesignSystemFiles,
};
