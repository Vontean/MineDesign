import { uiNodeLabel } from '@minedesign/contracts/ui-value';
import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type { Dispatch, SetStateAction } from "react";
import type { OutlineEntry } from "../../contracts/editor-model";
import type {
  DcOutlineProps,
  OutlineArtboardRow,
  OutlineContextMenuState,
  OutlineCursor,
  OutlineGlyphIcon,
  OutlineObjectRow,
  OutlineReveal,
  OutlineRow,
  OutlineRowPosition,
  State,
} from "../../contracts/outline";
import { Button } from "@minedesign/cds/button/button";
import { Badge } from "@minedesign/cds/components/badge";
import { Icon } from "@minedesign/cds/components/icon";
import { ComponentsSelectionPointsComponent } from "@minedesign/cds/components/selection-points";
import { TextInput } from "@minedesign/cds/components/text-input";
import { cn } from "@minedesign/cds/theme/class-names";
import { DeferredTooltipProvider } from "@minedesign/cds/tooltip/deferred-provider";
import { EditorMenu } from "../chrome/context-menu";
import { hasBlockingOverlay } from "../chrome/overlay-state";
import { ChromeScrollbarLabel, FloatingScrollbar } from "../chrome/scrollbar";
import { ChromeToolIconsColumnRowTextConfig, ChromeToolIconsNoteTitleRectConfig } from "../chrome/tool-icons";
import { OutlineValue } from "../inspector/modes";
import { isContextMenuShortcut, reactKeyboardEditActions } from "../keyboard/edit-actions";
import { DcKeyBrowsedAttribute } from "../keyboard/find";
import { CanTReadThisArtboardSFileAskMessage, OutlineElementGlyph, outlineRowClassName, outlineSelectedRowForcedColorsClassName, outlineGhostButtonClassName, OutlineGlyphsColorConfig, OutlineGlyphsConstant, layersListMaxSize, layersListDefaultSize, treeRowBaseIndent, treeIndentPerLevel, treeToggleColumnWidth, OutlineGlyphsLabel, OutlineGlyphsNativeEvent, OutlineGlyphsResolvedValue, selectedRowClasses, selectedRowSecondaryClasses, OutlineGlyphsScForScIfDcImportSet, OutlineGlyphsSubscribers, OutlineIconGlyph } from "./glyphs";
import { OutlineRenameInput, OutlineRenameLimit } from "./rename";
import { flattenOutlineRows, outlineAncestorMap, OutlineTreeHandler, outlineObjectRowKey, outlineElementRowKey, scrollOutlineRowIntoView } from "./tree";
import { CdsIsland, initializePlatformCdsIsland } from "../../platform/cds-island";

/** 拖放落点。 */
interface OutlineDropTarget {
  tid: number;
  position: string;
}

