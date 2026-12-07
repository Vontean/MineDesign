import { awaitEditorReady, runSelectionAction } from "../editor/selection/host";
import { getCachedHostCapability, hasCapabilityMethod } from "../platform/host-capabilities";
import type { CommentPoint } from "./area-geometry";

/** 宿主推给运行时的评论线程；anchor 是序列化的锚点，active 的那条保留选区高亮。 */
export interface CommentThread {
  id: string;
  anchor: string;
  active?: boolean;
}

/** 弹出评论框时附带的描述。 */
export interface CommentComposeExtras {
  label: string;
  detail?: string;
  area?: boolean;
}

/** 拖动评论标记换位置后算出的新锚点。 */
export interface CommentMoveResult extends CommentComposeExtras {
  anchor: string;
  at: CommentPoint;
}

/** 运行时交给宿主的回调；宿主在对应事件发生时调用。 */
export interface CommentHostHandlers {
  mode(on: boolean): void;
  threads(threads: CommentThread[]): void;
  reveal(threadId: string): void;
  checkAnchor(anchor: string, sameVersion: boolean): Promise<boolean>;
  composing(on: boolean): void;
  move(threadId: string, position: CommentPoint): Promise<CommentMoveResult | null>;
}

/** 宿主 customAnchors 返回的控制器。enterMode / exitMode 宿主可以不提供。 */
export interface HostAnchorController {
  compose(anchor: string, location: CommentPoint, extras: CommentComposeExtras): Promise<{ opened: boolean }>;
  readonly areas: boolean;
  placed(positions: Record<string, CommentPoint>): void;
  enterMode?(): void;
  exitMode?(): void;
  release(): void;
}

/** 画布持有的评论控制器：宿主控制器加上 release 的收尾。 */
export type CommentsController = HostAnchorController;

const hasCustomAnchors = hasCapabilityMethod("customAnchors");
const hasSendToClaude = hasCapabilityMethod("onSendToClaude");

/** 把宿主控制器包成画布使用的形态；enterMode / exitMode 只在宿主提供时保留，release 由调用方决定。 */
function forwardController(controller: HostAnchorController, release: () => void): CommentsController {
  return {
    compose: (anchor, location, extras) => controller.compose(anchor, location, extras),
    get areas() {
      return controller.areas;
    },
    placed: (positions) => {
      controller.placed(positions);
    },
    ...(typeof controller.enterMode == "function"
      ? { enterMode: () => { controller.enterMode?.(); } }
      : {}),
    ...(typeof controller.exitMode == "function"
      ? { exitMode: () => { controller.exitMode?.(); } }
      : {}),
    release,
  };
}

/**
 * 向宿主能力要评论控制器，并在宿主支持时把「发送给 Claude」接到选区动作。
 * 返回 null 表示这个宿主没有评论能力（画板评论保持关闭）；宿主拒绝或没给出控制器时记一条警告。
 */
export function connectCustomAnchors(host: unknown, hostCallbacks: unknown): Promise<CommentsController | null> {
  const capability = host as {
    customAnchors(callbacks: unknown): unknown;
    onSendToClaude(handler: unknown): unknown;
  };
  let controllerPromise: Promise<unknown>;
  try {
    controllerPromise = Promise.resolve(capability.customAnchors(hostCallbacks));
  } catch (error) {
    controllerPromise = Promise.reject(error);
  }
  return controllerPromise.then(
    (resolvedController) => {
      const controller = resolvedController as HostAnchorController | null | undefined;
      if (!controller || typeof controller.compose != "function") {
        console.warn("[design] customAnchors returned no controller; artboard comments stay off");
        return null;
      }
      if (!hasSendToClaude(host)) return controller;
      let stopSendToClaude: (() => void) | null = null;
      let isReleased = false;
      awaitEditorReady().then((isEditorReady: boolean) => {
        if (!isEditorReady || isReleased) return;
        let unsubscribe: unknown;
        try {
          unsubscribe = capability.onSendToClaude(runSelectionAction);
        } catch {
          return;
        }
        typeof unsubscribe == "function"
          ? (stopSendToClaude = unsubscribe as () => void)
          : Promise.resolve(unsubscribe).catch(() => {});
      });
      return forwardController(controller, () => {
        isReleased = true;
        stopSendToClaude?.();
        stopSendToClaude = null;
        controller.release();
      });
    },
    (rejection: { code?: unknown; message?: unknown } | null | undefined) => {
      console.warn(
        "[design] customAnchors refused; artboard comments stay off:",
        rejection?.code,
        rejection?.message,
      );
      return null;
    },
  );
}

