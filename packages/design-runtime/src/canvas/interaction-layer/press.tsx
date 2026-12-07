import { isDesktopMac as isMetaPrimaryKey } from "../../editor/inspector/color-pick";
import { boardSelectionItems } from "../../editor/selection/canvas-selection";
import { canvasDragThresholdPixels } from "../interaction-geometry";
import { emptyBoardSelection } from "../../editor/selection/canvas-selection";
import { hasBoardSelection } from "../../editor/selection/canvas-selection";
import { isTouchSelectionStart } from "../image-decode-scheduler";
import { selectionPointerDownDecision } from "../hit-testing";
import { watchPointerRelease } from "../image-decode-scheduler";
import type { Artboard } from "../../contracts/canvas";
import type { Point, Rectangle } from "../../contracts/geometry";
import type { BoardSelection } from "../../editor/selection/canvas-selection";
import type { DragNote } from "../../contracts/interaction-layer";
import type { DuplicateObjectsHandler, DragTarget } from "./drag";

/** 指针事件里按下/移动用到的最小集合。 */
export interface FacePressEvent {
  button: number;
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  nativeEvent: { offsetX: number; offsetY: number; isPrimary?: boolean };
  currentTarget: HTMLElement;
  target: EventTarget | null;
  stopPropagation(): void;
}

/** 拖动绑定只读取事件里的这些字段。 */
interface BoardPointerEvent {
  button: number;
  pointerId: number;
  clientX: number;
  clientY: number;
  altKey: boolean;
  currentTarget: Element;
}

/** 画板里按下的元素。 */
interface PickedElement {
  tid: number;
  rect: Rectangle;
  root?: unknown;
  page?: unknown;
  text?: { tid: number; rect: Rectangle };
  empty?: unknown;
}

/** 画板句柄中按下拾取用到的能力。 */
interface PressArtboardHandle {
  isReady(): boolean;
  pickAt(x: number, y: number, mode: string, selectedTids: readonly number[]): Promise<PickedElement | null>;
}

/** 封面按下的来源信息。 */
interface CoverPressSource {
  toggle: boolean;
  deepKey: boolean;
  still?: boolean;
  face: boolean;
  kind: "face" | "set" | "focus";
  at: Point;
}

/** 元素移动请求。 */
/** 选择判定结果。 */
interface PointerDownDecision {
  selectNow: boolean;
  carry: BoardSelection;
  click: "toggle" | "collapse" | null;
}

