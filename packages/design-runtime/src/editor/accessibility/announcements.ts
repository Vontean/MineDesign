import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { ElementSelectionEntry } from "../selection/canvas-selection";
import { cssVariableName } from "../../canvas/working-state";
import { normalizeCssColor } from "../../design-system/type-declarations";
import { summarizeContrastResults } from "../color/contrast-ui";
import { evaluateColorContrast, parseRgbaColor } from "../color/contrast";
import { getPropertySpecification } from "../inspector/property-schema";
import { isApplePlatform } from "../keyboard/shortcuts";
import { isEmptyCanvasSelection } from "../selection/canvas-selection";
import { isShapeAnnotation } from "../../platform/file-content";


/** 大纲里的一个节点；announcements 只读取展示字段。 */
interface OutlineNode {
  tid: number;
  label: string;
  detail?: string;
  hidden?: boolean;
  children: OutlineNode[];
}

/** findOutlineLocation 的结果：节点及其在兄弟里的位置。 */
interface OutlineLocation {
  node: OutlineNode;
  level: number;
  index: number;
  siblings: OutlineNode[];
  parent: OutlineNode | null;
}

/** 选区视图：元素带可选的 text/part 标记。 */
interface CanvasSelectionView {
  readonly artboards: ReadonlySet<string>;
  readonly notes: ReadonlySet<string>;
  readonly elements: ReadonlyMap<string, ElementSelectionEntry & { part?: string }>;
  readonly primary: string | null;
}

/** 一条属性改动。 */
interface PropertyEditView {
  prop: string;
  value?: string | null;
}

/** 设计变量条目。 */
interface ColorTokenView {
  name: string;
  value: string;
}

const AccessibilityAnnouncementsLabel = (): string => uiMessage("inspector.announcements.backgroundColor");
var AccessibilityAnnouncementsUndoRedoConfig: Record<string, string>;
const NothingChangedThatStepNoLongerMessage = (): string => uiMessage("inspector.announcements.nothingChangedThatStepNo");
const undoRedoPastTense = {
  undo: "Undone",
  redo: "Redone",
};
const NothingSelectedMessage = (): string => uiMessage("inspector.announcements.nothingSelected");
const copiedAsPngMessage = (): string => uiMessage("inspector.announcements.copiedAsAPNG");
const copiedAsSvgMessage = (): string => uiMessage("inspector.announcements.copiedAsAnSVG");
const conversionFailedMessage = (): string => uiMessage("inspector.announcements.theConversionFailedTryAgain");
const exportStillRunningMessage = (): string => uiMessage("inspector.announcements.anotherExportIsStillRunning");
const ItsPictureCouldnTBeMadeTryMessage = (): string => uiMessage("inspector.announcements.itsPictureCouldnTBe");
const notSelectedAnywhereMessage = (): string => uiMessage("inspector.announcements.itIsnTSelectedAny");
const noWidthOrHeightMessage = (): string => uiMessage("inspector.announcements.itHasNoWidthOr");
const ItsPageHasNothingToDrawMessage = (): string => uiMessage("inspector.announcements.itsPageHasNothingTo");
const previewStoppedReloadMessage = (): string => uiMessage("inspector.announcements.itsPreviewIsStoppedReload");
const notVisibleMessage = (): string => uiMessage("inspector.announcements.itIsnTVisibleTo");
const pasteHereMessage = (): string => uiMessage("inspector.announcements.pasteHerePlacesOneCopied");
const noteSelectedMessage = (): string => uiMessage("inspector.announcements.noteSelected");
const shapeSelectedMessage = (): string => uiMessage("inspector.announcements.shapeSelected");
const pictureSelectedMessage = (): string => uiMessage("inspector.announcements.pictureSelected");
const videoSelectedMessage = (): string => uiMessage("inspector.announcements.videoSelected");
const AccessibilityAnnouncementsLimit = 40;
const PressReturnToGoIntoThisMessage = (): string => uiMessage("inspector.announcements.pressReturnToGoInto");
const ThisIsTheFirstArtboardMessage = (): string => uiMessage("inspector.announcements.thisIsTheFirstArtboard");
const ThisIsTheLastArtboardMessage = (): string => uiMessage("inspector.announcements.thisIsTheLastArtboard");
const ThisIsTheOnlyArtboardMessage = (): string => uiMessage("inspector.announcements.thisIsTheOnlyArtboard");
var AccessibilityAnnouncementsResolvedValue: string;
const layerNavigationHintMessage = (): string => uiMessage("inspector.announcements.tabNextReturnDeeperEscape");
const AccessibilityAnnouncementsConstant = 120;
const NoLayersInsideThisOneMessage = (): string => uiMessage("inspector.announcements.noLayersInsideThisOne");
const editingTextHintMessage = (): string => uiMessage("inspector.announcements.editingTextEscapeOrTab");
const textUpdatedMessage = (): string => uiMessage("inspector.announcements.textUpdated");
const DeletedValue = "Deleted";
const CutValue = "Cut";
const noteDeletedMessage = (): string => uiMessage("inspector.announcements.noteDeleted");
const shapeDeletedMessage = (): string => uiMessage("inspector.announcements.shapeDeleted");
const pictureDeletedMessage = (): string => uiMessage("inspector.announcements.pictureDeleted");
const videoDeletedMessage = (): string => uiMessage("inspector.announcements.videoDeleted");
const linkRemovedMessage = (): string => uiMessage("inspector.announcements.linkRemoved");
const emptyTextBoxRemovedMessage = (): string => uiMessage("inspector.announcements.emptyTextBoxRemoved");
var AccessibilityAnnouncementsHrefSrcAltConfig: Record<string, string>;
const AccessibilityAnnouncementsPattern = /^-?\d+(\.\d+)?\s?(px|%|em|rem|pt|vw|vh|ch|deg|ms|s|fr)?$/;
var AccessibilityAnnouncementsPaddingMarginConfig: Record<string, string | undefined>;
var AccessibilityAnnouncementsUnexpectedUnexpectedUnexpectedConfig: Record<string, string>;
const commentModePausedMessage = (): string => uiMessage("inspector.announcements.commentModePaused");
// 画板数量的完整短语；单复数由语言决定
const AccessibilityAnnouncementsHandler = (count: number): string =>
  count === 1
    ? uiMessage("inspector.announcements.artboardCountOne")
    : uiMessage("inspector.announcements.artboardCountOther", { count: String(count) });
