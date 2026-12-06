import type * as React from "react";
import * as reactCdsLinks from "react";

export type RouterOptions = Record<string, unknown>;
export type LinkIntentEventName =
  | "onPointerEnter"
  | "onPointerLeave"
  | "onPointerDown"
  | "onFocus"
  | "onBlur";
export type LinkEventHandlers = {
  onPointerEnter?: React.PointerEventHandler<HTMLElement>;
  onPointerLeave?: React.PointerEventHandler<HTMLElement>;
  onPointerDown?: React.PointerEventHandler<HTMLElement>;
  onFocus?: React.FocusEventHandler<HTMLElement>;
  onBlur?: React.FocusEventHandler<HTMLElement>;
};

export interface LinkRouter {
  resolveHref?(href: string): string;
  navigate(path: string, options?: RouterOptions): void;
  intentHandlers?(path: string): Partial<LinkEventHandlers>;
}

export interface LinkNavigationState {
  href?: string;
  target?: string;
  download?: string | boolean;
  router: boolean;
}

export interface UseLinkPropsInput extends LinkEventHandlers {
  href?: string;
  routerOptions?: RouterOptions;
  target?: string;
  rel?: string;
  download?: string | boolean;
  onClick?: React.MouseEventHandler<HTMLElement>;
}

export interface LinkProps {
  href?: string;
  target?: string;
  rel?: string;
  download?: string | boolean;
  onClick?: React.MouseEventHandler<HTMLElement>;
  [key: string]: unknown;
}

export const CdsLinksPattern = /[\t\n\r]/g;
export const CdsLinksSubscribers = new Set(["_self", "_parent", "_top"]);
export const CdsLinksOpenerReferrerPattern = /^no(?:opener|referrer)$/i;
export const controlCharPattern = /[\x00-\x1f\x7f-\x9f]/;
export const leadingWhitespacePattern = /^\s/;
export const protocolRelativePattern = /^[/\\]{2}/;
export const singleLeadingSlashPattern = /^[/\\](?![/\\])/;
export const relativePathPattern = /^[^/\\]/;
export const dotSegmentPattern = /\/(?:\.|%2e){1,2}(?:\/|$)/i;
export const dotSegmentOnlyPattern = /^(?:\.|%2e){1,2}$/i;
export const backslashOrEncodedDotPattern = /\\|%2e/i;
// MineDesign: the Claude app schemes (claude, claude-cli, claude-nest) are not link targets here.
export const CdsLinksHttpsMailtoPattern = /^(?:https?|mailto|tel|slack|blob):/i;
export const CdsLinksIntentPattern = /^intent:/i;
export const CdsLinksVscodeCursorPattern = /^(?:vscode|cursor):/i;
// MineDesign: no first-party editor extensions; only VS Code settings links are followed.
export const vscodeSettingsUrlPattern =
  /^vscode:\/\/settings\/[A-Za-z0-9][A-Za-z0-9_.-]*$/;
export const intentExtraKeys = new Set([
  "scheme",
  "package",
  "S.browser_fallback_url",
]);
export const absoluteUrlPattern = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;
// MineDesign: no first-party web domains or Android apps; every external link is treated as "other".
export const CdsLinksItems: string[] = [];
export const trustedAndroidPackages = new Set<string>();
export const trustedClaudeOrigin = "https://cds-relative-href.invalid";
export const trustedClaudeAlternateOrigin = "http://cds-relative-href.invalid";
export const routerOptionKeys = [
  "onClick",
  "onPointerEnter",
  "onPointerLeave",
  "onPointerDown",
  "onFocus",
  "onBlur",
];
export const CdsLinksOnPointerEnterOnPointerLeaveOnPointerDownConfig: Record<
  LinkIntentEventName,
  boolean
> = {
  onPointerEnter: true,
  onPointerLeave: false,
  onPointerDown: true,
  onFocus: true,
  onBlur: false,
};
export const CdsLinksKeysValue: LinkIntentEventName[] = Object.keys(
  CdsLinksOnPointerEnterOnPointerLeaveOnPointerDownConfig,
) as LinkIntentEventName[];

export const LinkRouterContext = reactCdsLinks.createContext<LinkRouter | undefined>(undefined);

export function trimHrefControls(href: string): string {
  let cleaned = href.replace(CdsLinksPattern, ""),
    start = 0,
    end = cleaned.length;
  for (; start < end && cleaned.charCodeAt(start) <= 32; ) start++;
  for (; end > start && cleaned.charCodeAt(end - 1) <= 32; ) end--;
  return start === 0 && end === cleaned.length
    ? cleaned
    : cleaned.slice(start, end);
}

