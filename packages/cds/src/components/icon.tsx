import { useUiLocale } from "../hooks/use-ui-locale";
import type { CollisionPadding, DesignStyle, Elevation } from "../contracts/ui";
import type * as React from "react";
import * as reactComponentsIcon from "react";
import * as jsxComponentsIcon from "react/jsx-runtime";
import * as jsxForIconContext from "react/jsx-runtime";
import { lucideIcons, lucideRotations } from "./lucide-icons";
import { initializeHooksLayoutEffect, useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { iconFontMetadata } from "../platform/icon-font-metadata";
import { initializeIconFontMetadata, initializeRootFontScaleProbe } from "../platform/root-font-size";
import { scaleCssPixels } from "../platform/scale-css-pixels";
import { initializeCdsRoot, useCdsRootElement, useDensity } from "../theme/root";
import { surfaceBackgroundTokens, ThemeSurfacesPanelPopoverConfig, ThemeSurfacesSurface2Surface3Config } from "../theme/surfaces";

export type IconSize = "xs" | "sm" | "md" | "lg" | "xl" | "xxl";
export type IconSizeInput = IconSize | "auto" | "auto-sm" | "auto-lg";
export interface IconSizeMetric {
  px: number;
  master: "small" | "base";
  stroke: { regular: number; strong?: number };
}
export interface CustomIconPath {
  d: string;
  strokeWidth: number;
}
export interface CustomIconData {
  viewBox: number | string;
  paths: readonly (string | CustomIconPath)[];
}
export interface IconProps
  extends Omit<React.ComponentPropsWithoutRef<"svg">, "name"> {
  name?: React.ReactNode;
  icon?: { name: string };
  customIcon?: CustomIconData;
  size?: IconSizeInput;
  customSize?: number;
  alt?: string;
  bold?: boolean;
  animated?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const iconSizeMetrics: Record<string, IconSizeMetric> = {
  xs: { px: 12, master: "small", stroke: { regular: 0.8 } },
  sm: { px: 16, master: "small", stroke: { regular: 1, strong: 1.25 } },
  md: { px: 20, master: "base", stroke: { regular: 1.2, strong: 1.5 } },
  lg: { px: 24, master: "base", stroke: { regular: 1.4 } },
  xl: { px: 28, master: "base", stroke: { regular: 1.6 } },
  xxl: { px: 32, master: "base", stroke: { regular: 1.8 } },
};
export const iconSizes: IconSize[] = ["xs", "sm", "md", "lg", "xl", "xxl"];
export const MdValue: IconSize = "md";
export const ComponentsIconIconsValue: Record<string, number> = {
  ...iconFontMetadata.icons,
};
export const ComponentsIconResolvedValue: Record<string, number> = {
  ...(iconFontMetadata.secondary ?? {}),
};
export const ComponentsIconSubscribers = new Set(iconFontMetadata.anim ?? []);
export const ComponentsIconLoopSubscribers = new Set(iconFontMetadata.animLoop ?? []);
export const ComponentsIconAnimationDurations: Record<string, number> =
  iconFontMetadata.animDur ?? {};
export const ComponentsIconAnimationDurationsOut: Record<string, number> =
  iconFontMetadata.animDurOut ?? {};
export const ComponentsIconAnimationEasings: Record<string, string> =
  iconFontMetadata.animEase ?? {};
export const ComponentsIconWghtValue = iconFontMetadata.wght;
export const minIconFontWeight = 400;
export const maxIconFontWeight = 700;
export const ComponentsIconFlexShrinkConfig: React.CSSProperties = {
  flexShrink: 0,
};
export const ComponentsIconConstant = 5;

export interface IconFontMetadataExtension {
  icons: Readonly<Record<string, number>>;
  secondary: Readonly<Record<string, number>>;
}

/**
 * 补充宿主编辑器字体快照独有的图标码位。
 * 设计稿编辑器不调用，保持 cds 默认表；设计系统启动时注册一次。
 */
export function registerCdsIconFontMetadata(
  extension: IconFontMetadataExtension,
): void {
  Object.assign(ComponentsIconIconsValue, extension.icons);
  Object.assign(ComponentsIconResolvedValue, extension.secondary);
}

function createIconSizeStyles(size: IconSize): {
  regular: DesignStyle;
  strong?: DesignStyle;
} {
  let { px: pixelSize, stroke: strokeWidths } = iconSizeMetrics[size];
  return Object.freeze({
    regular: Object.freeze(iconFontStyle(pixelSize, strokeWidths.regular)),
    ...("strong" in strokeWidths && {
      strong: Object.freeze(iconFontStyle(pixelSize, strokeWidths.strong!)),
    }),
  });
}

export const ComponentsIconFreezeValue: Record<
  IconSize,
  { regular: DesignStyle; strong?: DesignStyle }
> = Object.freeze({
  xs: createIconSizeStyles("xs"),
  sm: createIconSizeStyles("sm"),
  md: createIconSizeStyles("md"),
  lg: createIconSizeStyles("lg"),
  xl: createIconSizeStyles("xl"),
  xxl: createIconSizeStyles("xxl"),
});

export function resolveIconSize(
  size?: IconSizeInput,
  defaultSize?: IconSize,
): IconSize {
  return size === "auto"
    ? defaultSize!
    : size === "auto-sm" || size === "auto-lg"
      ? (iconSizes[
          iconSizes.indexOf(defaultSize!) + (size === "auto-lg" ? 1 : -1)
        ] ?? defaultSize!)
      : size!;
}

export function useDefaultIconSize(): IconSize {
  return useDensity() === "comfortable" ? "md" : "sm";
}

export function useIconSize(size: IconSizeInput = MdValue): IconSize {
  return resolveIconSize(size, useDefaultIconSize());
}

export function nearestIconSize(targetPx: number): IconSize {
  let nearestSize: IconSize = iconSizes[0],
    smallestDistance = 1 / 0;
  for (let size of iconSizes) {
    let distance = Math.abs(iconSizeMetrics[size].px - targetPx);
    distance <= smallestDistance && ((smallestDistance = distance), (nearestSize = size));
  }
  return nearestSize;
}

export function calculateIconWeight(
  strokeWidth: number,
  opticalSize: number,
  pixelSize: number,
): number {
  let scaledStroke = (strokeWidth * opticalSize) / pixelSize,
    { lo: weightLow, hi: weightHigh } =
      ComponentsIconWghtValue[`${opticalSize}`],
    ratio = (scaledStroke - weightLow) / (weightHigh - weightLow),
    weight =
      minIconFontWeight + (maxIconFontWeight - minIconFontWeight) * ratio;
  return (
    Math.round(
      Math.max(minIconFontWeight, Math.min(maxIconFontWeight, weight)) * 10,
    ) / 10
  );
}

export function iconFontStyle(
  pixelSize: number,
  strokeWidth: number,
): DesignStyle {
  let opticalSize = pixelSize <= 18 ? 16 : 20;
  return {
    fontSize: scaleCssPixels(pixelSize),
    fontWeight: calculateIconWeight(strokeWidth, opticalSize, pixelSize),
  };
}

export function Icon(props: IconProps): React.ReactElement {
  useUiLocale();
  let defaultSize = useDefaultIconSize();
  if (props.customIcon) {
    let {
      customIcon: customIconData,
      size: customIconSize = MdValue,
      alt: customAlt,
      className: customClassName,
      style: customStyle,
      name: unusedName,
      icon: unusedIcon,
      animated: unusedAnimated,
      ...svgProps
    } = props;
    let px2 =
        iconSizeMetrics[resolveIconSize(customIconSize, defaultSize)].px,
      customFontSize = scaleCssPixels(px2);
    return (
      <svg
        data-cds={"Icon"}
        width={"1em"}
        height={"1em"}
        viewBox={`0 0 ${customIconData.viewBox} ${customIconData.viewBox}`}
        fill={"currentColor"}
        fillRule={"evenodd"}
        stroke={"none"}
        strokeLinecap={"round"}
        strokeLinejoin={"round"}
        xmlns={"http://www.w3.org/2000/svg"}
        style={{
          ...ComponentsIconFlexShrinkConfig,
          fontSize: customFontSize,
          ...customStyle,
        }}
        className={customClassName}
        {...svgProps}
        role={svgProps.role ?? (customAlt ? "img" : undefined)}
        aria-hidden={svgProps["aria-hidden"] ?? (customAlt ? undefined : true)}
        aria-label={svgProps["aria-label"] ?? (customAlt || (undefined))}
      >
        {customIconData.paths.map(
          (path, pathIndex) =>
            typeof path == "string" ? (
              <path key={pathIndex} d={path} />
            ) : (
              <path
                key={pathIndex}
                d={path.d}
                fill={"none"}
                stroke={"currentColor"}
                strokeWidth={path.strokeWidth}
                vectorEffect={"non-scaling-stroke"}
              />
            ),
        )}
      </svg>
    );
  }
  let {
    bold: isBold = false,
    animated: isAnimated = false,
    alt: altText,
    className,
    style,
    name: nameProp,
    icon: iconProp,
    size: sizeProp,
    customSize: customSizePx,
    customIcon: unusedCustomIcon,
    ...restProps
  } = props;
  let iconName = (props.name ?? props.icon!.name) as string,
    pixelSize: number,
    sizeToken: IconSize;
  customSizePx !== undefined
    ? ((pixelSize = customSizePx), (sizeToken = nearestIconSize(pixelSize)))
    : ((sizeToken = resolveIconSize(sizeProp ?? MdValue, defaultSize)),
      (pixelSize = iconSizeMetrics[sizeToken].px));
  let stroke = iconSizeMetrics[sizeToken].stroke,
    isAutoSize =
      sizeProp === "auto" || sizeProp === "auto-sm" || sizeProp === "auto-lg",
    needsSyntheticBold = isBold && !("strong" in stroke) && !isAutoSize,
    glyphCodePoint: number | undefined = ComponentsIconIconsValue[iconName],
    secondaryCodePoint: number | undefined =
      glyphCodePoint === undefined
        ? undefined
        : ComponentsIconResolvedValue[iconName],
    sizeStyles = ComponentsIconFreezeValue[sizeToken],
    fontStyle: DesignStyle =
      customSizePx === undefined
        ? isBold && sizeStyles.strong !== undefined
          ? sizeStyles.strong
          : sizeStyles.regular
        : iconFontStyle(
            pixelSize,
            isBold && "strong" in stroke ? stroke.strong! : stroke.regular,
          ),
    isAnimating = isAnimated && ComponentsIconSubscribers.has(iconName),
    animationDuration: number | undefined = isAnimating
      ? ComponentsIconAnimationDurations[iconName]
      : undefined,
    animationDurationOut: number | undefined = isAnimating
      ? ComponentsIconAnimationDurationsOut[iconName]
      : undefined,
    animationEasing: string | undefined = isAnimating
      ? ComponentsIconAnimationEasings[iconName]
      : undefined,
    iconStyle: DesignStyle = isAnimating
      ? {
          ...fontStyle,
          "--cds-opsz": pixelSize,
          "--cds-wght": fontStyle.fontWeight,
          ...(animationDuration !== undefined && {
            "--cds-anim-dur": `${animationDuration}ms`,
          }),
          ...(animationDurationOut !== undefined && {
            "--cds-anim-dur-out": `${animationDurationOut}ms`,
          }),
          ...(animationEasing !== undefined && {
            "--cds-anim-ease": animationEasing,
          }),
        }
      : fontStyle;
  // MineDesign：有 Lucide 对照的字形改画 SVG；动画图标保留字体的分层动画
  let lucideNode = isAnimating ? undefined : lucideIcons[iconName];
  if (lucideNode) {
    let rotation = lucideRotations[iconName];
    return (
      <svg
        data-cds={"Icon"}
        data-mdn-icon={""}
        data-mdn-bold={isBold ? "" : undefined}
        width={"1em"}
        height={"1em"}
        viewBox={"0 0 24 24"}
        fill={"none"}
        stroke={"currentColor"}
        strokeLinecap={"round"}
        strokeLinejoin={"round"}
        xmlns={"http://www.w3.org/2000/svg"}
        style={{
          ...ComponentsIconFlexShrinkConfig,
          fontSize: fontStyle.fontSize,
          ...(rotation ? { transform: `rotate(${rotation}deg)` } : null),
          ...style,
        }}
        className={className}
        {...restProps}
        role={restProps.role ?? (altText ? "img" : undefined)}
        aria-hidden={restProps["aria-hidden"] ?? (altText ? undefined : true)}
        aria-label={restProps["aria-label"] ?? (altText || (undefined))}
      >
        {lucideNode.map(([Tag, attrs], index) => (
          <Tag key={index} {...attrs} />
        ))}
      </svg>
    );
  }
  return (
    <span
      data-cds={"Icon"}
      data-cds-anim={isAnimating ? "" : undefined}
      data-cds-anim-loop={
        isAnimating && ComponentsIconLoopSubscribers.has(iconName) ? "" : undefined
      }
      style={
        style
          ? {
              ...iconStyle,
              ...style,
            }
          : iconStyle
      }
      className={className}
      {...(restProps as React.HTMLAttributes<HTMLSpanElement>)}
      role={restProps.role ?? (altText ? "img" : undefined)}
      aria-hidden={restProps["aria-hidden"] ?? (altText ? undefined : true)}
      aria-label={restProps["aria-label"] ?? (altText || (undefined))}
    >
      {secondaryCodePoint !== undefined && (<span data-cds-icon-layer={"secondary"} aria-hidden={"true"}>
          {String.fromCodePoint(secondaryCodePoint)}
        </span>)}
      {glyphCodePoint !== undefined ? (String.fromCodePoint(glyphCodePoint)) : (null)}
    </span>
  );
}

export function isIconName(icon?: unknown): icon is string {
  return typeof icon == "string";
}

export function IconRenderer({ icon }: { icon: React.ReactNode }): React.ReactElement {
  useUiLocale();
  return (
    <span className={"flex size-icon shrink-0 items-center justify-center"}>
      {isIconName(icon) ? (<Icon name={icon} size={"auto"} />) : (icon)}
    </span>
  );
}

export function readDesktopTitlebarInset(doc: Document): number {
  let documentElement = doc.documentElement,
    rawInset =
      doc.defaultView
        ?.getComputedStyle(documentElement)
        .getPropertyValue("--desktop-titlebar-inset") ||
      documentElement.style.getPropertyValue("--desktop-titlebar-inset"),
    inset = Number.parseFloat(rawInset);
  return Number.isFinite(inset) && inset > 0 ? inset : 0;
}

interface DesktopInsetStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): number;
}
export const ComponentsIconElementCache = new WeakMap<Document, DesktopInsetStore>();

