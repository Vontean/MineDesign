import { COPY_MINEDESIGN_REF_HOTKEY, formatMineDesignRef, isCopyMineDesignRefShortcut } from "@minedesign/contracts/minedesign-ref";
import { referenceDocumentPath, showShellToast } from "@minedesign/editor-host";
import { copyTextToClipboard } from "./row-context-menu";
import { ContextMenu } from "../ui/context-menu";
import { Menu } from "../ui/menu";
import { showToast } from "../ui/toasts";
import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import type * as Editor from "../contracts/editor-runtime";
import type * as Model from "../contracts";
import type * as Application from "../contracts/application";
/** Restored application module; prepare first, initialize in original order. */
import { loadJsxNamespace, loadReactNamespace } from "../dependencies";
import { commentTargetProps, UNCOMMENTABLE_PROPS } from "./comment-anchors";
import { MarkdownEditor } from "./markdown-editor";
import { summarizeMarkdownDocument } from "./markdown-parser";
import { SectionHeader, SectionSheet } from "./section-headers";
import { UsageNoteEditor } from "./usage-notes";
import { coerceControlOption } from "../model/component-inference";
import {
  type ComponentInspectionModel,
  groupComponentsForCatalog,
  inspectComponentForCatalog,
} from "../model/component-props";
import { DESIGN_SYSTEM_PATHS } from "../model/file-policy";
import { toModuleNamespace } from "../module-helpers";
import { Button } from "../ui/buttons";
import { Icon } from "../ui/interactions";
import { PropertyNumberInput } from "../ui/number-controls";
import { joinClassNames, KitIcon } from "../ui/property-icons";
import { PropertyRow, PropertySectionHeader } from "../ui/property-row";
import { Select } from "../ui/select";
import { Switch } from "../ui/switch";
import { TextInput } from "../ui/text-input";

