import { useUiLocale } from '../../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { cn } from "@minedesign/cds/theme/class-names";

/** 代码预览沿用 pre 的 DOM 属性，并允许测试标识。 */
interface InspectorCodePreviewProps
  extends React.ComponentPropsWithoutRef<"pre"> {
  "data-testid"?: string;
}
/** 帮助文案容器沿用 div 的 DOM 属性。 */
interface InspectorHelpTextProps
  extends React.ComponentPropsWithoutRef<"div"> {
  "data-testid"?: string;
}
function InspectorCodePreview(props: InspectorCodePreviewProps): React.JSX.Element {
  useUiLocale();
  return (
    <pre
      {...props}
      className={cn(
        "m-0 px-3.5 pb-1 [font-family:ui-monospace,'SF_Mono',monospace] text-[10px] leading-normal text-secondary whitespace-pre-wrap break-all select-text",
        props.className,
      )}
    />
  );
}
function InspectorHelpText(props: InspectorHelpTextProps): React.JSX.Element {
  useUiLocale();
  return (
    <div
      {...props}
      className={cn(
        "px-3.5 pb-2.5 text-[12px] text-secondary leading-normal",
        props.className,
      )}
    />
  );
}
export {
  InspectorCodePreview,
  InspectorHelpText,
};
