import { useEffect, useMemo, useState, type DragEvent } from "react";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { DialogDialogRootTriggerPopupConfig } from "@minedesign/cds/dialog/dialog";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { DisabledReasonTooltip } from "@minedesign/cds/tooltip/tooltip";
import { npm_useEventListener_bc } from "../dependencies";
import { exportDeliveryEventName, type ExportDelivery } from "../editor/capture/delivery";
import { useToast } from "../editor/chrome/toast";
import { CdsIsland, initializePlatformCdsIsland } from "../platform/cds-island";
import { hasDownloadCapability, isSavableDownloadName, saveThroughHost } from "../platform/host-downloads";
import { useUiLocale } from "../ui-locale.ts";

const chromeOrEdgeMayNotWorkMessage = "Chrome or Edge; may not work in the desktop app";
const dragFileOutHint =
  "Drag the file out of this window onto your desktop or a folder instead (" + chromeOrEdgeMayNotWorkMessage + ").";
const dragDownloadPrompt = "Drag this out of the window onto your desktop or a folder (" + chromeOrEdgeMayNotWorkMessage + ").";
/** 宿主拒绝保存时，这些原因说明宿主不接受这个文件或这类文件。 */
const hostRefusalReasons = new Set([
  "rejected_extension",
  "extension_not_enabled",
  "too_large",
  "not_granted",
  "capability_disabled",
  "capability_removed",
]);

/** data URL 解码成 Blob（MIME 取自头部）。格式不对会抛出。 */
function decodeExportDeliveryBlob(dataUrl: string): Blob {
  const value = dataUrl.indexOf(",");
  const header = dataUrl.slice(0, value);
  const mimeType = header.slice(5, header.indexOf(";") >= 0 ? header.indexOf(";") : header.length);
  const binaryData = atob(dataUrl.slice(value + 1));
  const bytes = new Uint8Array(binaryData.length);
  for (let index = 0; index < binaryData.length; index++) bytes[index] = binaryData.charCodeAt(index);
  return new Blob([bytes], { type: mimeType });
}

/** 宿主不肯保存时给用户的说明，并告诉用户可以把文件拖出窗口。 */
function exportDeliveryFailureMessage(reason: string | undefined, fileName: string, byteSize: number): string {
  const value = fileName.lastIndexOf(".");
  const fileTypeLabel = value === -1 ? "this kind of file" : fileName.slice(value) + " files";
  switch (reason) {
    case "rejected_extension":
      return "This host can’t save " + fileTypeLabel + ". " + dragFileOutHint;
    case "extension_not_enabled":
      return "This host can’t save " + fileTypeLabel + " yet. " + dragFileOutHint;
    case "too_large":
      return (
        "This host wouldn’t save " +
        fileName +
        " at " +
        (Math.ceil((byteSize / (1024 * 1024)) * 10) / 10).toFixed(1) +
        " MB. " +
        dragFileOutHint
      );
    case "rate_limited":
      return (
        "The save didn’t go through (another prompt may be open). Try Download again, or drag the file out of this window instead (" +
        chromeOrEdgeMayNotWorkMessage +
        ")."
      );
    default:
      return "The save didn’t go through. " + dragFileOutHint;
  }
}

/**
 * 导出完成后的"导出已就绪"对话框：监听 `exportDeliveryEventName` 事件，列出文件，提供下载与拖出窗口。
 * 在应用根部渲染一次。
 */
