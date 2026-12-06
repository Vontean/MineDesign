import type { FieldState } from "@minedesign/cds/contracts/ui";
import * as React from "react";

const reactFieldContext = React;
const FieldStateContext: React.Context<FieldState | null> =
  React.createContext<FieldState | null>(null);
/** 保留给字段与输入控件在各自初始化阶段调用；这里已无初始化工作。 */
function initializeFieldContext(): void {}
function useFieldInvalid(): boolean {
  return React.useContext(FieldStateContext)?.invalid ?? false;
}
function useFieldDisabled(): boolean {
  return React.useContext(FieldStateContext)?.disabled ?? false;
}
function isInsideField(): boolean {
  return React.useContext(FieldStateContext) !== null;
}
export {
  FieldStateContext,
  initializeFieldContext,
  isInsideField,
  reactFieldContext,
  useFieldDisabled,
  useFieldInvalid,
};
