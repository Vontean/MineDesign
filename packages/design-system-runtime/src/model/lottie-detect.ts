export interface LottieMetadata {
  width?: number;
  height?: number;
  frameRate: number;
  totalFrames: number;
  durationSeconds: number;
}

/** Lottie 顶层必须包含版本字符串、帧率、起止帧与图层数组。 */
export function isLottieJson(text: string): boolean {
  try {
    const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
    return isLottieDataObject(data);
  } catch {
    return false;
  }
}

export function isLottieDataObject(
  data: unknown,
): data is Record<string, unknown> {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return false;
  }
  const record = data as Record<string, unknown>;
  return (
    typeof record.v === "string" &&
    typeof record.fr === "number" &&
    Number.isFinite(record.fr) &&
    typeof record.ip === "number" &&
    Number.isFinite(record.ip) &&
    typeof record.op === "number" &&
    Number.isFinite(record.op) &&
    Array.isArray(record.layers)
  );
}

/** 从解析后的 Lottie JSON 对象提取宽高、帧率、总帧数与时长。 */
export function extractLottieMetadata(data: unknown): LottieMetadata | null {
  if (!isLottieDataObject(data)) {
    return null;
  }
  const frameRate =
    typeof data.fr === "number" && Number.isFinite(data.fr) && data.fr > 0
      ? data.fr
      : 30;
  const inPoint =
    typeof data.ip === "number" && Number.isFinite(data.ip) ? data.ip : 0;
  const outPoint =
    typeof data.op === "number" && Number.isFinite(data.op) ? data.op : inPoint;
  const totalFrames = Math.max(0, outPoint - inPoint);
  const durationSeconds = frameRate > 0 ? totalFrames / frameRate : 0;
  const width =
    typeof data.w === "number" && Number.isFinite(data.w) && data.w > 0
      ? Math.round(data.w)
      : undefined;
  const height =
    typeof data.h === "number" && Number.isFinite(data.h) && data.h > 0
      ? Math.round(data.h)
      : undefined;
  return {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    frameRate,
    totalFrames,
    durationSeconds,
  };
}
