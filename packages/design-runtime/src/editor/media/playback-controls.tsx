import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { isImageDecodeQueued } from "../../canvas/image-decode-scheduler";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { createVideoPlaybackStore, formatVideoTime, MediaVideoPlaybackPlayPauseConfig, MediaVideoPlaybackPlayPauseSeekConfig, type VideoPlaybackSnapshot, type VideoPlaybackStore } from "./video-playback";
import { PropertiesInheritedFieldMixed, PropertiesInheritedFieldValue } from "../properties/inherited-field";
import { PropertyRangeRow } from "../properties/rows";
import { SessionStripButton } from "../session-strip/session-strip";
import { reactSessionArtboardState, SessionArtboardStateHandler, SessionArtboardStatePausedCurrentTimeDurationConfig } from "../session/artboard-state";
import { toModuleNamespace } from "../../module-helpers";

/** 播放控件读取的播放状态子集。 */
interface VideoPlaybackStatus {
  found: boolean;
  failed: boolean;
  ready: boolean;
  seekable?: boolean;
}

/** useVideoPlayback 暴露给控件的接口。 */
interface VideoPlaybackControls {
  at: VideoPlaybackSnapshot;
  found: boolean;
  toggle(): void;
  seek(time: number): void;
}

interface VideoPlayControlProps {
  find: () => Element | null;
  gen?: number;
  whyAbsent?(): string | undefined;
}

const ThisVideoIsnTPlayingHereRightMessage = (): string => uiMessage("inspector.playbackControls.thisVideoIsnTPlaying");
const notLoadedMessage = (): string => uiMessage("inspector.playbackControls.theVideoHasnTLoaded");
const ThisVideoCouldnTBeLoadedMessage = (): string => uiMessage("inspector.playbackControls.thisVideoCouldnTBe");
const ThisVideoCouldnTBeLoadedSoMessage = (): string => uiMessage("inspector.playbackControls.thisVideoCouldnTBe2");
const unavailableVideoReason = (annotationId: string): string | undefined =>
  isImageDecodeQueued(annotationId)
    ? uiMessage("inspector.playbackControls.videoLimitReached", { count: 4 })
    : (document).querySelector(
          '[data-mega-annotation="' +
            CSS.escape(annotationId) +
            '"][data-clip-failed]',
        ) != null
      ? ThisVideoCouldnTBeLoadedSoMessage()
      : undefined;
const ThisVideoDoesnTSayHowLongMessage = (): string => uiMessage("inspector.playbackControls.thisVideoDoesnTSay");
const seekDisabledReason = (
  state: VideoPlaybackStatus,
  absentReason?: string,
): string | undefined =>
  state.found
    ? state.failed
      ? ThisVideoCouldnTBeLoadedMessage()
      : state.ready
        ? state.seekable
          ? undefined
          : ThisVideoDoesnTSayHowLongMessage()
        : notLoadedMessage()
    : (absentReason ?? ThisVideoIsnTPlayingHereRightMessage());
const playDisabledReason = (
  state: VideoPlaybackStatus,
  absentReason?: string,
): string | undefined =>
  state.found
    ? state.failed
      ? ThisVideoCouldnTBeLoadedMessage()
      : state.ready
        ? undefined
        : notLoadedMessage()
    : (absentReason ?? ThisVideoIsnTPlayingHereRightMessage());
