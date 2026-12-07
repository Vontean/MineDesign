import { uiMessage } from "@minedesign/contracts/ui-messages";
import { initializeCdsIndex } from "@minedesign/cds/index";
import type { ExportArtboard } from "../contracts/export";
import { getArtboardPaperSize, imageCaptureScaleOptions, isFlowExport, paperHeightForWidth, paperSizes } from "../editor/capture/paper-and-scale";
import type { FlowExportOptions } from "../editor/capture/paper-and-scale";
import { getArtboardCaptureMode } from "../editor/capture/warnings";
import { initializePlatformCdsIsland } from "../platform/cds-island";

/** 导出菜单需要的画板字段：文件名、尺寸与决定导出方式的字段。 */
export type MenuArtboard = ExportArtboard & { file: string };

/** 画板导出菜单里的一项；`label` 与 `description` 随界面语言取当前值。 */
export interface ExportMenuItem {
  readonly label: string;
  readonly description?: string;
  disabled?: boolean;
  readonly disabledReason?: string;
  separatorBefore?: boolean;
  onSelect?: () => void;
}

/** 菜单里各导出动作的回调；没提供的动作不出现在菜单里。 */
export interface ExportMenuCallbacks {
  onExportArtboard?: (file: string, scale: number) => void;
  onExportArtboardPdf?: (file: string) => void;
  onExportArtboardHtmlZip?: (file: string) => void;
  onExportAllArtboardsPdf?: () => void;
  onExportSelectedArtboardsPdf?: () => void;
}

export const exportSelectionHint = "Select two or more artboards to export only those.";
export const noExportableArtboardsMessage = "Nothing to export on this page — loose pieces aren’t pages.";

/** 选中的画板里能导出的（无边框的不是页面，排除）。 */
export function selectedExportableArtboards<T extends MenuArtboard>(artboards: readonly T[], pickedFiles: ReadonlySet<string>): T[] {
  return artboards.filter((artboard) => !artboard.frameless && pickedFiles.has(artboard.file));
}

/**
 * 某张画板的导出菜单：PNG 1x/2x、PDF、HTML zip，以及全部/所选画板的 PDF。
 * 画板不存在或没有 `onExportArtboard` 回调时返回空数组。
 */
export function artboardExportMenuItems(
  file: string,
  artboards: readonly MenuArtboard[],
  callbacks: ExportMenuCallbacks,
  pickedFiles: ReadonlySet<string> = new Set(),
  exportOptions: FlowExportOptions = {},
): ExportMenuItem[] {
  const value = artboards.find((candidate) => candidate.file === file);
  if (!value || !callbacks.onExportArtboard) return [];
  const onExportArtboard = callbacks.onExportArtboard;
  const scaleOptions = imageCaptureScaleOptions(value.w, value.h);
  const callback = (scale: number): ExportMenuItem => {
    const selectedScale = scaleOptions.find((option) => option.scale === scale);
    return {
      get label() { return (("PNG ") + (String(scale))) + ("\xD7"); },
      get description() { return selectedScale ? (String(selectedScale.outW) + (getArtboardCaptureMode(value, exportOptions) === "full"
            ? " px wide, full length"
            : " \xD7 " + String(selectedScale.outH) + " px") + (selectedScale.fits ? "" : " — too large")) : (undefined); },
      disabled: selectedScale ? !selectedScale.fits : false,
      onSelect: () => onExportArtboard(file, scale),
    };
  };
  const exportableArtboards = artboards.filter((artboard) => !artboard.frameless);
  const length = exportableArtboards.length;
  const getPaginationMode = (artboard: MenuArtboard): "page" | "pages" | "scrolls" =>
    isFlowExport(artboard, exportOptions)
      ? artboard.print === "flow" || artboard.h > paperHeightForWidth(artboard.w, getArtboardPaperSize(artboard))
        ? "pages"
        : "scrolls"
      : "page";
  const formatPaperSize = (artboard: MenuArtboard): string => paperSizes[getArtboardPaperSize(artboard)].label + " pages";
  const items: ExportMenuItem[] = [callback(1), callback(2)];
  if (callbacks.onExportArtboardPdf) {
    const onExportArtboardPdf = callbacks.onExportArtboardPdf;
    const paginationMode = getPaginationMode(value);
    items.push({
      label: "PDF (.pdf)",
      get description() { return paginationMode === "page" ? ("One page at this artboard’s size") : (paginationMode === "pages" ? (("Paginated onto ") + (formatPaperSize(value))) : ((("One page, or ") + (formatPaperSize(value))) + (" if it scrolls"))); },
      onSelect: () => onExportArtboardPdf(file),
    });
  }
  if (callbacks.onExportArtboardHtmlZip) {
    const onExportArtboardHtmlZip = callbacks.onExportArtboardHtmlZip;
    items.push({
      label: "HTML (.zip)",
      get description() { return uiMessage("canvas.artboardMenu.pageItsImagesAndRuntime"); },
      onSelect: () => onExportArtboardHtmlZip(file),
    });
  }
  if (callbacks.onExportAllArtboardsPdf) {
    const onExportAllArtboardsPdf = callbacks.onExportAllArtboardsPdf;
    items.push({
      get label() { return uiMessage("canvas.artboardMenu.allArtboardsPdf"); },
      get description() { return length === 1 ? ((
              {
                page: "1 artboard, one PDF page",
                pages: "1 artboard, paginated onto " + formatPaperSize(exportableArtboards[0]),
                scrolls:
                  "1 artboard: one page, or " +
                  formatPaperSize(exportableArtboards[0]) +
                  " if it scrolls",
              }
            )[getPaginationMode(exportableArtboards[0])]) : (length === 0 ? (undefined) : ("All " + String(length) + " artboards in order of canvas position")); },
      separatorBefore: true,
      disabled: length === 0,
      disabledReason: noExportableArtboardsMessage,
      onSelect: () => onExportAllArtboardsPdf(),
    });
  }
  if (callbacks.onExportSelectedArtboardsPdf) {
    const onExportSelectedArtboardsPdf = callbacks.onExportSelectedArtboardsPdf;
    const selectedCount = selectedExportableArtboards(artboards, pickedFiles).length;
    const hasMultipleSelected = selectedCount >= 2;
    items.push({
      get label() { return uiMessage("canvas.artboardMenu.selectedArtboardsPdf"); },
      get description() { return hasMultipleSelected ? ((String(selectedCount)) + (" artboards in order of canvas position")) : (undefined); },
      separatorBefore: !callbacks.onExportAllArtboardsPdf,
      disabled: !hasMultipleSelected,
      disabledReason: exportSelectionHint,
      onSelect: hasMultipleSelected ? () => onExportSelectedArtboardsPdf() : undefined,
    });
  }
  return items;
}

// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 initializeCdsIndex、initializePlatformCdsIsland）
export function installExportArtboardMenu(): () => void {
  return () => {
    // 菜单用到的控件与容器，按原有顺序在此初始化
    initializeCdsIndex();
    initializePlatformCdsIsland();
  };
}
