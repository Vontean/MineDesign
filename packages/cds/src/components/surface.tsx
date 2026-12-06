import type {
  ColorMode,
  DesignStyle,
  SurfaceProps,
} from "../contracts/ui";
import type * as React from "react";
import * as reactComponentsSurface from "react";
import * as jsxComponentsSurface from "react/jsx-runtime";
/** Restored application module; prepare first, initialize in original order. */
import { popupSurfaceClassName } from "./icon";
import { cn } from "../theme/class-names";
import { PageBackgroundContext, pageBackgroundStyle, useResolvedColorMode } from "../theme/root";
import { dangerFocusShadowTokens, focusShadowTokens, surfaceBackgroundTokens } from "../theme/surfaces";

/** 组件已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeComponentsSurface(): void {}

function surfaceFocusStyle(background: string | undefined, colorMode: ColorMode): DesignStyle {
  return {
    ...pageBackgroundStyle(background),
    "--cds-focus-shadow": focusShadowTokens[colorMode],
    "--cds-focus-shadow-danger": dangerFocusShadowTokens[colorMode],
  };
}
  export const Surface = reactComponentsSurface.forwardRef<
    HTMLDivElement,
    SurfaceProps
  >(
    (
      {
        elevation: elevation,
        className: className,
        style: style,
        children: children,
        colorMode: colorMode,
        backgroundContext: backgroundContext,
        ...props
      }: SurfaceProps,
      forwardedRef: React.ForwardedRef<HTMLDivElement>,
    ): React.ReactElement => {
      let resolvedColorMode = colorMode ?? useResolvedColorMode(),
        BackgroundContext = backgroundContext ?? PageBackgroundContext,
        focusStyle = surfaceFocusStyle(
          surfaceBackgroundTokens[elevation],
          resolvedColorMode,
        );
      return (
        <div
          ref={forwardedRef}
          data-cds={"Surface"}
          data-surface={elevation}
          {...props}
          className={cn(
            popupSurfaceClassName(elevation),
            className,
          )}
          style={{
            ...focusStyle,
            ...style,
          }}
        >
          <BackgroundContext.Provider
            value={surfaceBackgroundTokens[elevation]}
          >
            {children}
          </BackgroundContext.Provider>
        </div>
      );
    },
  );
  Surface.displayName = "Surface";
export {
  jsxComponentsSurface,
  reactComponentsSurface,
  surfaceFocusStyle,
};
