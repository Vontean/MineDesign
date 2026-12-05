import { describe, expect, it } from "vitest";
import {
  createComponentInspector,
  extractComponentPropDocs,
  groupComponentsForCatalog,
  inspectComponentForCatalog,
} from "./component-props";

const SHOWCASE_DTS = `import type * as React from 'react';
export type IconName = 'plus' | 'check' | 'x' | 'search' | 'bell' | 'settings' | 'calendar' | 'user' | 'users' | 'folder' | 'more' | 'chevron-down' | 'chevron-right' | 'chevron-left' | 'alert' | 'info' | 'check-circle' | 'x-circle' | 'loader' | 'trash' | 'inbox' | 'filter' | 'message' | 'paperclip' | 'star' | 'clock' | 'arrow' | 'logout' | 'home' | 'grid' | 'list' | 'flag' | 'lock' | 'mail' | 'eye' | 'sun' | 'moon' | 'sparkles' | 'chart' | 'link' | 'upload' | 'edit' | 'tag' | 'target';
export type Tone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger';
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** 视觉层级，每屏最多一个 primary。 @default 'secondary' */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  /** 尺寸 @default "md" */
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName;
  trailingIcon?: IconName;
  iconOnly?: boolean;
  /** 加载状态 @default false */
  loading?: boolean;
  /** 内部调试标记 @internal */
  debugId?: string;
}
export declare function Button(props: ButtonProps): React.ReactElement;
export interface IconProps { name: IconName; size?: number; spin?: boolean; 'aria-label'?: string }
export interface AvatarProps { name: string; size?: number; status?: 'online' | 'away' | 'offline' }
export interface BadgeProps { tone?: Tone; dot?: boolean; children?: React.ReactNode }
export interface TextFieldProps { label?: string; placeholder?: string; defaultValue?: string; type?: string; disabled?: boolean; onChange?: (value: string) => void }
export interface TabItem { value: string; label: string; icon?: IconName; count?: number }
export interface TabsProps { items: TabItem[]; variant?: 'line' | 'pill'; defaultValue?: string; value?: string; onChange?: (value: string) => void }
export interface DialogProps { title: string; description?: string; open?: boolean; inline?: boolean; footer?: React.ReactNode; onClose?: () => void; children?: React.ReactNode }
export interface AlertProps { tone?: 'info' | 'success' | 'warning' | 'danger'; title?: string; action?: React.ReactNode; dismissible?: boolean; children?: React.ReactNode }
export interface ProgressProps { value: number; label?: string; tone?: 'accent' | 'info' | 'warning' | 'danger' }
export interface SkeletonProps { width?: number | string; height?: number | string; circle?: boolean }`;

