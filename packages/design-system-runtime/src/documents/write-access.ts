import type * as Host from "../contracts/platform-host";
import type * as React from "react";
/** Restored application module; prepare first, initialize in original order. */
import { selfPublishAvailable } from "./self-publish";
import { readCurrentArtifactReadOnlyReason } from "./storage";
import { currentUserCan, currentUserCanEdit } from "../host/user-api";
import { getAssetsCapability } from "../media/assets";

const CONTENT_SIGN_IN_REQUIRED_MESSAGE: string = "Sign in to see this content, then reload the page. If you’re already signed in, you might not have access to it.";
const EDITING_UNAVAILABLE_MESSAGE: string = "Editing isn’t available in this view.";
const LIVE_READ_ONLY_MESSAGE: string = "Read-only. You can view live changes.";
const FILE_LIST_UNAVAILABLE_MESSAGE: string = "Couldn’t read the full file list. Reload to try again.";
const unavailableStorageSlot: Host.StorageSlot = {
  read: (): null => null,
  write: (): boolean => false,
  clear(): void {},
};
async function determineSlidesWriteAccess(): Promise<Host.WriteAccess> {
  if (!selfPublishAvailable()) {
    return {
      canWrite: false,
      reason: EDITING_UNAVAILABLE_MESSAGE,
    };
  }
  let options = readCurrentArtifactReadOnlyReason();
  if (options !== null) {
    return {
      canWrite: false,
      reason: options,
    };
  }
  let [value, canEditSlides, canEditImages, writeAccessError] = await Promise.all([
    currentUserCan("data.write"),
    currentUserCan("files.write"),
    currentUserCanEdit(),
    getAssetsCapability(),
  ]);
  if (value !== null || canEditSlides !== null) {
    if ((value === true || canEditSlides === true) && canEditImages !== false) {
      return {
        canWrite: true,
      };
    } else {
      return {
        canWrite: false,
        reason: LIVE_READ_ONLY_MESSAGE,
      };
    }
  }
  if (canEditImages !== true && writeAccessError === null) {
    return {
      canWrite: false,
      reason: LIVE_READ_ONLY_MESSAGE,
    };
  }
  return {
    canWrite: true,
  };
}
export {
  CONTENT_SIGN_IN_REQUIRED_MESSAGE,
  determineSlidesWriteAccess,
  EDITING_UNAVAILABLE_MESSAGE,
  FILE_LIST_UNAVAILABLE_MESSAGE,
  LIVE_READ_ONLY_MESSAGE,
  unavailableStorageSlot,
};
