import { captureArtboardImage } from "../../editor/capture/image";
import { exportDeliveryEventName, triggerBrowserDownload } from "../../editor/capture/delivery";
import { saveThroughHost } from "../../platform/host-downloads";
import { exportFileName } from "../../editor/capture/file-names";
import { buildPdfDocument } from "../../export/pdf/document";
import { decodeJpegDataUrl, pixelsToPoints } from "../../export/pdf/jpeg";
import { createPreviewHandle } from "../../preview/evaluation";
import type { DeviceChromeLayout } from "../device-chrome-layout";

export type DeviceExportFormat = { kind: "png"; scale: number } | { kind: "pdf" };

export async function withoutDeviceSafeArea(frame: HTMLIFrameElement | null, run: () => Promise<unknown>) {
  const doc = frame?.contentDocument;
  if (!doc?.head) return run();
  const style = doc.createElement("style");
  style.textContent = ":root { --mdn-safe-top: 0px !important; --mdn-safe-bottom: 0px !important; }";
  doc.head.append(style);
  try {
    return await run();
  } finally {
    style.remove();
  }
}

async function loadImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function composeDeviceView({
  source, overlay, layout, scale, opaque,
}: {
  source: string;
  overlay: SVGSVGElement;
  layout: DeviceChromeLayout;
  scale: number;
  opaque: boolean;
}) {
  const { w, h, left, top, radius, totalWidth, totalHeight } = layout;
  const canvas = document.createElement("canvas");
  canvas.width = totalWidth * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  // 参考线只用于演示检查，不属于设备外观。
  overlay.querySelector("[data-device-guides]")?.remove();
  overlay.removeAttribute("style");
  const svg = new XMLSerializer().serializeToString(overlay);
  const overlayUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const [artboard, shell] = await Promise.all([loadImage(source), loadImage(overlayUrl)]);
    ctx.scale(scale, scale);
    if (opaque) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, totalWidth, totalHeight);
    }
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, radius);
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.fillRect(left, top, w, h);
    ctx.drawImage(artboard, left, top, w, h);
    ctx.restore();
    ctx.drawImage(shell, 0, 0, totalWidth, totalHeight);
    return canvas;
  } finally {
    URL.revokeObjectURL(overlayUrl);
  }
}

export async function exportWithDeviceChrome({
  frame, overlay, file, title, layout, format,
}: {
  frame: HTMLIFrameElement;
  overlay: SVGSVGElement;
  file: string;
  title: string;
  layout: DeviceChromeLayout;
  format: DeviceExportFormat;
}) {
  const cloned = overlay.cloneNode(true);
  if (!(cloned instanceof SVGSVGElement)) throw new Error("Device appearance unavailable");
  const capture = await captureArtboardImage(createPreviewHandle(frame), "png", 2, {
    selectionRoot: "body", frame: { w: layout.w, h: layout.h }, clipToFrame: true,
  });
  if (!capture.ok || capture.embedWarningCount > 0) throw new Error("Artboard capture incomplete");
  const canvas = await composeDeviceView({
    source: capture.uri, overlay: cloned, layout, scale: format.kind === "png" ? format.scale : 2, opaque: format.kind === "pdf",
  });
  const mime = format.kind === "png" ? "image/png" : "application/pdf";
  let blob: Blob;
  if (format.kind === "png") {
    blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error("PNG unavailable")), mime,
    ));
  } else {
    const jpeg = decodeJpegDataUrl(canvas.toDataURL("image/jpeg", 0.96));
    if (!jpeg) throw new Error("PDF image unavailable");
    const bytes = buildPdfDocument([{
      jpeg, widthPt: pixelsToPoints(layout.totalWidth), heightPt: pixelsToPoints(layout.totalHeight),
    }], { title });
    blob = new Blob([bytes], { type: mime });
  }
  const filename = `${exportFileName(file, title)}-device.${format.kind}`;
  const outcome = await saveThroughHost(blob, filename);
  if (outcome?.outcome === "withheld") throw new Error("Downloads withheld");
  if (outcome?.outcome !== "saved" && outcome?.outcome !== "declined") {
    const url = URL.createObjectURL(blob);
    triggerBrowserDownload(url, filename);
    window.dispatchEvent(new CustomEvent(exportDeliveryEventName, {
      detail: { url, filename, file: { blob, mime }, mime, embedWarningCount: 0 },
    }));
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
