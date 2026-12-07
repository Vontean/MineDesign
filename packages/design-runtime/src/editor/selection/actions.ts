import { uiMessage } from '@minedesign/contracts/ui-messages';

/** 去掉画板文件路径的目录与 .dc.html 后缀，得到组件名。 */
export const SelectionActionsReplace = (filePath: string): string =>
  (filePath.split("/").pop() ?? filePath).replace(/\.dc\.html$/, "");

/** 不参与选择与排序的辅助标签。 */
export const SelectionActionsHelmetScHelmetPattern =
  /^(helmet|sc-helmet|script|style|link|noscript|template)$/i;

/**
 * 删除或复制所选元素没有完全成功时给用户的提示。
 * hasConflicts 为 true 表示部分画板刚被别人改动，按 conflictedArtboardCount 说明受影响的画板数；
 * 为 false 表示整个操作都被别人的改动抢先了。
 */
export function selectionActionFailureMessage(
  actionKind: "delete" | "duplicate",
  conflictedArtboardCount: number,
  hasConflicts: boolean,
): string {
  const retryVerb = actionKind === "delete" ? uiMessage("inspector.actions.pressDelete") : "duplicate";
  if (!hasConflicts)
    return (
      uiMessage("inspector.actions.couldnT") +
      actionKind +
      " the elements you selected: someone else’s edit arrived first. Select them again and " +
      retryVerb +
      "."
    );
  const artboardCountLabel =
    conflictedArtboardCount === 1 ? uiMessage("inspector.actions.oneArtboard") : conflictedArtboardCount + " artboards";
  return (
    (actionKind === "delete" ? "Deleted" : "Duplicated") +
    ", except in " +
    artboardCountLabel +
    " that someone else just changed. Select the elements there again and " +
    retryVerb +
    (actionKind === "delete" ? "." : " again.")
  );
}
