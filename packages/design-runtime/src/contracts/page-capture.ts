import type { CaptureSelectionResult } from "../editor/capture/capture-selection";
import type { CapturedFontFace } from "../editor/capture/capture-fonts";
import type { CaptureLayoutReport } from "../editor/capture/capture-layout";
import type { DomSnapshot, DomSnapshotLink, DomSnapshotOptions } from "../editor/capture/dom-snapshot";
import type { FigureSegment, ReadableText, ReadableTextSegment, TextRun } from "../editor/capture/capture-text";
import type { CssImageUrl, EmbeddedCssImageUrl } from "./export";
import type { VerticalInterval } from "./geometry";

export interface PageCaptureOptions {
  layout: { zoom: number; dpr: number };
  viewport: boolean | number;
  selection: boolean | number;
  frame: { w: number; h: number; full?: boolean } | null;
  pages: { h: number; max: number; m?: number; from?: number; n?: number; tops?: number[] } | null;
  selectionRoot: string;
  crop: boolean | number;
  matte: string;
  scale: number;
  maxDimension: number;
  selectionBackground: string;
  selectionVisibleOnly: boolean | number;
  settleFrozen: boolean | number;
  freeze: boolean | number;
  textLayer: boolean | number;
  overlay: string;
  format: string;
  quality: number;
  byteCap: number;
}
export interface PageCaptureHelpers {
  resolveSelectionRoot: (element: ParentNode, selector?: string, selectionSize?: { w: number; h: number } | null, scrollContainer?: boolean | null) => CaptureSelectionResult;
  maxCaptureSide: number;
  maxCapturePixels: number;
  collectFontFaceRules: (document: Document, platform: Window, warnings: string[]) => Promise<CapturedFontFace[]>;
  warnUnembeddedFonts: (document: Document, items: readonly CapturedFontFace[], warnings: string[]) => void;
  collectBackgroundUrls: (cssText?: string) => CssImageUrl[];
  replaceBackgroundUrls: (cssText: string, items: readonly Pick<EmbeddedCssImageUrl, "full" | "d">[]) => string;
  makeCloneStyled: (doc: Document, getComputedStyle: (element: Element, pseudo?: string | null) => CSSStyleDeclaration, rootContext: unknown, styleOutput: string[], extraOutput?: string[] | null, detailElement?: Element | null, deviceScale?: number) => (sourceNode: Node) => Node;
  prepareWebGlCapture: (doc: Document, scheduler: { requestAnimationFrame: (callback: () => void) => unknown; setTimeout: (callback: () => void, delay: number) => unknown }) => Promise<() => void>;
  settleFrozenAnimations: (documentRoot?: Document | null) => () => void;
  freezeAnimations: (documentRoot?: Document | null) => () => void;
  measureTextOriginOffset: (document: Document, getComputedStyle: (element: Element) => CSSStyleDeclaration, flowRoot: Element) => number;
  collectLinks: (getComputedStyle: (element: Element) => CSSStyleDeclaration, rootElement: Element, viewportWidth?: number, viewportHeight?: number, options?: DomSnapshotOptions) => DomSnapshot;
  collectTextLayer: (document: Document, getComputedStyle: (element: Element) => CSSStyleDeclaration, root: Element, maxTextHeight: number, maxTextWidth?: number, maxLineHeight?: number, textRuns?: readonly TextRun[] | null, baselineOffset?: number, textCache?: Map<Node, string> | Map<Element, number>) => ReadableText;
  countHiddenContent: (document: Document, getComputedStyle: (element: Element) => CSSStyleDeclaration, root: Element, artboardHeight: number, timeoutMs?: number) => CaptureLayoutReport;
  sanitizeXmlCharacters: (xmlText: string) => string;
  computePaginationCuts: (intervals: readonly VerticalInterval[], contentHeight: number, pageHeight: number, maxPages: number, overlap?: number) => number[];
}
export interface PageCaptureHelperSources {
  resolveSelectionRoot: string | PageCaptureHelpers["resolveSelectionRoot"];
  maxCaptureSide: number;
  maxCapturePixels: number;
  collectFontFaceRules: string | PageCaptureHelpers["collectFontFaceRules"];
  warnUnembeddedFonts: string | PageCaptureHelpers["warnUnembeddedFonts"];
  collectBackgroundUrls: string | PageCaptureHelpers["collectBackgroundUrls"];
  replaceBackgroundUrls: string | PageCaptureHelpers["replaceBackgroundUrls"];
  makeCloneStyled: string | PageCaptureHelpers["makeCloneStyled"];
  prepareWebGlCapture: string | PageCaptureHelpers["prepareWebGlCapture"];
  settleFrozenAnimations: string | PageCaptureHelpers["settleFrozenAnimations"];
  freezeAnimations: string | PageCaptureHelpers["freezeAnimations"];
  measureTextOriginOffset: string | PageCaptureHelpers["measureTextOriginOffset"];
  collectLinks: string | PageCaptureHelpers["collectLinks"];
  collectTextLayer: string | PageCaptureHelpers["collectTextLayer"];
  countHiddenContent: string | PageCaptureHelpers["countHiddenContent"];
  sanitizeXmlCharacters: string | PageCaptureHelpers["sanitizeXmlCharacters"];
  computePaginationCuts: string | PageCaptureHelpers["computePaginationCuts"];
}
export interface PageCaptureResult {
  e?: string;
  l?: DomSnapshotLink[] | null;
  u?: string;
  pg?: string[];
  pt?: number[];
  pc?: number[];
  po?: number;
  pm?: number;
  hc?: CaptureLayoutReport | null;
  w?: string[];
  cw?: number;
  ch?: number;
  lw?: number;
  lh?: number;
  t?: ReadableTextSegment[] | null;
  tt?: boolean;
  tb?: (string | FigureSegment)[] | null;
  lg?: string | null;
}
