/** Restored application module; prepare first, initialize in original order. */

const PickerHiddenTagsPattern = /^[a-z0-9-]{1,48}$/;
const PickerHiddenTagsSubscribers = new Set<string>();
const PickerHiddenTagsListeners = new Set<() => void>();
var PickerHiddenTagsItems: string[];
function notifyHiddenPickerTags(): void {
  PickerHiddenTagsItems = [...PickerHiddenTagsSubscribers];
  for (let value of PickerHiddenTagsListeners) value();
}
function registerHiddenPickerTag(tagName: string): () => void {
  return !PickerHiddenTagsPattern.test(tagName) ||
    PickerHiddenTagsSubscribers.has(tagName)
    ? (): void => {}
    : (PickerHiddenTagsSubscribers.add(tagName),
      notifyHiddenPickerTags(),
      (): void => {
        PickerHiddenTagsSubscribers.delete(tagName) && notifyHiddenPickerTags();
      });
}
function getHiddenPickerTags(): string[] {
  return PickerHiddenTagsItems;
}
function subscribeHiddenPickerTags(listener: () => void): () => void {
  PickerHiddenTagsListeners.add(listener);
  return (): void => {
    PickerHiddenTagsListeners.delete(listener);
  };
}
export {
  getHiddenPickerTags,
  notifyHiddenPickerTags,
  PickerHiddenTagsItems,
  PickerHiddenTagsPattern,
  PickerHiddenTagsSubscribers,
  PickerHiddenTagsListeners,
  registerHiddenPickerTag,
  subscribeHiddenPickerTags,
};
export function installEditorPickerHiddenTags(): () => void {
  return () => {
    PickerHiddenTagsItems = [];
  };
}
