/** 画板预览里的编辑器取件器（picker）的安装与重试：随预览就绪、设计模式、主题和只读状态同步。 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { npm_useEventListener_bc } from "../dependencies";
import { disablePicker, enablePicker, enablePickerPanZoom, installPicker, isPickerInstalled, setPickerPanZoomArmed, setPickerReadOnly, setPickerTheme } from "../editor/picker/bridge";
import { isPreviewMessage } from "../platform/file-content";
import { useDocumentTheme } from "../platform/theme";
import { createPreviewHandle } from "../preview/evaluation";

/** 取件器安装结果：installGen 每安装（含重试）一次加一；canvasMode 表示预览已进入画布模式。 */
export interface ArtboardRuntimeInstallation {
  installGen: number;
  canvasMode: boolean;
}

/**
 * 在画板预览里安装编辑器取件器，并让它跟随就绪代数、设计模式消息、主题与只读状态。
 * 首次安装后 700ms、2s 各检查一次取件器是否还在，不在则重装。
 */
export function useArtboardRuntimeInstallation(
  previewFrameRef: RefObject<HTMLIFrameElement | null>,
  readyGeneration: number,
  panelMounted: boolean,
  enabled: boolean,
  keepDesignMode: boolean,
  forceCanvasMode = false,
  readOnly = false,
): ArtboardRuntimeInstallation {
  const [canvasMode, setCanvasMode] = useState(false);
  const canvasModeRef = useRef(canvasMode);
  canvasModeRef.current = canvasMode;
  const installPanelHooks = enabled && panelMounted;
  const installPanelHooksRef = useRef(installPanelHooks);
  installPanelHooksRef.current = installPanelHooks;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const [installGeneration, setInstallGeneration] = useState(0);
  const [designModePending, setDesignModePending] = useState(false);
  const { resolved: resolvedTheme } = useDocumentTheme();
  const resolvedThemeRef = useRef(resolvedTheme);
  resolvedThemeRef.current = resolvedTheme;
  useEffect(() => {
    setCanvasMode(false);
    setDesignModePending(false);
  }, [readyGeneration]);
  npm_useEventListener_bc("message", (messageEvent: MessageEvent) => {
    if (!isPreviewMessage(messageEvent, previewFrameRef.current)) return;
    const data = messageEvent.data;
    data?.type === "__dc_design_mode" &&
      (data.mode === "canvas" ? (setDesignModePending(false), setCanvasMode(true)) : setDesignModePending(true));
  });
  useEffect(() => {
    if (readyGeneration === 0) return;
    const previewHandle = createPreviewHandle(previewFrameRef.current);
    previewHandle && setPickerTheme(previewHandle, resolvedTheme);
  }, [resolvedTheme]);
  useEffect(() => {
    if (!designModePending || keepDesignMode) return;
    const timeoutId = setTimeout(() => {
      setCanvasMode(false);
      setDesignModePending(false);
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [designModePending, keepDesignMode]);
  const shouldInstall = enabled || canvasMode;
  useEffect(() => {
    if (readyGeneration === 0 || !shouldInstall) return;
    const previewHandle = createPreviewHandle(previewFrameRef.current);
    if (!previewHandle) return;
    installPicker(previewHandle, resolvedThemeRef.current);
    setPickerReadOnly(previewHandle, readOnlyRef.current);
    installPanelHooksRef.current ? enablePicker(previewHandle) : enablePickerPanZoom(previewHandle);
    setInstallGeneration((generation) => generation + 1);
    let disposed = false;
    const retryTimerIds = [700, 2e3].map((delayMs) =>
      setTimeout(() => {
        isPickerInstalled(previewHandle).then((isPickerReady: boolean) => {
          disposed ||
            isPickerReady ||
            (installPicker(previewHandle, resolvedThemeRef.current),
            setPickerPanZoomArmed(previewHandle, forceCanvasMode || canvasModeRef.current),
            setPickerReadOnly(previewHandle, readOnlyRef.current),
            installPanelHooksRef.current ? enablePicker(previewHandle) : enablePickerPanZoom(previewHandle),
            setInstallGeneration((generation) => generation + 1));
        });
      }, delayMs),
    );
    return () => {
      disposed = true;
      for (const timerId of retryTimerIds) clearTimeout(timerId);
      disablePicker(previewHandle);
    };
  }, [readyGeneration, shouldInstall]);
  useEffect(() => {
    if (readyGeneration === 0 || !shouldInstall) return;
    const previewHandle = createPreviewHandle(previewFrameRef.current);
    previewHandle && setPickerPanZoomArmed(previewHandle, forceCanvasMode || canvasMode);
  }, [readyGeneration, shouldInstall, canvasMode, forceCanvasMode]);
  useEffect(() => {
    if (readyGeneration === 0 || !shouldInstall) return;
    const previewHandle = createPreviewHandle(previewFrameRef.current);
    previewHandle &&
      (setPickerReadOnly(previewHandle, readOnly),
      installPanelHooks ? enablePicker(previewHandle) : enablePickerPanZoom(previewHandle));
  }, [readyGeneration, shouldInstall, installPanelHooks, readOnly]);
  return { installGen: installGeneration, canvasMode };
}
