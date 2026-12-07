import { afterEach, expect, it } from 'vitest';
import { setUiLocale } from '@minedesign/contracts/ui-locale';

afterEach(() => setUiLocale('en'));

// 每个文案都是读取时取值的函数：同一个导出在切换语言前后必须返回不同文字，
// 不能停留在模块加载（或 installXxx）时的语言。
const modules: Array<[string, string[]]> = [
  ["./accessibility/announcements", ["AccessibilityAnnouncementsLabel", "NothingChangedThatStepNoLongerMessage", "NothingSelectedMessage", "copiedAsPngMessage", "copiedAsSvgMessage", "conversionFailedMessage", "exportStillRunningMessage", "ItsPictureCouldnTBeMadeTryMessage", "notSelectedAnywhereMessage", "noWidthOrHeightMessage", "ItsPageHasNothingToDrawMessage", "previewStoppedReloadMessage", "notVisibleMessage", "pasteHereMessage", "noteSelectedMessage", "shapeSelectedMessage", "pictureSelectedMessage", "videoSelectedMessage", "PressReturnToGoIntoThisMessage", "ThisIsTheFirstArtboardMessage", "ThisIsTheLastArtboardMessage", "ThisIsTheOnlyArtboardMessage", "layerNavigationHintMessage", "NoLayersInsideThisOneMessage", "editingTextHintMessage", "textUpdatedMessage", "noteDeletedMessage", "shapeDeletedMessage", "pictureDeletedMessage", "videoDeletedMessage", "linkRemovedMessage", "emptyTextBoxRemovedMessage", "commentModePausedMessage", "AccessibilityAnnouncementsHandler"]],
  ["./chrome/loading", ["ChromeLoadingLabel"]],
  ["./clipboard/file-transfer", ["VideosCanTBePastedFromAnotherMessage"]],
  ["./color/contrast-copy", ["ColorContrastCopyLabel", "ColorContrastCopyHandler", "ColorContrastCopySearchColorsLabel", "ColorContrastCopyNoMatchesLabel", "InThisArtboardMessage", "ColorContrastCopyInTheseArtboardsLabel", "ColorContrastCopySearchStylesLabel", "ColorContrastCopyPerSideLabel", "ColorContrastCopyPerCornerLabel", "ColorContrastCopyValuesDifferLabel", "ColorContrastCopyGoodContrastLabel", "ColorContrastCopyPoorContrastLabel", "ColorContrastCopyUseReadableShadeLabel"]],
  ["./components/detach", ["selectInstanceMessage", "ThisInstanceCanTBeDetachedWhereMessage", "CouldnTFindThisComponentSArtboardOnMessage", "ThisInstanceIsnTShownOnTheMessage", "CouldnTDetachThisInstanceRightNowMessage", "PartsOfThisComponentCanTBeMessage"]],
  ["./geometry/flip-annotations", ["GeometryFlipAnnotationsLabel", "ThisDrawingHasTooManyPointsMessage", "ThisDrawingSSavedPathCouldnTBeMessage", "artboardFlipRefusalMessage", "PartOfTheSelectionCouldnTBeMessage", "flipStillInProgressMessage", "CropDoesNotWorkWhileThisMessage"]],
  ["./geometry/flip-elements", ["GeometryFlipElementsLabel", "ThisComponentManagesItselfSoItMessage", "conditionalGroupFlipMessage", "ThisOnlyWrapsOtherLayersSoMessage", "ThisHasNoWidthOfItsMessage", "ThisHasNoHeightOfItsMessage", "ThisIsnTShownOnThePageMessage", "codedTransformFlipMessage", "inlineTextFlipMessage", "codedPositionFlipMessage", "ThisRepeatedElementCanTBeFlippedMessage", "FlippingThisWayWouldnTChangeItMessage", "FinishEditingThisDrawingSPointsToMessage", "finishCroppingToFlipMessage", "CouldnTFlipRightNowTryAgainMessage"]],
  ["./inspector/editor", ["editorStillLoadingMessage", "selectOneElementForPngMessage", "selectOneElementForSvgMessage", "contentSizedReason", "inspectorSingleSelectionMessage"]],
  ["./keyboard/paste", ["KeyboardPasteLabel", "imagePasteFailureMessage"]],
  ["./layout/ungrouping", ["NothingToUngroupSelectAGroupMessage", "selfManagedComponentMessage", "LayoutUngroupingLabel", "slideMessage", "repeatedLayerMessage", "drawingPartMessage"]],
  ["./media/object-crop", ["ThisBrowserCanTZoomAPictureMessage", "YouCanTCropAnyFurtherAtMessage", "ThePageLayoutPlacesTheTopMessage"]],
  ["./media/playback-controls", ["ThisVideoIsnTPlayingHereRightMessage", "MediaPlaybackControlsLabel", "ThisVideoCouldnTBeLoadedMessage", "ThisVideoCouldnTBeLoadedSoMessage", "ThisVideoDoesnTSayHowLongMessage"]],
  ["./outline/annotations", ["ViewOnlyYouCanInspectThisMessage", "OutlineAnnotationsLabel", "ADrawnLineOrPathCannotMessage"]],
  ["./outline/glyphs", ["CanTReadThisArtboardSFileAskMessage"]],
  ["./properties/appearance-section", ["PropertiesAppearanceSectionLabel", "PropertiesAppearanceSectionFixedSizeMessage", "ACanvasPictureShowsAnUploadedMessage", "PropertiesAppearanceSectionNoteHeightMessage", "PropertiesAppearanceSectionTitleSizeMessage", "PropertiesAppearanceSectionOvalRoundMessage", "PropertiesAppearanceSectionFillOnlyMessage", "PropertiesAppearanceSectionReplaceVideoMessage"]],
  ["./properties/css-effects", ["ThisTextAlreadyHasAShadowMessage", "NotOnShapesInsideAGraphicMessage"]],
  ["./properties/gradient-editor", ["WrittenByHandInAFormMessage"]],
  ["./properties/style-bag", ["InnerShadowNeedsAFillOrMessage", "NotOnDiamondOrArrowShapesMessage"]],
  ["./session/element-state", ["CropIsNotAvailableHereForMessage"]],
  ["./svg/arrow-properties", ["SvgArrowPropertiesLabel", "allArrowsNeedThicknessMessage"]],
  ["./text/placeholder", ["TextPlaceholderLabel"]],
];

