/** Restored application module; prepare first, initialize in original order. */

const editCountStoragePrefix = "appifact:edits:";
const PlatformEditCountPattern = /^([0-9]{1,9})(?:\/[0-9]{1,9})?$/;
var PlatformEditCountAlias: number;
let lastEditTime = -1 / 0;
const PlatformEditCountNow = (): number => Date.now();
const PlatformEditCountSubscribers: Set<(editCount: number) => void> = new Set();
function normalizeArtifactPath(artifactPath: string): string {
  return artifactPath.replace(/\/_f\/[^/]+(\/|$)/, "/_f/_$1");
}
function getEditCountStorageKey(): string | null {
  return typeof location === "undefined"
    ? null
    : editCountStoragePrefix + normalizeArtifactPath(location.pathname);
}
function readEditCount(): number {
  try {
    let storageKey = getEditCountStorageKey(),
      storedCountMatch = PlatformEditCountPattern.exec(
        storageKey === null ? "" : (sessionStorage.getItem(storageKey) ?? ""),
      );
    return storedCountMatch === null ? 0 : Number(storedCountMatch[1]);
  } catch {
    return 0;
  }
}
function writeEditCount(editCount: number): void {
  try {
    let storageKey = getEditCountStorageKey();
    storageKey !== null && sessionStorage.setItem(storageKey, String(editCount));
  } catch {}
}
function getEditCount(): number {
  PlatformEditCountAlias ??= readEditCount();
  return PlatformEditCountAlias;
}
function recordEdit(): void {
  let now = PlatformEditCountNow(),
    isSameEditBurst = now - lastEditTime < 500;
  lastEditTime = now;
  if (isSameEditBurst) return;
  let nextEditCount = Math.min(getEditCount() + 1, 999999999);
  if (nextEditCount !== PlatformEditCountAlias) {
    PlatformEditCountAlias = nextEditCount;
    writeEditCount(nextEditCount);
    for (let listener of [...PlatformEditCountSubscribers])
      listener(nextEditCount);
  }
}
function subscribeEditCount(listener: (editCount: number) => void): () => void {
  PlatformEditCountSubscribers.add(listener);
  return () => {
    PlatformEditCountSubscribers.delete(listener);
  };
}
export {
  editCountStoragePrefix,
  getEditCount,
  getEditCountStorageKey,
  normalizeArtifactPath,
  PlatformEditCountAlias,
  PlatformEditCountNow,
  PlatformEditCountPattern,
  PlatformEditCountSubscribers,
  readEditCount,
  recordEdit,
  subscribeEditCount,
  writeEditCount,
};
