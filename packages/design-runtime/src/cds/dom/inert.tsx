import type { MutableCell, SheetFrame } from "@minedesign/cds/contracts/ui";
import * as reactDomInert from "react";
import { SheetsLayoutConstant } from "../sheets/layout";

export const DomInertParseIntValue = Number.parseInt(reactDomInert.version, 10);
export const DomInertResolvedValue =
  !Number.isFinite(DomInertParseIntValue) ||
  DomInertParseIntValue === 0 ||
  DomInertParseIntValue >= 19;

/** React 版本判断已提升为模块声明，保留空初始化供旧调用方使用。 */
export function initializeDomInert(): void {}
function getInertProps(isInert: boolean | undefined): {
  inert?: true | "";
} {
  return isInert
    ? {
        inert: DomInertResolvedValue ? true : "",
      }
    : {};
}
function createSheetMutableCell<Value = SheetFrame>(): MutableCell<Value> {
  let currentValue: Value | null = null;
  return {
    get: () => currentValue,
    set: (nextValue) => {
      currentValue = nextValue;
    },
  };
}
function sheetFrameHeight(
  frame: SheetFrame | null,
  view?: Pick<Window, "innerHeight">,
): number | undefined {
  if (frame !== null)
    return frame.detent === "tall" && view !== undefined
      ? Math.round(view.innerHeight * SheetsLayoutConstant)
      : frame.height;
}
function sheetStackMaxHeight(
  frames: readonly SheetFrame[],
): number | undefined {
  let firstFrame = frames[0],
    lastFrame = frames.at(-1);
  return firstFrame === undefined || lastFrame === undefined
    ? undefined
    : Math.max(lastFrame.height, firstFrame.height);
}
export {
  createSheetMutableCell,
  getInertProps,
  sheetFrameHeight,
  sheetStackMaxHeight,
};