for (const [path, names] of modules) {
  it(`编辑器 ${path}：切换语言后文案立即跟随`, async () => {
    const mod = (await import(/* @vite-ignore */ path)) as Record<string, unknown>;
    for (const name of names) {
      const fn = mod[name] as (arg?: unknown) => string;
      expect(typeof fn, `${name} 应是函数`).toBe('function');
      setUiLocale('en');
      const english = fn('Colors');
      setUiLocale('zh-Hans');
      const chinese = fn('Colors');
      expect(typeof english, name).toBe('string');
      expect(chinese, name).not.toBe(english);
      expect(chinese, name).toMatch(/[一-鿿]/);
    }
  });
}

// 原先是“词条 + 写死英文”拼接或启动时一次性构造的键值表；现在是带参数的完整句子
it('翻转被拒的整句提示：描述与句子都跟随语言，参数按位置代入', async () => {
  const { partialFlipMessage, GeometryFlipElementsLabel } = (await import('./geometry/flip-elements')) as Record<string, any>;
  const { GeometryFlipAnnotationsWytKytYtConfig, GeometryFlipAnnotationsLabel } = (await import('./geometry/flip-annotations')) as Record<string, any>;
  setUiLocale('zh-Hans');
  expect(partialFlipMessage(GeometryFlipElementsLabel(), true)).toBe('未能翻转组件实例，其余部分已翻转。');
  expect(partialFlipMessage(GeometryFlipAnnotationsLabel(), true, GeometryFlipAnnotationsWytKytYtConfig())).toBe('未能翻转便签和标题，其余部分已翻转。');
  setUiLocale('en');
  expect(partialFlipMessage(GeometryFlipElementsLabel(), true)).toBe('Couldn’t flip a component instance. The rest flipped.');
  expect(partialFlipMessage(GeometryFlipAnnotationsLabel(), true, GeometryFlipAnnotationsWytKytYtConfig())).toBe('Couldn’t flip notes and titles. The rest flipped.');
});

it('画板数量播报：单复数与句子由语言决定，不再拼英文单词', async () => {
  const { AccessibilityAnnouncementsHandler, AccessibilityAnnouncementsReadyUpdatedChangedConfig: words } = (await import('./accessibility/announcements')) as Record<string, any>;
  setUiLocale('en');
  expect(AccessibilityAnnouncementsHandler(1)).toBe('1 artboard');
  expect(words.ready(3)).toBe('Design ready, 3 artboards');
  expect(words.updated(2)).toBe('2 artboards updated');
  expect(words.changed(0)).toBe('Design updated, no artboards left');
  setUiLocale('zh-Hans');
  expect(AccessibilityAnnouncementsHandler(1)).toBe('1 个画板');
  expect(words.ready(3)).toBe('设计稿已就绪，共 3 个画板');
  expect(words.updated(2)).toBe('2 个画板已更新');
  expect(words.changed(4)).toBe('设计稿已更新，共 4 个画板');
});

it('属性面板“添加到…”按段落名代入完整句子', async () => {
  const { ColorContrastCopyHandler } = (await import('./color/contrast-copy')) as Record<string, any>;
  setUiLocale('en');
  expect(ColorContrastCopyHandler('Fill')).toBe('Add to Fill');
  setUiLocale('zh-Hans');
  expect(ColorContrastCopyHandler('Fill')).toBe('添加到 Fill');
});

it('已安装的属性描述保留提示的实时翻译', async () => {
  const { getPropertySpecification, installEditorInspectorPropertySchema } = await import('./inspector/property-schema');
  setUiLocale('en');
  installEditorInspectorPropertySchema()();
  const lineHeight = getPropertySpecification('line-height');
  const english = lineHeight.hint;
  setUiLocale('zh-Hans');
  expect(lineHeight.hint).not.toBe(english);
  expect(lineHeight.hint).toMatch(/[一-鿿]/);
});