export function isBlockedHref(originalHref?: string, safeHref?: string): boolean {
  return (
    safeHref === "#" &&
    originalHref !== undefined &&
    trimHrefControls(originalHref) !== "#"
  );
}

export function isNewBrowsingContext(target?: string): boolean {
  return !!target && !CdsLinksSubscribers.has(target.toLowerCase());
}

export function normalizeLinkRel(
  target: string | undefined,
  rel: string | undefined,
  defaultRel: () => string,
): string | undefined {
  if (!isNewBrowsingContext(target)) return rel ?? undefined;
  if (rel == null) return defaultRel();
  let relTokens = rel
    .split(/\s+/)
    .filter(
      (token) =>
        token !== "" && token.toLowerCase() !== "opener",
    );
  relTokens.some(
    (token) => CdsLinksOpenerReferrerPattern.test(token),
  ) || relTokens.push("noopener");
  return relTokens.join(" ");
}

export function useLinkRouter(): LinkRouter | undefined {
  return (0, reactCdsLinks.useContext)(LinkRouterContext);
}

export function sanitizeHref(href?: string): string | undefined {
  if (!href) return href;
  let normalizedHref = trimHrefControls(href);
  return controlCharPattern.test(normalizedHref)
    ? blockUnsafeHref(normalizedHref, "it contains a control character")
    : leadingWhitespacePattern.test(normalizedHref)
      ? blockUnsafeHref(
          normalizedHref,
          "it starts with whitespace the browser keeps",
        )
      : absoluteUrlPattern.test(normalizedHref)
        ? normalizedHref.startsWith("//")
          ? normalizedHref
          : CdsLinksIntentPattern.test(normalizedHref)
            ? isValidAndroidIntentUrl(normalizedHref)
              ? normalizedHref
              : blockUnsafeHref(
                  normalizedHref,
                  "only an Anthropic Android app's own sign-in intent: shape is followed",
                )
            : CdsLinksVscodeCursorPattern.test(normalizedHref)
              ? isSafeDataUrl(normalizedHref)
                ? normalizedHref
                : blockUnsafeHref(
                    normalizedHref,
                    "only an Anthropic extension's marketplace page or a VS Code settings link is followed",
                  )
              : CdsLinksHttpsMailtoPattern.test(normalizedHref)
                ? normalizedHref
                : blockUnsafeHref(
                    normalizedHref,
                    "its scheme is not one CDS links navigate",
                  )
        : normalizeHttpHref(normalizedHref);
}

export function blockUnsafeHref(href?: string, reason?: string): string {
  return "#";
}

export function normalizeHttpHref(href: string): string {
  let isProtocolRelative = protocolRelativePattern.test(href);
  try {
    let parsedUrl = new URL(href, trustedClaudeOrigin),
      normalizedPath =
        parsedUrl.pathname.replace(/^\/{2,}/, "/") + parsedUrl.search + parsedUrl.hash;
    if (
      isProtocolRelative ||
      parsedUrl.origin !== trustedClaudeOrigin ||
      parsedUrl.pathname.startsWith("//")
    ) {
      isProtocolRelative || parsedUrl.origin;
      return normalizedPath;
    }
    if (hasUnsafeNetworkPath(href)) return normalizedPath;
    let hrefWithoutQuery = stripHrefQueryAndHash(href);
    if (
      relativePathPattern.test(href) &&
      backslashOrEncodedDotPattern.test(hrefWithoutQuery) &&
      !parsedUrl.pathname.startsWith("//")
    ) {
      let cleanedPath = hrefWithoutQuery
        .replaceAll("\\", "/")
        .split("/")
        .map(
          (segment) =>
            dotSegmentOnlyPattern.test(segment)
              ? segment.replace(/%2e/gi, ".")
              : segment,
        )
        .join("/");
      if (cleanedPath !== hrefWithoutQuery) {
        let result = cleanedPath + href.slice(hrefWithoutQuery.length);
        return result;
      }
    }
  } catch {
    if (isProtocolRelative)
      return blockUnsafeHref(
        href,
        "it names a host this URL parser cannot parse",
      );
  }
  return href;
}