var reactComponentsSection: typeof import("react");
var DEFAULT_EDITOR_FEATURE_FLAGS: Partial<Record<string, boolean>>;
var isEditorFeatureEnabled: (flag: string, queryKey: string) => boolean;
var editorFeatureFlags: {
  componentProps: boolean;
};
var jsxComponentsSection: typeof import("react/jsx-runtime");
var normalizedComponentTitle: (title: string) => string;
var DEFAULT_COMPONENT_STAGE_HEIGHT: number;
var MAX_COMPONENT_STAGE_HEIGHT: number;
var clampComponentStageHeight: (height: number | undefined) => number;
var componentStageStyle: (
  component: Application.EditorComponent,
) => React.CSSProperties;
var EMPTY_COMPONENT_PROPS: Model.InferredPropControl[];
function hasEditorFlagInLocation(
  location: Pick<Location, "search" | "hash"> | undefined,
  key: string,
): boolean {
  try {
    if (location === undefined) {
      return false;
    }
    if (new URLSearchParams(location.search).get(key) === "1") {
      return true;
    }
    return location.hash.replace(/^#/, "").split(/[&;]/).includes(key);
  } catch {
    return false;
  }
}
function hasEditorFlagInParentLocation(key: string): boolean {
  let value: Location | undefined, parentLocation: Location | undefined;
  try {
    value = globalThis.location;
  } catch {
    value = undefined;
  }
  try {
    parentLocation =
      globalThis.parent !== undefined && globalThis.parent !== globalThis.self
        ? globalThis.parent.location
        : undefined;
  } catch {
    parentLocation = undefined;
  }
  return (
    hasEditorFlagInLocation(value, key) ||
    hasEditorFlagInLocation(parentLocation, key)
  );
}
function hasEditorFlagInStorage(key: string): boolean {
  try {
    return globalThis.localStorage?.getItem("ds.flags." + key) === "1";
  } catch {
    return false;
  }
}
function stripMatchingComponentHeading(
  markdown: string,
  name: string,
): string {
  let value = /^\s*#[ \t]+([^\n]*)\n?/.exec(markdown);
  if (value === null) {
    return markdown;
  }
  let normalizedHeading = normalizedComponentTitle(value[1] ?? ""),
    componentName = normalizedComponentTitle(name);
  if (
    componentName === "" ||
    (normalizedHeading !== componentName && normalizedHeading !== componentName + "s" && normalizedHeading !== componentName + "es")
  ) {
    return markdown;
  }
  return markdown.slice(value[0].length);
}
function ensureComponentGuidelinesHeading(
  markdown: string,
  name: string,
  heading: string,
): string {
  let value = heading.trim() !== "" ? heading.trim() : "# " + name;
  if (markdown.trim() === "") {
    return (
      value +
      `
`
    );
  }
  if (stripMatchingComponentHeading(markdown, name) !== markdown) {
    return markdown;
  }
  return (
    value +
    `

` +
    markdown
  );
}
function EmptyComponentPreview({
  name: name,
}: {
  name: string;
}): React.ReactElement {
  useUiLocale();
  return (
    <p className={"ds-stage-doc ds-pad py-md text-body text-secondary"}>
      {[uiMessage("design-system.components.noPreviewYetAskThe"), name, uiMessage("design-system.components.previewHtml")]}
    </p>
  );
}
function ComponentStage({
  c: c,
  mode: mode,
  tweaks: tweaks,
  renderPreview: renderPreview,
  testId: testId,
}: Editor.ComponentStageProps): React.ReactElement {
  useUiLocale();
  if (c.previewHtml === undefined) {
    return <EmptyComponentPreview name={c.name} />;
  }
  let value = clampComponentStageHeight(c.previewHeight);
  return (
    <div
      className={"ds-comp-preview-box"}
      style={
        c.previewWidth === undefined
          ? {
              minHeight: value,
            }
          : undefined
      }
      data-mode={mode}
      data-tweaked={tweaks !== undefined ? "" : undefined}
    >
      {renderPreview(
        c,
        {
          height: value,
        },
        mode,
        tweaks,
        testId,
      )}
    </div>
  );
}
function ComponentGuidelines({
  c: c,
  edit: edit,
}: Editor.ComponentGuidelinesProps): React.ReactElement {
  useUiLocale();
  let guidelines = c.guidelines ?? "",
    value = stripMatchingComponentHeading(guidelines, c.name),
    guidelineLines = guidelines.slice(0, guidelines.length - value.length),
    ref = reactComponentsSection.useRef<string | null>(null);
  return (
    <UsageNoteEditor
      value={value}
      label={c.name}
      anchorKey={"comp/" + c.name}
      size={"doc"}
      placeholder={uiMessage("design-system.components.usageGuidelinesWhenToUseItDoDonT")}
      data-testid={"ds-comp-guide-" + c.name}
      {...(edit !== undefined
        ? {
            onChange: (markdown: string): void => {
              ref.current = markdown.trim();
              edit.setGuidelines(
                c.name,
                ensureComponentGuidelinesHeading(markdown, c.name, guidelineLines),
              );
            },
            onDone: (): void => {
              if (ref.current === "") {
                edit.setGuidelines(c.name, "");
              }
              ref.current = null;
              edit.done();
            },
          }
        : {})}
    />
  );
}
function ComponentPropField({
  spec: spec,
  value: propValue,
  placeholder: placeholder,
  onChange: onChange,
}: Editor.ComponentPropFieldProps): React.ReactElement {
  useUiLocale();
  let testId: string = "ds-prop-" + spec.name;
  if (spec.kind === "boolean") {
    return (
      <Switch
        checked={propValue === true}
        onCheckedChange={(checked: boolean) => onChange(checked)}
        aria-label={spec.name}
        data-testid={testId}
      />
    );
  }
  if (spec.kind === "enum") {
    return (
      <Select
        aria-label={spec.name}
        popupAttrs={UNCOMMENTABLE_PROPS}
        items={[
          {
            value: "",
            label: "—",
          },
          ...(spec.options ?? []).map((option) => ({
            value: option,
            label: option,
          })),
        ]}
        value={propValue === undefined ? "" : String(propValue)}
        onChange={(selectedValue: string) =>
          onChange(
            selectedValue === ""
              ? undefined
              : coerceControlOption(spec, selectedValue),
          )
        }
        data-testid={testId}
      />
    );
  }
  if (spec.kind === "number") {
    return (
      <span data-testid={testId} className={"contents"}>
        <PropertyNumberInput
          aria-label={spec.name}
          value={typeof propValue === "number" ? propValue : undefined}
          clearable={true}
          steppers={false}
          onValue={(numberValue: number | undefined) => onChange(numberValue)}
        />
      </span>
    );
  }
  return (
    <TextInput
      aria-label={spec.name}
      value={typeof propValue === "string" ? propValue : ""}
      placeholder={placeholder ?? spec.typeName ?? ("")}
      onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
        onChange(
          event.currentTarget.value === ""
            ? undefined
            : event.currentTarget.value,
        )
      }
      data-testid={testId}
    />
  );
}
function ComponentPropsEditor({
  c: c,
  specs: specs,
  values: values,
  onChange: onChange,
  onReset: onReset,
  hasCustomValues: hasCustomValues,
}: Editor.ComponentPropsEditorProps): React.ReactElement {
  useUiLocale();
  const showReset = hasCustomValues ?? values !== undefined;
  return (
    <div
      className={
        "ds-props-pop flex w-full flex-col py-xs [--pp-label-w:6.25rem]"
      }
      role={"group"}
      aria-label={uiMessage("design-system.components.props2", { subject: String(c.name) })}
      data-testid={"ds-comp-props-" + c.name}
      {...commentTargetProps("props", c.name)}
    >
      {[<PropertySectionHeader
          title={<span className={"ds-pop-name"}>{uiMessage("design-system.components.props")}</span>}
          actions={
            showReset ? (
              <Button
                variant={"ghost"}
                size={"xs"}
                onClick={onReset}
                data-testid={"ds-comp-props-reset-" + c.name}
              >
                {uiMessage("design-system.components.reset")}
              </Button>
            ) : undefined
          }
        />, specs.length === 0 ? (
          <p className={"px-lg py-sm text-footnote text-muted"}>
            {uiMessage("design-system.components.thisComponentDeclaresNoProps")}
          </p>
        ) : (
          <div className={"ds-props-list flex flex-col"}>
            {specs.map((source) =>
              (() => {
                const _Element = PropertyRow;
                const _elementProps = {
                  label: source.name,
                  title: source.typeName ?? source.kind,
                  labelProps: {
                    className: "font-mono",
                  },
                  className: "ds-prow",
                  ...commentTargetProps(
                    "prop",
                    c.name + "/" + source.name,
                  ),
                  children: (
                    <ComponentPropField
                      spec={source}
                      value={values?.[source.name] ?? source.default}
                      {...(source.name === "children"
                        ? {
                            placeholder: c.name,
                          }
                        : {})}
                      onChange={(
                        propValue: Editor.ComponentPropValue | undefined,
                      ) => onChange(source.name, propValue)}
                    />
                  ),
                };
                const _elementKey = source.name;
                return <_Element key={_elementKey} {..._elementProps} />;
              })(),
            )}
          </div>
        )]}
    </div>
  );
}