export function useExportDeliveries() {
  const [value, deliveries] = useState<ExportDelivery[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  npm_useEventListener_bc(exportDeliveryEventName, (event) => {
    const detail = event.detail;
    deliveries((previousDeliveries) => [
      ...(isOpen ? previousDeliveries.filter((delivery) => delivery.filename !== detail.filename) : []),
      detail,
    ]);
    setIsOpen(true);
  });
  return (
    <CdsIsland density={"compact"} className={"contents"}>
      <DialogDialogRootTriggerPopupConfig.Root
        open={isOpen}
        onOpenChange={setIsOpen}
        onOpenChangeComplete={(open: boolean) => {
          open || deliveries([]);
        }}
      >
        <DialogDialogRootTriggerPopupConfig.Popup
          data-testid={"export-delivery-dialog"}
        >
          <DialogDialogRootTriggerPopupConfig.Header>
            {value.length === 1 ? (uiMessage("canvas.deliveryUi.exportReady")) : (uiMessage("canvas.deliveryUi.exportsReady", { count: String(String(value.length)) }))}
          </DialogDialogRootTriggerPopupConfig.Header>
          <div className={"flex max-h-[60vh] flex-col gap-2 overflow-auto"}>
            {value.map((delivery) => (
              <ExportDeliveryNotice key={delivery.filename} delivery={delivery} />
            ))}
          </div>
        </DialogDialogRootTriggerPopupConfig.Popup>
      </DialogDialogRootTriggerPopupConfig.Root>
    </CdsIsland>
  );
}

function ExportDeliveryNotice({ delivery }: { delivery: ExportDelivery }) {
  useUiLocale();
  const { showToast: value } = useToast();
  const isDataUrl = delivery.file == null;
  const blob = useMemo((): Blob => {
    if (delivery.file) return delivery.file.blob;
    try {
      return decodeExportDeliveryBlob(delivery.url);
    } catch {
      return new Blob([], { type: "application/octet-stream" });
    }
  }, [delivery]);
  const mimeType = delivery.file?.mime ?? delivery.mime ?? blob.type;
  const downloadUrl = useMemo(() => URL.createObjectURL(new Blob([blob], { type: "application/octet-stream" })), [blob]);
  useEffect(() => () => URL.revokeObjectURL(downloadUrl), [downloadUrl]);
  const sizeKb = Math.max(1, Math.round(blob.size / 1024));
  const [isBusy, setIsBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const canSaveThroughHost = hasDownloadCapability();
  const downloadName =
    delivery.filename
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "export";
  const callback = (dragEvent: DragEvent): void => {
    dragEvent.dataTransfer.effectAllowed = "copy";
    dragEvent.dataTransfer.setData("DownloadURL", mimeType + ":" + downloadName + ":" + downloadUrl);
  };
  const deliveryReason = refusal ?? delivery.refusal;
  const disabledReason =
    !canSaveThroughHost || deliveryReason === "rate_limited"
      ? undefined
      : isSavableDownloadName(downloadName)
        ? deliveryReason !== undefined && hostRefusalReasons.has(deliveryReason)
          ? exportDeliveryFailureMessage(deliveryReason, downloadName, blob.size)
          : undefined
        : exportDeliveryFailureMessage("rejected_extension", downloadName, blob.size);
  const handleDownload = (): void => {
    void (async () => {
      setIsBusy(true);
      try {
        const { outcome, code: saveCode } = await saveThroughHost(blob, downloadName);
        if (outcome === "saved") {
          value("Saved " + downloadName + ".", "success");
          return;
        }
        if (outcome === "declined" || outcome === "withheld") return;
        if (canSaveThroughHost && saveCode !== "no_shell_save") {
          hostRefusalReasons.has(saveCode) && setRefusal(saveCode);
          value(exportDeliveryFailureMessage(saveCode, downloadName, blob.size));
          return;
        }
        const downloadAnchor = document.createElement("a");
        downloadAnchor.href = downloadUrl;
        downloadAnchor.download = downloadName;
        downloadAnchor.rel = "noopener";
        downloadAnchor.style.display = "none";
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
        value("If no download started: " + dragFileOutHint);
      } finally {
        setIsBusy(false);
      }
    })();
  };
  return (
    <div className={"flex flex-col gap-1.5"}>
      <div
        data-testid={"export-delivery-card"}
        className={
          "flex items-center gap-2.5 rounded-lg border bg-surface-1 px-2.5 py-2 shadow-sm"
        }
      >
        <div
          draggable={true}
          onDragStart={callback}
          title={dragDownloadPrompt}
          className={
            "flex min-w-0 flex-1 cursor-grab items-center gap-2.5 select-none active:cursor-grabbing"
          }
        >
          {isDataUrl ? (<img
              src={delivery.url}
              alt={""}
              draggable={true}
              onDragStart={callback}
              className={
                "h-9 w-12 shrink-0 rounded border bg-white object-contain"
              }
            />) : (<span
              className={
                "flex h-9 w-9 shrink-0 items-center justify-center rounded border bg-surface-2 text-muted"
              }
            >
              <Icon name={"File"} size={"sm"} />
            </span>)}
          <div className={"min-w-0 flex-1"}>
            <div className={"truncate text-body font-medium text-primary"}>
              {delivery.filename}
            </div>
            <div className={"text-caption text-muted"}>
              {sizeKb}
              {" KB"}
            </div>
          </div>
        </div>
        <DisabledReasonTooltip reason={disabledReason}>
          <Button
            variant={"primary"}
            busy={isBusy}
            busyLabel={"Downloading…"}
            disabled={disabledReason !== undefined}
            onClick={handleDownload}
            data-testid={"export-delivery-download"}
          >
            {uiMessage("canvas.deliveryUi.download")}
          </Button>
        </DisabledReasonTooltip>
        <span
          draggable={true}
          onDragStart={callback}
          title={dragDownloadPrompt}
          className={
            "inline-flex h-control pointer-coarse:min-h-10 shrink-0 cursor-grab items-center rounded border border-strong px-2 text-footnote font-medium text-primary select-none hover:bg-fill-ghost-hover active:cursor-grabbing"
          }
        >
          {uiMessage("canvas.deliveryUi.dragOut")}
        </span>
      </div>
      {delivery.embedWarningCount > 0 && (<div className={"px-1 text-footnote text-danger"}>
          {delivery.embedWarningCount === 1 ? (uiMessage("canvas.deliveryUi.oneImageCouldNotBe")) : (`${delivery.embedWarningCount} images could not be embedded and render blank in the export.`)}
        </div>)}
    </div>
  );
}

// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 initializeCdsIndex、initializePlatformCdsIsland）
export function installExportDeliveryUi(): () => void {
  return () => {
    // 对话框用到的控件与容器，按原有顺序在此初始化
    initializeCdsIndex();
    initializePlatformCdsIsland();
  };
}
