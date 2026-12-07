import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */

interface HotVersion {
  ver: string;
  seq?: number;
}
interface HotFileChange {
  path: string;
  kind: string;
}
interface HotUpdate {
  from: HotVersion;
  to: HotVersion;
  changed: HotFileChange[] | null;
  required: string;
  adopt?(): void;
  defer?(): void;
  restart?(): void;
}
type HotAnswer = void | "restart" | "deferred" | "applied" | Promise<"applied">;
interface HotCapability {
  accept(callback: (update: HotUpdate) => HotAnswer): void;
  ready?(callback: (carried: unknown) => Promise<void> | undefined): void;
  snapshot?(callback: (context: unknown) => unknown): void;
  restart?(options: { note: string }): void;
}
interface HotVersionView {
  version: string;
  seq?: number;
}
interface HotQueuedUpdate {
  from: HotVersionView;
  to: HotVersionView;
  changed: HotFileChange[] | null;
  at: number;
}
interface HotOwedUpdate {
  reason: string;
  from: HotVersionView;
  to: HotVersionView;
  at: number;
}
interface HotEvent {
  type: string;
  from?: string;
  to?: string;
  reason?: string;
  decision?: string;
  why?: string;
  heldMs?: number;
  timedOut?: boolean;
  carried?: boolean;
  fromSeq?: number;
  toSeq?: number;
  required?: string;
  shape?: string;
  changed?: { path: string; kind: string; klass: string }[] | null;
  busy?: boolean;
  early?: boolean;
}
interface HotAttachment {
  onEvent?(event: HotEvent): void;
  reveal?: PromiseLike<unknown>;
  restore?(carried: unknown): void;
  snapshot?(context: unknown): unknown;
  onBeforeRestart?(reason: string): void;
}
interface HotReloadBridge {
  active: boolean;
  queued: HotQueuedUpdate[];
  restarted: boolean;
  carried: unknown;
  events: HotEvent[];
  owed(): HotOwedUpdate | undefined;
  takeOwed(): HotOwedUpdate | undefined;
  attach(attachment: HotAttachment): void;
  release(): void;
  detach(): void;
  armReady(): void;
  live?(): boolean;
}
interface ActiveHotReloadBridge extends HotReloadBridge {
  active: true;
  live(): boolean;
}
interface HotReloadTimers {
  setTimeout(callback: () => void, delayMs: number): ReturnType<typeof setTimeout>;
  clearTimeout?(timer: ReturnType<typeof setTimeout> | undefined): void;
}
interface HotReloadOptions {
  hot?: HotCapability | null;
  embedded?: boolean;
  isCode?(path: string): boolean;
  now?(): number;
  timers?: HotReloadTimers;
  revealHoldMs?: number;
  ready?: "now" | "later";
}

const isHotReloadCodeFile = (filePath: string): boolean =>
  filePath === "index.html" ||
  filePath === "SKILL.md" ||
  filePath.startsWith("artifact-type/");
