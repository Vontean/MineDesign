/** 画板预览的挂载预算：按设备能力、与视口的距离和内容大小，决定哪些画板挂载真实预览。 */
import type { Artboard } from "../contracts/canvas";
import type { Rectangle } from "../contracts/geometry";

/** 参与挂载计算的画板几何。 */
type PreviewBoard = Pick<Artboard, "file" | "x" | "y" | "w" | "h">;
type MaybeFile = string | null | undefined;

export interface DevicePreviewCapabilities {
  coarsePointer: boolean;
  /** 屏幕短边（CSS 像素）；无法得知时为 Infinity */
  shortSide: number;
  ios: boolean;
}

/** 带当前预览的挂载预算输入。 */
export interface MountedPreviewParams {
  artboards: readonly PreviewBoard[];
  viewport: Rectangle;
  /** 常规上限，默认 10 */
  cap?: number;
  /** 硬上限；高于 cap 时，最近在屏幕上出现过的预览可以超出 cap */
  ceiling?: number;
  /** 当前已挂载的画板 */
  current?: ReadonlySet<string>;
  /** 各画板最近在屏幕上的时间（与 now 同刻度）；缺省表示不按时间淘汰 */
  lastOnScreen?: ReadonlyMap<string, number>;
  now?: number;
  /** 正在缩放：视口外的邻近画板不再享受邻近折扣 */
  zoomed?: boolean;
  /** 面积预算（画板宽×高之和）；缺省表示不限 */
  areaBudget?: number;
  /** 必须挂载的画板，按顺序优先 */
  required?: readonly MaybeFile[];
  /** 最近使用的画板，在视口内时优先 */
  recent?: readonly string[];
}

/** 当前已挂载预览在排序时的距离折扣。 */
const currentPreviewDistanceWeight = 0.7;
/** 视口外多远（相对视口短边的比例）仍算“邻近”。 */
const viewportSlackRatio = 0.15;
/** 预览离开屏幕后保留挂载的时间（毫秒）。 */
const offScreenKeepMs = 18e4;
/** 手机画布上超过这个面积的画板延后挂载。 */
const delayedMountArea = 15e5;

export function getDevicePreviewCapabilities(): DevicePreviewCapabilities {
  if (typeof window === "undefined") return { coarsePointer: false, shortSide: 1 / 0, ios: false };
  const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches === true;
  const { screen } = window;
  const shortSide = screen && screen.width > 0 && screen.height > 0 ? Math.min(screen.width, screen.height) : 1 / 0;
  const ios =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && (navigator.maxTouchPoints ?? 0) > 1));
  return { coarsePointer, shortSide, ios };
}

/** 触屏且短边小于 768：按手机处理。 */
export function isSmallTouchDevice(capabilities: DevicePreviewCapabilities = getDevicePreviewCapabilities()): boolean {
  return capabilities.coarsePointer && capabilities.shortSide < 768;
}

/** 同时保持可交互的预览数：触屏手机 3，其他触屏 6，桌面 10。 */
export function maxInteractivePreviews(capabilities: DevicePreviewCapabilities = getDevicePreviewCapabilities()): number {
  return capabilities.coarsePointer ? (isSmallTouchDevice(capabilities) ? 3 : 6) : 10;
}

/** 同时挂载的预览数：触屏与 iOS 同可交互数，桌面 40。 */
export function maxMountedPreviews(capabilities: DevicePreviewCapabilities = getDevicePreviewCapabilities()): number {
  return capabilities.coarsePointer || capabilities.ios ? maxInteractivePreviews(capabilities) : 40;
}

/** 两个矩形的最短间距；相交或相接为 0。 */
export function distanceBetweenRects(rectA: Rectangle, rectB: Rectangle): number {
  const gapX = Math.max(0, rectA.x - (rectB.x + rectB.w), rectB.x - (rectA.x + rectA.w));
  const gapY = Math.max(0, rectA.y - (rectB.y + rectB.h), rectB.y - (rectA.y + rectA.h));
  return Math.hypot(gapX, gapY);
}

