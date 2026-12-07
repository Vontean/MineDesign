/** Restored application module; prepare first, initialize in original order. */
import { previewImageFile } from "../../canvas/working-state";
import { DcTplAttribute } from "../html/authoring";
import { insertUploadedFiles, StyleValue } from "../insert/file-drops";
import { MediaObjectCropTest } from "./object-crop";

/** 替换图片时读取的元素样式与属性模型能力。 */
interface ImageElementModel {
  inlineStyleValue(tid: number, property: string): string | null | undefined;
  element(tid: number): Element | null | undefined;
  setStyleProperty(tid: number, property: string, value: string | null): void;
  setAttribute(tid: number, name: string, value: string | null): void;
  elementsByAttr(name: string, value: string): Array<Element | null | undefined>;
}

/** 上传完成后的相对名与可插入 src。 */
interface UploadedImageFile {
  relName: string;
  src: string;
}

/** 预览结果：地址与解码后的像素尺寸。 */
interface ImagePreview {
  url: string;
  width: number;
  height: number;
}

/** 元素当前的宽高属性与内联样式，以及是否处于固定宽高状态。 */
interface ImageElementSizing {
  pin: boolean;
  old: {
    width: string | null;
    height: string | null;
    styleWidth: string | null;
    styleHeight: string | null;
    styleAspectRatio: string | null;
  };
}

interface ReplaceSelectedImageParams {
  file: File;
  el: Element;
  getModel(): ImageElementModel;
  upload(file: File): Promise<UploadedImageFile>;
  pushUndo(): void;
  afterPatch(): void;
  recordSettled(settled: { src: string; attrs: Record<string, string | null> }): void;
  isCurrent?(): boolean;
  preview?(file: File): Promise<ImagePreview | null>;
}