export function desktopInsetStore(doc: Document): DesktopInsetStore {
  let entry = ComponentsIconElementCache.get(doc);
  if (entry === undefined) {
    let listeners = new Set<() => void>(),
      observer: MutationObserver | null = null,
      cachedInset = 0,
      isStale = false,
      refreshInset = (): number => (
        (isStale = false),
        (cachedInset = readDesktopTitlebarInset(doc)),
        cachedInset
      );
    entry = {
      subscribe(listener): () => void {
        listeners.add(listener);
        observer === null &&
          (refreshInset(),
          (observer = new MutationObserver((): void => {
            if (listeners.size === 0) {
              isStale = true;
              return;
            }
            let previousInset = cachedInset;
            if (refreshInset() !== previousInset)
              for (let notify of listeners) notify();
          })),
          observer.observe(doc.documentElement, {
            attributes: true,
            attributeFilter: ["style"],
          }));
        return (): void => {
          listeners.delete(listener);
        };
      },
      getSnapshot: (): number => {
        if (observer === null) return readDesktopTitlebarInset(doc);
        let hasPendingMutations =
          listeners.size === 0 && observer.takeRecords().length > 0;
        (isStale || hasPendingMutations) && refreshInset();
        return cachedInset;
      },
    };
    ComponentsIconElementCache.set(doc, entry);
  }
  return entry;
}

