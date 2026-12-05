import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type * as C from "../contracts/controls";
import { loadJsxNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { cn, Icon } from "./interactions";

const jsxsM: typeof import("react/jsx-runtime") = toModuleNamespace(loadJsxNamespace(), 1);
const checkboxVisualClasses: string = "flex shrink-0 size-[var(--cds-checkbox)] items-center justify-center rounded-[var(--cds-checkbox-radius)] border border-strong bg-transparent";
const CONTROL_LABEL_CLASS: string = "inline-flex gap-xs text-start font-sans text-body font-normal text-primary";
const CHECKBOX_LABEL_ALIGNMENT_CLASS: string = "mt-[calc((1lh_-_var(--cds-checkbox,1rem))_/_2)]";
function CheckboxGlyph({ indeterminate = false }: C.CheckboxGlyphProps) {
  useUiLocale();
  return (
    <Icon
      name={indeterminate ? "Minus" : "Check"}
      size={"sm"}
      bold={true}
      style={{
        fontSize: "var(--cds-checkbox-glyph)",
      }}
    />
  );
}
function CheckboxVisual({
  checked: checked,
  indeterminate = false,
  className: className,
}: C.CheckboxVisualProps) {
  useUiLocale();
  let value = checked || indeterminate;
  return (
    <span
      data-checked={checked && !indeterminate ? "" : undefined}
      data-indeterminate={indeterminate ? "" : undefined}
      data-unchecked={value ? undefined : ""}
      className={cn(
        checkboxVisualClasses,
        value && "bg-fill-accent border-transparent",
        className,
      )}
    >
      {value && (<span className={"text-on-accent"}>
          <CheckboxGlyph indeterminate={indeterminate} />
        </span>)}
    </span>
  );
}
export {
  CHECKBOX_LABEL_ALIGNMENT_CLASS,
  CheckboxGlyph,
  CheckboxVisual,
  checkboxVisualClasses,
  CONTROL_LABEL_CLASS,
  jsxsM,
};
