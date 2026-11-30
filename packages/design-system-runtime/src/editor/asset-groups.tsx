import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import type * as Editor from "../contracts/editor-runtime";
import type * as Model from "../contracts";
import type * as Application from "../contracts/application";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace } from "../dependencies";
import { resolvedAssetFileBytes, reactAssetGroups, reactDomAssetGroups, useAssetThumbnailSources } from "./asset-thumbnails";
import {
  assetSpecsSnapshot,
  assetTypeBadgeLabel,
  formatInitialAssetSpecs,
  isReversedAssetName,
  resolveAssetSurface,
  subscribeAssetSpecs,
} from "./asset-metadata";
import { commentTargetId, commentTargetProps, UNCOMMENTABLE_PROPS } from "./comment-anchors";
import { EditableName } from "./editable-name";
import { MarkdownEditor } from "./markdown-editor";
import { RemoveRowButton } from "./row-context-menu";
import { SECTION_CARD_CLASS_NAME, SectionCard } from "./section-card";
import { assetGroupDisplayName } from "./view-model";
import { isWallAssetKind } from "../model/derive-system";
import { formatInlineBudgetBytes } from "../model/file-table";
import { toModuleNamespace } from "../module-helpers";
import { Button } from "../ui/buttons";
import { FILE_DROP_RING_CLASS, useFileDrop } from "../ui/file-drop";
import { Icon } from "../ui/interactions";
import { TextLink } from "../ui/links";
import { joinClassNames, KitIcon } from "../ui/property-icons";

