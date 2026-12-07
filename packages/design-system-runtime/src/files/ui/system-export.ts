import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { ArtifactDownloadOutcome } from "../../contracts/application";
import type { ParsedDesignSystem } from "../../contracts";
import { collectDownloadFiles, createStoredZip, downloadZipBaseName, saveDownloadFile, unsupportedDownloadMessage } from "../../editor/asset-upload";
import { get_DOWNLOADS_UNAVAILABLE_MESSAGE } from "../../editor/download-permission";
import { showEditorNotification } from "../../editor/editable-name";
import { DESIGN_SYSTEM_PATHS } from "../../model/file-policy";
import { generateNamedTokensCss } from "../../model/tokens";

/**
 * 下载结果对应的提示文案：取消、被宿主拦下、不支持或失败、成功。
 * 成功时为「已下载」加文件名与可选后缀。
 */
function artifactDownloadResultMessage(
  name: string,
  result: ArtifactDownloadOutcome,
  suffix = "",
): string {
  if (result.outcome === "declined") {
    return uiMessage("design-system.designSystemApp.downloadCancelled");
  }
  if (result.outcome === "withheld") {
    return get_DOWNLOADS_UNAVAILABLE_MESSAGE();
  }
  if (result.outcome === "refused" || result.outcome === "failed") {
    return unsupportedDownloadMessage(name, result.shell.code);
  }
  return uiMessage("design-system.designSystemApp.downloaded") + name + suffix;
}
/**
 * 导出当前设计系统：tokens.json、tokens.css、README.md 直接保存，zip 打包全部文件。
 * 结果经编辑器通知告知用户；zip 打包期间通过 onBusy 通知调用方。
 * @param value 当前设计系统快照
 * @param format 导出格式
 * @param onBusy zip 开始（true）与结束（false）时调用
 */
function exportDesignSystem(
  value: ParsedDesignSystem & { title: string },
  format: "tokens" | "css" | "readme" | "zip",
  onBusy: (busy: boolean) => void,
): void {
  if (format === "tokens") {
    saveDownloadFile(
      "tokens.json",
      value.files[DESIGN_SYSTEM_PATHS.tokens] ??
        `{}
`,
      "application/json",
    ).then((result) =>
      showEditorNotification(
        artifactDownloadResultMessage("tokens.json", result),
      ),
    );
    return;
  }
  if (format === "css") {
    saveDownloadFile(
      "tokens.css",
      generateNamedTokensCss(value.tokens, value.title),
      "text/css",
    ).then((result) =>
      showEditorNotification(
        artifactDownloadResultMessage("tokens.css", result),
      ),
    );
    return;
  }
  if (format === "readme") {
    saveDownloadFile(
      "README.md",
      value.readme,
      "text/markdown",
    ).then((result) =>
      showEditorNotification(
        artifactDownloadResultMessage("README.md", result),
      ),
    );
    return;
  }
  onBusy(true);
  let archiveName = downloadZipBaseName(value.title) + ".zip";
  collectDownloadFiles(
    value.files,
    value.tokens,
    value.title,
    value.storage,
  )
    .then(
      async ({ entries: entries, skipped: skipped }): Promise<void> => {
        let saveResult = await saveDownloadFile(
          archiveName,
          createStoredZip(entries),
          "application/zip",
        );
        showEditorNotification(
          artifactDownloadResultMessage(
            archiveName,
            saveResult,
            " — " +
              String(entries.length) +
              " files" +
              (skipped.length > 0
                ? " (" +
                  String(skipped.length) +
                  " stored elsewhere are listed in manifest.json only)"
                : ""),
          ),
        );
      },
    )
    .finally(() => onBusy(false));
}

export { artifactDownloadResultMessage, exportDesignSystem };