function StaticPreviewNoticeBanner({
  staticNote,
  staticFiles,
  components,
}: {
  staticNote?: string;
  staticFiles?: readonly string[];
  components: readonly Application.EditorComponent[];
}): React.ReactElement | null {
  if (
    staticNote === undefined ||
    staticNote === "" ||
    !components.some((component): boolean => component.previewHtml !== undefined)
  ) {
    return null;
  }
  return (
    <div
      className={"ds-pad py-sm text-footnote text-muted"}
      role={"note"}
      data-testid={"ds-components-static-note"}
      {...UNCOMMENTABLE_PROPS}
    >
      {staticFiles !== undefined && staticFiles.length > 0 ? (
        <details>
          <summary className={"cursor-pointer"}>{staticNote}</summary>
          <ul
            role={"list"}
            className={"mt-xs font-mono break-all"}
            data-testid={"ds-components-static-files"}
          >
            {staticFiles.map((file, fileIndex) => (
              <li key={fileIndex}>{file}</li>
            ))}
          </ul>
        </details>
      ) : (
        staticNote
      )}
    </div>
  );
}

function ComponentSummaryText(component: Application.EditorComponent): string {
  const docSummary = summarizeMarkdownDocument(component.guidelines ?? "");
  if (docSummary !== "") {
    return docSummary;
  }
  return (component.subtitle ?? "").trim();
}

function formatPropsCountLabel(count: number): string {
  return uiMessage(
    count === 1
      ? "design-system.components.propsCountOne"
      : "design-system.components.propsCount",
    { count: String(count) },
  );
}

function formatComponentCountLabel(count: number): string {
  return uiMessage(
    count === 1
      ? "design-system.components.componentCountOne"
      : "design-system.components.componentCount",
    { count: String(count) },
  );
}

