import type { DesignHost } from "@minedesign/editor-host/design";

/**
 * `use` 按名字加载到的能力。`available` 为 false 表示宿主声明了这项能力但当前不可用；
 * 其余成员由各读取点用 hasCapabilityMethod 按方法名检查后再调用。
 */
export type HostLoadedCapability = { readonly available?: boolean } | null | undefined;

/**
 * 运行时从 globalThis.designHost 读取的宿主。字段来自 DesignHost（@minedesign/editor-host/design）；
 * 另外几项是运行时会探测、但 MineDesign 宿主不提供的能力（design-host.ts 的「不提供」），
 * 读取点都有兜底，这里只声明为可选，具体形状由读取点自行检查。
 */
export interface RuntimeHost extends DesignHost {
  use?(name: HostCapabilityName): Promise<HostLoadedCapability>;
  sample?: unknown;
  db?: unknown;
  room?: unknown;
}

export type HostCapabilityName = Exclude<keyof RuntimeHost, "use">;

/** 一项能力可能的取值：宿主对象上的字段，或经 use 加载的结果。 */
export type HostCapabilityValue<N extends HostCapabilityName> = RuntimeHost[N] | HostLoadedCapability;