export function hasUnsafeNetworkPath(href: string): boolean {
  if (!singleLeadingSlashPattern.test(href)) return false;
  let pathOnly = stripHrefQueryAndHash(href);
  return pathOnly.includes("\\") || dotSegmentPattern.test(pathOnly);
}

export function stripHrefQueryAndHash(href: string): string {
  let queryIndex = href.search(/[?#]/);
  return queryIndex < 0 ? href : href.slice(0, queryIndex);
}

export function isSafeDataUrl(href: string): boolean {
  return vscodeSettingsUrlPattern.test(
    href.replace(
      CdsLinksVscodeCursorPattern,
      (scheme) => scheme.toLowerCase(),
    ),
  );
}

export function isValidAndroidIntentUrl(href: string): boolean {
  if (!CdsLinksIntentPattern.test(href)) return false;
  let hashIndex = href.indexOf("#");
  if (hashIndex < 0 || href.indexOf("#", hashIndex + 1) >= 0) return false;
  let intentBody = href.slice(hashIndex + 1);
  if (!intentBody.startsWith("Intent;") || !intentBody.endsWith(";end")) return false;
  let params = intentBody.slice(7, -4),
    paramsByKey = new Map<string, string>();
  for (let param of params.split(";")) {
    let separatorIndex = param.indexOf("=");
    if (separatorIndex <= 0) return false;
    let key = param.slice(0, separatorIndex);
    if (paramsByKey.has(key) || !intentExtraKeys.has(key))
      return false;
    paramsByKey.set(key, param.slice(separatorIndex + 1));
  }
  let packageName = paramsByKey.get("package");
  if (
    packageName === undefined ||
    !trustedAndroidPackages.has(packageName) ||
    paramsByKey.get("scheme") !== "https"
  )
    return false;
  let fallbackUrl = paramsByKey.get("S.browser_fallback_url");
  if (fallbackUrl === undefined) return true;
  try {
    return new URL(decodeURIComponent(fallbackUrl)).protocol === "https:";
  } catch {
    return false;
  }
}

export type LinkDestination = "relative" | "first-party" | "other";
export function classifyLinkDestination(
  href: string,
  baseOrigin?: string,
): LinkDestination {
  let url: URL;
  try {
    url = new URL(href, baseOrigin);
  } catch {
    return "other";
  }
  if (url.origin === baseOrigin) return "relative";
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return "other";
  let hostname = url.hostname;
  return CdsLinksItems.some(
    (domain) =>
      hostname === domain || hostname.endsWith("." + domain),
  )
    ? "first-party"
    : "other";
}

export function isTrustedLink(href?: string): boolean {
  if (!href) return false;
  let destination = classifyLinkDestination(href, trustedClaudeOrigin);
  return (
    destination !== "other" &&
    destination === classifyLinkDestination(href, trustedClaudeAlternateOrigin)
  );
}

export function getExternalLinkRel(href?: string): string {
  return isTrustedLink(href) ? "noopener" : "noopener noreferrer";
}

export function getLinkRel(href?: string, target?: string): string | undefined {
  let safeHref = sanitizeHref(href);
  return isNewBrowsingContext(target)
    ? getExternalLinkRel(safeHref)
    : isTrustedLink(safeHref)
      ? undefined
      : "noreferrer";
}

export function isSameOriginHref(href?: string): boolean {
  if (typeof window === "undefined" || href === undefined) return false;
  try {
    let url = new URL(href, window.location.href);
    return (
      url.origin !== "null" &&
      url.protocol === window.location.protocol &&
      url.origin === window.location.origin
    );
  } catch {
    return false;
  }
}

export function shouldHandleLinkWithRouter(event: LinkNavigationState): boolean {
  return !event.router ||
    !event.href ||
    event.href.startsWith("#") ||
    (event.target && event.target.toLowerCase() !== "_self") ||
    (event.download !== null &&
      event.download !== undefined &&
      event.download !== false)
    ? false
    : isSameOriginHref(event.href);
}

export function toRouterPath(href: string): string {
  if (!absoluteUrlPattern.test(href)) return href;
  let url = new URL(href, window.location.href);
  return url.pathname.replace(/^\/{2,}/, "/") + url.search + url.hash;
}

type ModifiedClickEvent = Pick<
  React.MouseEvent<HTMLElement>,
  "defaultPrevented" | "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"
>;
export function isModifiedClick(event: ModifiedClickEvent): boolean {
  return (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  );
}

export function pickRouterOptions(props: Record<string, unknown>): RouterOptions {
  let source = props,
    picked: RouterOptions = {};
  for (let key of routerOptionKeys)
    source[key] !== undefined && (picked[key] = source[key]);
  return picked;
}

export function omitRouterOptions(props: Record<string, unknown>): Record<string, unknown> {
  let rest: Record<string, unknown> = {
    ...props,
  };
  for (let key of routerOptionKeys) delete rest[key];
  return rest;
}

export function composeEventHandlers<Event extends React.SyntheticEvent>(
  ownHandler?: (event: Event) => void,
  routerHandler?: (event: Event) => void,
  skipWhenPrevented?: boolean,
): ((event: Event) => void) | undefined {
  return routerHandler
    ? (event: Event): void => {
        ownHandler?.(event);
        (!skipWhenPrevented || !event.defaultPrevented) && routerHandler(event);
      }
    : ownHandler;
}

export function useLinkProps({
  href,
  routerOptions,
  target,
  rel,
  download,
  onClick,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onFocus,
  onBlur,
}: UseLinkPropsInput): {
  href: string | undefined;
  target: string | undefined;
  rel: string | undefined;
  download: string | boolean | undefined;
  onClick: React.MouseEventHandler<HTMLElement>;
} & LinkEventHandlers {
  "use no memo";

  let router = useLinkRouter(),
    safeHref = sanitizeHref(href),
    isBlocked = isBlockedHref(href, safeHref),
    safeTarget = isBlocked ? undefined : target,
    safeDownload = isBlocked ? undefined : download,
    resolvedHref =
      router?.resolveHref &&
      safeHref &&
      !safeHref.startsWith("#") &&
      !absoluteUrlPattern.test(safeHref)
        ? router.resolveHref(safeHref)
        : safeHref,
    hasRouter = router !== undefined,
    routerPath = (0, reactCdsLinks.useMemo)((): string | undefined => {
      let navigationState = {
        href: safeHref,
        target: safeTarget,
        download: safeDownload,
        router: hasRouter,
      };
      return shouldHandleLinkWithRouter(navigationState)
        ? toRouterPath(navigationState.href ?? "")
        : undefined;
    }, [safeHref, safeTarget, safeDownload, hasRouter]),
    handleClick = (0, reactCdsLinks.useCallback)(
      (event: React.MouseEvent<HTMLElement>): void => {
        onClick?.(event);
        !(isModifiedClick(event) || routerPath === undefined || !router) &&
          (event.preventDefault(), router.navigate(routerPath, routerOptions));
      },
      [onClick, routerPath, router, routerOptions],
    ),
    intentHandlersFor = router?.intentHandlers,
    intentHandlers = (0, reactCdsLinks.useMemo)(
      (): Partial<LinkEventHandlers> | undefined =>
        intentHandlersFor && routerPath !== undefined ? intentHandlersFor(routerPath) : undefined,
      [intentHandlersFor, routerPath],
    ),
    pointerHandlers = (0, reactCdsLinks.useMemo)((): LinkEventHandlers => {
      let ownHandlers: LinkEventHandlers = {
          onPointerEnter: onPointerEnter,
          onPointerLeave: onPointerLeave,
          onPointerDown: onPointerDown,
          onFocus: onFocus,
          onBlur: onBlur,
        },
        composedHandlers: LinkEventHandlers = {};
      for (let eventName of CdsLinksKeysValue) {
        let handler = composeEventHandlers(
          ownHandlers[eventName] as ((event: React.SyntheticEvent) => void) | undefined,
          intentHandlers?.[eventName] as ((event: React.SyntheticEvent) => void) | undefined,
          CdsLinksOnPointerEnterOnPointerLeaveOnPointerDownConfig[eventName],
        );
        handler &&
          ((composedHandlers as Record<string, (event: React.SyntheticEvent) => void>)[eventName] = handler);
      }
      return composedHandlers;
    }, [
      intentHandlers,
      onPointerEnter,
      onPointerLeave,
      onPointerDown,
      onFocus,
      onBlur,
    ]);
  return {
    href: resolvedHref,
    target: safeTarget,
    rel: normalizeLinkRel(
      safeTarget,
      rel,
      (): string => getExternalLinkRel(resolvedHref),
    ),
    download: safeDownload,
    onClick: handleClick,
    ...pointerHandlers,
  };
}

/** 链接路由与目标判定已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeCdsLinks(): void {}
export function initializeLinkTargetPatterns(): void {}
export function initializeLinkRouter(): void {}

export { reactCdsLinks };