/** 按下画板封面准备选元素时运行：监听本次指针直到松开、取消、失焦或元素被移除，返回指针是否移动超过拖动阈值（按 Esc 也视为移动）。 */
export function waitPointerReleaseTravel(deps: { readonly canvasRootRef: { readonly current: HTMLElement | null } }, pointerId?: number,
      pointerType?: string,
      targetElement?: Element | null,
      startX?: number,
      startY?: number,
      isAlreadyReleased?: boolean): Promise<{ travelled: boolean | undefined }> {
  return isAlreadyReleased
        ? Promise.resolve({
            travelled: false,
          })
        : new Promise((resolve: (value: { travelled: boolean | undefined }) => void): void => {
            let hasTravelled: boolean = false,
              handlePointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
                moveEvent.pointerId === pointerId &&
                  Math.hypot(
                    // 调用方都传入起点坐标。
                    moveEvent.clientX - startX!,
                    moveEvent.clientY - startY!,
                  ) >= canvasDragThresholdPixels &&
                  (hasTravelled = true);
              },
              isFinished: boolean = false,
              finish: (forceTravelled?: boolean) => void = (forceTravelled?: boolean): void => {
                isFinished ||
                  ((isFinished = true),
                  window.removeEventListener(
                    "pointermove",
                    handlePointerMove,
                    true,
                  ),
                  window.removeEventListener(
                    "pointerup",
                    handlePointerUp,
                    true,
                  ),
                  window.removeEventListener(
                    "pointercancel",
                    handlePointerCancel,
                    true,
                  ),
                  window.removeEventListener(
                    "keydown",
                    handleKeyDown,
                    true,
                  ),
                  window.removeEventListener("blur", handleBlur),
                  window.removeEventListener(
                    "contextmenu",
                    handleContextMenu,
                    true,
                  ),
                  removalObserver?.disconnect(),
                  window.setTimeout(
                    (): void =>
                      resolve({
                        travelled: hasTravelled || forceTravelled,
                      }),
                    0,
                  ));
              },
              handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
                upEvent.pointerId === pointerId && finish(false);
              },
              handlePointerCancel: (cancelEvent: PointerEvent) => void = (cancelEvent: PointerEvent): void => {
                cancelEvent.pointerId === pointerId && finish(true);
              },
              handleKeyDown: (keyEvent: KeyboardEvent) => void = (keyEvent: KeyboardEvent): void => {
                keyEvent.key === "Escape" && (hasTravelled = true);
              },
              handleBlur: () => void = (): void => {
                document.hasFocus() || finish(true);
              },
              handleContextMenu: () => void = (): void => finish(true),
              removalObserver: MutationObserver | null =
                pointerType === "mouse"
                  ? null
                  : new MutationObserver((): void => {
                      // 非鼠标路径都会传入目标元素。
                      !targetElement!.isConnected && finish(false);
                    });
            removalObserver?.observe(deps.canvasRootRef.current ?? document.body, {
              childList: true,
              subtree: true,
            });
            window.addEventListener(
              "pointermove",
              handlePointerMove,
              true,
            );
            window.addEventListener(
              "pointerup",
              handlePointerUp,
              true,
            );
            window.addEventListener(
              "pointercancel",
              handlePointerCancel,
              true,
            );
            window.addEventListener("keydown", handleKeyDown, true);
            window.addEventListener("blur", handleBlur);
            window.addEventListener(
              "contextmenu",
              handleContextMenu,
              true,
            );
          });
}

/** 封面按下的依赖。 */
type CoverPressDependencies = {
  readonly waitPointerRelease: (pointerId?: number, pointerType?: string, targetElement?: Element | null, startX?: number, startY?: number, isAlreadyReleased?: boolean) => Promise<{ travelled: boolean | undefined }>;
  readonly beginMarquee: (event: FacePressEvent, options: { origin: { kind: "canvas" | "artboard"; file?: string }; mode: string; toggle: boolean; capture: Element; onStillRelease?: () => void; tree?: { sweep(hits: unknown): void; cancel(): void } | null; from?: Point }) => void;
  readonly beginBoardDragBound: (event: BoardPointerEvent, target: DragTarget, fallbackBox: Rectangle, selection: BoardSelection, click?: unknown, shouldFocus?: boolean) => void;
  readonly beginElementMove: (request: never) => unknown;
  readonly onArmArtboard: ((file: string) => void) | null | undefined;
  readonly onCoverPick: ((file: string, pickPromise: Promise<void>, info: { gen: unknown; kind: string; ended: Promise<{ travelled: boolean | undefined }> }) => void) | undefined;
  readonly onCoverPress: ((file: string, at: Point) => void) | undefined;
  readonly onElementPress: (file: string, tid: number, rect: Rectangle, mode: string, isDeep: boolean) => unknown;
  readonly onFocus: (file: string) => void;
  readonly onPressIntent: (() => unknown) | null | undefined;
  readonly onSelectObjects: (selection: BoardSelection, mode: "replace" | "toggle") => void;
  readonly onSetMoveCommit: ((...args: never[]) => unknown) | null | undefined;
  readonly pressIntentIs: unknown;
  readonly artboardHandlesRef: { readonly current: ReadonlyMap<string, PressArtboardHandle> };
  readonly setHeldCover: (file: string | null) => void;
  readonly selectedTidsByFileRef: { readonly current: Readonly<Record<string, readonly number[]>> | null | undefined };
  readonly coverPressRef: { current: Promise<void> | null };
  readonly selectionRef: { current: BoardSelection };
  readonly selectArtboard: (file: string, additive: boolean) => void;
  readonly onMarqueeBeginRef: { readonly current: ((toggle?: boolean) => unknown) | null | undefined };
};

