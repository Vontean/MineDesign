import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import type * as Editor from "../contracts/editor-runtime";
import type * as Model from "../contracts";
import type * as Application from "../contracts/application";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace } from "../dependencies";
import { assetFileSizeLabel, assetKindLabel } from "./asset-groups";
import {
  assetFileFingerprint,
  assetTypeBadgeLabel,
  buildSvgPreviewDataUrl,
  formatImageSpecs,
  formatInitialAssetSpecs,
  formatLottieSpecs,
  formatSvgSpecs,
  formatVideoSpecs,
  parseSvgMetadata,
  readAssetSvgSource,
  resolveAssetSurface,
  setCachedAssetSpecs,
  type SvgAssetMetadata,
} from "./asset-metadata";
import { resolvedAssetFileBytes, useAssetThumbnailSource, useAssetThumbnailSources } from "./asset-thumbnails";
import { reactAssetUpload, unsupportedDownloadMessage } from "./asset-upload";
import { commentTargetProps, UNCOMMENTABLE_PROPS } from "./comment-anchors";
import { get_DOWNLOADS_UNAVAILABLE_MESSAGE, hasDownloadCapability, normalizeDownloadName, useDownloadsWithheld } from "./download-permission";
import { fontFileCssFamilyName } from "./font-faces";
import { LottieAssetPreview } from "./lottie-preview";
import { isComposingEvent } from "./markdown-toolbar";
import { BLOCK_FILE_DROP_HANDLERS } from "./shadows";
import { assetGroupDisplayName } from "./view-model";
import { filePreviewUrl } from "../model/derive-system";
import { isHeldFilePointer, parseDataUriHeader, storagePointerForFile } from "../model/file-policy";
import { toModuleNamespace } from "../module-helpers";
import { DisabledReasonTooltip } from "@minedesign/cds/tooltip/tooltip";
import { designSystemDisabledReasonWrapperClassName, designSystemTooltipVariants } from "@minedesign/cds/editor-variants/tooltip";
import { Button } from "../ui/buttons";
import { DialogDialogRootTriggerPopupConfig as Dialog } from "@minedesign/cds/dialog/dialog";
import { designSystemDialogBackdropBlur, designSystemDialogFooterDisabledReasonStack, designSystemDialogRole } from "@minedesign/cds/editor-variants/overlays";
import { Field } from "@minedesign/cds/field/field";
import { TextInput } from "@minedesign/cds/components/text-input";
import { designSystemTextInputVariants } from "@minedesign/cds/editor-variants/text-input";
import { Icon } from "@minedesign/cds/components/icon";
import { CdsRoot } from "@minedesign/cds/theme/root";
import { designSystemCdsRootVariants } from "@minedesign/cds/editor-variants/root";
import { KitIcon } from "../ui/property-icons";

const jsxAssetDetails: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);

function surfaceButtonClass(active: boolean): string {
  return active ? "ds-theme-seg-btn ds-assets-seg-btn is-active" : "ds-theme-seg-btn ds-assets-seg-btn";
}

