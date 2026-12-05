import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { Artboard } from "../contracts/canvas";
import type { ExportArtboard } from "../contracts/export";
import { imageCaptureScaleOptions } from "../editor/capture/paper-and-scale";
import type { FlowExportOptions } from "../editor/capture/paper-and-scale";
import { getArtboardCaptureMode } from "../editor/capture/warnings";

/** 选择画板的导出种类：单张 PNG、多张 PNG（zip）、PDF。 */
/** 选择导出时用到的画板字段：文件、标题与尺寸（及决定导出方式的字段）。 */
export type PickableArtboard = Pick<Artboard, "file" | "title"> & ExportArtboard;

export type ExportPickKind = "png" | "pngs" | "pdf";

/** 选择过程的状态：已选画板文件、导出倍率、是否已确认并在导出中。 */
export interface ExportPickSession {
  kind: ExportPickKind;
  picked: Set<string>;
  scale: number;
  busy: boolean;
}

/** 用户确认后的选择结果。 */
export interface ExportPickChoice {
  files: string[];
  scale: number;
  /** 取消或被取代时中止 */
  signal: AbortSignal;
}

/** 倍率选项：是否可选，以及按钮上的提示。 */
export interface ExportScaleOption {
  offered: boolean;
  readonly title: string;
}

/** 选择画板超过这段毫秒数没有确认就作废。 */
export const canvasExportMaxDurationMs = 2e5;

export const exportPickerAriaLabels: Record<ExportPickKind, string> = {
  png: "Export an artboard as PNG",
  pngs: "Export artboards as PNG",
  pdf: "Export artboards as PDF",
};

/** 只有单张 PNG 一次只能选一张。 */
export const exportSupportsMultipleArtboards = (kind: ExportPickKind): boolean => kind !== "png";
/** PDF 不分倍率。 */
export const exportSupportsScale = (kind: ExportPickKind): boolean => kind !== "pdf";

/** 交互导出的截止时间：至少再给 55 秒，从开始起最长 265 秒。 */
export function interactiveExportDeadline(startedAt: number, now: number = Date.now()): number {
  return Math.max(now + 55e3, startedAt + 265e3);
}

export function exportArtboardTitle(artboard: PickableArtboard): string {
  return artboard.title ?? artboard.file.replace(/\.dc\.html$/, "");
}

export function exportChosenCountLabel(count: number, total: number): string {
  return count > 0 && count < total ? String(count) + " of " + String(total) : String(count);
}

/**
 * 进入选择时默认选中的画板文件。
 * PDF 在聚焦某张时全选；否则依次取聚焦的、已选中的（PNG 多选时清空）、当前页的第一张。
 */
export function initialExportPickedFiles(
  format: ExportPickKind,
  artboards: readonly PickableArtboard[],
  focusedFile: string | null,
  selectedFiles: ReadonlySet<string>,
  pageId: string | null,
): Set<string> {
  if (focusedFile !== null && format === "pdf") return new Set(artboards.map((artboard) => artboard.file));
  const focused = focusedFile === null ? undefined : artboards.find((artboard) => artboard.file === focusedFile);
  if (focused) return new Set([focused.file]);
  const initialSelection = artboards.filter((artboard) => selectedFiles.has(artboard.file)).map((artboard) => artboard.file);
  if (format === "pdf") return new Set(initialSelection.length > 0 ? initialSelection : artboards.map((artboard) => artboard.file));
  if (initialSelection.length > 0) return new Set(format === "png" && initialSelection.length > 1 ? [] : initialSelection);
  const defaultArtboard = (pageId === null ? undefined : artboards.find((artboard) => artboard.file === pageId)) ?? artboards[0];
  return new Set(defaultArtboard ? [defaultArtboard.file] : []);
}

/** 点选一张画板：单选种类直接换成它，多选种类切换选中。 */
export function toggleExportPickedFile(format: ExportPickKind, picked: ReadonlySet<string>, file: string): Set<string> {
  if (!exportSupportsMultipleArtboards(format)) return new Set([file]);
  const values = new Set(picked);
  values.delete(file) || values.add(file);
  return values;
}

export function pickedExportArtboards(artboards: readonly PickableArtboard[], pickedFiles: ReadonlySet<string>): PickableArtboard[] {
  return artboards.filter((artboard) => pickedFiles.has(artboard.file));
}

/** 这个倍率下画板能否导出（1x 总是可以）。 */
export function artboardSupportsExportScale(artboard: PickableArtboard | undefined, scale: number): boolean {
  return (
    scale === 1 ||
    artboard === undefined ||
    imageCaptureScaleOptions(artboard.w, artboard.h).some((scaleOption) => scaleOption.scale === scale && scaleOption.fits)
  );
}

