import { CssEffectsSection } from "../properties/css-effects";
import { DcTplAttribute } from "../html/authoring";
import { InspectorAppearanceSection } from "../properties/appearance-section";
import { InspectorEditorFontFamilyFontWeightFontSizeSet } from "../inspector/editor";
import { InspectorLayoutSection } from "../properties/layout-section";
import { InspectorStyleMetadataItems } from "../inspector/style-metadata";
import { LayoutSection } from "../properties/layout-section";
import { PropertyActions } from "../properties/primitives";
import { PropertySection } from "../properties/section";
import { PropertyTextSpacing } from "../typography/spacing";
import { TextListValue } from "../inspector/editor";
import { TypographyStyleSelect } from "../typography/style-select";
import { TypographyVariantSelect } from "../typography/style-select";
import { VideoSeekControl } from "../media/playback-controls";
import { ViewOnlyYouCanInspectThisMessage } from "../outline/annotations";
import { cn } from "@minedesign/cds/theme/class-names";
import { expandCssDeclarations } from "../css/shorthand";
import { findPreviewMediaElement } from "../media/playback-controls";
import { formatPickerText } from "../picker/bridge";
import { getCssVariableNames } from "../css/values";
import { getTextListKind } from "../text/list-state";
import { inspectPickerSelection } from "../picker/bridge";
import { jsxInspectorEditor } from "../inspector/editor";
import { listKindToTag } from "../text/list-state";
import { normalizeContrastGround } from "../inspector/computed-data";
import { parseCssNumber } from "../css/values";
import { parseStyleDeclarations } from "../css/declarations";
import { canvasShapeReact as React } from "../../canvas/shape";
import { resolveTextListState } from "../text/list-state";
import { startPickerTextEdit } from "../picker/bridge";
import { textContrastGround } from "../inspector/editor";
import type { ReactNode } from "react";
import type { LayoutCommit, LayoutStyleRow } from "../properties/layout-section";
import type { AppearanceEdit, AppearanceRow, VisibleInspectorProperties } from "../properties/appearance-section";
import type { CssEffectRow } from "../properties/css-effects";
import type { PropertyActionItem } from "../properties/primitives";
import type { SessionSelection } from "../../contracts/canvas";
import type { PreviewTarget, Ref } from "./selection-state";
import type { TypographySessionModel } from "../typography/session-model";
import { uiMessage } from "@minedesign/contracts/ui-messages";

type InspectorSectionRow = CssEffectRow & {
  readonly companionMixed?: boolean;
  readonly [key: string]: unknown;
};

interface InspectorSectionView {
  readonly id: string;
  readonly title: string;
  readonly rows: InspectorSectionRow[];
  readonly shadowTarget?: "box" | "text" | "shape";
  readonly dropShadowReason?: string;
}

interface InspectedSelectionView {
  readonly sections: Array<{ readonly rows: InspectorSectionRow[] }>;
  readonly advanced: Array<{
    readonly prop: string;
    readonly mixed?: boolean;
    readonly value?: string | null;
  }>;
}

/** 模板状态实际模型具备这些方法；入口的 SessionModel 只声明了其中一部分。 */
interface InspectorTemplateStateView {
  readonly model: {
    tagName(tid: number): string | null;
    element(tid: number): Element | null;
    isTextEditable(tid: number): boolean;
    classSources(...args: unknown[]): unknown;
    anyHasInlineDecl?(tids: number[], property: string): boolean;
    classOnlyStyleAttr?(tid: number): string;
  };
}

interface TextListStateView {
  readonly value: string;
  readonly mixed: boolean;
  readonly off: string | null;
  readonly live: boolean;
}

type InspectorPropertyRow = LayoutStyleRow | AppearanceRow | CssEffectRow;

interface PropertyRowOverrides {
  readonly onCommit?: (prop: string, value: unknown) => void;
  readonly onCommitMany?: (edits: AppearanceEdit[]) => void;
  readonly trailing?: ReactNode;
  readonly extraMenuItems?: PropertyActionItem[];
}

interface TextListConfig {
  withRow(rows: readonly InspectorSectionRow[]): ReactNode;
  addItems: PropertyActionItem[];
}

