import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type * as JsxRuntime from "react/jsx-runtime";
import type {
  ApplicationRuntime,
  ApplicationStore,
  ApplicationDocument,
  ApplicationCommands,
  FileEditHistory,
  ApplicationView,
  ArtifactDownloadOutcome,
  SectionRow,
  ConfirmationState,
  TokenFlashTarget,
  SectionScroller,
  AssetRevealTarget,
  EditorExtraScale,
  SearchEntry,
  NavigationSearch,
  ApplicationSaveState,
  EditorAsset,
  EditorAssetGroup,
  EditorTypeGroup,
  ScalarScaleGroup,
  AssetIntakeOptions,
  ClaudeRequest,
  ClaudeDeliveryResult,
  RefusedUpload,
  ScalarTokenKind,
  EditorFont,
  EditorComponent,
  ComponentSidebarMode,
} from "../../contracts/application";
import type {
  ColorTheme,
  NormalizedTokens,
  ParsedDesignSystem,
  InferredPropControl,
} from "../../contracts";
import { loadJsxNamespace, loadReactNamespace } from "../../dependencies";
import { AddTokenDialog, NEW_TOKEN_GROUP_SENTINEL } from "../../editor/add-token-dialog";
import { AssetDetailsDialog, AssetDetailsPreview } from "../../editor/asset-details";
import { useAssetGroupEditor } from "../../editor/asset-group-editor";
import { AssetGroupsList, AssetTileThumbnail } from "../../editor/asset-groups";
import { readAssetSvgSource } from "../../editor/asset-metadata";
import { FONT_FILE_ACCEPT, useBlobDataUrls } from "../../editor/asset-resources";
import { collectDownloadFiles, createStoredZip, downloadZipBaseName, extractDroppedFiles, MAX_DROPPED_FILES, readDownloadFileBytes, saveDownloadFile, unsupportedDownloadMessage } from "../../editor/asset-upload";
import { chooseClaudeDeliveryRoad, createClaudeDeliveryContextStore, deliverClaudeRequest } from "../../editor/claude-delivery";
import { artifactPageAddress, claudeDeliveryStatusMessage, githubStarterPrompt, ownerEmptySystemPrompt, ownerHandoffFilesPrompt, viewerEmptySystemPrompt, viewerGitHubSyncPrompt, viewerHandoffFilesPrompt } from "../../editor/claude-prompts";
import { ColorsSection, ColorsSectionHeader } from "../../editor/colors";
import { commentTargetId, UNCOMMENTABLE_PROPS } from "../../editor/comment-anchors";
import { usePreviewStaticNotice } from "../../editor/component-preview";
import { ComponentDetailView, ComponentsOverviewView, ComponentsSection, editorFeatureFlags } from "../../editor/components";
import { ConfirmRemoveDialog } from "../../editor/confirm-remove";
import { SaveConflictBanners, useConflictedSections } from "../../editor/conflict-banners";
import { CoverPreview } from "../../editor/cover-preview";
import { DocumentDetailView, DocumentSections, firstMarkdownTitle, replaceMarkdownTitle } from "../../editor/document-sections";
import { get_DOWNLOADS_UNAVAILABLE_MESSAGE } from "../../editor/download-permission";
import { performDesignSystemEdit } from "../../editor/edit-dispatch";
import { showEditorNotification, showEditorPromiseNotification } from "../../editor/editable-name";
import { EMPTY_SECTION_HINTS, EmptyEditorList, EmptySectionHint, SectionUsageNote } from "../../editor/empty-states";
import { createFileMutationBatch } from "../../editor/files-merge";
import { googleFontStylesheetUrls, syncGoogleFontStylesheets } from "./google-font-stylesheets";
import { useInlineFontFaces } from "../../editor/font-faces";
import { flushMarkdownCommitQueues } from "../../editor/markdown-commit";
import { MarkdownEditor } from "../../editor/markdown-editor";
import { extractMarkdownHeadings, resolveRelativeDocPath, slugifyMarkdownHeading, summarizeMarkdownDocument } from "../../editor/markdown-parser";
import { ClaudeRequestButton, get_MIGRATION_EMPTY_PAGE_TITLE, MigrationCleanupBanner, migrationOpenedAnalyticsEvents, reportMigrationAnalytics, reportMigrationCleanupPressed, reportMigrationCleanupResult, useMigrationCleanupEnabled } from "../../editor/migration-banners";
import { NewAssetGroupDialog } from "../../editor/new-asset-group";
import { IndexRecoveryBanner, MigrationLeftOutBanner, PipelineChangeBanner, PipelineChangeSummary } from "../../editor/pipeline-banners";
import { usePublishedPreviewGeneration } from "../../editor/published-preview";
import { ReadmeArticle, removeTokenShortcutComments } from "../../editor/readme-article";
import { copyTextToClipboard } from "../../editor/row-context-menu";
import { SectionAddButton, SectionHeader, SectionSheet } from "../../editor/section-headers";
import { createEditorSectionNavigationActions, useEditorCardFlash, useEditorSectionNavigation } from "../../editor/section-navigation";
import { ShadowsSection } from "../../editor/shadows";
import { extraTokenScaleGroups, tokenScaleGroupId, tokenScaleGroupLabel, tokenScaleGroups, TokenScaleSections } from "../../editor/token-scales";
import { TypographySection, TypographySectionHeader } from "../../editor/typography";
import { existingFontUploadFiles, pickUploadFiles } from "../../editor/upload-pipeline";
import { assetGroupDisplayName, designSystemEditorView, emptyDesignSystemSections, extraTokenFamilySectionId, hasOnlyManifestFile, STARTER_SECTION_IDS, starterSectionState } from "../../editor/view-model";
import { bootLiveNotice, get_MIGRATED_READONLY_MESSAGE } from "../boot-decisions";
import { FILES_SECTION_ID, useDesignSystemFilesBrowser } from "./design-system-files";
import { useAssetIntakeQueue } from "./asset-intake-queue";
import { useWelcomeUpload } from "./welcome-upload";
import { useStorageReclaim } from "./storage-reclaim";
import { TOKEN_DEFAULTS, useTokenDialogFlow } from "./token-dialog";
import { useTokenEditors } from "./token-editing";
import { notificationsFocusRegion, useFocusRegions } from "./focus-regions";
import { claudeSendResultMessage } from "./handoff-runtime";
import { buildSectionSearchIndex } from "./navigation-search";
import { FloatingSectionNavigation, initialSectionFromHash, replaceSectionHash, SIDEBAR_MEDIA_QUERY, SidebarSectionNavigation } from "./navigation";
import { renderComponentPreview, useFileAvailability } from "./preview-availability";
import { createPreviewHead, preferLivePreviewUrls, previewStaticStatus, supportsLivePreviewUrls } from "./preview-head";
import { LazySection, useSectionScroller } from "./section-scroll";
import { isDarkPreviewTheme, isDarkThemeName, previewThemeDisabledReason, PreviewThemeMenu, resolvePreviewTheme, useHostThemeMode } from "./theme";
import { BrandUploadPanel, EmptyDesignSystem, HandoffNotice, IntakeProgressStatus, readmeStarterText, welcomeOptions, WelcomeSheet } from "./welcome";
import { hostDrawsReadOnly, subscribeHostSaveChrome } from "../../host/frame-bridge";
import { deleteTypographyGroup, renameAssetFile, renameTypographyGroup, replaceInlineFileWithPointer } from "../../model/asset-commands";
import { assessAssetReclamation, assetStorageUsageMessage, getAssetsCatalogState, inlineStorageFallbackMessage, missingAssetsMessage, refreshAssetsCatalog, resolveAssetsCapability, subscribeAssetsState } from "../../model/asset-store";
import { inferComponentPropControls } from "../../model/component-inference";
import { type ComponentInspectionModel, inspectComponentForCatalog } from "../../model/component-props";
import { humanizeDocumentFilename } from "../../model/derive-system";
import { deleteDesignSystemFiles, fileFitsInlineBudgets, renameDesignSystemFile, sanitizeUploadFileName, setAdditionalDocument, setDesignSystemFile, setDesignSystemReadme } from "../../model/file-commands";
import type { AssetsDensity, AssetsSurfaceMode, AssetsViewMode, AssetPreviewSurface } from "../../contracts/editor-runtime";
import { assetKindForPath, DESIGN_SYSTEM_PATHS, fileExtension, mimeTypeForPath, pathBasename, pathDirname } from "../../model/file-policy";
import { DESIGN_SYSTEM_INLINE_LIMITS, isUnboundedFileParsing } from "../../model/file-table";
import { deleteFontFace } from "../../model/font-component-commands";
import { isCiLastChange } from "../../model/last-change";
import { DOWNLOAD_INTERNAL_FAILURE, downloadHealthOutcome } from "../../model/publish";
import { uniqueStoredBlobCount } from "../../model/storage";
import { createDesignSystemCommands, DesignSystemStore } from "../../model/system-store";
import { getStoredSystemStatus, subscribeStoredSystemStatus } from "../../model/system-sync";
import { generateNamedTokensCss, isColorLiteral, resolveColorTokenValue, tokenNamesForFamily } from "../../model/tokens";
import { toModuleNamespace } from "../../module-helpers";
import { artifactHealth } from "../../telemetry/health";
import { createAnnouncedHistory } from "../../ui/announced-history";
import { announceLiveMessage, LiveAnnouncer } from "../../ui/announcements";
import { ArtifactShell } from "../../ui/artifact-shell";
import { SaveStatusControl } from "../../ui/artifact-toolbar";
import { Badge } from "../../ui/badges";
import { Button } from "../../ui/buttons";
import { TooltipWrapper } from "../../ui/color/gradient-stops";
import { reactArtifactRoot, Spinner } from "../../ui/disclosure";
import { FileDropOverlay, useFileDrop } from "../../ui/file-drop";
import { Callout } from "../../ui/icons";
import { Icon } from "../../ui/interactions";
import { TextLink } from "../../ui/links";
import { CdsRoot } from "../../ui/overlays";
import { useCoarsePointer, useMediaQuery } from "../../ui/select";
import { closeToast } from "../../ui/toasts";

var reactBootWarnings: typeof React;
var jsxDesignSystemApp: typeof JsxRuntime;
var CORE_DESIGN_SYSTEM_SECTIONS: SectionRow[];
var CONTENT_DESIGN_SYSTEM_SECTIONS: SectionRow[];
var BUILTIN_DESIGN_SYSTEM_SECTION_IDS: string[];
var isExtraTokenSection: (section: string) => boolean;
var isDesignSystemSection: (section: string) => boolean;
var initialDesignSystemSection: () => string;
var PENDING_DESIGN_SYSTEM_SECTIONS: SectionRow[];
var designSystemSections: (extra: EditorExtraScale[]) => SectionRow[];
var REVEAL_SECTION_BY_KIND: Record<AssetRevealTarget["kind"], string>;
var CLAUDE_COMMENT_SENT_MESSAGE: string;
const README_SIZE_EXCEEDED_MESSAGE = (): string =>
  uiMessage("design-system.designSystemApp.readmeTooLong", { kb: String(DESIGN_SYSTEM_INLINE_LIMITS.readme / 1024) });
