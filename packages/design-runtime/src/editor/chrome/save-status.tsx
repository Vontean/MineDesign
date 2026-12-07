import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { Button } from "@minedesign/cds/button/button";
import { initializeCdsIndex } from "@minedesign/cds/index";
import { load_react, load_react_jsx_runtime } from "../../dependencies";
import { toModuleNamespace } from "../../module-helpers";
import { CdsIsland, initializePlatformCdsIsland } from "../../platform/cds-island";

/** 保存状态提示需要的最小的文档接口。
 * readOnly/stashOffer/restoreStash/discardStash 在运行时由画布文档对象提供，
 * 但调用方画布接口尚未声明它们，故这里按可选声明。 */
interface SaveStatusDocument {
  subscribe(listener: () => void): () => void;
  subscribeSave(listener: () => void): () => void;
  readOnly(): boolean;
  save(): unknown;
  stashOffer(): unknown;
  restoreStash(): void;
  discardStash(): void;
}

interface DocumentSaveStatusProps {
  doc: SaveStatusDocument;
  onSave?: () => void;
  docked?: boolean;
  belowPickerBar?: boolean;
}

var reactChromeSaveStatus: typeof import("react") & { default: typeof import("react") };
var jsxChromeSaveStatus: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
function DocumentSaveStatus({
  doc: doc,
  onSave: onSave,
  docked = false,
  belowPickerBar = false,
}: DocumentSaveStatusProps): React.ReactElement | null {
  useUiLocale();
  let [, rerender]: [number, (next: (tick: number) => number) => void] = (0, reactChromeSaveStatus.useState)(0);
  (0, reactChromeSaveStatus.useEffect)(() => {
    let unsubscribeDoc = doc.subscribe(
        (): void => rerender((tick: number): number => tick + 1),
      ),
      unsubscribeSave = doc.subscribeSave(
        (): void => rerender((tick: number): number => tick + 1),
      );
    return (): void => {
      unsubscribeDoc();
      unsubscribeSave();
    };
  }, [doc]);
  (0, reactChromeSaveStatus.useEffect)(() => {
    let handleKeyDown = (event: KeyboardEvent): void => {
      event.defaultPrevented ||
        ((event.metaKey || event.ctrlKey) &&
          event.key.toLowerCase() === "s" &&
          (event.preventDefault(),
          doc.readOnly() || (onSave ? onSave() : doc.save())));
    };
    window.addEventListener("keydown", handleKeyDown);
    return (): void =>
      window.removeEventListener("keydown", handleKeyDown);
  }, [doc]);
  if (!doc.stashOffer()) return null;
  let isReadOnly = doc.readOnly();
  return (
    <CdsIsland className={"contents"}>
      <div
        className={
          (belowPickerBar
            ? "top-[52px] pointer-coarse:top-[68px]"
            : docked
              ? "top-11 pointer-coarse:top-[52px]"
              : "top-[calc(var(--tb-overlay-h,54px)+4px)]") +
          " absolute inset-x-3 z-40 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-surface-panel px-4 py-2 shadow-panel-sm"
        }
      >
        <span className={"min-w-0 text-footnote text-secondary"}>
          {uiMessage("inspector.saveStatus.youHaveUnsavedWorkFromAPreviousSession")}
          {isReadOnly ? (uiMessage("inspector.saveStatus.thisViewCanTSave")) : ("")}
        </span>
        <span className={"ml-auto flex shrink-0 items-center gap-1"}>
          <Button
            type={"button"}
            variant={"primary"}
            onClick={(): void => doc.restoreStash()}
          >
            {uiMessage("inspector.saveStatus.restore")}
          </Button>
          <Button
            type={"button"}
            variant={"ghost"}
            onClick={(): void => doc.discardStash()}
          >
            {uiMessage("inspector.saveStatus.discard")}
          </Button>
        </span>
      </div>
    </CdsIsland>
  );
}
export {
  DocumentSaveStatus,
  jsxChromeSaveStatus,
  reactChromeSaveStatus,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react、load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并调用 initializeCdsIndex、initializePlatformCdsIsland）
export function installEditorChromeSaveStatus(): () => void {
  return () => {
    reactChromeSaveStatus = toModuleNamespace(
      load_react(),
      1,
    );
    initializeCdsIndex();
    initializePlatformCdsIsland();
    jsxChromeSaveStatus = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