var jsxAssetGroups: typeof import("react/jsx-runtime");
var ASSET_SELECTION_CLASS_NAME: string;
var assetFileSizeLabel: (bytes: number | undefined) => string;
var MIN_ASSET_TILE_SIZE: number;
var EMPTY_ASSET_SELECTION_SET: ReadonlySet<string>;
var stopAssetInputKeyPropagation: (
  event: React.SyntheticEvent<HTMLElement>,
) => void;
function isReversedLogoAsset(asset: Pick<Application.EditorAsset,"name">): boolean {
  return isReversedAssetName(asset.name);
}
function isFileIconAsset(asset: Pick<Application.EditorAsset,"kind">): boolean {
  return isWallAssetKind(asset.kind);
}
function assetKindLabel(asset: Pick<Application.EditorAsset,"kind"|"ext">): {
  label: string;
  icon: string;
} {
  if (asset.kind === "lottie") {
    return {
      label: assetTypeBadgeLabel(asset),
      icon: "Sparkles",
    };
  }
  if (asset.kind === "font") {
    return {
      get label() { return uiMessage("design-system.assetGroups.font"); },
      icon: "TextAa",
    };
  }
  if (asset.kind === "video") {
    return {
      get label() { return uiMessage("design-system.assetGroups.video"); },
      icon: "Play",
    };
  }
  if (asset.kind === "audio") {
    return {
      get label() { return uiMessage("design-system.assetGroups.audio"); },
      icon: "Voice",
    };
  }
  switch (asset.ext) {
    case "css":
    case "json":
      return {
        label: asset.ext.toUpperCase(),
        icon: "CodeBrackets",
      };
    case "js":
    case "ts":
    case "tsx":
    case "jsx":
    case "html":
      return {
        label: asset.ext.toUpperCase(),
        icon: "Code",
      };
    case "md":
    case "txt":
    case "pdf":
      return {
        label: asset.ext === "md" ? "Markdown" : asset.ext.toUpperCase(),
        icon: "BookText",
      };
    default:
      return {
        get label() { return asset.ext !== "" ? (asset.ext.toUpperCase()) : (uiMessage("design-system.assetGroups.file")); },
        icon: "File",
      };
  }
}
function assetGroupRelativePath(
  asset: Application.EditorAsset,
  group: Application.EditorAssetGroup,
): string {
  if (
    asset.path.startsWith(group.folder) &&
    asset.path.length > group.folder.length
  ) {
    return asset.path.slice(group.folder.length);
  } else {
    return asset.name;
  }
}
function assetGroupRenderTiles(
  groups: Application.EditorAssetGroup[],
  drag: Editor.AssetDragView | null,
): Map<string, Editor.AssetTile[]> {
  let groupTiles = new Map<string, Editor.AssetTile[]>(),
    draggedIds = new Set(drag?.ids ?? []),
    assetLookup = new Map<string, Application.EditorAsset>();
  for (let value of groups) {
    for (let asset of value.assets) {
      assetLookup.set(asset.path, asset);
    }
  }
  let dragSlots: Editor.AssetTile[] = (drag?.ids ?? []).flatMap((assetId) => {
      let entry = assetLookup.get(assetId);
      if (entry !== undefined) {
        return [
          {
            kind: "slot",
            a: entry,
          },
        ];
      } else {
        return [];
      }
    }),
    target = drag?.target ?? null;
  for (let value of groups) {
    let items: Editor.AssetTile[] = [];
    for (let asset of value.assets) {
      if (draggedIds.has(asset.path)) {
        if (target === null) {
          items.push({
            kind: "slot",
            a: asset,
          });
        }
        continue;
      }
      if (
        target !== null &&
        target.kind === "slot" &&
        target.group === value.name &&
        target.before === asset.path
      ) {
        items.push(...dragSlots);
      }
      items.push({
        kind: "asset",
        a: asset,
      });
    }
    if (
      target !== null &&
      target.kind !== "new" &&
      target.group === value.name &&
      (target.kind === "group" ||
        target.before === null ||
        !items.some((source): boolean => source.kind === "slot"))
    ) {
      items.push(...dragSlots);
    }
    groupTiles.set(value.name, items);
  }
  return groupTiles;
}
function AssetGroupsList({
  groups: groups,
  renderThumb: renderThumb,
  tiles: tiles,
  viewMode = "grid",
  density = "md",
  surface = "auto",
  files: files,
  storage: storage,
  onOpen: onOpen,
  onCopyPath: onCopyPath,
  onCopySvg: onCopySvg,
  onEditGroupReadme: onEditGroupReadme,
  onNavigateLink: onNavigateLink,
  footer: footer,
  headFor: headFor,
  onUpload: onUpload,
  onDropFiles: onDropFiles,
  onRename: onRename,
  reveal: reveal,
}: Editor.AssetGroupsListProps): React.ReactElement | null {
  useUiLocale();
  let memo = (reactAssetGroups as typeof React).useMemo(
      () =>
        groups.filter(
          (group): boolean =>
            group.assets.length > 0 || group.readme !== undefined,
        ),
      [groups],
    ),
    value = tiles?.drag ?? null,
    groupAssetMap = (reactAssetGroups as typeof React).useMemo(
      () => assetGroupRenderTiles(memo, value),
      [memo, value],
    ),
    groupLookup = (reactAssetGroups as typeof React).useMemo(
      () =>
        new Map(
          memo.flatMap((group) =>
            group.assets.map((asset) => [
              asset.path,
              {
                a: asset,
                g: group,
              },
            ]),
          ),
        ),
      [memo],
    );
  if (memo.length === 0 && footer === undefined) {
    return null;
  }
  let focusAssetId = tiles?.focusId ?? memo[0]?.assets[0]?.path ?? null,
    dropTarget = value?.target ?? null,
    isEditable = value !== null && tiles?.editable === true;
  return (
    <jsxAssetGroups.Fragment>
      {[
        memo.map((group, groupIndex) =>
          (() => {
            const _Element = AssetGroupGrid;
            const _elementProps = {
              group: group,
              items: groupAssetMap.get(group.name) ?? [],
              head: headFor?.(group),
              title: assetGroupDisplayName(group.name),
              renderThumb: renderThumb,
              tiles: tiles,
              viewMode: viewMode,
              density: density,
              surface: surface,
              files: files,
              storage: storage,
              tabStop: focusAssetId,
              wanted: reveal,
              onOpen: onOpen,
              onCopyPath: onCopyPath,
              onCopySvg: onCopySvg,
              onEditGroupReadme: onEditGroupReadme,
              onNavigateLink: onNavigateLink,
              onUpload: onUpload,
              onDropFiles: onDropFiles,
              onRename: onRename,
              targeted:
                dropTarget !== null &&
                dropTarget.kind !== "new" &&
                dropTarget.group === group.name,
              footer: groupIndex === memo.length - 1 ? footer : undefined,
            };
            const _elementKey = group.name;
            return <_Element key={_elementKey} {..._elementProps} />;
          })(),
        ),
        isEditable ? (
          <NewAssetGroupDropZone
            targeted={dropTarget?.kind === "new"}
            count={value!.ids.length}
          />
        ) : null,
        memo.length === 0 && footer !== undefined && footer !== null ? (
          <div
            className={SECTION_CARD_CLASS_NAME}
            data-testid={"ds-assets-pane"}
          >
            <div
              className={"ds-assets-foot ds-pad py-md"}
              {...UNCOMMENTABLE_PROPS}
            >
              {footer}
            </div>
          </div>
        ) : null,
        value !== null && tiles !== undefined ? (
          <AssetDragOverlay
            drag={value}
            tiles={tiles}
            lookup={groupLookup}
            surface={surface}
            renderThumb={renderThumb}
          />
        ) : null,
      ]}
    </jsxAssetGroups.Fragment>
  );
}
function NewAssetGroupDropZone({
  targeted: targeted,
  count: count,
}: {
  targeted: boolean;
  count: number;
}): React.ReactElement {
  useUiLocale();
  return (
    <div
      className={joinClassNames(
        "ds-newgroup flex min-h-24 items-center justify-center gap-sm rounded-card border-2 border-dashed border-app-accent/40 text-footnote text-secondary transition-colors",
        targeted && "border-app-accent bg-app-accent/5 text-accent",
      )}
      data-drop-zone={"new"}
      data-testid={"ds-newgroup-zone"}
      {...UNCOMMENTABLE_PROPS}
    >
      {[<KitIcon name={"FolderPlus"} size={14} />, <span className={"font-medium"}>{uiMessage("design-system.assetGroups.newSet")}</span>, targeted ? (
          <span className={"text-secondary"}>
            {["· ", String(count), " ", count === 1 ? (uiMessage("design-system.assetGroups.file2")) : (uiMessage("design-system.assetGroups.files2"))]}
          </span>
        ) : null]}
    </div>
  );
}
function AssetDragOverlay({
  drag: drag,
  tiles: tiles,
  lookup: lookup,
  surface = "auto",
  renderThumb: renderThumb,
}: Editor.AssetDragOverlayProps): React.ReactElement | null {
  useUiLocale();
  let entry = lookup.get(drag.lead);
  if (entry === undefined) {
    return null;
  }
  let value = isFileIconAsset(entry.a),
    overlaySize: number = value ? 64 : 28,
    draggedIds = drag.ids
      .filter((assetId): boolean => assetId !== drag.lead)
      .slice(0, 3)
      .map((assetId) => lookup.get(assetId))
      .filter((assetLookup): assetLookup is Editor.AssetLookup => assetLookup !== undefined),
    leadSurface = resolveAssetSurface(entry.a, surface);
  return (
    reactDomAssetGroups as typeof import("react-dom")
  ).createPortal(
    <div
      ref={tiles.ghostRef as React.Ref<HTMLDivElement>}
      className={"pointer-events-none fixed top-0 left-0 z-50"}
      data-testid={"ds-drag-ghost"}
      aria-hidden={"true"}
    >
      <div
        className={"absolute"}
        style={{
          left: -12,
          top: -overlaySize / 2,
          width: value ? overlaySize : undefined,
        }}
      >
        {[draggedIds.map((asset, stackIndex) =>
            (() => {
              const stackSurface = resolveAssetSurface(asset.a, surface);
              const StackElement = "div";
              const stackProps = {
                className:
                  "ds-ghost-tile absolute opacity-80" +
                  (isFileIconAsset(asset.a) ? " ds-asurf-" + stackSurface : ""),
                "data-tone": stackSurface,
                style: {
                  width: value ? overlaySize : 160,
                  height: value ? overlaySize : 28,
                  transform:
                    "translate(" +
                    String((draggedIds.length - stackIndex) * 6) +
                    "px," +
                    String((draggedIds.length - stackIndex) * 6) +
                    "px)",
                },
                children: isFileIconAsset(asset.a)
                  ? renderThumb(asset.a, stackSurface, "sm")
                  : null,
              };
              const stackKey = asset.a.path;
              return <StackElement key={stackKey} {...stackProps} />;
            })(),
          ), <div
            className={
              "ds-ghost-tile relative" +
              (value ? " ds-asurf-" + leadSurface : "")
            }
            data-tone={leadSurface}
            style={{
              width: value ? overlaySize : 160,
              height: value ? overlaySize : 28,
            }}
          >
            {value ? (renderThumb(entry.a, leadSurface, "sm")) : (<span
                className={"flex h-full items-center gap-sm px-md text-body"}
              >
                {[<KitIcon
                    name={assetKindLabel(entry.a).icon}
                    size={14}
                    className={"shrink-0 text-muted"}
                  />, <span className={"truncate font-mono"}>
                    {entry.a.name}
                  </span>]}
              </span>)}
          </div>, drag.ids.length > 1 ? (
            <span
              className={
                "absolute -top-2 -right-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-app-accent px-1.5 text-xs font-medium text-app-accent-fg shadow-sm"
              }
              data-testid={"ds-drag-count"}
            >
              {drag.ids.length}
            </span>
          ) : null]}
      </div>
    </div>,
    document.body,
  );
}
function assetVisibleTileBoundary(
  tiles: Editor.AssetTile[],
  count: number,
): Editor.AssetTile[] {
  let visibleCount: number = 0,
    boundary: number = 0;
  while (
    boundary < tiles.length &&
    (visibleCount < count || tiles[boundary].kind === "slot")
  ) {
    if (tiles[boundary].kind === "asset") {
      visibleCount++;
    }
    boundary++;
  }
  if (boundary === tiles.length) {
    return tiles;
  } else {
    return tiles.slice(0, boundary);
  }
}
function useAssetGhostSlotHeights(
  root: React.RefObject<HTMLElement | null>,
  slots: boolean,
): void {
  let slotHeightsRef = (reactAssetGroups as typeof React).useRef(
    new Map<
      string,
      {
        left: number;
        top: number;
      }
    >(),
  );
  (reactAssetGroups as typeof React).useLayoutEffect((): void => {
    let current = root.current;
    if (current === null || !slots) {
      slotHeightsRef.current = new Map();
      return;
    }
    let value =
        typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches,
      entries = new Map<
        string,
        {
          left: number;
          top: number;
        }
      >();
    for (let tile of current.querySelectorAll<HTMLElement>(
      "[data-tile-id]",
    )) {
      let tileId = tile.dataset.tileId ?? "",
        bounds = tile.getBoundingClientRect();
      entries.set(tileId, {
        left: bounds.left,
        top: bounds.top,
      });
      let entry = slotHeightsRef.current.get(tileId);
      if (entry === undefined || value) {
        continue;
      }
      let deltaX = entry.left - bounds.left,
        deltaY = entry.top - bounds.top;
      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) {
        continue;
      }
      tile.style.transition = "none";
      tile.style.transform =
        "translate(" + String(deltaX) + "px," + String(deltaY) + "px)";
      requestAnimationFrame((): void => {
        tile.style.transition = "transform 150ms ease-out";
        tile.style.transform = "";
      });
    }
    slotHeightsRef.current = entries;
  });
}
function AssetTileThumbnail({
  a: a,
  surface = "auto",
  density = "md",
  renderThumb: renderThumb,
}: {
  a: Editor.AssetThumbnail;
  surface?: Editor.AssetsSurfaceMode;
  density?: Editor.AssetsDensity;
  renderThumb: Editor.AssetGroupsListProps["renderThumb"];
}): React.ReactElement {
  useUiLocale();
  if (isFileIconAsset(a)) {
    const resolvedSurface = resolveAssetSurface(a, surface);
    return (
      <span
        className={"ds-athumb ds-asurf-" + resolvedSurface}
        data-tone={resolvedSurface}
      >
        {renderThumb(a, resolvedSurface, density)}
      </span>
    );
  }
  return (
    <span className={"ds-athumb ds-athumb-file"} aria-hidden={"true"}>
      <KitIcon
        name={assetKindLabel(a).icon}
        size={16}
        className={"text-muted"}
      />
    </span>
  );
}
function GroupReadmeBanner({
  groupName: groupName,
  readme: readme,
  files: files,
  storage: storage,
  onEdit: onEdit,
  onNavigateLink: onNavigateLink,
}: {
  groupName: string;
  readme: NonNullable<Application.EditorAssetGroup["readme"]>;
  files?: Model.FileTable;
  storage?: Model.StorageCatalog;
  onEdit?: Editor.AssetGroupReadmeEditActions;
  onNavigateLink?: (href: string, basePath?: string) => void;
}): React.ReactElement {
  useUiLocale();
  let [open, setOpen] = (reactAssetGroups as typeof React).useState(false);
  return (
    <div
      className={"ds-group-readme"}
      data-open={open ? "true" : undefined}
      data-testid={"ds-group-readme-" + groupName}
    >
      {[
        <button
          key={"toggle"}
          type={"button"}
          className={"ds-group-readme-toggle"}
          aria-expanded={open}
          data-testid={"ds-group-readme-toggle-" + groupName}
          onClick={() => setOpen((wasOpen) => !wasOpen)}
          {...UNCOMMENTABLE_PROPS}
        >
          {[
            <span key={"lead"} className={"ds-group-readme-lead min-w-0 flex-1"}>
              {[
                <KitIcon
                  key={"icon"}
                  name={"BookText"}
                  size={14}
                  className={"shrink-0 text-muted"}
                />,
                <span key={"label"} className={"ds-group-readme-label shrink-0"}>
                  {uiMessage("design-system.assets.guidelines")}
                </span>,
                !open && readme.summary !== "" ? (
                  <span
                    key={"summary"}
                    className={"ds-group-readme-summary min-w-0 truncate text-secondary"}
                  >
                    {readme.summary}
                  </span>
                ) : null,
              ]}
            </span>,
            <span
              key={"caret"}
              className={"ds-group-readme-caret shrink-0 text-caption text-muted"}
            >
              {[
                <span key={"text"}>
                  {open
                    ? uiMessage("design-system.assets.collapseGuidelines")
                    : uiMessage("design-system.assets.expandGuidelines")}
                </span>,
                <span
                  key={"arrow"}
                  className={
                    open
                      ? "inline-flex rotate-180 transition-transform"
                      : "inline-flex transition-transform"
                  }
                >
                  <Icon name={"CaretDown"} size={"xs"} />
                </span>,
              ]}
            </span>,
          ]}
        </button>,
        open ? (
          <div
            key={"body"}
            className={"ds-group-readme-body"}
            data-testid={"ds-group-readme-body-" + groupName}
          >
            <MarkdownEditor
              markdown={readme.markdown}
              docPath={readme.path}
              hideFirstH1={true}
              files={files ?? {}}
              storage={storage ?? { files: {} }}
              readOnly={onEdit === undefined}
              onNavigateLink={onNavigateLink ?? (() => {})}
              onMarkdown={(nextMarkdown) =>
                onEdit?.setText(readme.path, nextMarkdown)
              }
              onDone={() => onEdit?.done()}
              testId={"ds-group-readme-md-" + groupName}
            />
          </div>
        ) : null,
      ]}
    </div>
  );
}
function AssetGroupGrid({
  group: group,
  items: items,
  head: head,
  title: title,
  renderThumb: renderThumb,
  tiles: tiles,
  viewMode = "grid",
  density = "md",
  surface = "auto",
  files: files,
  storage: storage,
  tabStop: tabStop,
  wanted: wanted,
  onOpen: onOpen,
  onCopyPath: onCopyPath,
  onCopySvg: onCopySvg,
  onEditGroupReadme: onEditGroupReadme,
  onNavigateLink: onNavigateLink,
  onUpload: onUpload,
  onDropFiles: onDropFiles,
  onRename: onRename,
  targeted: targeted,
  footer: footer,
}: Editor.AssetGroupGridProps): React.ReactElement {
  useUiLocale();
  useAssetThumbnailSources();
  (reactAssetGroups as typeof React).useSyncExternalStore(
    subscribeAssetSpecs,
    assetSpecsSnapshot,
    assetSpecsSnapshot,
  );
  let [value, setExpanded] = (reactAssetGroups as typeof React).useState(
      false,
    ),
    ref = (
      reactAssetGroups as typeof React
    ).useRef<HTMLDivElement | null>(null);
  useAssetGhostSlotHeights(
    ref,
    tiles?.drag !== null && tiles?.drag !== undefined,
  );
  let callback = (reactAssetGroups as typeof React).useCallback(
      (_files: File[], dragEvent: React.DragEvent<HTMLElement>): void => {
        dragEvent.stopPropagation();
        onDropFiles?.(group, dragEvent);
      },
      [onDropFiles, group],
    ),
    fileDrop = useFileDrop({
      disabled: onDropFiles === undefined,
      onFiles: callback,
    }),
    showDropRing = targeted || fileDrop.over,
    visibleItems = value
      ? items
      : assetVisibleTileBoundary(items, MIN_ASSET_TILE_SIZE),
    shouldExpand = (value ? [] : items.slice(visibleItems.length)).some(
      (source) =>
        source.kind === "asset" &&
        (tiles?.selected.has(source.a.path) === true ||
          tabStop === source.a.path ||
          wanted === source.a.path),
    );
  (reactAssetGroups as typeof React).useLayoutEffect((): void => {
    if (shouldExpand) {
      setExpanded(true);
    }
  }, [shouldExpand]);
  let groupTitle = head?.title ?? title,
    canEditTiles = tiles !== undefined && tiles.editable,
    specsLabels = {
      fileAttachment: uiMessage("design-system.assets.fileAttachment"),
      weightLabel: (weight: string, italic: boolean) =>
        italic
          ? uiMessage("design-system.assets.fontWeightItalic", { weight })
          : uiMessage("design-system.assets.fontWeight", { weight }),
    },
    getAssetTileProps = (asset: Application.EditorAsset, axis: "x" | "y") => {
      let isSelected: boolean = tiles?.selected.has(asset.path) === true;
      return {
        role: "option",
        "aria-selected": isSelected,
        "aria-label": assetGroupRelativePath(asset, group),
        tabIndex: tiles === undefined || tabStop === asset.path ? 0 : -1,
        "data-tile-id": asset.path,
        "data-tile-axis": axis,
        "data-selected": isSelected ? "" : undefined,
        onPointerDown:
          tiles !== undefined
            ? (pointerEvent: React.PointerEvent<HTMLElement>) =>
                tiles.onPointerDown(pointerEvent, asset.path)
            : undefined,
        onClick:
          tiles !== undefined
            ? (mouseEvent: React.MouseEvent<HTMLElement>) =>
                tiles.onClick(mouseEvent, asset.path)
            : () => onOpen(asset),
        onDoubleClick:
          tiles !== undefined
            ? () => tiles.onDoubleClick(asset.path)
            : undefined,
        onContextMenu:
          tiles !== undefined
            ? (contextMenuEvent: React.MouseEvent<HTMLElement>) =>
                tiles.onContextMenu(contextMenuEvent, asset.path)
            : undefined,
        onKeyDown:
          tiles !== undefined
            ? (keyEvent: React.KeyboardEvent<HTMLElement>) =>
                tiles.onKeyDown(keyEvent, asset.path)
            : (keyEvent: React.KeyboardEvent<HTMLElement>): void => {
                if (keyEvent.key === "Enter") {
                  onOpen(asset);
                }
              },
      };
    };

  const renderNameCell = (asset: Application.EditorAsset, className: string) => {
    if (onRename !== undefined) {
      return (
        <span
          className={className}
          onPointerDown={(event: React.PointerEvent<HTMLElement>) => {
            if (event.button === 0) {
              event.stopPropagation();
            } else {
              stopAssetInputKeyPropagation(event);
            }
          }}
          onClick={(event: React.MouseEvent<HTMLElement>) =>
            event.stopPropagation()
          }
          onDoubleClick={(event: React.MouseEvent<HTMLElement>) =>
            event.stopPropagation()
          }
          onKeyDown={stopAssetInputKeyPropagation}
        >
          <EditableName
            kind={"title"}
            name={asset.name}
            taken={EMPTY_ASSET_SELECTION_SET}
            placeholder={uiMessage("design-system.assetGroups.fileName")}
            tabIndex={-1}
            commit={(name: string) =>
              name === "" ||
              name === asset.name ||
              (onRename(asset, name) ?? true)
            }
            data-testid={"ds-asset-name-" + asset.path}
          />
        </span>
      );
    }
    return (
      <span className={className}>
        <span
          className={"min-w-0 truncate font-mono"}
          data-testid={"ds-asset-open-" + asset.path}
        >
          {assetGroupRelativePath(asset, group)}
        </span>
      </span>
    );
  };

  return (
    <SectionCard
      head={{
        title: title,
        ...head,
      }}
      className={"ds-assets-sec"}
      data-testid={"ds-assets-pane-" + group.name}
      dropGroup={group.name}
      dropHandlers={fileDrop.targetProps}
      overlay={
        showDropRing ? (
          <div
            className={joinClassNames(
              "pointer-events-none absolute inset-0 z-[3] rounded-card",
              fileDrop.over
                ? FILE_DROP_RING_CLASS
                : ASSET_SELECTION_CLASS_NAME,
            )}
            data-testid={"ds-drop-ring"}
            aria-hidden={"true"}
          />
        ) : undefined
      }
      cardKey={"assets:" + group.name}
      anchorId={commentTargetId("agroup", group.name)}
      flat={true}
      actions={
        onUpload !== undefined ? (
          <Button
            variant={"ghost"}
            size={"sm"}
            iconOnly={true}
            icon={"Upload"}
            aria-label={uiMessage("design-system.assetGroups.uploadFileTo", { subject: String(groupTitle) })}
            tooltip={uiMessage("design-system.assetGroups.uploadFile")}
            onClick={() => onUpload(group)}
            data-testid={"ds-assets-upload-" + group.name}
            {...UNCOMMENTABLE_PROPS}
          />
        ) : undefined
      }
    >
      <div ref={ref} className={"flex flex-col"}>
        {[
          group.readme !== undefined ? (
            <GroupReadmeBanner
              key={"readme"}
              groupName={group.name}
              readme={group.readme}
              files={files}
              storage={storage}
              onEdit={onEditGroupReadme}
              onNavigateLink={onNavigateLink}
            />
          ) : null,
          group.assets.length > 0 || items.length > 0 ? (
            viewMode === "list" ? (
              <div
                key={"list"}
                className={"ds-atable ds-alist"}
                role={"listbox"}
                aria-multiselectable={"true"}
                aria-label={uiMessage("design-system.assetGroups.files", { subject: String(groupTitle) })}
                data-testid={"ds-flist"}
              >
                {[
                  <div
                    key={"head"}
                    className={"ds-arow ds-alist-head text-caption text-muted"}
                    aria-hidden={"true"}
                    {...UNCOMMENTABLE_PROPS}
                  >
                    {[
                      <span key={"name"}>{uiMessage("design-system.assetGroups.name")}</span>,
                      <span key={"preview"}>{uiMessage("design-system.assetGroups.preview")}</span>,
                      <span key={"specs"}>{uiMessage("design-system.assets.columnSpecs")}</span>,
                      <span key={"type"}>{uiMessage("design-system.assets.columnTypeSize")}</span>,
                      <span key={"actions"} className={"ds-alist-head-actions"}>
                        {uiMessage("design-system.assets.columnActions")}
                      </span>,
                    ]}
                  </div>,
                  items.length === 0 && group.assets.length > 0 ? (
                    <div
                      key={"empty-drag"}
                      className={"ds-arow ds-tokrow ds-alist-row"}
                      aria-hidden={"true"}
                    />
                  ) : null,
                  visibleItems.map((source) => {
                    if (source.kind === "slot") {
                      return (
                        <div
                          key={"slot:" + source.a.path}
                          className={"ds-fslot"}
                          data-drop-slot={""}
                          data-testid={"ds-slot-" + source.a.path}
                        />
                      );
                    }
                    let assetKind = assetKindLabel(source.a),
                      typeBadge = assetTypeBadgeLabel(source.a, assetKind.label),
                      assetSize = assetFileSizeLabel(
                        resolvedAssetFileBytes(
                          files ?? {},
                          source.a.path,
                          source.a.bytes,
                        ),
                      ),
                      specs = formatInitialAssetSpecs(
                        source.a,
                        files ?? {},
                        specsLabels,
                        storage,
                      );
                    return (
                      <div
                        key={source.a.path}
                        className={
                          "ds-arow ds-tokrow ds-alist-row group/row cursor-default select-none outline-none"
                        }
                        data-testid={"ds-asset-" + source.a.path}
                        {...commentTargetProps("asset", source.a.path)}
                        {...getAssetTileProps(source.a, "y")}
                      >
                        {[
                          renderNameCell(
                            source.a,
                            "ds-cname min-w-0 gap-sm font-mono",
                          ),
                          <span key={"prev"} className={"ds-bcell ds-aprev min-w-0"}>
                            <AssetTileThumbnail
                              a={source.a}
                              surface={surface}
                              density={"sm"}
                              renderThumb={renderThumb}
                            />
                          </span>,
                          <span
                            key={"specs"}
                            className={"ds-bcell ds-aspecs min-w-0 truncate font-mono text-footnote text-secondary"}
                          >
                            {specs.label}
                          </span>,
                          <span
                            key={"type"}
                            className={
                              "ds-bcell ds-atype min-w-0 truncate font-mono text-footnote text-muted"
                            }
                          >
                            {typeBadge + (assetSize !== "" ? " · " + assetSize : "")}
                          </span>,
                          <span
                            key={"actions"}
                            className={"ds-alist-actions"}
                            onPointerDown={(
                              event: React.PointerEvent<HTMLElement>,
                            ) => event.stopPropagation()}
                            onClick={(event: React.MouseEvent<HTMLElement>) =>
                              event.stopPropagation()
                            }
                            {...UNCOMMENTABLE_PROPS}
                          >
                            {[
                              onCopyPath !== undefined ? (
                                <Button
                                  key={"path"}
                                  variant={"ghost"}
                                  size={"sm"}
                                  iconOnly={true}
                                  icon={"Copy"}
                                  tooltip={uiMessage("design-system.assets.copyPath")}
                                  aria-label={uiMessage("design-system.assets.copyPath")}
                                  data-testid={"ds-asset-copy-path-" + source.a.path}
                                  onClick={() => onCopyPath(source.a)}
                                />
                              ) : null,
                              onCopySvg !== undefined && source.a.kind === "svg" ? (
                                <Button
                                  key={"svg"}
                                  variant={"ghost"}
                                  size={"sm"}
                                  iconOnly={true}
                                  icon={"Code"}
                                  tooltip={uiMessage("design-system.assets.copySvg")}
                                  aria-label={uiMessage("design-system.assets.copySvg")}
                                  data-testid={"ds-asset-copy-svg-" + source.a.path}
                                  onClick={() => onCopySvg(source.a)}
                                />
                              ) : null,
                              canEditTiles ? (
                                <RemoveRowButton
                                  key={"remove"}
                                  label={uiMessage("design-system.assetGroups.remove", { subject: String(source.a.name) })}
                                  onRemove={() => tiles!.remove([source.a.path])}
                                  tabIndex={-1}
                                  data-testid={"ds-asset-remove-" + source.a.path}
                                />
                              ) : null,
                            ]}
                          </span>,
                        ]}
                      </div>
                    );
                  }),
                ]}
              </div>
            ) : (
              <div
                key={"grid"}
                className={"ds-agrid ds-agrid-" + density}
                role={"listbox"}
                aria-multiselectable={"true"}
                aria-label={uiMessage("design-system.assetGroups.files", { subject: String(groupTitle) })}
                data-testid={"ds-flist"}
                data-density={density}
                data-surface={surface}
              >
                {[
                  items.length === 0 && group.assets.length > 0 ? (
                    <div
                      key={"empty-drag"}
                      className={"ds-acard ds-acard-placeholder"}
                      aria-hidden={"true"}
                    />
                  ) : null,
                  visibleItems.map((source) => {
                    if (source.kind === "slot") {
                      return (
                        <div
                          key={"slot:" + source.a.path}
                          className={"ds-gslot"}
                          data-drop-slot={""}
                          data-testid={"ds-slot-" + source.a.path}
                        />
                      );
                    }
                    let asset = source.a,
                      isVisual = isFileIconAsset(asset),
                      cardSurface = resolveAssetSurface(asset, surface),
                      typeBadge = assetTypeBadgeLabel(
                        asset,
                        assetKindLabel(asset).label,
                      ),
                      assetSize = assetFileSizeLabel(
                        resolvedAssetFileBytes(
                          files ?? {},
                          asset.path,
                          asset.bytes,
                        ),
                      ),
                      isSelected = tiles?.selected.has(asset.path) === true;
                    return (
                      <div
                        key={asset.path}
                        className={
                          "ds-acard group/card cursor-default select-none outline-none"
                        }
                        data-testid={"ds-asset-" + asset.path}
                        {...commentTargetProps("asset", asset.path)}
                        {...getAssetTileProps(asset, "x")}
                      >
                        {[
                          <div
                            key={"stage"}
                            className={
                              "ds-acard-stage" +
                              (isVisual
                                ? " ds-asurf-" + cardSurface
                                : " ds-acard-stage-file")
                            }
                            data-tone={isVisual ? cardSurface : undefined}
                          >
                            {[
                              tiles !== undefined ? (
                                <button
                                  key={"select"}
                                  type={"button"}
                                  className={"ds-acard-check"}
                                  aria-pressed={isSelected}
                                  aria-label={uiMessage("design-system.assets.selectAsset", { name: asset.name })}
                                  tabIndex={-1}
                                  data-testid={"ds-asset-select-" + asset.path}
                                  onPointerDown={(
                                    event: React.PointerEvent<HTMLElement>,
                                  ) => event.stopPropagation()}
                                  onClick={(
                                    event: React.MouseEvent<HTMLElement>,
                                  ) => {
                                    event.stopPropagation();
                                    tiles.toggleSelect(asset.path);
                                  }}
                                  {...UNCOMMENTABLE_PROPS}
                                >
                                  <span className={"ds-acard-checkbox"}>
                                    {isSelected ? (
                                      <KitIcon name={"Check"} size={11} />
                                    ) : null}
                                  </span>
                                </button>
                              ) : null,
                              onCopyPath !== undefined ||
                              (onCopySvg !== undefined && asset.kind === "svg") ? (
                                <div
                                  key={"quick"}
                                  className={"ds-acard-quick"}
                                  onPointerDown={(
                                    event: React.PointerEvent<HTMLElement>,
                                  ) => event.stopPropagation()}
                                  onClick={(
                                    event: React.MouseEvent<HTMLElement>,
                                  ) => event.stopPropagation()}
                                  {...UNCOMMENTABLE_PROPS}
                                >
                                  {[
                                    onCopyPath !== undefined ? (
                                      <button
                                        key={"path"}
                                        type={"button"}
                                        className={"ds-acard-qbtn"}
                                        tabIndex={-1}
                                        title={uiMessage("design-system.assets.copyPath")}
                                        aria-label={uiMessage("design-system.assets.copyPath")}
                                        data-testid={"ds-asset-copy-path-" + asset.path}
                                        onClick={() => onCopyPath(asset)}
                                      >
                                        <KitIcon name={"Copy"} size={11} />
                                        <span>
                                          {uiMessage("design-system.assets.copyPathShort")}
                                        </span>
                                      </button>
                                    ) : null,
                                    onCopySvg !== undefined && asset.kind === "svg" ? (
                                      <button
                                        key={"svg"}
                                        type={"button"}
                                        className={"ds-acard-qbtn"}
                                        tabIndex={-1}
                                        title={uiMessage("design-system.assets.copySvg")}
                                        aria-label={uiMessage("design-system.assets.copySvg")}
                                        data-testid={"ds-asset-copy-svg-" + asset.path}
                                        onClick={() => onCopySvg(asset)}
                                      >
                                        <KitIcon name={"Code"} size={11} />
                                        <span>
                                          {uiMessage("design-system.assets.copySvgShort")}
                                        </span>
                                      </button>
                                    ) : null,
                                  ]}
                                </div>
                              ) : null,
                              <div key={"body"} className={"ds-acard-body"}>
                                {renderThumb(asset, cardSurface, density)}
                              </div>,
                              asset.kind === "lottie" || asset.kind === "video" ? (
                                <span
                                  key={"badge"}
                                  className={"ds-acard-badge font-mono"}
                                  aria-hidden={"true"}
                                >
                                  {typeBadge}
                                </span>
                              ) : null,
                            ]}
                          </div>,
                          <div key={"foot"} className={"ds-acard-foot"}>
                            {[
                              renderNameCell(
                                asset,
                                "ds-acard-namewrap min-w-0 font-mono",
                              ),
                              <div key={"sub"} className={"ds-acard-sub"}>
                                {[
                                  <span
                                    key={"meta"}
                                    className={"ds-acard-meta min-w-0 truncate font-mono text-caption text-muted"}
                                  >
                                    {typeBadge + (assetSize !== "" ? " · " + assetSize : "")}
                                  </span>,
                                  canEditTiles ? (
                                    <span
                                      key={"remove"}
                                      className={"ds-acard-remove"}
                                      onPointerDown={(
                                        event: React.PointerEvent<HTMLElement>,
                                      ) => event.stopPropagation()}
                                      onClick={(
                                        event: React.MouseEvent<HTMLElement>,
                                      ) => event.stopPropagation()}
                                      {...UNCOMMENTABLE_PROPS}
                                    >
                                      <RemoveRowButton
                                        label={uiMessage("design-system.assetGroups.remove", { subject: String(asset.name) })}
                                        onRemove={() => tiles!.remove([asset.path])}
                                        tabIndex={-1}
                                        data-testid={"ds-asset-remove-" + asset.path}
                                      />
                                    </span>
                                  ) : null,
                                ]}
                              </div>,
                            ]}
                          </div>,
                        ]}
                      </div>
                    );
                  }),
                ]}
              </div>
            )
          ) : null,
          items.length > visibleItems.length ? (
            <TextLink
              key={"show-all"}
              className={"ds-apad mt-sm w-fit text-footnote"}
              onClick={() => setExpanded(true)}
              data-testid={"ds-wall-all"}
              {...UNCOMMENTABLE_PROPS}
            >
              {[
                uiMessage("design-system.assetGroups.showAll"),
                String(group.assets.length),
                uiMessage("design-system.assetGroups.files3"),
              ]}
            </TextLink>
          ) : null,
          footer !== undefined && footer !== null ? (
            <div
              key={"footer"}
              className={"ds-assets-foot ds-apad pt-md"}
              {...UNCOMMENTABLE_PROPS}
            >
              {footer}
            </div>
          ) : null,
        ]}
      </div>
    </SectionCard>
  );
}
export {
  ASSET_SELECTION_CLASS_NAME,
  AssetDragOverlay,
  assetFileSizeLabel,
  AssetGroupGrid,
  assetGroupRelativePath,
  assetGroupRenderTiles,
  AssetGroupsList,
  assetKindLabel,
  AssetTileThumbnail,
  assetVisibleTileBoundary,
  EMPTY_ASSET_SELECTION_SET,
  isFileIconAsset,
  isReversedLogoAsset,
  jsxAssetGroups,
  MIN_ASSET_TILE_SIZE,
  NewAssetGroupDropZone,
  stopAssetInputKeyPropagation,
  useAssetGhostSlotHeights,
};
export function installEditorAssetGroups(): () => void {
  return () => {
    jsxAssetGroups = toModuleNamespace(
      loadJsxNamespace(),
      1,
    );
    ASSET_SELECTION_CLASS_NAME = "shadow-[inset_0_0_0_2px_var(--t-app-accent)]";
    assetFileSizeLabel = (bytes: number | undefined) =>
      bytes !== undefined && bytes > 0
        ? formatInlineBudgetBytes(bytes)
        : "";
    MIN_ASSET_TILE_SIZE = 60;
    EMPTY_ASSET_SELECTION_SET = new Set();
    stopAssetInputKeyPropagation = (
      event: React.SyntheticEvent<HTMLElement>,
    ): void => {
      if (event.target instanceof HTMLInputElement) {
        event.stopPropagation();
      }
    };
  };
}
