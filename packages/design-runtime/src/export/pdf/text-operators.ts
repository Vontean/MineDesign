/** PDF 文字层：校验捕获的文字、生成带结构的文字操作数与标记内容。 */
import { formatPdfNumber, maxPdfDimensionPt, PdfDocumentResolvedValue as maxTextExtentPt } from "./document";
import { needsInterwordSpace } from "./link-annotations";
import type { PdfTextOperand } from "./text-encoding";

/** 单页文字层字符数上限。 */
export const PdfTextOperatorsLimit = 2e5;
/** 允许的结构角色（含 Figure、Table）。 */
export const PdfTextOperatorsFreezeValue: readonly string[] = Object.freeze([
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "L",
  "Table",
  "Figure",
  "Artifact",
]);
const allowedStructureRoles: readonly string[] = Object.freeze([
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "L",
  "Artifact",
]);
/** 列表编号样式。 */
export const allowedListStyles: readonly string[] = Object.freeze([
  "None",
  "Disc",
  "Circle",
  "Square",
  "Decimal",
  "UpperRoman",
  "LowerRoman",
  "UpperAlpha",
  "LowerAlpha",
]);
/** 结构角色集合，用于快速校验。 */
export const PdfTextOperatorsSubscribers: ReadonlySet<string> = new Set(PdfTextOperatorsFreezeValue);
/** 列表编号样式集合。 */
export const allowedListStyleSet: ReadonlySet<string> = new Set(allowedListStyles);
/** 单个列表项序号上限。 */
export const maxListItemIndex = 1e4;

/** 页内一段文字；坐标与尺寸用 pt。 */
export interface PdfTextRun {
  text: string;
  xPt: number;
  yPt: number;
  sizePt: number;
  widthPt: number;
  /** 所属结构块序号 */
  block?: number;
  /** 与上一段之间是否需要词间空格；缺省时按位置推断 */
  spaceBefore?: boolean;
  /** 链接序号 */
  link?: number;
  /** 列表项序号 */
  item?: number;
  /** 表格单元格序号 */
  cell?: number;
}

/** 结构块；表格块带行列数，列表块可带编号样式。 */
export interface PdfTextBlock {
  role?: string;
  rows?: number;
  cols?: number;
  headerRows?: number;
  numbering?: string;
}

/** 一段已编码的文字与它所属的结构块。 */
export interface PdfTextPlacement {
  run: PdfTextRun;
  encoded: PdfTextOperand & { reordered?: boolean };
  block: number | undefined;
  item: number | undefined;
  link: number | undefined;
}

/** 标记内容序号对应的一段文字。 */
export interface PdfTextMark {
  mcid: number;
  block: number | undefined;
  item: number | undefined;
  link: number | undefined;
}

/** 一页的文字操作数与标记内容。 */
export interface PdfTextOperators {
  ops: string;
  marks: PdfTextMark[];
}

/** 判断相邻两段之间是否需要词间空格的输入：只有 `text` 必有。 */
export interface PdfSpacingRun {
  text: string;
  spaceBefore?: boolean;
  yPt?: number;
  sizePt?: number;
}

/**
 * 校验并编码一页的文字段：坐标或尺寸不合法、块/链接/列表项/单元格序号越界时抛错。
 * 页外或编码不了的段被跳过；返回保留下来的段及其结构归属。
 */
