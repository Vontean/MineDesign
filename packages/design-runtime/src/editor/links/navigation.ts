/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { isApplePlatform } from "../keyboard/shortcuts";

const linkUrlPattern = /^https?:\/\/[^\s)\[]*$/;
const storedLinkUrlPattern = /^https?:\/\/\S*$/;
var modifierKeyLabel: string;
var openLinkHint: string;
const createOpenLinkKeyHandler = (
  requiresModifier?: boolean,
): ((event: React.KeyboardEvent<Element>) => void) =>
  (event: React.KeyboardEvent<Element>) => {
    event.key !== "Enter" ||
      event.nativeEvent?.isComposing ||
      (requiresModifier && !(event.metaKey || event.ctrlKey)) ||
      (event.preventDefault(),
      openValidatedLink(getElementLinkHref(event.currentTarget)));
  };
var openLinkWithModifierKeyHandler: (event: React.KeyboardEvent<Element>) => void;
var openLinkKeyHandler: (event: React.KeyboardEvent<Element>) => void;
function validateNavigableUrl(
  url: string,
  validationOptions?: { storedUrl?: boolean },
): string | null {
  if (
    !(
      validationOptions?.storedUrl === true
        ? storedLinkUrlPattern
        : linkUrlPattern
    ).test(url)
  )
    return null;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return null;
  }
  let currentHostname =
      typeof location === "undefined" ? "" : location.hostname,
    currentParentDomain = currentHostname.replace(/^[^.]+\./, ""),
    hostname = parsedUrl.hostname;
  return hostname === "" ||
    hostname.endsWith(".") ||
    hostname === currentHostname ||
    parsedUrl.username !== "" ||
    parsedUrl.password !== "" ||
    hostname === "claudeusercontent.com" ||
    hostname.endsWith(".claudeusercontent.com") ||
    (currentParentDomain.includes(".") &&
      (hostname === currentParentDomain || hostname.endsWith("." + currentParentDomain)))
    ? null
    : url;
}
function getElementLinkHref(element: Element) {
  let href =
    element.getAttribute("href") || element.getAttribute("data-href") || "";
  return linkUrlPattern.test(href) ? href : "";
}
function openValidatedLink(
  url: string,
  validationOptions?: { storedUrl?: boolean },
): void {
  if (validateNavigableUrl(url, validationOptions) === null) return;
  let anchor: HTMLAnchorElement = (document).createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  (document).body.append(anchor);
  anchor.click();
  anchor.remove();
}
export {
  getElementLinkHref,
  linkUrlPattern as LinksNavigationHttpsPattern,
  storedLinkUrlPattern,
  createOpenLinkKeyHandler as LinksNavigationKey,
  openLinkWithModifierKeyHandler as LinksNavigationKeyValue,
  openLinkKeyHandler,
  modifierKeyLabel as LinksNavigationResolvedValue,
  openLinkHint,
  openValidatedLink,
  validateNavigableUrl,
};
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 isApplePlatform）
export function installEditorLinksNavigation(): () => void {
  return () => {
    modifierKeyLabel = isApplePlatform()
      ? "\u2318"
      : "Ctrl";
    openLinkHint =
      " (" +
      modifierKeyLabel +
      "-click or " +
      modifierKeyLabel +
      "+Enter to open)";
    openLinkWithModifierKeyHandler = createOpenLinkKeyHandler(true);
    openLinkKeyHandler = createOpenLinkKeyHandler(false);
  };
}
