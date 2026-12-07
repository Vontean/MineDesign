import type { ForwardComponent, TextAreaProps } from "../contracts/ui";
import type * as React from "react";
import * as reactComponentsTextArea from "react";
import * as jsxComponentsTextArea from "react/jsx-runtime";
/** Restored application module; prepare first, initialize in original order. */
import { fieldBoxClassName } from "../button/button";
import { useMergedRefs } from "../dom/ref-composition";
import { useFieldInvalid } from "../field/context";
import { useIsomorphicLayoutEffect } from "../hooks/layout-effect";
import { cn } from "../theme/class-names";
import { getSizeAttribute } from "../theme/root";
import { Field as npm_Field_qg } from "@base-ui/react";

/** Safari 旧版没有 field-sizing；此处只做能力探测，默认不走回退。 */
const supportsNativeFieldSizing: boolean =
  typeof CSS === "undefined" ||
  typeof CSS.supports !== "function" ||
  CSS.supports("field-sizing", "content");

function resizeTextAreaToContent(
  textarea: HTMLTextAreaElement,
  appliedHeightRef: React.RefObject<string>,
): void {
  if (
    textarea.clientWidth === 0 ||
    (textarea.style.height !== appliedHeightRef.current &&
      textarea.style.height !== "")
  ) {
    return;
  }
  let offsetHeight = textarea.offsetHeight,
    value = offsetHeight - textarea.clientHeight,
    { overflowY: overflowStyle, marginBottom: originalMarginBottom } =
      textarea.style;
  textarea.style.height = "0px";
  textarea.style.marginBottom = `${offsetHeight}px`;
  textarea.style.overflowY = "hidden";
  appliedHeightRef.current = `${textarea.scrollHeight + value}px`;
  textarea.style.height = appliedHeightRef.current;
  textarea.style.marginBottom = originalMarginBottom;
  textarea.style.overflowY = overflowStyle;
}
function observeTextAreaValue(
  textarea: HTMLTextAreaElement,
  onValueChange: () => void,
): (() => void) | undefined {
  let value = Object.getOwnPropertyDescriptor(textarea, "value"),
    valueDescriptor =
      value ??
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(textarea), "value");
  if (!valueDescriptor?.set || !valueDescriptor.configurable) {
    return;
  }
  let flag = true,
    callback = (nextText: string): void => {
      valueDescriptor.set?.call(textarea, nextText);
      if (flag) {
        onValueChange();
      }
    };
  Object.defineProperty(textarea, "value", {
    ...valueDescriptor,
    set: callback,
  });
  return () => {
    flag = false;
    if (Object.getOwnPropertyDescriptor(textarea, "value")?.set !== callback) {
      return;
    }
    if (value) {
      Object.defineProperty(textarea, "value", value);
    } else {
      Reflect.deleteProperty(textarea, "value");
    }
  };
}
function useTextAreaAutosize({
  autosize,
  fallback,
  value: text,
  defaultValue,
}: {
  autosize: boolean;
  fallback: boolean;
  value: TextAreaProps["value"];
  defaultValue: TextAreaProps["defaultValue"];
}): React.Ref<HTMLTextAreaElement> {
  let shouldMeasureHeight = autosize && fallback && !supportsNativeFieldSizing,
    isControlled = text !== undefined,
    ref = reactComponentsTextArea.useRef<HTMLTextAreaElement>(null),
    appliedHeightRef = reactComponentsTextArea.useRef("");
  useIsomorphicLayoutEffect(() => {
    let current = ref.current,
      ownerWindow = current?.ownerDocument.defaultView;
    if (!shouldMeasureHeight || !current || !ownerWindow) {
      return;
    }
    let callback = (): void => resizeTextAreaToContent(current, appliedHeightRef),
      index = 0,
      scheduleResize = (): void => {
        ownerWindow.cancelAnimationFrame(index);
        index = ownerWindow.requestAnimationFrame(callback);
      },
      resizeObserver = new ownerWindow.ResizeObserver(scheduleResize);
    resizeObserver.observe(current);
    ownerWindow.document.fonts.addEventListener("loadingdone", callback);
    let handleFormReset = (event: Event): void => {
        if (event.target === current.form) {
          scheduleResize();
        }
      },
      rootNode = current.getRootNode(),
      resetEventRoot =
        rootNode instanceof ownerWindow.ShadowRoot ? rootNode : ownerWindow.document,
      restoreValueSetter: (() => void) | undefined;
    if (!isControlled) {
      restoreValueSetter = observeTextAreaValue(current, callback);
      current.addEventListener("input", callback);
      resetEventRoot.addEventListener("reset", handleFormReset, true);
    }
    return () => {
      restoreValueSetter?.();
      resetEventRoot.removeEventListener("reset", handleFormReset, true);
      resizeObserver.disconnect();
      ownerWindow.cancelAnimationFrame(index);
      ownerWindow.document.fonts.removeEventListener("loadingdone", callback);
      current.removeEventListener("input", callback);
      if (current.style.height === appliedHeightRef.current) {
        current.style.height = "";
      }
    };
  }, [shouldMeasureHeight, isControlled]);
  useIsomorphicLayoutEffect(() => {
    if (shouldMeasureHeight && ref.current) {
      resizeTextAreaToContent(ref.current, appliedHeightRef);
    }
  }, [
    shouldMeasureHeight,
    shouldMeasureHeight ? text : null,
    shouldMeasureHeight ? defaultValue : null,
  ]);
  return ref;
}