const OutlineDcOutlineConstant = 500;
const OutlineDcOutlineLongSuppressDelay = 3e4;
var OutlineDcOutlineHandler: (target?: EventTarget | null) => boolean;
const OutlineDcOutlineTarget = (event: Event): void => {
  OutlineDcOutlineHandler(event.target) || event.preventDefault();
};
var nativeContextMenuTimeout: ReturnType<typeof setTimeout> | null;
const OutlineDcOutlineRemoveEventListener = (): void => {
  nativeContextMenuTimeout = null;
  window.removeEventListener(
    "contextmenu",
    OutlineDcOutlineTarget,
    true,
  );
};
function DcOutline({
  nodes: nodes,
  selectedTids: selectedTids,
  onSelect: onSelect,
  onHover: onHover,
  onToggleHidden: onToggleHidden,
  onMove: onMove,
  onRename: onRename,
  closeRenameOn: closeRenameOn,
  contextActions: contextActions,
  directiveState: directiveState,
  fill: fill,
  artboards: artboards,
}: DcOutlineProps): React.ReactElement {
  useUiLocale();
  let [listHeight, setListHeight]: State<number> = (0,
    reactKeyboardEditActions.useState)(
      layersListDefaultSize,
    ),
    idPrefix: string = (0, reactKeyboardEditActions.useId)(),
    [expandedTids, setExpandedTids]: State<Set<number>> = (0,
    reactKeyboardEditActions.useState)((): Set<number> => new Set()),
    getExpanded = (artboardKey?: string | null): Set<number> =>
      artboards && artboardKey != null
        ? (artboards.expanded[artboardKey] ?? OutlineGlyphsSubscribers)
        : expandedTids,
    updateExpanded = (artboardKey: string | null | undefined, update: (expanded: Set<number>) => Set<number>): void => {
      if (artboards && artboardKey != null) {
        let currentExpanded =
            artboards.expanded[artboardKey] ?? OutlineGlyphsSubscribers,
          nextExpanded = update(currentExpanded);
        nextExpanded !== currentExpanded && artboards.onExpandedChange(artboardKey, nextExpanded);
      } else setExpandedTids((prevExpanded: Set<number>): Set<number> => update(prevExpanded));
    },
    focusedArtboard: string | null = artboards ? artboards.focused : null,
    focusedExpanded = getExpanded(focusedArtboard),
    ancestorMap: Map<number, number[]> = (0, reactKeyboardEditActions.useMemo)(
      (): Map<number, number[]> => outlineAncestorMap(nodes),
      [nodes],
    ),
    [renamingTid, setRenamingTid]: State<number | null> = (0,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    reactKeyboardEditActions.useState)(null as number | null),
    [renameDraft, setRenameDraft]: State<string> = (0,
    reactKeyboardEditActions.useState)(""),
    [contextMenu, setContextMenu]: State<OutlineContextMenuState | null> = (0,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    reactKeyboardEditActions.useState)(null as OutlineContextMenuState | null),
    [draggingTid, setDraggingTid]: State<number | null> = (0,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    reactKeyboardEditActions.useState)(null as number | null),
    [lastCloseRenameOn, setLastCloseRenameOn]: State<number> = (0,
    reactKeyboardEditActions.useState)(closeRenameOn);
  closeRenameOn !== lastCloseRenameOn &&
    (setLastCloseRenameOn(closeRenameOn), setRenamingTid(null), setDraggingTid(null));
  let [dropTarget, setDropTarget]: State<OutlineDropTarget | null> = (0,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    reactKeyboardEditActions.useState)(null as OutlineDropTarget | null),
    artboardCursor: OutlineCursor | undefined = artboards?.cursor,
    [cursorKey, setCursorKey]: State<string | null> = (0,
    reactKeyboardEditActions.useState)(
      (): string | null => artboardCursor?.key ?? null,
    ),
    setCursor = (key: string | null): void => {
      artboardCursor && (artboardCursor.key = key);
      setCursorKey(key);
    },
    refocusStampRef: { current: number } = (0, reactKeyboardEditActions.useRef)(0),
    selectionSignature: string =
      selectedTids.length > 0
        ? `${focusedArtboard ?? ""}:${selectedTids.join(",")}`
        : "",
    [fallbackRevealed] = (0, reactKeyboardEditActions.useState)(
      (): OutlineReveal => ({
        path: "",
        row: "",
      }),
    ),
    revealed: OutlineReveal = artboards?.revealed ?? fallbackRevealed,
    lastRevealedRef: { current: string } = (0, reactKeyboardEditActions.useRef)(
      artboards ? artboards.revealed.path : selectionSignature,
    );
  (0, reactKeyboardEditActions.useEffect)((): void => {
    if (selectedTids.length === 0) {
      lastRevealedRef.current = "";
      revealed.path = "";
      return;
    }
    let signature = selectionSignature;
    signature !== lastRevealedRef.current &&
      artboards &&
      !artboards.open.has(artboards.focused) &&
      artboards.onToggleOpen(artboards.focused, true);
    lastRevealedRef.current = signature;
    revealed.path = signature;
    updateExpanded(focusedArtboard, (expanded: Set<number>): Set<number> => {
      let values = new Set(expanded);
      for (let selectedTid of selectedTids)
        for (let ancestorTid of (ancestorMap.get(selectedTid) ?? []))
          values.add(ancestorTid);
      return values.size === expanded.size ? expanded : values;
    });
  }, [selectedTids, ancestorMap]);
  let treeRef: { current: HTMLDivElement | null } = (0, reactKeyboardEditActions.useRef)(null),
    findRowElement = (rowKey?: string | null): HTMLElement | null => {
      let rowElements =
        treeRef.current?.querySelectorAll<HTMLElement>("[data-row-key]");
      for (let rowElement of (rowElements ?? []))
        if (rowElement.dataset.rowKey === rowKey) return rowElement;
      return null;
    },
    scrollState = artboards?.scroll,
    isRestoringScrollRef: { current: boolean } = (0, reactKeyboardEditActions.useRef)(false),
    needsScrollRestoreRef: { current: boolean } = (0, reactKeyboardEditActions.useRef)(true);
  (0, reactKeyboardEditActions.useLayoutEffect)((): void => {
    let current = treeRef.current;
    !current ||
      !scrollState ||
      !needsScrollRestoreRef.current ||
      ((isRestoringScrollRef.current = true),
      (current.scrollTop = scrollState.current),
      Math.abs(current.scrollTop - scrollState.current) <= 0.5 &&
        (needsScrollRestoreRef.current = false),
      requestAnimationFrame((): void => {
        isRestoringScrollRef.current = false;
      }));
  }, [scrollState, nodes, artboards?.trees, artboards?.open]);
  let revealRow = (rowElement?: Element | null): void => {
      scrollOutlineRowIntoView(treeRef.current, rowElement, true) &&
        (needsScrollRestoreRef.current = false);
    },
    revealSignature: string =
      selectionSignature +
      "|" +
      [...(artboards?.selectedObjects ?? [])].sort().join(",") +
      "|" +
      [...(artboards?.selected ?? [])].sort().join(","),
    justPressedRef: { current: boolean } = (0, reactKeyboardEditActions.useRef)(false),
    blurredTargetRef: { current: Element | null } = (0, reactKeyboardEditActions.useRef)(null);
  (0, reactKeyboardEditActions.useEffect)((): (() => void) => {
    let clearBlurredTarget = (): void => {
      setTimeout(() => (blurredTargetRef.current = null), 0);
    };
    window.addEventListener("focus", clearBlurredTarget);
    return (): void =>
      window.removeEventListener("focus", clearBlurredTarget);
  }, []);
  let setKeyboardBrowsed = (isBrowsed: boolean): void => {
      let current = treeRef.current;
      current &&
        (isBrowsed
          ? current.setAttribute(DcKeyBrowsedAttribute, "")
          : current.removeAttribute(DcKeyBrowsedAttribute));
    },
    handlePointerDown = (): void => {
      blurredTargetRef.current = null;
      justPressedRef.current = true;
      setTimeout(() => (justPressedRef.current = false), 0);
    },
    revealNewSelection = (
      selectedIds: Set<string> | undefined,
      previousIdsRef: { current: Set<string> },
      testIdPrefix: string,
    ): (() => void) | undefined => {
      let current = previousIdsRef.current;
      previousIdsRef.current = selectedIds ?? new Set();
      let addedId = selectedIds
        ? [...selectedIds].find((id: string): boolean => !current.has(id))
        : undefined;
      if (addedId == null) return;
      revealed.row = revealSignature;
      let frameId = requestAnimationFrame((): void => {
        let rowElement = treeRef.current?.querySelector<HTMLElement>(
          `[data-testid="${testIdPrefix}-${CSS.escape(addedId)}"]`,
        );
        rowElement && revealRow(rowElement);
      });
      return (): void => cancelAnimationFrame(frameId);
    },
    selectedArtboards = artboards?.selected,
    previousArtboardsRef: { current: Set<string> } = (0, reactKeyboardEditActions.useRef)(
      new Set(),
    );
  (0, reactKeyboardEditActions.useEffect)(
    (): (() => void) | undefined => revealNewSelection(selectedArtboards, previousArtboardsRef, "dc-outline-artboard"),
    [selectedArtboards],
  );
  let selectedObjects = artboards?.selectedObjects,
    previousObjectsRef: { current: Set<string> } = (0, reactKeyboardEditActions.useRef)(
      new Set(),
    );
  (0, reactKeyboardEditActions.useEffect)(
    (): (() => void) | undefined => revealNewSelection(selectedObjects, previousObjectsRef, "dc-outline-object"),
    [selectedObjects],
  );
  (0, reactKeyboardEditActions.useEffect)((): (() => void) | undefined => {
    if (selectedTids.length === 0) {
      revealed.row = "";
      return;
    }
    if (revealed.row === revealSignature) return;
    let firstTid = selectedTids[0];
    if (
      !(ancestorMap.get(firstTid) ?? []).every(
        (ancestorTid: number): boolean => focusedExpanded.has(ancestorTid),
      )
    )
      return;
    let frameId = requestAnimationFrame((): void => {
      let rowElement = treeRef.current?.querySelector<HTMLElement>(
        `[data-testid="dc-outline-${firstTid}"]`,
      );
      rowElement && ((revealed.row = revealSignature), revealRow(rowElement));
    });
    return (): void => cancelAnimationFrame(frameId);
  }, [selectedTids, revealSignature, focusedExpanded, ancestorMap, artboards?.open]);
  (0, reactKeyboardEditActions.useEffect)(
    (): (() => void) => (): void => {
      revealed.row = "";
    },
    [revealed],
  );
  let listHeightRef: { current: number } = (0, reactKeyboardEditActions.useRef)(listHeight),
    resizeList = (delta: number): void =>
      setListHeight(
        Math.min(
          layersListMaxSize,
          Math.max(OutlineGlyphsConstant, listHeightRef.current + delta),
        ),
      ),
    visibleRows: OutlineRow[] = flattenOutlineRows(
      nodes,
      artboards,
      getExpanded,
    ),
    tabStopKey: string | null = ((): string | null => {
      let values = new Set(
        visibleRows.map((row): string => row.key),
      );
      if (cursorKey != null && values.has(cursorKey)) return cursorKey;
      let selectedKey: string | null =
        selectedTids.length > 0
          ? outlineElementRowKey(focusedArtboard, selectedTids[0])
          : null;
      if (selectedKey != null && values.has(selectedKey)) return selectedKey;
      let selectedObject = artboards?.objects.find(
        (objectItem): boolean => artboards.selectedObjects.has(objectItem.id),
      );
      if (selectedObject) return outlineObjectRowKey(selectedObject.id);
      let selectedRow = artboards?.rows.find(
        (artboardRow): boolean => artboards.selected.has(artboardRow.file),
      );
      return selectedRow
        ? OutlineTreeHandler(selectedRow.file)
        : (visibleRows[0]?.key ?? null);
    })(),
    focusRow = (key: string | null): void => {
      setCursor(key);
      let rowElement = findRowElement(key);
      rowElement &&
        (rowElement.focus({
          preventScroll: true,
        }),
        scrollOutlineRowIntoView(treeRef.current, rowElement));
    },
    setRowOpen = (row: OutlineRow, isOpen: boolean): void => {
      if (row.tid == null) {
        row.file != null && artboards?.onToggleOpen(row.file, isOpen);
        return;
      }
      let tid = row.tid;
      updateExpanded(row.file, (expanded: Set<number>): Set<number> => {
        if (expanded.has(tid) === isOpen) return expanded;
        let values = new Set(expanded);
        isOpen ? values.add(tid) : values.delete(tid);
        return values;
      });
    },
    activateRow = (row: OutlineRow, isMultiSelect: boolean): boolean | undefined => {
      setCursor(row.key);
      if (row.object != null)
        return !artboards ||
          (!isMultiSelect && artboards.selectedObjects.has(row.object))
          ? false
          : (artboards.onSelectObject(row.object, isMultiSelect), true);
      if (artboards && isMultiSelect && row.tid == null && row.file != null) {
        artboards.onToggleSelected(row.file);
        return true;
      }
      if (
        artboards &&
        row.file != null &&
        row.file !== artboards.focused
      ) {
        let cursor = artboards.cursor,
          refocusStamp =
            (refocusStampRef.current =
            cursor.refocusAt =
              Date.now()),
          clearRefocus = (): void => {
            cursor.refocusAt === refocusStamp && (cursor.refocusAt = 0);
          };
        document.addEventListener("pointerdown", clearRefocus, {
          capture: true,
          once: true,
        });
        window.setTimeout(
          (): void =>
            document.removeEventListener(
              "pointerdown",
              clearRefocus,
              {
                capture: true,
              },
            ),
          OutlineRenameLimit,
        );
        row.tid == null
          ? artboards.onFocus(row.file)
          : artboards.onSelectIn(row.file, row.tid);
        return true;
      }
      // 运行时保证：对象行在上面就已返回；这里的两处 file 都来自画板行，保持原实现。
      return row.tid == null
        ? artboards?.selected.has(row.file!)
          ? false
          : (artboards?.onFocus(row.file!), true)
        : !isMultiSelect && selectedTids.includes(row.tid)
          ? false
          : (onSelect(row.tid, isMultiSelect), true);
    },
    handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (
        event.altKey ||
        ((event.metaKey || event.ctrlKey) && event.key !== " ")
      )
        return;
      // 运行时保证：键盘事件的 target 是树里的元素节点。
      let target = event.target as HTMLElement,
        ancestor = target.closest<HTMLElement>('[role="treeitem"]');
      if (!ancestor || !event.currentTarget.contains(ancestor)) return;
      let rowIndex = visibleRows.findIndex(
        (row): boolean => row.key === ancestor.dataset.rowKey,
      );
      if (rowIndex < 0) return;
      let currentRow = visibleRows[rowIndex],
        isRowFocused = target === ancestor,
        lastIndex = visibleRows.length - 1;
      if (isContextMenuShortcut(event)) {
        event.preventDefault();
        !event.repeat &&
          contextMenu === null &&
          ancestor.dispatchEvent(
            new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
            }),
          );
        return;
      }
      switch (event.key) {
        case "ArrowDown":
          focusRow(visibleRows[Math.min(rowIndex + 1, lastIndex)].key);
          break;
        case "ArrowUp":
          focusRow(visibleRows[Math.max(rowIndex - 1, 0)].key);
          break;
        case "Home":
          focusRow(visibleRows[0].key);
          break;
        case "End":
          focusRow(visibleRows[lastIndex].key);
          break;
        case "ArrowRight":
          currentRow.expandable && !currentRow.open
            ? setRowOpen(currentRow, true)
            : currentRow.open &&
              rowIndex < lastIndex &&
              focusRow(visibleRows[rowIndex + 1].key);
          break;
        case "ArrowLeft":
          currentRow.open
            ? setRowOpen(currentRow, false)
            : currentRow.parentKey != null && focusRow(currentRow.parentKey);
          break;
        case " ":
          if (
            !isRowFocused ||
            (!event.repeat &&
              !activateRow(
                currentRow,
                event.shiftKey || event.metaKey || event.ctrlKey,
              ))
          )
            return;
          break;
        case "Enter":
          if (
            !isRowFocused ||
            event.shiftKey ||
            (!event.repeat && !activateRow(currentRow, false))
          )
            return;
          break;
        default:
          return;
      }
      event.key !== " " && event.key !== "Enter" && setKeyboardBrowsed(true);
      event.preventDefault();
    };
  (0, reactKeyboardEditActions.useLayoutEffect)((): void => {
    if (
      !artboardCursor ||
      artboardCursor.refocusAt === 0 ||
      artboardCursor.refocusAt === refocusStampRef.current
    )
      return;
    let activeElement = document.activeElement;
    if (
      Date.now() - artboardCursor.refocusAt > OutlineRenameLimit ||
      (activeElement != null &&
        activeElement !== document.body &&
        activeElement.closest('[data-testid="dc-outline"]') == null)
    ) {
      artboardCursor.refocusAt = 0;
      return;
    }
    let rowElement =
      artboardCursor.key != null ? findRowElement(artboardCursor.key) : null;
    rowElement &&
      ((artboardCursor.refocusAt = 0),
      rowElement.focus({
        preventScroll: true,
      }),
      scrollOutlineRowIntoView(treeRef.current, rowElement));
  });
  let onHoverRef: { current: (tid: number | null) => void } = (0, reactKeyboardEditActions.useRef)(
    onHover,
  );
  (0, reactKeyboardEditActions.useEffect)((): void => {
    onHoverRef.current = onHover;
  });
  (0, reactKeyboardEditActions.useEffect)(
    (): (() => void) => (): void => onHoverRef.current(null),
    [],
  );
  let lastFocusedRowRef: { current: { key: string; index: number } | null } = (0, reactKeyboardEditActions.useRef)(null);
  (0, reactKeyboardEditActions.useLayoutEffect)((): void => {
    let current = lastFocusedRowRef.current,
      activeElement = document.activeElement;
    if (
      current != null &&
      (activeElement == null ||
        activeElement === document.body) &&
      visibleRows.length > 0 &&
      !visibleRows.some((row): boolean => row.key === current.key)
    ) {
      let wasKeyBrowsed =
        treeRef.current?.hasAttribute(DcKeyBrowsedAttribute) === true;
      focusRow(visibleRows[Math.min(current.index, visibleRows.length - 1)].key);
      setKeyboardBrowsed(wasKeyBrowsed);
    }
    let focusedElement = document.activeElement,
      focusedKey =
        focusedElement != null && treeRef.current?.contains(focusedElement)
          ? focusedElement
              .closest<HTMLElement>('[role="treeitem"]')
              ?.getAttribute("data-row-key")
          : null,
      focusedIndex: number =
        focusedKey != null
          ? visibleRows.findIndex(
              (row): boolean => row.key === focusedKey,
            )
          : -1;
    lastFocusedRowRef.current =
      focusedKey != null && focusedIndex >= 0
        ? {
            key: focusedKey,
            index: focusedIndex,
          }
        : null;
  });
  let renderNode = (
      node: OutlineEntry,
      depth: number,
      position: OutlineRowPosition,
      artboardKey: string | null = null,
    ): React.ReactNode => {
      let treeKey: string | null = artboardKey ?? focusedArtboard,
        isOpen = getExpanded(treeKey).has(node.tid),
        hasChildren = node.children.length > 0,
        rowKey = outlineElementRowKey(
          treeKey,
          node.tid,
        ),
        isSelected =
          artboardKey == null
            ? selectedTids.includes(node.tid)
            : (artboards?.selectedIn[artboardKey] ?? []).includes(node.tid),
        isDropTarget = artboardKey == null && dropTarget?.tid === node.tid,
        isHighlighted =
          isSelected || (isDropTarget && dropTarget?.position === "into"),
        isDimmed = node.hidden || node.grayed === true,
        isComponent = node.component != null,
        labelText = node.detail
          ? `${uiNodeLabel(node)} ${node.detail}`
          : uiNodeLabel(node),
        glyphIcon: OutlineGlyphIcon | undefined = node.glyph
          ? ChromeToolIconsColumnRowTextConfig[node.glyph]
          : undefined,
        directive =
          artboardKey == null ? directiveState?.[node.tid] : undefined,
        directiveBadge: string | null =
          node.tag === "sc-if" && directive?.on != null
            ? directive.on
              ? "on"
              : "off"
            : node.tag === "sc-for" && directive?.count != null
              ? directive.count === 0
                ? "empty"
                : directive.count === 1
                  ? "1 item"
                  : `${directive.count} items`
              : null;
      return (() => {
        const NodeRowTag = "div";
        const nodeRowProps = {
          children: [
            isDropTarget && dropTarget?.position === "before" && (
              <div
                className={"h-0.5 rounded-[1px] bg-fill-accent"}
                style={{
                  marginLeft:
                    treeRowBaseIndent +
                    depth * treeIndentPerLevel +
                    treeToggleColumnWidth,
                }}
              />
            ),
            <div
              role={"treeitem"}
              aria-level={depth + 1}
              aria-posinset={position.index + 1}
              aria-setsize={position.count}
              aria-expanded={hasChildren ? isOpen : undefined}
              aria-selected={isHighlighted}
              aria-label={[
                uiNodeLabel(node),
                isComponent ? "component" : null,
                directiveBadge,
                node.detail,
                node.hidden ? "hidden" : null,
              ]
                .filter(
                  (part): boolean =>
                    part != null && part !== "",
                )
                .join(", ")}
              tabIndex={rowKey === tabStopKey ? 0 : -1}
              data-row-key={rowKey}
              className={cn(
                outlineRowClassName,
                isHighlighted
                  ? selectedRowClasses
                  : outlineGhostButtonClassName,
              )}
              style={{
                paddingLeft:
                  treeRowBaseIndent +
                  depth * treeIndentPerLevel,
              }}
              onFocus={(event: React.FocusEvent<HTMLDivElement>): void => {
                event.target === event.currentTarget &&
                  (setCursor(rowKey),
                  onHover(artboardKey == null ? node.tid : null));
              }}
              onClick={(event: React.MouseEvent<HTMLDivElement>): void => {
                let isMultiSelect =
                    event.shiftKey || event.metaKey || event.ctrlKey,
                  rowEntry = visibleRows.find(
                    (row): boolean => row.key === rowKey,
                  );
                (event.detail === 0 &&
                  rowEntry &&
                  activateRow(rowEntry, isMultiSelect)) ||
                  (artboardKey != null
                    ? artboards?.onSelectIn(artboardKey, node.tid)
                    : onSelect(node.tid, isMultiSelect));
              }}
              onDoubleClick={(event: React.MouseEvent<HTMLDivElement>): void => {
                !onRename ||
                  artboardKey != null ||
                  (event.stopPropagation(),
                  setRenamingTid(node.tid),
                  setRenameDraft(node.userLabel ?? ""));
              }}
              onContextMenu={(event: React.MouseEvent<HTMLDivElement>): void => {
                if (!contextActions || artboardKey != null) return;
                event.preventDefault();
                selectedTids.includes(node.tid) ||
                  onSelect(node.tid, false, "contextmenu");
                let menuItems = contextActions(node.tid);
                menuItems.length !== 0 &&
                  setContextMenu({
                    ...OutlineGlyphsNativeEvent(event),
                    items: menuItems.map(OutlineGlyphsLabel),
                    get label() { return uiMessage("inspector.dcOutline.actions", { node: String(uiNodeLabel(node)) }); },
                  });
              }}
              onMouseEnter={(): void => {
                onHover(artboardKey == null ? node.tid : null);
              }}
              data-testid={
                artboardKey == null
                  ? `dc-outline-${node.tid}`
                  : `dc-outline-in-${artboardKey}-${node.tid}`
              }
              data-tag={node.tag}
              draggable={!!onMove && artboardKey == null && renamingTid !== node.tid}
              onDragStart={(event: React.DragEvent<HTMLDivElement>): void => {
                if (artboardKey != null) {
                  event.preventDefault();
                  return;
                }
                setDraggingTid(node.tid);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(node.tid));
              }}
              onDragEnd={(): void => {
                setDraggingTid(null);
                setDropTarget(null);
              }}
              onDragOver={(event: React.DragEvent<HTMLDivElement>): void => {
                if (
                  artboardKey != null ||
                  draggingTid == null ||
                  draggingTid === node.tid
                )
                  return;
                event.preventDefault();
                let bounds =
                    event.currentTarget.getBoundingClientRect(),
                  pointerRatio =
                    (event.clientY - bounds.top) / bounds.height,
                  dropPosition =
                    pointerRatio < 0.25
                      ? "before"
                      : pointerRatio > 0.75
                        ? "after"
                        : "into";
                setDropTarget(
                  (prevTarget: OutlineDropTarget | null): OutlineDropTarget =>
                    prevTarget?.tid === node.tid && prevTarget.position === dropPosition
                      ? prevTarget
                      : {
                          tid: node.tid,
                          position: dropPosition,
                        },
                );
              }}
              onDrop={(event: React.DragEvent<HTMLDivElement>): void => {
                artboardKey == null &&
                  (event.preventDefault(),
                  draggingTid != null &&
                    dropTarget &&
                    draggingTid !== dropTarget.tid &&
                    onMove?.(draggingTid, dropTarget.tid, dropTarget.position),
                  setDraggingTid(null),
                  setDropTarget(null));
              }}
            >
              {hasChildren ? (<Button
                  variant={"ghost"}
                  size={"xs"}
                  iconOnly={true}
                  tooltip={false}
                  aria-label={(isOpen ? uiMessage("inspector.dcOutline.collapse") : uiMessage("inspector.dcOutline.expand")) + labelText}
                  aria-expanded={isOpen}
                  tabIndex={-1}
                  className={"shrink-0"}
                  icon={
                    <Icon
                      name={"CaretRight"}
                      size={"xs"}
                      className={cn(
                        "text-muted transition-transform duration-fast",
                        isOpen ? "rotate-90" : "rotate-0",
                      )}
                    />
                  }
                  onClick={(event: React.MouseEvent<HTMLButtonElement>): void => {
                    event.stopPropagation();
                    updateExpanded(treeKey, (prevExpanded: Set<number>): Set<number> => {
                      let values = new Set(prevExpanded);
                      values.has(node.tid)
                        ? values.delete(node.tid)
                        : values.add(node.tid);
                      return values;
                    });
                  }}
                  onDoubleClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                    event.stopPropagation()
                  }
                />) : (<span
                  aria-hidden={true}
                  className={"shrink-0"}
                  style={{
                    width: treeToggleColumnWidth,
                  }}
                />)}
              {glyphIcon ? (<OutlineIconGlyph
                  icon={glyphIcon}
                  dimmed={isDimmed}
                  ink={
                    isComponent
                      ? OutlineGlyphsColorConfig.color
                      : undefined
                  }
                />) : (<OutlineElementGlyph dimmed={isDimmed} />)}
              {renamingTid === node.tid && artboardKey == null ? (<TextInput
                  size={"sm"}
                  fullWidth={false}
                  className={"min-w-0 flex-1"}
                  aria-label={uiMessage("inspector.dcOutline.layerName")}
                  autoFocus={true}
                  value={renameDraft}
                  placeholder={uiNodeLabel(node)}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
                    setRenameDraft(event.target.value)
                  }
                  onClick={(event: React.MouseEvent<HTMLInputElement>): void =>
                    event.stopPropagation()
                  }
                  onDoubleClick={(event: React.MouseEvent<HTMLInputElement>): void =>
                    event.stopPropagation()
                  }
                  onContextMenu={(event: React.MouseEvent<HTMLInputElement>): void =>
                    event.stopPropagation()
                  }
                  onFocus={(event: React.FocusEvent<HTMLInputElement>): void =>
                    event.currentTarget.select()
                  }
                  onBlur={(): void => setRenamingTid(null)}
                  onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
                    if (event.key === "Enter") {
                      let trimmedName = renameDraft.trim();
                      trimmedName
                        ? onRename?.(node.tid, trimmedName)
                        : node.userLabel && onRename?.(node.tid, "");
                      setRenamingTid(null);
                    } else event.key === "Escape" && setRenamingTid(null);
                    event.stopPropagation();
                  }}
                />) : (<span
                  className={cn(
                    "min-w-0 flex-initial truncate",
                    outlineSelectedRowForcedColorsClassName,
                    OutlineGlyphsScForScIfDcImportSet.has(
                      node.tag,
                    ) &&
                      !isComponent &&
                      "italic",
                    isDimmed ? "opacity-50" : "opacity-100",
                  )}
                  style={
                    isComponent ? OutlineGlyphsColorConfig : undefined
                  }
                  title={node.component?.ref}
                >
                  {uiNodeLabel(node)}
                </span>)}
              {directiveBadge != null && (<Badge
                  variant={"neutral"}
                  size={"xxs"}
                  className={cn(
                    "ml-1.5 shrink-0",
                    isDimmed ? "opacity-50" : "opacity-100",
                  )}
                >
                  {directiveBadge}
                </Badge>)}
              {renamingTid !== node.tid && (<span
                  className={cn(
                    "mx-1.5 min-w-0 flex-auto shrink-[9999] truncate",
                    outlineSelectedRowForcedColorsClassName,
                    !isComponent && "text-muted",
                    isDimmed
                      ? "opacity-50"
                      : isComponent
                        ? "opacity-60"
                        : "opacity-100",
                  )}
                  style={
                    isComponent ? OutlineGlyphsColorConfig : undefined
                  }
                  title={node.component?.ref}
                >
                  {node.detail ?? ("")}
                </span>)}
              {!node.noHide && artboardKey == null && onToggleHidden && (<Button
                  variant={"ghost"}
                  size={"xs"}
                  iconOnly={true}
                  icon={
                    <Icon
                      name={node.hidden ? "EyeSlash" : "Eye"}
                      size={"xs"}
                      className={
                        "text-muted group-hover/eye:text-primary group-focus-visible/eye:text-primary"
                      }
                    />
                  }
                  aria-label={(node.hidden ? uiMessage("inspector.dcOutline.show2") : uiMessage("inspector.dcOutline.hide")) + labelText}
                  tooltip={node.hidden ? (uiMessage("inspector.dcOutline.show")) : ("Hide")}
                  tabIndex={rowKey === tabStopKey ? 0 : -1}
                  className={cn(
                    "group/eye shrink-0",
                    node.hidden
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 focus-visible:opacity-100",
                  )}
                  onClick={(event: React.MouseEvent<HTMLButtonElement>): void => {
                    event.stopPropagation();
                    onToggleHidden(node.tid, !node.hidden);
                  }}
                  onDoubleClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                    event.stopPropagation()
                  }
                />)}
            </div>,
            isDropTarget && dropTarget?.position === "after" && (
              <div
                className={"h-0.5 rounded-[1px] bg-fill-accent"}
                style={{
                  marginLeft:
                    treeRowBaseIndent +
                    depth * treeIndentPerLevel +
                    treeToggleColumnWidth,
                }}
              />
            ),
            isOpen &&
              hasChildren &&
              node.children.map(
                (child: OutlineEntry, childIndex: number): React.ReactNode =>
                  renderNode(
                    child,
                    depth + 1,
                    {
                      index: childIndex,
                      count: node.children.length,
                    },
                    artboardKey,
                  ),
              ),
          ],
        } as const;
        const nodeRowKey = artboardKey == null ? node.tid : `${artboardKey}:${node.tid}`;
        return <NodeRowTag key={nodeRowKey} {...nodeRowProps} />;
      })();
    },
    renderObjectRow = (objectItem: OutlineObjectRow, index: number): React.ReactNode => {
      if (!artboards) return null;
      let rowKey = outlineObjectRowKey(objectItem.id),
        isSelected = artboards.selectedObjects.has(objectItem.id);
      return (() => {
        const ObjectRowTag = "div";
        const objectRowProps = {
          role: "treeitem",
          "aria-level": 1,
          "aria-posinset": index + 1,
          "aria-setsize": artboards.objects.length + artboards.rows.length,
          "aria-selected": isSelected,
          "aria-label": objectItem.detail
            ? `${uiNodeLabel(objectItem)}, ${objectItem.detail}`
            : uiNodeLabel(objectItem),
          tabIndex: rowKey === tabStopKey ? 0 : -1,
          "data-row-key": rowKey,
          className: cn(
            outlineRowClassName,
            isSelected
              ? selectedRowClasses
              : outlineGhostButtonClassName,
          ),
          style: {
            paddingLeft: treeRowBaseIndent,
          },
          onFocus: (event: React.FocusEvent<HTMLDivElement>): void => {
            event.target === event.currentTarget &&
              (setCursor(rowKey), onHover(null));
          },
          onClick: (event: React.MouseEvent<HTMLDivElement>): void => {
            let isMultiSelect =
                event.shiftKey || event.metaKey || event.ctrlKey,
              rowEntry = visibleRows.find(
                (row): boolean => row.key === rowKey,
              );
            (event.detail === 0 &&
              rowEntry &&
              activateRow(rowEntry, isMultiSelect)) ||
              artboards.onSelectObject(objectItem.id, isMultiSelect);
          },
          onContextMenu: (event: React.MouseEvent<HTMLDivElement>): void => {
            if (!artboards.objectContextActions) return;
            event.preventDefault();
            let menuItems = artboards.objectContextActions(objectItem.id);
            menuItems.length !== 0 &&
              setContextMenu({
                ...OutlineGlyphsNativeEvent(event),
                items: menuItems.map(OutlineGlyphsLabel),
                get label() { return uiMessage("inspector.dcOutline.actions", { node: String(uiNodeLabel(objectItem)) }); },
              });
          },
          onMouseEnter: (): void => onHover(null),
          "data-testid": `dc-outline-object-${objectItem.id}`,
          children: [
            <span
              aria-hidden={true}
              className={"shrink-0"}
              style={{
                width: treeToggleColumnWidth,
              }}
            />,
            <OutlineIconGlyph
              icon={ChromeToolIconsNoteTitleRectConfig[objectItem.glyph]}
              dimmed={false}
            />,
            <span
              className={cn(
                "min-w-0 flex-initial truncate",
                outlineSelectedRowForcedColorsClassName,
              )}
            >
              {uiNodeLabel(objectItem)}
            </span>,
            <span
              className={cn(
                "mx-1.5 min-w-0 flex-auto shrink-[9999] truncate text-muted",
                outlineSelectedRowForcedColorsClassName,
              )}
              title={objectItem.detailTitle}
            >
              {objectItem.detail ?? ("")}
            </span>,
          ],
        } as const;
        const objectRowKey = objectItem.id;
        return <ObjectRowTag key={objectRowKey} {...objectRowProps} />;
      })();
    };
  return (
    <CdsIsland
      density={"compact"}
      className={cn(
        "relative flex flex-col",
        fill ? "min-h-0 flex-1" : "shrink-0 border-b",
      )}
    >
      <DeferredTooltipProvider>
        <div
          ref={treeRef}
          role={"tree"}
          aria-label={uiMessage("inspector.dcOutline.layers")}
          aria-multiselectable={"true"}
          className={cn(
            "overflow-y-auto px-1.5 pb-0.5 pt-1.5",
            ChromeScrollbarLabel,
            fill && "min-h-0 flex-1",
          )}
          style={
            fill
              ? undefined
              : {
                  height: listHeight,
                }
          }
          onKeyDown={handleKeyDown}
          onMouseLeave={(): void => onHover(null)}
          onPointerDown={handlePointerDown}
          onMouseDown={handlePointerDown}
          onFocus={(event: React.FocusEvent<HTMLDivElement>): void => {
            // 运行时保证：焦点事件的 target / relatedTarget 是文档里的元素节点。
            let ancestor = (event.target as HTMLElement).closest('[role="treeitem"]'),
              rowKey = ancestor?.getAttribute("data-row-key"),
              rowIndex =
                rowKey != null
                  ? visibleRows.findIndex(
                      (row): boolean => row.key === rowKey,
                    )
                  : -1;
            rowKey != null &&
              rowIndex >= 0 &&
              (lastFocusedRowRef.current = {
                key: rowKey,
                index: rowIndex,
              });
            if (ancestor != null) {
              let relatedTarget = event.relatedTarget as Element | null,
                isRestoredFocus =
                  blurredTargetRef.current === event.target &&
                  (relatedTarget == null ||
                    !relatedTarget.isConnected ||
                    relatedTarget.closest(
                      OutlineGlyphsResolvedValue,
                    ) != null);
              blurredTargetRef.current = null;
              justPressedRef.current ? setKeyboardBrowsed(false) : isRestoredFocus || setKeyboardBrowsed(true);
            }
          }}
          onBlur={(event: React.FocusEvent<HTMLDivElement>): void => {
            // 运行时保证：焦点事件的 relatedTarget 是文档里的元素节点或其空值。
            if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
            let ownerDocument = event.currentTarget.ownerDocument,
              relatedTarget = event.relatedTarget as Element | null;
            blurredTargetRef.current =
              !ownerDocument.hasFocus() ||
              hasBlockingOverlay(ownerDocument) ||
              relatedTarget?.closest(OutlineGlyphsResolvedValue) !=
                null
                ? event.target
                : null;
            lastFocusedRowRef.current = null;
            onHover(null);
          }}
          onScroll={(event: React.UIEvent<HTMLDivElement>): void => {
            scrollState &&
              !isRestoringScrollRef.current &&
              ((scrollState.current = event.currentTarget.scrollTop),
              (needsScrollRestoreRef.current = false));
          }}
          data-testid={"dc-outline"}
        >
          {artboards?.objects.map(renderObjectRow)}
          {artboards ? (artboards.rows.map(
              (artboardRow: OutlineArtboardRow, rowIndex: number): React.ReactNode => {
                let isFocused = artboardRow.file === artboards.focused,
                  rowKey = OutlineTreeHandler(
                    artboardRow.file,
                  ),
                  fileNodes: OutlineEntry[] = isFocused
                    ? nodes
                    : artboards.trees[artboardRow.file],
                  hasNodes = fileNodes != null && fileNodes.length > 0,
                  isOpen =
                    hasNodes && artboards.open.has(artboardRow.file),
                  isCover = artboards.cover === artboardRow.file,
                  isComponent =
                    artboards.components?.has(artboardRow.file) === true,
                  unreadableId: string | undefined =
                    artboards.trees[artboardRow.file] === null
                      ? idPrefix + "-unreadable-" + String(rowIndex)
                      : undefined;
                return (() => {
                  const ArtboardRowTag = "div";
                  const artboardRowProps = {
                    children: [
                      <div
                        role={"treeitem"}
                        aria-level={1}
                        aria-posinset={artboards.objects.length + rowIndex + 1}
                        aria-setsize={
                          artboards.objects.length + artboards.rows.length
                        }
                        aria-expanded={hasNodes ? isOpen : undefined}
                        aria-selected={artboards.selected.has(artboardRow.file)}
                        aria-current={isFocused || undefined}
                        aria-label={
                          uiNodeLabel(artboardRow) + (isComponent ? uiMessage("inspector.dcOutline.component") : "") + (isCover ? uiMessage("inspector.dcOutline.thumbnail") : "")
                        }
                        aria-describedby={unreadableId}
                        tabIndex={rowKey === tabStopKey ? 0 : -1}
                        data-row-key={rowKey}
                        className={cn(
                          outlineRowClassName,
                          artboards.selected.has(artboardRow.file)
                            ? selectedRowSecondaryClasses
                            : outlineGhostButtonClassName,
                        )}
                        style={{
                          paddingLeft: treeRowBaseIndent,
                        }}
                        onFocus={(event: React.FocusEvent<HTMLDivElement>): void => {
                          event.target === event.currentTarget &&
                            (setCursor(rowKey), onHover(null));
                        }}
                        onClick={(event: React.MouseEvent<HTMLDivElement>): void => {
                          let isMultiSelect =
                              event.shiftKey ||
                              event.metaKey ||
                              event.ctrlKey,
                            rowEntry = visibleRows.find(
                              (row): boolean =>
                                row.key === rowKey,
                            );
                          (event.detail === 0 &&
                            rowEntry &&
                            activateRow(rowEntry, isMultiSelect)) ||
                            (isMultiSelect
                              ? artboards.onToggleSelected(artboardRow.file)
                              : artboards.onFocus(artboardRow.file));
                        }}
                        onContextMenu={(event: React.MouseEvent<HTMLDivElement>): void => {
                          if (!artboards.contextActions) return;
                          event.preventDefault();
                          let menuItems = artboards.contextActions(
                            artboardRow.file,
                          );
                          menuItems.length !== 0 &&
                            setContextMenu({
                              ...OutlineGlyphsNativeEvent(event),
                              items: menuItems.map(OutlineGlyphsLabel),
                              get label() { return uiMessage("inspector.dcOutline.actions", { node: String(uiNodeLabel(artboardRow)) }); },
                            });
                        }}
                        data-testid={`dc-outline-artboard-${artboardRow.file}`}
                      >
                        {hasNodes ? (<Button
                            variant={"ghost"}
                            size={"xs"}
                            iconOnly={true}
                            tooltip={false}
                            aria-label={
                              (isOpen ? uiMessage("inspector.dcOutline.collapse") : uiMessage("inspector.dcOutline.expand")) + uiNodeLabel(artboardRow)
                            }
                            aria-expanded={isOpen}
                            tabIndex={-1}
                            className={"shrink-0"}
                            icon={
                              <Icon
                                name={"CaretRight"}
                                size={"xs"}
                                className={cn(
                                  "text-muted transition-transform duration-fast",
                                  isOpen ? "rotate-90" : "rotate-0",
                                )}
                              />
                            }
                            onClick={(event: React.MouseEvent<HTMLButtonElement>): void => {
                              event.stopPropagation();
                              artboards.onToggleOpen(artboardRow.file, !isOpen);
                            }}
                            onDoubleClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                              event.stopPropagation()
                            }
                          />) : (<span
                            aria-hidden={true}
                            className={"shrink-0"}
                            style={{
                              width: treeToggleColumnWidth,
                            }}
                          />)}
                        <div
                          className={"flex min-w-0 flex-auto items-center"}
                        >
                          <OutlineIconGlyph
                            icon={
                              ChromeToolIconsColumnRowTextConfig.frame
                            }
                            dimmed={false}
                            ink={
                              isComponent
                                ? OutlineGlyphsColorConfig.color
                                : undefined
                            }
                          />
                          {artboards.renaming === artboardRow.file ? (<OutlineRenameInput
                              label={uiNodeLabel(artboardRow)}
                              onDone={(
                                newName?: string | null,
                                shouldRefocus?: boolean,
                              ): void => {
                                artboards.onRename?.(artboardRow.file, newName);
                                shouldRefocus &&
                                  findRowElement(rowKey)?.focus({
                                    preventScroll: true,
                                  });
                              }}
                            />) : (<span
                              className={cn(
                                "min-w-0 flex-auto truncate",
                                outlineSelectedRowForcedColorsClassName,
                              )}
                              style={
                                isComponent
                                  ? OutlineGlyphsColorConfig
                                  : undefined
                              }
                            >
                              {uiNodeLabel(artboardRow)}
                            </span>)}
                          {isCover && artboards.renaming !== artboardRow.file && (<Icon
                              name={"Image"}
                              size={"xs"}
                              data-testid={"dc-outline-cover"}
                              className={cn(
                                "mx-1.5 shrink-0 text-muted",
                                outlineSelectedRowForcedColorsClassName,
                              )}
                            />)}
                          {unreadableId != null && (<span id={unreadableId} hidden={true}>
                              {CanTReadThisArtboardSFileAskMessage()}
                            </span>)}
                        </div>
                      </div>,
                      isOpen &&
                        fileNodes.map(
                          (child: OutlineEntry, childIndex: number): React.ReactNode =>
                            renderNode(
                              child,
                              1,
                              {
                                index: childIndex,
                                count: fileNodes.length,
                              },
                              isFocused ? null : artboardRow.file,
                            ),
                        ),
                    ],
                  } as const;
                  const artboardRowKey = artboardRow.file;
                  return <ArtboardRowTag key={artboardRowKey} {...artboardRowProps} />;
                })();
              },
            )) : (nodes.length === 0 ? (<div className={"px-3.5 py-2.5 text-caption text-muted"}>
              {uiMessage("inspector.dcOutline.noElementsYet")}
            </div>) : (nodes.map(
              (node: OutlineEntry, index: number): React.ReactNode =>
                renderNode(node, 0, {
                  index: index,
                  count: nodes.length,
                }),
            )))}
          <FloatingScrollbar />
        </div>
      </DeferredTooltipProvider>
      {!fill && (<ComponentsSelectionPointsComponent
          side={"bottom"}
          aria-label={uiMessage("inspector.dcOutline.resizeLayersList")}
          aria-valuenow={listHeight}
          aria-valuemin={OutlineGlyphsConstant}
          aria-valuemax={layersListMaxSize}
          className={"z-10 [--cds-ring-inner:1px] [--cds-ring-outer:0px]"}
          onResizeStart={(): void => {
            listHeightRef.current = listHeight;
          }}
          onResize={resizeList}
          onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>): void => {
            (event.key.startsWith("Arrow") ||
              event.key === "Enter" ||
              event.key === " ") &&
              event.stopPropagation();
          }}
        />)}
      <EditorMenu
        at={contextMenu}
        onClose={(): void => setContextMenu(null)}
        items={contextMenu?.items ?? []}
        minWidth={180}
        label={contextMenu?.label}
        focusFirstItem={contextMenu?.keyboard}
        owner={OutlineValue}
      />
    </CdsIsland>
  );
}
export {
  DcOutline,
  nativeContextMenuTimeout,
  OutlineDcOutlineConstant,
  OutlineDcOutlineLongSuppressDelay,
  OutlineDcOutlineHandler,
  OutlineDcOutlineRemoveEventListener,
  OutlineDcOutlineTarget,
};
export function set_nativeContextMenuTimeout(timeoutId: any): any {
  nativeContextMenuTimeout = timeoutId;
  return timeoutId;
}
export function installEditorOutlineDcOutline(): () => void {
  return () => {
    initializePlatformCdsIsland();
    // 保持原实现：非元素目标的 closest 不存在，可选调用会兜住并返回 false。
    OutlineDcOutlineHandler = (target?: EventTarget | null): boolean =>
      (target as Element | null)?.closest?.(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
      ) != null;
    nativeContextMenuTimeout = null;
  };
}
