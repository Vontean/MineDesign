import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { initializeCdsIndex } from "@minedesign/cds/index";

/** 视频播放快照：由 store 推送给订阅者。 */
export interface VideoPlaybackSnapshot {
  paused: boolean;
  currentTime: number;
  duration: number;
  ready: boolean;
  seekable: boolean;
  failed: boolean;
}

/** 绑定单个 video 元素的播放控制与快照订阅。 */
export interface VideoPlaybackStore {
  play(): void;
  pause(): void;
  toggle(): void;
  seek(time: number): void;
  subscribe(listener: (snapshot: VideoPlaybackSnapshot) => void): () => void;
  detach(): void;
}

const B6b0a7Value: string = "#b6b0a7";
const defaultAnnotationStrokeColor: string = "#8a8378";
const MediaVideoPlaybackPlayPauseSeekConfig = {
  get play() { return uiMessage("inspector.videoPlayback.play"); },
  pause: "Pause",
  seek: "Seek",
};
const MediaVideoPlaybackPlayPauseConfig = {
  play: "PlayFilled",
  pause: "Pause",
};
const MediaVideoPlaybackPlayPauseTimeupdateValues = [
  "play",
  "pause",
  "timeupdate",
  "durationchange",
  "loadedmetadata",
  "seeked",
  "ended",
  "emptied",
  "error",
];
function formatVideoTime(seconds: number): string {
  let wholeSeconds =
      Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0,
    padTwoDigits = (part: number): string =>
      String(part).padStart(2, "0"),
    hours = Math.floor(wholeSeconds / 3600),
    minutes = Math.floor((wholeSeconds % 3600) / 60);
  return hours > 0
    ? String(hours) + ":" + padTwoDigits(minutes) + ":" + padTwoDigits(wholeSeconds % 60)
    : String(minutes) + ":" + padTwoDigits(wholeSeconds % 60);
}
function createVideoPlaybackStore(video: HTMLVideoElement): VideoPlaybackStore {
  let listeners = new Set<(snapshot: VideoPlaybackSnapshot) => void>(),
    readSnapshot = (): VideoPlaybackSnapshot => {
      let hasDuration =
        Number.isFinite(video.duration) && video.duration > 0;
      return {
        paused: video.paused,
        currentTime: Number.isFinite(video.currentTime)
          ? video.currentTime
          : 0,
        duration: hasDuration ? video.duration : 0,
        ready: video.readyState >= 1,
        seekable: hasDuration,
        failed: video.error != null,
      };
    },
    notifyListeners = (): void => {
      let snapshot = readSnapshot();
      for (let listener of [...listeners]) listener(snapshot);
    };
  for (let eventName of MediaVideoPlaybackPlayPauseTimeupdateValues)
    video.addEventListener(eventName, notifyListeners);
  let playVideo = (): void => {
    Promise.resolve(video.play()).catch((): void => notifyListeners());
  };
  return {
    play: playVideo,
    pause: (): void => video.pause(),
    toggle: (): void => (video.paused ? playVideo() : video.pause()),
    seek: (time: number): void => {
      let duration = readSnapshot().duration;
      Number.isFinite(time) &&
        (video.currentTime = Math.max(
          0,
          duration > 0 ? Math.min(time, duration) : time,
        ));
    },
    subscribe: (listener: (snapshot: VideoPlaybackSnapshot) => void): () => void => (
      listeners.add(listener),
      listener(readSnapshot()),
      (): void => {
        listeners.delete(listener);
      }
    ),
    detach: (): void => {
      for (let eventName of MediaVideoPlaybackPlayPauseTimeupdateValues)
        video.removeEventListener(eventName, notifyListeners);
      listeners.clear();
    },
  };
}
export {
  B6b0a7Value,
  createVideoPlaybackStore,
  defaultAnnotationStrokeColor,
  formatVideoTime,
  MediaVideoPlaybackPlayPauseConfig,
  MediaVideoPlaybackPlayPauseSeekConfig,
  MediaVideoPlaybackPlayPauseTimeupdateValues,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 initializeCdsIndex）
export function installEditorMediaVideoPlayback(): () => void {
  return () => {
    initializeCdsIndex();
  };
}