type PortalContainer = Element | DocumentFragment;
export function resolvePortalContainer(
  container?: PortalContainer | React.RefObject<PortalContainer | null> | null,
): PortalContainer | null {
  let isDomNodeLike = (candidate: unknown): candidate is PortalContainer =>
    typeof candidate == "object" &&
    candidate !== null &&
    "nodeType" in candidate &&
    ((candidate as Node).nodeType === 1 || (candidate as Node).nodeType === 11) &&
    "ownerDocument" in candidate;
  if (isDomNodeLike(container)) return container;
  if (typeof container == "object" && container !== null && "current" in container) {
    let current = container.current;
    return isDomNodeLike(current) ? current : null;
  }
  return null;
}

export const ComponentsIconHandler = (): number => 0;
export const subscribeNoopIconInset = (): (() => void) => () => {};
export const ComponentsIconContext =
  reactComponentsIcon.createContext<{ collisionPadding: CollisionPadding | undefined } | null>(null);

export function useDesktopTitlebarInset(
  portalContainer?: PortalContainer | React.RefObject<PortalContainer | null> | null,
): number {
  let rootElement = useCdsRootElement(),
    resolveDocument = (0, reactComponentsIcon.useCallback)(
      (): Document | null =>
        (resolvePortalContainer(portalContainer) ?? rootElement)?.ownerDocument ??
        (typeof document === "undefined" ? null : document),
      [portalContainer, rootElement],
    ),
    [ownerDocument, setOwnerDocument] = (0, reactComponentsIcon.useState)<Document | null>(resolveDocument);
  useIsomorphicLayoutEffect((): void => {
    setOwnerDocument(resolveDocument());
  });
  let insetStore = (0, reactComponentsIcon.useMemo)(
    () => (ownerDocument === null ? null : desktopInsetStore(ownerDocument)),
    [ownerDocument],
  );
  return (0, reactComponentsIcon.useSyncExternalStore)(
    insetStore === null ? subscribeNoopIconInset : insetStore.subscribe,
    insetStore === null ? ComponentsIconHandler : insetStore.getSnapshot,
    ComponentsIconHandler,
  );
}