var BACKGROUND_COLOR_TOKEN_PATTERNS: RegExp[];
var SURFACE_COLOR_TOKEN_PATTERNS: RegExp[];
function useBootWarnings(bootContext: unknown) {
  let warnedRef = reactBootWarnings.useRef(false);
  reactBootWarnings.useEffect(() => {
    if (bootContext === null || warnedRef.current) {
      return;
    }
    let value = migrationOpenedAnalyticsEvents(bootContext);
    if (value.length === 0) {
      return;
    }
    warnedRef.current = true;
    for (let warning of value) {
      reportMigrationAnalytics(warning);
    }
  });
}
function useGoogleFontStylesheets(
  familyNames: Record<string, string>,
  fonts: { family: string }[],
  typeTokens: NormalizedTokens["type"],
) {
  const urls = googleFontStylesheetUrls(familyNames, fonts, typeTokens);
  const fingerprint = urls.join("|");
  (reactArtifactRoot as typeof React).useEffect(() => {
    syncGoogleFontStylesheets(urls);
  }, [fingerprint]);
}
function previewThemeGroundColors(
  tokens: NormalizedTokens,
  themes: ColorTheme[],
) {
  let findColor = (patterns: RegExp[], colorName: string) => {
      for (let value of patterns) {
        let token = tokens.color.tokens.find((candidate) =>
            value.test(candidate.name),
          ),
          tokenValue =
            token !== undefined
              ? resolveColorTokenValue(token, colorName, tokens)
              : undefined;
        if (tokenValue !== undefined && isColorLiteral(tokenValue)) {
          return tokenValue;
        }
      }
      return;
    },
    grounds: Record<
      string,
      {
        well: string;
        card: string;
      }
    > = {};
  for (let value of themes) {
    let isDarkTheme = isDarkPreviewTheme(value);
    grounds[value.id] = {
      well:
        findColor(BACKGROUND_COLOR_TOKEN_PATTERNS, value.id) ??
        (isDarkTheme ? "#1f1e1d" : "#f0eee6"),
      card:
        findColor(SURFACE_COLOR_TOKEN_PATTERNS, value.id) ??
        (isDarkTheme ? "#30302e" : "#ffffff"),
    };
  }
  return grounds;
}
function artifactDownloadResultMessage(
  name: string,
  result: ArtifactDownloadOutcome,
  suffix = "",
): string {
  if (result.outcome === "declined") {
    return uiMessage("design-system.designSystemApp.downloadCancelled");
  }
  if (result.outcome === "withheld") {
    return get_DOWNLOADS_UNAVAILABLE_MESSAGE();
  }
  if (result.outcome === "refused" || result.outcome === "failed") {
    return unsupportedDownloadMessage(name, result.shell.code);
  }
  return uiMessage("design-system.designSystemApp.downloaded") + name + suffix;
}
function DesignSystemApp(): React.ReactElement {
  useUiLocale();
  let editHistory: FileEditHistory = reactArtifactRoot.useMemo(
      () => createFileMutationBatch(),
      [],
    ),
    documentOptions: FileEditHistory = reactArtifactRoot.useMemo(
      () => createAnnouncedHistory(editHistory),
      [editHistory],
    ),
    system: ApplicationStore = reactArtifactRoot.useMemo(
      () => new DesignSystemStore(),
      [],
    ),
    applicationDocument: ApplicationDocument = system.doc,
    editor: ApplicationCommands = reactArtifactRoot.useMemo(
      () =>
        createDesignSystemCommands(
          applicationDocument,
          documentOptions,
          editHistory,
        ),
      [applicationDocument, documentOptions, editHistory],
    ),
    flaggedSections: ReadonlySet<string> = useConflictedSections(
      applicationDocument,
    ),
    [, forceRender] = reactArtifactRoot.useState(0),
    restoreCountRef = reactArtifactRoot.useRef(0);
  reactArtifactRoot.useEffect(
    () =>
      applicationDocument.subscribe(() => {
        forceRender((count) => count + 1);
        if (applicationDocument.restoreCount() !== restoreCountRef.current) {
          restoreCountRef.current = applicationDocument.restoreCount();
          editor.undo.clear();
        }
      }),
    [applicationDocument, editor],
  );
  reactArtifactRoot.useEffect(
    () => system.subscribe(() => forceRender((count) => count + 1)),
    [system],
  );
  let hostMode = useHostThemeMode(),
    scrollerRef = (
      reactArtifactRoot as typeof React
    ).useRef<HTMLElement | null>(null),
    sectionRefs = (reactArtifactRoot as typeof React).useRef<
      Record<string, HTMLElement | null | undefined>
    >({}),
    floatingNavigationRef = (
      reactArtifactRoot as typeof React
    ).useRef<HTMLDivElement | null>(null),
    handoffNoticeRef = (
      reactArtifactRoot as typeof React
    ).useRef<HTMLDivElement | null>(null),
    stickyHeaderBottom = (): number | undefined => {
      let value = [floatingNavigationRef.current, handoffNoticeRef.current]
        .map((element) =>
          element === null ? undefined : element.getBoundingClientRect(),
        )
        .filter((rect) => rect !== undefined && rect.height > 0)
        .map((rect) => rect!.bottom);
      if (value.length === 0) {
        return undefined;
      } else {
        return Math.max(...value);
      }
    },
    wideLayout = useMediaQuery(SIDEBAR_MEDIA_QUERY),
    assetReveal = useEditorCardFlash(scrollerRef),
    snapshot: ParsedDesignSystem = system.getSnapshot(),
    themes: ColorTheme[] = snapshot.tokens.color.themes,
    [selectedThemeId, setSelectedThemeId] = (
      reactArtifactRoot as typeof React
    ).useState<string | null>(null),
    {
      hostThemeId: hostThemeId,
      hostThemeMode: hostThemeMode,
      previewThemeId: previewThemeId,
      stageMode: stageMode,
      needsGround: needsGround,
    } = resolvePreviewTheme(themes, hostMode, selectedThemeId),
    allFonts = reactArtifactRoot.useMemo(
      () => [...snapshot.fonts, ...snapshot.assetFonts],
      [snapshot.fonts, snapshot.assetFonts],
    ),
    blobFontAvailability = useBlobDataUrls(
      reactArtifactRoot.useMemo(
        () =>
          allFonts
            .filter((asset) => asset.store === "blob")
            .map((asset) => ({
              src: asset.src,
              type: mimeTypeForPath(asset.path),
              bytes: asset.bytes,
            })),
        [allFonts],
      ),
    );
  useInlineFontFaces(allFonts, blobFontAvailability);
  usePublishedPreviewGeneration(applicationDocument);
  useFileAvailability(
    reactArtifactRoot.useMemo(
      () =>
        preferLivePreviewUrls &&
        supportsLivePreviewUrls()
          ? []
          : snapshot.fonts
              .filter(
                (asset) =>
                  asset.referenced &&
                  !asset.missing &&
                  asset.store === "inline",
              )
              .map((asset) => ({
                path: asset.path,
                typePrefix: "font/",
                bytes: asset.bytes,
              })),
      [snapshot.fonts],
    ),
  );
  usePreviewStaticNotice();
  let readOnly = applicationDocument.readOnly();
  reactArtifactRoot.useEffect(() => {
    let value = system.bootReport.warnings.filter((warning) =>
      warning.includes(": carried as "),
    );
    if (value.length > 0) {
      console.warn(
        `[design-system] renamed in this system (their names are generated beside the page):
` +
          value.join(`
`),
      );
    }
    let dropped = system.bootReport.dropped;
    if (dropped.length === 0) {
      return;
    }
    console.warn(
      `[design-system] not kept from the published files:
` +
        dropped.join(`
`),
    );
    showEditorNotification(
      String(dropped.length) +
        (dropped.length === 1
          ? " file in this system couldn’t be kept: "
          : " files in this system couldn’t be kept — first: ") +
        (dropped[0] ?? "") +
        (dropped.length > 1 ? " (the console lists all)" : ""),
      12000,
    );
  }, [system]);
  let [, refreshLibraryState] = reactArtifactRoot.useState(0);
  reactArtifactRoot.useEffect(
    () =>
      subscribeAssetsState(() =>
        refreshLibraryState((count) => count + 1),
      ),
    [],
  );
  reactArtifactRoot.useEffect(() => {
    if (
      readOnly ||
      getAssetsCatalogState().state !== "unknown"
    ) {
      return;
    }
    resolveAssetsCapability().then((assets) =>
      assets === null ? undefined : refreshAssetsCatalog(assets),
    );
  }, [readOnly]);
  let [intakeProgress, setIntakeProgress] = (
      reactArtifactRoot as typeof React
    ).useState<string | null>(null),
    [intakeBusy, setIntakeBusy] = reactArtifactRoot.useState(false),
    freeingBlobIdsRef = reactArtifactRoot.useRef(new Set<string>()),
    intakeOptions: AssetIntakeOptions = reactArtifactRoot.useMemo(
      () => ({
        room: () =>
          isUnboundedFileParsing()
            ? Number.POSITIVE_INFINITY
            : DESIGN_SYSTEM_INLINE_LIMITS.total -
              system.getSnapshot().bytes.total.bytes,
        catalogue: () => system.getSnapshot().storage,
        freeing: () => freeingBlobIdsRef.current,
        onProgress: setIntakeProgress,
        onTierOff: (reason) =>
          showEditorNotification(
            inlineStorageFallbackMessage(reason),
          ),
      }),
      [system],
    ),
    editable: ApplicationCommands | undefined = readOnly ? undefined : editor;
  reactArtifactRoot.useEffect(() => {
    if (readOnly) {
      return;
    }
    let value: Promise<void> | null = null,
      callback = (
        filePath: string,
        fileContent: string,
        baseSha: string,
        uploadRecord: import("../../contracts").AssetUploadRecord,
      ) => {
        let previousContent = system.content();
        system.update(
          (content) =>
            replaceInlineFileWithPointer(
              content,
              filePath,
              fileContent,
              baseSha,
              uploadRecord,
            ),
          {
            auto: true,
          },
        );
        return system.content() !== previousContent;
      },
      notifyComplete = () => {
        value = null;
      };
    system.beforeSave = () =>
      document.visibilityState === "hidden"
        ? Promise.resolve()
        : (value ??= existingFontUploadFiles(
            system.content().files,
            intakeOptions,
            callback,
          ).then(notifyComplete, notifyComplete));
    return () => {
      system.beforeSave = null;
    };
  }, [system, intakeOptions, readOnly]);
  let view: ApplicationView = reactArtifactRoot.useMemo(
      () => designSystemEditorView(snapshot),
      [snapshot],
    ),
    viewRef = reactArtifactRoot.useRef(view);
  viewRef.current = view;
  let blobCatalogue = getAssetsCatalogState(),
    blobAnalysis = reactArtifactRoot.useMemo(
      () =>
        assessAssetReclamation(
          snapshot.files,
          freeingBlobIdsRef.current,
        ),
      [snapshot.files, blobCatalogue],
    ),
    storedBlobBytes =
      blobCatalogue.state === "listed"
        ? blobCatalogue.usage.bytes
        : snapshot.blobBytesUsed,
    emptySystem =
      hasOnlyManifestFile(snapshot.files) &&
      storedBlobBytes === 0,
    colorTokenNames = reactArtifactRoot.useMemo(
      () =>
        new Set(tokenNamesForFamily(snapshot.tokens, "color")),
      [snapshot.tokens],
    ),
    emptySections = reactArtifactRoot.useMemo(
      () =>
        emptySystem
          ? new Set(STARTER_SECTION_IDS)
          : emptyDesignSystemSections(view, {
              storedBytes: storedBlobBytes,
            }),
      [emptySystem, view, storedBlobBytes],
    ),
    editingOff =
      reactArtifactRoot.useSyncExternalStore(
        subscribeStoredSystemStatus,
        getStoredSystemStatus,
        getStoredSystemStatus,
      ).editingOff === true && editable === undefined,
    sections: SectionRow[] = reactArtifactRoot.useMemo(
      () =>
        editingOff
          ? designSystemSections(view.extras).filter(
              (section) => section.id === "readme",
            )
          : designSystemSections(view.extras),
      [view.extras, editingOff],
    ),
    handoffAvailable = useMigrationCleanupEnabled(),
    sectionsRef = reactArtifactRoot.useRef(sections);
  sectionsRef.current = sections;
  useGoogleFontStylesheets(
    view.familyNames,
    view.fonts,
    snapshot.tokens.type,
  );
  let sectionIds: string[] = reactArtifactRoot.useMemo(
      () => sections.map((section) => section.id),
      [sections],
    ),
    [initialSection] = reactArtifactRoot.useState(
      initialDesignSystemSection,
    ),
    sectionScroller: SectionScroller = useSectionScroller(
      sectionIds,
      stickyHeaderBottom,
      sectionRefs,
      initialSection,
    ),
    attachScroller = reactArtifactRoot.useCallback(
      (element: HTMLElement | null) => {
        scrollerRef.current = element;
        sectionScroller.attach(element);
      },
      [sectionScroller.attach],
    ),
    currentSection = sections.some(
      (section) => section.id === sectionScroller.current,
    )
      ? sectionScroller.current
      : "readme",
    currentSectionRef = reactArtifactRoot.useRef(currentSection);
  currentSectionRef.current = currentSection;
  type ActiveDesignSystemView =
    | { kind: "main" }
    | {
        kind: "doc";
        path: string;
        returnSection: string;
        returnScrollTop: number;
      }
    | {
        kind: "components";
        selected: string | null;
        returnSection: string;
        returnScrollTop: number;
      };
  let [activeView, setActiveView] = (
      reactArtifactRoot as typeof React
    ).useState<ActiveDesignSystemView>({ kind: "main" }),
    activeViewRef = reactArtifactRoot.useRef(activeView);
  activeViewRef.current = activeView;
  let [activeHeadingId, setActiveHeadingId] = (
      reactArtifactRoot as typeof React
    ).useState<string | null>(null),
    pinnedHeadingIdRef = reactArtifactRoot.useRef<string | null>(null),
    scrollSpyIgnoreUntilRef = reactArtifactRoot.useRef<number>(0),
    pendingDocHashRef = reactArtifactRoot.useRef<string | null>(null),
    pendingMainJumpRef = reactArtifactRoot.useRef<
      | { type: "scrollTop"; top: number; section: string }
      | { type: "section"; section: string; hash?: string }
      | { type: "reveal"; entry: SearchEntry }
      | null
    >(null),
    activeDoc = reactArtifactRoot.useMemo(
      () =>
        activeView.kind === "doc"
          ? (view.docs.find((docItem) => docItem.path === activeView.path) ?? null)
          : null,
      [activeView, view.docs],
    ),
    activeDocHeadings = reactArtifactRoot.useMemo(
      () =>
        activeDoc !== null
          ? extractMarkdownHeadings(activeDoc.markdown, "ds-doc-h")
          : [],
      [activeDoc],
    ),
    activeComponent = reactArtifactRoot.useMemo(
      () =>
        activeView.kind === "components" && activeView.selected !== null
          ? (view.components.find((item) => item.name === activeView.selected) ?? null)
          : null,
      [activeView, view.components],
    );
  reactArtifactRoot.useEffect(() => {
    if (activeView.kind === "doc" && activeDoc === null) {
      setActiveView({ kind: "main" });
      setActiveHeadingId(null);
    }
  }, [activeView.kind, activeDoc]);
  reactArtifactRoot.useEffect(() => {
    if (activeView.kind !== "components") {
      return;
    }
    if (view.components.length === 0) {
      setActiveView({ kind: "main" });
      setActiveHeadingId(null);
      return;
    }
    if (activeView.selected !== null && activeComponent === null) {
      setActiveView((previous) =>
        previous.kind === "components" ? { ...previous, selected: null } : previous,
      );
    }
  }, [activeView.kind, activeView, activeComponent, view.components.length]);
  type DesignSystemHistoryEntry =
    | { kind: "main"; section: string; scrollTop: number }
    | { kind: "doc"; path: string; scrollTop: number }
    | { kind: "components"; selected: string | null; scrollTop: number }
    | { kind: "files"; filePath?: string };
  let navHistoryRef = reactArtifactRoot.useRef<DesignSystemHistoryEntry[]>([]),
    showFilesRef = reactArtifactRoot.useRef<((path?: string) => void) | null>(
      null,
    ),
    pushCurrentHistory = (origin?: DesignSystemHistoryEntry): void => {
      if (origin !== undefined) {
        navHistoryRef.current.push(origin);
        return;
      }
      const current = activeViewRef.current;
      const scrollTop = scrollerRef.current?.scrollTop ?? 0;
      if (current.kind === "doc") {
        navHistoryRef.current.push({
          kind: "doc",
          path: current.path,
          scrollTop,
        });
      } else if (current.kind === "components") {
        navHistoryRef.current.push({
          kind: "components",
          selected: current.selected,
          scrollTop,
        });
      } else {
        navHistoryRef.current.push({
          kind: "main",
          section: currentSectionRef.current,
          scrollTop,
        });
      }
    },
    openDoc = (
      path: string,
      hash?: string,
      origin?: DesignSystemHistoryEntry,
    ): void => {
      const current = activeViewRef.current;
      if (origin === undefined && current.kind === "doc" && current.path === path) {
        pendingDocHashRef.current = hash ?? null;
        return;
      }
      if (origin !== undefined || current.kind !== "doc") {
        pushCurrentHistory(origin);
      }
      pendingDocHashRef.current = hash ?? null;
      setActiveView((previous: ActiveDesignSystemView) => {
        if (previous.kind === "doc") {
          return { ...previous, path };
        }
        return {
          kind: "doc",
          path,
          returnSection:
            previous.kind === "components" ? previous.returnSection : currentSectionRef.current,
          returnScrollTop:
            previous.kind === "components"
              ? previous.returnScrollTop
              : (scrollerRef.current?.scrollTop ?? 0),
        };
      });
    },
    goBack = (): void => {
      const previous = navHistoryRef.current.pop();
      if (previous !== undefined) {
        setActiveHeadingId(null);
        if (previous.kind === "files") {
          setActiveView({ kind: "main" });
          showFilesRef.current?.(previous.filePath);
          return;
        }
        if (previous.kind === "doc") {
          setActiveView((current: ActiveDesignSystemView) => ({
            kind: "doc",
            path: previous.path,
            returnSection:
              current.kind === "main" ? currentSectionRef.current : current.returnSection,
            returnScrollTop:
              current.kind === "main" ? (scrollerRef.current?.scrollTop ?? 0) : current.returnScrollTop,
          }));
          return;
        }
        if (previous.kind === "components") {
          setActiveView((current: ActiveDesignSystemView) => ({
            kind: "components",
            selected: previous.selected,
            returnSection:
              current.kind === "main" ? currentSectionRef.current : current.returnSection,
            returnScrollTop:
              current.kind === "main" ? (scrollerRef.current?.scrollTop ?? 0) : current.returnScrollTop,
          }));
          return;
        }
        pendingMainJumpRef.current = {
          type: "scrollTop",
          top: previous.scrollTop,
          section: previous.section,
        };
        setActiveView({ kind: "main" });
        return;
      }
      const current = activeViewRef.current;
      if (current.kind === "doc") {
        pendingMainJumpRef.current = {
          type: "scrollTop",
          top: current.returnScrollTop,
          section: current.returnSection,
        };
        setActiveView({ kind: "main" });
        setActiveHeadingId(null);
      } else if (current.kind === "components") {
        pendingMainJumpRef.current =
          current.returnScrollTop >= 0
            ? {
                type: "scrollTop",
                top: current.returnScrollTop,
                section: "components",
              }
            : {
                type: "section",
                section: "components",
              };
        setActiveView({ kind: "main" });
        setActiveHeadingId(null);
      }
    },
    backFromDoc = goBack,
    openComponentsView = (
      selected: string | null,
      origin?: DesignSystemHistoryEntry,
    ): void => {
      const current = activeViewRef.current;
      if (
        origin === undefined &&
        current.kind === "components" &&
        current.selected === selected
      ) {
        return;
      }
      if (origin !== undefined || current.kind !== "components") {
        pushCurrentHistory(origin);
      }
      setActiveHeadingId(null);
      setActiveView((previous: ActiveDesignSystemView) => {
        if (previous.kind === "components") {
          return { ...previous, selected };
        }
        const fromComponents = currentSectionRef.current === "components";
        return {
          kind: "components",
          selected,
          returnSection: "components",
          returnScrollTop:
            previous.kind === "doc"
              ? -1
              : fromComponents
                ? (scrollerRef.current?.scrollTop ?? 0)
                : -1,
        };
      });
    },
    openComponentsOverview = (): void => openComponentsView(null),
    openComponent = (
      name: string,
      origin?: DesignSystemHistoryEntry,
    ): void => openComponentsView(name, origin),
    backFromComponents = goBack,
    focusDocHeadingElement = (target: HTMLElement): void => {
      if (target.id !== "") {
        pinnedHeadingIdRef.current = target.id;
        scrollSpyIgnoreUntilRef.current = Date.now() + 800;
        setActiveHeadingId(target.id);
      }
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    scrollHeadingInScroller = (hashOrId: string): boolean => {
      const root = scrollerRef.current;
      if (root === null) {
        return false;
      }
      const clean = hashOrId.startsWith("#") ? hashOrId.slice(1) : hashOrId;
      let decoded = clean;
      try {
        decoded = decodeURIComponent(clean);
      } catch {}
      const targetSlug = slugifyMarkdownHeading(decoded);
      const target = Array.from<HTMLElement>(
        root.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6"),
      ).find(
        (el: HTMLElement) =>
          el.id === decoded ||
          el.getAttribute("data-md-slug") === decoded ||
          el.getAttribute("data-md-slug") === targetSlug,
      );
      if (target === undefined) {
        return false;
      }
      focusDocHeadingElement(target);
      return true;
    };
  let activeCompKey =
    activeView.kind === "components" ? (activeView.selected ?? "__overview__") : "";
  reactArtifactRoot.useLayoutEffect(() => {
    if (activeView.kind !== "components") {
      return;
    }
    if (scrollerRef.current !== null) {
      scrollerRef.current.scrollTop = 0;
    }
  }, [activeView.kind, activeCompKey]);
  let activeDocPathKey = activeView.kind === "doc" ? activeView.path : "";
  reactArtifactRoot.useLayoutEffect(() => {
    if (activeView.kind !== "doc" || activeDoc === null) {
      return;
    }
    pinnedHeadingIdRef.current = null;
    scrollSpyIgnoreUntilRef.current = 0;
    const scroller = scrollerRef.current;
    const hash = pendingDocHashRef.current;
    pendingDocHashRef.current = null;
    if (hash && scroller !== null && scrollHeadingInScroller(hash)) {
      return;
    }
    if (scroller !== null) {
      scroller.scrollTop = 0;
    }
    setActiveHeadingId(activeDocHeadings[0]?.id ?? null);
  }, [activeView.kind, activeDocPathKey]);
  reactArtifactRoot.useEffect(() => {
    const scroller = scrollerRef.current;
    if (
      scroller === null ||
      activeView.kind !== "doc" ||
      activeDoc === null ||
      activeDocHeadings.length === 0
    ) {
      return;
    }
    const releasePin = (): void => {
      pinnedHeadingIdRef.current = null;
      scrollSpyIgnoreUntilRef.current = 0;
    };
    const updateActiveHeading = (): void => {
      if (Date.now() < scrollSpyIgnoreUntilRef.current) {
        return;
      }
      if (
        pinnedHeadingIdRef.current !== null &&
        activeDocHeadings.some((h) => h.id === pinnedHeadingIdRef.current)
      ) {
        setActiveHeadingId(pinnedHeadingIdRef.current);
        return;
      }
      const rect = scroller.getBoundingClientRect();
      const topOffset = rect.top + 96;
      const atBottom =
        scroller.scrollTop > 0 &&
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
      if (atBottom) {
        setActiveHeadingId(
          activeDocHeadings[activeDocHeadings.length - 1]?.id ?? null,
        );
        return;
      }
      let currentId: string | null = activeDocHeadings[0]?.id ?? null;
      for (const h of activeDocHeadings) {
        const el = scroller.querySelector<HTMLElement>(
          '[id="' + h.id.replace(/"/g, '\\"') + '"]',
        );
        if (el !== null && el.getBoundingClientRect().top <= topOffset) {
          currentId = h.id;
        }
      }
      setActiveHeadingId(currentId);
    };
    updateActiveHeading();
    scroller.addEventListener("wheel", releasePin, { passive: true });
    scroller.addEventListener("touchstart", releasePin, { passive: true });
    scroller.addEventListener("pointerdown", releasePin, { passive: true });
    scroller.addEventListener("scroll", updateActiveHeading, { passive: true });
    return () => {
      scroller.removeEventListener("wheel", releasePin);
      scroller.removeEventListener("touchstart", releasePin);
      scroller.removeEventListener("pointerdown", releasePin);
      scroller.removeEventListener("scroll", updateActiveHeading);
    };
  }, [activeView.kind, activeDoc, activeDocHeadings]);
  let handleNavigateMarkdownLinkRef = reactArtifactRoot.useRef<
    (href: string, basePath?: string) => void
  >(() => {});
  let markSectionRef = reactArtifactRoot.useRef(sectionScroller.mark);
  markSectionRef.current = sectionScroller.mark;
  let revealController = reactArtifactRoot.useMemo(
      () =>
        createEditorSectionNavigationActions({
          sectionLabel: (sectionId) =>
            sectionsRef.current.find((section) => section.id === sectionId)?.label,
          show: (sectionId) => {
            if (isDesignSystemSection(sectionId)) {
              jumpToSectionRef.current(sectionId);
            }
          },
          mark: (sectionId) => {
            if (isDesignSystemSection(sectionId)) {
              markSectionRef.current(sectionId);
            }
          },
          sectionEl: (sectionId) => sectionRefs.current[sectionId],
          say: announceLiveMessage,
        }),
      [],
    ),
    textReveal = useEditorSectionNavigation({
      sections: sectionRefs,
      port: sectionScroller.port,
      ...revealController,
    }),
    jumpToSection = (sectionId: string) => {
      textReveal.release();
      if (sections.some((section) => section.id === sectionId)) {
        sectionScroller.jump(sectionId);
      }
    },
    jumpToSectionRef = reactArtifactRoot.useRef(jumpToSection);
  jumpToSectionRef.current = jumpToSection;
  let hashTimerRef = reactArtifactRoot.useRef(0);
  reactArtifactRoot.useEffect(() => {
    if (!sectionScroller.moved) {
      return;
    }
    window.clearTimeout(hashTimerRef.current);
    hashTimerRef.current = window.setTimeout(
      () => replaceSectionHash(currentSection),
      200,
    );
    return () => window.clearTimeout(hashTimerRef.current);
  }, [currentSection, sectionScroller.moved]);
  reactArtifactRoot.useEffect(() => {
    let callback = () => {
      let value = window.location.hash.slice(1);
      if (
        isDesignSystemSection(value) &&
        value !== currentSectionRef.current
      ) {
        jumpToSectionRef.current(value);
      }
    };
    window.addEventListener("hashchange", callback);
    return () => window.removeEventListener("hashchange", callback);
  }, []);
  let revealAsset = (
      source: import("../../contracts/application").AssetRevealTarget,
    ): void => {
      sectionScroller.want(REVEAL_SECTION_BY_KIND[source.kind]);
      assetReveal.reveal(source);
    },
    starter = reactArtifactRoot.useMemo(
      () =>
        starterSectionState(
          emptySections,
          editable !== undefined,
          view.assetGroups.length === 0,
          view.extras.length > 0,
        ),
      [emptySections, editable, view.assetGroups.length, view.extras.length],
    ),
    [confirmation, setConfirmation] = (
      reactArtifactRoot as typeof React
    ).useState<ConfirmationState | null>(null),
    undoAvailable = useCoarsePointer(),
    announceUndoableChange = (message: string) => {
      if (!undoAvailable) {
        return announceLiveMessage(message);
      }
      let callback = () => {
          return;
        },
        value = showEditorPromiseNotification(
          message,
          <Button
            size={"sm"}
            onClick={() => {
              callback();
              closeToast(value);
              editor.undo.undo();
            }}
          >
            {uiMessage("design-system.designSystemApp.undo")}
          </Button>,
        );
      callback = editor.undo.subscribe(() => {
        callback();
        closeToast(value);
      });
    },
    focusTestId = (testId: string) => {
      let value =
        scrollerRef.current?.querySelector<HTMLElement>(
          '[data-testid="' + testId + '"]',
        ) ?? null;
      if (value === null) {
        return;
      }
      value.focus({
        preventScroll: true,
      });
      value.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    },
    sectionTitle = (sectionId: string, defaultTitle: string) =>
      snapshot.sectionTitles[sectionId] ?? defaultTitle,
    sectionHead = (sectionId: string, defaultTitle: string) => ({
      title: sectionTitle(sectionId, defaultTitle),
      defaultTitle: defaultTitle,
      "data-testid": "ds-card-" + sectionId,
    }),
    { colorEdit, spacingEdit, radiusEdit, shadowEdit, typeEdit, componentEdit, extraScaleEdit } = useTokenEditors({
      editable, snapshot, viewRef, setConfirmation, focusTestId, announceUndoableChange,
      getTokenFlow: () => tokenFlow,
    }),
    componentProps = reactArtifactRoot.useMemo(() => {
      if (!editorFeatureFlags.componentProps) {
        return;
      }
      let entries = new Map<string, InferredPropControl[]>(),
        value = snapshot.bundle.dts.map((bundleFile) => bundleFile.text);
      return (component: EditorComponent) => {
        let entry = entries.get(component.name);
        if (entry !== undefined) {
          return entry;
        }
        let propControls = inferComponentPropControls(component.name, [
          component.types,
          ...value,
        ]);
        entries.set(component.name, propControls);
        return propControls;
      };
    }, [snapshot.bundle.dts]),
    componentStage = reactArtifactRoot.useMemo(
      () => ({
        namespace: snapshot.bundle.namespace ?? "",
        globals: snapshot.bundle.declared.flatMap((declaration) =>
          declaration.global !== undefined ? [declaration.global] : [],
        ),
      }),
      [snapshot.bundle.namespace, snapshot.bundle.declared],
    ),
    lastChange = snapshot.lastChange,
    removeFont =
      editable === undefined
        ? undefined
        : (font: Pick<EditorFont, "path">) => {
            if (
              editable.exec(uiMessage("design-system.designSystemApp.removeFont") + font.path, (fontRemovalConfirmation) =>
                deleteFontFace(fontRemovalConfirmation, font.path),
              )
            ) {
              announceUndoableChange(
                uiMessage("design-system.designSystemApp.removed") + font.path.replace(/^(?:fonts|assets)\//, ""),
              );
            }
          },
    [openAssetPath, setOpenAssetPath] = (
      reactArtifactRoot as typeof React
    ).useState<string | null>(null),
    [assetsSurface, setAssetsSurface] = (
      reactArtifactRoot as typeof React
    ).useState<AssetsSurfaceMode>("auto"),
    [assetsDensity, setAssetsDensity] = (
      reactArtifactRoot as typeof React
    ).useState<AssetsDensity>("md"),
    [assetsViewMode, setAssetsViewMode] = (
      reactArtifactRoot as typeof React
    ).useState<AssetsViewMode>("grid"),
    openAssetContext = reactArtifactRoot.useMemo(() => {
      if (openAssetPath === null) {
        return null;
      }
      for (let group of view.assetGroups) {
        let index = group.assets.findIndex(
          (asset) => asset.path === openAssetPath,
        );
        if (index >= 0) {
          return {
            asset: group.assets[index],
            group: group,
            index: index,
          };
        }
      }
      return null;
    }, [openAssetPath, view.assetGroups]),
    openAsset = openAssetContext?.asset ?? null,
    copyAssetPath = (asset: EditorAsset): void => {
      void copyTextToClipboard(asset.path).then((copied) => {
        if (copied) {
          showEditorNotification(
            uiMessage("design-system.assets.copiedPath", { path: asset.path }),
          );
        }
      });
    },
    copyAssetSvg = (asset: EditorAsset): void => {
      void readAssetSvgSource(
        asset,
        snapshot.files,
        snapshot.storage,
      ).then((svgText) => {
        if (svgText === null) {
          showEditorNotification(
            uiMessage("design-system.assets.copySvgFailed", { name: asset.name }),
          );
          return;
        }
        void copyTextToClipboard(svgText).then((copied) => {
          showEditorNotification(
            copied
              ? uiMessage("design-system.assets.copiedSvg", { name: asset.name })
              : uiMessage("design-system.assets.copySvgFailed", { name: asset.name }),
          );
        });
      });
    },
    storageUsageText = assetStorageUsageMessage(blobCatalogue, {
      bytes: snapshot.blobBytesUsed,
      files: uniqueStoredBlobCount(snapshot.storage),
    }),
    missingBlobsNoticedRef = reactArtifactRoot.useRef(false);
  reactArtifactRoot.useEffect(() => {
    if (
      blobAnalysis === null ||
      blobAnalysis.missing.length === 0 ||
      missingBlobsNoticedRef.current
    ) {
      return;
    }
    missingBlobsNoticedRef.current = true;
    showEditorNotification(
      missingAssetsMessage(blobAnalysis.missing),
    );
  }, [blobAnalysis]);
  let {
      freeing: freeingStorage,
      freeSpaceLabel: freeSpaceText,
      askFree: askFreeStorage,
    } = useStorageReclaim({
      editable,
      editor,
      applicationDocument,
      system,
      blobAnalysis,
      freeingBlobIdsRef,
      askConfirmation: setConfirmation,
    }),
    downloadAsset = (asset: EditorAsset) => {
      readDownloadFileBytes(
        snapshot.files,
        asset.path,
        snapshot.storage,
      ).then((downloadData) => {
        if (downloadData === null) {
          artifactHealth.report(...DOWNLOAD_INTERNAL_FAILURE);
          showEditorNotification(
            uiMessage("design-system.designSystemApp.couldNotRead") + asset.name + " here",
          );
          return;
        }
        saveDownloadFile(
          asset.name,
          downloadData,
          asset.mime !== "" ? asset.mime : "application/octet-stream",
        ).then((healthOutcome) => {
          artifactHealth.report(
            ...downloadHealthOutcome(healthOutcome.shell)!,
          );
          if (
            healthOutcome.outcome === "withheld" ||
            healthOutcome.outcome === "refused" ||
            healthOutcome.outcome === "failed"
          ) {
            showEditorNotification(
              artifactDownloadResultMessage(asset.name, healthOutcome),
            );
          }
        });
      });
    },
    [handoffHost] = reactArtifactRoot.useState(() =>
      createClaudeDeliveryContextStore(),
    ),
    refreshHandoffHost = handoffHost.refresh;
  reactArtifactRoot.useEffect(() => {
    let callback = () => {
      if (document.visibilityState !== "hidden") {
        handoffHost.refresh();
      }
    };
    handoffHost.refresh();
    window.addEventListener("focus", callback);
    document.addEventListener("visibilitychange", callback);
    return () => {
      window.removeEventListener("focus", callback);
      document.removeEventListener("visibilitychange", callback);
    };
  }, [handoffHost]);
  let [handoffNotice, setHandoffNotice] = reactArtifactRoot.useState<{
      kind: "failed" | "suggested" | "copied";
      held: boolean;
      prompt: string;
    } | null>(null),
    [handoffBusy, setHandoffBusy] = reactArtifactRoot.useState(false),
    noticeWithAction = (
      message: string,
      actionLabel: string,
      action: () => void,
    ) => {
      let value = showEditorPromiseNotification(
        message,
        <Button
          size={"sm"}
          onClick={() => {
            closeToast(value);
            action();
          }}
        >
          {actionLabel}
        </Button>,
      );
    },
    copyHandoffPrompt = (prompt: string) =>
      void copyTextToClipboard(prompt).then((copiedText) =>
        copiedText
          ? showEditorNotification("Copied")
          : noticeWithAction(uiMessage("design-system.designSystemApp.copyFailed"), uiMessage("design-system.designSystemApp.copyIt"), () =>
              copyHandoffPrompt(prompt),
            ),
      ),
    askClaude = (
      request: ClaudeRequest,
      anchor?: Element | null,
      onComplete?: () => void,
    ) => {
      setHandoffNotice(null);
      setHandoffBusy(true);
      let value = handoffHost.current(),
        isDirty = applicationDocument.dirty(),
        deliveryRoad = chooseClaudeDeliveryRoad(request, value, isDirty);
      reportMigrationCleanupPressed(request, deliveryRoad);
      deliverClaudeRequest(request, anchor, value, isDirty)
        .then((source) => {
          reportMigrationCleanupResult(
            request,
            deliveryRoad,
            source.kind,
          );
          if (source.kind !== "staged") {
            refreshHandoffHost();
          }
          if (source.kind === "staged" && request.deliver === "send") {
            return;
          }
          if (source.kind === "unanswered" && onComplete !== undefined) {
            noticeWithAction(
              claudeSendResultMessage("unanswered"),
              // MineDesign: user-facing copy calls the agent "the agent", not Claude.
              uiMessage("design-system.designSystemApp.askTheAgent"),
              onComplete,
            );
            return;
          }
          if (source.kind === "staged" || source.kind === "unanswered") {
            showEditorNotification(
              claudeSendResultMessage(source.kind),
            );
            return;
          }
          if (source.kind === "sent") {
            showEditorNotification(uiMessage("design-system.designSystemApp.sentToTheAgentIt"));
            return;
          }
          setHandoffNotice({
            kind: source.kind,
            held: source.held === true,
            prompt: request.prompt,
          });
        })
        .finally(() => setHandoffBusy(false));
    },
    askGithub =
      editable === undefined
        ? undefined
        : (element: Element) =>
            askClaude(
              {
                get label() { return uiMessage("design-system.designSystemApp.syncFromGitHub"); },
                request: viewerGitHubSyncPrompt(
                  artifactPageAddress(),
                ),
                prompt: githubStarterPrompt(
                  artifactPageAddress(),
                ),
                deliver: "send",
              },
              element,
            ),
    optionsForWelcome = welcomeOptions(),
    connectorOptionLabel = optionsForWelcome.connect[0],
    uploadOptionLabel = optionsForWelcome.upload[0],
    askConnectors =
      editable === undefined
        ? undefined
        : (element: Element) =>
            askClaude(
              {
                label: connectorOptionLabel,
                request: viewerEmptySystemPrompt(
                  artifactPageAddress(),
                  connectorOptionLabel,
                ),
                prompt: ownerEmptySystemPrompt(
                  artifactPageAddress(),
                  connectorOptionLabel,
                ),
                deliver: "send",
              },
              element,
            ),
    {
      uploadPanelOpen, uploadPanelActiveRef, uploadPanelVisibleRef, intakeFiles, intakeFilePaths,
      keptIntakeCount, refusedUploadNames, openUploadPanel, backFromUpload, addWelcomeFiles,
      removeWelcomeFile, createFromWelcomeFiles, recordIntakeOutcome, announceIntakeOutcome,
    } = useWelcomeUpload({
      editable, editor, applicationDocument, system, currentSection,
      filesSnapshot: snapshot.files, uploadOptionLabel, jumpToSection, askClaude, noticeWithAction,
      getAddFiles: () => addFiles,
      getFileHandoffAction: () => fileHandoffAction,
    }),
    showWelcome = starter.hint || uploadPanelOpen,
    renderAssetThumbnail = (
      thumbnail: import("../../contracts/editor-runtime").AssetThumbnail,
      surface?: AssetPreviewSurface,
      density?: AssetsDensity,
    ): React.ReactElement => (
      <AssetDetailsPreview
        asset={thumbnail}
        files={snapshot.files}
        storage={snapshot.storage}
        size={"tile"}
        surface={surface}
        density={density}
      />
    ),
    renderUploadThumbnail = (file: File): React.ReactElement => {
      let entry = intakeFilePaths.get(file),
        value = (entry === undefined
          ? undefined
          : view.assetGroups
              .flatMap((group) => group.assets)
              .find((asset) => asset.path === entry)) ?? {
          path: entry ?? "",
          group: "",
          name: file.name,
          mime: mimeTypeForPath(file.name),
          ext: fileExtension(file.name),
          kind:
            entry !== undefined &&
            entry.startsWith(DESIGN_SYSTEM_PATHS.fontsDir)
              ? "font"
              : assetKindForPath(file.name),
          bytes: file.size,
        };
      return (
        <AssetTileThumbnail
          a={value}
          renderThumb={renderAssetThumbnail}
        />
      );
    },
    handoffNote =
      handoffNotice === null ? null : (
        <HandoffNotice
          kind={handoffNotice.kind}
          held={handoffNotice.held}
          prompt={handoffNotice.prompt}
          onCopy={() => copyHandoffPrompt(handoffNotice.prompt)}
        />
      ),
    sendFileHandoff = (request: ClaudeRequest, afterCopy: () => void) => {
      deliverClaudeRequest(
        request,
        null,
        handoffHost.current(),
        applicationDocument.dirty(),
      ).then((source) => {
        if (source.kind !== "staged") {
          refreshHandoffHost();
        }
        if (source.kind === "staged") {
          showEditorNotification(
            claudeSendResultMessage("staged"),
          );
        } else if (source.kind === "unanswered") {
          noticeWithAction(
            claudeSendResultMessage("unanswered"),
            // MineDesign: user-facing copy calls the agent "the agent", not Claude.
            uiMessage("design-system.designSystemApp.askTheAgent"),
            afterCopy,
          );
        } else if (source.kind === "sent") {
          showEditorNotification(uiMessage("design-system.designSystemApp.sentToTheAgentIt"));
        } else if (source.kind === "failed") {
          noticeWithAction(
            claudeDeliveryStatusMessage(
              "failed",
              source.held === true,
            ),
            uiMessage("design-system.designSystemApp.copyIt"),
            () => copyHandoffPrompt(request.prompt),
          );
        } else {
          showEditorNotification(
            claudeDeliveryStatusMessage(
              source.kind,
              source.held === true,
            ),
          );
        }
      });
    },
    fileHandoffAction = (items: RefusedUpload[]) => {
      let callback = () => {
        let value =
          items.length === 1
            ? // MineDesign: user-facing copy calls the agent "the agent", not Claude.
              uiMessage("design-system.designSystemApp.askTheAgentAboutThis")
            : uiMessage("design-system.designSystemApp.askTheAgentAbout") + String(items.length) + " files";
        sendFileHandoff(
          {
            label: value,
            request: ownerHandoffFilesPrompt(
              items,
              artifactPageAddress(),
            ),
            prompt: viewerHandoffFilesPrompt(
              items,
              artifactPageAddress(),
            ),
          },
          callback,
        );
      };
      return callback;
    },
    assetManager = useAssetGroupEditor({
      groups: view.assetGroups,
      edit: editable,
      files: () => system.getSnapshot().files,
      scroller: scrollerRef,
      openAsset: setOpenAssetPath,
      downloadAsset: downloadAsset,
      copyPath: copyAssetPath,
      copySvg: copyAssetSvg,
      askRemove: setConfirmation,
      removed: announceUndoableChange,
      reveal: revealAsset,
    }),
    addFiles = useAssetIntakeQueue({
      editable, editor, applicationDocument, system, intakeOptions, currentSectionRef,
      uploadPanelVisibleRef, getTokenDialog: () => tokenFlow.getDialog(),
      setIntakeBusy, setIntakeProgress, recordIntakeOutcome, announceIntakeOutcome, jumpToSection,
    }),
    uploadAssets =
      addFiles === undefined
        ? undefined
        : () => void pickUploadFiles().then(addFiles),
    uploadFonts =
      addFiles === undefined
        ? undefined
        : () =>
            void pickUploadFiles(
              false,
              FONT_FILE_ACCEPT,
            ).then(addFiles),
    [flashTarget, setFlashTarget] = (
      reactArtifactRoot as typeof React
    ).useState<TokenFlashTarget | null>(null),
    flashToken = (tokenName: string, shouldScroll = true, sectionId?: string) =>
      setFlashTarget({
        name: tokenName,
        scroll: shouldScroll,
        group: sectionId,
      });
  reactArtifactRoot.useEffect(() => {
    if (flashTarget === null) {
      return;
    }
    let current = scrollerRef.current,
      value = ["color", "style", "spacing", "corners", "family", "shadow"]
        .map(
          (tokenName) =>
            '[data-testid="ds-' + tokenName + "-" + flashTarget.name + '"]',
        )
        .join(", "),
      targetElement =
        current?.querySelector(value) ??
        (flashTarget.group !== undefined
          ? current?.querySelector(
              '[data-testid="ds-color-group-' + flashTarget.group + '"]',
            )
          : null);
    if (!(targetElement instanceof HTMLElement)) {
      return;
    }
    if (flashTarget.scroll && typeof targetElement.scrollIntoView === "function") {
      targetElement.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
    targetElement.classList.add("ds-flash");
    let flashTimer = window.setTimeout(() => {
      targetElement.classList.remove("ds-flash");
      setFlashTarget(null);
    }, 1200);
    return () => {
      window.clearTimeout(flashTimer);
      targetElement.classList.remove("ds-flash");
    };
  }, [flashTarget]);
  let valueThemes =
      themes.length > 0
        ? themes
        : [
            {
              id: "light",
              name: "Value",
            },
          ],
    defaultValueThemeId = valueThemes[0]?.id ?? "light",
    tokenFlow = useTokenDialogFlow({
      editable,
      snapshot,
      view,
      valueThemes,
      defaultValueThemeId,
      flashToken,
      revealAsset,
    }),
    themeGrounds = reactArtifactRoot.useMemo(
      () => previewThemeGroundColors(snapshot.tokens, valueThemes),
      [snapshot.tokens, valueThemes],
    ),
    previewGround =
      needsGround && previewThemeId !== undefined
        ? themeGrounds[previewThemeId]?.well
        : undefined,
    previewStageGround =
      previewThemeId !== undefined
        ? themeGrounds[previewThemeId]?.card
        : undefined,
    staticStatusInfo = previewStaticStatus(snapshot),
    previewsRunnable = staticStatusInfo.staticReason === "",
    inspectComponentForView = reactArtifactRoot.useMemo(() => {
      const cache = new Map<string, ComponentInspectionModel>();
      const bundleDts = snapshot.bundle.dts.map((bundleFile) => bundleFile.text);
      const hasLiveBundle =
        snapshot.bundle.js !== null && snapshot.bundle.js !== "";
      return (component: EditorComponent): ComponentInspectionModel => {
        const cached = cache.get(component.name);
        if (cached !== undefined) {
          return cached;
        }
        const model = inspectComponentForCatalog({
          name: component.name,
          dtsTexts: [component.types, ...bundleDts],
          hasPreview: component.previewHtml !== undefined,
          hasLiveBundle,
          bundleNamespace: snapshot.bundle.namespace,
          isStatic: !previewsRunnable,
          declaredComponents: snapshot.bundle.header?.components,
        });
        cache.set(component.name, model);
        return model;
      };
    }, [
      snapshot.bundle.dts,
      snapshot.bundle.js,
      snapshot.bundle.namespace,
      snapshot.bundle.header?.components,
      previewsRunnable,
    ]),
    announceDropLimit = (limit: number) =>
      showEditorNotification(
        String(limit) +
          " files left out — one drop takes up to " +
          String(MAX_DROPPED_FILES) +
          ". Drop the rest separately.",
      ),
    readDroppedFiles = (
      transfer: DataTransfer,
      onFiles: (files: File[]) => void,
    ) => {
      extractDroppedFiles(transfer).then(
        ({ files: files, leftOut: leftOut }) => {
          if (leftOut > 0) {
            announceDropLimit(leftOut);
          }
          if (files.length > 0) {
            onFiles(files);
          }
        },
      );
    },
    dropTarget = useFileDrop({
      disabled: addFiles === undefined,
      onFiles: (files, event) => {
        if (addFiles !== undefined) {
          readDroppedFiles(
            event.dataTransfer,
            uploadPanelActiveRef.current ? addWelcomeFiles : addFiles,
          );
        }
      },
    }),
    [exportBusy, setExportBusy] = reactArtifactRoot.useState(false),
    exportSystem = (format: "tokens" | "css" | "readme" | "zip") => {
      let value = system.getSnapshot();
      if (format === "tokens") {
        saveDownloadFile(
          "tokens.json",
          value.files[DESIGN_SYSTEM_PATHS.tokens] ??
            `{}
`,
          "application/json",
        ).then((result) =>
          showEditorNotification(
            artifactDownloadResultMessage("tokens.json", result),
          ),
        );
        return;
      }
      if (format === "css") {
        saveDownloadFile(
          "tokens.css",
          generateNamedTokensCss(value.tokens, value.title),
          "text/css",
        ).then((result) =>
          showEditorNotification(
            artifactDownloadResultMessage("tokens.css", result),
          ),
        );
        return;
      }
      if (format === "readme") {
        saveDownloadFile(
          "README.md",
          value.readme,
          "text/markdown",
        ).then((result) =>
          showEditorNotification(
            artifactDownloadResultMessage("README.md", result),
          ),
        );
        return;
      }
      setExportBusy(true);
      let archiveName = downloadZipBaseName(value.title) + ".zip";
      collectDownloadFiles(
        value.files,
        value.tokens,
        value.title,
        value.storage,
      )
        .then(
          async ({ entries: entries, skipped: skipped }): Promise<void> => {
            let saveResult = await saveDownloadFile(
              archiveName,
              createStoredZip(entries),
              "application/zip",
            );
            showEditorNotification(
              artifactDownloadResultMessage(
                archiveName,
                saveResult,
                " — " +
                  String(entries.length) +
                  " files" +
                  (skipped.length > 0
                    ? " (" +
                      String(skipped.length) +
                      " stored elsewhere are listed in manifest.json only)"
                    : ""),
              ),
            );
          },
        )
        .finally(() => setExportBusy(false));
    },
    typeEditWithActions =
      typeEdit === undefined
        ? undefined
        : {
            ...typeEdit,
            add: (sectionId?: string) => tokenFlow.openTypeStyle(sectionId),
            addSet: () => tokenFlow.openTypeStyle(NEW_TOKEN_GROUP_SENTINEL),
            uploadFont: uploadFonts,
          },
    [readmeTouched, setReadmeTouched] =
      reactArtifactRoot.useState(false),
    readmeTouchedRef = reactArtifactRoot.useRef(false),
    readmeSizeNoticeRef = reactArtifactRoot.useRef(false),
    readmeStarterWasShownRef = reactArtifactRoot.useRef(false),
    readmeEditorKeyRef = reactArtifactRoot.useRef(0),
    [readmeEditRetry, setReadmeEditRetry] =
      reactArtifactRoot.useState(0),
    markReadmeTouched = (touched: boolean) => {
      readmeTouchedRef.current = touched;
      setReadmeTouched(touched);
    },
    sectionIsEmptyOrStarter = (sectionId: string) =>
      starter.starter.has(sectionId) || emptySections.has(sectionId),
    starterSectionNote = (sectionId: string): string | undefined =>
      editable !== undefined && sectionIsEmptyOrStarter(sectionId)
        ? EMPTY_SECTION_HINTS[
            isExtraTokenSection(sectionId) ? "family" : sectionId
          ]
        : undefined,
    sectionHeaderActions = (sectionId: string): React.ReactNode => {
      if (sectionId === "assets") {
        const assetsButtonClass = (active: boolean, iconOnly = false): string =>
          "ds-theme-seg-btn ds-assets-seg-btn" +
          (iconOnly ? " ds-assets-seg-icon" : "") +
          (active ? " is-active" : "");
        return (
          <div className={"ds-assets-controls flex flex-wrap items-center gap-sm"} {...UNCOMMENTABLE_PROPS}>
            {[
              <div
                key={"surface"}
                className={"ds-theme-seg ds-assets-seg"}
                role={"radiogroup"}
                aria-label={uiMessage("design-system.assets.surfaceLabel")}
                data-testid={"ds-assets-surface"}
              >
                {[
                  <button
                    key={"auto"}
                    type={"button"}
                    role={"radio"}
                    aria-checked={assetsSurface === "auto"}
                    className={assetsButtonClass(assetsSurface === "auto")}
                    data-testid={"ds-assets-surface-auto"}
                    onClick={() => setAssetsSurface("auto")}
                  >
                    <Icon name={"Sun"} size={"xs"} />
                    <span>{uiMessage("design-system.assets.surfaceLight")}</span>
                  </button>,
                  <button
                    key={"dark"}
                    type={"button"}
                    role={"radio"}
                    aria-checked={assetsSurface === "dark"}
                    className={assetsButtonClass(assetsSurface === "dark")}
                    data-testid={"ds-assets-surface-dark"}
                    onClick={() => setAssetsSurface("dark")}
                  >
                    <Icon name={"Moon"} size={"xs"} />
                    <span>{uiMessage("design-system.assets.surfaceDark")}</span>
                  </button>,
                  <button
                    key={"checker"}
                    type={"button"}
                    role={"radio"}
                    aria-checked={assetsSurface === "checker"}
                    className={assetsButtonClass(assetsSurface === "checker")}
                    data-testid={"ds-assets-surface-checker"}
                    onClick={() => setAssetsSurface("checker")}
                  >
                    <span className={"ds-checker-dot"} aria-hidden={"true"} />
                    <span>{uiMessage("design-system.assets.surfaceChecker")}</span>
                  </button>,
                ]}
              </div>,
              assetsViewMode === "grid" ? (
                <div
                  key={"density"}
                  className={"ds-theme-seg ds-assets-seg"}
                  role={"radiogroup"}
                  aria-label={uiMessage("design-system.assets.densityLabel")}
                  data-testid={"ds-assets-density"}
                >
                  {[
                    <button
                      key={"sm"}
                      type={"button"}
                      role={"radio"}
                      aria-checked={assetsDensity === "sm"}
                      aria-label={uiMessage("design-system.assets.densitySmTitle")}
                      title={uiMessage("design-system.assets.densitySmTitle")}
                      className={assetsButtonClass(assetsDensity === "sm")}
                      data-testid={"ds-assets-density-sm"}
                      onClick={() => setAssetsDensity("sm")}
                    >
                      <span>{uiMessage("design-system.assets.densitySm")}</span>
                    </button>,
                    <button
                      key={"md"}
                      type={"button"}
                      role={"radio"}
                      aria-checked={assetsDensity === "md"}
                      aria-label={uiMessage("design-system.assets.densityMdTitle")}
                      title={uiMessage("design-system.assets.densityMdTitle")}
                      className={assetsButtonClass(assetsDensity === "md")}
                      data-testid={"ds-assets-density-md"}
                      onClick={() => setAssetsDensity("md")}
                    >
                      <span>{uiMessage("design-system.assets.densityMd")}</span>
                    </button>,
                    <button
                      key={"lg"}
                      type={"button"}
                      role={"radio"}
                      aria-checked={assetsDensity === "lg"}
                      aria-label={uiMessage("design-system.assets.densityLgTitle")}
                      title={uiMessage("design-system.assets.densityLgTitle")}
                      className={assetsButtonClass(assetsDensity === "lg")}
                      data-testid={"ds-assets-density-lg"}
                      onClick={() => setAssetsDensity("lg")}
                    >
                      <span>{uiMessage("design-system.assets.densityLg")}</span>
                    </button>,
                  ]}
                </div>
              ) : null,
              <div
                key={"view"}
                className={"ds-theme-seg ds-assets-seg"}
                role={"radiogroup"}
                aria-label={uiMessage("design-system.assets.viewLabel")}
                data-testid={"ds-assets-view"}
              >
                {[
                  <button
                    key={"grid"}
                    type={"button"}
                    role={"radio"}
                    aria-checked={assetsViewMode === "grid"}
                    aria-label={uiMessage("design-system.assets.viewGrid")}
                    title={uiMessage("design-system.assets.viewGrid")}
                    className={assetsButtonClass(assetsViewMode === "grid", true)}
                    data-testid={"ds-assets-view-grid"}
                    onClick={() => setAssetsViewMode("grid")}
                  >
                    <Icon name={"Grid"} size={"xs"} />
                  </button>,
                  <button
                    key={"list"}
                    type={"button"}
                    role={"radio"}
                    aria-checked={assetsViewMode === "list"}
                    aria-label={uiMessage("design-system.assets.viewList")}
                    title={uiMessage("design-system.assets.viewList")}
                    className={assetsButtonClass(assetsViewMode === "list", true)}
                    data-testid={"ds-assets-view-list"}
                    onClick={() => setAssetsViewMode("list")}
                  >
                    <Icon name={"ListBullet"} size={"xs"} />
                  </button>,
                ]}
              </div>,
              editable !== undefined && addFiles !== undefined ? (
                <SectionAddButton
                  key={"add"}
                  label={uiMessage("design-system.designSystemApp.newSet")}
                  onClick={showNewAssetGroup}
                  data-testid={"ds-page-add-" + sectionId}
                />
              ) : null,
            ]}
          </div>
        );
      }
      if (editable === undefined) {
        return;
      }
      if (sectionId === "shadows") {
        return (
          <SectionAddButton
            label={uiMessage("design-system.designSystemApp.add")}
            what={"Add shadow"}
            onClick={() => tokenFlow.openShadow()}
            data-testid={"ds-page-add-" + sectionId}
          />
        );
      }
      if (sectionId === "spacing" || sectionId === "corners") {
        let value: ScalarTokenKind =
          sectionId === "spacing" ? "spacing" : "radius";
        return (
          <SectionAddButton
            label={uiMessage("design-system.designSystemApp.add")}
            what={"Add " + TOKEN_DEFAULTS[value].label}
            onClick={() =>
              tokenFlow.openScale(
                tokenScaleGroups(
                  value,
                  value === "spacing" ? view.spacing : view.corners,
                )[0] ?? {
                  kind: value,
                  name: "",
                  tokens: [],
                },
              )
            }
            data-testid={"ds-page-add-" + sectionId}
          />
        );
      }
      if (isExtraTokenSection(sectionId)) {
        let value = view.extras.find(
            (group) =>
              extraTokenFamilySectionId(group.key) === sectionId,
          ),
          action =
            value === undefined
              ? undefined
              : extraTokenScaleGroups([value])[0],
          handler =
            value === undefined ? undefined : extraScaleEdit(value.key)?.add;
        if (action === undefined || handler === undefined) {
          return undefined;
        } else {
          return (
            <SectionAddButton
              label={uiMessage("design-system.designSystemApp.add")}
              what={"Add " + value!.title.toLowerCase() + " token"}
              onClick={() => handler(action)}
              data-testid={"ds-page-add-" + sectionId}
            />
          );
        }
      }
      return;
    },
    extraScaleHead = (scaleGroup: ScalarScaleGroup) => {
      let value = tokenScaleGroupId(scaleGroup),
        groupLabel = tokenScaleGroupLabel(scaleGroup);
      return {
        title: sectionTitle(value, groupLabel),
        defaultTitle: groupLabel,
        "data-testid": "ds-card-" + value,
      };
    },
    docEditActions =
      editable === undefined
        ? undefined
        : {
            setText: (path: string, text: string): void =>
              void editable.set("doc:" + path, (documentContent) =>
                setAdditionalDocument(documentContent, path, text),
              ),
            done: () => editable.seal(),
          },
    editAssetGroupReadme =
      editable === undefined
        ? undefined
        : {
            setText: (path: string, text: string): void =>
              void editable.set("asset-readme:" + path, (documentContent) =>
                setDesignSystemFile(documentContent, path, text),
              ),
            done: () => editable.seal(),
          },
    docHeadFor = (document: ApplicationView["docs"][number]) => ({
      title: document.title,
      defaultTitle: document.title,
      get placeholder() {
        return uiMessage("design-system.designSystemApp.eGVoiceAndTone");
      },
      "data-testid": "ds-card-guidance-" + document.path,
      onRename:
        editable === undefined
          ? undefined
          : (text: string) => {
              let value = text.replace(/\s+/g, " ").trim();
              if (value === "" || value === document.title) {
                return;
              }
              if (firstMarkdownTitle(document.markdown) !== null) {
                editable.exec("rename " + document.path, (line) =>
                  setAdditionalDocument(
                    line,
                    document.path,
                    replaceMarkdownTitle(document.markdown, value),
                  ),
                );
                return;
              }
              let sanitizedName =
                  /\.[^.]+$/.exec(pathBasename(document.path))?.[0] ?? ".md",
                uploadedName = sanitizeUploadFileName(value).replace(
                  /\.(md|mdx)$/i,
                  "",
                );
              if (uploadedName === "") {
                return;
              }
              let targetPath =
                (pathDirname(document.path) === ""
                  ? ""
                  : pathDirname(document.path) + "/") +
                uploadedName +
                sanitizedName;
              if (targetPath === document.path) {
                return;
              }
              if (Object.hasOwn(snapshot.files, targetPath)) {
                showEditorNotification("There is already a " + targetPath);
                return;
              }
              if (
                !editable.exec("rename " + document.path, (line) =>
                  renameDesignSystemFile(line, document.path, targetPath),
                )
              ) {
                showEditorNotification(
                  "Can’t rename it to " +
                    targetPath +
                    " — that name isn’t one a file here can take",
                );
                return;
              }
              setActiveView((previous: ActiveDesignSystemView) =>
                previous.kind === "doc" && previous.path === document.path
                  ? { ...previous, path: targetPath }
                  : previous,
              );
              return humanizeDocumentFilename(targetPath);
            },
      onRemove:
        editable === undefined
          ? undefined
          : () => {
              if (
                editable.exec("remove " + document.path, (line) =>
                  deleteDesignSystemFiles(line, [document.path]),
                )
              ) {
                setActiveView((previous: ActiveDesignSystemView) =>
                  previous.kind === "doc" && previous.path === document.path
                    ? { kind: "main" }
                    : previous,
                );
                announceUndoableChange("Deleted " + document.title);
              }
            },
    }),
    renderReadme = (): React.ReactElement => {
      let value =
          starter.hint &&
          !readmeTouched &&
          view.readme.trim() === "" &&
          editable !== undefined &&
          !readOnly,
        markdown = value
          ? readmeStarterText()
          : removeTokenShortcutComments(view.readme);
      if (
        readmeStarterWasShownRef.current &&
        !value &&
        !readmeTouchedRef.current
      ) {
        readmeEditorKeyRef.current += 1;
      }
      readmeStarterWasShownRef.current = value;
      return (() => {
        const _Element = MarkdownEditor;
        const _elementProps = {
          markdown: markdown,
          docPath: DESIGN_SYSTEM_PATHS.readme,
          headingIdPrefix: "ds-overview-h",
          files: snapshot.files,
          storage: snapshot.storage,
          onNavigateLink: (href: string, basePath?: string) =>
            handleNavigateMarkdownLinkRef.current(href, basePath),
          readOnly: readOnly || editable === undefined,
          // MineDesign: user-facing copy calls the agent "the agent", not Claude.
          get placeholder() { return uiMessage("design-system.designSystemApp.writeTheBrandBookHereOrAskTheAgentTo"); },
          onMarkdown: (markdownContent: string) => {
            let current = readmeTouchedRef.current,
              flag = false,
              showSizeNotice = false;
            readmeTouchedRef.current = true;
            editable?.set("readme", (documentContent) => {
              if (
                value &&
                !current &&
                (
                  documentContent.files[DESIGN_SYSTEM_PATHS.readme] ?? ""
                ).trim() !== ""
              ) {
                flag = true;
                return documentContent;
              }
              showSizeNotice =
                markdownContent !==
                  (documentContent.files[DESIGN_SYSTEM_PATHS.readme] ?? "") &&
                markdownContent !== "" &&
                !fileFitsInlineBudgets(
                  documentContent,
                  DESIGN_SYSTEM_PATHS.readme,
                  markdownContent,
                );
              return setDesignSystemReadme(documentContent, markdownContent);
            });
            if (showSizeNotice && !readmeSizeNoticeRef.current) {
              showEditorNotification(
                README_SIZE_EXCEEDED_MESSAGE(),
              );
            }
            readmeSizeNoticeRef.current = showSizeNotice;
            if (flag) {
              readmeTouchedRef.current = current;
              setReadmeEditRetry((retryCount) => retryCount + 1);
            } else {
              markReadmeTouched(true);
            }
          },
          onDone: () => editable?.seal(),
        };
        const _elementKey =
          "readme-" +
          String(readmeEditorKeyRef.current) +
          "-" +
          String(readmeEditRetry);
        return <_Element key={_elementKey} {..._elementProps} />;
      })();
    },
    renderSection = (sectionId: string): React.ReactNode => {
      if (isExtraTokenSection(sectionId)) {
        let value = view.extras.filter(
          (group) =>
            extraTokenFamilySectionId(group.key) === sectionId,
        );
        return (
          <TokenScaleSections
            groups={extraTokenScaleGroups(value)}
            editFor={(group: ScalarScaleGroup) =>
              extraScaleEdit(group.family?.key ?? "")
            }
            headFor={extraScaleHead}
          />
        );
      }
      switch (sectionId) {
        case "spacing":
          return (
            <TokenScaleSections
              groups={tokenScaleGroups("spacing", view.spacing)}
              editFor={() => spacingEdit}
            />
          );
        case "corners":
          return (
            <TokenScaleSections
              groups={tokenScaleGroups("radius", view.corners)}
              editFor={() => radiusEdit}
            />
          );
        case "readme":
          return (
            <jsxDesignSystemApp.Fragment>
              {[<SectionSheet>
                  {[snapshot.cover !== null ? (
                      <CoverPreview
                        cover={snapshot.cover}
                        head={createPreviewHead(
                          snapshot,
                          hostThemeMode,
                          hostThemeId,
                          false,
                        )}
                      />
                    ) : null, <ReadmeArticle>
                      {renderReadme()}
                    </ReadmeArticle>]}
                </SectionSheet>, showWelcome &&
                editable !== undefined &&
                addFiles !== undefined ? (
                  <WelcomeSheet
                    onGithub={askGithub}
                    onConnect={askConnectors}
                    onUpload={openUploadPanel}
                    busy={handoffBusy}
                    note={handoffNote}
                    panel={
                      uploadPanelOpen ? (
                        <BrandUploadPanel
                          files={intakeFiles}
                          onFiles={addWelcomeFiles}
                          onLeftOut={announceDropLimit}
                          intake={{
                            busy: intakeBusy,
                            kept: keptIntakeCount,
                            refused: refusedUploadNames,
                            save:
                              intakeBusy ||
                              saveState.status === "ready" ||
                              saveState.status === "saved"
                                ? "clean"
                                : saveState.status === "error"
                                  ? "error"
                                  : saveState.status === "dirty" &&
                                      applicationDocument.saveMode() !== "auto"
                                    ? "hold"
                                    : saveState.status === "dirty" ||
                                        saveState.status === "saving" ||
                                        saveState.status === "cached"
                                      ? "saving"
                                      : "clean",
                          }}
                          handing={handoffBusy}
                          onRemove={removeWelcomeFile}
                          thumb={renderUploadThumbnail}
                          onCreate={() => createFromWelcomeFiles(intakeFiles)}
                          onBack={
                            intakeFiles.length === 0
                              ? backFromUpload
                              : undefined
                          }
                        />
                      ) : undefined
                    }
                  />
                ) : null, <DocumentSections
                  docs={view.docs}
                  onOpenDoc={(path: string) => openDoc(path)}
                  edit={docEditActions}
                  headFor={docHeadFor}
                />]}
            </jsxDesignSystemApp.Fragment>
          );
        case "colors":
          return (
            <ColorsSection
              themes={themes}
              groups={view.colorGroups}
              names={colorTokenNames}
              edit={colorEdit}
              askClaude={askClaude}
              busy={handoffBusy}
            />
          );
        case "type":
          return (
            <TypographySection
              groups={view.typeGroups}
              families={view.families}
              familyNames={view.familyNames}
              fonts={view.fonts}
              onRemoveFont={removeFont}
              edit={typeEditWithActions}
              headFor={(group: EditorTypeGroup) => ({
                title: group.name,
                defaultTitle: group.name,
                "data-testid": "ds-card-type-" + group.name,
                onRename:
                  editable === undefined
                    ? undefined
                    : (newName: string) => {
                        if (
                          newName !== "" &&
                          !editable.exec("rename " + group.name, (styleRenameConfirmation) =>
                            renameTypographyGroup(
                              styleRenameConfirmation,
                              group.name,
                              newName,
                            ),
                          )
                        ) {
                          showEditorNotification(
                            "There is already a set called " + newName,
                          );
                        }
                      },
                onRemove:
                  editable === undefined
                    ? undefined
                    : () =>
                        setConfirmation({
                          get title() { return uiMessage("design-system.designSystemApp.delete2", { subject: String(group.name), detail: String(group.styles.length > 0 ? (" and its " + String(group.styles.length) + (group.styles.length === 1
                                  ? " style?"
                                  : " styles?")) : ("?")) }); },
                          get confirmLabel() { return uiMessage("design-system.designSystemApp.delete"); },
                          body: "The set and every style in it leave tokens.json. Undo brings the set back.",
                          run: () => {
                            if (
                              !viewRef.current.typeGroups.some(
                                (style) => style.name === group.name,
                              )
                            ) {
                              showEditorNotification(
                                group.name +
                                  " changed meanwhile. Nothing was deleted.",
                              );
                            } else if (
                              editable.exec(
                                "remove " + group.name,
                                (style) =>
                                  deleteTypographyGroup(
                                    style,
                                    group.name,
                                  ),
                              )
                            ) {
                              announceUndoableChange(
                                "Deleted " + group.name,
                              );
                            }
                            requestAnimationFrame(() =>
                              focusTestId("ds-add-type-set"),
                            );
                          },
                        }),
              })}
            />
          );
        case "shadows":
          return (
            <ShadowsSection
              shadows={view.shadows}
              themes={valueThemes}
              grounds={themeGrounds}
              previewThemeId={hostThemeId}
              edit={
                shadowEdit === undefined
                  ? undefined
                  : {
                      ...shadowEdit,
                      add: tokenFlow.openShadow,
                    }
              }
              head={sectionHead("shadow", "Shadows")}
            />
          );
        case "components": {
          let value = createPreviewHead(
            snapshot,
            stageMode,
            previewThemeId,
            true,
            previewGround,
          );
          return (
            <ComponentsSection
              components={view.components}
              mode={stageMode}
              previewGround={previewStageGround}
              renderPreview={(
                component: EditorComponent,
                previewOptions: {
                  height: number;
                },
                previewMode: import("../../contracts/preview").PreviewMode,
                propValues?: import("../../contracts/editor-runtime").ComponentPropValues,
                testId?: string,
              ) =>
                renderComponentPreview(
                  component,
                  previewOptions,
                  createPreviewHead(
                    snapshot,
                    previewMode,
                    previewThemeId,
                    true,
                    previewGround,
                  ),
                  propValues === undefined
                    ? undefined
                    : {
                        ...componentStage,
                        values: propValues,
                      },
                  testId,
                )
              }
              propsOf={componentProps}
              inspectComponent={inspectComponentForView}
              onOpenComponent={openComponent}
              edit={componentEdit}
              head={sectionHead("components", "Components")}
              staticNote={value.staticReason}
              staticFiles={value.staticMissing}
            />
          );
        }
        case "assets":
          return (
            <AssetGroupsList
              groups={view.assetGroups}
              tiles={assetManager.tiles}
              viewMode={assetsViewMode}
              density={assetsDensity}
              surface={assetsSurface}
              files={snapshot.files}
              storage={snapshot.storage}
              reveal={assetSearchReveal}
              renderThumb={renderAssetThumbnail}
              onOpen={(asset: EditorAsset) => setOpenAssetPath(asset.path)}
              onCopyPath={copyAssetPath}
              onCopySvg={copyAssetSvg}
              onEditGroupReadme={editAssetGroupReadme}
              onNavigateLink={(href: string, basePath?: string) =>
                handleNavigateMarkdownLinkRef.current(href, basePath)
              }
              onUpload={
                addFiles === undefined
                  ? undefined
                  : (group: EditorAssetGroup) =>
                      void pickUploadFiles().then((files) =>
                        addFiles(files, group.name),
                      )
              }
              onDropFiles={
                addFiles === undefined
                  ? undefined
                  : (group: EditorAssetGroup, event: React.DragEvent) =>
                      readDroppedFiles(event.dataTransfer, (files) =>
                        addFiles(files, group.name),
                      )
              }
              onRename={
                editable === undefined
                  ? undefined
                  : (asset: EditorAsset, newPath: string) => {
                      let value =
                          /\.[A-Za-z0-9]{1,8}$/.exec(asset.name)?.[0] ?? "",
                        extension =
                          /\.(png|jpe?g|gif|webp|avif|svg|lottie|mp4|webm|mov|pdf|md|mdx|txt|json|woff2?|ttf|otf)$/i,
                        renamedPath =
                          value !== "" &&
                          !newPath.toLowerCase().endsWith(value.toLowerCase())
                            ? newPath.replace(extension, "") + value
                            : newPath,
                        callback = (
                          documentContent: import("../../contracts").DesignSystemContent,
                        ) =>
                          renameAssetFile(
                            documentContent,
                            asset.path,
                            renamedPath,
                          );
                      return performDesignSystemEdit(
                        editable,
                        callback,
                        () =>
                          editable.exec("rename " + asset.name, callback),
                        {
                          nameOf: () => asset.name,
                        },
                      );
                    }
              }
              headFor={(group: EditorAssetGroup) => {
                let value = "assets:" + group.name,
                  groupLabel = assetGroupDisplayName(group.name);
                return {
                  title: sectionTitle(value, groupLabel),
                  defaultTitle: groupLabel,
                  "data-testid": "ds-card-" + value,
                  ...assetManager.headFor(group),
                };
              }}
              footer={
                storageUsageText !== "" ? (
                  <span
                    className={"text-caption text-muted"}
                    data-testid={"ds-storage-used"}
                    role={freeingStorage ? "status" : undefined}
                  >
                    {[storageUsageText, freeingStorage ? (
                        <jsxDesignSystemApp.Fragment>
                          {[" ", <Spinner size={"sm"} />, " ", uiMessage("design-system.storage.cleaning")]}
                        </jsxDesignSystemApp.Fragment>
                      ) : freeSpaceText !== "" ? (
                        <jsxDesignSystemApp.Fragment>
                          {[" ", <TextLink
                              onClick={askFreeStorage}
                              data-testid={"ds-free-space"}
                            >
                              {freeSpaceText}
                            </TextLink>]}
                        </jsxDesignSystemApp.Fragment>
                      ) : null]}
                  </span>
                ) : undefined
              }
            />
          );
      }
    },
    navigationRef = (
      reactArtifactRoot as typeof React
    ).useRef<HTMLElement | null>(null),
    focusRegions = useFocusRegions([
      {
        el: () => navigationRef.current,
        fallback: () =>
          navigationRef.current?.querySelector<HTMLElement>(
            '[aria-current="location"]',
          ) ?? null,
      },
      {
        el: () => sectionRefs.current[currentSectionRef.current] ?? null,
        home: true,
        landOnSelf: true,
      },
      notificationsFocusRegion(),
    ]),
    navigateAndHint = (sectionId: string) => {
      if (!isDesignSystemSection(sectionId)) {
        return;
      }
      if (activeViewRef.current.kind !== "main") {
        pendingMainJumpRef.current = { type: "section", section: sectionId };
        setActiveView({ kind: "main" });
        setActiveHeadingId(null);
      } else {
        jumpToSection(sectionId);
      }
      let value = sections.find((section) => section.id === sectionId)?.label;
      if (
        value !== undefined &&
        navigationRef.current !== null &&
        navigationRef.current.contains(document.activeElement)
      ) {
        focusRegions.hint(value);
      }
    },
    handleNavigateMarkdownLink = (href: string, basePath?: string) => {
      const hashIdx = href.indexOf("#");
      const rawPathPart = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
      const rawHash = hashIdx >= 0 ? href.slice(hashIdx + 1) : "";
      const hashPart = (() => {
        try {
          return decodeURIComponent(rawHash);
        } catch {
          return rawHash;
        }
      })();
      if (rawPathPart === "" && hashPart !== "") {
        scrollHeadingInScroller(hashPart);
        return;
      }
      const resolved = resolveRelativeDocPath(basePath, rawPathPart);
      if (resolved === null) {
        return;
      }
      const currentSnapshot = system.getSnapshot();
      const currentView = viewRef.current;
      if (
        resolved === DESIGN_SYSTEM_PATHS.readme ||
        resolved.toLowerCase() === "readme.md"
      ) {
        if (activeViewRef.current.kind !== "main") {
          pendingMainJumpRef.current = {
            type: "section",
            section: "readme",
            hash: hashPart || undefined,
          };
          setActiveView({ kind: "main" });
          setActiveHeadingId(null);
        } else {
          jumpToSection("readme");
          if (hashPart !== "") {
            requestAnimationFrame(() => scrollHeadingInScroller(hashPart));
          }
        }
        return;
      }
      const rawFallbackPath = rawPathPart.replace(/^\/+/, "");
      const matchedDoc =
        currentView.docs.find(
          (d) =>
            d.path === resolved ||
            d.path === resolved + ".md" ||
            d.path === "docs/" + resolved,
        ) ??
        currentView.docs.find(
          (d) =>
            d.path === rawFallbackPath ||
            d.path === rawFallbackPath + ".md" ||
            d.path === "docs/" + rawFallbackPath,
        );
      if (matchedDoc !== undefined) {
        openDoc(matchedDoc.path, hashPart || undefined);
        return;
      }
      if (resolved.startsWith(DESIGN_SYSTEM_PATHS.componentsDir)) {
        const compFolder = resolved
          .slice(DESIGN_SYSTEM_PATHS.componentsDir.length)
          .split("/")[0];
        const matchedComp = currentView.components.find(
          (c) =>
            c.name === compFolder ||
            c.name.toLowerCase() === compFolder?.toLowerCase(),
        );
        if (matchedComp !== undefined) {
          openComponent(matchedComp.name);
          return;
        }
      }
      if (Object.hasOwn(currentSnapshot.files, resolved)) {
        filesBrowser.show(resolved);
      }
    };
  handleNavigateMarkdownLinkRef.current = handleNavigateMarkdownLink;
  let searchIndex: SearchEntry[] = reactArtifactRoot.useMemo(
      () =>
        buildSectionSearchIndex(
          view,
          sections,
          snapshot.sectionTitles,
        ),
      [view, sections, snapshot.sectionTitles],
    ),
    filesBrowser = useDesignSystemFilesBrowser({
      doc: applicationDocument,
      snap: snapshot,
      sections: sections,
      jump: navigateAndHint,
      openDoc: (path: string) =>
        openDoc(path, undefined, { kind: "files", filePath: path }),
      openComponent: (name: string, filePath?: string) =>
        openComponent(name, { kind: "files", filePath }),
      onNavigateLink: (href: string, basePath?: string) =>
        handleNavigateMarkdownLinkRef.current(href, basePath),
      mayEdit: !readOnly,
      showClose: !wideLayout,
    }),
    navigateOrOpenFiles = (sectionId: string) => {
      navHistoryRef.current = [];
      return sectionId === FILES_SECTION_ID
        ? filesBrowser.show()
        : filesBrowser.leave(() => navigateAndHint(sectionId));
    },
    [assetSearchReveal, setAssetSearchReveal] =
      reactArtifactRoot.useState<string | null>(null),
    revealSectionEntryOnMain = (entry: SearchEntry): void => {
      if (
        entry.target === undefined ||
        !isDesignSystemSection(entry.section)
      ) {
        return;
      }
      if (activeViewRef.current.kind !== "main") {
        pendingMainJumpRef.current = { type: "reveal", entry };
        setActiveView({ kind: "main" });
        setActiveHeadingId(null);
        return;
      }
      sectionScroller.mark(entry.section);
      assetManager.tiles.focus(null);
      setAssetSearchReveal(entry.asset ?? null);
      textReveal.reveal({
        section: entry.section,
        target: entry.target,
        label: entry.label,
      });
    },
    navigationSearch: NavigationSearch | undefined = emptySystem
      ? undefined
      : {
          index: searchIndex,
          tail: filesBrowser.searchEntries,
          onPick: (event: SearchEntry) => {
            if (
              event.section === FILES_SECTION_ID &&
              event.target !== undefined
            ) {
              return filesBrowser.show(event.target);
            }
            filesBrowser.close(false);
            if (
              event.section === "readme" &&
              event.target !== undefined &&
              event.target.startsWith("doc-")
            ) {
              const matchedDoc = viewRef.current.docs.find(
                (d) => commentTargetId("doc", d.path) === event.target,
              );
              if (matchedDoc !== undefined) {
                openDoc(matchedDoc.path);
                return;
              }
            }
            if (
              event.section === "components" &&
              event.target !== undefined &&
              event.target.startsWith("comp-")
            ) {
              const matchedComp = viewRef.current.components.find(
                (c) => commentTargetId("comp", c.name) === event.target,
              );
              if (matchedComp !== undefined) {
                openComponent(matchedComp.name);
                return;
              }
            }
            revealSectionEntryOnMain(event);
          },
        },
    showNavigation = !(emptySystem && editable === undefined),
    hasAutoSave = "loadState" in applicationDocument || applicationDocument.saveMode() === "auto",
    [saveState, setSaveState] =
      reactArtifactRoot.useState<ApplicationSaveState>(() =>
        applicationDocument.saveState(),
      );
  showFilesRef.current = filesBrowser.show;
  reactArtifactRoot.useEffect(() => {
    let value = applicationDocument.subscribeSave(setSaveState);
    setSaveState(applicationDocument.saveState());
    return value;
  }, [applicationDocument]);
  // MineDesign: 标注跳回一处（docs/design/canvas §10.6）：宿主的标注层（packages/design-system/src/editor/comment-targets.ts）
  // 派发 `minedesign:reveal-comment-target`，这里与搜索里选中一条走同一条路——索引里有这个目标就照它（素材另展开那一张），
  // 没有时按给的章节去等它出现
  let commentRevealRef = reactArtifactRoot.useRef({
    index: searchIndex,
    pick: navigationSearch?.onPick,
    revealOnMain: revealSectionEntryOnMain,
    closeFiles: () => filesBrowser.close(false),
  });
  commentRevealRef.current = {
    index: searchIndex,
    pick: navigationSearch?.onPick,
    revealOnMain: revealSectionEntryOnMain,
    closeFiles: () => filesBrowser.close(false),
  };
  reactArtifactRoot.useEffect(() => {
    let callback = (event: Event): void => {
      let detail = (event as CustomEvent<unknown>).detail as {
          target?: unknown;
          section?: unknown;
          label?: unknown;
        } | null,
        { index, pick, revealOnMain, closeFiles } = commentRevealRef.current;
      if (pick === undefined || typeof detail?.target !== "string") {
        return;
      }
      let target = detail.target,
        entry: SearchEntry | undefined =
          index.find((indexEntry) => indexEntry.target === target) ??
          (typeof detail.section === "string"
            ? {
                section: detail.section,
                label: typeof detail.label === "string" ? detail.label : target,
                words: [],
                target: target,
              }
            : undefined);
      if (entry !== undefined) {
        if (entry.section === "components" && target.startsWith("comp-")) {
          closeFiles();
          revealOnMain(entry);
        } else {
          pick(entry);
        }
      }
    };
    window.addEventListener("minedesign:reveal-comment-target", callback);
    return () =>
      window.removeEventListener("minedesign:reveal-comment-target", callback);
  }, []);
  let loaded = reactArtifactRoot.useSyncExternalStore(
      subscribeStoredSystemStatus,
      getStoredSystemStatus,
      getStoredSystemStatus,
    ).loaded,
    canEdit = editable !== undefined,
    liveUrls = supportsLivePreviewUrls();
  useBootWarnings(
    reactArtifactRoot.useMemo(
      () =>
        loaded && saveState.status !== "loading"
          ? {
              editingOff:
                saveState.message === get_MIGRATED_READONLY_MESSAGE(),
              editable: canEdit,
              content: liveUrls
                ? {
                    hasFiles: !emptySystem,
                    colorsEmpty: emptySections.has("colors"),
                    components: view.components,
                    previewsCantRun: !previewsRunnable,
                  }
                : null,
            }
          : null,
      [
        loaded,
        saveState,
        canEdit,
        liveUrls,
        emptySystem,
        emptySections,
        view.components,
        previewsRunnable,
      ],
    ),
  );
  let themeDisabledReason = previewThemeDisabledReason(
      themes.length,
      view.components,
      previewsRunnable,
    ),
    themeMenu = (
      <PreviewThemeMenu
        themes={themes}
        value={previewThemeId ?? ""}
        onChange={setSelectedThemeId}
        disabledWhy={themeDisabledReason}
      />
    ),
    toolbarIsShown = reactArtifactRoot.useSyncExternalStore(
      subscribeHostSaveChrome,
      hostDrawsReadOnly,
      () => false,
    ),
    liveBootNotice = saveState.status === "readonly" && saveState.message !== undefined
      ? bootLiveNotice(saveState.message)
      : undefined,
    showReadonlyChip =
      saveState.status === "readonly" &&
      saveState.message !== get_MIGRATED_READONLY_MESSAGE() &&
      !toolbarIsShown,
    saveControls = (
      <jsxDesignSystemApp.Fragment>
        {[hasAutoSave && editable !== undefined ? (
            <SaveStatusControl
              state={saveState}
              onRetry={() => {
                flushMarkdownCommitQueues();
                applicationDocument.save();
              }}
              tipSide={"top"}
            />
          ) : null, showReadonlyChip ? (
            <TooltipWrapper tip={(saveState.message) ?? (uiMessage("design-system.designSystemApp.readOnly"))}>
              <Badge
                icon={"Lock"}
                size={"sm"}
                role={"status"}
                data-testid={"ds-readonly-chip"}
              >
                {uiMessage("design-system.designSystemApp.readOnly")}
              </Badge>
            </TooltipWrapper>
          ) : null, !hasAutoSave &&
          editable !== undefined &&
          applicationDocument.saveMode() === "manual" ? (
            <TooltipWrapper
              tip={
                saveState.status === "error" ? ((saveState.message) ?? (uiMessage("design-system.designSystemApp.couldnTSaveTryAgain"))) : (saveState.status === "dirty" ? (uiMessage("design-system.designSystemApp.saveChanges")) : (uiMessage("design-system.designSystemApp.allChangesSaved")))
              }
            >
              <Button
                variant={
                  saveState.status === "dirty" || saveState.status === "error"
                    ? "primary"
                    : "secondary"
                }
                size={"sm"}
                disabled={
                  saveState.status !== "dirty" && saveState.status !== "error"
                }
                onClick={() => {
                  flushMarkdownCommitQueues();
                  applicationDocument.save();
                }}
                data-testid={"ds-save"}
              >
                {saveState.status === "saving" ? (uiMessage("design-system.designSystemApp.saving")) : (uiMessage("design-system.designSystemApp.save"))}
              </Button>
            </TooltipWrapper>
          ) : null]}
      </jsxDesignSystemApp.Fragment>
    ),
    showSaveControls =
      (hasAutoSave && editable !== undefined) ||
      showReadonlyChip ||
      (!hasAutoSave &&
        editable !== undefined &&
        applicationDocument.saveMode() === "manual"),
    navigationFooter = showSaveControls ? saveControls : undefined,
    pendingSections =
      editingOff &&
      handoffAvailable &&
      saveState.message === get_MIGRATED_READONLY_MESSAGE()
        ? {
            rows: PENDING_DESIGN_SYSTEM_SECTIONS,
            tip: get_MIGRATION_EMPTY_PAGE_TITLE(),
            panel: (section: SectionRow, onAsked: () => void) => (
              <ClaudeRequestButton
                label={section.label}
                ask={askClaude}
                busy={handoffBusy}
                onAsked={onAsked}
              />
            ),
          }
        : undefined,
    tokenDialogActions = {
      addColor: () => tokenFlow.openColor(),
      addStyle: () => tokenFlow.openTypeStyle(),
      addShadow: () => tokenFlow.openShadow(),
      uploadFont: () => uploadFonts?.(),
      uploadAsset: () => uploadAssets?.(),
    },
    [assetGroupDialogOpen, setAssetGroupDialogOpen] =
      reactArtifactRoot.useState(false),
    showNewAssetGroup = () => {
      if (addFiles !== undefined) {
        setAssetGroupDialogOpen(true);
      }
    },
    assetGroupDialog =
      assetGroupDialogOpen && addFiles !== undefined ? (
        <NewAssetGroupDialog
          groups={view.assetGroups.map((group) => group.name)}
          onClose={() => setAssetGroupDialogOpen(false)}
          onLeftOut={announceDropLimit}
          onCreate={(targetPath: string, files: File[]) => {
            if (!addFiles(files, targetPath)) {
              return false;
            }
            setAssetGroupDialogOpen(false);
            revealAsset({
              kind: "assets",
              key: targetPath,
            });
            return true;
          }}
        />
      ) : null,
    docSidebarMode =
      activeView.kind === "doc" && activeDoc !== null && !filesBrowser.open
        ? {
            doc: { path: activeDoc.path, title: activeDoc.title },
            docs: view.docs.map((d) => ({ path: d.path, title: d.title })),
            headings: activeDocHeadings,
            activeHeadingId,
            onBack: backFromDoc,
            onJumpHeading: (id: string) => {
              const target = scrollerRef.current?.querySelector<HTMLElement>(
                '[id="' + id.replace(/"/g, '\\"') + '"]',
              );
              if (target != null) {
                focusDocHeadingElement(target);
              }
            },
            onSwitchDoc: (path: string) => openDoc(path),
          }
        : undefined,
    componentsSidebarMode: ComponentSidebarMode | undefined =
      activeView.kind === "components" && !filesBrowser.open
        ? {
            active: activeView.selected,
            components: view.components.map((item) => ({
              name: item.name,
              group:
                (item.group ?? "").trim() ||
                uiMessage("design-system.components.otherGroup"),
              propCount: inspectComponentForView(item).props.length,
              summary:
                summarizeMarkdownDocument(item.guidelines ?? "") ||
                (item.subtitle ?? "").trim(),
            })),
            defaultGroupLabel: uiMessage("design-system.components.otherGroup"),
            onBack: backFromComponents,
            onSelectOverview: openComponentsOverview,
            onSelectComponent: openComponent,
          }
        : undefined;
  reactArtifactRoot.useLayoutEffect(() => {
    if (activeView.kind !== "main" || pendingMainJumpRef.current === null) {
      return;
    }
    const pending = pendingMainJumpRef.current;
    pendingMainJumpRef.current = null;
    const scroller = scrollerRef.current;
    if (pending.type === "scrollTop") {
      if (scroller !== null) {
        scroller.scrollTop = pending.top;
      }
      sectionScroller.mark(pending.section);
    } else if (pending.type === "section") {
      jumpToSectionRef.current(pending.section);
      if (pending.hash) {
        requestAnimationFrame(() => scrollHeadingInScroller(pending.hash!));
      }
    } else if (pending.type === "reveal") {
      sectionScroller.mark(pending.entry.section);
      assetManager.tiles.focus(null);
      setAssetSearchReveal(pending.entry.asset ?? null);
      textReveal.reveal({
        section: pending.entry.section,
        target: pending.entry.target!,
        label: pending.entry.label,
      });
    }
  }, [activeView.kind]);
  return (
    <ArtifactShell
      doc={applicationDocument}
      undo={editor.undo}
      undoShortcuts={!filesBrowser.open}
      hideToolbar={true}
      toolbarQuietReadOnlyReason={get_MIGRATED_READONLY_MESSAGE()}
      leading={
        showNavigation && wideLayout ? (
          <SidebarSectionNavigation
            sections={sections}
            tail={filesBrowser.row && [filesBrowser.row]}
            current={
              filesBrowser.open ? FILES_SECTION_ID : currentSection
            }
            onJump={navigateOrOpenFiles}
            dropProps={dropTarget.targetProps}
            footer={navigationFooter}
            navRef={navigationRef}
            marks={flaggedSections}
            search={navigationSearch}
            pending={pendingSections}
            docMode={docSidebarMode}
            componentsMode={componentsSidebarMode}
          />
        ) : (
          <jsxDesignSystemApp.Fragment />
        )
      }
    >
      <CdsRoot density={"compact"} className={"contents"}>
        {[<div
            className={"relative h-full min-h-0"}
            data-testid={"ds-drop-target"}
            {...dropTarget.targetProps}
          >
            {[<div
                className={
                  "ds-main relative flex h-full min-h-0 flex-col gap-lg overflow-x-hidden overflow-y-auto scroll-smooth bg-bg-warm px-lg text-body text-primary motion-reduce:scroll-auto pointer-coarse:[--prop-row-h:40px] data-[covered]:invisible [&>:first-child]:mt-lg"
                }
                {...filesBrowser.covered}
                data-mode={hostMode}
                data-layout={wideLayout ? "sidebar" : "page"}
                data-file-drag={dropTarget.over ? "" : undefined}
                data-testid={"ds-main"}
                ref={attachScroller}
              >
                {[showNavigation && !wideLayout ? (
                    <FloatingSectionNavigation
                      pending={pendingSections}
                      navRef={navigationRef}
                      edgeRef={floatingNavigationRef}
                      port={sectionScroller.port}
                      sections={sections}
                      tail={filesBrowser.row && [filesBrowser.row]}
                      current={
                        filesBrowser.open
                          ? FILES_SECTION_ID
                          : currentSection
                      }
                      onJump={navigateOrOpenFiles}
                      status={showSaveControls ? saveControls : undefined}
                      marks={flaggedSections}
                      search={navigationSearch}
                      docMode={docSidebarMode}
                      componentsMode={componentsSidebarMode}
                    />
                  ) : null, liveBootNotice !== undefined ? (
                    <div {...UNCOMMENTABLE_PROPS}>
                      <Callout
                        variant={"neutral"}
                        role={"status"}
                        data-testid={"ds-move-status"}
                      >
                        {liveBootNotice}
                      </Callout>
                    </div>
                  ) : null, <SaveConflictBanners doc={applicationDocument} />, <MigrationCleanupBanner
                    ask={
                      editable === undefined &&
                      saveState.message !== get_MIGRATED_READONLY_MESSAGE()
                        ? undefined
                        : askClaude
                    }
                    busy={handoffBusy}
                  />, lastChange !== null &&
                  isCiLastChange(lastChange) &&
                  !readOnly
                    ? (() => {
                        const PipelineBannerElement = PipelineChangeBanner;
                        const pipelineBannerProps = {
                          change: lastChange,
                        };
                        const pipelineBannerKey = lastChange.at;
                        return (
                          <PipelineBannerElement key={pipelineBannerKey} {...pipelineBannerProps} />
                        );
                      })()
                    : null, <MigrationLeftOutBanner />, <IndexRecoveryBanner />, !showWelcome && handoffNote !== null ? (
                    <SectionUsageNote
                      note={handoffNote}
                      edgeRef={handoffNoticeRef}
                    />
                  ) : null, emptySystem && editable === undefined ? (
                    <EmptyDesignSystem />
                  ) : activeView.kind === "doc" && activeDoc !== null ? (
                    <div
                      className={"ds-section flex flex-col gap-lg focus:outline-none"}
                      data-testid={"ds-doc-detail-section"}
                    >
                      <DocumentDetailView
                        doc={activeDoc}
                        head={docHeadFor(activeDoc)}
                        files={snapshot.files}
                        storage={snapshot.storage}
                        edit={docEditActions}
                        onNavigateLink={(href: string, basePath?: string) =>
                          handleNavigateMarkdownLinkRef.current(href, basePath)
                        }
                      />
                    </div>
                  ) : activeView.kind === "components" ? (
                    <div
                      className={"ds-section flex flex-col gap-lg focus:outline-none"}
                      data-testid={"ds-components-detail-section"}
                    >
                      {activeComponent !== null ? (
                        <ComponentDetailView
                          component={activeComponent}
                          components={view.components}
                          mode={stageMode}
                          previewGround={previewStageGround}
                          themeControl={themeMenu}
                          renderPreview={(
                            component: EditorComponent,
                            previewOptions: { height: number },
                            previewMode: import("../../contracts/preview").PreviewMode,
                            propValues?: import("../../contracts/editor-runtime").ComponentPropValues,
                            testId?: string,
                          ) =>
                            renderComponentPreview(
                              component,
                              previewOptions,
                              createPreviewHead(
                                snapshot,
                                previewMode,
                                previewThemeId,
                                true,
                                previewGround,
                              ),
                              propValues === undefined
                                ? undefined
                                : {
                                    ...componentStage,
                                    values: propValues,
                                  },
                              testId,
                            )
                          }
                          inspection={inspectComponentForView(activeComponent)}
                          edit={componentEdit}
                          files={snapshot.files}
                          storage={snapshot.storage}
                          staticNote={staticStatusInfo.staticReason}
                          staticFiles={staticStatusInfo.staticMissing}
                          onSelectComponent={openComponent}
                          onNavigateLink={(href: string, basePath?: string) =>
                            handleNavigateMarkdownLinkRef.current(href, basePath)
                          }
                        />
                      ) : (
                        <ComponentsOverviewView
                          components={view.components}
                          mode={stageMode}
                          previewGround={previewStageGround}
                          themeControl={themeMenu}
                          renderPreview={(
                            component: EditorComponent,
                            previewOptions: { height: number },
                            previewMode: import("../../contracts/preview").PreviewMode,
                            propValues?: import("../../contracts/editor-runtime").ComponentPropValues,
                            testId?: string,
                          ) =>
                            renderComponentPreview(
                              component,
                              previewOptions,
                              createPreviewHead(
                                snapshot,
                                previewMode,
                                previewThemeId,
                                true,
                                previewGround,
                              ),
                              propValues === undefined
                                ? undefined
                                : {
                                    ...componentStage,
                                    values: propValues,
                                  },
                              testId,
                            )
                          }
                          inspectComponent={inspectComponentForView}
                          onOpenComponent={openComponent}
                          staticNote={staticStatusInfo.staticReason}
                          staticFiles={staticStatusInfo.staticMissing}
                        />
                      )}
                    </div>
                  ) : (
                    sections.map((section, sectionIndex) =>
                      (() => {
                        const SectionElement = "section";
                        const sectionProps = {
                          ref: (sectionElementRef: HTMLElement | null) => {
                            sectionRefs.current[section.id] = sectionElementRef;
                          },
                          tabIndex: -1,
                          className:
                            "ds-section flex flex-col gap-lg focus:outline-none",
                          "aria-label": section.label,
                          "data-current":
                            section.id === currentSection ? "" : undefined,
                          "data-testid": "ds-section-" + section.id,
                          children: (
                            <LazySection
                              root={sectionScroller.port}
                              eager={
                                sectionIndex < 2 ||
                                sectionScroller.wanted.has(section.id)
                              }
                              standIn={
                                <SectionSheet>
                                  <SectionHeader
                                    title={section.label}
                                  />
                                </SectionSheet>
                              }
                            >
                              {() =>
                                section.id === "colors" ? (
                                  <SectionSheet>
                                    {[<ColorsSectionHeader
                                        edit={colorEdit}
                                        note={starterSectionNote("colors")}
                                      />, sectionIsEmptyOrStarter("colors") ? (
                                        <EmptySectionHint
                                          kind={"colors"}
                                          readOnly={editable === undefined}
                                        />
                                      ) : (
                                        renderSection("colors")
                                      )]}
                                  </SectionSheet>
                                ) : section.id === "type" ? (
                                  <SectionSheet>
                                    {[<TypographySectionHeader
                                        edit={typeEditWithActions}
                                        note={starterSectionNote("type")}
                                      />, sectionIsEmptyOrStarter("type") ? (
                                        <EmptySectionHint
                                          kind={"type"}
                                          readOnly={editable === undefined}
                                        />
                                      ) : (
                                        renderSection("type")
                                      )]}
                                  </SectionSheet>
                                ) : section.id === "readme" ? (
                                  editable === undefined &&
                                  view.readme.trim() === "" &&
                                  view.docs.length === 0 ? (
                                    <SectionSheet>
                                      {[<SectionHeader
                                          title={section.label}
                                          pageId={section.id}
                                        />, <EmptyEditorList
                                          text={"Nothing here yet."}
                                        />]}
                                    </SectionSheet>
                                  ) : (
                                    renderSection("readme")
                                  )
                                ) : (
                                  <SectionSheet>
                                    {[<SectionHeader
                                        title={section.label}
                                        pageId={section.id}
                                        data-testid={
                                          "ds-page-head-" + section.id
                                        }
                                        actions={
                                          section.id === "components" ? (
                                            <div className={"flex flex-wrap items-center gap-xs"}>
                                              {[themeMenu, view.components.length > 0 ? (
                                                  <Button
                                                    variant={"secondary"}
                                                    size={"sm"}
                                                    data-testid={"ds-open-all-components"}
                                                    onClick={openComponentsOverview}
                                                  >
                                                    {[<span>{uiMessage("design-system.components.allComponents")}</span>, <Icon name={"ArrowRight"} size={"xs"} className={"text-muted"} />]}
                                                  </Button>
                                                ) : null]}
                                            </div>
                                          ) : (
                                            sectionHeaderActions(section.id)
                                          )
                                        }
                                        note={starterSectionNote(section.id)}
                                      />, sectionIsEmptyOrStarter(section.id) ? (
                                        <EmptySectionHint
                                          kind={
                                            isExtraTokenSection(section.id)
                                              ? "family"
                                              : section.id as import("../../contracts/token-editors").EmptySectionKind
                                          }
                                          readOnly={editable === undefined}
                                        />
                                      ) : isDesignSystemSection(section.id) ? (
                                        renderSection(section.id)
                                      ) : null]}
                                  </SectionSheet>
                                )
                              }
                            </LazySection>
                          ),
                        };
                        const sectionKey = section.id;
                        return (
                          <SectionElement key={sectionKey} {...sectionProps} />
                        );
                      })(),
                    )
                  ), intakeProgress !== null ? (
                    <IntakeProgressStatus
                      text={intakeProgress}
                      quiet={dropTarget.over}
                    />
                  ) : null, emptySystem ? null : (
                    <footer
                      className={"ds-page-footer px-xs"}
                      data-testid={"ds-page-footer"}
                      {...UNCOMMENTABLE_PROPS}
                    >
                      <PipelineChangeSummary change={lastChange} />
                    </footer>
                  ), openAsset !== null && openAssetContext !== null
                    ? (() => {
                        const AssetDialogElement = AssetDetailsDialog;
                        const assetDialogProps = {
                          asset: openAsset,
                          files: snapshot.files,
                          storage: snapshot.storage,
                          siblings: openAssetContext.group.assets,
                          siblingIndex: openAssetContext.index,
                          onNavigate: (nextAsset: EditorAsset) =>
                            setOpenAssetPath(nextAsset.path),
                          initialSurface: assetsSurface,
                          onCopyPath: copyAssetPath,
                          onCopySvg: copyAssetSvg,
                          focusName: assetManager.renaming === openAsset.path,
                          onClose: () => {
                            setOpenAssetPath(null);
                            assetManager.clearRenaming();
                          },
                          onDownload: () => downloadAsset(openAsset),
                          onRemove:
                            editable === undefined
                              ? undefined
                              : () => {
                                  setOpenAssetPath(null);
                                  assetManager.clearRenaming();
                                  assetManager.remove([openAsset.path]);
                                },
                          onRename:
                            editable === undefined
                              ? undefined
                              : (assetPath: string) => {
                                  let value = openAsset,
                                    callback = (
                                      content: import("../../contracts").DesignSystemContent,
                                    ) =>
                                      renameAssetFile(
                                        content,
                                        value.path,
                                        assetPath,
                                      );
                                  return performDesignSystemEdit(
                                    editable,
                                    callback,
                                    () => {
                                      if (
                                        !editable.exec(
                                          "rename " + value.name,
                                          callback,
                                        )
                                      ) {
                                        return false;
                                      }
                                      setOpenAssetPath((openPath) =>
                                        openPath === value.path
                                          ? (pathDirname(
                                              value.path,
                                            ) === ""
                                              ? ""
                                              : pathDirname(
                                                  value.path,
                                                ) + "/") +
                                            sanitizeUploadFileName(
                                              assetPath,
                                            )
                                          : openPath,
                                      );
                                      return true;
                                    },
                                    {
                                      nameOf: () => value.name,
                                    },
                                  );
                                },
                        };
                        return (
                          <AssetDialogElement {...assetDialogProps} />
                        );
                      })()
                    : null, assetManager.overlay, assetGroupDialog, tokenFlow.dialog !== null ? (
                    <AddTokenDialog
                      req={tokenFlow.dialog.req}
                      onClose={tokenFlow.close}
                      onSubmit={tokenFlow.submit}
                    />
                  ) : null, confirmation !== null ? (
                    <ConfirmRemoveDialog
                      title={confirmation.title}
                      confirmLabel={confirmation.confirmLabel}
                      onCancel={() => setConfirmation(null)}
                      onConfirm={() => {
                        let run = confirmation.run;
                        setConfirmation(null);
                        run();
                      }}
                    >
                      {confirmation.body}
                    </ConfirmRemoveDialog>
                  ) : null]}
              </div>, filesBrowser.layer, <FileDropOverlay
                show={dropTarget.over}
                label={uiMessage("design-system.designSystemApp.dropToAddToThisDesignSystem")}
                hint={"Fonts, logos, images, reference files — folders too"}
              />]}
          </div>, <LiveAnnouncer />]}
      </CdsRoot>
    </ArtifactShell>
  );
}
function get_CLAUDE_COMMENT_SENT_MESSAGE() {
  return uiMessage("design-system.designSystemApp.sentToTheAgentIt");
}
export {
  artifactDownloadResultMessage,
  BACKGROUND_COLOR_TOKEN_PATTERNS,
  BUILTIN_DESIGN_SYSTEM_SECTION_IDS,
  get_CLAUDE_COMMENT_SENT_MESSAGE,
  CONTENT_DESIGN_SYSTEM_SECTIONS,
  CORE_DESIGN_SYSTEM_SECTIONS,
  DesignSystemApp,
  designSystemSections,
  initialDesignSystemSection,
  isDesignSystemSection,
  isExtraTokenSection,
  jsxDesignSystemApp,
  PENDING_DESIGN_SYSTEM_SECTIONS,
  previewThemeGroundColors,
  reactBootWarnings,
  README_SIZE_EXCEEDED_MESSAGE,
  REVEAL_SECTION_BY_KIND,
  SURFACE_COLOR_TOKEN_PATTERNS,
  useBootWarnings,
  useGoogleFontStylesheets,
};
export function installFilesUiDesignSystemApp(): () => void {
  return () => {
    reactBootWarnings = toModuleNamespace(
      loadReactNamespace(),
      1,
    );
    jsxDesignSystemApp = toModuleNamespace(
      loadJsxNamespace(),
      1,
    );
    CORE_DESIGN_SYSTEM_SECTIONS = [
      {
        id: "readme",
        get label() { return uiMessage("design-system.designSystemApp.overview"); },
      },
      {
        id: "colors",
        get label() { return uiMessage("design-system.designSystemApp.colors"); },
      },
      {
        id: "type",
        get label() { return uiMessage("design-system.designSystemApp.typography"); },
      },
      {
        id: "spacing",
        get label() { return uiMessage("design-system.designSystemApp.spacing"); },
      },
      {
        id: "corners",
        get label() { return uiMessage("design-system.designSystemApp.cornerRadius"); },
      },
      {
        id: "shadows",
        get label() { return uiMessage("design-system.designSystemApp.shadows"); },
      },
    ];
    CONTENT_DESIGN_SYSTEM_SECTIONS = [
      {
        id: "components",
        get label() { return uiMessage("design-system.designSystemApp.components"); },
      },
      {
        id: "assets",
        get label() { return uiMessage("design-system.designSystemApp.assets"); },
      },
    ];
    BUILTIN_DESIGN_SYSTEM_SECTION_IDS = [
      ...CORE_DESIGN_SYSTEM_SECTIONS,
      ...CONTENT_DESIGN_SYSTEM_SECTIONS,
    ].map((sectionId) => sectionId.id);
    isExtraTokenSection = (items) =>
      items.startsWith("family-") && items.length > 7;
    isDesignSystemSection = (sectionId) =>
      BUILTIN_DESIGN_SYSTEM_SECTION_IDS.includes(sectionId) ||
      isExtraTokenSection(sectionId);
    initialDesignSystemSection = () =>
      initialSectionFromHash(isDesignSystemSection, "readme");
    PENDING_DESIGN_SYSTEM_SECTIONS = [
      ...CORE_DESIGN_SYSTEM_SECTIONS,
      ...CONTENT_DESIGN_SYSTEM_SECTIONS,
    ].filter((section) => section.id !== "readme");
    designSystemSections = (extraGroups) => [
      ...CORE_DESIGN_SYSTEM_SECTIONS,
      ...extraGroups.map((extraGroup) => ({
        id: extraTokenFamilySectionId(extraGroup.key),
        label: extraGroup.title,
      })),
      ...CONTENT_DESIGN_SYSTEM_SECTIONS,
    ];
    REVEAL_SECTION_BY_KIND = {
      type: "type",
      assets: "assets",
      guidance: "readme",
    };
    // MineDesign: user-facing copy calls the agent "the agent", not Claude.
    CLAUDE_COMMENT_SENT_MESSAGE =
      "Sent to the agent — it will reply in the comment thread";
    BACKGROUND_COLOR_TOKEN_PATTERNS = [
      /^bg-?100$/,
      /^(background|bg|page|canvas|paper)$/,
      /^bg-?(base|page|default|primary)$/,
      /^(surface|bg)-?(1|base)$/,
    ];
    SURFACE_COLOR_TOKEN_PATTERNS = [
      /^bg-?0{1,3}$/,
      /^(surface|card|panel)$/,
      /^(surface|bg)-?(0|raised|card|elevated)$/,
      /^bg-?(card|raised|surface)$/,
    ];
  };
}