/** 封面按下时携带的选项。 */
interface CoverPressOptions {
  toggle: boolean;
  deepKey: boolean;
  still?: boolean;
  face: boolean;
  kind: "face" | "set" | "focus";
  at: Point;
}

/** 在画板封面上按下指针时运行：通知宿主后在画板里拾取指针下的元素，按按下意图决定直接选中元素、切换画板选择、转入框选或交给移动手势；画板未就绪时只聚焦或选中画板。 */
export function pressArtboardCover(deps: CoverPressDependencies, pointerEvent: FacePressEvent,
       artboard: Artboard,
       source: CoverPressOptions): void {
      let x: number = source.at.x,
        y: number = source.at.y;
      deps.onCoverPress?.(artboard.file, {
        x: x,
        y: y,
      });
      let artboardEntry: PressArtboardHandle | undefined = deps.artboardHandlesRef.current.get(artboard.file),
        selectCover: () => void = (): void => {
          if (source.face) {
            deps.selectArtboard(artboard.file, true);
            return;
          }
          deps.selectArtboard(artboard.file, source.toggle);
          source.toggle || deps.onFocus(artboard.file);
        },
        selectCoverUnlessSet: () => void = (): void => {
          source.kind !== "set" && selectCover();
        };
      if (!artboardEntry || !artboardEntry.isReady() || !deps.onElementPress) {
        selectCoverUnlessSet();
        return;
      }
      let currentTarget: HTMLElement = pointerEvent.currentTarget,
        {
          pointerId: pointerId,
          pointerType: pointerType,
          clientX: startClientX,
          clientY: startClientY,
        }: FacePressEvent = pointerEvent,
        pressIntent: unknown = deps.onPressIntent?.() ?? 0,
        // 上级把 pressIntentIs 声明为 unknown，实际传入的是判定函数。
        isPressIntentCurrent: () => boolean = (): boolean => deps.pressIntentIs ? (deps.pressIntentIs as (intent: unknown) => boolean)(pressIntent) : true,
        hasReleased: boolean = source.still === true,
        hasTravelled: boolean = false,
        lastPointer: Point = {
          x: startClientX,
          y: startClientY,
        },
        isCancelled: boolean = false,
        pendingRelease: (() => void) | null = null,
        stopTracking: () => void = (): void => {
          window.removeEventListener("pointermove", handlePointerMove);
          window.removeEventListener("pointerup", handlePointerUp);
          window.removeEventListener(
            "pointercancel",
            handlePointerCancel,
          );
        },
        handlePointerMove: (moveEvent: PointerEvent) => void = (moveEvent: PointerEvent): void => {
          moveEvent.pointerId === pointerId &&
            ((lastPointer = {
              x: moveEvent.clientX,
              y: moveEvent.clientY,
            }),
            Math.hypot(
              moveEvent.clientX - startClientX,
              moveEvent.clientY - startClientY,
            ) >= canvasDragThresholdPixels && (hasTravelled = true));
        },
        handlePointerUp: (upEvent: PointerEvent) => void = (upEvent: PointerEvent): void => {
          if (upEvent.pointerId !== pointerId) return;
          hasReleased = true;
          stopTracking();
          let releaseAction: (() => void) | null = pendingRelease;
          pendingRelease = null;
          releaseAction && !hasTravelled && isPressIntentCurrent() && releaseAction();
        },
        handlePointerCancel: (cancelEvent: PointerEvent) => void = (cancelEvent: PointerEvent): void => {
          cancelEvent.pointerId === pointerId &&
            ((isCancelled = true), (pendingRelease = null), stopTracking());
        };
      if (!hasReleased) {
        try {
          currentTarget.setPointerCapture(pointerId);
        } catch {}
        window.addEventListener("pointermove", handlePointerMove);
        window.addEventListener("pointerup", handlePointerUp);
        window.addEventListener("pointercancel", handlePointerCancel);
      }
      let runOnRelease: (action: () => void) => void = (action: () => void): void => {
          hasReleased ? hasTravelled || action() : (pendingRelease = action);
        },
        selectedTids: readonly number[] = deps.selectedTidsByFileRef.current?.[artboard.file] ?? [],
        pickMode: string = source.deepKey ? "deep" : "plain",
        pickPromise: Promise<void> = artboardEntry.pickAt(x, y, pickMode, selectedTids).then(
          (pickedElement: PickedElement | null): void => {
            if (isCancelled || !isPressIntentCurrent()) {
              stopTracking();
              return;
            }
            let handOffToMarquee: (
                onStillRelease: () => void,
                tree?: unknown,
              ) => void = (
                onStillRelease: () => void,
                tree?: unknown,
              ): void => {
                if (hasReleased) {
                  hasTravelled || onStillRelease();
                  return;
                }
                stopTracking();
                deps.beginMarquee(pointerEvent, {
                  origin: {
                    kind: "artboard",
                    file: artboard.file,
                  },
                  mode: pickMode,
                  toggle: source.toggle,
                  capture: currentTarget,
                  onStillRelease: onStillRelease,
                  // 上级返回的扫树器形状与此一致。
                  tree: tree as { sweep(hits: unknown): void; cancel(): void } | null,
                  from: hasTravelled ? lastPointer : undefined,
                });
              },
              selectArtboardFallback: () => void = (): void => {
                source.toggle
                  ? deps.selectArtboard(artboard.file, true)
                  : source.face || selectCover();
              };
            if (pickedElement == null) {
              handOffToMarquee(selectArtboardFallback);
              return;
            }
            if ("empty" in pickedElement) {
              stopTracking();
              let pressDecision: PointerDownDecision = selectionPointerDownDecision(
                deps.selectionRef.current,
                {
                  file: artboard.file,
                },
                source.toggle,
              );
              pressDecision.selectNow && deps.selectArtboard(artboard.file, source.toggle);
              let eventWithTarget: BoardPointerEvent = Object.assign(Object.create(pointerEvent), {
                currentTarget: currentTarget,
              });
              hasReleased
                ? !hasTravelled &&
                  pressDecision.click &&
                  deps.onSelectObjects(
                    boardSelectionItems({
                      file: artboard.file,
                    }),
                    pressDecision.click === "toggle" ? "toggle" : "replace",
                  )
                : deps.beginBoardDragBound(
                    eventWithTarget,
                    {
                      file: artboard.file,
                    },
                    artboard,
                    pressDecision.carry,
                    pressDecision.click,
                    !source.toggle,
                  );
              hasReleased && !source.toggle && deps.onFocus(artboard.file);
              return;
            }
            if (source.toggle && deps.selectionRef.current.files.has(artboard.file)) {
              runOnRelease((): void => deps.selectArtboard(artboard.file, true));
              return;
            }
            let isAlreadySelected: boolean = selectedTids.includes(pickedElement.tid);
            if (pickedElement.root && !isAlreadySelected) {
              handOffToMarquee((): void => {
                source.toggle ||
                  (pickedElement.page
                    ? selectArtboardFallback()
                    : deps.onElementPress(
                        artboard.file,
                        pickedElement.tid,
                        pickedElement.rect,
                        "replace",
                        true,
                      ));
              });
              return;
            }
            if (source.deepKey && isMetaPrimaryKey) {
              let treeSweeper: unknown =
                deps.onMarqueeBeginRef.current?.(source.toggle) ?? null;
              if (source.toggle && isAlreadySelected) {
                handOffToMarquee(
                  (): unknown =>
                    deps.onElementPress(
                      artboard.file,
                      pickedElement.tid,
                      pickedElement.rect,
                      "remove",
                      false,
                    ),
                  treeSweeper,
                );
                return;
              }
              deps.onElementPress(
                artboard.file,
                pickedElement.tid,
                pickedElement.rect,
                source.toggle ? "toggle" : "replace",
                false,
              );
              handOffToMarquee((): void => {
                source.toggle || deps.onArmArtboard?.(artboard.file);
              }, treeSweeper);
              return;
            }
            if (source.toggle) {
              isAlreadySelected
                ? runOnRelease(
                    (): unknown =>
                      deps.onElementPress(
                        artboard.file,
                        pickedElement.tid,
                        pickedElement.rect,
                        "remove",
                        false,
                      ),
                  )
                : (stopTracking(),
                  deps.onElementPress(
                    artboard.file,
                    pickedElement.tid,
                    pickedElement.rect,
                    "toggle",
                    false,
                  ));
              return;
            }
            if (isAlreadySelected) {
              let targetElement: PickedElement =
                  selectedTids.length === 1 && pickedElement.text ? pickedElement.text : pickedElement,
                narrowSelection: () => void = (): void => {
                  deps.onElementPress(
                    artboard.file,
                    targetElement.tid,
                    targetElement.rect,
                    "narrow",
                    true,
                  );
                };
              if (deps.onSetMoveCommit && !isCancelled && !source.deepKey) {
                stopTracking();
                if (hasReleased) {
                  hasTravelled || narrowSelection();
                  return;
                }
                deps.beginElementMove({
                  // 上级声明只列了 null 字段；运行时接受完整移动请求。
                  pointerId: pointerId,
                  captureEl: currentTarget,
                  clientX: startClientX,
                  clientY: startClientY,
                  leader: {
                    file: artboard.file,
                    tid: pickedElement.tid,
                  },
                  stillAction: narrowSelection,
                  armWait: null,
                  heldCover: artboard.file,
                  from: hasTravelled
                    ? {
                        clientX: lastPointer.x,
                        clientY: lastPointer.y,
                      }
                    : null,
                // 上级声明只列了 null 字段；运行时接受完整移动请求。
                } as never);
                return;
              }
              runOnRelease(narrowSelection);
              return;
            }
            let text: { tid: number; rect: Rectangle } | undefined = pickedElement.text,
              textPressAction: (() => void) | null = text
                ? (): void => {
                    deps.onElementPress(
                      artboard.file,
                      text.tid,
                      text.rect,
                      "replace",
                      true,
                    );
                  }
                : null;
            stopTracking();
            if (deps.onSetMoveCommit && !hasReleased && !source.deepKey) {
              deps.setHeldCover(artboard.file);
              let armWait: unknown = deps.onElementPress(
                artboard.file,
                pickedElement.tid,
                pickedElement.rect,
                "replace",
                true,
              );
              deps.beginElementMove({
                // 上级声明只列了 null 字段；运行时接受完整移动请求。
                pointerId: pointerId,
                captureEl: currentTarget,
                clientX: startClientX,
                clientY: startClientY,
                leader: {
                  file: artboard.file,
                  tid: pickedElement.tid,
                },
                files: new Map([[artboard.file, [pickedElement.tid]]]),
                canvas: emptyBoardSelection,
                stillAction: textPressAction,
                armWait:
                  armWait instanceof Promise
                    // 该返回值在运行期可能是 Promise。
                    ? armWait as Promise<boolean>
                    : Promise.resolve(true),
                heldCover: artboard.file,
                from: hasTravelled
                  ? {
                      clientX: lastPointer.x,
                      clientY: lastPointer.y,
                    }
                  : null,
              // 上级声明只列了 null 字段；运行时接受完整移动请求。
              } as never) || deps.setHeldCover(null);
              return;
            }
            hasReleased && !hasTravelled && textPressAction
              ? textPressAction()
              : deps.onElementPress(
                  artboard.file,
                  pickedElement.tid,
                  pickedElement.rect,
                  "replace",
                  true,
                );
          },
          (): void => {
            !isCancelled && isPressIntentCurrent() && selectCoverUnlessSet();
          },
        );
      deps.onCoverPick?.(artboard.file, pickPromise, {
        gen: pressIntent,
        kind: source.kind ?? "focus",
        ended: deps.waitPointerRelease(
          pointerId,
          pointerType,
          currentTarget,
          startClientX,
          startClientY,
          hasReleased,
        ),
      });
      deps.coverPressRef.current = pickPromise;
    }

