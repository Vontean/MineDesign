/** Restored application module; prepare first, initialize in original order. */

interface DeferredClickPoint {
  x: number;
  y: number;
}
interface DeferredPointerDownEvent {
  clientX: number;
  clientY: number;
  pointerId: number;
}
interface DeferredPointerMoveEvent {
  pointerId: number;
  clientX: number;
  clientY: number;
}
interface PendingPointerClick {
  x: number;
  y: number;
  id: number;
  what: unknown;
  travelled: boolean;
  asked: boolean;
  up: boolean;
}
interface DeferredPointerClick {
  down(pointerEvent: DeferredPointerDownEvent, payload?: unknown): void;
  move(moveEvent: DeferredPointerMoveEvent): void;
  end(hasPointerUp?: boolean): void;
  contextmenu(): boolean;
  clear(): void;
}
function createDeferredPointerClick(
  onClick?: (point: DeferredClickPoint, what: unknown) => void,
  threshold: number = 3,
): DeferredPointerClick {
  let pendingClick: PendingPointerClick | null = null,
    fireClick: () => void = (): void => {
      let pending = pendingClick;
      pendingClick = null;
      pending !== null &&
        !pending.travelled &&
        // 保持原实现：原代码直接调用 onClick，唯一调用方总会传入。
        onClick!(
          {
            x: pending.x,
            y: pending.y,
          },
          pending.what,
        );
    };
  return {
    down: (pointerEvent: DeferredPointerDownEvent, payload?: unknown): void => {
      pendingClick = {
        x: pointerEvent.clientX,
        y: pointerEvent.clientY,
        id: pointerEvent.pointerId,
        what: payload,
        travelled: false,
        asked: false,
        up: false,
      };
    },
    move: (moveEvent: DeferredPointerMoveEvent): void => {
      pendingClick !== null &&
        !pendingClick.up &&
        moveEvent.pointerId === pendingClick.id &&
        Math.hypot(moveEvent.clientX - pendingClick.x, moveEvent.clientY - pendingClick.y) >
          threshold &&
        (pendingClick.travelled = true);
    },
    end: (hasPointerUp?: boolean): void => {
      pendingClick === null ||
        pendingClick.up ||
        ((pendingClick.up = true),
        hasPointerUp || (pendingClick.travelled = true),
        pendingClick.asked && fireClick());
    },
    contextmenu: (): boolean =>
      pendingClick === null
        ? false
        : ((pendingClick.asked = true), pendingClick.up && fireClick(), true),
    clear: (): void => {
      pendingClick = null;
    },
  };
}
export {
  createDeferredPointerClick,
};