function AssetDetailsPreview({
  asset: asset,
  files: files,
  storage: storage,
  size: size,
  surface: surface,
  density: density,
  onMeta: onMeta,
}: Editor.AssetDetailsPreviewProps): React.ReactElement {
  useUiLocale();
  const reactRuntime = reactAssetUpload as typeof React;
  const effectiveSurface = surface ?? resolveAssetSurface(asset, "auto");
  const fingerprint = assetFileFingerprint(files, asset.path, storage);
  const onMetaRef = reactRuntime.useRef(onMeta);
  onMetaRef.current = onMeta;

  const rawFileContent = files[asset.path];
  const inlineSvgText =
    asset.kind === "svg" &&
    typeof rawFileContent === "string" &&
    storagePointerForFile(asset.path, rawFileContent) === null &&
    parseDataUriHeader(rawFileContent) === null
      ? rawFileContent
      : null;

  const [fetchedSvgState, setFetchedSvgState] = reactRuntime.useState<{
    key: string;
    text: string;
  } | null>(null);

  reactRuntime.useEffect(() => {
    if (asset.kind !== "svg" || inlineSvgText !== null) {
      return;
    }
    let cancelled = false;
    void readAssetSvgSource(asset, files, storage).then((text) => {
      if (!cancelled && text !== null) {
        setFetchedSvgState({ key: fingerprint, text });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [asset.kind, asset.path, fingerprint, inlineSvgText]);

  const resolvedSvgText =
    inlineSvgText ??
    (fetchedSvgState?.key === fingerprint ? fetchedSvgState.text : null);

  const svgMeta: SvgAssetMetadata | null = reactRuntime.useMemo(
    () => (resolvedSvgText !== null ? parseSvgMetadata(resolvedSvgText) : null),
    [resolvedSvgText],
  );

  reactRuntime.useEffect(() => {
    if (svgMeta === null) {
      return;
    }
    const specs = formatSvgSpecs(svgMeta);
    setCachedAssetSpecs(fingerprint, specs);
    onMetaRef.current?.(specs);
  }, [fingerprint, svgMeta]);

  let value =
      asset.kind === "image" || asset.kind === "svg" || asset.kind === "video"
        ? filePreviewUrl(files, asset.path, storage)
        : null,
    thumbnailClass: string = "ds-thumb-media ds-thumb-" + size,
    thumbnailSource = useAssetThumbnailSource(files, asset.path);

  if (asset.kind === "lottie") {
    return (
      <LottieAssetPreview
        asset={asset}
        files={files}
        storage={storage}
        mode={size === "full" ? "lightbox" : "card"}
        onMeta={(meta) => {
          const specs = formatLottieSpecs(meta);
          setCachedAssetSpecs(fingerprint, specs);
          onMetaRef.current?.(specs);
        }}
      />
    );
  }

  if (asset.kind === "svg" && (inlineSvgText !== null || value !== null)) {
    const svgSrc =
      inlineSvgText !== null
        ? buildSvgPreviewDataUrl(inlineSvgText, effectiveSurface)
        : resolvedSvgText !== null && /currentColor/i.test(resolvedSvgText)
          ? buildSvgPreviewDataUrl(resolvedSvgText, effectiveSurface)
          : (thumbnailSource.src ?? value ?? "");
    const iconSizeClass =
      svgMeta?.isSmallIcon === true
        ? size === "full"
          ? " ds-thumb-icon-full"
          : " ds-thumb-icon"
        : "";
    const _Element = "img";
    const _elementProps = {
      className: thumbnailClass + iconSizeClass,
      "data-kind":
        isHeldFilePointer(asset.path, files[asset.path] ?? "")
          ? "svg"
          : undefined,
      src: svgSrc,
      alt: asset.name,
      draggable: false,
      loading: "lazy" as const,
      onLoad: (event: React.SyntheticEvent<HTMLImageElement>): void => {
        thumbnailSource.onLoad?.();
        if (svgMeta !== null) {
          const specs = formatSvgSpecs(svgMeta);
          setCachedAssetSpecs(fingerprint, specs);
          onMetaRef.current?.(specs);
        } else {
          const img = event.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            const specs = formatSvgSpecs({
              width: img.naturalWidth,
              height: img.naturalHeight,
              isSmallIcon:
                img.naturalWidth <= 32 && img.naturalHeight <= 32,
              hasExplicitSize: false,
            });
            setCachedAssetSpecs(fingerprint, specs);
            onMetaRef.current?.(specs);
          }
        }
      },
      onError: thumbnailSource.onError,
    };
    const _elementKey = thumbnailSource.part;
    return <_Element key={_elementKey} {..._elementProps} />;
  }

  if (asset.kind === "image" && value !== null) {
    const _Element = "img";
    const _elementProps = {
      className: thumbnailClass,
      src: thumbnailSource.src ?? value,
      alt: asset.name,
      draggable: false,
      loading: "lazy" as const,
      onLoad: (event: React.SyntheticEvent<HTMLImageElement>): void => {
        thumbnailSource.onLoad?.();
        const img = event.currentTarget;
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          const specs = formatImageSpecs(img.naturalWidth, img.naturalHeight);
          setCachedAssetSpecs(fingerprint, specs);
          onMetaRef.current?.(specs);
        }
      },
      onError: thumbnailSource.onError,
    };
    const _elementKey = thumbnailSource.part;
    return <_Element key={_elementKey} {..._elementProps} />;
  }

  if (asset.kind === "video" && value !== null) {
    const handleVideoMetadata = (
      event: React.SyntheticEvent<HTMLVideoElement>,
    ): void => {
      thumbnailSource.onLoad?.();
      const video = event.currentTarget;
      const specs = formatVideoSpecs(
        video.videoWidth,
        video.videoHeight,
        video.duration,
      );
      setCachedAssetSpecs(fingerprint, specs);
      onMetaRef.current?.(specs);
    };
    if (size === "full") {
      const VideoElement = "video";
      const videoProps = {
        className: thumbnailClass,
        src: thumbnailSource.src ?? value,
        controls: true,
        muted: true,
        playsInline: true,
        onLoadedMetadata: handleVideoMetadata,
        onError: thumbnailSource.onError,
      };
      const videoKey = thumbnailSource.part;
      return <VideoElement key={videoKey} {...videoProps} />;
    }
    const VideoElement = "video";
    const videoProps = {
      className: thumbnailClass,
      src: thumbnailSource.src ?? value,
      muted: true,
      playsInline: true,
      preload: "metadata",
      onLoadedMetadata: handleVideoMetadata,
      onError: thumbnailSource.onError,
    };
    const videoKey = thumbnailSource.part;
    return <VideoElement key={videoKey} {...videoProps} />;
  }

  if (asset.kind === "font") {
    const fontFamily =
      '"' + fontFileCssFamilyName(asset.path) + '", system-ui, sans-serif';
    if (size === "full") {
      return (
        <div
          className={
            thumbnailClass +
            " ds-thumb-font ds-thumb-font-full flex flex-col items-center justify-center gap-md p-6 text-center"
          }
          style={{ fontFamily }}
        >
          <span className={"leading-none text-[72px]"}>{"Ag"}</span>
          <span className={"ds-thumb-font-sample text-[15px] tracking-wide opacity-75"}>
            {uiMessage("design-system.typography.theQuickBrownFoxJumps")}
          </span>
        </div>
      );
    }
    const cardFontSizeClass =
      density === "sm"
        ? "text-[24px]"
        : density === "lg"
          ? "text-[40px]"
          : size === "tile" || size === "small"
            ? "text-[28px]"
            : "text-[32px]";
    return (
      <span
        className={
          thumbnailClass +
          " ds-thumb-font leading-none " +
          cardFontSizeClass
        }
        style={{ fontFamily }}
      >
        {"Ag"}
      </span>
    );
  }

  let assetKind = assetKindLabel(asset),
    fileSize = assetFileSizeLabel(
      resolvedAssetFileBytes(files, asset.path, asset.bytes),
    );
  return (
    <span
      className={
        thumbnailClass +
        " ds-thumb-generic inline-flex flex-col items-center gap-sm text-muted"
      }
    >
      {[<KitIcon
          name={assetKind.icon}
          size={size === "full" ? 36 : 22}
        />, <span className={"font-mono text-caption"}>
          {assetKind.label + (size === "full" && fileSize !== "" ? " · " + fileSize : "")}
        </span>]}
    </span>
  );
}
function assetDownloadBlockedReason(
  asset: Application.EditorAsset,
  withheld?: boolean,
): string | undefined {
  if (withheld === true) {
    return get_DOWNLOADS_UNAVAILABLE_MESSAGE();
  }
  if (!hasDownloadCapability()) {
    return;
  }
  if (!normalizeDownloadName(asset.name)) {
    return unsupportedDownloadMessage(
      asset.name,
      "rejected_extension",
    );
  }
  return;
}
function AssetDetailsDialog({
  asset: asset,
  files: files,
  storage: storage,
  siblings: siblings,
  siblingIndex: siblingIndex,
  onNavigate: onNavigate,
  initialSurface: initialSurface,
  onCopyPath: onCopyPath,
  onCopySvg: onCopySvg,
  onClose: onClose,
  onDownload: onDownload,
  onRename: onRename,
  onRemove: onRemove,
  focusName = false,
}: Editor.AssetDetailsDialogProps): React.ReactElement {
  useUiLocale();
  useAssetThumbnailSources();
  const reactRuntime = reactAssetUpload as typeof React;
  let ref = reactRuntime.useRef<HTMLInputElement | null>(null),
    value = assetDownloadBlockedReason(
      asset,
      useDownloadsWithheld(),
    ),
    [name, setName] = reactRuntime.useState(asset.name),
    [renameError, setRenameError] = reactRuntime.useState<string | null>(null),
    renameAttempted = reactRuntime.useRef(false),
    initialMode: Editor.AssetPreviewSurface | "auto" =
      initialSurface === "dark" || initialSurface === "checker"
        ? initialSurface
        : "auto",
    [surfaceMode, setSurfaceMode] = reactRuntime.useState<
      Editor.AssetPreviewSurface | "auto"
    >(initialMode),
    manualSurfaceRef = reactRuntime.useRef(false),
    [resolvedSpecs, setResolvedSpecs] = reactRuntime.useState<{
      path: string;
      specs: Editor.AssetResolvedSpecs;
    } | null>(null);

  reactRuntime.useEffect(() => {
    if (!manualSurfaceRef.current) {
      setSurfaceMode(initialMode);
    }
  }, [initialMode]);

  reactRuntime.useEffect(() => {
    setName(asset.name);
    setRenameError(null);
  }, [asset.path, asset.name]);

  let callback = (): void => {
      let nextName = renameAttempted.current ? asset.name : name.trim();
      renameAttempted.current = false;
      if (nextName === "" || nextName === asset.name) {
        setName(asset.name);
        setRenameError(null);
        return;
      }
      if (onRename?.(nextName) === false) {
        setRenameError(uiMessage("design-system.assetDetails.thatNameIsTakenOr"));
      } else {
        setRenameError(null);
      }
    },
    isVisualStage =
      asset.kind === "image" ||
      asset.kind === "svg" ||
      asset.kind === "video" ||
      asset.kind === "lottie" ||
      asset.kind === "font",
    previewSurface = resolveAssetSurface(asset, surfaceMode),
    canNavigate =
      siblings !== undefined &&
      siblings.length > 1 &&
      siblingIndex !== undefined &&
      siblingIndex >= 0 &&
      onNavigate !== undefined,
    canPrev = canNavigate && siblingIndex! > 0,
    canNext = canNavigate && siblingIndex! < siblings!.length - 1;

  reactRuntime.useEffect(() => {
    if (!canNavigate) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(
          "input, textarea, select, [contenteditable='true']",
        ) !== null
      ) {
        return;
      }
      if (event.key === "ArrowLeft" && canPrev) {
        event.preventDefault();
        onNavigate!(siblings![siblingIndex! - 1]);
      } else if (event.key === "ArrowRight" && canNext) {
        event.preventDefault();
        onNavigate!(siblings![siblingIndex! + 1]);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [canNavigate, canPrev, canNext, siblings, siblingIndex, onNavigate]);

  const initialSpecs = formatInitialAssetSpecs(
    asset,
    files,
    {
      fileAttachment: uiMessage("design-system.assets.fileAttachment"),
      weightLabel: (weight: string, italic: boolean) =>
        italic
          ? uiMessage("design-system.assets.fontWeightItalic", { weight })
          : uiMessage("design-system.assets.fontWeight", { weight }),
    },
    storage,
  );
  const displaySpecs =
    resolvedSpecs?.path === asset.path ? resolvedSpecs.specs : initialSpecs;
  const fileSizeLabel = assetFileSizeLabel(
    resolvedAssetFileBytes(files, asset.path, asset.bytes),
  );
  const typeBadge = assetTypeBadgeLabel(asset);
  const groupTitle = assetGroupDisplayName(asset.group);

  const surfaceControls = isVisualStage ? (
    <div
      className={"ds-theme-seg ds-assets-seg ds-alb-surface"}
      role={"radiogroup"}
      aria-label={uiMessage("design-system.assets.surfaceLabel")}
      data-testid={"ds-asset-lb-surface"}
      {...UNCOMMENTABLE_PROPS}
    >
      {[
        <button
          key={"light"}
          type={"button"}
          role={"radio"}
          aria-checked={previewSurface === "light"}
          className={surfaceButtonClass(previewSurface === "light")}
          data-testid={"ds-asset-lb-surface-light"}
          onClick={() => {
            manualSurfaceRef.current = true;
            setSurfaceMode("light");
          }}
        >
          <Icon name={"Sun"} size={"xs"} />
          <span>{uiMessage("design-system.assets.surfaceLight")}</span>
        </button>,
        <button
          key={"dark"}
          type={"button"}
          role={"radio"}
          aria-checked={previewSurface === "dark"}
          className={surfaceButtonClass(previewSurface === "dark")}
          data-testid={"ds-asset-lb-surface-dark"}
          onClick={() => {
            manualSurfaceRef.current = true;
            setSurfaceMode("dark");
          }}
        >
          <Icon name={"Moon"} size={"xs"} />
          <span>{uiMessage("design-system.assets.surfaceDark")}</span>
        </button>,
        <button
          key={"checker"}
          type={"button"}
          role={"radio"}
          aria-checked={previewSurface === "checker"}
          className={surfaceButtonClass(previewSurface === "checker")}
          data-testid={"ds-asset-lb-surface-checker"}
          onClick={() => {
            manualSurfaceRef.current = true;
            setSurfaceMode("checker");
          }}
        >
          <span className={"ds-checker-dot"} aria-hidden={"true"} />
          <span>{uiMessage("design-system.assets.surfaceChecker")}</span>
        </button>,
      ]}
    </div>
  ) : undefined;

  return (
    <div className={"contents"} {...BLOCK_FILE_DROP_HANDLERS}>
      <CdsRoot {...designSystemCdsRootVariants} density={"compact"} className={"contents"}>
        <Dialog.Root
          dismissible={false}
          role={designSystemDialogRole}
          open={true}
          onOpenChange={(isOpen: boolean): void => {
            if (!isOpen) {
              onClose();
            }
          }}
        >
          <Dialog.Popup
            backdropBlur={designSystemDialogBackdropBlur}
            size={"xl"}
            className={"ds-alb-popup"}
            data-testid={"ds-asset-lightbox"}
            aria-label={asset.name}
            {...commentTargetProps("lightbox", asset.path)}
            initialFocus={
              focusName && onRename !== undefined ? ref : undefined
            }
          >
            {[
              <Dialog.Header showClose={true} actions={surfaceControls}>
                <span className={"ds-alb-title flex min-w-0 items-center gap-sm"}>
                  <span className={"truncate"}>{groupTitle + " · " + typeBadge}</span>
                  {canNavigate ? (
                    <span
                      className={"ds-alb-index shrink-0 font-mono text-caption text-muted"}
                      data-testid={"ds-asset-lb-index"}
                    >
                      {String(siblingIndex! + 1) + " / " + String(siblings!.length)}
                    </span>
                  ) : null}
                </span>
              </Dialog.Header>,
              <div className={"flex flex-col gap-md"}>
                {[
                  <div
                    className={
                      "ds-lb-prev ds-alb-stage" +
                      (isVisualStage ? " ds-asurf-" + previewSurface : " ds-lb-file")
                    }
                    data-tone={isVisualStage ? previewSurface : undefined}
                    data-testid={"ds-asset-lb-stage"}
                  >
                    {[
                      canNavigate ? (
                        <button
                          key={"prev"}
                          type={"button"}
                          className={"ds-alb-nav ds-alb-nav-prev"}
                          disabled={!canPrev}
                          aria-label={uiMessage("design-system.assets.previousAsset")}
                          data-testid={"ds-asset-lb-prev"}
                          onClick={() => canPrev && onNavigate!(siblings![siblingIndex! - 1])}
                        >
                          <Icon name={"CaretLeft"} size={"sm"} />
                        </button>
                      ) : null,
                      <AssetDetailsPreview
                        key={"preview"}
                        asset={asset}
                        files={files}
                        storage={storage}
                        size={"full"}
                        surface={previewSurface}
                        onMeta={(specs) =>
                          setResolvedSpecs({ path: asset.path, specs })
                        }
                      />,
                      canNavigate ? (
                        <button
                          key={"next"}
                          type={"button"}
                          className={"ds-alb-nav ds-alb-nav-next"}
                          disabled={!canNext}
                          aria-label={uiMessage("design-system.assets.nextAsset")}
                          data-testid={"ds-asset-lb-next"}
                          onClick={() => canNext && onNavigate!(siblings![siblingIndex! + 1])}
                        >
                          <Icon name={"CaretRight"} size={"sm"} />
                        </button>
                      ) : null,
                    ]}
                  </div>,
                  onRename !== undefined ? (
                    <Field
                      label={uiMessage("design-system.assetDetails.fileName")}
                      error={renameError ?? undefined}
                      hint={
                        renameError === null
                          ? fileSizeLabel || undefined
                          : undefined
                      }
                    >
                      <TextInput {...designSystemTextInputVariants}
                      ref={ref}
                      onFocus={
                        focusName
                          ? (event: React.FocusEvent<HTMLInputElement>) =>
                              event.currentTarget.select()
                          : undefined
                      }
                      className={"font-mono"}
                      value={name}
                      spellCheck={false}
                      data-testid={"ds-asset-name"}
                      onChange={(
                        event: React.ChangeEvent<HTMLInputElement>,
                      ): void => {
                        setName(event.currentTarget.value);
                        setRenameError(null);
                      }}
                      onBlur={callback}
                      onKeyDown={(
                        event: React.KeyboardEvent<HTMLInputElement>,
                      ): void => {
                        if (isComposingEvent(event)) {
                          return;
                        }
                        if (event.key === "Enter") {
                          event.currentTarget.blur();
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          event.stopPropagation();
                          renameAttempted.current = true;
                          event.currentTarget.blur();
                        }
                      }}
                    />
                    </Field>
                  ) : (
                    <p className={"flex items-baseline gap-sm text-body"}>
                      {[
                        <span
                          className={
                            "min-w-0 truncate font-mono text-primary"
                          }
                          data-testid={"ds-asset-name"}
                          title={asset.path}
                        >
                          {asset.name}
                        </span>,
                        <span
                          className={"font-mono text-footnote text-muted"}
                        >
                          {fileSizeLabel}
                        </span>,
                      ]}
                    </p>
                  ),
                  <div className={"ds-alb-meta"} {...UNCOMMENTABLE_PROPS}>
                    {[
                      <div key={"type"} className={"ds-alb-meta-cell"}>
                        <span className={"ds-alb-meta-k"}>
                          {uiMessage("design-system.assets.metaType")}
                        </span>
                        <span
                          className={"ds-alb-meta-v font-mono"}
                          data-testid={"ds-asset-lb-meta-type"}
                        >
                          {typeBadge}
                        </span>
                      </div>,
                      <div key={"specs"} className={"ds-alb-meta-cell"}>
                        <span className={"ds-alb-meta-k"}>
                          {uiMessage("design-system.assets.metaSpecs")}
                        </span>
                        <span
                          className={"ds-alb-meta-v font-mono"}
                          data-testid={"ds-asset-lb-meta-dim"}
                        >
                          {displaySpecs.label}
                        </span>
                      </div>,
                      <div key={"size"} className={"ds-alb-meta-cell"}>
                        <span className={"ds-alb-meta-k"}>
                          {uiMessage("design-system.assets.metaSize")}
                        </span>
                        <span
                          className={"ds-alb-meta-v font-mono"}
                          data-testid={"ds-asset-lb-meta-size"}
                        >
                          {fileSizeLabel || "—"}
                        </span>
                      </div>,
                      <div key={"path"} className={"ds-alb-meta-cell"}>
                        <span className={"ds-alb-meta-k"}>
                          {uiMessage("design-system.assets.metaPath")}
                        </span>
                        <span
                          className={"ds-alb-meta-v font-mono truncate"}
                          title={asset.path}
                          data-testid={"ds-asset-lb-meta-path"}
                        >
                          {asset.path}
                        </span>
                      </div>,
                    ]}
                  </div>,
                ]}
              </div>,
              <Dialog.Footer align={"between"} disabledReasonStack={designSystemDialogFooterDisabledReasonStack}>
                {[
                  onRemove !== undefined ? (
                    <Button
                      variant={"ghost"}
                      icon={"Trash"}
                      className={"text-danger"}
                      onClick={onRemove}
                      data-testid={"ds-asset-lb-remove"}
                    >
                      {uiMessage("design-system.assetDetails.delete")}
                    </Button>
                  ) : (
                    <span />
                  ),
                  <div className={"flex items-center gap-sm flex-wrap"}>
                    {[
                      onCopyPath !== undefined ? (
                        <Button
                          key={"copy-path"}
                          variant={"secondary"}
                          icon={"Copy"}
                          onClick={() => onCopyPath(asset)}
                          data-testid={"ds-asset-lb-copy-path"}
                        >
                          {uiMessage("design-system.assets.copyPath")}
                        </Button>
                      ) : null,
                      onCopySvg !== undefined && asset.kind === "svg" ? (
                        <Button
                          key={"copy-svg"}
                          variant={"secondary"}
                          icon={"Code"}
                          onClick={() => onCopySvg(asset)}
                          data-testid={"ds-asset-lb-copy-svg"}
                        >
                          {uiMessage("design-system.assets.copySvg")}
                        </Button>
                      ) : null,
                      onDownload !== undefined ? (
                        <DisabledReasonTooltip
                          {...designSystemTooltipVariants}
                          wrapperClassName={designSystemDisabledReasonWrapperClassName}
                          key={"download"} reason={value}>
                          <Button
                            icon={"Download"}
                            disabled={value !== undefined}
                            onClick={onDownload}
                            data-testid={"ds-asset-lb-download"}
                            data-why={value}
                          >
                            {uiMessage("design-system.assetDetails.download")}
                          </Button>
                        </DisabledReasonTooltip>
                      ) : null,
                    ]}
                  </div>,
                ]}
              </Dialog.Footer>,
            ]}
          </Dialog.Popup>
        </Dialog.Root>
      </CdsRoot>
    </div>
  );
}
export {
  AssetDetailsDialog,
  AssetDetailsPreview,
  assetDownloadBlockedReason,
  jsxAssetDetails,
};
