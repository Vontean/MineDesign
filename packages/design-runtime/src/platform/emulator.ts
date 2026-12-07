/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";
import { emulatorBuildMetaName } from "./document-compilation";

var PlatformEmulatorResolvedValue: Dynamic;
function emulatorHostMetaName() {
  return ["appifact", "emulator", "host"].join("-");
}
function isEmulator(): Dynamic {
  PlatformEmulatorResolvedValue ??=
    typeof document !== "undefined" &&
    ((document).querySelector(
      'meta[name="' + emulatorBuildMetaName() + '"]',
    ) !== null ||
      (document).querySelector(
        'meta[name="' + emulatorHostMetaName() + '"]',
      ) !== null);
  return PlatformEmulatorResolvedValue;
}
export {
  emulatorHostMetaName,
  isEmulator,
  PlatformEmulatorResolvedValue,
};
