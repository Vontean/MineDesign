/** 工具栏共享的保存状态与撤销接口；只含类型，避免运行期依赖。 */

/** 工具栏显示的保存状态。 */
export interface ToolbarSaveState {
  status: string;
  message?: string;
}

/** 工具栏撤销按钮需要的操作。 */
export interface ToolbarUndoApi {
  subscribe(listener: () => void): () => void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
}
