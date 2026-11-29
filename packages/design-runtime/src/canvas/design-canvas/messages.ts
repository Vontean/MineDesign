import { uiMessage } from "@minedesign/contracts/ui-messages";
import type { Dynamic } from "../../runtime-types";

/**
 * 画布的提示文案。
 *
 * 全部是读取时取值的函数：运行时切换 editor:locale 后，下一次调用就是新语言。
 * 不要在模块启动时缓存结果。
 */
export const canvasNeedsPageMessage = (): string => uiMessage("canvas.designCanvas.aCanvasNeedsAtLeast");
export const fitArtboardsLabel = (): string => uiMessage("canvas.designCanvas.fitArtboards");
export const loosePieceRenameHint = (): string => uiMessage("canvas.designCanvas.aLoosePieceShowsNo");
export const staleDeleteFailureMessage = (name?: Dynamic): string =>
  uiMessage("canvas.designCanvas.nothingWasDeletedOnlyPage", { name: String(name) });
export const singleArtboardPngCopyMessage = (): string => uiMessage("canvas.designCanvas.selectJustOneArtboardTo");
export const singleArtboardSvgCopyMessage = (): string => uiMessage("canvas.designCanvas.selectJustOneArtboardTo2");
export const staticArtboardPlaybackMessage = (): string =>
  uiMessage("canvas.designCanvas.onlyPrototypeArtboardsMarkedInteractive");
export const loosePiecePlaybackMessage = (): string => uiMessage("canvas.designCanvas.aLoosePieceDoesnT");
export const pageHasNoArtboardsMessage = (): string => uiMessage("canvas.designCanvas.thisPageHasNoArtboards");
export const existingThumbnailMessage = (): string => uiMessage("canvas.designCanvas.thisArtboardIsAlreadyThe");
export const oversizedThumbnailMessage = (): string => uiMessage("canvas.designCanvas.thisArtboardIsTooLarge");
export const exportAlreadyRunningMessage = (): string => uiMessage("canvas.designCanvas.anotherExportIsStillRunning");