/** 默认倍率：有画板（或指定文件）放不下 2x 时用 1x，否则 2x。 */
export function initialExportScale(artboards: readonly PickableArtboard[], file: string | null): number {
  return artboards.some((artboard) => artboard.file === file || !artboardSupportsExportScale(artboard, 2)) ? 1 : 2;
}

/** 画板太大，连 2x 以内都放不下，导出时会被缩小。 */
export function artboardNeedsScaledDownExport(artboard: PickableArtboard): boolean {
  return !imageCaptureScaleOptions(artboard.w, artboard.h).some((scaleOption) => scaleOption.fits && scaleOption.scale <= 2);
}

/** 某个倍率按钮能否点击，以及它的提示文字（取决于已选的画板与抓取方式）。 */
export function describeExportScaleOption(
  artboards: readonly PickableArtboard[],
  scale: number,
  captureOptions: FlowExportOptions = {},
): ExportScaleOption {
  const [value] = artboards;
  if (value === undefined)
    return {
      offered: true,
      get title() {
        return uiMessage("canvas.picker.exportAt", { scale: String(scale) });
      },
    };
  if (artboards.length > 1) {
    const unsupportedArtboard = artboards.find((artboard) => !artboardSupportsExportScale(artboard, scale));
    if (unsupportedArtboard)
      return {
        offered: false,
        get title() {
          return "“" + exportArtboardTitle(unsupportedArtboard) + "” is too large to export at " + String(scale) + "\xD7";
        },
      };
    const oversizedArtboard = artboards.find(artboardNeedsScaledDownExport);
    return oversizedArtboard
      ? {
          offered: true,
          get title() {
            return "“" + exportArtboardTitle(oversizedArtboard) + "” exports smaller than full size: it is over the capture limit";
          },
        }
      : {
          offered: true,
          get title() {
            return "Export " + String(artboards.length) + " artboards at " + String(scale) + "\xD7";
          },
        };
  }
  const singleArtboardScale = imageCaptureScaleOptions(value.w, value.h).find((scaleOption) => scaleOption.scale === scale);
  return singleArtboardScale?.fits
    ? {
        offered: true,
        get title() {
          return (
            String(singleArtboardScale.outW) +
            (getArtboardCaptureMode(value, captureOptions) === "full" ? " px wide, full length" : " \xD7 " + String(singleArtboardScale.outH) + " px")
          );
        },
      }
    : scale === 1
      ? {
          offered: true,
          get title() {
            return uiMessage("canvas.picker.exportsSmallerThanFullSizeThisArtboardIsOverTheCaptureLimit");
          },
        }
      : {
          offered: false,
          get title() {
            return "This artboard is too large to export at " + String(scale) + "\xD7";
          },
        };
}

/** 读屏播报用：已选了哪些画板。 */
export function exportPickedArtboardsLabel(format: ExportPickKind, picked: readonly PickableArtboard[], total: number): string {
  if (format === "png") return picked[0] ? "“" + exportArtboardTitle(picked[0]) + "” chosen" : "No artboard chosen";
  const length = picked.length;
  return length === 0
    ? "No artboards chosen"
    : length === total && total > 1
      ? "All " + String(total) + " artboards chosen"
      : exportChosenCountLabel(length, total) + (length < total ? " artboards chosen" : " artboard chosen");
}

/** 选择条的提示语与确认按钮文字。 */
export function exportPickerInstructions(
  format: ExportPickKind,
  pickedCount: number,
  total: number,
): { readonly hint: string; action: string } {
  return format === "png"
    ? {
        get hint() {
          return uiMessage("canvas.picker.chooseAnArtboardToExport");
        },
        action: "Export PNG",
      }
    : format === "pngs"
      ? {
          get hint() {
            return uiMessage("canvas.picker.chooseArtboardsToExport");
          },
          action:
            pickedCount > 1
              ? "Export " + exportChosenCountLabel(pickedCount, total) + " PNGs (.zip)"
              : pickedCount === 1 && total > 1
                ? "Export 1 of " + String(total) + " as PNG"
                : "Export PNG",
        }
      : {
          get hint() {
            return uiMessage("canvas.picker.chooseArtboardsToInclude");
          },
          action: pickedCount === 0 ? "Export PDF" : "Export " + exportChosenCountLabel(pickedCount, total) + " as PDF",
        };
}

/** 确认时实际使用的倍率：已选画板里有放不下当前倍率的就退回 1x。 */
export function validExportSessionScale(session: Pick<ExportPickSession, "picked" | "scale">, artboards: readonly PickableArtboard[]): number {
  return pickedExportArtboards(artboards, session.picked).every((artboard) => artboardSupportsExportScale(artboard, session.scale)) ? session.scale : 1;
}
