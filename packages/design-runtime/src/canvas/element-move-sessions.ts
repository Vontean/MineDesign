import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { DropPlan, DropPlanLanding, DragTravel, DragTraveller, PlacementMode } from "./design-canvas/drag-types";
import type { PickerDropItem } from "../contracts/picker-bridge";
import type { Point, Rectangle } from "../contracts/geometry";
import type {
  CanvasDragTarget,
  ClientPoint,
  ElementMoveGesture,
  ElementMoveHost,
  ElementMoveSessions,
  ModifierKeys,
  MoveDropPlan,
  MoveFileState,
  MoveMember,
  MoveSession,
  MoveTarget,
  MoveTargetCandidate,
  PointerModifiers,
  TravellerMapEntry,
  Travellers,
  TravelPiece,
} from "../contracts/element-move-session";

const canvasTargetKey = "<canvas>";
const readPointerModifiers = (event: ModifierKeys): PointerModifiers => ({ alt: false, ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey });
const isPointerAltPressed = (event: ModifierKeys): boolean => event.altKey;
const placementModeForModifiers = (mods: PointerModifiers): PlacementMode => mods.ctrl ? "keep" : "flow";
const isPrimaryModifierPressed = (event: ModifierKeys): boolean => event.metaKey || event.ctrlKey;
export const releaseGuardMs = 5e3;
export const travelCommitTimeoutMs = 3e4;

