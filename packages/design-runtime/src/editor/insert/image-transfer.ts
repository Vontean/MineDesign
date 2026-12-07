/** Restored application module; prepare first, initialize in original order. */
import type { MediaDropContext } from "../../contracts/session-editor";
import { afterNextPaint, createDropGhost, isSvgFile, markDropPerformance } from "../../canvas/working-state";
import { canDecodeRasterImage } from "../clipboard/image-validation";
import { createElementEditId } from "../geometry/snapping";
import { DcTplAttribute } from "../html/authoring";
import { StyleValue } from "./file-drops";

/** 拖放占位图从 createDropGhost 得到的操作集合。 */
interface DropGhost {
  replaced(): void;
  cancel(): void;
  landed(): void;
  move(x?: number, y?: number): void;
  place(rect?: { x: number; y: number; w: number; h: number }): void;
}

/** patchInsertedImages 需要的最少模型能力。 */
interface InsertedImageModel {
  elementsByAttr(attributeName: string, attributeValue: string): Element[];
  setStyleProperty?(tid: number, property: string, propertyValue: string | null | undefined): boolean;
  setAttribute(tid: number, attributeName: string, attributeValue: string | null | undefined): boolean;
}

const InsertImageTransferLimit: number = 12;
function receiveFileDrops(
  files: File[],
  ghostFile: string,
  dropPoint: { x: number; y: number } | null,
): MediaDropContext {
  markDropPerformance("received");
  let ghosts: DropGhost[] =
      dropPoint == null
        ? []
        : files.map(
            (file: File, index: number): DropGhost =>
              createDropGhost({
                file: ghostFile,
                page: null,
                x: Math.round(dropPoint.x - 160) + index * 24,
                y: Math.round(dropPoint.y - 100) + index * 24,
                w: 320,
                h: 200,
              }),
          ),
    hasLanded: boolean = false,
    paintReady: Promise<unknown> =
      ghosts.length > 0 ? afterNextPaint() : Promise.resolve();
  return {
    marks: files.map(
      (file: File, index: number): string =>
        createElementEditId(index),
    ),
    sized: files.map(
      (file: File): Promise<boolean> =>
        isSvgFile(file)
          ? Promise.resolve(false)
          : paintReady.then(
              (): Promise<boolean> => canDecodeRasterImage(file),
            ),
    ),
    place: (index: number, placement: { x: number; y: number; w: number; h: number }): void =>
      ghosts[index]?.place(placement),
    landed: (): void => {
      hasLanded = true;
      for (let ghost of ghosts) ghost.landed();
    },
    end: (): void => {
      for (let ghost of ghosts.splice(0)) hasLanded || ghost.cancel();
    },
  };
}
function rememberImageInsert(insertRecords: unknown, insertRecord: Record<string, unknown>): void {
  // 运行时保证：调用方用 useRef([]) 持有插入记录数组（session 侧注解更宽）。
  (insertRecords as Record<string, unknown>[]).push(insertRecord);
  // 运行时保证：同一个插入记录数组，长度与截断都在其上操作。
  (insertRecords as Record<string, unknown>[]).length > InsertImageTransferLimit &&
    (insertRecords as Record<string, unknown>[]).splice(0, (insertRecords as Record<string, unknown>[]).length - InsertImageTransferLimit);
}
function patchInsertedImages(
  insertedImages: unknown,
  imageName: string,
  documentEditor: InsertedImageModel,
): boolean {
  let hasPatched: boolean = false;
  // 运行时保证：插入记录由 rememberImageInsert 收集，元素是上传回调写入的记录对象。
  for (let insertedImage of insertedImages as Record<string, unknown>[])
    if (insertedImage.name === imageName)
      for (let element of documentEditor.elementsByAttr(
        "src",
        // 运行时保证：记录里的 src 是上传回调写入的字符串地址。
        insertedImage.src as string,
      )) {
        let editId: number = parseInt(
          element.getAttribute(DcTplAttribute) ?? "-1",
          10,
        );
        if (!(editId < 0)) {
          // 运行时保证：记录里的 attrs 是插图回调写入的属性表，值为字符串或 null。
          for (let [attrName, attrValue] of Object.entries(insertedImage.attrs as Record<string, string | null>))
            attrName.startsWith(StyleValue)
              ? documentEditor.setStyleProperty?.(
                  editId,
                  attrName.slice(StyleValue.length),
                  attrValue,
                )
              : documentEditor.setAttribute(editId, attrName, attrValue);
          hasPatched = true;
        }
      }
  return hasPatched;
}
function droppedImageWidth(
  image: { width: number; height: number },
  containerWidth: number,
  containerHeight: number,
): number {
  let widthLimit: number = Math.round(containerWidth * 0.45),
    heightLimitedWidth: number = Math.round(
      containerHeight * 0.5 * (image.width / Math.max(1, image.height)),
    );
  return Math.max(1, Math.min(image.width, widthLimit, heightLimitedWidth));
}
function clampDroppedImagePosition(
  left: number,
  top: number,
  width: number,
  height: number,
  containerWidth: number,
  containerHeight: number,
): { left: number; top: number } {
  return {
    left: Math.min(
      Math.max(Math.round(left), 0),
      Math.max(0, Math.round(containerWidth - width)),
    ),
    top: Math.min(
      Math.max(Math.round(top), 0),
      Math.max(0, Math.round(containerHeight - height)),
    ),
  };
}
export {
  clampDroppedImagePosition,
  droppedImageWidth,
  InsertImageTransferLimit,
  patchInsertedImages,
  receiveFileDrops,
  rememberImageInsert,
};
