/** Restored application module; prepare first, initialize in original order. */
import { DcTplAttribute } from "../editor/html/authoring";
import { parseAnnotationVideoUrl as asBlobAssetUrl } from "../platform/file-content";

/** 视频元素查找用到的模板模型能力。 */
interface VideoSourceModel {
  element(tid: number): Element | null;
  elementsByAttr(attributeName: string, attributeValue: string): Element[];
}
var textExtractionExcludedTags: Set<string>;
var artboardTextSnapshotLimit: number;
var videoElementsWithSource: (model: VideoSourceModel, videoSrc: string) => Element[];
function extractVisibleElementText(
  element: Element,
  { enough: maxTextLength = 600, visits: maxVisits = 1 / 0 }: { enough?: number; visits?: number } = {},
): string {
  let text: string = "",
    index: number = 0,
    callback: (node: Node) => void = (node: Node): void => {
      if (!(text.length >= maxTextLength || index >= maxVisits)) {
        index += 1;
        // nodeType 3 即文本节点，此时节点是 CharacterData；1 即元素节点。
        if (node.nodeType === 3) text += (node as CharacterData).data;
        else if (
          node.nodeType === 1 &&
          !textExtractionExcludedTags.has(
            (node as Element).tagName.toLowerCase().replace(/^sc-raw-/, ""),
          )
        )
          for (let childNode of node.childNodes) callback(childNode);
      }
    };
  callback(element);
  return text;
}
/** 视频元素的稳定标识：源地址与它在同源视频中的序号。 */
interface VideoElementIdentity {
  src: string;
  nth: number;
  of: number;
}
function createVideoElementIdentity(
  model: VideoSourceModel,
  templateId: number,
): VideoElementIdentity | null {
  let videoElement = model.element(templateId),
    videoSrc: string | null =
      videoElement?.tagName.toLowerCase() === "video"
        ? videoElement.getAttribute("src")
        : null;
  if (!videoElement || !videoSrc) return null;
  let sameSrcVideos = videoElementsWithSource(model, videoSrc),
    videoIndex: number = sameSrcVideos.indexOf(videoElement);
  return videoIndex < 0
    ? null
    : {
        src: videoSrc,
        nth: videoIndex,
        of: sameSrcVideos.length,
      };
}
function resolveVideoElementIdentity(
  model: VideoSourceModel,
  identity: VideoElementIdentity,
): number | "gone" | "unsure" {
  let sameSrcVideos = videoElementsWithSource(model, identity.src);
  if (sameSrcVideos.length === 0) return "gone";
  if (sameSrcVideos.length !== identity.of) return "unsure";
  let templateId: number = Number.parseInt(
    sameSrcVideos[identity.nth]?.getAttribute(DcTplAttribute) ?? "",
    10,
  );
  return Number.isInteger(templateId) ? templateId : "gone";
}
/** 替换视频时必须有的尺寸字段。 */
interface VideoDimensions {
  src: string;
  width: number;
  height: number;
}
function isValidVideoDimensions(video: VideoDimensions): boolean {
  let callback: (dimension: number) => boolean = (dimension: number): boolean =>
    Number.isInteger(dimension) && dimension > 0 && dimension <= 16384;
  return (
    asBlobAssetUrl(video.src) !== null &&
    callback(video.width) &&
    callback(video.height)
  );
}
export {
  artboardTextSnapshotLimit,
  createVideoElementIdentity,
  extractVisibleElementText,
  isValidVideoDimensions,
  resolveVideoElementIdentity,
  textExtractionExcludedTags,
  videoElementsWithSource,
};
export function installCanvasContentSnapshots(): () => void {
  return () => {
    textExtractionExcludedTags = new Set([
      "style",
      "script",
      "link",
      "meta",
      "template",
      "sc-helmet",
      "helmet",
    ]);
    artboardTextSnapshotLimit = 1e3;
    videoElementsWithSource = (model: VideoSourceModel, videoSrc: string): Element[] =>
      model
        .elementsByAttr("src", videoSrc)
        .filter(
          (element: Element): boolean =>
            element.tagName.toLowerCase() === "video",
        );
  };
}
