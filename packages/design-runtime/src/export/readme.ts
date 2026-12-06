/** 导出里没能带上的上传文件：引用、用到它的文件和原因。 */
export interface MissingExportAsset {
  ref: string;
  usedIn: string[];
  why: string;
}

/** README 里说明上传文件所需的信息。 */
export interface ReadmeAssets {
  /** `assets/` 下导出的文件 */
  entries: readonly unknown[];
  /** 设计里引用了上传文件 */
  mentionsUploads: boolean;
  missing: readonly MissingExportAsset[];
}

/** 导出 zip 里的 README.md：说明这是参考稿、包含哪些文件、怎么查看。`files` 是画板文件名。 */
export function designExportReadme(title: string, files: string, scripts: readonly string[], assets: ReadmeAssets): string {
  return [
    "# " + title + " \u2014 design reference",
    "",
    "This is a design mockup created in a visual design tool, exported as a",
    "standalone page. Treat it as a REFERENCE MOCKUP, not production code:",
    "the markup and inline styles carry the design's precise values \u2014 colors,",
    "font sizes, spacing, radii, shadows, layout \u2014 which an implementation",
    "should replicate faithfully in its own components and styling system",
    "rather than copy wholesale.",
    "",
    "## Contents",
    "",
    "- `" + files + "` \u2014 the artboard (a Design Component: an `<x-dc>`",
    "  template + a small logic class). The values to replicate live in its",
    '  inline `style="\u2026"` attributes and the `<helmet><style>` block.',
    ...scripts.map(
      (reference) =>
        "- `" + reference + "` \u2014 referenced resource",
    ),
    ...(assets.entries.length > 0
      ? [
          "- `assets/` \u2014 files uploaded to the design (images, fonts, media)",
        ]
      : []),
    "- `support.js`, `vendor/react*.js` \u2014 the runtime that renders the",
    "  component in a browser; not part of the design.",
    "",
    ...uploadedAssetsReadmeSection(assets),
    "## Viewing",
    "",
    "Serve the folder (e.g. `python3 -m http.server`) and open `" +
      files +
      "`;",
    "some browsers block the scripts over file://.",
    "",
  ].join(`
`);
}
/** README 里"上传文件"一节；设计没引用上传文件时为空。 */
export function uploadedAssetsReadmeSection(assets: ReadmeAssets): string[] {
  if (!assets.mentionsUploads) return [];
  const items: string[] = [
    "## Uploaded files",
    "",
    "Images, fonts and media uploaded to the design are written once each under",
    "`assets/` \u2014 " +
      String(assets.entries.length) +
      " in this export \u2014 and the exported files refer to them there. A",
    "reference a script puts together while the page runs (for example",
    '`"/_blob/" + id`) is not rewritten and does not load from this folder.',
    "",
  ];
  assets.missing.length > 0 &&
    items.push(
      "### Missing from this export",
      "",
      "These uploaded files could not be included, so wherever the design uses",
      "them they do not load. Exporting again may pick them up.",
      "",
      ...assets.missing.map(
        (finding) =>
          "- `" +
          finding.ref +
          "` (used in " +
          finding.usedIn
            .map((name) => "`" + name + "`")
            .join(", ") +
          ") \u2014 " +
          finding.why,
      ),
      "",
    );
  return items;
}
/** 导出完成提示里的补充句：有上传文件没带上时说明数量；都带上时为 undefined。 */
export function missingExportAssetSuffix(missingAssets: readonly unknown[]): string | undefined {
  if (missingAssets.length !== 0)
    return missingAssets.length === 1
      ? "but one uploaded file could not be included. README.md in the zip names it and says why."
      : "but " +
          String(missingAssets.length) +
          " uploaded files could not be included. README.md in the zip lists them and says why.";
}
