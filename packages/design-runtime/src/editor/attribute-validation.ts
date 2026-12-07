import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import { initializeOnce } from "../module-helpers";

/** 受保护属性的种类；null 表示可直接编辑。 */
export type ProtectedAttributeKind =
  | "keyframe-track"
  | "handler"
  | "srcdoc"
  | "script-src"
  | "href"
  | "action"
  | "embed-src";
/** 属性校验结果；失败时带可展示的提示。 */
export type AttributeEditValidation =
  | { ok: false; readonly message: string }
  | { ok: true; value: string };
type TagNameList = ReadonlyArray<string | null | undefined>;

var allowedLinkProtocols: string[];
var mediaSourceTags: Set<string>;
var initializeEditorAttributeValidation: () => void;
function normalizeExternalUrl(url: string, allowedProtocols: readonly string[]): string | null {
  try {
    if (allowedProtocols.includes(new URL(url).protocol)) return url;
    if (!/^[^:/?#]+:\d+(?:[/?#]|$)/.test(url)) return null;
  } catch {}
  let httpsUrl = url.startsWith("//")
    ? "https:" + url
    : "https://" + url;
  try {
    if (new URL(httpsUrl).protocol === "https:") return httpsUrl;
  } catch {}
  return null;
}
function normalizeLinkInput(linkText: string): string | null {
  let cleanedLink = linkText.replace(/[\t\n\r]/g, "").trim();
  return cleanedLink
    ? cleanedLink.startsWith("#")
      ? cleanedLink
      : normalizeExternalUrl(cleanedLink, allowedLinkProtocols)
    : null;
}
function sanitizeEditableLink(linkText: string): string | null {
  let cleanedLink = linkText.replace(/[\t\n\r]/g, "").trim();
  if (!cleanedLink) return null;
  if (cleanedLink.startsWith("#")) return cleanedLink;
  try {
    let protocol = new URL(cleanedLink, "https://dc-editor-base.invalid/")
      .protocol;
    return allowedLinkProtocols.includes(protocol) ? cleanedLink : null;
  } catch {
    return null;
  }
}
function sanitizeMediaSource(sourceText: string): string | null {
  let cleanedSource = sourceText.replace(/[\t\n\r]/g, "").trim();
  if (!cleanedSource || cleanedSource.startsWith("#")) return null;
  try {
    let resolvedUrl = new URL(cleanedSource, "https://dc-editor-base.invalid/");
    return resolvedUrl.protocol === "http:" || resolvedUrl.protocol === "https:"
      ? cleanedSource
      : null;
  } catch {
    return null;
  }
}
function classifyProtectedAttribute(
  attributeKey: string,
  tagNames: TagNameList,
): ProtectedAttributeKind | null {
  let lowerKey = attributeKey.toLowerCase(),
    lowerTags = tagNames.map(
      (tagName): string => (tagName ?? "").toLowerCase(),
    ),
    keyframeMatch = /^@data-keyframes-attr-(.+)$/.exec(lowerKey);
  return keyframeMatch
    ? classifyProtectedAttribute("@" + keyframeMatch[1], tagNames) == null
      ? null
      : "keyframe-track"
    : /^@on/.test(lowerKey)
      ? "handler"
      : lowerKey === "@srcdoc" && lowerTags.includes("iframe")
        ? "srcdoc"
        : (lowerKey === "@src" ||
              lowerKey === "@href" ||
              lowerKey.endsWith(":href")) &&
            lowerTags.includes("script")
          ? "script-src"
          : lowerKey === "@href" || lowerKey.endsWith(":href")
            ? "href"
            : (lowerKey === "@action" && lowerTags.includes("form")) ||
                (lowerKey === "@formaction" &&
                  lowerTags.some(
                    (tagName): boolean =>
                      tagName === "button" || tagName === "input",
                  ))
              ? "action"
              : (lowerKey === "@src" &&
                    lowerTags.some(
                      (tagName): boolean =>
                        mediaSourceTags.has(tagName),
                    )) ||
                  (lowerKey === "@data" &&
                    lowerTags.some(
                      (tagName): boolean =>
                        tagName === "object" || tagName === "embed",
                    ))
                ? "embed-src"
                : null;
}
function isProtectedAttribute(attributeKey: string, tagNames: TagNameList): boolean {
  return classifyProtectedAttribute(attributeKey, tagNames) != null;
}
function validateAttributeEdit(
  attributeKey: string,
  newValue: string,
  tagNames: TagNameList,
): AttributeEditValidation {
  let protectionKind = classifyProtectedAttribute(attributeKey, tagNames);
  if (protectionKind === "handler")
    return {
      ok: false,
      get message() { return uiMessage("inspector.attributeValidation.eventHandlerAttributesAreCodeAndCanTBeEditedHereAskInChatToChangeTheBehaviorInst"); },
    };
  if (protectionKind === "srcdoc")
    return {
      ok: false,
      get message() { return uiMessage("inspector.attributeValidation.srcdocIsAFullHTMLDocumentAndCanTBeEditedHereAskInChatToChangeTheEmbeddedContentI"); },
    };
  if (protectionKind === "script-src")
    return {
      ok: false,
      get message() { return uiMessage("inspector.attributeValidation.aScriptSSourceIsCodeAndCanTBeEditedHereAskInChatToChangeTheScriptInstead"); },
    };
  if (protectionKind === "keyframe-track") {
    let keyframeMatch = /^@data-keyframes-attr-(.+)$/.exec(
      attributeKey.toLowerCase(),
    );
    return validateKeyframeAttributeEdit(
      classifyProtectedAttribute("@" + (keyframeMatch?.[1] ?? ""), tagNames),
      newValue,
    );
  }
  if (protectionKind === "href") {
    let sanitizedLink = sanitizeEditableLink(newValue);
    return sanitizedLink == null
      ? {
          ok: false,
          get message() { return uiMessage("inspector.attributeValidation.thatLinkCanTBeUsedEnterAWebAddressHttpsAProjectPagePathMailtoOrTelLink"); },
        }
      : {
          ok: true,
          value: sanitizedLink,
        };
  }
  if (protectionKind === "action") {
    let sanitizedAction = sanitizeEditableLink(newValue);
    return sanitizedAction == null
      ? {
          ok: false,
          get message() { return uiMessage("inspector.attributeValidation.thatActionCanTBeUsedEnterAWebAddressHttpsAPathMailtoOrTel"); },
        }
      : {
          ok: true,
          value: sanitizedAction,
        };
  }
  if (protectionKind === "embed-src") {
    let sanitizedSource = sanitizeMediaSource(newValue);
    return sanitizedSource == null
      ? {
          ok: false,
          get message() { return uiMessage("inspector.attributeValidation.thatSourceCanTBeUsedEnterAWebAddressHttpsOrAProjectFilePath"); },
        }
      : {
          ok: true,
          value: sanitizedSource,
        };
  }
  return {
    ok: true,
    value: newValue,
  };
}
function validateKeyframeAttributeEdit(
  protectionKind: ProtectedAttributeKind | null,
  keyframesJson: string,
): AttributeEditValidation {
  if (
    protectionKind === "handler" ||
    protectionKind === "srcdoc" ||
    protectionKind === "script-src" ||
    protectionKind === "keyframe-track"
  )
    return {
      ok: false,
      get message() { return uiMessage("inspector.attributeValidation.thisKeyframeTrackTargetsAnAttributeThatCanTBeEditedHereAskInChatInstead"); },
    };
  let keyframes: unknown;
  try {
    keyframes = JSON.parse(keyframesJson);
  } catch {
    return {
      ok: false,
      get message() { return uiMessage("inspector.attributeValidation.keyframesMustBeAJSONArrayOfObjects"); },
    };
  }
  // JSON.parse 的数组元素只经 ?.v 读取，并在下一行做 typeof 判断
  for (let keyframe of (Array.isArray(keyframes) ? keyframes : []) as ReadonlyArray<{ v?: unknown } | null | undefined>) {
    let keyframeValue = keyframe?.v;
    if (typeof keyframeValue != "string" || keyframeValue.includes("{{")) continue;
    if (
      (protectionKind === "embed-src"
        ? sanitizeMediaSource(keyframeValue)
        : sanitizeEditableLink(keyframeValue)) == null
    )
      return {
        ok: false,
        get message() { return uiMessage("inspector.attributeValidation.aKeyframeValueIsnTAUsableURLUseAWebAddressHttpsOrAProjectFilePath"); },
      };
  }
  return {
    ok: true,
    value: keyframesJson,
  };
}
export {
  allowedLinkProtocols,
  classifyProtectedAttribute,
  initializeEditorAttributeValidation,
  isProtectedAttribute,
  mediaSourceTags,
  normalizeExternalUrl,
  normalizeLinkInput,
  sanitizeEditableLink,
  sanitizeMediaSource,
  validateAttributeEdit,
  validateKeyframeAttributeEdit,
};
// 保留 install（spec 例外 ① 懒加载：initializeOnce 包装的延迟初始化，首次使用时才执行）
export function installEditorAttributeValidation(): () => void {
  return () => {
    initializeEditorAttributeValidation = initializeOnce(
      (): void => {
        "use strict";

        allowedLinkProtocols = ["http:", "https:", "mailto:", "tel:"];
        mediaSourceTags = new Set([
          "iframe",
          "frame",
          "embed",
          "video",
          "source",
        ]);
      },
    );
  };
}