interface InspectorSectionContext {
  readonly view: {
    readonly embed: boolean;
    readonly installGen: unknown;
    readonly nonDcFile: boolean;
    readonly readOnly: boolean;
    readonly getPreviewFrame: () => PreviewTarget | null | undefined;
    readonly previewFrameRef: Ref<HTMLIFrameElement | null>;
  };
  readonly selection: {
    readonly rootName: string;
    readonly selectionScopeKey: string;
    readonly detachedTextStyleSelectionKey: string;
    readonly inspectorTemplateState: InspectorTemplateStateView | null | undefined;
    readonly selection: SessionSelection | null;
    readonly selectionParentDisplay: string | undefined;
    readonly existingSelectedTids: number[];
    readonly isExternalTemplateSelection: boolean;
    readonly isLoopDrivenSelection: boolean;
    readonly inspectedSelection: InspectedSelectionView | null;
    readonly selectionTypography: TypographySessionModel | null;
    readonly isComponentSelection: boolean;
    readonly pendingTextState: unknown;
    readonly computedSelectionStyle: Record<string, string>;
  };
  readonly actions: {
    readonly setDetachedTextStyleSelectionKey: (key: string | null) => void;
    readonly scheduleInspectorRefresh: () => void;
    readonly editSelectionProperties: (edits: readonly unknown[]) => unknown;
    readonly setForceShownProperties: (update: (current: ReadonlySet<string>) => Set<string>) => void;
  };
  readonly properties: {
    readonly visibleInspectorProperties: VisibleInspectorProperties;
    isInspectorPropertyShown(row: InspectorPropertyRow): boolean;
    getAddPropertyItems(rows: readonly InspectorPropertyRow[], includeVisible?: boolean): PropertyActionItem[];
    renderInspectorPropertyRow(row: InspectorPropertyRow, overrides?: PropertyRowOverrides): ReactNode;
    renderInspectorPropertyRows(
      rows: readonly InspectorPropertyRow[],
      footer?: ReactNode,
      extraMenuItems?: PropertyActionItem[],
    ): ReactNode;
    readonly componentPropsPanel: ReactNode;
    readonly inspectorSections: InspectorSectionView[];
    readonly forceShownProperties: ReadonlySet<string>;
  };
}

