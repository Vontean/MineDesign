/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";
import { readReadOnlyStash } from "./document-stash";
import { getAssetsCapability } from "./image-upload";
import { canRequestPublishCapability } from "./publish";
import { getCurrentUserCanEdit, getCurrentUserPermission } from "./user-capabilities";

const SIGN_IN_REQUIRED_REASON: Dynamic =
  // MineDesign: user-facing copy calls the agent "the agent", not Claude.
  "Sign in to see this content, then reload the page. If you\u2019re already signed in, you might not have access to it.";
const EDITING_UNAVAILABLE_REASON: Dynamic = "Editing isn\u2019t available in this view.";
const LIVE_READONLY_REASON: Dynamic = "Read-only. You can view live changes.";
const CANVAS_READ_ERROR_REASON: Dynamic =
  "Couldn\u2019t read the full file list. Reload to try again.";
const unavailableEmbeddedCache: Dynamic = {
  read: (): Dynamic => null,
  write: (): Dynamic => false,
  clear(): Dynamic {},
};
const EMPTY_EMBEDDED_CONTENT: Dynamic = {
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
function createReadonlyEmbeddedCache(readOnlyReason?: Dynamic): Dynamic {
  return {
    read: (): Dynamic => readOnlyReason,
    write: (): Dynamic => false,
    clear(): Dynamic {},
  };
}
function createEmbeddedReadonlyState(
  content?: Dynamic,
  readOnlyReason: Dynamic = SIGN_IN_REQUIRED_REASON,
): Dynamic {
  return {
    embeddedState: {
      title:
        typeof document !== "undefined"
          ? (document as Dynamic).title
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
