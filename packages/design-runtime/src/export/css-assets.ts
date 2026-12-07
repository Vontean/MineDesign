import type { EmbeddedExportAsset } from "../contracts/export";
import type { ExportAsset, ExportAssetResolver } from "../contracts/fonts";
import { alreadyCompressedExportMimeTypes, containsProjectServeAccessToken, encodeBinaryBase64, exportAssetUuidPattern, hasCompressedFileSignature, maxCssImportDepth, mimeTypePattern, redactProjectServeAccessToken, resolveExportAssetUrl } from "./standalone-html";

/** `@import` 规则：1-5 是各种写法里的地址，6 是后面的媒体、层、supports 条件。 */
export const cssImportRulePattern =
  /@import\s+(?:url\(\s*(?:"([^"]+)"|'([^']+)'|([^)"'\s][^)]*?))\s*\)|"([^"]+)"|'([^']+)')([^;]*);/gi;
/** 样式里的 `url(...)`（跳过 data:、blob: 与锚点），1-3 是各种写法里的地址。 */
export const cssAssetUrlPattern =
  /url\(\s*(?:"(?!data:|blob:|#)([^"]+)"|'(?!data:|blob:|#)([^']+)'|(?!['"]|data:|blob:|#)([^)]+?))\s*\)/gi;
/** 内联到 `<style>` 里时，把 `</style` 转义成 `<\/style`，避免提前结束标签。 */
export function escapeExportStyleClosingTag(css: string): string {
  return css.replace(/<\/(style)/gi, "<\\/$1");
}
/** 内联到 `<script>` 里时，把所有 `</` 转义成 `</`。 */
export function escapeExportScriptClosingTags(script: string): string {
  return script.replace(/<\//g, "<\\u002F");
}
/** 把 `@import` 后面的条件（`layer`、`supports()`、媒体查询）包成 `@layer`/`@supports`/`@media` 块套在被导入的样式外。 */
export function wrapImportedCssConditions(css: string, conditions: string): string {
  conditions = conditions.trim();
  if (!conditions) return css;
  let value: string | null = null,
    supportsCondition: string | null = null,
    layerMatch = /^layer(?=\s|$|\()(?:\(([^)]*)\))?\s*/i.exec(conditions);
  layerMatch &&
    ((value = (layerMatch[1] ?? "").trim()),
    (conditions = conditions.slice(layerMatch[0].length)));
  let supportsMatch = /^supports\(/i.exec(conditions);
  if (supportsMatch) {
    let index = 0,
      conditionEnd = supportsMatch[0].length - 1;
    for (; conditionEnd < conditions.length; conditionEnd++)
      if (conditions[conditionEnd] === "(") index++;
      else if (conditions[conditionEnd] === ")" && --index === 0) {
        conditionEnd++;
        break;
      }
    supportsCondition = conditions.slice(supportsMatch[0].length - 1, conditionEnd);
    conditions = conditions.slice(conditionEnd);
  }
  let mediaCondition = conditions.trim();
  mediaCondition &&
    (css = `@media ${mediaCondition} {
${css}
}`);
  supportsCondition &&
    (css = `@supports ${supportsCondition} {
${css}
}`);
  value !== null &&
    (css = value
      ? `@layer ${value} {
${css}
}`
      : `@layer {
${css}
}`);
  return css;
}
/**
 * 把样式里的 `@import` 递归内联（最深 `maxCssImportDepth` 层，超过的原样保留），
 * 再处理资源地址：`inlineMode` 为 `"data"` 时改成 data URL，否则改成资源 ID 并登记到 `assets`。
 * 取不到的 `@import` 保留原文；`warnings` 收集需要提示用户的问题。
 */
export async function inlineExportCssImports(
  css: string,
  path: string,
  resolveAsset: ExportAssetResolver,
  assets: Map<string, EmbeddedExportAsset>,
  depth: number,
  inlineMode: string | undefined,
  warnings: string[],
): Promise<string> {
  if (depth >= maxCssImportDepth) return css;
  let items: { full: string; content: string }[] = [];
  for (let value of css.matchAll(cssImportRulePattern)) {
    let importUrl = (value[1] ?? value[2] ?? value[3] ?? value[4] ?? value[5]) as string,
      scheme = importUrl
        .slice(0, importUrl.indexOf(":") + 1)
        .toLowerCase();
    if (scheme === "data:" || scheme === "blob:") continue;
    let assetUrl = resolveExportAssetUrl(importUrl, path),
      asset = await resolveAsset(assetUrl);
    if (asset) {
      let importedCss = new TextDecoder().decode(asset.data);
      importedCss = await inlineExportCssImports(
        importedCss,
        assetUrl,
        resolveAsset,
        assets,
        depth + 1,
        inlineMode,
        warnings,
      );
      importedCss = wrapImportedCssConditions(importedCss, value[6] || "");
      items.push({
        full: value[0],
        content: importedCss,
      });
    }
  }
  for (let value of items)
    css = css.split(value.full).join(value.content);
  return inlineMode === "data"
    ? inlineExportCssAssetUrls(css, path, resolveAsset, assets, warnings)
    : replaceCssAssetUrlsWithIds(css, path, resolveAsset, assets);
}
/** 把样式里的 `url(...)` 换成资源 ID（`url("<uuid>#fragment")`），资源登记到 `assets`；已是 ID 或取不到的保持原样。 */
export async function replaceCssAssetUrlsWithIds(
  css: string,
  path: string,
  resolveAsset: ExportAssetResolver,
  assets: Map<string, EmbeddedExportAsset>,
): Promise<string> {
  let items: { original: string; replacement: string }[] = [],
    value: RegExpExecArray | null;
  for (
    cssAssetUrlPattern.lastIndex = 0;
    (value = cssAssetUrlPattern.exec(css)) !== null;

  ) {
    let assetUrl = (value[1] ?? value[2] ?? value[3]) as string;
    if (exportAssetUuidPattern.test(assetUrl.split("#")[0])) continue;
    let fragmentIndex = assetUrl.indexOf("#"),
      fragment = fragmentIndex >= 0 ? assetUrl.slice(fragmentIndex) : "",
      resolvedUrl = resolveExportAssetUrl(assetUrl, path),
      assetId: string;
    if (assets.has(resolvedUrl)) assetId = assets.get(resolvedUrl)!.uuid;
    else {
      let asset = await resolveAsset(resolvedUrl);
      if (!asset) continue;
      assetId = crypto.randomUUID();
      assets.set(resolvedUrl, {
        uuid: assetId,
        data: asset.data,
        mime: asset.mime,
      });
    }
    items.push({
      original: value[0],
      replacement: `url("${assetId}${fragment}")`,
    });
  }
  for (let replacement of items)
    css = css.split(replacement.original).join(replacement.replacement);
  return css;
}
/**
 * 把样式里的 `url(...)` 换成 data URL。资源字节里带项目服务访问令牌的不内联并往 `warnings` 追加提示；
 * 取不到的保持原样。
 */
export async function inlineExportCssAssetUrls(
  css: string,
  path: string,
  resolveAsset: ExportAssetResolver,
  assets: Map<string, EmbeddedExportAsset>,
  warnings: string[],
): Promise<string> {
  let items: { original: string; replacement: string }[] = [],
    values = new Set<string>(),
    value: RegExpExecArray | null;
  for (
    cssAssetUrlPattern.lastIndex = 0;
    (value = cssAssetUrlPattern.exec(css)) !== null;

  ) {
    let assetUrl = (value[1] ?? value[2] ?? value[3]) as string,
      fragmentIndex = assetUrl.indexOf("#"),
      fragment = fragmentIndex >= 0 ? assetUrl.slice(fragmentIndex) : "",
      resolvedUrl = resolveExportAssetUrl(
        assetUrl.split("#")[0],
        path,
      );
    if (values.has(resolvedUrl)) continue;
    let entry: ExportAsset | null | undefined = assets.get(resolvedUrl);
    entry || (entry = await resolveAsset(resolvedUrl));
    if (!entry) {
      values.add(resolvedUrl);
      continue;
    }
    let mimeType = entry.mime.split(";")[0].trim().toLowerCase();
    if (
      !(
        alreadyCompressedExportMimeTypes.has(mimeType) &&
        hasCompressedFileSignature(entry.data)
      ) &&
      containsProjectServeAccessToken(
        new TextDecoder().decode(entry.data),
      )
    ) {
      warnings.push(
        `serve token not removed: asset "${redactProjectServeAccessToken(resolvedUrl)}" referenced from a stylesheet ships bytes matching a project serve access token — the published file may carry a live access token`,
      );
      values.add(resolvedUrl);
      continue;
    }
    let dataMimeType = mimeTypePattern.test(mimeType)
      ? mimeType
      : "application/octet-stream";
    items.push({
      original: value[0],
      replacement: `url("data:${dataMimeType};base64,${encodeBinaryBase64(entry.data)}${fragment}")`,
    });
  }
  for (let replacement of items)
    css = css.split(replacement.original).join(replacement.replacement);
  return css;
}
