/** Restored application module; prepare first, initialize in original order. */
import type {
  DesignSystemPathCheckError,
  DesignSystemPathCheckErrorConstructor,
} from "../contracts/design-system";

var DesignSystemPathsPattern: RegExp;
var PathCheckError: DesignSystemPathCheckErrorConstructor;
var DesignSystemPathsResolvedValue: number;
var DesignSystemPathsConstant: number;
var maxDisplayTextLength: number;
var maxArtifactTextLength: number;
var maxTokensFileBytes: number;
var DesignSystemPathsLabel: string;
var designSystemFilePathPattern: RegExp;
var strictControlCharPattern: RegExp;
var titleControlCharPattern: RegExp;
function isDesignSystemNamespace(namespaceId?: unknown): namespaceId is string {
  return typeof namespaceId == "string" && DesignSystemPathsPattern.test(namespaceId);
}
function designSystemProjectPrefix(namespaceId?: unknown): string {
  if (!isDesignSystemNamespace(namespaceId))
    throw new PathCheckError("bad_namespace", String(namespaceId));
  return "project/ds/" + namespaceId + "/";
}
export {
  designSystemFilePathPattern,
  DesignSystemPathsConstant,
  maxDisplayTextLength,
  maxArtifactTextLength,
  DesignSystemPathsLabel,
  DesignSystemPathsPattern,
  strictControlCharPattern,
  titleControlCharPattern,
  DesignSystemPathsResolvedValue,
  maxTokensFileBytes,
  designSystemProjectPrefix,
  isDesignSystemNamespace,
  PathCheckError,
};
export function installDesignSystemPaths(): () => void {
  return () => {
    DesignSystemPathsPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/;
    PathCheckError = class extends Error implements DesignSystemPathCheckError {
      declare name: string;
      constructor(code: string, subject: unknown) {
        super(code + ": " + JSON.stringify(subject));
        this.code = code;
        this.subject = subject;
        this.name = "PathCheckError";
      }
      code: string;
      subject: unknown;
    };
    DesignSystemPathsResolvedValue = 256 * 1024 * 1024;
    DesignSystemPathsConstant = 4;
    maxDisplayTextLength = 200;
    maxArtifactTextLength = 2e3;
    maxTokensFileBytes = 1024 * 1024;
    DesignSystemPathsLabel =
      "[A-Za-z0-9_](?:(?:[A-Za-z0-9._-]| (?=[A-Za-z0-9_]))*[A-Za-z0-9_-])?";
    designSystemFilePathPattern = new RegExp(
      "^" + DesignSystemPathsLabel + "(?:/" + DesignSystemPathsLabel + ")*$",
    );
    strictControlCharPattern =
      /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\u{e0000}-\u{e007f}]/u;
    titleControlCharPattern =
      /[\u0000-\u001f\u007f-\u009f\u061c\u2028\u2029\u202a-\u202e\u2066-\u2069\u{e0000}-\u{e007f}]/u;
  };
}
