import { describe, expect, it } from "vitest";
import {
  findTypeDeclaration,
  inferDeclaredEnum,
  inferJSDocDefault,
  inferVariantPropsType,
  inferredEnumType,
  normalizeArrayType,
  splitTypeExpression,
  stripTypeComments,
  tokenizeTypeExpression,
  TypeDeclarationResolver,
  typeExpressionReferences,
  unwrapTypeExpression,
} from "./type-inference";

describe("类型声明解析", () => {
  it("找到接口并把头部与成员体分开", () => {
    const declaration = findTypeDeclaration(
      ["type UserProps = { name?: string; age: number };"],
      "UserProps",
    );
    expect(declaration).toEqual({
      kind: "type",
      head: "{ name?: string; age: number }",
      body: "",
    });
  });

  it("枚举声明的体可以转成选项", () => {
    const declaration = findTypeDeclaration(["enum Size { Small = 's', Large = 'l' }"], "Size");
    expect(declaration?.body).toBe(" Small = 's', Large = 'l' ");
    expect(inferDeclaredEnum(declaration?.body ?? "")).toEqual({
      kind: "enum",
      options: ["s", "l"],
    });
  });

  it("成员保留名字、可选标记、类型与文档", () => {
    expect(
      tokenizeTypeExpression('/** 标题 */ title?: string; onPress: () => void;'),
    ).toEqual([
      { name: "title", optional: true, type: "string", doc: "/** 标题 */" },
      { name: "onPress", optional: false, type: "() => void", doc: "" },
    ]);
  });
});

describe("类型表达式工具", () => {
  it("按顶层分隔符拆分，忽略泛型与字符串里的分隔符", () => {
    expect(splitTypeExpression("'a,b' | Record<string, number> | null", "|")).toEqual([
      "'a,b'",
      "Record<string, number>",
      "null",
    ]);
  });

  it("去掉注释与多余括号", () => {
    expect(stripTypeComments("/* x */ string /** y */")).toBe("string");
    expect(unwrapTypeExpression("((string))")).toBe("string");
  });

  it("数组类型还原成联合或元素类型", () => {
    expect(normalizeArrayType("readonly ['a', 'b']")).toBe("'a' | 'b'");
    expect(normalizeArrayType("Array<string>")).toBe("string");
    expect(normalizeArrayType("boolean[]")).toBe("boolean");
  });

  it("收集头部引用的类型名，跳过工具类型", () => {
    expect(typeExpressionReferences("BaseProps & Omit<Extra, 'x'>")).toEqual([
      "BaseProps",
      "Extra",
    ]);
  });
});

describe("类型推断", () => {
  it("字符串字面量联合推断为枚举", () => {
    const resolver = new TypeDeclarationResolver([]);
    expect(resolver.resolve("'small' | 'large'", 0)).toEqual({
      kind: "enum",
      options: ["small", "large"],
    });
  });

  it("数字字面量与布尔参与枚举", () => {
    const resolver = new TypeDeclarationResolver([]);
    expect(resolver.resolve("1 | 2 | 3", 0)).toEqual({
      kind: "enum",
      options: ["1", "2", "3"],
      numeric: true,
    });
    expect(resolver.resolve("'a' | 'b' | boolean", 0)).toEqual({
      kind: "enum",
      options: ["true", "false", "a", "b"],
      withBool: true,
    });
  });

  it("基础类型与模板字面量", () => {
    const resolver = new TypeDeclarationResolver([]);
    expect(resolver.resolve("number", 0)).toEqual({ kind: "number" });
    expect(resolver.resolve("boolean", 0)).toEqual({ kind: "boolean" });
    expect(resolver.resolve("`col-${'a' | 'b'}`", 0)).toEqual({
      kind: "enum",
      options: ["col-a", "col-b"],
    });
  });

  it("引用声明里的类型与 keyof", () => {
    const resolver = new TypeDeclarationResolver([
      "type Tone = 'quiet' | 'loud'; interface ToneProps { tone?: Tone }",
    ]);
    expect(resolver.resolve("Tone", 0)).toEqual({ kind: "enum", options: ["quiet", "loud"] });
    expect(resolver.resolve("keyof ToneProps", 0)).toEqual({ kind: "enum", options: ["tone"] });
  });

  it("VariantProps 读取变体成员类型", () => {
    const resolver = new TypeDeclarationResolver([
      "type Props = { variant?: 'a' | 'b' }",
    ]);
    expect(inferVariantPropsType('VariantProps<typeof Props>["variant"]', resolver)).toBe(
      "'a' | 'b'",
    );
  });

  it("JSDoc 默认值按推断类型转换", () => {
    expect(inferJSDocDefault("/** @default 12 */", { kind: "number" })).toBe(12);
    expect(inferJSDocDefault("/** @default true */", { kind: "boolean" })).toBe(true);
    expect(
      inferJSDocDefault("/** @default 2 */", { kind: "enum", options: ["1", "2"], numeric: true }),
    ).toBe(2);
    expect(
      inferJSDocDefault("/** @default 3 */", { kind: "enum", options: ["1", "2"], numeric: true }),
    ).toBeUndefined();
  });

  it("字面量去重并限制为枚举选项", () => {
    expect(inferredEnumType(["a", "a", "b"])).toEqual({ kind: "enum", options: ["a", "b"] });
  });
});
