import { buildCaptureTemplate } from "../../scripts/page-capture";
import { captureAnimationStates, captureAnimationStyles } from "./animation-snapshot";
import { collectCssImageUrls, prepareWebGlCanvasCapture, replaceCssImageUrls, sanitizeXmlCharacters } from "./capture-assets";
import { calculateFlowTail } from "./capture-flow";
import { collectUsedFontFaces, resolveCaptureFonts } from "./capture-fonts";
import { inspectCaptureLayout } from "./capture-layout";
import { computePaginationCuts } from "./capture-pagination";
import { captureSelectionSvg } from "./capture-selection";
import { captureElementStyle } from "./capture-style";
import { captureReadableText } from "./capture-text";
import { captureDomSnapshot } from "./dom-snapshot";

/** 单边最大像素。 */
export const maxCaptureEdge = 12e3;
/** 总像素上限。 */
export const maxCapturePixels = 12e7;
/** 注入预览页的截图脚本模板，由各捕获函数的源码拼成；执行时再替换其中的占位参数。 */
export const imageCaptureRuntimeScript: string = buildCaptureTemplate({
  resolveSelectionRoot: captureSelectionSvg.toString(),
  maxCaptureSide: maxCaptureEdge,
  maxCapturePixels: maxCapturePixels,
  collectFontFaceRules: resolveCaptureFonts.toString(),
  warnUnembeddedFonts: collectUsedFontFaces.toString(),
  collectBackgroundUrls: collectCssImageUrls.toString(),
  replaceBackgroundUrls: replaceCssImageUrls.toString(),
  makeCloneStyled: captureElementStyle.toString(),
  prepareWebGlCapture: prepareWebGlCanvasCapture.toString(),
  settleFrozenAnimations: captureAnimationStates.toString(),
  freezeAnimations: captureAnimationStyles.toString(),
  measureTextOriginOffset: calculateFlowTail.toString(),
  collectLinks: captureDomSnapshot.toString(),
  collectTextLayer: captureReadableText.toString(),
  countHiddenContent: inspectCaptureLayout.toString(),
  sanitizeXmlCharacters: sanitizeXmlCharacters.toString(),
  computePaginationCuts: computePaginationCuts.toString(),
});