const TextArea: ForwardComponent<HTMLTextAreaElement, TextAreaProps> = reactComponentsTextArea.forwardRef<
  HTMLTextAreaElement,
  TextAreaProps
>(
  (
    {
      className: className,
      rows: rows,
      resize = "none",
      autosize = false,
      autosizeFallback = false,
      invalidFocusRing = false,
      bare = false,
      size: size,
      fullWidth = true,
      id: id,
      "aria-describedby": ariaDescribedby,
      "aria-invalid": ariaInvalid,
      disabled: disabledProp,
      style: style,
      ...props
    }: TextAreaProps,
    forwardedRef: React.ForwardedRef<HTMLTextAreaElement>,
  ): React.ReactElement => {
    let isFieldInvalid = useFieldInvalid(),
      rowCount = rows ?? 3,
      hasMinRows = autosize && rows !== undefined,
      resizeClass = resize === "y" ? "resize-y" : "resize-none",
      autosizeClass = autosize ? "[field-sizing:content]" : "",
      autosizeRef = useTextAreaAutosize({
        autosize: autosize,
        fallback: autosizeFallback,
        value: props.value,
        defaultValue: props.defaultValue,
      }),
      mergedRef = useMergedRefs(forwardedRef, autosizeRef),
      minHeightClass = hasMinRows
        ? bare
          ? "min-h-[calc(var(--cds-textarea-rows)*1lh)]"
          : "min-h-[calc(var(--cds-textarea-rows)*1lh+2*var(--cds-pad-sm))]"
        : "",
      textareaStyle = hasMinRows
        ? {
            ...style,
            "--cds-textarea-rows": rowCount,
          }
        : style,
      widthClass = fullWidth ? "w-full" : "";
    return (
      <npm_Field_qg.Control
        id={id}
        aria-describedby={ariaDescribedby}
        disabled={disabledProp}
        render={
          <textarea
            ref={mergedRef}
            data-cds={"TextArea"}
            rows={rowCount}
            style={textareaStyle}
            {...getSizeAttribute(size)}
            data-invalid={isFieldInvalid || undefined}
            aria-invalid={isFieldInvalid || ariaInvalid}
            {...props}
            className={cn(
              "cds-reset",
              widthClass,
              bare
                ? "block resize-none border-0 bg-transparent p-0 shadow-none"
                : `cds-input font-normal ${fieldBoxClassName} enabled:[&:hover:not(:focus):not([data-invalid])]:shadow-field-hover focus-visible:shadow-focus ${invalidFocusRing ? "data-[invalid]:focus-visible:shadow-focus-danger" : ""} ${resizeClass}`,
              "font-sans text-body text-primary placeholder:text-muted outline-none focus-visible:outline-hidden disabled:opacity-disabled",
              autosizeClass,
              minHeightClass,
              className,
            )}
          />
        }
      />
    );
  },
);
TextArea.displayName = "TextArea";
/** 组件已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeComponentsTextArea(): void {}

export {
  jsxComponentsTextArea,
  reactComponentsTextArea,
  TextArea,
};
