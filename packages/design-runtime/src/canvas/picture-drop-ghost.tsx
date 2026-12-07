import { Fragment, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import { getDropGhosts, markDropPerformance, subscribeDropGhosts, uploadingAnimationDelay } from "./working-state";
import type { Artboard } from "../contracts/canvas";

/** 等待上传的图片占位尺寸；画板内坐标相对画板左上角。 */
interface DropGhost {
  key: string;
  file: string | null;
  page: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface GhostRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function UploadingOverlay({ quiet = false }: { quiet?: boolean }) {
  useUiLocale();
  let [animationDelay] = useState<string>(uploadingAnimationDelay);
  return (
    <span
      data-testid={"mega-uploading"}
      className={
        "om-uploading pointer-events-none absolute inset-0 block bg-fg-muted"
      }
      style={{
        animationDelay: animationDelay,
      }}
    >
      {!quiet && (<span role={"status"} className={"sr-only"}>
          {uiMessage("canvas.pictureDropGhost.uploadingImage")}
        </span>)}
    </span>
  );
}

function PictureDropGhost({
  x,
  y,
  w,
  h,
  clip,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  clip: GhostRect;
}) {
  useUiLocale();
  useLayoutEffect(
    () => markDropPerformance("ghost"),
    [],
  );
  return (
    <div
      data-testid={"mega-drop-ghost"}
      data-mega-chrome={"picture-pending"}
      aria-hidden={"true"}
      className={"pointer-events-none absolute z-30 overflow-hidden"}
      style={{
        left: clip.x,
        top: clip.y,
        width: clip.w,
        height: clip.h,
      }}
    >
      <div
        className={"absolute border border-border-strong bg-fg-muted/40"}
        style={{
          left: x - clip.x,
          top: y - clip.y,
          width: w,
          height: h,
        }}
      >
        <UploadingOverlay quiet={true} />
      </div>
    </div>
  );
}

/** 画布或画板里等待上传的图片占位；画板内的占位裁剪到画板可见范围。 */
function PictureDropGhosts({
  page,
  artboards,
}: {
  page: string;
  artboards: Artboard[];
}) {
  useUiLocale();
  const dropGhosts: DropGhost[] = useSyncExternalStore(
    subscribeDropGhosts,
    getDropGhosts,
  );
  return (
    <Fragment>
      {dropGhosts.map((ghost) => {
        if (ghost.file == null)
          return ghost.page === page
            ? (() => {
                const _Component = PictureDropGhost;
                const _props = {
                  x: ghost.x,
                  y: ghost.y,
                  w: ghost.w,
                  h: ghost.h,
                  clip: ghost,
                } as const;
                const _key = ghost.key;
                return <_Component key={_key} {..._props} />;
              })()
            : null;
        let artboard = artboards.find(
          (candidate) => candidate.file === ghost.file,
        );
        if (!artboard) return null;
        let clipLeft = Math.max(0, ghost.x),
          clipTop = Math.max(0, ghost.y),
          clipRight = Math.min(artboard.w, ghost.x + ghost.w),
          clipBottom = Math.min(artboard.h, ghost.y + ghost.h);
        return clipRight <= clipLeft || clipBottom <= clipTop
          ? null
          : (() => {
              const ClippedGhostElement = PictureDropGhost;
              const clippedGhostProps = {
                x: artboard.x + ghost.x,
                y: artboard.y + ghost.y,
                w: ghost.w,
                h: ghost.h,
                clip: {
                  x: artboard.x + clipLeft,
                  y: artboard.y + clipTop,
                  w: clipRight - clipLeft,
                  h: clipBottom - clipTop,
                },
              } as const;
              const clippedGhostKey = ghost.key;
              return <ClippedGhostElement key={clippedGhostKey} {...clippedGhostProps} />;
            })();
      })}
    </Fragment>
  );
}
export {
  PictureDropGhost,
  PictureDropGhosts,
  UploadingOverlay,
};
