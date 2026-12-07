import * as React from "react";
import type { LottieAnimationItem } from "lottie-web/build/player/lottie_light";
type LottiePlayer = typeof import("lottie-web/build/player/lottie_light").default;
import { uiMessage } from "@minedesign/contracts/ui-messages";
import type * as Model from "../contracts";
import type * as Editor from "../contracts/editor-runtime";
import type { LottieMetadata } from "../model/lottie-detect";
import { useUiLocale } from "../ui-locale";
import { filePreviewUrl } from "../model/derive-system";
import { Icon } from "@minedesign/cds/components/icon";
import { KitIcon } from "../ui/property-icons";
import { assetFileFingerprint, assetTypeBadgeLabel, formatDurationSeconds } from "./asset-metadata";
import { useAssetThumbnailSources } from "./asset-thumbnails";
import { loadLottieAsset } from "./lottie-loader";

function readReducedMotionPreference(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(readReducedMotionPreference);
  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

export interface LottieAssetPreviewProps {
  asset: Editor.AssetThumbnail;
  files: Model.FileTable;
  storage: Model.StorageCatalog;
  mode: "card" | "lightbox";
  onMeta?: (meta: LottieMetadata) => void;
}

/** 离线渲染 Lottie（`.lottie` 与 Lottie `.json`），遵循 `prefers-reduced-motion` 并支持详情弹窗播放控制。 */
export function LottieAssetPreview({
  asset,
  files,
  storage,
  mode,
  onMeta,
}: LottieAssetPreviewProps): React.ReactElement {
  useUiLocale();
  useAssetThumbnailSources();
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const animRef = React.useRef<LottieAnimationItem | null>(null);
  const onMetaRef = React.useRef(onMeta);
  onMetaRef.current = onMeta;

  const [meta, setMeta] = React.useState<LottieMetadata | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [paused, setPaused] = React.useState(reducedMotion);
  const [frame, setFrame] = React.useState(0);
  const [totalFrames, setTotalFrames] = React.useState(1);

  const fingerprint = assetFileFingerprint(files, asset.path, storage);
  const previewUrl = filePreviewUrl(files, asset.path, storage) ?? "";

  React.useEffect(() => {
    let disposed = false;
    let observer: IntersectionObserver | null = null;
    let frameListener: (() => void) | null = null;
    let currentAnim: LottieAnimationItem | null = null;

    setFailed(false);
    setMeta(null);
    setFrame(0);
    setTotalFrames(1);
    setPaused(reducedMotion);

    const container = containerRef.current;
    if (container !== null) {
      container.innerHTML = "";
    }

    void Promise.all([
      import("lottie-web/build/player/lottie_light"),
      loadLottieAsset(asset, files, storage),
    ]).then(([lottieModule, parsed]) => {
      if (disposed) {
        return;
      }
      // 模块命名空间带 default 播放器；回退值是同一对象。类型只描述命名空间的 default。
      const lottiePlayer = ((lottieModule as { default?: LottiePlayer }).default ?? lottieModule) as LottiePlayer;
      const host = containerRef.current;
      if (parsed === null || host === null) {
        setFailed(true);
        return;
      }
      setMeta(parsed.meta);
      onMetaRef.current?.(parsed.meta);

      host.innerHTML = "";
      let anim: LottieAnimationItem;
      try {
        anim = lottiePlayer.loadAnimation({
          container: host,
          renderer: "svg",
          loop: true,
          autoplay: false,
          animationData: parsed.animationData,
          rendererSettings: {
            preserveAspectRatio: "xMidYMid meet",
          },
        });
      } catch {
        setFailed(true);
        return;
      }

      currentAnim = anim;
      animRef.current = anim;

      const maxFrames = Math.max(
        1,
        Math.round(anim.totalFrames || parsed.meta.totalFrames || 1),
      );
      setTotalFrames(maxFrames);

      const staticFrame =
        maxFrames > 1 ? Math.min(Math.round(maxFrames * 0.35), maxFrames - 1) : 0;

      if (mode === "lightbox") {
        let lastRoundedFrame = -1;
        frameListener = () => {
          const nextRounded = Math.min(
            maxFrames,
            Math.max(0, Math.round(anim.currentFrame)),
          );
          if (nextRounded !== lastRoundedFrame) {
            lastRoundedFrame = nextRounded;
            setFrame(nextRounded);
          }
        };
        anim.addEventListener("enterFrame", frameListener);
      }

      if (reducedMotion) {
        anim.goToAndStop(staticFrame, true);
        setFrame(staticFrame);
        setPaused(true);
      } else if (mode === "card" && typeof IntersectionObserver === "function") {
        // 卡片离开视口时自动暂停，降低多动效列表的渲染占用
        observer = new IntersectionObserver(
          (entries) => {
            if (disposed) {
              return;
            }
            const visible = entries.some((entry) => entry.isIntersecting);
            if (visible) {
              anim.play();
            } else {
              anim.pause();
            }
          },
          { threshold: 0.05 },
        );
        observer.observe(host);
        anim.play();
      } else {
        anim.play();
        setPaused(false);
      }
    }).catch(() => {
      if (!disposed) {
        setFailed(true);
      }
    });

    return () => {
      disposed = true;
      observer?.disconnect();
      if (currentAnim !== null) {
        if (frameListener !== null) {
          try {
            currentAnim.removeEventListener("enterFrame", frameListener);
          } catch {}
        }
        try {
          currentAnim.destroy();
        } catch {}
      }
      if (animRef.current === currentAnim) {
        animRef.current = null;
      }
    };
  }, [fingerprint, previewUrl, mode, reducedMotion]);

  const handleTogglePlay = (event: React.MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    const anim = animRef.current;
    if (anim === null) {
      return;
    }
    if (paused) {
      if (frame >= totalFrames - 1) {
        anim.goToAndPlay(0, true);
      } else {
        anim.play();
      }
      setPaused(false);
    } else {
      anim.pause();
      setPaused(true);
    }
  };

  const handleScrub = (event: React.ChangeEvent<HTMLInputElement>): void => {
    event.stopPropagation();
    const anim = animRef.current;
    const nextFrame = Number(event.currentTarget.value);
    setFrame(nextFrame);
    setPaused(true);
    if (anim !== null) {
      anim.goToAndStop(nextFrame, true);
    }
  };

  if (failed) {
    return (
      <span
        className={"ds-thumb-generic inline-flex flex-col items-center gap-xs text-muted"}
        data-testid={mode === "lightbox" ? "ds-asset-lb-lottie-error" : undefined}
      >
        <KitIcon name={"Sparkles"} size={mode === "lightbox" ? 28 : 20} />
        <span className={"font-mono text-caption"}>
          {mode === "lightbox"
            ? uiMessage("design-system.assets.lottieLoadFailed")
            : assetTypeBadgeLabel(asset)}
        </span>
      </span>
    );
  }

  return (
    <div
      className={mode === "lightbox" ? "ds-lottie-wrap ds-lottie-wrap-lg" : "ds-lottie-wrap"}
      data-testid={mode === "lightbox" ? "ds-asset-lb-lottie" : undefined}
    >
      <div
        ref={containerRef}
        className={"ds-lottie-stage"}
        aria-label={asset.name}
      />
      {mode === "lightbox" && meta !== null ? (
        <div
          className={"ds-alb-lottie-bar"}
          data-testid={"ds-asset-lb-lottie-bar"}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type={"button"}
            className={"ds-alb-lottie-btn"}
            onClick={handleTogglePlay}
            aria-label={
              paused
                ? uiMessage("design-system.assets.lottiePlay")
                : uiMessage("design-system.assets.lottiePause")
            }
            data-testid={"ds-asset-lb-lottie-toggle"}
          >
            <Icon name={paused ? "Play" : "Pause"} size={"xs"} />
            <span>
              {paused
                ? uiMessage("design-system.assets.lottiePlay")
                : uiMessage("design-system.assets.lottiePause")}
            </span>
          </button>
          <input
            type={"range"}
            className={"ds-alb-lottie-scrub"}
            min={0}
            max={totalFrames}
            value={Math.min(totalFrames, Math.max(0, frame))}
            onChange={handleScrub}
            aria-label={uiMessage("design-system.assets.lottieScrub")}
            data-testid={"ds-asset-lb-lottie-scrub"}
          />
          <span
            className={"ds-alb-lottie-meta"}
            data-testid={"ds-asset-lb-lottie-meta"}
          >
            {`${Math.round(meta.frameRate)}fps · ${formatDurationSeconds(meta.durationSeconds)}`}
          </span>
        </div>
      ) : null}
    </div>
  );
}