function randomSessionToken(): string {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(8)),
    (byte: number): string => byte.toString(16).padStart(2, "0"),
  ).join("");
}
function pointerDelta(point: Point, origin: Point): Point {
  return {
    x: point.x - origin.x,
    y: point.y - origin.y,
  };
}
function createElementMoveSessions(host: ElementMoveHost): ElementMoveSessions {
  let activeMove: MoveSession | null = null,
    closeTarget = (move: MoveSession, target: MoveTarget): void => {
      if (!target.pure || target.canvas) return;
      let closePromise: Promise<boolean | undefined> = (target.opened ?? Promise.resolve(true))
        .then(
          (): Promise<boolean> | undefined =>
            host.handle(target.file)?.moveHost(move.key, "close"),
        )
        .catch((): boolean => false);
      move.closing.set(target.file, closePromise);
    },
    cancelMove = (event: MoveSession): void => {
      let target = event.target;
      target &&
        (host.handle(target.file)?.dropPlanClear(event.key),
        closeTarget(event, target),
        (event.target = null));
      for (let [file, fileState] of event.files)
        fileState.started && host.handle(file)?.moveCancel(event.key);
      event.live &&
        !event.canvasCommitted &&
        (event.canvas.files.size > 0 || event.canvas.notes.size > 0) &&
        host.canvas.cancel(event.key, event.pointerId);
      event.committed = true;
      releasedMove === event && (releasedMove = null);
      finishMove(event);
    },
    finishMove = (explicitMove?: MoveSession): void => {
      let move = explicitMove ?? activeMove;
      if (!move) return;
      let isActive = activeMove === move;
      isActive && (activeMove = null);
      move.done = true;
      move.off();
      clearInterval(move.keepalive);
      for (let fileState of move.files.values())
        fileState.raf && cancelAnimationFrame(fileState.raf);
      host.showGhost(null);
      if (!!isActive) {
        host.setGestureSource("set-move", false);
        host.setHeldCover(null);
        try {
          move.captureEl?.releasePointerCapture(move.pointerId);
        } catch {}
      }
    },
    cancelActive = (): void => {
      !activeMove || activeMove.releasing || cancelMove(activeMove);
    },
    startFileMoves = async (move: MoveSession): Promise<void> => {
      let pressPoint = host.canvasPoint(
        move.press.clientX,
        move.press.clientY,
      );
      await Promise.all(
        [...move.files].map(
          async ([file, fileState]: [string, MoveFileState]): Promise<void> => {
            let fileHandle = host.handle(file),
              origin = host.origin(file),
              isLeader: boolean =
                "file" in move.leader && move.leader.file === file,
              leaderTid: number | undefined =
                isLeader && "tid" in move.leader
                  ? move.leader.tid
                  : fileState.tids[0];
            if (
              !fileHandle ||
              !origin ||
              !fileHandle.isReady() ||
              leaderTid === undefined
            ) {
              move.dropped.push(file);
              return;
            }
            let grabOffset: Point | null = isLeader
                ? pointerDelta(pressPoint, origin)
                : null,
              startResult = await fileHandle
                .moveStart(
                  move.key,
                  leaderTid,
                  grabOffset,
                  move.last.mods,
                  fileState.tids,
                )
                .catch((): null => null);
            if (!startResult) {
              move.dropped.push(file);
              return;
            }
            if (move.done) {
              fileHandle.moveCancel(move.key);
              return;
            }
            if (!isLeader && startResult.tids.length < fileState.tids.length) {
              fileHandle.moveCancel(move.key);
              move.dropped.push(file);
              return;
            }
            fileState.started = true;
            fileState.tids = startResult.tids;
            fileState.members = startResult.members ?? [];
            fileState.anchor = grabOffset ?? {
              x: startResult.rect.x + startResult.rect.w / 2,
              y: startResult.rect.y + startResult.rect.h / 2,
            };
            updateMove(move);
          },
        ),
      );
    },
    updateTarget = (event: MoveSession): void => {
      let hit = host.targetAt(
        event.last.clientX,
        event.last.clientY,
      );
      event.blockedTarget = hit?.blocked ? hit.file : null;
      let allowedHit = hit?.blocked ? null : hit,
        nextTarget: MoveTargetCandidate | null = allowedHit
          ? event.files.get(allowedHit.file)?.started
            ? {
                file: allowedHit.file,
                pure: false,
              }
            : {
                file: allowedHit.file,
                pure: true,
              }
          : !hit && event.files.size > 0 && host.piecesAllowed()
            ? {
                file: canvasTargetKey,
                pure: true,
                canvas: true,
              }
            : null,
        target = event.target;
      target &&
        (!nextTarget || nextTarget.file !== target.file) &&
        (target.canvas || host.handle(target.file)?.dropPlanClear(event.key),
        closeTarget(event, target),
        (event.dropPlan = null));
      if (nextTarget && (!target || target.file !== nextTarget.file)) {
        let openPromise: Promise<boolean> | null =
          nextTarget.pure && !nextTarget.canvas
            ? (event.closing.get(nextTarget.file) ?? Promise.resolve()).then(
                (): boolean | Promise<boolean> =>
                  host.handle(nextTarget.file)?.moveHost(event.key, "open") ??
                  false,
              )
            : null;
        event.target = {
          ...nextTarget,
          opened: openPromise,
        };
      } else nextTarget || (event.target = null);
      let pointerPoint = host.canvasPoint(
          event.last.clientX,
          event.last.clientY,
        ),
        pressPoint = host.canvasPoint(
          event.press.clientX,
          event.press.clientY,
        );
      for (let [file, fileState] of event.files) {
        if (!fileState.started) continue;
        let isOutsideSource = (): boolean => {
            let origin = host.origin(file),
              bounds = host.bounds(file);
            if (!origin || !bounds) return true;
            let isInBounds = (
              x: number,
              y: number,
            ): boolean =>
              x >= bounds.x &&
              y >= bounds.y &&
              x <= bounds.x + bounds.w &&
              y <= bounds.y + bounds.h;
            return fileState.members.some((member: MoveMember): boolean => {
              let centerX: number =
                  origin.x + member.rect.x + member.rect.w / 2,
                centerY: number =
                  origin.y + member.rect.y + member.rect.h / 2;
              return (
                isInBounds(centerX, centerY) &&
                !isInBounds(
                  centerX + (pointerPoint.x - pressPoint.x),
                  centerY + (pointerPoint.y - pressPoint.y),
                )
              );
            });
          },
          shouldTravel: boolean =
            nextTarget != null &&
            (nextTarget.canvas
              ? event.last.alt || isOutsideSource()
              : nextTarget.file !== file || event.last.alt);
        shouldTravel && !fileState.travelling
          ? ((fileState.travelling = true),
            host.handle(file)?.moveExit(event.key))
          : !shouldTravel &&
            fileState.travelling &&
            ((fileState.travelling = false),
            host.handle(file)?.moveReturn(event.key));
      }
    },
    collectTravellers = (move: MoveSession): Travellers => {
      let pressPoint = host.canvasPoint(
          move.press.clientX,
          move.press.clientY,
        ),
        items: PickerDropItem[] = [],
        memberMap: TravellerMapEntry[] = [];
      for (let [file, fileState] of move.files) {
        if (!fileState.travelling) continue;
        let origin = host.origin(file);
        if (origin)
          for (let member of fileState.members) {
            let length: number = items.length;
            items.push({
              tid: length,
              tag: member.tag,
              w: member.rect.w,
              h: member.rect.h,
              dx: origin.x + member.rect.x - pressPoint.x,
              dy: origin.y + member.rect.y - pressPoint.y,
            });
            memberMap.push({
              file: file,
              tid: member.tid,
              index: length,
            });
          }
      }
      return {
        members: items,
        map: memberMap,
      };
    },
    planDrop: (event: MoveSession, isForced?: boolean) => Promise<void> | null = (
      event: MoveSession,
      isForced: boolean = false,
    ): Promise<void> | null => {
      let target = event.target;
      if (!target || target.canvas) return null;
      if (event.planInFlight) {
        event.planPending = true;
        return event.planInFlight;
      }
      let { members: members, map: memberMap } = collectTravellers(event);
      if (members.length === 0) return null;
      let origin = host.origin(target.file),
        targetHandle = host.handle(target.file);
      if (!origin || !targetHandle) return null;
      let state: ClientPoint = {
          clientX: event.last.clientX,
          clientY: event.last.clientY,
        },
        mode: PlacementMode = placementModeForModifiers(event.last.mods),
        isAlt: boolean = event.last.alt,
        grabOffset = pointerDelta(
          host.canvasPoint(state.clientX, state.clientY),
          origin,
        );
      event.planInFlight = (target.opened ?? Promise.resolve(true))
        .then(
          (isOpened?: boolean): Promise<DropPlan | null> | null =>
            isOpened
              ? targetHandle.dropPlanAt(event.key, grabOffset, members, mode)
              : null,
        )
        .then((plan?: DropPlan | null): void => {
          event.target?.file === target.file &&
            (event.dropPlan = plan
              ? {
                  file: target.file,
                  plan: plan,
                  members: memberMap,
                  at: state,
                  mode: mode,
                  alt: isAlt,
                }
              : null);
        })
        .catch((): void => {
          event.target?.file === target.file && (event.dropPlan = null);
        })
        .finally((): void => {
          event.planInFlight = null;
          event.planPending &&
            !event.done &&
            !isForced &&
            !event.releasing &&
            ((event.planPending = false), planDrop(event));
        });
      return event.planInFlight;
    },
    updateMove = (event: MoveSession): void => {
      if (event.done) return;
      updateTarget(event);
      let pointer = host.canvasPoint(
          event.last.clientX,
          event.last.clientY,
        ),
        press = host.canvasPoint(
          event.press.clientX,
          event.press.clientY,
        );
      for (let [file, fileState] of event.files) {
        if (!fileState.started || !fileState.anchor) continue;
        if (fileState.travelling) {
          host.handle(file)?.moveTouch(event.key);
          continue;
        }
        let state: Point = {
          x: fileState.anchor.x + (pointer.x - press.x),
          y: fileState.anchor.y + (pointer.y - press.y),
        };
        fileState.pending = {
          ...state,
          mods: event.last.mods,
        };
        !fileState.raf &&
          (fileState.raf = requestAnimationFrame((): void => {
            fileState.raf = 0;
            let pending = fileState.pending;
            fileState.pending = null;
            !(!pending || event.done) &&
              host.handle(file)?.moveMove(
                event.key,
                {
                  x: pending.x,
                  y: pending.y,
                },
                pending.mods,
              );
          }));
      }
      if (event.target) {
        let target = event.target;
        target.pure &&
          (target.opened ?? Promise.resolve(true)).then(
            (isOpened?: boolean): void => {
              isOpened &&
                event.target === target &&
                !event.done &&
                host.handle(target.file)?.moveTouch(event.key);
            },
          );
        planDrop(event);
        let { members: members } = collectTravellers(event);
        if (members.length === 0) host.showGhost(null);
        else if (
          placementModeForModifiers(event.last.mods) === "keep" ||
          event.target?.canvas
        )
          host.showGhost(
            members.map(
              (member: PickerDropItem): Rectangle => ({
                x: pointer.x + member.dx,
                y: pointer.y + member.dy,
                w: member.w,
                h: member.h,
              }),
            ),
          );
        else {
          let y: number = pointer.y;
          host.showGhost(
            members.map((member: PickerDropItem): Rectangle => {
              let state: Rectangle = {
                x: pointer.x - member.w / 2,
                y: y,
                w: member.w,
                h: member.h,
              };
              y += member.h + 8;
              return state;
            }),
          );
        }
      } else host.showGhost(null);
    },
    startMove = (move: MoveSession): void => {
      if (!(move.live || move.done)) {
        move.live = true;
        if (move.canvas.files.size > 0 || move.canvas.notes.size > 0) {
          let firstCanvasItem = (): CanvasDragTarget => {
              let [files] = move.canvas.files,
                [notes] = move.canvas.notes;
              return files !== undefined
                ? {
                    file: files,
                  }
                : {
                    // 运行时保证：进入这里说明 files 为空，调用前的条件已确认 notes 至少有一个成员。
                    note: notes as string,
                  };
            },
            leader: CanvasDragTarget =
              "canvas" in move.leader
                ? move.leader.canvas
                : "file" in move.leader
                  ? {
                      file: move.leader.file,
                    }
                  : firstCanvasItem();
          host.canvas.start(
            move.key,
            move.pointerId,
            leader,
            move.canvas,
            move.press.clientX,
            move.press.clientY,
          );
        }
        move.starting = (move.armWait ?? Promise.resolve(true)).then(
          async (isArmed?: boolean): Promise<void> => {
            if (!move.done) {
              if (!isArmed) {
                cancelMove(move);
                return;
              }
              await startFileMoves(move);
            }
          },
        );
        move.keepalive = window.setInterval((): void => {
          move.done || updateMove(move);
        }, 2e4);
      }
    },
    commitMove = async (): Promise<void> => {
      if (!activeMove) return;
      let move = activeMove;
      if (!move.live) {
        let stillAction = move.stillAction;
        finishMove();
        stillAction?.();
        return;
      }
      move.releasing = true;
      releasedMove = move;
      releasedAt = Date.now();
      let releasedStamp: number = releasedAt;
      move.offPointer();
      host.showGhost(null);
      if (host.readOnly()) {
        cancelMove(move);
        return;
      }
      let hasCanvasItems: boolean =
          move.canvas.files.size > 0 || move.canvas.notes.size > 0,
        isCanvasTravel: boolean =
          move.target?.canvas === true &&
          [...move.files.values()].some(
            (fileState: MoveFileState): boolean =>
              fileState.started && fileState.travelling,
          ),
        updateCanvasDrop: () => boolean = (): boolean =>
          hasCanvasItems
            ? host.canvas.update(
                move.key,
                move.pointerId,
                move.last.clientX,
                move.last.clientY,
                move.last.free,
                true,
                move.key,
                move.last.alt,
              )
            : true,
        canvasDropOk: boolean = isCanvasTravel || move.last.alt ? true : updateCanvasDrop();
      move.canvasCommitted = true;
      move.blockedTarget &&
        move.files.size > 0 &&
        !move.last.alt &&
        host.say(
          uiMessage("canvas.workingState.thatArtboardIsPlayingStop"),
        );
      await move.starting;
      if (move.done) return;
      let pointer = host.canvasPoint(
          move.last.clientX,
          move.last.clientY,
        ),
        press = host.canvasPoint(
          move.press.clientX,
          move.press.clientY,
        ),
        entries: Map<string, DropPlanLanding[]> = new Map(),
        items: string[] = [],
        target = move.target;
      if (target && !target.canvas) {
        let awaitWithTimeout = (promise?: Promise<unknown> | null): Promise<unknown> =>
          promise
            ? Promise.race([
                promise,
                new Promise(
                  (resolve) => setTimeout(resolve, 1500),
                ),
              ])
            : Promise.resolve();
        await awaitWithTimeout(move.planInFlight);
        let dropPlan = move.dropPlan;
        (!dropPlan ||
          dropPlan.file !== target.file ||
          dropPlan.at.clientX !== move.last.clientX ||
          dropPlan.at.clientY !== move.last.clientY ||
          dropPlan.mode !== placementModeForModifiers(move.last.mods) ||
          dropPlan.alt !== move.last.alt) &&
          ((move.planPending = false),
          await awaitWithTimeout(planDrop(move, true)));
      }
      let currentPlan: MoveDropPlan | null =
          target &&
          move.dropPlan &&
          move.dropPlan.file === target.file &&
          move.dropPlan.at.clientX === move.last.clientX &&
          move.dropPlan.at.clientY === move.last.clientY &&
          move.dropPlan.mode === placementModeForModifiers(move.last.mods) &&
          move.dropPlan.alt === move.last.alt
            ? move.dropPlan
            : null,
        travelPlan: DragTravel | null = null;
      if (target && currentPlan) {
        let travellerMap: Map<string, { tid: number; index: number }[]> = new Map();
        for (let member of currentPlan.members) {
          if (!move.files.get(member.file)?.travelling) continue;
          let indices = travellerMap.get(member.file) ?? [];
          indices.push({
            tid: member.tid,
            index: member.index,
          });
          travellerMap.set(member.file, indices);
        }
        travellerMap.size > 0 &&
          (travelPlan = {
            target: target.file,
            pureTarget: target.pure,
            plan: currentPlan.plan,
            travellers: [...travellerMap].map(
              ([file, members]: [string, { tid: number; index: number }[]]): DragTraveller => ({
                file: file,
                members: members,
              }),
            ),
            endHome: (file: string): void =>
              host.handle(file)?.moveCancel(move.key),
            ...(move.last.alt
              ? {
                  copy: true,
                }
              : {}),
          });
      } else if (target?.canvas && isCanvasTravel) {
        let { members: canvasMembers, map: canvasMap } = collectTravellers(move),
          travellerMap: Map<string, { tid: number; index: number }[]> = new Map();
        for (let entry of canvasMap) {
          let indices = travellerMap.get(entry.file) ?? [];
          indices.push({
            tid: entry.tid,
            index: entry.index,
          });
          travellerMap.set(entry.file, indices);
        }
        travelPlan = {
          target: canvasTargetKey,
          pureTarget: true,
          plan: {
            container: null,
            landing: [],
            refused: [],
          },
          travellers: [...travellerMap].map(
            ([file, members]: [string, { tid: number; index: number }[]]): DragTraveller => ({
              file: file,
              members: members,
            }),
          ),
          pieces: canvasMap.map((entry: TravellerMapEntry): TravelPiece => {
            let member = canvasMembers[entry.index];
            return {
              file: entry.file,
              tid: entry.tid,
              index: entry.index,
              box: {
                x: pointer.x + member.dx,
                y: pointer.y + member.dy,
                w: member.w,
                h: member.h,
              },
            };
          }),
          endHome: (file: string): void =>
            host.handle(file)?.moveCancel(move.key),
          ...(move.last.alt
            ? {
                copy: true,
              }
            : {}),
        };
      }
      let isNothingDropped: boolean = move.last.alt && !travelPlan;
      if (isNothingDropped) {
        hasCanvasItems && host.canvas.cancel(move.key, move.pointerId);
        for (let [file, fileState] of move.files)
          fileState.started &&
            (fileState.raf &&
              (cancelAnimationFrame(fileState.raf), (fileState.raf = 0)),
            host.handle(file)?.moveCancel(move.key));
        let hint: string = move.blockedTarget
          ? uiMessage("canvas.workingState.thatArtboardIsPlaying")
          : target && !target.canvas
            ? uiMessage("canvas.workingState.thatArtboardDidNotAnswer")
            : target
              ? uiMessage("canvas.workingState.nothingCouldTravelTryAgain")
              : host.piecesAllowed()
                ? uiMessage("canvas.workingState.releaseOverAnArtboardOr")
                : uiMessage("canvas.workingState.releaseOverAnArtboard");
        host.say(uiMessage("canvas.workingState.nothingCopied") + hint);
        target &&
          !target.canvas &&
          (host.handle(target.file)?.dropPlanClear(move.key),
          closeTarget(move, target));
        for (let file of move.files.keys())
          host.handle(file)?.moveSettle();
        finishMove(move);
        move.committed = true;
        move.offKeys();
        releasedMove === move && (releasedMove = null);
        return;
      } else move.last.alt && !isCanvasTravel && (canvasDropOk = updateCanvasDrop());
      await Promise.all(
        [...move.files].map(
          async ([file, fileState]: [string, MoveFileState]): Promise<void> => {
            if (!fileState.started || !fileState.anchor) return;
            let handle = host.handle(file);
            if (!handle) return;
            fileState.raf &&
              (cancelAnimationFrame(fileState.raf), (fileState.raf = 0));
            if (fileState.travelling) {
              if (
                travelPlan &&
                travelPlan.travellers.some(
                  (traveller: DragTraveller): boolean => traveller.file === file,
                )
              )
                return;
              handle.moveCancel(move.key);
              items.push(file);
              return;
            }
            let state: Point = {
                x: fileState.anchor.x + (pointer.x - press.x),
                y: fileState.anchor.y + (pointer.y - press.y),
              },
              endResult = await Promise.race([
                handle
                  .moveEnd(move.key, state, move.last.mods, fileState.tids)
                  .catch((): null => null),
                new Promise<DropPlanLanding | null>(
                  (resolve) =>
                    setTimeout((): void => resolve(null), 1500),
                ),
              ]);
            endResult
              ? entries.set(file, [endResult])
              : (handle.moveCancel(move.key), items.push(file));
          },
        ),
      );
      finishMove(move);
      let markCommitted = (): void => {
          move.committed ||
            ((move.committed = true),
            move.offKeys(),
            releasedMove === move && (releasedMove = null));
        },
        timeoutId = setTimeout(
          markCommitted,
          travelPlan
            ? travelCommitTimeoutMs
            : Math.max(0, releaseGuardMs - (Date.now() - releasedAt)),
        ),
        didLandOnTarget: boolean = false;
      try {
        let commitResult = await host.commit({
          token: move.key,
          releasedAt: releasedStamp,
          plans: entries,
          unanswered: [...items, ...move.dropped],
          canvasMoved: hasCanvasItems && !isNothingDropped,
          canvasDropped: hasCanvasItems && !isNothingDropped && !canvasDropOk,
          copy: move.last.alt,
          canvas: isCanvasTravel ? updateCanvasDrop : (): void => {},
          travel: travelPlan,
        });
        didLandOnTarget =
          !!travelPlan &&
          !!commitResult &&
          !!commitResult.written &&
          commitResult.written.includes(travelPlan.target);
      } finally {
        clearTimeout(timeoutId);
        markCommitted();
        target &&
          !target.canvas &&
          (didLandOnTarget && travelPlan && target.file === travelPlan.target
            ? (host.handle(target.file)?.dropPlanClear(move.key, true),
              setTimeout((): void => closeTarget(move, target), 150))
            : (host.handle(target.file)?.dropPlanClear(move.key),
              closeTarget(move, target)));
      }
    },
    stopListening: (() => void) | null = null,
    releasedMove: MoveSession | null = null,
    releasedAt = 0;
  return {
    active: (): boolean => activeMove !== null,
    begin(gesture: ElementMoveGesture): boolean {
      if (
        releasedMove &&
        !releasedMove.committed &&
        Date.now() - releasedAt < releaseGuardMs
      )
        return false;
      activeMove && cancelActive();
      stopListening?.();
      stopListening = null;
      let moveKey = randomSessionToken(),
        entries: Map<string, MoveFileState> = new Map();
      for (let [file, tids] of gesture.files)
        tids.length > 0 &&
          entries.set(file, {
            tids: [...tids],
            started: false,
            anchor: null,
            pending: null,
            raf: 0,
            members: [],
            travelling: false,
          });
      let handlePointerMove = (pointerEvent: PointerEvent): void => {
          if (
            !(!activeMove || pointerEvent.pointerId !== activeMove.pointerId) &&
            ((activeMove.last = {
              clientX: pointerEvent.clientX,
              clientY: pointerEvent.clientY,
              mods: readPointerModifiers(pointerEvent),
              free: isPrimaryModifierPressed(pointerEvent),
              alt: isPointerAltPressed(pointerEvent),
            }),
            !(
              !activeMove.live &&
              Math.hypot(
                pointerEvent.clientX - activeMove.press.clientX,
                pointerEvent.clientY - activeMove.press.clientY,
              ) < host.slopPx
            ))
          ) {
            if (host.readOnly()) {
              cancelActive();
              return;
            }
            startMove(activeMove);
            (activeMove.canvas.files.size > 0 || activeMove.canvas.notes.size > 0) &&
              host.canvas.update(
                activeMove.key,
                activeMove.pointerId,
                pointerEvent.clientX,
                pointerEvent.clientY,
                isPrimaryModifierPressed(pointerEvent),
                false,
                undefined,
                isPointerAltPressed(pointerEvent),
              );
            updateMove(activeMove);
          }
        },
        handlePointerUp = (pointerEvent: PointerEvent): void => {
          if (!activeMove || pointerEvent.pointerId !== activeMove.pointerId) return;
          let previousAlt: boolean = activeMove.last.alt;
          activeMove.last = {
            clientX: pointerEvent.clientX,
            clientY: pointerEvent.clientY,
            mods: readPointerModifiers(pointerEvent),
            free: isPrimaryModifierPressed(pointerEvent),
            alt: isPointerAltPressed(pointerEvent),
          };
          activeMove.live && activeMove.last.alt !== previousAlt && updateTarget(activeMove);
          commitMove();
        },
        handlePointerCancel = (pointerEvent: PointerEvent): void => {
          !activeMove || pointerEvent.pointerId !== activeMove.pointerId || cancelActive();
        },
        handleBlur = (): void => {
          isEscapeHeld = false;
          cancelActive();
          stopKeyListeners();
        },
        isEscapeHeld: boolean = false,
        isCutShortcut = (event: KeyboardEvent): boolean =>
          (event.metaKey || event.ctrlKey) &&
          !event.shiftKey &&
          event.key.toLowerCase() === "x",
        handleKey: (event: KeyboardEvent) => void = (event: KeyboardEvent): void => {
          if (moveSession.releasing && !moveSession.committed) {
            (event.key === "Escape" ||
              event.key === "Delete" ||
              event.key === "Backspace" ||
              isCutShortcut(event) ||
              ((event.metaKey || event.ctrlKey) &&
                (event.key === "z" ||
                  event.key === "Z" ||
                  event.key === "y"))) &&
              (event.preventDefault(),
              event.stopImmediatePropagation(),
              event.key === "Escape" && (isEscapeHeld = event.type === "keydown"));
            return;
          }
          if (event.key === "Escape" && event.type === "keyup") {
            isEscapeHeld = false;
            activeMove || stopKeyListeners();
            return;
          }
          if (event.key === "Escape" && event.type === "keydown" && isEscapeHeld) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
          }
          if (activeMove) {
            if (event.key === "Escape" && event.type === "keydown") {
              event.preventDefault();
              event.stopImmediatePropagation();
              isEscapeHeld = true;
              cancelActive();
              return;
            }
            if (
              activeMove.live &&
              (event.key === "Delete" ||
                event.key === "Backspace" ||
                isCutShortcut(event))
            ) {
              event.preventDefault();
              event.stopImmediatePropagation();
              return;
            }
            activeMove.live &&
              !event.repeat &&
              (event.key === "Meta" ||
                event.key === "Control" ||
                event.key === "Alt" ||
                event.key === "Shift") &&
              ((activeMove.last = {
                ...activeMove.last,
                mods: readPointerModifiers(event),
                free: isPrimaryModifierPressed(event),
                alt: isPointerAltPressed(event),
              }),
              (activeMove.canvas.files.size > 0 || activeMove.canvas.notes.size > 0) &&
                host.canvas.update(
                  activeMove.key,
                  activeMove.pointerId,
                  activeMove.last.clientX,
                  activeMove.last.clientY,
                  isPrimaryModifierPressed(event),
                  false,
                  undefined,
                  isPointerAltPressed(event),
                ),
              updateMove(activeMove));
          }
        },
        stopKeyListeners: () => void = (): void => {
          window.removeEventListener(
            "keydown",
            handleKey,
            true,
          );
          window.removeEventListener("keyup", handleKey, true);
          stopListening === stopKeyListeners && (stopListening = null);
        };
      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerCancel);
      window.addEventListener("blur", handleBlur);
      window.addEventListener("keydown", handleKey, true);
      window.addEventListener("keyup", handleKey, true);
      let pressPoint: ClientPoint = {
          clientX: gesture.clientX,
          clientY: gesture.clientY,
        },
        stopPointerListeners = (): void => {
          window.removeEventListener("pointermove", handlePointerMove);
          window.removeEventListener("pointerup", handlePointerUp);
          window.removeEventListener(
            "pointercancel",
            handlePointerCancel,
          );
          window.removeEventListener("blur", handleBlur);
        },
        moveSession: MoveSession = {
          key: moveKey,
          pointerId: gesture.pointerId,
          captureEl: gesture.captureEl,
          press: pressPoint,
          last: {
            clientX: gesture.from?.clientX ?? gesture.clientX,
            clientY: gesture.from?.clientY ?? gesture.clientY,
            mods: {
              alt: false,
              ctrl: false,
              meta: false,
              shift: false,
            },
            free: false,
            alt: false,
          },
          leader: gesture.leader,
          files: entries,
          canvas: gesture.canvas,
          live: false,
          starting: null,
          keepalive: 0,
          dropped: [],
          armWait: gesture.armWait,
          stillAction: gesture.stillAction,
          heldCover: gesture.heldCover,
          done: false,
          releasing: false,
          canvasCommitted: false,
          committed: false,
          offPointer: stopPointerListeners,
          offKeys: (): void => {
            isEscapeHeld ? (stopListening = stopKeyListeners) : stopKeyListeners();
          },
          target: null,
          blockedTarget: null,
          dropPlan: null,
          closing: new Map<string, Promise<boolean | undefined>>(),
          planInFlight: null,
          planPending: false,
          off: (): void => {
            stopPointerListeners();
            (moveSession.releasing && !moveSession.committed) || moveSession.offKeys();
          },
        };
      activeMove = moveSession;
      host.claimKeyboard();
      host.setGestureSource("set-move", true);
      host.setHeldCover(gesture.heldCover);
      try {
        gesture.captureEl?.setPointerCapture(gesture.pointerId);
      } catch {}
      gesture.from &&
        Math.hypot(
          gesture.from.clientX - gesture.clientX,
          gesture.from.clientY - gesture.clientY,
        ) >= host.slopPx &&
        (startMove(activeMove),
        (activeMove.canvas.files.size > 0 || activeMove.canvas.notes.size > 0) &&
          host.canvas.update(
            activeMove.key,
            activeMove.pointerId,
            activeMove.last.clientX,
            activeMove.last.clientY,
            false,
            false,
          ),
        updateMove(activeMove));
      return true;
    },
  };
}

export { createElementMoveSessions, pointerDelta, randomSessionToken };

