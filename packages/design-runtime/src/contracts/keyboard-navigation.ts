/** 图层键盘导航与画布之间的类型契约；只含类型，避免运行期依赖。 */
import type { CanvasSelection } from "../editor/selection/canvas-selection";
import type { CanvasSelectionNode } from "./canvas-artboard-entry";
import type { OutlineEntry } from "./editor-model";

/** 按键在相邻图层间的移动方向。 */
export type OutlineDirection = "prev" | "next" | "first" | "last";

/** 按画板文件名索引的图层树；null 表示画板内容读不出。 */
export type OutlineTrees = Record<string, OutlineEntry[] | null | undefined>;

/** 一次待完成的图层选中步骤。 */
export interface OutlineStep {
  file: string;
  tid: number;
  token: string;
  at: number;
  tree: OutlineEntry[] | null | undefined;
}

/** 正在进行的步骤，带重试计时器。 */
export interface ActiveOutlineStep extends OutlineStep {
  timer: ReturnType<typeof setTimeout> | null;
}

/** 等待画板就绪后再落定的选中步骤。 */
export interface PendingOutlineStep extends OutlineStep {
  cancel: () => void;
  serial: number;
}

/** 画板句柄里键盘导航读取的部分。 */
export interface CanvasKeyboardArtboardHandle {
  isReady(): boolean;
  isBlocked(): boolean;
  describeTids(tids: number[]): CanvasSelectionNode[];
  startTextEdit(name: string, tid: number, caret?: string): void;
}

/** 图层键盘导航用到的画布宿主能力。 */
export interface CanvasKeyboardHost {
  focusedFileRef: { current: string | null };
  megaSelRef: { current: CanvasSelection };
  handlesRef: { current: ReadonlyMap<string | undefined, CanvasKeyboardArtboardHandle> };
  canEditRef: { current: boolean };
  /** 画板脚本回执的等待上限；调用方没给时用默认延迟。 */
  echoWaitMs?: number;
  titleOf(file: string): string;
  rootNameOf(file: string): string;
  selectElementIn(
    file: string,
    tid: number,
    onPushed?: () => void,
    gestureToken?: string,
    onSettled?: (outcome: "superseded" | "landed" | "gave-up") => void,
  ): () => void;
  clearSelectionQuietly(): void;
  selectLayerNow(file: string, tid: number, token: string, advancesEpoch: boolean): boolean | void;
  forgetHostSelection(file: string): void;
  selectArtboard(file: string): void;
  clearFrameSelection(file: string, token?: string): void;
  focusArtboard(file: string): void;
  bringArtboardIntoView(file: string): void;
  stopOf(file: string): HTMLElement | null;
  sayUnreadable?(file: string): void;
}

/** 图层键盘导航暴露给画布的控制器。 */
export interface CanvasKeyboardNavigation {
  readonly inside: string | null;
  readonly insideRef: { current: string | null };
  enter(file: string): void;
  step(file: string, direction: OutlineDirection): void;
  descend(file: string): void;
  ascend(file: string): void;
  leave(file: string): void;
  abandon(): void;
  settling(file: string): boolean;
  holdKey(file: string): boolean;
  onTextEditEnded(file: string): void;
  editBeganFromStop(): string | null;
  frameRebooted(file: string): string | false;
  noteSelection(file: string, tids: number[] | null, token?: string): boolean | void;
  saidSelection(selection: CanvasSelection): boolean;
}
