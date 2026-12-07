/** 矢量编辑器界面与视图层共享的形状；路径数据本身见 vector.ts。 */
import type { Point } from "./geometry";
import type { VectorPath } from "./vector";

/** 屏幕坐标与模型坐标互换；scale 为画布缩放。 */
export interface VectorPathView {
  scale: number;
  toScreen(point: Point): Point;
  toModel(screenX: number, screenY: number): Point;
}

/** 控制柄可见性："selected" 只显示选中锚点的控制柄，其他值全部显示。 */
export type VectorControlsVisibility = "selected" | "always";

/** 钢笔编辑器缓存的路径状态：源签名与解析后的路径。 */
export interface VectorPenPathState {
  source: string;
  path: VectorPath;
}