function ComponentCardThumbnail({
  component,
  mode,
  previewGround,
  renderPreview,
}: {
  component: Application.EditorComponent;
  mode: import("../contracts/preview").PreviewMode;
  previewGround?: string;
  renderPreview: Editor.ComponentPreviewRenderer;
}): React.ReactElement {
  useUiLocale();
  const boxRef = reactComponentsSection.useRef<HTMLDivElement | null>(null);
  const [boxWidth, setBoxWidth] = reactComponentsSection.useState<number>(260);

  reactComponentsSection.useEffect(() => {
    const el = boxRef.current;
    if (el === null) {
      return;
    }
    const measure = (): void => {
      const width = Math.round(el.clientWidth);
      if (width > 0) {
        setBoxWidth(width);
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (component.previewHtml === undefined) {
    return (
      <div
        className={"ds-comp-card-thumb ds-comp-card-thumb-empty"}
        style={previewGround !== undefined ? { background: previewGround } : undefined}
        data-mode={mode}
      >
        <span className={"text-caption text-muted"}>
          {component.floor === true
            ? uiMessage("design-system.components.noExample")
            : component.name}
        </span>
      </div>
    );
  }

  const thumbHeight = 112;
  const targetHeight = clampComponentStageHeight(component.previewHeight);
  const virtualWidth = component.previewWidth ?? 540;
  // FluidComponentPreview 对 [480, 659] 宽度会按 1.3x 计算，换算传入高度确保缩略舞台按目标高度呈现
  const requestHeight =
    component.previewWidth === undefined
      ? Math.max(40, Math.round(targetHeight / 1.3))
      : targetHeight;
  const availW = Math.max(120, boxWidth - 16);
  const availH = thumbHeight - 16;
  const scale = Math.min(availW / virtualWidth, availH / targetHeight, 0.72);

  return (
    <div
      ref={boxRef}
      className={"ds-comp-card-thumb"}
      style={previewGround !== undefined ? { background: previewGround } : undefined}
      data-mode={mode}
    >
      <div
        className={"ds-comp-card-thumb-stage ds-comp-preview-box"}
        style={{
          width: virtualWidth,
          height: targetHeight,
          transform: "scale(" + scale.toFixed(4) + ")",
        }}
      >
        {renderPreview(component, { height: requestHeight }, mode)}
      </div>
    </div>
  );
}

/** 统一多列组件卡片网格：供主视图 Components 章节与下钻总览页复用。注意容器绝不使用 button 以免嵌套 button 破坏排版。 */
async function copyComponentReference(name: string) {
  const documentPath = referenceDocumentPath();
  const uri = documentPath && formatMineDesignRef({ kind: "component", documentPath, componentName: name });
  const copied = uri ? await copyTextToClipboard(uri) : false;
  const text = !uri ? uiMessage("design-system.references.unavailable")
    : copied ? uiMessage("design-system.references.componentCopied", { name })
    : uiMessage("design-system.references.clipboardFailed");
  if (!showShellToast(text, copied ? "info" : "error")) showToast(text, copied ? 3000 : 6000);
}

function ComponentCardGrid({
  components,
  mode,
  previewGround,
  renderPreview,
  inspectComponent,
  onOpenComponent,
  testId,
  annotateTargets = false,
}: {
  components: Application.EditorComponent[];
  mode: import("../contracts/preview").PreviewMode;
  previewGround?: string;
  renderPreview: Editor.ComponentPreviewRenderer;
  inspectComponent?: (
    component: Application.EditorComponent,
  ) => ComponentInspectionModel;
  onOpenComponent?: (name: string) => void;
  testId: string;
  annotateTargets?: boolean;
}): React.ReactElement {
  useUiLocale();
  const [context, setContext] = reactComponentsSection.useState<{
    name: string; x: number; y: number; keyboard: boolean;
  } | null>(null);
  const copyLabel = uiMessage("design-system.references.copyLink");
  const defaultGroup = uiMessage("design-system.components.otherGroup");
  const orderedComponents = reactComponentsSection.useMemo(
    () =>
      groupComponentsForCatalog(components, defaultGroup).flatMap(
        (entry) => entry.items,
      ),
    [components, defaultGroup],
  );
  const inspectFallback = (
    component: Application.EditorComponent,
  ): ComponentInspectionModel =>
    inspectComponent !== undefined
      ? inspectComponent(component)
      : inspectComponentForCatalog({
          name: component.name,
          dtsTexts: [component.types],
          hasPreview: component.previewHtml !== undefined,
          hasLiveBundle: false,
          bundleNamespace: null,
          isStatic: true,
        });

  return (
    <div
      className={"ds-comp-catalog ds-pad"}
      data-testid={testId}
      aria-label={uiMessage("design-system.components.components")}
    >
      <div className={"ds-comp-grid"}>
        {orderedComponents.map((component) => {
          const inspection = inspectFallback(component);
          const propCount = inspection.props.length;
          const summary = ComponentSummaryText(component);
          const triggerOpen = (): void => {
            onOpenComponent?.(component.name);
          };
          return (
            <div
              key={component.name}
              role={"button"}
              tabIndex={0}
              className={"ds-comp-card"}
              data-testid={"ds-comp-" + component.name}
              {...(annotateTargets ? commentTargetProps("comp", component.name) : {})}
              onClick={triggerOpen}
              onContextMenu={(event: React.MouseEvent<HTMLDivElement>) => {
                event.preventDefault();
                setContext({ name: component.name, x: event.clientX, y: event.clientY, keyboard: false });
              }}
              onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>): void => {
                if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
                  event.preventDefault();
                  const { left, bottom } = event.currentTarget.getBoundingClientRect();
                  setContext({ name: component.name, x: left, y: bottom, keyboard: true });
                } else if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  triggerOpen();
                }
              }}
            >
              <ComponentCardThumbnail
                component={component}
                mode={mode}
                previewGround={previewGround}
                renderPreview={renderPreview}
              />
              <div className={"ds-comp-card-body"}>
                <div className={"ds-comp-card-top"}>
                  <span
                    className={"ds-comp-card-name"}
                    data-testid={"ds-comp-name-" + component.name}
                  >
                    {component.name}
                  </span>
                  {propCount > 0 ? (
                    <span className={"ds-comp-card-props"}>
                      {formatPropsCountLabel(propCount)}
                    </span>
                  ) : component.floor === true ? (
                    <span
                      className={"ds-comp-floor text-caption text-muted"}
                      data-floor={""}
                      title={uiMessage(
                        "design-system.components.aGeneratedFloorCardTheRepositoryHasNoStoryOrDocsExampleForThisComponent",
                      )}
                    >
                      {uiMessage("design-system.components.noExample")}
                    </span>
                  ) : null}
                </div>
                {summary !== "" ? (
                  <p className={"ds-comp-card-desc"}>{summary}</p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <ContextMenu
        at={context}
        onClose={() => setContext(null)}
        title={context?.name}
        aria-label={copyLabel}
        focusFirstItem={context?.keyboard}
      >
        <Menu.Item
          icon="Link"
          onClick={() => {
            if (context) void copyComponentReference(context.name);
            setContext(null);
          }}
        >
          {copyLabel}
        </Menu.Item>
      </ContextMenu>
    </div>
  );
}

function ComponentsSection({
  components: components,
  mode: mode,
  previewGround: previewGround,
  renderPreview: renderPreview,
  inspectComponent: inspectComponent,
  onOpenComponent: onOpenComponent,
  head: head,
  staticNote: staticNote,
  staticFiles: staticFiles,
}: Editor.ComponentsSectionProps): React.ReactElement | null {
  useUiLocale();
  if (components.length === 0) {
    return null;
  }
  return (
    <section
      className={"ds-components-sec"}
      aria-label={head?.title ?? uiMessage("design-system.components.components")}
      data-testid={"ds-components-pane"}
    >
      <StaticPreviewNoticeBanner
        staticNote={staticNote}
        staticFiles={staticFiles}
        components={components}
      />
      <ComponentCardGrid
        components={components}
        mode={mode}
        previewGround={previewGround}
        renderPreview={renderPreview}
        inspectComponent={inspectComponent}
        onOpenComponent={onOpenComponent}
        testId={"ds-components"}
        annotateTargets={true}
      />
    </section>
  );
}

/** 下钻模式「全部组件」总览页：顶部分组筛选 pill + 分组卡片网格 */
function ComponentsOverviewView({
  components,
  mode,
  previewGround,
  themeControl,
  renderPreview,
  inspectComponent,
  onOpenComponent,
  staticNote,
  staticFiles,
}: Editor.ComponentsOverviewProps): React.ReactElement {
  useUiLocale();
  const defaultGroup = uiMessage("design-system.components.otherGroup");
  const groups = reactComponentsSection.useMemo(
    () => groupComponentsForCatalog(components, defaultGroup),
    [components, defaultGroup],
  );
  const [selectedGroup, setSelectedGroup] =
    reactComponentsSection.useState<string | null>(null);

  const visibleComponents = reactComponentsSection.useMemo(() => {
    if (selectedGroup === null) {
      return components;
    }
    const matching = groups.find((entry) => entry.group === selectedGroup);
    return matching !== undefined ? matching.items : components;
  }, [components, groups, selectedGroup]);

  return (
    <SectionSheet data-testid={"ds-components-overview-sheet"}>
      <SectionHeader
        title={uiMessage("design-system.components.components")}
        actions={themeControl}
        data-testid={"ds-page-head-components-overview"}
      />
      <StaticPreviewNoticeBanner
        staticNote={staticNote}
        staticFiles={staticFiles}
        components={components}
      />
      {groups.length > 1 ? (
        <div
          className={"ds-comp-filter-pills ds-pad"}
          role={"group"}
          aria-label={uiMessage("design-system.components.components")}
        >
          <button
            type={"button"}
            className={"ds-comp-pill" + (selectedGroup === null ? " is-active" : "")}
            aria-pressed={selectedGroup === null}
            data-testid={"ds-comp-filter-all"}
            onClick={() => setSelectedGroup(null)}
          >
            {uiMessage("design-system.components.allGroups")}
          </button>
          {groups.map((entry) => {
            const active = selectedGroup === entry.group;
            return (
              <button
                key={entry.group}
                type={"button"}
                className={"ds-comp-pill" + (active ? " is-active" : "")}
                aria-pressed={active}
                data-testid={"ds-comp-filter-" + entry.group}
                onClick={() => setSelectedGroup(entry.group)}
              >
                <span>{entry.group}</span>
                <span className={"ds-comp-pill-cnt"}>{entry.items.length}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      <ComponentCardGrid
        components={visibleComponents}
        mode={mode}
        previewGround={previewGround}
        renderPreview={renderPreview}
        inspectComponent={inspectComponent}
        onOpenComponent={onOpenComponent}
        testId={"ds-components-overview"}
      />
    </SectionSheet>
  );
}

function shallowPropValuesEqual(
  left: Record<string, Editor.ComponentPropValue>,
  right: Record<string, Editor.ComponentPropValue>,
): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  for (const key of leftKeys) {
    if (left[key] !== right[key]) {
      return false;
    }
  }
  return true;
}

/** 单组件走查详情页：变体预览 + 常驻试玩舞台（复杂场景优雅隐藏）+ Props 表格 + 可编辑使用规范 */
function ComponentDetailView({
  component,
  mode,
  previewGround,
  themeControl,
  renderPreview,
  inspection,
  edit,
  files,
  storage,
  staticNote,
  staticFiles,
  onNavigateLink,
}: Editor.ComponentDetailViewProps): React.ReactElement {
  useUiLocale();
  const copyLabel = uiMessage("design-system.references.copyComponent");
  reactComponentsSection.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || !isCopyMineDesignRefShortcut(event) ||
          !(event.target instanceof HTMLElement) || event.target.isContentEditable ||
          event.target.closest("input,textarea,select,[role=dialog],[role=menu],[role=listbox]")) return;
      event.preventDefault();
      void copyComponentReference(component.name);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [component.name]);
  const [valuesByComponent, setValuesByComponent] =
    reactComponentsSection.useState<
      Record<string, Editor.ComponentPropValues>
    >({});
  const [guidelinesOpen, setGuidelinesOpen] =
    reactComponentsSection.useState(false);
  reactComponentsSection.useEffect(() => {
    setGuidelinesOpen(false);
  }, [component.name]);
  const guidelinesSummary = ComponentSummaryText(component);
  const showGuidelinesCard =
    guidelinesSummary !== "" ||
    (component.guidelines ?? "").trim() !== "" ||
    edit !== undefined;

  const activePlaygroundValues: Editor.ComponentPropValues =
    valuesByComponent[component.name] ?? inspection.playground.initialValues;

  const hasCustomValues =
    inspection.playground.supported &&
    !shallowPropValuesEqual(
      activePlaygroundValues,
      inspection.playground.initialValues,
    );

  const handlePropChange = (
    propName: string,
    propValue: Editor.ComponentPropValue | undefined,
  ): void => {
    setValuesByComponent((previous) => {
      const base: Editor.ComponentPropValues = {
        ...(previous[component.name] ?? inspection.playground.initialValues),
      };
      if (propValue === undefined) {
        delete base[propName];
      } else {
        base[propName] = propValue;
      }
      return {
        ...previous,
        [component.name]: base,
      };
    });
  };

  const handleReset = (): void => {
    setValuesByComponent((previous) => {
      if (!(component.name in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[component.name];
      return next;
    });
  };

  const playgroundStageComponent: Application.EditorComponent =
    reactComponentsSection.useMemo(
      () => ({
        ...component,
        previewWidth: undefined,
        previewHeight: Math.max(
          180,
          Math.min(260, clampComponentStageHeight(component.previewHeight)),
        ),
      }),
      [component],
    );

  return (
    <SectionSheet data-testid={"ds-comp-detail-" + component.name}>
      <header className={"ds-page-head ds-comp-detail-head"}>
        <h1
          className={"ds-page-title min-w-0"}
          data-testid={"ds-comp-detail-title"}
        >
          {component.name}
        </h1>
        <div className={"flex shrink-0 items-center gap-1"} {...UNCOMMENTABLE_PROPS}>
          <Button
            size="sm"
            variant="ghost"
            type="button"
            icon={<KitIcon name="Link" size={16} />}
            iconOnly
            aria-label={copyLabel}
            tooltip={copyLabel}
            shortcut={COPY_MINEDESIGN_REF_HOTKEY}
            onClick={() => void copyComponentReference(component.name)}
          />
          {themeControl}
        </div>
      </header>

      <div className={"ds-comp-detail-body"}>
        {showGuidelinesCard ? (
          <div
            className={"ds-group-readme"}
            data-open={guidelinesOpen ? "true" : undefined}
            data-testid={"ds-comp-sec-guidelines"}
          >
            <button
              type={"button"}
              className={"ds-group-readme-toggle"}
              aria-expanded={guidelinesOpen}
              data-testid={"ds-comp-guidelines-toggle"}
              onClick={() => setGuidelinesOpen((wasOpen) => !wasOpen)}
              {...UNCOMMENTABLE_PROPS}
            >
              <span className={"ds-group-readme-lead min-w-0 flex-1"}>
                <KitIcon
                  name={"BookText"}
                  size={14}
                  className={"shrink-0 text-muted"}
                />
                <span className={"ds-group-readme-label shrink-0"}>
                  {uiMessage("design-system.components.usageGuidelines")}
                </span>
                {!guidelinesOpen && guidelinesSummary !== "" ? (
                  <span
                    className={
                      "ds-group-readme-summary min-w-0 truncate text-secondary"
                    }
                  >
                    {guidelinesSummary}
                  </span>
                ) : null}
              </span>
              <span
                className={"ds-group-readme-caret shrink-0 text-caption text-muted"}
                aria-hidden={"true"}
              >
                <span
                  className={
                    guidelinesOpen
                      ? "inline-flex rotate-180 transition-transform"
                      : "inline-flex transition-transform"
                  }
                >
                  <Icon name={"CaretDown"} size={"xs"} />
                </span>
              </span>
            </button>
            {guidelinesOpen ? (
              <div
                className={"ds-group-readme-body"}
                {...commentTargetProps("comp", component.name)}
              >
                <MarkdownEditor
                  key={"guide:" + component.name}
                  markdown={component.guidelines ?? ""}
                  hideFirstH1={true}
                  docPath={
                    component.guidelinesPath ??
                    DESIGN_SYSTEM_PATHS.componentsDir +
                      component.name +
                      "/README.md"
                  }
                  files={files}
                  storage={storage}
                  readOnly={edit === undefined}
                  label={component.name}
                  placeholder={uiMessage(
                    "design-system.components.usageGuidelinesWhenToUseItDoDonT",
                  )}
                  testId={"ds-comp-guide-" + component.name}
                  onNavigateLink={onNavigateLink}
                  {...(edit !== undefined
                    ? {
                        onMarkdown: (markdown: string): void => {
                          edit.setGuidelines(component.name, markdown);
                        },
                        onDone: (): void => {
                          edit.done();
                        },
                      }
                    : {})}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <StaticPreviewNoticeBanner
          staticNote={staticNote}
          staticFiles={staticFiles}
          components={[component]}
        />

        <section
          className={"ds-comp-detail-sec"}
          data-testid={"ds-comp-sec-variants"}
        >
          <h2 className={"ds-comp-sec-kicker"}>
            {uiMessage("design-system.components.variants")}
          </h2>
          <div
            className={"ds-comp-variants-stage"}
            style={
              previewGround !== undefined
                ? { background: previewGround }
                : undefined
            }
            data-mode={mode}
          >
            <ComponentStage
              c={component}
              mode={mode}
              renderPreview={renderPreview}
            />
          </div>
        </section>

        {inspection.playground.supported ? (
          <section
            className={"ds-comp-detail-sec"}
            data-testid={"ds-comp-sec-playground"}
          >
            <h2 className={"ds-comp-sec-kicker"}>
              {uiMessage("design-system.components.playground")}
            </h2>
            <div className={"ds-comp-playground-grid"}>
              <div
                className={"ds-comp-playground-stage"}
                style={
                  previewGround !== undefined
                    ? { background: previewGround }
                    : undefined
                }
                data-mode={mode}
                data-testid={"ds-comp-playground-stage"}
              >
                <ComponentStage
                  c={playgroundStageComponent}
                  mode={mode}
                  tweaks={activePlaygroundValues}
                  renderPreview={renderPreview}
                  testId={"ds-comp-playground-preview-" + component.name}
                />
              </div>
              <div className={"ds-comp-playground-controls"}>
                <ComponentPropsEditor
                  c={component}
                  specs={inspection.playground.controls}
                  values={activePlaygroundValues}
                  hasCustomValues={hasCustomValues}
                  onChange={handlePropChange}
                  onReset={handleReset}
                />
              </div>
            </div>
          </section>
        ) : null}

        <section
          className={"ds-comp-detail-sec"}
          data-testid={"ds-comp-sec-props"}
        >
          <h2 className={"ds-comp-sec-kicker"}>
            {uiMessage("design-system.components.propsTable")}
          </h2>
          {inspection.props.length === 0 ? (
            <p className={"text-body text-muted"}>
              {uiMessage("design-system.components.noPropsDeclared")}
            </p>
          ) : (
            <div className={"ds-props-table-wrap"}>
              <table
                className={"ds-props-table"}
                data-testid={"ds-comp-props-table"}
              >
                <thead>
                  <tr>
                    <th>{uiMessage("design-system.components.propName")}</th>
                    <th>{uiMessage("design-system.components.propType")}</th>
                    <th>{uiMessage("design-system.components.propDefault")}</th>
                    <th>
                      {uiMessage("design-system.components.propDescription")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {inspection.props.map((row) => (
                    <tr key={row.name}>
                      <td>
                        <span className={"ds-prop-name"}>{row.name}</span>
                        {row.required ? (
                          <span
                            className={"ds-prop-req"}
                            aria-hidden={"true"}
                          >
                            {"*"}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <code className={"ds-prop-type"}>{row.type}</code>
                      </td>
                      <td>
                        {row.defaultValue !== undefined ? (
                          <code className={"ds-md-inline-code"}>
                            {row.defaultValue}
                          </code>
                        ) : (
                          <span className={"text-muted"}>{"—"}</span>
                        )}
                      </td>
                      <td>
                        {row.description !== "" ? (
                          row.description
                        ) : (
                          <span className={"text-muted"}>{"—"}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </SectionSheet>
  );
}

function StickyComponentNote({
  children: children,
  reserve: reserve,
}: {
  children: React.ReactNode;
  reserve?: React.CSSProperties;
}): React.ReactElement {
  useUiLocale();
  let ref = reactComponentsSection.useRef<HTMLSpanElement | null>(null),
    [value, setSticky] = reactComponentsSection.useState(false);
  reactComponentsSection.useLayoutEffect(() => {
    if (value) {
      return;
    }
    let current = ref.current;
    if (current === null) {
      return;
    }
    if (
      typeof IntersectionObserver === "undefined" ||
      current.getBoundingClientRect().top < (window.innerHeight || 800) + 400
    ) {
      setSticky(true);
      return;
    }
    let observer = new IntersectionObserver(
      (entries: IntersectionObserverEntry[]): void => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSticky(true);
          observer.disconnect();
        }
      },
      {
        root: current.closest(".ds-main"),
        rootMargin: "400px 0px",
      },
    );
    observer.observe(current);
    return () => observer.disconnect();
  }, [value]);
  return (
    <span ref={ref} className={"ds-cmstage block"}>
      {value ? (children) : (<span
          className={"ds-cmstage-ph block"}
          style={reserve}
          aria-hidden={"true"}
        />)}
    </span>
  );
}
export {
  clampComponentStageHeight,
  ComponentCardGrid,
  ComponentDetailView,
  ComponentGuidelines,
  ComponentPropField,
  ComponentPropsEditor,
  ComponentsOverviewView,
  ComponentsSection,
  ComponentStage,
  componentStageStyle,
  DEFAULT_COMPONENT_STAGE_HEIGHT,
  DEFAULT_EDITOR_FEATURE_FLAGS,
  editorFeatureFlags,
  EMPTY_COMPONENT_PROPS,
  EmptyComponentPreview,
  ensureComponentGuidelinesHeading,
  hasEditorFlagInLocation,
  hasEditorFlagInParentLocation,
  hasEditorFlagInStorage,
  isEditorFeatureEnabled,
  jsxComponentsSection,
  MAX_COMPONENT_STAGE_HEIGHT,
  normalizedComponentTitle,
  reactComponentsSection,
  StickyComponentNote,
  stripMatchingComponentHeading,
};
export function installEditorComponents(): () => void {
  return () => {
    reactComponentsSection = toModuleNamespace(
      loadReactNamespace(),
      1,
    );
    DEFAULT_EDITOR_FEATURE_FLAGS = {
      componentProps: false,
    };
    isEditorFeatureEnabled = (flag: string, queryKey: string) =>
      DEFAULT_EDITOR_FEATURE_FLAGS[flag] ||
      hasEditorFlagInParentLocation(queryKey) ||
      hasEditorFlagInStorage(flag);
    editorFeatureFlags = {
      componentProps: isEditorFeatureEnabled("componentProps", "ds_props"),
    };
    jsxComponentsSection = toModuleNamespace(
      loadJsxNamespace(),
      1,
    );
    normalizedComponentTitle = (title: string) =>
      title.toLowerCase().replace(/[^a-z0-9]+/g, "");
    DEFAULT_COMPONENT_STAGE_HEIGHT = 120;
    MAX_COMPONENT_STAGE_HEIGHT = 4000;
    clampComponentStageHeight = (height: number | undefined): number =>
      height !== undefined && Number.isFinite(height)
        ? Math.min(MAX_COMPONENT_STAGE_HEIGHT, Math.max(40, Math.round(height)))
        : DEFAULT_COMPONENT_STAGE_HEIGHT;
    componentStageStyle = (component: Application.EditorComponent) => {
      let value = clampComponentStageHeight(component.previewHeight);
      if (component.previewWidth === undefined) {
        return {
          height: value,
        };
      } else {
        return {
          aspectRatio: String(component.previewWidth) + " / " + String(value),
          maxHeight: value,
        };
      }
    };
    EMPTY_COMPONENT_PROPS = [];
  };
}