export function distanceBetweenRectCenters(rectA: Rectangle, rectB: Rectangle): number {
  return Math.hypot(rectA.x + rectA.w / 2 - (rectB.x + rectB.w / 2), rectA.y + rectA.h / 2 - (rectB.y + rectB.h / 2));
}

/**
 * 选出要挂载预览的画板文件。
 * 画板数不超过 cap 且没有面积预算时全部入选；否则按 required、视口内最近使用、与视口的距离依次入选，
 * 受 cap（最近出现在屏幕上的可到 ceiling）和 areaBudget 约束。required 不受面积预算限制。
 */
export function chooseMountedPreviews(params: MountedPreviewParams): Set<string> {
  const baseCap = Math.max(0, Math.floor(params.cap ?? 10));
  const hardCeiling = Math.max(baseCap, Math.floor(params.ceiling ?? baseCap) || 0);
  const canExceedCap = hardCeiling > baseCap;
  const { viewport, areaBudget } = params;
  const artboardsByFile = new Map<string, PreviewBoard>();
  for (const artboard of params.artboards) artboardsByFile.set(artboard.file, artboard);
  const chosenFiles = new Set<string>();
  if (artboardsByFile.size <= baseCap && areaBudget == null) {
    for (const file of artboardsByFile.keys()) chosenFiles.add(file);
    return chosenFiles;
  }
  const requiredFiles = new Set<string>();
  for (const file of params.required ?? []) file != null && artboardsByFile.has(file) && requiredFiles.add(file);
  for (const artboard of params.artboards)
    distanceBetweenRects(artboard, viewport) === 0 && requiredFiles.add(artboard.file);
  const targetCount = Math.min(hardCeiling, Math.max(baseCap, requiredFiles.size));
  const now = params.now ?? 0;
  const isRecentlyOnScreen = (file: string): boolean =>
    params.current?.has(file) === true &&
    (params.lastOnScreen == null || now - (params.lastOnScreen.get(file) ?? -1 / 0) < offScreenKeepMs);
  let usedArea = 0;
  const addIfFits = (file: MaybeFile, isRequired = false): void => {
    const artboard = file == null ? undefined : artboardsByFile.get(file);
    file == null ||
      artboard === undefined ||
      chosenFiles.has(file) ||
      (!isRequired && areaBudget != null && usedArea + artboard.w * artboard.h > areaBudget) ||
      ((chosenFiles.size < targetCount || (chosenFiles.size < hardCeiling && isRecentlyOnScreen(file))) &&
        (chosenFiles.add(file), (usedArea += artboard.w * artboard.h)));
  };
  for (const file of params.required ?? []) addIfFits(file, true);
  for (const file of params.recent ?? []) {
    const entry = artboardsByFile.get(file);
    entry && distanceBetweenRects(entry, viewport) === 0 && addIfFits(file);
  }
  const nearThreshold = viewportSlackRatio * Math.min(viewport.w, viewport.h);
  const discountDistance = (distance: number): number =>
    canExceedCap
      ? params.zoomed === true
        ? distance
        : Math.max(0, distance - nearThreshold)
      : distance * currentPreviewDistanceWeight;
  const candidates = params.artboards
    .filter((artboard) => !chosenFiles.has(artboard.file))
    .map((artboard) => {
      const gap = distanceBetweenRects(artboard, viewport);
      const isCurrentAndVisible = gap === 0 && params.current?.has(artboard.file) === true;
      return {
        file: artboard.file,
        gap,
        centre: isCurrentAndVisible
          ? discountDistance(distanceBetweenRectCenters(artboard, viewport))
          : distanceBetweenRectCenters(artboard, viewport),
      };
    })
    .sort((first, second) => first.gap - second.gap || first.centre - second.centre);
  for (const candidate of candidates)
    (areaBudget == null ||
      candidate.gap === 0 ||
      (candidate.gap <= nearThreshold && params.current?.has(candidate.file) === true)) &&
      addIfFits(candidate.file);
  return chosenFiles;
}