export function buildPdfTextRuns(
  textRuns: readonly PdfTextRun[],
  pageIndex: number,
  pageWidth: number,
  pageHeight: number,
  encodeText: (text: string) => (PdfTextOperand & { reordered?: boolean }) | undefined,
  blocks: readonly PdfTextBlock[] | undefined,
  hasStructure: boolean,
): PdfTextPlacement[] {
  let index = 0,
    items: PdfTextPlacement[] = [],
    flag = false;
  textRuns.forEach((textRun: PdfTextRun, runIndex: number) => {
    let normalizedRun: PdfTextRun =
        flag && textRun.spaceBefore !== undefined
          ? {
              ...textRun,
              spaceBefore: undefined,
            }
          : textRun,
      runLabel =
        "page " + String(pageIndex + 1) + " text run " + String(runIndex + 1);
    if (
      typeof normalizedRun.text != "string" ||
      !Number.isFinite(normalizedRun.xPt) ||
      !Number.isFinite(normalizedRun.yPt) ||
      !Number.isFinite(normalizedRun.sizePt) ||
      !Number.isFinite(normalizedRun.widthPt) ||
      normalizedRun.sizePt <= 0 ||
      normalizedRun.widthPt < 0 ||
      normalizedRun.sizePt > maxPdfDimensionPt ||
      normalizedRun.widthPt > maxTextExtentPt ||
      Math.abs(normalizedRun.xPt) > maxTextExtentPt ||
      Math.abs(normalizedRun.yPt) > maxTextExtentPt
    )
      throw new Error(runLabel + " is not a valid text run");
    if (
      hasStructure &&
      normalizedRun.block !== undefined &&
      !(
        Number.isInteger(normalizedRun.block) &&
        normalizedRun.block >= 0 &&
        normalizedRun.block < (blocks?.length ?? 0) &&
        blocks?.[normalizedRun.block] != null
      )
    )
      throw new Error(runLabel + " names a block the page does not have");
    if (
      hasStructure &&
      normalizedRun.block !== undefined &&
      blocks?.[normalizedRun.block]?.role === "Figure"
    )
      throw new Error(
        runLabel +
          " points at block " +
          String(normalizedRun.block + 1) +
          ", a figure, which can hold no text",
      );
    if (
      hasStructure &&
      normalizedRun.spaceBefore !== undefined &&
      typeof normalizedRun.spaceBefore != "boolean"
    )
      throw new Error(
        runLabel +
          " has a spaceBefore other than true or false (leave it out when unknown)",
      );
    if (
      hasStructure &&
      normalizedRun.link !== undefined &&
      !(Number.isInteger(normalizedRun.link) && normalizedRun.link >= 0)
    )
      throw new Error(
        runLabel +
          " has link " +
          (typeof normalizedRun.link == "string"
            ? JSON.stringify(normalizedRun.link)
            : String(normalizedRun.link)
          ).slice(0, 20) +
          "; it must be a whole number, 0 or more",
      );
    if (
      hasStructure &&
      normalizedRun.item !== undefined &&
      !(
        Number.isInteger(normalizedRun.item) &&
        normalizedRun.item >= 0 &&
        normalizedRun.item < maxListItemIndex
      )
    )
      throw new Error(
        runLabel + " names a list item that is not a whole number from 0",
      );
    let tableBlock =
      hasStructure &&
      normalizedRun.block !== undefined &&
      blocks?.[normalizedRun.block]?.role === "Table"
        ? blocks[normalizedRun.block]
        : undefined;
    if (
      tableBlock !== undefined &&
      normalizedRun.cell !== undefined &&
      !(
        Number.isInteger(normalizedRun.cell) &&
        normalizedRun.cell >= 0 &&
        normalizedRun.cell < tableBlock.rows! * tableBlock.cols!
      )
    )
      throw new Error(
        runLabel +
          " names table cell " +
          String(normalizedRun.cell).slice(0, 20) +
          ", but block " +
          String(normalizedRun.block! + 1) +
          " is a " +
          String(tableBlock.rows) +
          " \xD7 " +
          String(tableBlock.cols) +
          " table whose cells are numbered 0 to " +
          String(tableBlock.rows! * tableBlock.cols! - 1),
      );
    index += normalizedRun.text.length;
    if (index > PdfTextOperatorsLimit)
      throw new Error(
        "page " +
          String(pageIndex + 1) +
          " has an implausibly large text layer",
      );
    if (
      normalizedRun.xPt > pageWidth ||
      normalizedRun.yPt < 0 ||
      normalizedRun.yPt > pageHeight ||
      normalizedRun.xPt + normalizedRun.widthPt < 0
    ) {
      flag = true;
      return;
    }
    let encodedText =
      normalizedRun.sizePt < 0.005 ? undefined : encodeText(normalizedRun.text);
    if (encodedText === undefined) {
      flag = true;
      return;
    }
    flag = false;
    let blockRole = blocks?.[normalizedRun.block ?? -1]?.role;
    items.push({
      run: normalizedRun,
      encoded: encodedText,
      block: normalizedRun.block,
      item:
        blockRole === "L"
          ? (normalizedRun.item ?? 0)
          : blockRole === "Table"
            ? (normalizedRun.cell ?? 0)
            : undefined,
      link: hasStructure && blockRole !== "Artifact" ? normalizedRun.link : undefined,
    });
  });
  return items;
}