export function useCollisionPadding(
  override?: CollisionPadding,
  container?: PortalContainer | React.RefObject<PortalContainer | null> | null,
): CollisionPadding | undefined {
  let titlebarInset = useDesktopTitlebarInset(container);
  return (0, reactComponentsIcon.useMemo)(() => {
    if (override !== undefined) return override;
    if (!(titlebarInset <= 0))
      return {
        top: ComponentsIconConstant + titlebarInset,
        right: ComponentsIconConstant,
        bottom: ComponentsIconConstant,
        left: ComponentsIconConstant,
      };
  }, [override, titlebarInset]);
}

interface CollisionPaddingProviderProps {
  override?: CollisionPadding;
  container?: PortalContainer | React.RefObject<PortalContainer | null> | null;
  provideInherit?: boolean;
  children: (padding: CollisionPadding) => React.ReactNode;
}

export function CollisionPaddingProvider({
  override,
  container,
  provideInherit = false,
  children,
}: CollisionPaddingProviderProps): React.ReactNode {
  useUiLocale();
  let collisionPadding = useCollisionPadding(override, container),
    contextValue = (0, reactComponentsIcon.useMemo)(
      () => ({
        collisionPadding: collisionPadding,
      }),
      [collisionPadding],
    ),
    content = children(collisionPadding as CollisionPadding);
  return provideInherit ? (
    <ComponentsIconContext.Provider value={contextValue}>
      {content}
    </ComponentsIconContext.Provider>
  ) : (
    content
  );
}

export function popupSurfaceClassName(elevation: Elevation): string {
  return `rounded-card ${ThemeSurfacesSurface2Surface3Config[surfaceBackgroundTokens[elevation]]} ${ThemeSurfacesPanelPopoverConfig[elevation]}`;
}

/** 图标尺寸与字体元数据已提升；依赖初始化保持原调用方的第一次调用时机。 */
export function initializeComponentsIcon(): void {}
export function initializeIconSizeMetrics(): void {
  initializeCdsRoot();
  initializeRootFontScaleProbe();
  initializeIconFontMetadata();
  initializeComponentsIcon();
}
export function initializeIconContext(): void {
  initializeHooksLayoutEffect();
  initializeCdsRoot();
}

export {
  jsxComponentsIcon,
  jsxForIconContext,
  reactComponentsIcon,
};

/** 保留启动调用，维持依赖模块初始化在原有顺序发生。 */
