/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";
import { readReadOnlyStash } from "./document-stash";
import { getAssetsCapability } from "./image-upload";
import { canRequestPublishCapability } from "./publish";
import { getCurrentUserCanEdit, getCurrentUserPermission } from "./user-capabilities";

const SIGN_IN_REQUIRED_REASON =
  // MineDesign: user-facing copy calls the agent "the agent", not Claude.
  "Sign in to see this content, then reload the page. If you\u2019re already signed in, you might not have access to it.";
const EDITING_UNAVAILABLE_REASON = "Editing isn\u2019t available in this view.";
const LIVE_READONLY_REASON = "Read-only. You can view live changes.";
const CANVAS_READ_ERROR_REASON: Dynamic =
  "Couldn\u2019t read the full file list. Reload to try again.";
const unavailableEmbeddedCache = {
  read: () => null,
  write: () => false,
  clear() {},
};
const EMPTY_EMBEDDED_CONTENT = {
  title: "",
  readme: "",
  readmeMeta: "",
  css: "",
  js: "",
  emulator: false,
};
async function resolveDesignWriteAccess(): Promise<Dynamic> {
  if (!canRequestPublishCapability())
    return {
      canWrite: false,
      reason: EDITING_UNAVAILABLE_REASON,
    };
  let value: Dynamic = readReadOnlyStash();
  if (value !== null)
    return {
      canWrite: false,
      reason: value,
    };
  let [canWriteData, canWriteFiles, canEdit, assetsCapability]: Dynamic = await Promise.all([
    getCurrentUserPermission("data.write"),
    getCurrentUserPermission("files.write"),
    getCurrentUserCanEdit(),
    getAssetsCapability(),
  ]);
  return canWriteData !== null || canWriteFiles !== null
    ? (canWriteData === true || canWriteFiles === true) && canEdit !== false
      ? {
          canWrite: true,
        }
      : {
          canWrite: false,
          reason: LIVE_READONLY_REASON,
        }
    : canEdit !== true && assetsCapability === null
      ? {
          canWrite: false,
          reason: LIVE_READONLY_REASON,
        }
      : {
          canWrite: true,
        };
}
function createReadonlyEmbeddedCache(readOnlyReason?: string) {
  return {
    read: () => readOnlyReason,
    write: () => false,
    clear() {},
  };
}
function createEmbeddedReadonlyState(
  content?: Dynamic,
  readOnlyReason = SIGN_IN_REQUIRED_REASON,
): Dynamic {
  return {
    embeddedState: {
      title:
        typeof document !== "undefined"
          ? (document).title
          : undefined,
      content: content,
      comments: [],
    },
    roFlag: createReadonlyEmbeddedCache(readOnlyReason),
    stash: unavailableEmbeddedCache,
    canPublish: true,
    pageParts: EMPTY_EMBEDDED_CONTENT,
  };
}
export {
  CANVAS_READ_ERROR_REASON,
  createEmbeddedReadonlyState,
  createReadonlyEmbeddedCache,
  EDITING_UNAVAILABLE_REASON,
  EMPTY_EMBEDDED_CONTENT,
  LIVE_READONLY_REASON,
  resolveDesignWriteAccess,
  SIGN_IN_REQUIRED_REASON,
  unavailableEmbeddedCache,
};