/** 相邻两段之间是否需要词间空格：显式给出时只按它判断，否则按纵向间距推断。 */
export function textRunsNeedSpace(
  previousRun: PdfSpacingRun,
  nextRun: PdfSpacingRun,
): boolean {
  return nextRun.spaceBefore !== undefined
    ? nextRun.spaceBefore &&
        needsInterwordSpace(previousRun.text, nextRun.text, true)
    : Math.abs(nextRun.yPt! - previousRun.yPt!) >=
        0.5 * Math.max(previousRun.sizePt!, nextRun.sizePt!) &&
        needsInterwordSpace(previousRun.text, nextRun.text, false);
}

/** 表格单元格的结构角色：表头行里的单元格是 TH，其余是 TD。 */
export function getTableCellStructureRole(
  cell: PdfTextBlock,
  cellIndex: number,
): string {
  return cellIndex < (cell.headerRows ?? 0) * cell.cols! ? "TH" : "TD";
}

/**
 * 生成一页的文字操作数。`structureParents` 是空格的操作数与宽度，`includeMarks` 为真时
 * 按结构块写标记内容并返回它们；文件里已不存在的链接会被去掉。
 */
export function buildPdfTextOperators(
  items: readonly PdfTextPlacement[],
  structureParents: PdfTextOperand,
  includeMarks: boolean,
  blockRoles: readonly (string | undefined)[],
  tableBlocks: readonly PdfTextBlock[] | undefined,
  knownLinks: ReadonlySet<number>,
): PdfTextOperators {
  if (items.length === 0)
    return {
      ops: "",
      marks: [],
    };
  items = items.map(
    (textRun: PdfTextPlacement): PdfTextPlacement =>
      textRun.link === undefined || knownLinks.has(textRun.link)
        ? textRun
        : {
            ...textRun,
            link: undefined,
          },
  );
  let markedContent: PdfTextMark[] = [],
    operators = `BT
3 Tr
`,
    callback = (
      leftRun: PdfTextPlacement,
      rightRun: PdfTextPlacement | undefined,
    ): boolean =>
      rightRun !== undefined &&
      leftRun.block !== undefined &&
      rightRun.block === leftRun.block &&
      rightRun.item === leftRun.item,
    areAdjacentRuns = (
      leftRun: PdfTextPlacement,
      rightRun: PdfTextPlacement,
    ): boolean => callback(leftRun, rightRun) && rightRun.link === leftRun.link;
  items.forEach((item: PdfTextPlacement, index: number) => {
    let {
        run: run,
        encoded: encoded,
        block: blockIndex,
        item: itemIndex,
        link: linkIndex,
      } = item,
      nextItem = items[index + 1];
    if (includeMarks && !(index > 0 && areAdjacentRuns(items[index - 1]!, item))) {
      index > 0 &&
        (operators += `EMC
`);
      let structureRole = blockIndex === undefined ? "P" : blockRoles[blockIndex],
        markedRole =
          structureRole === "L"
            ? "LBody"
            : structureRole === "Table"
              ? getTableCellStructureRole(tableBlocks![blockIndex!]!, itemIndex ?? 0)
              : structureRole;
      markedRole === "Artifact"
        ? (operators += `/Artifact BMC
`)
        : ((operators +=
            "/" +
            (linkIndex !== undefined ? "Link" : markedRole) +
            " << /MCID " +
            String(markedContent.length) +
            ` >> BDC
`),
          markedContent.push({
            mcid: markedContent.length,
            block: blockIndex,
            item: itemIndex,
            link: linkIndex,
          }));
    }
    let spacingRun =
        includeMarks &&
        callback(item, nextItem) &&
        encoded.reordered !== true &&
        textRunsNeedSpace(run, nextItem!.run)
          ? structureParents
          : undefined,
      textWidth = encoded.em * run.sizePt,
      horizontalScale = textWidth > 0 ? (100 * run.widthPt) / textWidth : 100;
    horizontalScale = Math.max(10, Math.min(1e3, horizontalScale));
    operators +=
      "/F0 " +
      formatPdfNumber(run.sizePt) +
      ` Tf
` +
      formatPdfNumber(horizontalScale) +
      ` Tz
1 0 0 1 ` +
      formatPdfNumber(run.xPt) +
      " " +
      formatPdfNumber(run.yPt) +
      ` Tm
`;
    operators +=
      spacingRun === undefined
        ? encoded.operand +
          ` Tj
`
        : "[" +
          encoded.operand +
          " " +
          formatPdfNumber(spacingRun.em * 1e3) +
          " " +
          spacingRun.operand +
          `] TJ
`;
  });
  return {
    ops:
      operators +
      (includeMarks
        ? `EMC
`
        : "") +
      `ET
`,
    marks: markedContent,
  };
}