var reactMediaPlaybackControls: typeof import("react") & { default: typeof import("react") };
var reactForInspectorLayoutSection: typeof import("react") & { default: typeof import("react") };
var jsxMediaPlaybackControls: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
var PropertiesInheritedFieldValueAlias: typeof PropertiesInheritedFieldValue;
var PropertiesInheritedFieldMixedAlias: typeof PropertiesInheritedFieldMixed;
function findPreviewMediaElement(
  root: ParentNode | null | undefined,
  selectorKind: string,
  selectorContext?: string | number,
  scopeName?: string,
): HTMLVideoElement | null {
  if (!root) return null;
  let candidates = [
    ...root.querySelectorAll(
      SessionArtboardStateHandler(selectorKind, selectorContext),
    ),
  ].filter(
    (candidate: Element): boolean =>
      (candidate.closest("[data-sc-name]")?.getAttribute("data-sc-name") ??
        scopeName) === scopeName,
  );
  // SessionArtboardStateHandler 只生成 video[attr="…"] 选择器，命中的都是视频元素。
  return (
    candidates.find(
      (candidate: Element): boolean =>
        typeof candidate.checkVisibility == "function"
          ? candidate.checkVisibility()
          : true,
    ) ??
    candidates[0] ??
    null
    // 选择器只生成 video[…] 命中视频元素，返回值按 HTMLVideoElement 收窄。
  ) as HTMLVideoElement | null;
}
function useVideoPlayback(getVideoElement: () => Element | null, generation: number = 0): VideoPlaybackControls {
  let [playback, setPlayback]: [VideoPlaybackSnapshot, (next: VideoPlaybackSnapshot | ((current: VideoPlaybackSnapshot) => VideoPlaybackSnapshot)) => void] = (0,
    reactSessionArtboardState.useState)(
      SessionArtboardStatePausedCurrentTimeDurationConfig,
    ),
    [hasVideo, setHasVideo]: [boolean, (next: boolean) => void] = (0,
    reactSessionArtboardState.useState)(false),
    [, setRenderTick]: [number, (next: (tick: number) => number) => void] = (0, reactSessionArtboardState.useState)(0),
    storeRef: { current: VideoPlaybackStore | null } = (0, reactSessionArtboardState.useRef)(null),
    videoRef: { current: Element | null } = (0, reactSessionArtboardState.useRef)(null),
    getVideoElementRef: { current: () => Element | null } = (0, reactSessionArtboardState.useRef)(getVideoElement);
  getVideoElementRef.current = getVideoElement;
  (0, reactSessionArtboardState.useEffect)(() => {
    let unsubscribe: () => void = (): void => {},
      timerId: ReturnType<typeof setTimeout> | undefined,
      syncVideo = (): void => {
        let video = getVideoElementRef.current();
        if (
          video !== null &&
          video === videoRef.current &&
          video.isConnected
        ) {
          timerId = setTimeout(syncVideo, 1e3);
          return;
        }
        unsubscribe();
        storeRef.current?.detach();
        storeRef.current = null;
        videoRef.current = video;
        setHasVideo(video !== null);
        if (video) {
          // 选择器只匹配 video 元素，与 syncVideo 里判断的来源一致。
          let store = createVideoPlaybackStore(
            video as HTMLVideoElement,
          );
          storeRef.current = store;
          unsubscribe = store.subscribe(setPlayback);
        } else {
          setPlayback(SessionArtboardStatePausedCurrentTimeDurationConfig);
          setRenderTick((tick: number): number => tick + 1);
        }
        timerId = setTimeout(syncVideo, video ? 1e3 : 300);
      };
    syncVideo();
    return (): void => {
      clearTimeout(timerId);
      unsubscribe();
      storeRef.current?.detach();
      storeRef.current = null;
      videoRef.current = null;
    };
  }, [generation]);
  return {
    at: playback,
    found: hasVideo,
    toggle: (): void => storeRef.current?.toggle(),
    seek: (time: number): void => {
      storeRef.current?.seek(time);
      setPlayback(
        (current: VideoPlaybackSnapshot): VideoPlaybackSnapshot => ({
          ...current,
          currentTime: Math.max(0, Math.min(time, current.duration)),
        }),
      );
    },
  };
}
function VideoPlayControl({
  find: find,
  gen = 0,
  whyAbsent: whyAbsent,
}: VideoPlayControlProps) {
  useUiLocale();
  let {
      at: playback,
      found: isFound,
      toggle: togglePlayback,
    } = useVideoPlayback(find, gen),
    disabledReason = playDisabledReason(
      {
        found: isFound,
        ready: playback.ready,
        failed: playback.failed,
      },
      isFound ? undefined : whyAbsent?.(),
    ),
    label = playback.paused
      ? MediaVideoPlaybackPlayPauseSeekConfig.play
      : MediaVideoPlaybackPlayPauseSeekConfig.pause;
  return (
    <SessionStripButton
      data-testid={"mega-video-playpause"}
      icon={
        <Icon
          name={
            playback.paused
              ? MediaVideoPlaybackPlayPauseConfig.play
              : MediaVideoPlaybackPlayPauseConfig.pause
          }
          size={"sm"}
        />
      }
      aria-label={label}
      title={disabledReason ?? (uiMessage("inspector.playbackControls.video", { label: String(label) }))}
      disabled={disabledReason !== undefined}
      onClick={togglePlayback}
    />
  );
}
function VideoSeekControl({
  find: find,
  gen = 0,
  whyAbsent: whyAbsent,
}: VideoPlayControlProps) {
  useUiLocale();
  let {
      at: playback,
      found: isFound,
      toggle: togglePlayback,
      seek: seekTo,
    } = useVideoPlayback(find, gen),
    disabledReason = seekDisabledReason(
      {
        found: isFound,
        ready: playback.ready,
        seekable: playback.seekable,
        failed: playback.failed,
      },
      isFound ? undefined : whyAbsent?.(),
    ),
    canToggle = isFound && playback.ready;
  return (
    <PropertyRangeRow
      label={uiMessage("inspector.playbackControls.time")}
      value={Math.round(playback.currentTime * 10) / 10}
      min={0}
      max={Math.max(0.1, Math.round(playback.duration * 10) / 10)}
      step={0.1}
      unit={"s"}
      disabled={disabledReason !== undefined}
      title={
        (disabledReason) ?? (((((MediaVideoPlaybackPlayPauseSeekConfig.seek) + (": ")) + (formatVideoTime(playback.currentTime))) + (" / ")) + (formatVideoTime(playback.duration)))
      }
      onLive={seekTo}
      onValue={seekTo}
      adornment={
        <Button
          variant={"ghost"}
          size={"xxs"}
          data-testid={"dc-video-playpause"}
          aria-label={
            playback.paused ? (MediaVideoPlaybackPlayPauseSeekConfig.play) : (MediaVideoPlaybackPlayPauseSeekConfig.pause)
          }
          title={canToggle ? (undefined) : (disabledReason)}
          disabled={!canToggle}
          onClick={togglePlayback}
        >
          <Icon
            name={
              playback.paused
                ? MediaVideoPlaybackPlayPauseConfig.play
                : MediaVideoPlaybackPlayPauseConfig.pause
            }
            size={"xs"}
          />
        </Button>
      }
    />
  );
}
export {
  findPreviewMediaElement,
  jsxMediaPlaybackControls,
  seekDisabledReason as MediaPlaybackControlsFound,
  playDisabledReason,
  notLoadedMessage as MediaPlaybackControlsLabel,
  unavailableVideoReason as MediaPlaybackControlsQuerySelector,
  PropertiesInheritedFieldMixedAlias,
  PropertiesInheritedFieldValueAlias,
  reactMediaPlaybackControls,
  reactForInspectorLayoutSection,
  ThisVideoCouldnTBeLoadedMessage,
  ThisVideoCouldnTBeLoadedSoMessage,
  ThisVideoDoesnTSayHowLongMessage,
  ThisVideoIsnTPlayingHereRightMessage,
  useVideoPlayback,
  VideoPlayControl,
  VideoSeekControl,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex、读取 PropertiesInheritedFieldValue、PropertiesInheritedFieldMixed）
export function installEditorMediaPlaybackControls(): () => void {
  return () => {
    initializeCdsIndex();
    reactMediaPlaybackControls = toModuleNamespace(
      load_react(),
      1,
    );
    reactForInspectorLayoutSection = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    jsxMediaPlaybackControls = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    PropertiesInheritedFieldValueAlias = PropertiesInheritedFieldValue;
    PropertiesInheritedFieldMixedAlias = PropertiesInheritedFieldMixed;
  };
}