/** 手机画布上是否延后挂载该画板：不在编辑、预览不运行任何内容，或画板面积超过 150 万。 */
export function shouldDelayPreviewMount(
  artboard: Pick<Artboard, "w" | "h">,
  state: { editing: boolean; runsNothing: boolean },
): boolean {
  return !state.editing || state.runsNothing || artboard.w * artboard.h > delayedMountArea;
}

/**
 * 在像素预算内选出要保留的画板文件：先保留 currentFiles 中仍存在的，再按顺序补入 candidateFiles。
 * 超出预算的候选被跳过；不在画板列表里的文件会被丢弃。
 */
export function limitMountedPreviewPixels(
  currentFiles: readonly string[],
  candidateFiles: readonly MaybeFile[],
  artboards: readonly Pick<Artboard, "file" | "w" | "h">[],
  pixelBudget: number,
): string[] {
  const pixelsOf = (file: string): number | undefined => {
    const artboard = artboards.find((candidate) => candidate.file === file);
    return artboard && artboard.w * artboard.h;
  };
  const keptFiles = currentFiles.filter((file) => pixelsOf(file) !== undefined);
  let usedPixels = keptFiles.reduce((total, file) => total + pixelsOf(file)!, 0);
  for (const candidateFile of candidateFiles) {
    const candidatePixels = candidateFile == null || keptFiles.includes(candidateFile) ? undefined : pixelsOf(candidateFile);
    candidatePixels === undefined ||
      usedPixels + candidatePixels > pixelBudget ||
      (keptFiles.push(candidateFile!), (usedPixels += candidatePixels));
  }
  return keptFiles;
}

/** 预览是否处于高亮：被悬停，或在高亮集合里。 */
export function isPreviewHighlighted(
  file: string | undefined,
  hoveredFile: string | null | undefined,
  highlightedFiles: ReadonlySet<string | undefined> | undefined,
): boolean {
  return file === hoveredFile || (highlightedFiles?.has(file) ?? false);
}

/** 缩放比例相对上次变化超过 5%。 */
export function previewScaleChanged(previousScale: number | null | undefined, nextScale: number): boolean {
  return previousScale != null && Math.abs(nextScale / previousScale - 1) > 0.05;
}

/** 把此刻在视口（或额外视口）内的画板记入“最近在屏幕上”表。 */
export function recordVisiblePreviewTimes(
  timesByFile: Map<string, number>,
  artboards: readonly PreviewBoard[],
  viewport: Rectangle,
  extraViewport: Rectangle | null | undefined,
  now: number,
): void {
  for (const artboard of artboards)
    (distanceBetweenRects(artboard, viewport) === 0 ||
      (extraViewport != null && distanceBetweenRects(artboard, extraViewport) === 0)) &&
      timesByFile.set(artboard.file, now);
}

/** 已挂载但离开屏幕的预览中，最早到期（离开屏幕满 3 分钟）的时刻；没有则为 null。 */
export function nextPreviewExpiry(
  mountedFiles: ReadonlySet<string>,
  artboards: readonly PreviewBoard[],
  viewport: Rectangle,
  lastOnScreen: ReadonlyMap<string, number>,
  now: number,
): number | null {
  let earliestExpiry: number | null = null;
  for (const artboard of artboards) {
    const entry = lastOnScreen.get(artboard.file);
    !mountedFiles.has(artboard.file) ||
      entry == null ||
      entry + offScreenKeepMs <= now ||
      distanceBetweenRects(artboard, viewport) === 0 ||
      ((earliestExpiry == null || entry + offScreenKeepMs < earliestExpiry) && (earliestExpiry = entry + offScreenKeepMs));
  }
  return earliestExpiry;
}

/** 挂载的先后顺序：视口内的按离视口中心的远近，视口外的排在后面按间距。越小越先。 */
export function previewMountPriority(artboard: PreviewBoard, viewport: Rectangle): number {
  const gap = distanceBetweenRects(artboard, viewport);
  return gap === 0 ? distanceBetweenRectCenters(artboard, viewport) : 1e9 + gap;
}

export function samePreviewFiles(filesA: ReadonlySet<string>, filesB: ReadonlySet<string>): boolean {
  if (filesA.size !== filesB.size) return false;
  for (const file of filesA) if (!filesB.has(file)) return false;
  return true;
}
