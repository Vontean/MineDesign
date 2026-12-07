/** PDF 结构树：为标签 PDF 建立文档、页、块、列表与表格的父子关系。 */
import { formatPdfNumber, pdfStringOperand, truncatePdfText } from "./document";
import { clipPdfBlockBox, maxFigureAltLength, type PdfFigureBlock } from "./figure-operators";
import type { PdfTextBlock } from "./text-operators";

/** 结构树里一个块；图片块带位置与替代文字。 */
export interface PdfStructureBlock extends PdfTextBlock {
  alt?: string;
  link?: number;
  box?: { xPt: number; yPt: number; widthPt: number; heightPt: number };
}

/** 页内一个标记内容；`block` 为空表示不在任何块里的段落。 */
export interface PdfStructureMark {
  mcid: number;
  block: number | undefined;
  item?: number;
  link?: number;
}

/** 带标记内容的一页。 */
export interface PdfMarkedContentPage {
  marks: readonly PdfStructureMark[];
}

/** 结构树用到的页：块与页面尺寸。 */
export interface PdfStructurePage {
  blocks?: readonly PdfStructureBlock[];
  widthPt: number;
  heightPt: number;
}

/** 结构树：根对象号、下一个可用对象号与各对象正文。 */
export interface PdfStructureTree {
  rootObj: number;
  nextObj: number;
  bodies: string[];
}

/** 一个块在结构树里的对象与已收集的标记内容。 */
interface StructureBlockEntry {
  obj: number;
  mcids: number[];
  items: Map<number, StructureListItem>;
  table?: StructureTable;
}

interface StructureListItem {
  li: number;
  body: number;
  mcids: number[];
}

interface StructureTable {
  rows: number[];
  cells: number[];
  mcids: number[][];
}

interface StructureLinkNode {
  obj: number;
  kids: (number | string)[];
  parent: number;
}

/**
 * 把每页的标题角色规整成连续层级：只保留有标记内容的块，H1–H6 按出现顺序降级为 H1、H2……
 * 返回每页各块的角色（未参与编号的块角色不变）。
 */
export function collectPdfStructureRoles(
  pages: readonly { blocks?: readonly PdfTextBlock[] }[],
  pageIndices: readonly (readonly { block?: number }[])[],
): (string | undefined)[][] {
  let items: number[] = [];
  return pageIndices.map(
    (pageMarks: readonly { block?: number }[], pageIndex: number): (string | undefined)[] => {
      let value = (pages[pageIndex].blocks ?? []).map(
          (mark: PdfTextBlock): string | undefined => mark.role,
        ),
        values = new Set(
          pageMarks.map((mark: { block?: number }): number | undefined => mark.block),
        );
      value.forEach((role: string | undefined, blockIndex: number) => {
        let headingMatch = values.has(blockIndex)
          ? /^H([1-6])$/.exec(role!)
          : null;
        if (headingMatch === null) return;
        let headingLevel = Number(headingMatch[1]);
        for (; items.length > 0 && items[items.length - 1]! >= headingLevel; )
          items.pop();
        items.push(headingLevel);
        value[blockIndex] = "H" + String(items.length);
      });
      return value;
    },
  );
}

/**
 * 建立整份文档的结构树。文本页与图片页的标记内容按块归组，图注与链接挂到对应结构元素；
 * 返回根对象号、下一个可用对象号与每个对象的正文。
 */
