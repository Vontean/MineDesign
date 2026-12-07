/** Restored application module; prepare first, initialize in original order. */
import { parseDocumentComments } from "./comments";
import type { DocumentComment } from "./database-document-store";
import { structurallyEqual } from "./document-values";

const CommentsValue = "comments";
function decomposeComments(
  comments: DocumentComment[],
  existingStates: ReadonlyMap<string, Readonly<Record<string, unknown>>> | undefined,
  stateCache: Map<string, Record<string, unknown>>,
): void {
  for (let value of comments) {
    let commentKey = CommentsValue + "/" + value.id,
      state: Record<string, unknown> = {};
    for (let [propertyName, propertyValue] of Object.entries(value))
      propertyValue !== undefined && (state[propertyName] = propertyValue);
    let cachedState = existingStates?.get(commentKey);
    stateCache.set(
      commentKey,
      cachedState !== undefined && structurallyEqual(cachedState, state)
        ? cachedState
        : state,
    );
  }
}
function composeComments(
  commentStates: ReadonlyMap<string, Readonly<Record<string, unknown>>>,
): DocumentComment[] {
  let items: DocumentComment[] = [],
    value = CommentsValue + "/";
  for (let [commentKey, commentState] of commentStates)
    !commentKey.startsWith(value) ||
      commentKey.indexOf("/", value.length) >= 0 ||
      // 状态由 decomposeComments 从完整批注逐字段复制而来，字段与 DocumentComment 一致。
      items.push({
        ...commentState,
        id: commentKey.slice(value.length),
      } as DocumentComment);
  return parseDocumentComments(items);
}
export {
  CommentsValue,
  composeComments,
  decomposeComments,
};
