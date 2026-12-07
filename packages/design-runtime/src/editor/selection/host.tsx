import { Component, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { useUiLocale } from '../../ui-locale.ts';
import type { ElementSelectionEntry } from "./canvas-selection";

/** 挂在画布里的编辑器组件（快速编辑浮层）收到的属性：画布在渲染时给出的当前状态。 */
export interface HostedEditorComponentProps {
  host: unknown;
}

/** HostedEditor 的属性：host 在每次渲染时调用，取画布当前状态。 */
export interface HostedEditorProps {
  host: () => unknown;
}

type SelectionActionHandler = (action: unknown, payload: unknown) => unknown;

// 以下状态由快速编辑模块通过 set* 注册，画布与批注通过 HostedEditor、runSelectionAction 与 awaitEditorReady 使用。
let selectionActionHandler: SelectionActionHandler | null = null;
let editorReady: Promise<boolean> | null = null;
let selectionHostFactory: unknown = null;
let hostedEditorComponent: ComponentType<HostedEditorComponentProps> | null = null;
const hostedEditorSubscribers = new Set<() => void>();

/** 注册（或用 null 清除）处理 Send to Claude 等选区动作的函数。 */
export function setSelectionActionHandler(handler: SelectionActionHandler | null): void {
  selectionActionHandler = handler;
}

/** 注册编辑器是否可用：Promise 兑现为 true 才算可用，被拒绝按不可用处理。 */
export function setEditorReadyPromise(readyPromise: Promise<unknown>): void {
  editorReady = readyPromise.then(
    (isReady) => isReady === true,
    () => false,
  );
}

/** 记录快速编辑创建选区侧通道的工厂；目前没有读取方。 */
export function setSelectionHostFactory(factory: unknown): void {
  selectionHostFactory = factory;
}

/** 注册要挂在画布里的编辑器组件，已挂载的 HostedEditor 随即重新渲染。 */
export function setHostedEditorComponent(component: ComponentType<HostedEditorComponentProps> | null): void {
  if (hostedEditorComponent !== component) {
    hostedEditorComponent = component;
    for (const notifySubscriber of [...hostedEditorSubscribers]) notifySubscriber();
  }
}

/** 编辑器是否可用；还没有注册时为 false。 */
export const awaitEditorReady = (): Promise<boolean> => editorReady ?? Promise.resolve(false);

/** 执行选区动作；没有注册处理函数时兑现为 null。 */
export const runSelectionAction = (action: unknown, payload: unknown): unknown =>
  selectionActionHandler === null ? Promise.resolve(null) : selectionActionHandler(action, payload);

/**
 * 画板里当前选中的元素，按 files 的顺序给出 { file, tids }。
 * 只包含选区属于该画板当前组件（名字与 currentNameOf 一致）且有元素的画板。
 */
export function selectedElementLocations(
  files: readonly string[],
  locationMap: ReadonlyMap<string, ElementSelectionEntry>,
  currentNameOf: (file: string) => string | null,
): Array<{ file: string; tids: number[] }> {
  return files.flatMap((file) => {
    const entry = locationMap.get(file);
    return entry !== undefined && entry.name !== null && entry.name === currentNameOf(file) && entry.tids.length > 0
      ? [{ file, tids: [...entry.tids] }]
      : [];
  });
}

const subscribeHostedEditor = (subscriber: () => void): (() => void) => {
  hostedEditorSubscribers.add(subscriber);
  return () => {
    hostedEditorSubscribers.delete(subscriber);
  };
};

/** 编辑器组件渲染出错时整体隐藏，不影响画布。 */
class HostedEditorErrorBoundary extends Component<{ children?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** 渲染已注册的编辑器组件；没有注册时不渲染任何内容。 */
export function HostedEditor({ host }: HostedEditorProps) {
  useUiLocale();
  const HostedEditorComponent = useSyncExternalStore(
    subscribeHostedEditor,
    () => hostedEditorComponent,
    () => null,
  );
  return HostedEditorComponent === null ? null : (
    <HostedEditorErrorBoundary>
      <HostedEditorComponent host={host()} />
    </HostedEditorErrorBoundary>
  );
}