function imageElementSizing(
  model: ImageElementModel,
  tid: number,
  element: Element,
): ImageElementSizing {
  let widthAttribute = element.getAttribute("width"),
    heightAttribute = element.getAttribute("height"),
    styleWidth = model.inlineStyleValue(tid, "width") || null,
    styleHeight = model.inlineStyleValue(tid, "height") || null,
    styleAspectRatio = model.inlineStyleValue(tid, "aspect-ratio") || null,
    isExplicit = (cssValue?: string | null): boolean =>
      cssValue != null && cssValue !== "auto";
  return {
    pin:
      (!!widthAttribute &&
        !!heightAttribute &&
        styleWidth === `${widthAttribute}px` &&
        styleAspectRatio === `${widthAttribute} / ${heightAttribute}` &&
        !isExplicit(styleHeight)) ||
      (!widthAttribute &&
        !heightAttribute &&
        !isExplicit(styleWidth) &&
        !isExplicit(styleHeight) &&
        !isExplicit(styleAspectRatio)),
    old: {
      width: widthAttribute,
      height: heightAttribute,
      styleWidth: styleWidth,
      styleHeight: styleHeight,
      styleAspectRatio: styleAspectRatio,
    },
  };
}
async function replaceSelectedImage(params: ReplaceSelectedImageParams): Promise<{
  failed: boolean;
  relName: string | null;
  src: string | null;
  applied: boolean;
}> {
  let {
      file: file,
      el: targetEl,
      getModel: getModel,
      upload: upload,
      pushUndo: pushUndo,
      afterPatch: afterPatch,
      recordSettled: recordSettled,
    } = params,
    isCurrent: () => boolean = params.isCurrent ?? ((): boolean => true),
    previewFile: (file: File) => Promise<ImagePreview | null> = params.preview ?? previewImageFile,
    tid = parseInt(
      targetEl.getAttribute(DcTplAttribute) ?? "-1",
      10,
    ),
    srcAttribute = targetEl.getAttribute("src"),
    altAttribute = targetEl.getAttribute("alt"),
    sizing = imageElementSizing(getModel(), tid, targetEl),
    revertAttributes: Record<string, string | null> = {
      width: sizing.old.width,
      height: sizing.old.height,
      ...(sizing.pin
        ? {
            [`${StyleValue}width`]: sizing.old.styleWidth,
            [`${StyleValue}height`]: sizing.old.styleHeight,
            [`${StyleValue}aspect-ratio`]:
              sizing.old.styleAspectRatio,
          }
        : {}),
    },
    hasPushedUndo = false,
    savedObjectStyles: [string, string | null][] | null = null,
    relName: string | null = null,
    uploadedSrc: string | null = null,
    withoutGeneratedAlt = (attrs: Record<string, string | null>): Record<string, string | null> => {
      if (!("alt" in attrs) || altAttribute == null) return attrs;
      let { alt: omittedAlt, ...restAttrs } = attrs;
      return restAttrs;
    },
    isApplied = false;
  return {
    failed:
      (await insertUploadedFiles({
        files: [file],
        targets: [targetEl],
        upload: async (uploadFile: File): Promise<UploadedImageFile> => {
          let uploaded = await upload(uploadFile);
          relName = uploaded.relName;
          uploadedSrc = uploaded.src;
          return uploaded;
        },
        preview: previewFile,
        patch: (element: Element, attrs: Record<string, string | null>): boolean => {
          if (!isCurrent()) return true;
          let model = getModel(),
            elementTid = parseInt(
              element.getAttribute(DcTplAttribute) ?? "-1",
              10,
            );
          if (elementTid < 0 || model.element(elementTid) !== element)
            return false;
          let attrsToApply = withoutGeneratedAlt(attrs),
            changes = Object.entries(attrsToApply).filter(
              ([key, expected]): boolean =>
                key.startsWith(StyleValue)
                  ? (model.inlineStyleValue(
                      elementTid,
                      key.slice(StyleValue.length),
                    ) || null) !== expected
                  : element.getAttribute(key) !== expected,
            );
          if (changes.length === 0) return true;
          hasPushedUndo || (pushUndo(), (hasPushedUndo = true));
          for (let [key, newValue] of changes)
            key.startsWith(StyleValue)
              ? model.setStyleProperty(
                  elementTid,
                  key.slice(StyleValue.length),
                  newValue,
                )
              : model.setAttribute(elementTid, key, newValue);
          let srcChange = changes.find(
            ([key]): boolean => key === "src",
          );
          if (srcChange && (srcChange[1] ?? "") === (srcAttribute ?? "")) {
            for (let [property, propertyValue] of (savedObjectStyles ?? []))
              model.setStyleProperty(elementTid, property, propertyValue);
            savedObjectStyles = null;
          } else if (
            srcChange &&
            savedObjectStyles === null &&
            ((savedObjectStyles = [
              "object-fit",
              "object-view-box",
              "object-position",
            ].map(
              (property: string): [string, string | null] => [
                property,
                model.inlineStyleValue(elementTid, property) || null,
              ],
            )),
            MediaObjectCropTest(
              (property: string): string | null | undefined =>
                model.inlineStyleValue(elementTid, property),
            ))
          )
            for (let property of [
              "object-view-box",
              "object-position",
            ])
              model.setStyleProperty(elementTid, property, null);
          uploadedSrc != null && attrs.src === uploadedSrc && (isApplied = true);
          afterPatch();
          return true;
        },
        relocate: (src: string): Element | null =>
          getModel().elementsByAttr("src", src)[0] ?? null,
        readSrc: (element: Element): string | null => element.getAttribute("src"),
        onSettled: (src: string, attrs: Record<string, string | null>): void =>
          recordSettled({
            src: src,
            attrs: withoutGeneratedAlt(attrs),
          }),
        previewAttrs: (size: ImagePreview): Record<string, string> =>
          sizing.pin
            ? {
                width: String(size.width),
                height: String(size.height),
                [`${StyleValue}width`]: `${size.width}px`,
                [`${StyleValue}height`]: "auto",
                [`${StyleValue}aspect-ratio`]: `${size.width} / ${size.height}`,
              }
            : {},
        revertAttrs: revertAttributes,
        yieldCleanupAttrs: sizing.pin
          ? {
              width: null,
              height: null,
              [`${StyleValue}width`]: null,
              [`${StyleValue}height`]: null,
              [`${StyleValue}aspect-ratio`]: null,
            }
          : {},
        placeholderSrc: srcAttribute ?? "",
        swapOverPlaceholder: false,
      })) > 0,
    relName: relName,
    src: uploadedSrc,
    applied: isApplied,
  };
}
export {
  imageElementSizing,
  replaceSelectedImage,
};
