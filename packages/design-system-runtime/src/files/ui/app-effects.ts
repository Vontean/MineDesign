import type * as React from "react";
import type { NormalizedTokens } from "../../contracts";
import type { MigrationContext } from "../../contracts/editor-runtime";
import { loadReactNamespace } from "../../dependencies";
import { googleFontStylesheetUrls, syncGoogleFontStylesheets } from "./google-font-stylesheets";
import { migrationOpenedAnalyticsEvents, reportMigrationAnalytics } from "../../editor/migration-banners";
import { toModuleNamespace } from "../../module-helpers";
import { reactArtifactRoot } from "../../ui/disclosure";

const reactBootWarnings: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
/** 打开作品时，把迁移相关的告警各上报一次分析事件。 */
function useBootWarnings(bootContext: MigrationContext | null): void {
  let warnedRef = reactBootWarnings.useRef(false);
  reactBootWarnings.useEffect(() => {
    if (bootContext === null || warnedRef.current) {
      return;
    }
    let value = migrationOpenedAnalyticsEvents(bootContext);
    if (value.length === 0) {
      return;
    }
    warnedRef.current = true;
    for (let warning of value) {
      reportMigrationAnalytics(warning);
    }
  });
}
/** 让页面里引用到的 Google 字体样式表与当前字体、类型 token 保持一致。 */
function useGoogleFontStylesheets(
  familyNames: Record<string, string>,
  fonts: { family: string }[],
  typeTokens: NormalizedTokens["type"],
) {
  const urls = googleFontStylesheetUrls(familyNames, fonts, typeTokens);
  const fingerprint = urls.join("|");
  (reactArtifactRoot as typeof React).useEffect(() => {
    syncGoogleFontStylesheets(urls);
  }, [fingerprint]);
}
export { useBootWarnings, useGoogleFontStylesheets };