/** 对象按下处理函数集合。 */
export interface ObjectPressHandlers {
  onPointerDown(event: FacePressEvent): void;
  onPointerMove(event: FacePressEvent): void;
  onPointerUp(event: FacePressEvent): void;
  onPointerCancel: (event: { pointerId: number }) => void;
}

/** 渲染画布上的形状或便签时运行：为该对象生成按下、移动、松开、取消的指针处理函数，按按键与触控决定选中方式，并接入画板拖动手势。 */
export function buildObjectPressHandlers(deps: { readonly beginBoardDragBound: (event: BoardPointerEvent, target: DragTarget, fallbackBox: Rectangle, selection: BoardSelection, click?: unknown, shouldFocus?: boolean) => void; readonly endBoardDragForEvent: (event: { pointerId: number }) => void; readonly updateBoardDragBound: (event: FacePressEvent, ended: boolean) => void; readonly beginElementMove: (request: never) => unknown; readonly hasSelectedElements: () => boolean; readonly onSelectObjects: (selection: BoardSelection, mode: "replace" | "toggle") => void; readonly onSetMoveCommit: ((...args: never[]) => unknown) | null | undefined; readonly selectionRef: { current: BoardSelection } }, note: DragNote): ObjectPressHandlers {
  return {
      onPointerDown: (event: FacePressEvent): void => {
        if (event.button !== 0) return;
        let shiftKey: boolean = event.shiftKey;
        if (
          isTouchSelectionStart(
            event.pointerType,
            deps.selectionRef.current.notes.has(note.id),
          )
        ) {
          watchPointerRelease(
            event.nativeEvent,
            (): void =>
              deps.onSelectObjects(
                boardSelectionItems({
                  note: note.id,
                }),
                shiftKey ? "toggle" : "replace",
              ),
          );
          return;
        }
        event.stopPropagation();
        if (
          deps.onSetMoveCommit &&
          event.pointerType !== "touch" &&
          !shiftKey &&
          !event.altKey &&
          hasBoardSelection(deps.selectionRef.current, {
            note: note.id,
          }) &&
          deps.hasSelectedElements()
        ) {
          deps.beginElementMove({
            // 上级声明只列了 null 字段；运行时接受完整移动请求。
            pointerId: event.pointerId,
            captureEl: event.currentTarget,
            clientX: event.clientX,
            clientY: event.clientY,
            leader: {
              canvas: {
                note: note.id,
              },
            },
            stillAction: (): void =>
              deps.onSelectObjects(
                boardSelectionItems({
                  note: note.id,
                }),
                "replace",
              ),
            armWait: null,
            heldCover: null,
          // 上级声明只列了 null 字段；运行时接受完整移动请求。
          } as never);
          return;
        }
        let pressDecision: PointerDownDecision = selectionPointerDownDecision(
          deps.selectionRef.current,
          {
            note: note.id,
          },
          shiftKey,
        );
        pressDecision.selectNow &&
          deps.onSelectObjects(
            boardSelectionItems({
              note: note.id,
            }),
            shiftKey ? "toggle" : "replace",
          );
        deps.beginBoardDragBound(
          event,
          {
            note: note.id,
          },
          // 运行时便签带完整几何，拖动只用 x/y/w/h。
          note as DragNote & Rectangle,
          pressDecision.carry,
          pressDecision.click,
        );
      },
      onPointerMove: (moveEvent: FacePressEvent): void => deps.updateBoardDragBound(moveEvent, false),
      onPointerUp: (upEvent: FacePressEvent): void => deps.updateBoardDragBound(upEvent, true),
      onPointerCancel: deps.endBoardDragForEvent,
    };
}
