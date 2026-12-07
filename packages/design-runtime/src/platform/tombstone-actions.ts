/** Restored application module; prepare first, initialize in original order. */

interface TombstoneDocumentState {
  tombstone?: boolean;
  deadStore?: boolean;
  canWrite?: boolean;
}
type TombstoneAction = "nothing" | "reopen-read-only-and-tell" | "tell";
function getTombstoneAction(
  documentState: TombstoneDocumentState,
): TombstoneAction {
  return !documentState.tombstone || documentState.deadStore
    ? "nothing"
    : documentState.canWrite
      ? "reopen-read-only-and-tell"
      : "tell";
}
export {
  getTombstoneAction,
};
