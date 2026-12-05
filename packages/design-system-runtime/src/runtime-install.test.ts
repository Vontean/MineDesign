// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createDesignSystemRuntime } from "./runtime";

// 模块求值与所有 install 依次执行不抛错：被提升到模块顶层的声明和仍在 install 中赋值的变量次序要对得上
it("安装全部模块（不启动）不抛错", () => {
  expect(() => createDesignSystemRuntime({ boot: false })).not.toThrow();
});