/** 渲染属性面板时对每个分区运行：按分区 id 渲染布局、外观、文字、媒体、效果或通用属性分区，并接上对应的提交回调与只读禁用说明。 */
export function renderInspectorSection(deps: InspectorSectionContext, section: unknown): ReactNode {
                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                    if ((section as InspectorSectionView).id === "sizing" || (section as InspectorSectionView).id === "size")
                      return (() => {
                        const SizingFragment =
                          React.default.Fragment;
                        const sizingProps = {
                          children: [
                            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                            (section as InspectorSectionView).id === deps.properties.inspectorSections[0]?.id && (
                              <div
                                className={cn(
                                  "py-0.5",
                                  (deps.view.nonDcFile ||
                                    deps.selection.isExternalTemplateSelection ||
                                    (!deps.view.embed && deps.selection.isLoopDrivenSelection)) &&
                                    "mt-1",
                                )}
                              >
                                <LayoutSection
                                  rows={
                                    deps.selection.inspectedSelection
                                      ? deps.selection.inspectedSelection.sections.flatMap(
                                          (subsection: { readonly rows: InspectorSectionRow[] }): InspectorSectionRow[] =>
                                            subsection.rows,
                                        )
                                      : []
                                  }
                                  parentDisplay={deps.selection.selectionParentDisplay}
                                  display={deps.selection.computedSelectionStyle.display}
                                  multi={deps.selection.existingSelectedTids.length > 1}
                                  standaloneTranslate={
                                    !!deps.selection.inspectedSelection?.advanced.some(
                                      (row: { readonly prop: string; readonly mixed?: boolean; readonly value?: string | null }): boolean =>
                                        row.prop === "translate" &&
                                        (row.mixed ||
                                          ((row.value ?? "").trim() !==
                                            "" &&
                                            (row.value ?? "")
                                              .trim()
                                              .toLowerCase() !== "none" &&
                                            !(row.value ?? "")
                                              .trim()
                                              .split(/\s+/)
                                              .every(
                                                (token: string): boolean =>
                                                  parseCssNumber(
                                                    token,
                                                  )?.value === 0,
                                              ))),
                                    )
                                  }
                                  disabledAll={deps.selection.isExternalTemplateSelection || deps.view.readOnly}
                                  disabledWhy={
                                    deps.view.readOnly
                                      ? ViewOnlyYouCanInspectThisMessage()
                                      : undefined
                                  }
                                  noMargins={
                                    deps.selection.isComponentSelection
                                      ? "Set Position to Absolute first \u2014 a mounted component ignores margins, so it aligns only by its offsets and never to a centre"
                                      : undefined
                                  }
                                  onCommitMany={(edits: LayoutCommit[]): unknown =>
                                    deps.actions.editSelectionProperties(edits)
                                  }
                                />
                              </div>
                            ),
                            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                            (section as InspectorSectionView).id === deps.properties.inspectorSections[0]?.id && deps.properties.componentPropsPanel,
                            (() => {
                              const LayoutSectionView =
                                InspectorLayoutSection;
                              const layoutProps = {
                                // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                                sec: section as InspectorSectionView,
                                selKey: deps.selection.selectionScopeKey,
                                isNested: deps.selection.isExternalTemplateSelection,
                                readOnly: deps.view.readOnly,
                                renderRows: deps.properties.renderInspectorPropertyRows,
                                renderRow: deps.properties.renderInspectorPropertyRow,
                                addItemsFor: deps.properties.getAddPropertyItems,
                                onCommitMany: (edits: LayoutCommit[]): unknown =>
                                  deps.actions.editSelectionProperties(edits),
                              } as const;
                              // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                              const layoutKey = (section as InspectorSectionView).id;
                              return <LayoutSectionView key={layoutKey} {...layoutProps} />;
                            })(),
                          ],
                        } as const;
                        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                        const sizingKey = (section as InspectorSectionView).id;
                        return <SizingFragment key={sizingKey} {...sizingProps} />;
                      })();
                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                    if ((section as InspectorSectionView).id === "appearance")
                      return (() => {
                        const AppearanceSectionView =
                          InspectorAppearanceSection;
                        const appearanceProps = {
                          // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                          sec: section as InspectorSectionView,
                          selKey: deps.selection.selectionScopeKey,
                          isNested: deps.selection.isExternalTemplateSelection,
                          readOnly: deps.view.readOnly,
                          rows: deps.properties.visibleInspectorProperties,
                          onCommitMany: (edits: AppearanceEdit[]): void => {
                            deps.actions.editSelectionProperties(edits);
                            deps.actions.scheduleInspectorRefresh();
                          },
                          fillInline: deps.selection.inspectorTemplateState
                            // 保持原实现：缺失时与原来一样抛错。
                            ? deps.selection.inspectorTemplateState!.model.anyHasInlineDecl!(
                                deps.selection.existingSelectedTids,
                                "background",
                              ) ||
                              // 保持原实现：缺失时与原来一样抛错。
                              deps.selection.inspectorTemplateState!.model.anyHasInlineDecl!(
                                deps.selection.existingSelectedTids,
                                "background-color",
                              )
                            : true,
                          hasInline: deps.selection.inspectorTemplateState
                            ? (prop: string): boolean =>
                                // 保持原实现：缺失时与原来一样抛错。
                                deps.selection.inspectorTemplateState!.model.anyHasInlineDecl!(
                                  deps.selection.existingSelectedTids,
                                  prop,
                                )
                            : undefined,
                          uaBorder: deps.selection.inspectorTemplateState
                            ? deps.selection.existingSelectedTids.some(
                                (tid: number): boolean =>
                                  /^(button|input|select|textarea|hr|fieldset|iframe)$/.test(
                                    // 保持原实现：缺失时与原来一样抛错。
                                    deps.selection.inspectorTemplateState!.model.tagName(tid) ?? "",
                                  ),
                              )
                            : undefined,
                          classHasBorder: deps.selection.inspectorTemplateState
                            ? deps.selection.existingSelectedTids.some(
                                (tid: number): boolean =>
                                  expandCssDeclarations(
                                    parseStyleDeclarations(
                                      // 保持原实现：缺失时与原来一样抛错。
                                      deps.selection.inspectorTemplateState!.model.classOnlyStyleAttr!(
                                        tid,
                                      ),
                                    ),
                                  ).some(
                                    (declaration: { readonly prop: string; readonly value: string }): boolean =>
                                      (/^border(-(top|right|bottom|left))?-style$/.test(
                                        declaration.prop,
                                      ) &&
                                        !/^(none|hidden)?$/i.test(
                                          declaration.value.trim(),
                                        )) ||
                                      (/^border(-(top|right|bottom|left))?$/.test(
                                        declaration.prop,
                                      ) &&
                                        !/^(none|hidden|0|0px)?$/i.test(
                                          declaration.value.trim(),
                                        )),
                                  ),
                              )
                            : undefined,
                        } as const;
                        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                        const appearanceKey = (section as InspectorSectionView).id;
                        return <AppearanceSectionView key={appearanceKey} {...appearanceProps} />;
                      })();
                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                    if (deps.selection.isExternalTemplateSelection && !(section as InspectorSectionView).rows.some(deps.properties.isInspectorPropertyShown)) return null;
                    let attachedStyle: boolean =
                        (section as InspectorSectionView).id === "text" &&
                        deps.selection.selectionTypography !== null &&
                        deps.selection.selectionTypography.matchedName !== null &&
                        deps.selection.detachedTextStyleSelectionKey !== deps.selection.selectionScopeKey,
                      textListConfig: TextListConfig | null =
                        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                        (section as InspectorSectionView).id === "text" && !deps.selection.isComponentSelection
                          ? ((): TextListConfig => {
                              let firstTid: number | undefined = deps.selection.existingSelectedTids[0],
                                listState: TextListStateView = resolveTextListState(
                                  deps.selection.inspectorTemplateState
                                    ? deps.selection.existingSelectedTids.map(
                                        (tid: number): string =>
                                          getTextListKind(
                                            // 保持原实现：缺失时与原来一样抛错。
                                            deps.selection.inspectorTemplateState!.model.element(tid)!,
                                          ),
                                      )
                                    : [],
                                  deps.selection.pendingTextState,
                                  deps.selection.isExternalTemplateSelection ? undefined : firstTid,
                                  firstTid !== undefined &&
                                    !!deps.selection.inspectorTemplateState &&
                                    // 保持原实现：缺失时与原来一样抛错。
                                    deps.selection.inspectorTemplateState!.model.isTextEditable(firstTid),
                                ),
                                listOffReason: string | null = deps.selection.isExternalTemplateSelection
                                  ? null
                                  : listState.off,
                                isListPanelOpen: boolean = deps.properties.forceShownProperties.has(
                                  TextListValue,
                                ),
                                showListSelect: boolean =
                                  listState.value !== "none" ||
                                  listState.mixed ||
                                  isListPanelOpen,
                                changeListKind = (
                                  listKind?: string,
                                ): void => {
                                  let tag: string | null = listKindToTag(
                                      listKind,
                                      listState.value,
                                    ),
                                    previewFrame = deps.view.getPreviewFrame();
                                  tag === null ||
                                    !previewFrame ||
                                    listState.off !== null ||
                                    deps.selection.isExternalTemplateSelection ||
                                    deps.view.readOnly ||
                                    firstTid === undefined ||
                                    (listState.live ||
                                      startPickerTextEdit(
                                        previewFrame,
                                        firstTid,
                                        deps.selection.rootName,
                                      ),
                                    formatPickerText(
                                      previewFrame,
                                      tag,
                                      firstTid,
                                    ));
                                },
                                closeListPanel = (): void =>
                                  deps.actions.setForceShownProperties((openPanels: ReadonlySet<string>): Set<string> => {
                                    let values: Set<string> = new Set(openPanels);
                                    values.delete(TextListValue);
                                    return values;
                                  }),
                                listSelect: ReactNode = showListSelect ? (
                                  <TypographyVariantSelect
                                    key={`${deps.selection.selectionScopeKey}|textlist`}
                                    value={listState.value}
                                    mixed={listState.mixed}
                                    disabled={deps.selection.isExternalTemplateSelection || deps.view.readOnly}
                                    disabledReason={
                                      deps.view.readOnly ? (ViewOnlyYouCanInspectThisMessage()) : (listOffReason)
                                    }
                                    onChange={changeListKind}
                                    onReset={
                                      listState.value !== "none" &&
                                      listOffReason === null &&
                                      !deps.selection.isExternalTemplateSelection &&
                                      !deps.view.readOnly
                                        ? (): void => changeListKind("none")
                                        : isListPanelOpen
                                          ? closeListPanel
                                          : undefined
                                    }
                                  />
                                ) : null,
                                addListItem: { readonly label: string; readonly onSelect: () => void } | null =
                                  showListSelect || listOffReason !== null
                                    ? null
                                    : {
                                        get label() { return uiMessage("inspector.session.list"); },
                                        onSelect: (): void => {
                                          deps.actions.setForceShownProperties(
                                            (openPanels: ReadonlySet<string>): Set<string> =>
                                              new Set(openPanels).add(
                                                TextListValue,
                                              ),
                                          );
                                          setTimeout(
                                            (): void =>
                                              (document.querySelector(
                                                '[data-testid="dc-text-list"] [role="radio"][data-checked]',
                                              // 选择器指向可聚焦的按钮，运行时是 HTMLElement。
                                              ) as HTMLElement | null)?.focus(),
                                            60,
                                          );
                                        },
                                      },
                                textAlignIndex = (
                                  rows: readonly InspectorSectionRow[],
                                ): number => {
                                  let alignIndex: number = rows.findIndex(
                                    (row: InspectorSectionRow): boolean =>
                                      row.prop === "text-align",
                                  );
                                  return alignIndex < 0
                                    ? rows.length
                                    : alignIndex;
                                },
                                renderRowsWithList = (
                                  rows: readonly InspectorSectionRow[],
                                ): ReactNode => (
                                  <jsxInspectorEditor.Fragment>
                                    {deps.properties.renderInspectorPropertyRows(
                                      rows.slice(0, textAlignIndex(rows)),
                                    )}
                                    {listSelect}
                                    {deps.properties.renderInspectorPropertyRows(
                                      rows.slice(textAlignIndex(rows)),
                                    )}
                                  </jsxInspectorEditor.Fragment>
                                ),
                                addItems: PropertyActionItem[] = [
                                  ...deps.properties.getAddPropertyItems(
                                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                                    (section as InspectorSectionView).rows.slice(
                                      0,
                                      textAlignIndex((section as InspectorSectionView).rows),
                                    ),
                                  ),
                                  ...(addListItem ? [addListItem] : []),
                                  ...deps.properties.getAddPropertyItems(
                                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                                    (section as InspectorSectionView).rows.slice(textAlignIndex((section as InspectorSectionView).rows)),
                                  ),
                                ];
                              return {
                                withRow: renderRowsWithList,
                                addItems: addItems,
                              };
                            })()
                          : null,
                      sectionElement: ReactNode = (() => {
                        const SectionView = PropertySection;
                        const sectionProps = {
                          // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                          title: (section as InspectorSectionView).title,
                          iconColumn: (section as InspectorSectionView).id === "text",
                          actions: deps.selection.isExternalTemplateSelection ? undefined : (
                            <PropertyActions
                              // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                              section={(section as InspectorSectionView).title}
                              data-testid={`dc-add-${(section as InspectorSectionView).id}`}
                              items={
                                textListConfig
                                  ? textListConfig.addItems
                                  // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                                  : deps.properties.getAddPropertyItems((section as InspectorSectionView).rows)
                              }
                              disabled={deps.view.readOnly}
                            />
                          ),
                          children:
                            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                            (section as InspectorSectionView).id === "text" ? (
                              ((): ReactNode => {
                                let attachedToStyle: boolean = attachedStyle,
                                  styleSelect: ReactNode =
                                    deps.selection.selectionTypography !== null && !deps.selection.isComponentSelection ? (
                                      <TypographyStyleSelect
                                        key={`${deps.selection.selectionScopeKey}|textstyle`}
                                        model={deps.selection.selectionTypography}
                                        attached={attachedToStyle}
                                        disabled={deps.selection.isExternalTemplateSelection || deps.view.readOnly}
                                        onApply={(
                                          edits: Array<readonly [string, string | null | undefined]>,
                                        ): void => {
                                          deps.actions.setDetachedTextStyleSelectionKey(null);
                                          deps.actions.editSelectionProperties(
                                            edits.map(
                                              ([
                                                prop,
                                                propValue,
                                              ]: readonly [string, string | null | undefined]): { prop: string; value: string | null } => ({
                                                prop: prop,
                                                value: propValue ?? null,
                                              }),
                                            ),
                                          );
                                          deps.actions.scheduleInspectorRefresh();
                                        }}
                                        onDetach={(): void =>
                                          deps.actions.setDetachedTextStyleSelectionKey(deps.selection.selectionScopeKey)
                                        }
                                      />
                                    ) : null,
                                  visibleRows: readonly InspectorSectionRow[] = attachedToStyle
                                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                                    ? (section as InspectorSectionView).rows.filter(
                                        (row: InspectorSectionRow): boolean =>
                                          !InspectorEditorFontFamilyFontWeightFontSizeSet.has(
                                            row.prop,
                                          ) ||
                                          !!row.mixed ||
                                          !!row.companionMixed,
                                      )
                                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                                    : (section as InspectorSectionView).rows,
                                  lineHeightRow = visibleRows.find(
                                    (row: InspectorSectionRow): boolean =>
                                      row.prop === "line-height",
                                  ),
                                  letterSpacingRow = visibleRows.find(
                                    (row: InspectorSectionRow): boolean =>
                                      row.prop === "letter-spacing",
                                  ),
                                  renderTextRows = (
                                    rows: readonly InspectorSectionRow[],
                                  ): ReactNode =>
                                    textListConfig
                                      ? textListConfig.withRow(rows)
                                      : deps.properties.renderInspectorPropertyRows(rows);
                                if (!lineHeightRow || !letterSpacingRow)
                                  return (
                                    <jsxInspectorEditor.Fragment>
                                      {styleSelect}
                                      {renderTextRows(visibleRows)}
                                    </jsxInspectorEditor.Fragment>
                                  );
                                let rowsBeforeSpacing: readonly InspectorSectionRow[] = visibleRows.slice(
                                    0,
                                    visibleRows.indexOf(lineHeightRow),
                                  ),
                                  rowsAfterSpacing: readonly InspectorSectionRow[] = visibleRows.filter(
                                    (row: InspectorSectionRow): boolean =>
                                      row !== lineHeightRow &&
                                      row !== letterSpacingRow &&
                                      !rowsBeforeSpacing.includes(row),
                                  );
                                return (
                                  <jsxInspectorEditor.Fragment>
                                    {styleSelect}
                                    {deps.properties.renderInspectorPropertyRows(rowsBeforeSpacing)}
                                    <PropertyTextSpacing
                                      key={`${deps.selection.selectionScopeKey}|textspacing`}
                                      lh={lineHeightRow}
                                      ls={letterSpacingRow}
                                      renderRows={deps.properties.renderInspectorPropertyRows}
                                      onCommitMany={deps.actions.editSelectionProperties}
                                    />
                                    {renderTextRows(rowsAfterSpacing)}
                                  </jsxInspectorEditor.Fragment>
                                );
                              })()
                            ) : (
                              <jsxInspectorEditor.Fragment>
                                {/* 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。 */}
                                {deps.properties.renderInspectorPropertyRows((section as InspectorSectionView).rows)}
                                {(section as InspectorSectionView).id === "media" &&
                                  (section as InspectorSectionView).title === "Video" &&
                                  !deps.selection.isExternalTemplateSelection &&
                                  deps.selection.selection?.tids.length === 1 && (<VideoSeekControl
                                      key={deps.selection.selectionScopeKey + "|scrub"}
                                      // installGen 在安装时写入自增序号；保持原实现按数字透传。
                                      gen={deps.view.installGen as number}
                                      find={(): Element | null =>
                                        findPreviewMediaElement(
                                          deps.view.previewFrameRef.current?.contentDocument,
                                          DcTplAttribute,
                                          // 保持原实现：缺失时与原来一样抛错。
                                          deps.selection.selection!.tids[0],
                                          deps.selection.selection!.name,
                                        )
                                      }
                                    />)}
                              </jsxInspectorEditor.Fragment>
                            ),
                        } as const;
                        // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                        const sectionKey = (section as InspectorSectionView).id;
                        return <SectionView key={sectionKey} {...sectionProps} />;
                      })();
                    // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                    return (section as InspectorSectionView).id === "effects" &&
                      !deps.selection.isExternalTemplateSelection &&
                      !deps.selection.isComponentSelection &&
                      !deps.view.readOnly
                      ? (() => {
                          const EffectsSectionView = CssEffectsSection;
                          const effectsProps = {
                            // 保持原实现：类型声明与运行时不一致，断言不改变运行时行为。
                            rows: (section as InspectorSectionView).rows,
                            shadowTarget: (section as InspectorSectionView).shadowTarget,
                            dropShadowReason: (section as InspectorSectionView).dropShadowReason,
                            onCommitMany: deps.actions.editSelectionProperties,
                            renderRows: deps.properties.renderInspectorPropertyRows,
                            addItemsFor: deps.properties.getAddPropertyItems,
                            fallback: sectionElement,
                          } as const;
                          const effectsKey = `effects|${deps.selection.selection ? `${deps.selection.selection.name}:${deps.selection.selection.tids.join(",")}` : "none"}`;
                          return <EffectsSectionView key={effectsKey} {...effectsProps} />;
                        })()
                      : sectionElement;
                  }
