import { describe, expect, it } from "vitest";
import {
  componentTypeCandidates,
  inferComponentProps,
  inferPropsFromDeclarations,
  typeExpressionTooDeep,
} from "./declaration-resolver";

describe("组件类型候选名", () => {
  it("取路径末段与 Root 变体", () => {
    expect(componentTypeCandidates("ds.Button")).toEqual(["Button", "ButtonRoot"]);
    expect(componentTypeCandidates("Button")).toEqual([]);
  });

  it("嵌套的括号超过预算时报告过深", () => {
    expect(typeExpressionTooDeep("Record<string, Array<{ a: string }>>")).toBe(false);
    expect(typeExpressionTooDeep("[".repeat(257) + "]".repeat(257))).toBe(true);
  });
});

describe("从声明推断组件属性", () => {
  const texts = [
    `
    interface ButtonProps {
      /** 文案 */
      label: string;
      /** @default 'quiet' */
      tone?: 'quiet' | 'loud';
      size?: 'sm' | 'lg';
      disabled?: boolean;
      onClick?: () => void;
      children?: React.ReactNode;
      ref?: unknown;
    }
    `,
  ];

  it("保留可编辑属性，跳过回调、reserved 与 children", () => {
    const props = inferComponentProps("Button", texts);
    expect(props.map((prop) => prop.name)).toEqual([
      "children",
      "label",
      "tone",
      "size",
      "disabled",
    ]);
    expect(props[2]).toMatchObject({
      kind: "enum",
      options: ["quiet", "loud"],
      default: "quiet",
    });
    expect(props[3]).toMatchObject({ kind: "enum", options: ["sm", "lg"] });
  });

  it("只接受 it 候选里第一个有属性的声明", () => {
    const props = inferPropsFromDeclarations(
      ["Missing", "Button"],
      texts,
      ["name", "type", "value", "defaultValue"],
    );
    expect(props.map((prop) => prop.name)).toEqual(["label", "tone", "size", "disabled"]);
  });

  it("名字不是合法标识符时返回空", () => {
    expect(inferComponentProps("not a name", texts)).toEqual([]);
  });

  it("类型别名交叉引用时继续展开被引用的属性", () => {
    const props = inferComponentProps("Card", [
      "type CardProps = BaseProps & { header: string }; interface BaseProps { title?: string }",
    ]);
    expect(props.map((prop) => prop.name)).toEqual(["header", "title"]);
  });
});