interface CustomAnchorsController {
  /** 开始向宿主要控制器；已经要过就复用同一个结果。 */
  claim(): Promise<CommentsController | null>;
  /** 绑定画布的回调并返回控制器；没有评论能力时为 null。后绑定的覆盖先绑定的。 */
  bind(handlers: CommentHostHandlers): Promise<CommentsController | null>;
}

function createCustomAnchorsController(): CustomAnchorsController {
  let controllerPromise: Promise<CommentsController | null> | null = null;
  let hostUse: ((name: string) => unknown) | null = null;
  let hasRetriedUse = false;
  let boundHandlers: CommentHostHandlers | null = null;
  // 宿主早于画布推送的状态，绑定时补发
  const state: { mode: boolean; threads: CommentThread[] | null; composing: boolean } = {
    mode: false,
    threads: null,
    composing: false,
  };
  const hostCallbacks = {
    mode: (isModeOn: boolean) => {
      state.mode = isModeOn;
      boundHandlers?.mode(isModeOn);
    },
    threads: (threads: CommentThread[]) => {
      state.threads = threads;
      boundHandlers?.threads(threads);
    },
    reveal: (target: string) => {
      boundHandlers?.reveal(target);
    },
    checkAnchor: (anchor: string, sameVersion: boolean): Promise<boolean> =>
      boundHandlers?.checkAnchor(anchor, sameVersion) ?? Promise.resolve(false),
    composing: (isComposing: boolean) => {
      state.composing = isComposing;
      boundHandlers?.composing(isComposing);
    },
    move: (moveTarget: string, moveDetails: CommentPoint): Promise<CommentMoveResult | null> =>
      boundHandlers?.move(moveTarget, moveDetails) ?? Promise.resolve(null),
    hotkey: true,
  };
  const connectViaUse = (use: (name: string) => unknown): Promise<CommentsController | null> => {
    let capabilityPromise: Promise<unknown>;
    try {
      capabilityPromise = Promise.resolve(use("comments"));
    } catch {
      capabilityPromise = Promise.resolve(null);
    }
    return capabilityPromise.then(
      (capability) =>
        (capability as { available?: boolean } | null)?.available !== false && hasCustomAnchors(capability)
          ? connectCustomAnchors(capability, hostCallbacks)
          : (console.warn("[design] comments capability not served; artboard comments stay off"), null),
      () => null,
    );
  };
  const claimController = (): Promise<CommentsController | null> => {
    if (controllerPromise !== null) return controllerPromise;
    const hostCapability = getCachedHostCapability("comments");
    if (hasCustomAnchors(hostCapability))
      return (controllerPromise = connectCustomAnchors(hostCapability, hostCallbacks));
    // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
    const claude = (globalThis as { designHost?: { use?: (name: string) => unknown } }).designHost;
    return typeof claude?.use != "function"
      ? (controllerPromise = Promise.resolve(null))
      : ((hostUse = claude.use.bind(claude)), (controllerPromise = connectViaUse(hostUse)));
  };
  return {
    claim: claimController,
    bind: async (handlers) => {
      let controller = await claimController();
      // 宿主能力可能晚于画布出现：用 use 重试一次
      controller === null &&
        hostUse !== null &&
        (hasRetriedUse || ((hasRetriedUse = true), (controllerPromise = connectViaUse(hostUse))),
        (controller = await (controllerPromise as Promise<CommentsController | null>)));
      if (controller === null) return null;
      boundHandlers = handlers;
      state.threads !== null && handlers.threads(state.threads);
      state.composing && handlers.composing(true);
      state.mode && handlers.mode(true);
      return forwardController(controller, () => {
        boundHandlers === handlers && (boundHandlers = null);
      });
    },
  };
}

const customAnchorsController = createCustomAnchorsController();

/** 启动时提前向宿主要评论控制器，不等画布挂载。 */
export function claimCustomAnchors(): void {
  customAnchorsController.claim();
}

/**
 * 画布挂载时绑定评论回调，返回画布使用的控制器。
 * 输入：宿主事件的处理函数（模式、线程、定位、核对锚点、评论框状态、拖动换位）。
 * 输出：控制器（compose / placed / enterMode / exitMode / release），宿主没有评论能力时为 null；
 * 宿主在绑定前推送的线程、评论框与模式状态会在绑定时补发。release 只解除本次绑定。
 */
export function bindCustomAnchors(handlers: CommentHostHandlers): Promise<CommentsController | null> {
  return customAnchorsController.bind(handlers);
}
