/** Restored application module; prepare first, initialize in original order. */
import { TextInput as CdsTextInput } from "@minedesign/cds/components/text-input";
import { designSystemTextInputVariants } from "@minedesign/cds/editor-variants/text-input";
import type * as React from "react";
import type * as C from "../contracts/controls";
import { FieldStateContext as CdsFieldStateContext } from "@minedesign/cds/field/context";
import { baseUseLabelableContext, loadJsxNamespace, loadReactNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { initializeDisabledReason, initializeShortcuts, initializeTooltip } from "./avatars";
import { initializeAdaptiveSheets, initializeAndroidCloseWatcher, initializeElementAccess, initializeEventCallbacks, initializeIsomorphicLayoutEffect, initializeMediaQueryStores, initializeOverlayActions, initializePresentationMode, initializeSheetClassNames } from "./foundation";
import { initializeClassNames, initializeCloseOnActivityHide, initializeCollisionPadding, initializeElementNamespaces, initializeIcons, initializeLayers, initializeMergedRefs, initializePortalRoot, initializeSurfaces } from "./interactions";
import { initializeCdsLink, initializeCdsRoot, initializeClickToFocus } from "./overlays";

const fieldRingClasses: string = "bg-fill-field shadow-field-ring data-[invalid]:shadow-field-invalid";
const fieldHoverClasses: string = "[&:hover:not(:focus-visible):not(:has(:focus-visible)):not([data-invalid]):not([data-disabled])]:shadow-field-hover";
const inputContainerClasses: string = `h-control pl-md rounded ${fieldRingClasses} font-sans text-body font-normal text-primary transition duration-fast`;
const inputElementClasses: string = "cds-input cds-reset min-w-0 flex-1 h-full bg-transparent border-0 p-0 outline-none focus-visible:outline-hidden text-body font-normal text-primary focus-visible:shadow-none placeholder:text-muted disabled:opacity-disabled";
const textAreaBaseClasses: string = `rounded ${fieldRingClasses} px-md py-sm transition duration-fast`;
const textAreaContainerClasses: string = `${textAreaBaseClasses} [&:hover:not(:focus-within):not([data-invalid]):not([data-disabled])]:shadow-field-hover focus-within:shadow-focus data-[invalid]:focus-within:shadow-focus-danger font-sans text-body text-primary`;
const reactiK: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const textFieldStateContext: React.Context<C.FieldState | null> = reactiK.createContext<C.FieldState | null>(null);
const reactoK: typeof React = toModuleNamespace(
  loadReactNamespace(),
  1,
);
const jsxeJ: typeof import("react/jsx-runtime") = toModuleNamespace(loadJsxNamespace(), 1);
const textInputContainerBaseClasses: string = inputContainerClasses;
const textInputElementBaseClasses: string = inputElementClasses;
const textInputNestedControlClasses: string = "[&_[data-cds=Button]:not([data-cds-ghost])]:h-[var(--fhn)] [&_[data-cds=Button]:not([data-cds-ghost])]:rounded-[calc(var(--fr)-(var(--fh)-var(--fhn))/2)] [&_[data-cds=Button][data-cds-icon-only]:not([data-cds-ghost])]:w-[var(--fhn)]";
const textInputTrailingControlPaddingClasses: string = "has-[[data-cds-end-slot]_[data-cds=Button]:not([data-cds-ghost])]:pr-[calc((var(--cds-h-control)-var(--cds-h-control-nested))/2)]";
const textInputTrailingPaddingClasses: string = "pr-[calc((var(--cds-h-control)-var(--cds-h-control-nested))/2)]";
/** 供菜单/选择框等尚未迁移的调用方继续拿到设计系统版输入框。 */
const TextInput: C.ForwardComponent<HTMLInputElement, C.TextInputProps> = reactoK.forwardRef(
  (
    props: C.TextInputProps,
    forwardedRef: React.ForwardedRef<HTMLInputElement>,
  ) => (
    <CdsTextInput
      ref={forwardedRef}
      {...designSystemTextInputVariants}
      {...props}
    />
  ),
);
function useFieldInvalid() {
  let localState = reactiK.useContext(textFieldStateContext),
    cdsState = reactiK.useContext(CdsFieldStateContext);
  return localState?.invalid ?? cdsState?.invalid ?? false;
}
function useFieldDisabled() {
  let localState = reactiK.useContext(textFieldStateContext),
    cdsState = reactiK.useContext(CdsFieldStateContext);
  return localState?.disabled ?? cdsState?.disabled ?? false;
}
function useFieldLabelId() {
  let {
    labelId: labelId,
    controlId: controlId,
  }: {
    labelId?: string;
    controlId?: string | null;
  } = baseUseLabelableContext();
  return labelId ?? (controlId ? `${controlId}-label` : undefined);
}
function useHasFieldContext() {
  let localState = reactiK.useContext(textFieldStateContext),
    cdsState = reactiK.useContext(CdsFieldStateContext);
  return localState !== null || cdsState !== null;
}
export {
  fieldHoverClasses,
  fieldRingClasses,
  inputContainerClasses,
  inputElementClasses,
  jsxeJ,
  reactiK,
  reactoK,
  textAreaBaseClasses,
  textAreaContainerClasses,
  textFieldStateContext,
  TextInput,
  textInputContainerBaseClasses,
  textInputElementBaseClasses,
  textInputNestedControlClasses,
  textInputTrailingControlPaddingClasses,
  textInputTrailingPaddingClasses,
  useFieldDisabled,
  useFieldInvalid,
  useFieldLabelId,
  useHasFieldContext,
};
export function installUiTextInput(): () => void {
  return () => {
    initializeClickToFocus();
    initializeMergedRefs();
    TextInput.displayName = "TextInput";
    initializeMediaQueryStores();
    initializeIsomorphicLayoutEffect();
    initializeClassNames();
    initializeCdsLink();
    initializeCdsRoot();
    initializeElementAccess();
    initializeLayers();
    initializeEventCallbacks();
    initializeClickToFocus();
    initializeElementNamespaces();
    initializeCloseOnActivityHide();
    initializeMergedRefs();
    initializePortalRoot();
    initializeIcons();
    initializeCollisionPadding();
    initializeShortcuts();
    initializeDisabledReason();
    initializeTooltip();
    initializeSurfaces();
    initializeOverlayActions();
    initializePresentationMode();
    initializeAdaptiveSheets();
    initializeCdsRoot();
    initializeLayers();
    initializeAndroidCloseWatcher();
    initializePortalRoot();
    initializeAdaptiveSheets();
    initializeSheetClassNames();
  };
}
