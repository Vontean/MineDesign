// 保留动态类型（spec 例外 T5：fast-edit 整体锁定，功能开关关闭，经用户确认）
/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";
import { setEditorReadyPromise } from "../editor/selection/host";
import { registerFastEditComposer } from "./composer";
import { embeddedFastEditWorkerSource, resolveSamplingCapability } from "./sampling-capability";
import { createSamplingClient, fastEditSandboxAdapter } from "./sandbox-adapter";
import { installFastEditWorker } from "./sandbox";
import { fastEditCanvasSystemPrompt, fastEditFilesSystemPrompt } from "./system-prompts";
import { awaitFeatureFlag } from "../platform/feature-flags";

const FAST_EDIT_WORKER_META_NAME: Dynamic = "fast-edit-worker-file";
const FAST_EDIT_WORKER_FETCH_RETRY_MS: Dynamic = [1500, 6e3];
const FAST_EDIT_WORKER_FETCH_TIMEOUT_MS: Dynamic = 3e4;
const FAST_EDIT_FEATURE_FLAG: Dynamic = "design_fast_edit";
const FAST_EDIT_SAMPLING_FLAG: Dynamic = "design_fast_edit_sample";
const FAST_EDIT_MODEL_TIERS: Dynamic = ["quick", "default", "complex"];
const FAST_EDIT_REASONING_EFFORTS: Dynamic = ["low", "medium", "high"];
async function loadFastEditWorker(options?: Dynamic): Promise<Dynamic> {
  let workerUrl: Dynamic = options.address();
  if (workerUrl === undefined) return false;
  for (let index: Dynamic = 0; ; index++) {
    let controller: Dynamic = new AbortController(),
      value: Dynamic = options.timer(
        FAST_EDIT_WORKER_FETCH_TIMEOUT_MS,
        (): Dynamic => controller.abort(),
      ),
      httpStatus: Dynamic = 0,
      workerBytes: Dynamic;
    try {
      let response: Dynamic = await options.fetch(workerUrl, {
        priority: "low",
        signal: controller.signal,
      });
      httpStatus = response.status;
      response.ok && (workerBytes = new Uint8Array(await response.arrayBuffer()));
    } catch {
      httpStatus = 0;
    } finally {
      value();
    }
    if (workerBytes !== undefined)
      try {
        return await options.accept(workerBytes);
      } catch {
        return false;
      }
    if (
      !(httpStatus === 0 || httpStatus === 401 || httpStatus === 403) ||
      index >= FAST_EDIT_WORKER_FETCH_RETRY_MS.length
    )
      return false;
    await options.wait(FAST_EDIT_WORKER_FETCH_RETRY_MS[index]);
  }
}
function getFastEditWorkerUrl(): Dynamic {
  if (typeof document === "undefined") return;
  let value: Dynamic = (document as Dynamic)
    .querySelector('meta[name="' + FAST_EDIT_WORKER_META_NAME + '"]')
    ?.getAttribute("content");
  if (value)
    try {
      return new URL(value, (document as Dynamic).baseURI).href;
    } catch {
      return;
    }
}
async function readFastEditSamplingConfiguration(): Promise<Dynamic> {
  let {
      modelTier: value,
      model: model,
      effort: requestedEffort,
    }: Dynamic = await awaitFeatureFlag(
      FAST_EDIT_SAMPLING_FLAG,
      {
        modelTier: "quick",
      },
    ),
    effort: Dynamic = FAST_EDIT_REASONING_EFFORTS.find(
      (input?: Dynamic): Dynamic => input === requestedEffort,
    );
  return {
    modelTier:
      FAST_EDIT_MODEL_TIERS.find(
        (input?: Dynamic): Dynamic => input === value,
      ) ?? "quick",
    ...(typeof model == "string" && model !== ""
      ? {
          model: model,
        }
      : {}),
    ...(effort !== undefined
      ? {
          effort: effort,
        }
      : {}),
  };
}
function initializeFastEdit(
  readFeatureFlag: Dynamic = awaitFeatureFlag,
  registerComposer: Dynamic = registerFastEditComposer,
): Dynamic {
  let enabledPromise: Dynamic = readFeatureFlag(
      FAST_EDIT_FEATURE_FLAG,
      false,
    ),
    workerAvailablePromise: Dynamic = enabledPromise
      .then(
        (input?: Dynamic): Dynamic =>
          input
            ? embeddedFastEditWorkerSource !== ""
              ? installFastEditWorker(
                  new TextEncoder().encode(
                    embeddedFastEditWorkerSource,
                  ),
                )
              : loadFastEditWorker({
                  address: getFastEditWorkerUrl,
                  fetch: (url?: Dynamic, options?: Dynamic): Dynamic =>
                    fetch(url, options),
                  wait: (delayMs: number): Dynamic =>
                    new Promise(
                      (resolve?: Dynamic): Dynamic =>
                        setTimeout(resolve, delayMs),
                    ),
                  timer: (delayMs?: number, options?: Dynamic): Dynamic => {
                    let value: Dynamic = setTimeout(options, delayMs);
                    return (): Dynamic => clearTimeout(value);
                  },
                  accept: installFastEditWorker,
                })
            : false,
      )
      .catch((): Dynamic => false);
  setEditorReadyPromise(
    enabledPromise.then(
      async (input?: Dynamic): Promise<Dynamic> =>
        input &&
        (await resolveSamplingCapability(
          (candidate?: Dynamic): Dynamic => typeof candidate == "function",
        )) !== null &&
        (await workerAvailablePromise),
    ),
  );
  enabledPromise.then(async (input?: Dynamic): Promise<Dynamic> => {
    if (!input) return;
    let { modelTier: value, ...samplingOptions }: Dynamic =
      await readFastEditSamplingConfiguration();
    registerComposer({
      commentRules: fastEditCanvasSystemPrompt,
      newArtboardRules: fastEditFilesSystemPrompt,
      createEngine: (capability?: Dynamic): Dynamic =>
        createSamplingClient(capability, samplingOptions),
      sandbox: {
        ...fastEditSandboxAdapter,
        available: workerAvailablePromise,
      },
      tier: value,
    });
  });
}
export {
  FAST_EDIT_FEATURE_FLAG,
  FAST_EDIT_MODEL_TIERS,
  FAST_EDIT_REASONING_EFFORTS,
  FAST_EDIT_SAMPLING_FLAG,
  FAST_EDIT_WORKER_FETCH_RETRY_MS,
  FAST_EDIT_WORKER_FETCH_TIMEOUT_MS,
  FAST_EDIT_WORKER_META_NAME,
  getFastEditWorkerUrl,
  initializeFastEdit,
  loadFastEditWorker,
  readFastEditSamplingConfiguration,
};