export function buildPdfStructureTree(
  firstObjectNumber: number,
  items: readonly PdfStructurePage[],
  textPages: readonly PdfMarkedContentPage[],
  structurePages: readonly PdfMarkedContentPage[],
  blockRoles: readonly (readonly (string | undefined)[])[],
  annotationsByPage: readonly (readonly number[])[],
  linkTargets: readonly (readonly (number | undefined)[])[],
  markLinks: readonly ReadonlyMap<unknown, number>[],
  pageObjectFor: (page: number) => number,
): PdfStructureTree {
  let nextObjectNumber = firstObjectNumber,
    callback = (): number => nextObjectNumber++,
    rootObject = callback(),
    parentTreeObject = callback(),
    catalogObject = callback(),
    formatObjectReference = (objectNumber: number): string =>
      String(objectNumber) + " 0 R",
    formatStructureElement = (
      structureType: string,
      parentObject: number,
      pageContext: number,
      parentTree: string,
      extraAttributes = "",
    ): string =>
      "<< /Type /StructElem /S /" +
      structureType +
      " /P " +
      formatObjectReference(parentObject) +
      " /Pg " +
      formatObjectReference(pageObjectFor(pageContext)) +
      extraAttributes +
      " /K " +
      parentTree +
      " >>",
    formatChildren = (children: readonly (number | string)[]): string =>
      children.length === 1 ? String(children[0]) : "[" + children.join(" ") + "]",
    entries = new Map<number, string>(),
    pageParents: number[] = [],
    numberTreeEntries: string[] = [],
    objectReferences: string[] = [];
  items.forEach((page: PdfStructurePage, pageIndex: number) => {
    let pageParentObject = callback();
    pageParents.push(pageParentObject);
    let pageChildren: number[] = [],
      mcidObjects: number[] = [],
      blockEntries = new Map<number, StructureBlockEntry>(),
      linkNodes: StructureLinkNode[] = [],
      linkEntries = new Map<number, StructureLinkNode>(),
      values = new Set(
        [...textPages[pageIndex]!.marks, ...structurePages[pageIndex]!.marks].map(
          (mark: PdfStructureMark): number | undefined => mark.block,
        ),
      ),
      definedMcids = new Set(
        linkTargets[pageIndex]!.filter(
          (definedValue: number | undefined): definedValue is number =>
            definedValue !== undefined,
        ),
      ),
      linkMcidMap = new Map<number, number>();
    for (let [mcid, linkIndex] of markLinks[pageIndex]!)
      definedMcids.has(mcid as number) && linkMcidMap.set(linkIndex, mcid as number);
    let blockParentObjects = new Map<number, number>(),
      index = 0,
      visitBlocksThrough = (lastBlockIndex: number): void => {
        for (; index <= lastBlockIndex; index++) {
          if (!values.has(index)) continue;
          let blockObject = callback(),
            block = page.blocks![index],
            tableData: StructureTable | undefined =
              block.role === "Table"
                ? {
                    rows: Array.from(
                      {
                        length: block.rows!,
                      },
                      callback,
                    ),
                    cells: Array.from(
                      {
                        length: block.rows! * block.cols!,
                      },
                      callback,
                    ),
                    mcids: Array.from(
                      {
                        length: block.rows! * block.cols!,
                      },
                      (): number[] => [],
                    ),
                  }
                : undefined;
          blockEntries.set(index, {
            obj: blockObject,
            mcids: [],
            items: new Map(),
            table: tableData,
          });
          let entry = linkMcidMap.get(index);
          if (entry === undefined) {
            pageChildren.push(blockObject);
            continue;
          }
          let state: StructureLinkNode = {
            obj: callback(),
            kids: [formatObjectReference(blockObject)],
            parent: pageParentObject,
          };
          linkNodes.push(state);
          linkEntries.set(entry, state);
          blockParentObjects.set(index, state.obj);
          pageChildren.push(state.obj);
        }
      },
      appendMark = (
        mark: PdfStructureMark,
        parentObject: number,
        mcids: (number | string)[],
      ): void => {
        if (mark.link === undefined) {
          mcids.push(mark.mcid);
          mcidObjects[mark.mcid] = parentObject;
          return;
        }
        let state: StructureLinkNode = {
          obj: callback(),
          kids: [mark.mcid],
          parent: parentObject,
        };
        linkNodes.push(state);
        linkEntries.has(mark.link) || linkEntries.set(mark.link, state);
        mcids.push(formatObjectReference(state.obj));
        mcidObjects[mark.mcid] = state.obj;
      };
    for (let mark of textPages[pageIndex]!.marks) {
      if (mark.block === undefined) {
        let paragraphObject = callback();
        pageChildren.push(paragraphObject);
        let paragraphMcids: number[] = [];
        appendMark(mark, paragraphObject, paragraphMcids);
        entries.set(
          paragraphObject,
          formatStructureElement("P", pageParentObject, pageIndex, formatChildren(paragraphMcids)),
        );
        continue;
      }
      visitBlocksThrough(mark.block);
      let entry = blockEntries.get(mark.block)!;
      if (entry.table !== undefined)
        appendMark(
          mark,
          entry.table.cells[mark.item!]!,
          entry.table.mcids[mark.item!]!,
        );
      else if (mark.item === undefined)
        appendMark(mark, entry.obj, entry.mcids);
      else {
        let listItem = entry.items.get(mark.item);
        listItem === undefined &&
          ((listItem = {
            li: callback(),
            body: callback(),
            mcids: [],
          }),
          entry.items.set(mark.item, listItem));
        appendMark(mark, listItem.body, listItem.mcids);
      }
    }
    visitBlocksThrough((page.blocks?.length ?? 0) - 1);
    for (let mark of structurePages[pageIndex]!.marks) {
      blockEntries.get(mark.block!)!.mcids.push(mark.mcid);
      mcidObjects[mark.mcid] = blockEntries.get(mark.block!)!.obj;
    }
    for (let [blockIndex, blockEntry] of blockEntries) {
      let blockRole = blockRoles[pageIndex]![blockIndex];
      if (blockRole === "Figure") {
        let block = page.blocks![blockIndex]!,
          blockBox = clipPdfBlockBox(
            block as unknown as PdfFigureBlock,
            page.widthPt,
            page.heightPt,
          )!,
          altText =
            typeof block.alt == "string"
              ? truncatePdfText(
                  block.alt,
                  maxFigureAltLength,
                ).trim()
              : "",
          altAttribute =
            altText !== ""
              ? " /Alt " + pdfStringOperand(altText)
              : "";
        entries.set(
          blockEntry.obj,
          formatStructureElement(
            "Figure",
            blockParentObjects.get(blockIndex) ?? pageParentObject,
            pageIndex,
            formatChildren(blockEntry.mcids),
            altAttribute +
              " /A << /O /Layout /BBox [" +
              [blockBox.x0, blockBox.y0, blockBox.x1, blockBox.y1]
                .map(formatPdfNumber)
                .join(" ") +
              "] /Placement /Block >>",
          ),
        );
        continue;
      }
      if (blockRole === "Table") {
        let { cols: columnCount } = page.blocks![blockIndex]!,
          headerRowCount = page.blocks![blockIndex]!.headerRows ?? 0,
          table = blockEntry.table!;
        entries.set(
          blockEntry.obj,
          formatStructureElement(
            "Table",
            pageParentObject,
            pageIndex,
            "[" + table.rows.map(formatObjectReference).join(" ") + "]",
          ),
        );
        table.rows.forEach(
          (row: number, rowIndex: number) => {
            entries.set(
              row,
              formatStructureElement(
                "TR",
                blockEntry.obj,
                pageIndex,
                "[" +
                  table.cells
                    .slice(rowIndex * columnCount!, (rowIndex + 1) * columnCount!)
                    .map(formatObjectReference)
                    .join(" ") +
                  "]",
              ),
            );
            for (let columnIndex = 0; columnIndex < columnCount!; columnIndex++) {
              let cellIndex = rowIndex * columnCount! + columnIndex,
                cellAttribute =
                  rowIndex < headerRowCount
                    ? " /A << /O /Table /Scope /Column >>"
                    : "",
                cellMcids = table.mcids[cellIndex]!;
              entries.set(
                table.cells[cellIndex]!,
                cellMcids.length === 0
                  ? "<< /Type /StructElem /S /" +
                      (rowIndex < headerRowCount ? "TH" : "TD") +
                      " /P " +
                      formatObjectReference(row) +
                      " /Pg " +
                      formatObjectReference(pageObjectFor(pageIndex)) +
                      cellAttribute +
                      " >>"
                  : formatStructureElement(
                      rowIndex < headerRowCount ? "TH" : "TD",
                      row,
                      pageIndex,
                      formatChildren(cellMcids),
                      cellAttribute,
                    ),
              );
            }
          },
        );
        continue;
      }
      if (blockRole !== "L") {
        entries.set(
          blockEntry.obj,
          formatStructureElement(blockRole!, pageParentObject, pageIndex, formatChildren(blockEntry.mcids)),
        );
        continue;
      }
      let numbering = page.blocks![blockIndex]!.numbering,
        listNumberingAttribute =
          numbering == null
            ? ""
            : " /A << /O /List /ListNumbering /" + numbering + " >>";
      entries.set(
        blockEntry.obj,
        formatStructureElement(
          "L",
          pageParentObject,
          pageIndex,
          "[" +
            [...blockEntry.items.values()]
              .map((listItem: StructureListItem): string => formatObjectReference(listItem.li))
              .join(" ") +
            "]",
          listNumberingAttribute,
        ),
      );
      for (let listItemEntry of blockEntry.items.values()) {
        entries.set(
          listItemEntry.li,
          formatStructureElement(
            "LI",
            blockEntry.obj,
            pageIndex,
            "[" + formatObjectReference(listItemEntry.body) + "]",
          ),
        );
        entries.set(
          listItemEntry.body,
          formatStructureElement("LBody", listItemEntry.li, pageIndex, formatChildren(listItemEntry.mcids)),
        );
      }
    }
    let annotationObjects = new Map<number, string[]>();
    annotationsByPage[pageIndex]!.forEach(
      (annotation: number, annotationIndex: number) => {
        let annotationObject =
            "<< /Type /OBJR /Obj " +
            formatObjectReference(annotation) +
            " /Pg " +
            formatObjectReference(pageObjectFor(pageIndex)) +
            " >>",
          linkTarget = linkTargets[pageIndex]![annotationIndex],
          linkObject =
            linkTarget === undefined ? undefined : linkEntries.get(linkTarget)?.obj;
        linkObject !== undefined
          ? annotationObjects.set(linkObject, [...(annotationObjects.get(linkObject) ?? []), annotationObject])
          : ((linkObject = callback()),
            pageChildren.push(linkObject),
            entries.set(linkObject, formatStructureElement("Link", pageParentObject, pageIndex, annotationObject)));
        objectReferences.push(
          String(items.length + objectReferences.length) + " " + formatObjectReference(linkObject!),
        );
      },
    );
    for (let linkNode of linkNodes)
      entries.set(
        linkNode.obj,
        formatStructureElement(
          "Link",
          linkNode.parent,
          pageIndex,
          formatChildren([...linkNode.kids, ...(annotationObjects.get(linkNode.obj) ?? [])]),
        ),
      );
    entries.set(
      pageParentObject,
      pageChildren.length === 0
        ? "<< /Type /StructElem /S /Sect /P " +
            formatObjectReference(catalogObject) +
            " /Pg " +
            formatObjectReference(pageObjectFor(pageIndex)) +
            " >>"
        : formatStructureElement(
            "Sect",
            catalogObject,
            pageIndex,
            "[" + pageChildren.map(formatObjectReference).join(" ") + "]",
          ),
    );
    numberTreeEntries.push(
      String(pageIndex) + " [" + mcidObjects.map(formatObjectReference).join(" ") + "]",
    );
  });
  let objectArray: string[] = [];
  objectArray[rootObject - firstObjectNumber] =
    "<< /Type /StructTreeRoot /K " +
    formatObjectReference(catalogObject) +
    " /ParentTree " +
    formatObjectReference(parentTreeObject) +
    " /ParentTreeNextKey " +
    String(items.length + objectReferences.length) +
    " >>";
  objectArray[parentTreeObject - firstObjectNumber] =
    "<< /Nums [" + [...numberTreeEntries, ...objectReferences].join(" ") + "] >>";
  objectArray[catalogObject - firstObjectNumber] =
    "<< /Type /StructElem /S /Document /P " +
    formatObjectReference(rootObject) +
    " /K [" +
    pageParents.map(formatObjectReference).join(" ") +
    "] >>";
  for (let [objectNumber, objectValue] of entries)
    objectArray[objectNumber - firstObjectNumber] = objectValue;
  return {
    rootObj: rootObject,
    nextObj: nextObjectNumber,
    bodies: objectArray,
  };
}
