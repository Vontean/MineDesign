/** Restored application module; prepare first, initialize in original order. */
import type { HostCapabilityName, HostCapabilityValue, HostLoadedCapability, RuntimeHost } from "../contracts/host";

/** 按方法名检查过的能力：该方法确实是函数，参数与返回值由调用方按协议处理。 */
export type CapabilityWithMethod<C, M extends string> = C & Record<M, (...args: unknown[]) => unknown>;
export type CapabilityGuard<M extends string> = <C>(capability: C) => capability is CapabilityWithMethod<C, M>;

const capabilityTimeoutMs = 45e3;
function getClaudeHost(): RuntimeHost | undefined {
  // MineDesign: the host is globalThis.designHost (packages/design/src/editor/design-host.ts), not globalThis.claude.
  return globalThis.designHost;
}
function hasCapabilityLoader(): boolean {
  return typeof getClaudeHost()?.use == "function";
}
function getCachedHostCapability<N extends HostCapabilityName>(name: N): RuntimeHost[N] | undefined {
  return getClaudeHost()?.[name];
}
async function requestHostCapability(name: HostCapabilityName): Promise<HostLoadedCapability> {
  let host = getClaudeHost();
  if (typeof host?.use != "function") return null;
  let capability = await host.use.call(host, name);
  return capability?.available === false ? null : capability;
}
async function resolveHostCapability<N extends HostCapabilityName, T extends HostCapabilityValue<N>>(
  name: N,
  isUsable: (capability: HostCapabilityValue<N>) => capability is T,
  timeoutMs: number = capabilityTimeoutMs,
): Promise<T | null> {
  let cachedCapability = getCachedHostCapability(name);
  return isUsable(cachedCapability)
    ? cachedCapability
    : awaitHostCapability(name, isUsable, timeoutMs);
}
async function awaitHostCapability<N extends HostCapabilityName, T extends HostCapabilityValue<N>>(
  name: N,
  isUsable: (capability: HostCapabilityValue<N>) => capability is T,
  timeoutMs: number = capabilityTimeoutMs,
): Promise<T | null> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    let timeoutPromise = new Promise<null>(
        (resolve) =>
          (timeout = setTimeout(resolve, timeoutMs, null)),
      ),
      capability = await Promise.race([
        requestHostCapability(name),
        timeoutPromise,
      ]);
    return isUsable(capability) ? capability : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
function hasCapabilityMethod<M extends string>(method: M): CapabilityGuard<M> {
  return <C>(capability: C): capability is CapabilityWithMethod<C, M> =>
    (typeof capability == "object" || typeof capability == "function") &&
    capability !== null &&
    // 前两个条件已确认 capability 是非空对象或函数，可以按名字读取成员
    typeof (capability as Record<string, unknown>)[method] == "function";
}
export {
  awaitHostCapability,
  capabilityTimeoutMs,
  getCachedHostCapability,
  getClaudeHost,
  hasCapabilityLoader,
  hasCapabilityMethod,
  requestHostCapability,
  resolveHostCapability,
};