describe("component-props 模型分析", () => {
  it("提取 JSDoc、@default、展开本地联合别名并过滤 @internal", () => {
    const buttonRows = extractComponentPropDocs("Button", [SHOWCASE_DTS]);
    expect(buttonRows.some((r) => r.name === "debugId")).toBe(false);

    const variantRow = buttonRows.find((r) => r.name === "variant");
    expect(variantRow).toEqual({
      name: "variant",
      required: false,
      type: "'primary' | 'secondary' | 'ghost' | 'danger'",
      defaultValue: "secondary",
      description: "视觉层级，每屏最多一个 primary。",
      editable: true,
    });

    const badgeRows = extractComponentPropDocs("Badge", [SHOWCASE_DTS]);
    const toneRow = badgeRows.find((r) => r.name === "tone");
    expect(toneRow?.type).toBe(
      "'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger'",
    );

    const tfRows = extractComponentPropDocs("TextField", [SHOWCASE_DTS]);
    expect(tfRows.some((r) => r.name === "type")).toBe(true);
    expect(tfRows.some((r) => r.name === "defaultValue")).toBe(true);
    expect(tfRows.find((r) => r.name === "onChange")?.editable).toBe(false);
  });

  it("Button 继承 HTML 属性时补充 children 控件并支持实时试玩", () => {
    const model = inspectComponentForCatalog({
      name: "Button",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
    });
    expect(model.playground.supported).toBe(true);
    expect(model.playground.controls.map((c) => c.name)).toContain("children");
    expect(model.playground.controls.map((c) => c.name)).toContain("variant");
    expect(model.playground.initialValues.children).toBe("Button");
    expect(model.playground.initialValues.variant).toBe("secondary");
    expect(model.playground.initialValues.size).toBe("md");
    expect(model.playground.initialValues.loading).toBe(false);
  });

  it("Icon / Avatar / Progress / Skeleton 必填或占位属性有合理默认值", () => {
    const icon = inspectComponentForCatalog({
      name: "Icon",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
    });
    expect(icon.playground.supported).toBe(true);
    expect(icon.playground.initialValues.name).toBe("plus");

    const progress = inspectComponentForCatalog({
      name: "Progress",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
    });
    expect(progress.playground.supported).toBe(true);
    expect(progress.playground.initialValues.value).toBe(64);

    const skeleton = inspectComponentForCatalog({
      name: "Skeleton",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
    });
    expect(skeleton.playground.supported).toBe(true);
    expect(skeleton.playground.initialValues.width).toBe("180px");
    expect(skeleton.playground.initialValues.height).toBe("16px");
  });

  it("Alert 跳过 action ReactNode 插槽，仅保留可编辑基础属性", () => {
    const alert = inspectComponentForCatalog({
      name: "Alert",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
    });
    expect(alert.playground.supported).toBe(true);
    expect(alert.playground.controls.map((c) => c.name)).not.toContain("action");
    expect(alert.props.find((r) => r.name === "action")?.editable).toBe(false);
  });

  it("Tabs（必填复杂数组）与 Dialog（弹窗受控）优雅关闭试玩，同时保留 Props 文档", () => {
    const tabs = inspectComponentForCatalog({
      name: "Tabs",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
    });
    expect(tabs.playground.supported).toBe(false);
    expect(tabs.playground.reason).toBe("complex-props");
    expect(tabs.props.find((r) => r.name === "items")).toMatchObject({
      required: true,
      type: "TabItem[]",
      editable: false,
    });

    const dialog = inspectComponentForCatalog({
      name: "Dialog",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
    });
    expect(dialog.playground.supported).toBe(false);
    expect(dialog.playground.reason).toBe("modal-overlay");
    expect(dialog.props.length).toBeGreaterThanOrEqual(5);
  });

  it("静态模式、缺 bundle.js 或无声明的老作品安全降级不崩溃", () => {
    const staticModel = inspectComponentForCatalog({
      name: "Button",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: true,
    });
    expect(staticModel.playground.supported).toBe(false);
    expect(staticModel.playground.reason).toBe("static");

    const noBundleModel = inspectComponentForCatalog({
      name: "Button",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: false,
      bundleNamespace: null,
      isStatic: false,
    });
    expect(noBundleModel.playground.supported).toBe(false);
    expect(noBundleModel.playground.reason).toBe("no-bundle");

    const legacyModel = inspectComponentForCatalog({
      name: "LegacyCard",
      dtsTexts: [],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Legacy",
      isStatic: false,
    });
    expect(legacyModel.props).toEqual([]);
    expect(legacyModel.playground.supported).toBe(false);
    expect(legacyModel.playground.reason).toBe("no-props");
  });

  it("groupComponentsForCatalog 保持分组顺序并归拢未分组组件", () => {
    const groups = groupComponentsForCatalog(
      [
        { name: "Button", group: "操作" },
        { name: "LegacyA", group: "" },
        { name: "Icon", group: "基础" },
        { name: "Badge", group: "基础" },
        { name: "LegacyB" },
      ],
      "其他",
    );
    expect(groups.map((g) => g.group)).toEqual(["操作", "其他", "基础"]);
    expect(groups[1].items.map((c) => c.name)).toEqual(["LegacyA", "LegacyB"]);
    expect(groups[2].items.map((c) => c.name)).toEqual(["Icon", "Badge"]);
  });

  it("支持 bundleHeader 产出的 string[] 形式 declaredComponents 并过滤未声明组件", () => {
    const button = inspectComponentForCatalog({
      name: "Button",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
      declaredComponents: ["Button", "Icon"],
    });
    expect(button.playground.supported).toBe(true);

    const missing = inspectComponentForCatalog({
      name: "MissingWidget",
      dtsTexts: [SHOWCASE_DTS],
      hasPreview: true,
      hasLiveBundle: true,
      bundleNamespace: "Pine",
      isStatic: false,
      declaredComponents: ["Button", "Icon"],
    });
    expect(missing.playground.supported).toBe(false);
    expect(missing.playground.reason).toBe("no-bundle");
  });
});

describe("createComponentInspector", () => {
  const bundle = { dts: [{ path: "index.d.ts", text: SHOWCASE_DTS }], js: "export {}", namespace: "Pine", header: undefined } as never;
  const button = { name: "Button", previewHtml: "<div></div>", types: undefined } as never;

  it("同一组件只分析一次，反复读取得到同一结果", () => {
    const inspect = createComponentInspector(bundle, true);
    const first = inspect(button);
    expect(first.playground.supported).toBe(true);
    expect(inspect(button)).toBe(first);
  });

  it("预览不能实时运行时，试玩标为静态", () => {
    const model = createComponentInspector(bundle, false)(button);
    expect(model.playground.supported).toBe(false);
    expect(model.playground.reason).toBe("static");
  });

  it("没有脚本产物或组件没有预览时不支持试玩", () => {
    expect(createComponentInspector({ ...(bundle as object), js: null } as never, true)(button).playground.supported).toBe(false);
    const noPreview = createComponentInspector(bundle, true)({ name: "Button" } as never);
    expect(noPreview.playground.reason).toBe("no-preview");
  });
});