const AccessibilityAnnouncementsReadyUpdatedChangedConfig = {
  ready: (count: number): string =>
    uiMessage("inspector.announcements.designReadyWithCount", { artboards: AccessibilityAnnouncementsHandler(count) }),
  updated: (count: number): string =>
    uiMessage("inspector.announcements.artboardsUpdated", { artboards: AccessibilityAnnouncementsHandler(count) }),
  changed: (count: number): string =>
    count === 0
      ? uiMessage("inspector.announcements.designUpdatedNoArtboards")
      : uiMessage("inspector.announcements.designUpdatedInAll", { artboards: AccessibilityAnnouncementsHandler(count) }),
};
function resolveColorTokenValue(colorReference: string | null | undefined, tokens: unknown): string | undefined {
  // 运行时保证：颜色引用为空时 cssVariableName 返回 null，与原来一致。
  let tokenName = cssVariableName(colorReference as string);
  if (!tokenName) return;
  let visitedNames = new Set<string>();
  for (; !visitedNames.has(tokenName); ) {
    visitedNames.add(tokenName);
    // 运行时保证：调用方传入含 name/value 的设计变量清单。
    let token = (tokens as readonly ColorTokenView[]).find(
      (candidate: ColorTokenView): boolean => candidate.name === tokenName,
    );
    if (!token) return;
    let nextName = cssVariableName(token.value);
    if (!nextName) return token.value;
    tokenName = nextName;
  }
}
function contrastTextRole(fontSizePx: number | null, fontWeight: number | null): "text" | "largeText" {
  return fontSizePx === null
    ? "text"
    : fontSizePx >= 24 || (fontSizePx >= 18.66 && (fontWeight ?? 400) >= 700)
      ? "largeText"
      : "text";
}
function textContrastContext(
  cssColor: string | undefined,
  fontSize: number | null,
  fontWeight: number | null,
): { against: { css: string; label: string }; role: "text" | "largeText" } {
  return {
    against: {
      // 运行时保证：调用方传入解析后的背景色字符串。
      css: cssColor as string,
      label: AccessibilityAnnouncementsLabel(),
    },
    role: contrastTextRole(fontSize, fontWeight),
  };
}
function resolvedContrastColor(colorValue: unknown, tokens: unknown): string {
  // 运行时保证：调用方传入 CSS 颜色字符串，缺失时与原来一样由后续解析兜底。
  let resolvedColor: string = (resolveColorTokenValue(colorValue as string, tokens) ?? colorValue) as string;
  return parseRgbaColor(resolvedColor) !== undefined
    ? resolvedColor
    : normalizeCssColor(resolvedColor);
}
function findOutlineLocation(outline: OutlineNode[], targetTid: number): OutlineLocation {
  let searchLevel = (
    nodes: OutlineNode[],
    level: number,
    parent: OutlineNode | null,
  ): OutlineLocation => {
    for (let index = 0; index < nodes.length; index++) {
      let node = nodes[index];
      if (node.tid === targetTid)
        return {
          node: node,
          level: level,
          index: index,
          siblings: nodes,
          parent: parent,
        };
      let found: OutlineLocation | null = searchLevel(node.children, level + 1, node);
      if (found) return found;
    }
    // 保持原实现：调用方只在找到时取用，未找到与原来一样是 null。
    return null!;
  };
  return searchLevel(outline, 1, null);
}
function adjacentOutlineNode(
  outline: OutlineNode[],
  currentTid: number | null | undefined,
  direction: string,
): OutlineNode | null {
  let currentLocation =
      currentTid == null ? null : findOutlineLocation(outline, currentTid),
    siblings = currentLocation ? currentLocation.siblings : outline;
  if (siblings.length === 0) return null;
  if (direction === "first") return siblings[0];
  if (direction === "last") return siblings[siblings.length - 1];
  if (!currentLocation)
    return direction === "next" ? siblings[0] : siblings[siblings.length - 1];
  let length = siblings.length;
  return siblings[
    (currentLocation.index + (direction === "next" ? 1 : length - 1)) % length
  ];
}
function deepestSingleOutlineNode(nodes: OutlineNode[]): OutlineNode | null {
  let currentNodes = nodes,
    deepestNode = null;
  for (; currentNodes.length > 0 && ((deepestNode = currentNodes[0]), !(currentNodes.length > 1)); )
    currentNodes = deepestNode.children;
  return deepestNode;
}
function firstNestedOutlineNode(node: OutlineNode): OutlineNode | null {
  return node.children.length === 0
    ? null
    : deepestSingleOutlineNode(node.children);
}
function outlineSiblingPosition(location: OutlineLocation): string {
  return String(location.index + 1) + " of " + String(location.siblings.length);
}
function pageUndoFailureMessage(direction: string, isPageRestored?: boolean): string {
  return direction === "redo"
    ? uiMessage("inspector.announcements.couldnTDeleteThePage")
    : isPageRestored
      ? uiMessage("inspector.announcements.thePageIsBackBut")
      : uiMessage("inspector.announcements.couldnTBringThePage");
}
function clipboardActionFailureMessage(
  direction: string,
  canvasLimit: number,
  sourceElement?: { kind?: unknown; video?: unknown },
  customMessage?: string,
  isPartial: boolean = false,
): string {
  let elementKind =
    sourceElement === undefined
      ? undefined
      : sourceElement.kind === "image"
        ? sourceElement.video !== undefined
          ? "video"
          : "picture"
        : isShapeAnnotation(sourceElement)
          ? "shape"
          : "note";
  return (
    (customMessage ??
      (elementKind === undefined
        ? direction === "undo"
          ? uiMessage("inspector.announcements.couldnTBringBack") +
            (isPartial ? uiMessage("inspector.announcements.theRestOf") : "") +
            uiMessage("inspector.announcements.whatYouDeleted")
          : uiMessage("inspector.announcements.couldnTAdd") +
            (isPartial ? uiMessage("inspector.announcements.theRestOf") : "") +
            uiMessage("inspector.announcements.theCopiesAgain")
        : direction === "undo"
          ? uiMessage("inspector.announcements.couldnTBringThe") + elementKind + " back: "
          : uiMessage("inspector.announcements.couldnTAddThe") + elementKind + " again: ")) +
    uiMessage("inspector.announcements.thisCanvasIsAtIts") +
    String(canvasLimit) +
    ")."
  );
}
function undoTargetAnnouncement(direction: string, changeLabel: string): string {
  return direction === "undo"
    ? uiMessage("inspector.announcements.theChangeToUndoIs") + changeLabel + ". Undo again to take it back."
    : uiMessage("inspector.announcements.theChangeToRedoIs") + changeLabel + ". Redo again to apply it.";
}
function pendingUndoAnnouncement(
  direction: string,
  changeLabel: string,
): string {
  return (
    uiMessage("inspector.announcements.stillLoading") +
    changeLabel +
    ". " +
    (direction === "undo" ? "Undo" : "Redo") +
    " again in a moment."
  );
}
function changedArtboardsMessage(
  artboardNames: string[],
  isOnOtherPage?: boolean,
): string {
  let isSingle = artboardNames.length === 1,
    text = " can\u2019t be undone or redone.";
  return isOnOtherPage
    ? (isSingle ? String(artboardNames[0]) : String(artboardNames.length) + " artboards") +
        " changed while you were on another page, so your earlier changes to " +
        (isSingle ? "it" : "them") +
        text
    : (isSingle
        ? String(artboardNames[0]) + "\u2019s undo history was cleared"
        : uiMessage("inspector.announcements.undoHistoryWasClearedFor") +
          String(artboardNames.length) +
          " artboards") +
        ", so earlier changes to " +
        (isSingle ? "it" : "them") +
        text;
}
function summarizeChangedArtboards(
  changedOnOtherPage: string[],
  clearedHistory: string[],
): { message: string; description?: string } {
  let [message = "", description]: Array<string | null> = [
    changedOnOtherPage.length > 0 ? changedArtboardsMessage(changedOnOtherPage, true) : null,
    clearedHistory.length > 0 ? changedArtboardsMessage(clearedHistory, false) : null,
  ].filter((entry: string | null): entry is string => entry !== null);
  return description === undefined
    ? {
        message: message,
      }
    : {
        message: message,
        description: description,
      };
}
function pngCopyFailureMessage(elementName: string, reason?: string | null): string {
  return pictureCopyFailureMessage(uiMessage("inspector.announcements.aPNG"), elementName, reason);
}
function svgCopyFailureMessage(elementName: string, reason?: string | null): string {
  return (
    uiMessage("inspector.announcements.couldnTCopyThis") +
    elementName +
    " as an SVG: " +
    (reason ?? uiMessage("inspector.announcements.theBrowserDidnTAllow")) +
    "."
  );
}
function pictureCopyFailureMessage(
  formatLabel: string,
  elementName: string,
  reason?: string | null,
): string {
  return (
    uiMessage("inspector.announcements.couldnTCopyThis") +
    elementName +
    " as " +
    formatLabel +
    ": " +
    (reason ??
      uiMessage("inspector.announcements.theBrowserDidnTAllow2")) +
    "."
  );
}
function clippedSvgCopyMessage(elementName: string, isFlowPrintMode?: boolean): string {
  return (
    elementName +
    " runs past its frame, so the SVG stops at the frame" +
    (isFlowPrintMode
      ? "."
      : " \u2014 set Print mode to Flow to copy its full length.")
  );
}
function missingSvgImagesMessage(count: number): string {
  return count === 1
    ? uiMessage("inspector.announcements.onePictureCouldnTBe")
    : String(count) +
        " pictures couldn\u2019t be copied into the SVG and are left empty.";
}
function missingCopiedImagesMessage(count: number): string {
  return count === 1
    ? uiMessage("inspector.announcements.oneImageCouldnTBe")
    : String(count) +
        " images couldn\u2019t be drawn and are blank in the copied picture.";
}
function emptyClipboardMessage(pasteShortcut: string | null): string {
  return (
    uiMessage("inspector.announcements.nothingCopiedInThisDesign") +
    pasteShortcut +
    " to paste a picture or something copied elsewhere."
  );
}
function fitContentResultMessage(
  fitResults: string[],
  artboardNames: string[],
): string | null {
  let isFitted = (result: string): boolean =>
      result === "grown" || result === "shrunk",
    fittedCount = fitResults.filter(isFitted).length;
  if (fittedCount > 0 && fitResults.length === 1) return null;
  if (fittedCount === fitResults.length)
    return uiMessage("inspector.announcements.fitted") + String(fittedCount) + " artboards to their content.";
  if (fittedCount > 0) {
    let remainingMessage = fitContentResultMessage(
      fitResults.filter((result: string): boolean => !isFitted(result)),
      artboardNames.filter(
        (artboardName: string, index: number): boolean =>
          !isFitted(fitResults[index]),
      ),
    );
    return (
      uiMessage("inspector.announcements.fitted") +
      String(fittedCount) +
      " of " +
      String(fitResults.length) +
      " artboards to their content" +
      (remainingMessage === null
        ? "."
        : "; " + remainingMessage.charAt(0).toLowerCase() + remainingMessage.slice(1))
    );
  }
  let indexOfResult = (result: string): number => fitResults.indexOf(result),
    artboardLabel = (index: number) =>
      artboardNames[index] !== undefined
        ? '"' + artboardNames[index] + '"'
        : uiMessage("inspector.announcements.thatArtboard"),
    hasMultiple = fitResults.length > 1,
    foundIndex;
  return (foundIndex = indexOfResult("unsettled")) >= 0
    ? artboardLabel(foundIndex) +
        " stretches to fill whatever height its frame has, so no frame height will hold all of it."
    : (foundIndex = indexOfResult("unsized")) >= 0
      ? artboardLabel(foundIndex) +
        "\u2019s page has no height of its own to fit to (it sizes itself to its frame), so its frame stays as it is."
      : (foundIndex = indexOfResult("changed")) >= 0
        ? artboardLabel(foundIndex) +
          " was changed while it was being measured, so its frame stays as you set it."
        : (foundIndex = indexOfResult("empty")) >= 0
          ? artboardLabel(foundIndex) +
            " has nothing on its page yet, so its frame stays as it is."
          : (foundIndex = indexOfResult("capped")) >= 0
            ? artboardLabel(foundIndex) +
              " is already as tall as an artboard can be (8000 px)."
            : (foundIndex = indexOfResult("hidden")) >= 0
              ? artboardLabel(foundIndex) +
                " is hidden while another artboard is open full window. Close that view, then try again."
              : (foundIndex = indexOfResult("stopped")) >= 0
                ? artboardLabel(foundIndex) +
                  "\u2019s preview is stopped. Reload it, then try again."
                : (foundIndex = indexOfResult("unmeasured")) >= 0
                  ? uiMessage("inspector.announcements.couldnTMeasure") +
                    artboardLabel(foundIndex) +
                    " yet. Try again once it has finished loading."
                  : (foundIndex = indexOfResult("keeps")) >= 0
                    ? artboardLabel(foundIndex) +
                      " is set to Flow or is page-shaped now, so its frame stays as it is."
                    : fitResults.every(
                          (result?) => result === "gone",
                        )
                      ? hasMultiple
                        ? uiMessage("inspector.announcements.thoseArtboardsArenTOn")
                        : uiMessage("inspector.announcements.thatArtboardIsnTOn")
                      : fitResults.every(
                            (result?) =>
                              result === "matches" || result === "gone",
                          )
                        ? hasMultiple
                          ? uiMessage("inspector.announcements.nothingToFitThoseFrames")
                          : uiMessage("inspector.announcements.nothingToFit") +
                            artboardLabel(indexOfResult("matches")) +
                            "\u2019s frame is already about as tall as its page."
                        : hasMultiple
                          ? uiMessage("inspector.announcements.nothingToFitThosePages")
                          : uiMessage("inspector.announcements.nothingToFit") +
                            artboardLabel(indexOfResult("fits")) +
                            "\u2019s page is no taller than its frame.";
}
function zoomAnnouncement(zoomRatio: number): string {
  return uiMessage("inspector.announcements.zoom") + String(Math.round(zoomRatio * 100)) + "%";
}
function pageAnnouncement(pageName: string): string {
  return "Page: " + pageName;
}
function canvasSelectionKey(selection: CanvasSelectionView): string {
  return isEmptyCanvasSelection(selection)
    ? "none"
    : "ab:" +
        [...selection.artboards].sort().join(`
`) +
        "|" +
        [...selection.notes].sort().join(`
`) +
        "|el:" +
        [...selection.elements]
          .map(
            ([artboardId, elementSelection]) =>
              artboardId +
              "#" +
              [...elementSelection.tids]
                .sort(
                  (firstTid: number, secondTid: number): number =>
                    firstTid - secondTid,
                )
                .join(".") +
              (elementSelection.part ? ":" + elementSelection.part : ""),
          )
          .sort().join(`
`);
}
function findOutlineNode(nodes: OutlineNode[] | undefined, tid: number): OutlineNode | null {
  if (!nodes) return null;
  for (let node of nodes) {
    if (node.tid === tid) return node;
    let found = findOutlineNode(node.children, tid);
    if (found) return found;
  }
  return null;
}
function outlineNodeDescription(node?: OutlineNode | null): string {
  if (!node) return "Layer";
  let label =
    node.label.length > AccessibilityAnnouncementsLimit
      ? truncateAccessibleLabel(node.label, AccessibilityAnnouncementsLimit)
      : node.label;
  return node.detail ? label + ", " + node.detail : label;
}
function truncateAccessibleLabel(
  label: string,
  maxLength: number,
): string {
  return (
    label.slice(0, maxLength - 1).replace(/[\uD800-\uDBFF]$/, "") + "\u2026"
  );
}
function selectionAnnouncement(
  selection: CanvasSelectionView,
  outlinesByArtboard: Record<string, OutlineNode[] | undefined>,
  getArtboardName: (artboardId: string) => unknown,
  getNoteKind: (noteId: string) => string = (): string => "note",
): string {
  if (isEmptyCanvasSelection(selection))
    return NothingSelectedMessage();
  let layerCount = 0;
  for (let elementSelection of selection.elements.values())
    layerCount += elementSelection.tids.length;
  if (selection.artboards.size === 0 && selection.notes.size === 0) {
    if (layerCount !== 1) return String(layerCount) + " layers selected";
    let [artboardId, elementSelection] = [...selection.elements][0];
    return (
      outlineNodeDescription(
        findOutlineNode(outlinesByArtboard[artboardId], elementSelection.tids[0]),
      ) + (elementSelection.part === "text" ? " text selected" : " selected")
    );
  }
  if (selection.notes.size === 0 && layerCount === 0) {
    if (selection.artboards.size === 1) {
      let [artboards] = selection.artboards;
      // 运行时保证：调用方返回画板标题字符串。
      return uiMessage("inspector.announcements.artboard") + (getArtboardName(artboards) as string) + "\u201D selected";
    }
    return String(selection.artboards.size) + " artboards selected";
  }
  let noteKinds = [...selection.notes].map(getNoteKind),
    shapeCount = noteKinds.filter(
      (noteKind?) => noteKind === "shape",
    ).length,
    pictureCount = noteKinds.filter(
      (noteKind?) => noteKind === "picture",
    ).length,
    videoCount = noteKinds.filter(
      (noteKind?) => noteKind === "video",
    ).length,
    noteCount = selection.notes.size - shapeCount - pictureCount - videoCount;
  if (selection.artboards.size === 0 && layerCount === 0 && selection.notes.size === 1)
    return videoCount
      ? videoSelectedMessage()
      : pictureCount
        ? pictureSelectedMessage()
        : shapeCount
          ? shapeSelectedMessage()
          : noteSelectedMessage();
  let countPhrase = (count: number, noun: string): string[] =>
      count === 0
        ? []
        : [String(count) + " " + noun + (count === 1 ? "" : "s")],
    phrases = [
      ...countPhrase(selection.artboards.size, "artboard"),
      ...countPhrase(noteCount, "note"),
      ...countPhrase(shapeCount, "shape"),
      ...countPhrase(pictureCount, "picture"),
      ...countPhrase(videoCount, "video"),
      ...countPhrase(layerCount, "layer"),
    ];
  return (
    (phrases.length > 1 ? phrases.slice(0, -1).join(", ") + " and " : "") +
    phrases[phrases.length - 1] +
    " selected"
  );
}
function artboardPositionAnnouncement(
  index: number,
  total: number,
  artboardName: string,
): string {
  return (
    uiMessage("inspector.announcements.artboard2") +
    String(index + 1) +
    " of " +
    String(total) +
    ": " +
    artboardName
  );
}
function outlineLayerAnnouncement(
  location: OutlineLocation,
  maxLength: number = AccessibilityAnnouncementsConstant,
): string {
  let isOnlyLayer = location.siblings.length <= 1,
    suffix =
      " selected, " +
      (isOnlyLayer
        ? uiMessage("inspector.announcements.theOnlyLayerAtThis")
        : outlineSiblingPosition(location)) +
      (location.node.hidden ? ", hidden" : "") +
      (isOnlyLayer && location.node.children.length > 0 ? ". Return goes deeper" : ""),
    description = outlineNodeDescription(location.node),
    availableLength = maxLength - suffix.length;
  return (
    (description.length > availableLength
      ? truncateAccessibleLabel(description, availableLength)
      : description) + suffix
  );
}
function outlineLayerNavigationAnnouncement(location: OutlineLocation): string {
  return (
    outlineLayerAnnouncement(
      location,
      AccessibilityAnnouncementsConstant -
        2 -
        layerNavigationHintMessage().length,
    ) +
    ". " +
    layerNavigationHintMessage()
  );
}
function exitOutlineAnnouncement(artboardName: string): string {
  return uiMessage("inspector.announcements.outOfTheLayersArtboard") + artboardName + "\u201D selected";
}
function artboardNotSelectedAnnouncement(artboardName: string): string {
  return (
    uiMessage("inspector.announcements.artboard") + artboardName + "\u201D is not selected. Nothing deleted"
  );
}
function elementSelectionAnnouncement(
  nodes: unknown,
  tids: number[],
): string {
  return tids.length === 0
    ? NothingSelectedMessage()
    : tids.length === 1
      // 运行时保证：调用方传入大纲节点清单，结构与面板使用的节点一致。
      ? outlineNodeDescription(findOutlineNode(nodes as OutlineNode[] | undefined, tids[0])) + " selected"
      : String(tids.length) + " layers selected";
}
function selectionActionRefusalAnnouncement(
  layerLabel: string,
  actionDone: string,
  hasSelectableRow: boolean,
  selectionMessage: string = NothingSelectedMessage(),
): string {
  let currentSelectionText =
    selectionMessage !== NothingSelectedMessage() && selectionMessage.endsWith(" selected")
      ? selectionMessage
      : "";
  /^(Note|Shape|Picture|Video) selected$/.test(currentSelectionText)
    ? (currentSelectionText = uiMessage("inspector.announcements.a") + currentSelectionText.toLowerCase())
    : currentSelectionText === layerLabel + " selected" && (currentSelectionText = uiMessage("inspector.announcements.another") + currentSelectionText);
  let refusalText = " is not selected. Nothing " + actionDone + ". ",
    selectionHint =
      currentSelectionText !== ""
        ? currentSelectionText.length > 56
          ? truncateAccessibleLabel(currentSelectionText.slice(0, -9), 47) + " selected"
          : currentSelectionText
        : hasSelectableRow
          ? uiMessage("inspector.announcements.returnSelectsIt")
          : uiMessage("inspector.announcements.returnOnTheRowItself"),
    availableLength =
      AccessibilityAnnouncementsConstant - refusalText.length - selectionHint.length;
  return (
    (layerLabel.length > availableLength ? truncateAccessibleLabel(layerLabel, availableLength) : layerLabel) +
    refusalText +
    selectionHint
  );
}
function emptyArtboardSelectionAnnouncement(artboardName: string): string {
  return uiMessage("inspector.announcements.artboard") + artboardName + "\u201D selected. It has no layers";
}
function artboardLoadingAnnouncement(artboardName: string): string {
  return uiMessage("inspector.announcements.loadingArtboard") + artboardName + "\u201D\u2026";
}
function artboardLoadFailureAnnouncement(artboardName: string): string {
  return uiMessage("inspector.announcements.couldnTLoadArtboard") + artboardName + "\u201D";
}
function selectingAnnouncement(message: string): string {
  return uiMessage("inspector.announcements.stillSelecting") + message;
}
function selectionReadyAnnouncement(message: string): string {
  return message + ". " + editingTextHintMessage();
}
function artboardsDeletedAnnouncement(artboardNames: string[]): string {
  return artboardNames.length === 1
    ? uiMessage("inspector.announcements.artboard") + artboardNames[0] + "\u201D deleted"
    : String(artboardNames.length) + " artboards deleted";
}
function pageDeletedAnnouncement(
  pageName: string,
  artboardCount: number,
  objectCount: number,
): string {
  let contents = [
      artboardCount > 0
        ? String(artboardCount) + (artboardCount === 1 ? " artboard" : " artboards")
        : "",
      objectCount > 0
        ? String(objectCount) + (objectCount === 1 ? " object" : " objects")
        : "",
    ].filter((part?) => part !== ""),
    suffix =
      "\u201D deleted" +
      (contents.length > 0 ? " with its " + contents.join(" and ") : ""),
    availableLength = AccessibilityAnnouncementsConstant - 6 - suffix.length;
  return (
    uiMessage("inspector.announcements.page") +
    (pageName.length > availableLength ? truncateAccessibleLabel(pageName, availableLength) : pageName) +
    suffix
  );
}
function objectsDeletedAnnouncement(count: number): string {
  return String(count) + " objects deleted";
}
function moveDirectionAnnouncement(
  dx: number,
  dy: number,
): string {
  return dx !== 0 && dy === 0
    ? dx < 0
      ? uiMessage("inspector.announcements.movedLeft")
      : uiMessage("inspector.announcements.movedRight")
    : dy !== 0 && dx === 0
      ? dy < 0
        ? uiMessage("inspector.announcements.movedUp")
        : uiMessage("inspector.announcements.movedDown")
      : "Moved";
}
function flipDirectionAnnouncement(axis: unknown): string {
  return axis === "horizontal"
    ? uiMessage("inspector.announcements.flippedHorizontally")
    : uiMessage("inspector.announcements.flippedVertically");
}
function reorderAnnouncement(delta: number, isToEnd?: boolean): string {
  return isToEnd
    ? delta < 0
      ? uiMessage("inspector.announcements.movedToFirst")
      : uiMessage("inspector.announcements.movedToLast")
    : delta < 0
      ? uiMessage("inspector.announcements.movedUp")
      : uiMessage("inspector.announcements.movedDown");
}
function stackingAnnouncement(side: string, didMove: boolean): string {
  return didMove
    ? side === "front"
      ? uiMessage("inspector.announcements.broughtToTheFront")
      : uiMessage("inspector.announcements.sentToTheBack")
    : side === "front"
      ? uiMessage("inspector.announcements.alreadyAtTheFront")
      : uiMessage("inspector.announcements.alreadyAtTheBack");
}
function propertyAnnouncementLabel(property: string): string {
  if (property === "__text") return "Content";
  if (property.startsWith("@")) {
    let attributeName = property.slice(1);
    return (
      AccessibilityAnnouncementsHrefSrcAltConfig[attributeName] ??
      humanizePropertyName(attributeName)
    );
  }
  let specification = getPropertySpecification(property);
  if (!specification || specification.label === "") return humanizePropertyName(property);
  let sectionLabel =
    // 保持原实现：section 缺失时原代码按 undefined 查表，这里同样查不到。
    AccessibilityAnnouncementsPaddingMarginConfig[specification.section as string];
  return sectionLabel ? sectionLabel + " " + specification.label.toLowerCase() : specification.label;
}
function humanizePropertyName(name: string): string {
  let words = name.replace(/^-+/, "").replace(/[-_]+/g, " ").trim();
  return words === ""
    ? "Property"
    : words.charAt(0).toUpperCase() + words.slice(1);
}
function propertyEditAnnouncement(edits: PropertyEditView[]): string {
  if (edits.length === 0) return "Updated";
  let label = propertyAnnouncementLabel(edits[0].prop);
  if (edits.length > 1)
    return edits.every((edit: PropertyEditView): boolean => edit.value == null)
      ? label + " reset"
      : label + " updated";
  let { value: newValue } = edits[0];
  if (newValue == null) return label + " reset";
  let trimmedValue = newValue.trim();
  return AccessibilityAnnouncementsPattern.test(trimmedValue)
    ? label + " " + trimmedValue
    : label + " updated";
}
function addContrastToAnnouncement(
  message: string,
  edits: PropertyEditView[],
  background?: unknown,
  resolveValue: (colorValue: unknown) => unknown = (colorValue?: unknown): unknown => colorValue,
): string {
  if (background === undefined) return message;
  let textColor = edits.find(
      (edit: PropertyEditView): boolean => edit.prop === "color",
    )?.value,
    resolvedValue = textColor == null ? undefined : resolveValue(textColor),
    cssColor =
      // 运行时保证：对比度预览的解析回调返回 CSS 颜色字符串。
      resolvedValue === undefined ? undefined : resolvedContrastColor(resolvedValue as string, []),
    contrastResults =
      cssColor === undefined
        ? undefined
        : evaluateColorContrast(cssColor, background);
  return contrastResults === undefined
    ? message
    : message + ". " + summarizeContrastResults(contrastResults).spoken;
}
function sourceLineErrorAnnouncement(
  line: number,
  errorText: string,
): string {
  return (
    uiMessage("inspector.announcements.line") +
    String(line) +
    ": " +
    (AccessibilityAnnouncementsUnexpectedUnexpectedUnexpectedConfig[
      errorText
    ] ?? errorText.replace(/\s+/g, " "))
  );
}
function pausedChangesAnnouncement(message: string): string {
  return (
    (message.length > 80 ? truncateAccessibleLabel(message, 80) : message) +
    ". Changes are paused until it is fixed"
  );
}
function discardedCodeChangesAnnouncement(count: number): string {
  return (
    uiMessage("inspector.announcements.unappliedChangesInTheCode") +
    String(count) +
    " could not be read"
  );
}
function artboardResizeAnnouncement(
  before: { w: number; h: number },
  after: { w: number; h: number },
): string | null {
  let changes = [];
  Math.round(before.w) !== Math.round(after.w) &&
    changes.push(uiMessage("inspector.announcements.width") + String(Math.round(after.w)) + "px");
  Math.round(before.h) !== Math.round(after.h) &&
    changes.push(
      (changes.length > 0 ? uiMessage("inspector.announcements.height2") : uiMessage("inspector.announcements.height")) +
        String(Math.round(after.h)) +
        "px",
    );
  return changes.length > 0 ? changes.join(", ") : null;
}
function backgroundEditAnnouncement(edits: PropertyEditView[]): string {
  return edits.length > 0 &&
    edits.every((edit: PropertyEditView): boolean => edit.value == null)
    ? uiMessage("inspector.announcements.backgroundReset")
    : uiMessage("inspector.announcements.backgroundUpdated");
}
export {
  AccessibilityAnnouncementsConstant,
  AccessibilityAnnouncementsHandler,
  AccessibilityAnnouncementsHrefSrcAltConfig,
  AccessibilityAnnouncementsLabel,
  pasteHereMessage,
  noteSelectedMessage,
  shapeSelectedMessage,
  pictureSelectedMessage,
  videoSelectedMessage,
  layerNavigationHintMessage,
  editingTextHintMessage,
  textUpdatedMessage,
  noteDeletedMessage,
  shapeDeletedMessage,
  copiedAsPngMessage,
  pictureDeletedMessage,
  videoDeletedMessage,
  linkRemovedMessage,
  emptyTextBoxRemovedMessage,
  commentModePausedMessage,
  copiedAsSvgMessage,
  conversionFailedMessage,
  exportStillRunningMessage,
  notSelectedAnywhereMessage,
  noWidthOrHeightMessage,
  previewStoppedReloadMessage,
  notVisibleMessage,
  AccessibilityAnnouncementsLimit,
  AccessibilityAnnouncementsPaddingMarginConfig,
  AccessibilityAnnouncementsPattern,
  AccessibilityAnnouncementsReadyUpdatedChangedConfig,
  AccessibilityAnnouncementsResolvedValue,
  AccessibilityAnnouncementsUndoRedoConfig,
  undoRedoPastTense,
  AccessibilityAnnouncementsUnexpectedUnexpectedUnexpectedConfig,
  addContrastToAnnouncement,
  adjacentOutlineNode,
  artboardLoadFailureAnnouncement,
  artboardLoadingAnnouncement,
  artboardNotSelectedAnnouncement,
  artboardPositionAnnouncement,
  artboardResizeAnnouncement,
  artboardsDeletedAnnouncement,
  backgroundEditAnnouncement,
  canvasSelectionKey,
  changedArtboardsMessage,
  clipboardActionFailureMessage,
  clippedSvgCopyMessage,
  contrastTextRole,
  CutValue,
  deepestSingleOutlineNode,
  DeletedValue,
  discardedCodeChangesAnnouncement,
  elementSelectionAnnouncement,
  emptyArtboardSelectionAnnouncement,
  emptyClipboardMessage,
  exitOutlineAnnouncement,
  findOutlineLocation,
  findOutlineNode,
  firstNestedOutlineNode,
  fitContentResultMessage,
  flipDirectionAnnouncement,
  humanizePropertyName,
  ItsPageHasNothingToDrawMessage,
  ItsPictureCouldnTBeMadeTryMessage,
  missingCopiedImagesMessage,
  missingSvgImagesMessage,
  moveDirectionAnnouncement,
  NoLayersInsideThisOneMessage,
  NothingChangedThatStepNoLongerMessage,
  NothingSelectedMessage,
  objectsDeletedAnnouncement,
  outlineLayerAnnouncement,
  outlineLayerNavigationAnnouncement,
  outlineNodeDescription,
  outlineSiblingPosition,
  pageAnnouncement,
  pageDeletedAnnouncement,
  pageUndoFailureMessage,
  pausedChangesAnnouncement,
  pendingUndoAnnouncement,
  pictureCopyFailureMessage,
  pngCopyFailureMessage,
  PressReturnToGoIntoThisMessage,
  propertyAnnouncementLabel,
  propertyEditAnnouncement,
  reorderAnnouncement,
  resolveColorTokenValue,
  resolvedContrastColor,
  selectingAnnouncement,
  selectionActionRefusalAnnouncement,
  selectionAnnouncement,
  selectionReadyAnnouncement,
  sourceLineErrorAnnouncement,
  stackingAnnouncement,
  summarizeChangedArtboards,
  svgCopyFailureMessage,
  textContrastContext,
  ThisIsTheFirstArtboardMessage,
  ThisIsTheLastArtboardMessage,
  ThisIsTheOnlyArtboardMessage,
  truncateAccessibleLabel,
  undoTargetAnnouncement,
  zoomAnnouncement,
};
export function installEditorAccessibilityAnnouncements(): () => void {
  return () => {
    AccessibilityAnnouncementsUndoRedoConfig = {
      get undo() { return uiMessage("inspector.announcements.nothingToUndo"); },
      get redo() { return uiMessage("inspector.announcements.nothingToRedo"); },
    };
    AccessibilityAnnouncementsResolvedValue =
      "Tab: next layer \xB7 " +
      (isApplePlatform()
        ? "Return: deeper \xB7 \u21E7Return: up"
        : "Enter: deeper \xB7 Shift+Enter: up") +
      " \xB7 Esc: leave";
    AccessibilityAnnouncementsHrefSrcAltConfig = {
      href: "Destination",
      get src() { return uiMessage("inspector.announcements.source"); },
      alt: "Alt text",
      target: "Target",
      get placeholder() { return uiMessage("inspector.announcements.placeholder"); },
    };
    AccessibilityAnnouncementsPaddingMarginConfig = {
      get padding() { return uiMessage("inspector.announcements.padding"); },
      get margin() { return uiMessage("inspector.announcements.margin"); },
    };
    AccessibilityAnnouncementsUnexpectedUnexpectedUnexpectedConfig = {
      "unexpected {": "unexpected opening brace",
      "unexpected }": "unexpected closing brace",
      "unexpected ;": "unexpected semicolon",
      "unbalanced )": "unbalanced closing parenthesis",
      "unbalanced ( or quote": "unbalanced parenthesis or quote",
    };
  };
}
