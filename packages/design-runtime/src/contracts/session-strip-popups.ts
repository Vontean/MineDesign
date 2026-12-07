import type * as React from "react";
import type { CustomIconData } from "@minedesign/cds/components/icon";
import type { ColorKindConfig, ColorPickerConfig } from "../editor/properties/color-swatches";
import type { NumericInputProps } from "../editor/properties/numeric-input";
import type { PropertySelectOption } from "../editor/properties/select";

/** 弹出菜单的通用属性。 */
export interface SessionPopupProps {
  testid?: string;
  title: string;
  icon: string | CustomIconData;
  readout?: React.ReactNode;
  disabled?: boolean;
  align?: "left" | "right";
  popoverClassName?: string;
  editsAreUndoSteps?: boolean;
  children?: React.ReactNode | ((closePopup: () => void) => React.ReactNode);
}

/** 选项按钮的数据。 */
export interface SessionChoiceOption {
  value: string;
  label: string;
  icon: string;
  disabledReason?: string;
}

/** 排版选项的数据。 */
export interface SessionTypographyOption {
  value: string;
  text: string;
  label: React.ReactNode;
  hint?: string;
  title?: string;
  group?: string;
  subgroup?: string;
}

/** 自定义排版编辑器读取的模型。 */
export interface CustomTypographyView {
  family: {
    options: readonly PropertySelectOption[];
    value?: string | null;
    onChange(value: string): void;
    searchable?: boolean;
    onOpenChange?(open: boolean): void;
  };
  face: {
    faces: unknown;
    weight: number;
    italic: boolean;
    onChange(weight: number, italic: boolean): void;
    onOpenChange?(open: boolean): void;
  };
  size: NumericInputProps;
  lineHeight: NumericInputProps;
  letterSpacing: NumericInputProps;
  body?: React.ReactNode;
}

/** 排版弹层的属性。 */
export interface SessionTypographyPopupProps {
  testid?: string;
  value?: string | null;
  chipText?: React.ReactNode;
  options: SessionTypographyOption[];
  onChange(value: string): void;
  custom: ({ body: React.ReactNode } | CustomTypographyView) & Record<string, unknown>;
  systemHeader?: React.ReactNode;
}

/** 颜色动作弹层的属性。 */
export interface SessionActionsPopoverProps {
  testid?: string;
  title: string;
  paint?: unknown;
  swatches: Array<{ name: string; color: string; empty?: boolean; label?: string; [key: string]: unknown }>;
  value?: string | null;
  kind?: ColorKindConfig;
  face?: string;
  editsAreUndoSteps?: boolean;
  custom?: ColorPickerConfig & { quietSwatch?: boolean; seed?: string };
  onSwatch(name?: string): void;
  onOpenChange?(open: boolean): void;
}
