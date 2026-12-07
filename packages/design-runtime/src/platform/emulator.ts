/** Restored application module; prepare first, initialize in original order. */
import { emulatorBuildMetaName } from "./document-compilation";

var PlatformEmulatorResolvedValue: boolean | undefined;
function emulatorHostMetaName() {
  return ["appifact", "emulator", "host"].join("-");
}
function isEmulator(): boolean {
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