const hotReloadControllers: WeakMap<object, ActiveHotReloadBridge> = new WeakMap();
var applicationBootTime: number;
var isEmbeddedApplication: boolean;
var hotReloadController: HotReloadBridge;
function getHotReloadCapability(): HotCapability | null {
  try {
    // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
    let capability = (globalThis).designHost?.hot;
    return (typeof capability == "object" || typeof capability == "function") &&
      capability !== null
      ? capability
      : null;
  } catch {
    return null;
  }
}
function createDisabledHotReloadController(): HotReloadBridge {
  return {
    active: false,
    queued: [],
    restarted: false,
    carried: undefined,
    events: [],
    owed: () => {},
    takeOwed: () => {},
    attach() {},
    release() {},
    detach() {},
    armReady() {},
  };
}
function getHotReloadController(hot?: HotCapability | null): HotReloadBridge | undefined {
  let capability: HotCapability | null = hot === undefined ? getHotReloadCapability() : hot;
  if (capability === null) return;
  let controller: ActiveHotReloadBridge | undefined = hotReloadControllers.get(capability);
  return controller !== undefined && controller.live() ? controller : undefined;
}
function createHotReloadController(reloadOptions: HotReloadOptions = {}): HotReloadBridge {
  let capability: HotCapability | null =
    reloadOptions.hot !== undefined ? reloadOptions.hot : getHotReloadCapability();
  if (
    reloadOptions.embedded === true ||
    capability === null ||
    typeof capability.accept != "function"
  )
    return createDisabledHotReloadController();
  let existingController: ActiveHotReloadBridge | undefined = hotReloadControllers.get(capability);
  if (existingController !== undefined && existingController.live()) return existingController;
  let isCodePath: (path: string) => boolean = reloadOptions.isCode ?? isHotReloadCodeFile,
    now: () => number = reloadOptions.now ?? (() => Date.now()),
    scheduleTimeout: (run: () => void, delayMs: number) => ReturnType<typeof setTimeout> =
      (run: () => void, delayMs: number): ReturnType<typeof setTimeout> =>
        reloadOptions.timers !== undefined
          ? reloadOptions.timers.setTimeout(run, delayMs)
          : setTimeout(run, delayMs),
    cancelTimeout: (timeoutId?: ReturnType<typeof setTimeout>) => void = (
      timeoutId?: ReturnType<typeof setTimeout>,
    ): void => {
      reloadOptions.timers !== undefined
        ? reloadOptions.timers.clearTimeout?.(timeoutId)
        : clearTimeout(timeoutId);
    },
    queuedUpdates: HotQueuedUpdate[] = [],
    recentEvents: HotEvent[] = [],
    pendingEvents: HotEvent[] = [],
    hooks: HotAttachment = {},
    owedUpdate: HotOwedUpdate | undefined,
    carriedState: unknown,
    restarted: boolean = false,
    restored: boolean = false,
    released: boolean = false,
    detached: boolean = false,
    finishPendingReveal: ((timedOut: boolean) => void) | undefined;
  function recordEvent(event: HotEvent): void {
    recentEvents.push(event);
    recentEvents.length > 50 && recentEvents.shift();
    if (hooks.onEvent === undefined) {
      pendingEvents.push(event);
      pendingEvents.length > 50 && pendingEvents.shift();
      return;
    }
    try {
      hooks.onEvent(event);
    } catch {}
  }
  let readVersion: (snapshot: HotVersion) => HotVersionView = (snapshot: HotVersion): HotVersionView => ({
    version: snapshot.ver,
    ...(snapshot.seq !== undefined
      ? {
          seq: snapshot.seq,
        }
      : {}),
  });
  function finishRevealWhenReady(): void {
    let finishReveal = finishPendingReveal;
    finishReveal !== undefined &&
      (hooks.reveal !== undefined
        ? Promise.resolve(hooks.reveal).then(
            (): void => finishReveal(false),
            (): void => finishReveal(false),
          )
        : (released || detached) && finishReveal(false));
  }
  function deferRestart(
    update: HotUpdate,
    updateEvent: HotEvent,
    reason: string,
    previousVersion: HotVersionView,
    nextVersion: HotVersionView,
  ): "deferred" | undefined {
    owedUpdate = {
      reason: reason,
      from: owedUpdate?.from ?? previousVersion,
      to: nextVersion,
      at: now(),
    };
    let explanation =
      reason === "code"
        ? "a changed path is the page\u2019s own code"
        : "required is " + String(update.required);
    recordEvent({
      ...updateEvent,
      decision: "defer",
      get why() { return (explanation) + ("; the editor is still booting, so the restart waits until it has attached"); },
    });
    recordEvent({
      type: "deferred",
      from: previousVersion.version,
      to: nextVersion.version,
      reason: reason,
    });
    if (typeof update.defer == "function") {
      try {
        update.defer();
      } catch {}
      return;
    }
    return "deferred";
  }
  capability.accept((update: HotUpdate) => {
    if (detached) {
      if (typeof update.restart == "function") {
        try {
          update.restart();
        } catch {}
        return;
      }
      return "restart";
    }
    if (released) return;
    let previousVersion = readVersion(update.from),
      nextVersion = readVersion(update.to),
      restartReason: string | undefined =
        update.required !== "none"
          ? "required"
          : update.changed !== null &&
              update.changed.some(
                (change: HotFileChange): boolean => isCodePath(change.path),
              )
            ? "code"
            : undefined,
      updateEvent: HotEvent = {
        type: "update",
        from: previousVersion.version,
        to: nextVersion.version,
        ...(previousVersion.seq !== undefined
          ? {
              fromSeq: previousVersion.seq,
            }
          : {}),
        ...(nextVersion.seq !== undefined
          ? {
              toSeq: nextVersion.seq,
            }
          : {}),
        required: String(update.required),
        shape: typeof update.adopt == "function" ? "calls" : "string",
        changed:
          update.changed === null
            ? null
            : update.changed.map(
                (source: HotFileChange): { path: string; kind: string; klass: string } => ({
                  path: source.path,
                  kind: String(source.kind),
                  klass: isCodePath(source.path) ? "code" : "content",
                }),
              ),
        busy: false,
        early: true,
      };
    if (restartReason !== undefined)
      return deferRestart(update, updateEvent, restartReason, previousVersion, nextVersion);
    if (typeof update.adopt == "function")
      try {
        update.adopt();
      } catch {
        return deferRestart(update, updateEvent, "required", previousVersion, nextVersion);
      }
    queuedUpdates.push({
      from: previousVersion,
      to: nextVersion,
      changed: update.changed,
      at: now(),
    });
    recordEvent({
      ...updateEvent,
      decision: "adopt",
      why: "content only; the editor is still booting, so the rows wait for it",
    });
    return "applied";
  });
  let readyArmed = false;
  function registerReadyHandler(): void {
    if (!(readyArmed || typeof capability?.ready != "function")) {
      readyArmed = true;
      try {
        capability.ready((restartState: unknown) => {
          carriedState = restartState;
          restarted = true;
          if (hooks.restore !== undefined && !restored) {
            restored = true;
            try {
              hooks.restore(restartState);
            } catch {}
          }
          let revealStartedAt = now();
          return new Promise<void>((resolve: () => void) => {
            let finishReveal: (timedOut: boolean) => void = (timedOut: boolean): void => {
                finishPendingReveal === finishReveal &&
                  ((finishPendingReveal = undefined),
                  timedOut || cancelTimeout(revealTimeout),
                  recordEvent({
                    type: "reveal",
                    heldMs: now() - revealStartedAt,
                    timedOut: timedOut,
                    carried: restartState != null,
                  }),
                  resolve());
              },
              revealTimeout: ReturnType<typeof setTimeout> = scheduleTimeout(
                (): void => finishReveal(true),
                reloadOptions.revealHoldMs ?? 4500,
              );
            finishPendingReveal = finishReveal;
            finishRevealWhenReady();
          });
        });
      } catch {}
    }
  }
  reloadOptions.ready === "now" && registerReadyHandler();
  if (typeof capability.snapshot == "function")
    try {
      capability.snapshot(
        (snapshotContext: unknown): unknown =>
          detached
            ? null
            : hooks.snapshot !== undefined
              ? hooks.snapshot(snapshotContext)
              : (carriedState ?? null),
      );
    } catch {}
  let controller: ActiveHotReloadBridge = {
    active: true,
    queued: queuedUpdates,
    get restarted(): boolean {
      return restarted;
    },
    get carried(): unknown {
      return carriedState;
    },
    events: recentEvents,
    owed: (): HotOwedUpdate | undefined => owedUpdate,
    takeOwed(): HotOwedUpdate | undefined {
      let update: HotOwedUpdate | undefined = owedUpdate;
      owedUpdate = undefined;
      return update;
    },
    attach(nextHooks: HotAttachment) {
      registerReadyHandler();
      nextHooks.snapshot !== undefined && (hooks.snapshot = nextHooks.snapshot);
      nextHooks.restore !== undefined && (hooks.restore = nextHooks.restore);
      nextHooks.reveal !== undefined && (hooks.reveal = nextHooks.reveal);
      nextHooks.onBeforeRestart !== undefined &&
        (hooks.onBeforeRestart = nextHooks.onBeforeRestart);
      if (nextHooks.onEvent !== undefined) {
        hooks.onEvent = nextHooks.onEvent;
        for (let event of pendingEvents.splice(0))
          try {
            nextHooks.onEvent(event);
          } catch {}
      }
      if (restarted && !restored && hooks.restore !== undefined) {
        restored = true;
        try {
          hooks.restore(carriedState);
        } catch {}
      }
      finishRevealWhenReady();
    },
    release() {
      released = true;
      finishRevealWhenReady();
    },
    detach() {
      if (detached) return;
      released = true;
      detached = true;
      finishRevealWhenReady();
      let update: HotOwedUpdate | undefined = owedUpdate;
      owedUpdate = undefined;
      if (update !== undefined) {
        try {
          hooks.onBeforeRestart?.("deferred-update");
        } catch {}
        try {
          capability.restart?.({
            note: "deferred-update",
          });
        } catch {}
      }
    },
    armReady() {
      detached || registerReadyHandler();
    },
    live: () => !released && !detached,
  };
  hotReloadControllers.set(capability, controller);
  return controller;
}
export {
  applicationBootTime,
  createDisabledHotReloadController,
  createHotReloadController,
  getHotReloadCapability,
  getHotReloadController,
  hotReloadController,
  hotReloadControllers,
  isEmbeddedApplication,
  isHotReloadCodeFile,
};
// 保留 install（spec 例外 ③ 跨模块调用：创建热更新控制器，并记录启动时间）
export function installPlatformHotReload(): () => void {
  return () => {
    applicationBootTime =
      typeof performance !== "undefined" ? performance.now() : 0;
    isEmbeddedApplication =
      typeof window !== "undefined" &&
      (window).__appifactEmbed !== undefined;
    hotReloadController = createHotReloadController({
      embedded: isEmbeddedApplication,
    });
  };
}
