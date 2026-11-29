import { uiMessage } from "@minedesign/contracts/ui-messages";
import type * as React from "react";
import type * as Core from "../contracts";
import type * as M from "../contracts/documentation";
import { loadJsxNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";
import { useUiLocale } from "../ui-locale";
import { Button } from "../ui/buttons";
import { Icon } from "../ui/interactions";
import { COMMENT_TARGET_PROPS, commentTargetId, UNCOMMENTABLE_PROPS } from "./comment-anchors";
import { EditableName } from "./editable-name";
import { MarkdownEditor } from "./markdown-editor";
import { summarizeMarkdownDocument } from "./markdown-parser";
import { README_MEASURE_CLASS_NAME } from "./readme-article";
import { SectionHeader, SectionSheet } from "./section-headers";

var EMPTY_DOC_LINKS: Set<string>;
var jsxDocumentSections: typeof import("react/jsx-runtime");

function firstMarkdownTitle(markdown: string): {
  line: number;
  text: string;
} | null {
  let flag = false;
  const value = markdown.split("\n");
  for (let index = 0; index < value.length; index++) {
    const lineText = value[index] ?? "";
    if (/^(?:`{3,}|~{3,})/.test(lineText.trim())) {
      flag = !flag;
      continue;
    }
    if (flag) {
      continue;
    }
    const titleMatch = /^#\s+(.+)$/.exec(lineText);
    if (titleMatch !== null) {
      return {
        line: index,
        text: titleMatch[1].trim(),
      };
    }
  }
  return null;
}

function replaceMarkdownTitle(markdown: string, title: string): string {
  const value = firstMarkdownTitle(markdown);
  if (value === null) {
    return markdown;
  }
  const lines = markdown.split("\n");
  lines[value.line] = "# " + title;
  return lines.join("\n");
}

/** 总览页中的附加文档卡片列表（点击下钻进入长文档独立阅读与目录页） */
function DocumentSections({
  docs,
  onOpenDoc,
}: M.DocumentSectionsProps) {
  useUiLocale();
  if (docs.length === 0) {
    return null;
  }
  return (
    <SectionSheet data-testid={"ds-docs-sheet"}>
      <SectionHeader
        title={uiMessage("design-system.documentSections.documents")}
        data-testid={"ds-page-head-docs"}
      />
      <div className={"ds-doc-list ds-pad"} data-testid={"ds-doc-list"}>
        {docs.map((doc: Core.ParsedDesignSystem["docs"][number]) => {
          const summary = summarizeMarkdownDocument(doc.markdown);
          return (
            <div
              key={doc.path}
              role={"button"}
              tabIndex={0}
              className={"ds-doc-card"}
              data-testid={"ds-doc-card-" + doc.path}
              data-id={commentTargetId("doc", doc.path)}
              data-comment-name={doc.path}
              {...COMMENT_TARGET_PROPS}
              onClick={() => onOpenDoc?.(doc.path)}
              onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>): void => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpenDoc?.(doc.path);
                }
              }}
            >
              <div className={"ds-doc-card-icon"} aria-hidden={"true"}>
                <Icon name={"BookText"} size={"sm"} />
              </div>
              <div className={"min-w-0 flex-1"}>
                <div className={"ds-doc-card-head"}>
                  <span className={"ds-doc-card-title"}>{doc.title}</span>
                  <span className={"ds-doc-card-path font-mono text-caption text-muted"}>
                    {doc.path}
                  </span>
                </div>
                {summary !== "" ? (
                  <p className={"ds-doc-card-summary text-caption text-secondary"}>
                    {summary}
                  </p>
                ) : null}
              </div>
              <span className={"ds-doc-card-arrow text-muted"} aria-hidden={"true"}>
                <Icon name={"ArrowRight"} size={"sm"} />
              </span>
            </div>
          );
        })}
      </div>
    </SectionSheet>
  );
}

/** 附加文档下钻详情页：顶部标题栏 + 隐藏正文重复首 H1 + 双击编辑与站内链接跳转 */
function DocumentDetailView({
  doc,
  head,
  files,
  storage,
  edit,
  onNavigateLink,
}: M.DocumentDetailViewProps): React.ReactElement {
  useUiLocale();
  const testId = head["data-testid"];
  const measureClass =
    README_MEASURE_CLASS_NAME ??
    "ds-readme-measure ds-pad prose w-full max-w-[calc(680px+28px)] pt-md pb-lg";

  return (
    <SectionSheet data-testid={"ds-guidance-" + doc.path}>
      <header
        className={"ds-page-head ds-doc-detail-head"}
        data-testid={testId}
        data-id={commentTargetId("doc", doc.path)}
        data-comment-name={doc.path}
        {...COMMENT_TARGET_PROPS}
      >
        <div className={"flex min-w-0 flex-col gap-xs"}>
          <h1 className={"ds-page-title min-w-0"}>
            {head.onRename !== undefined ? (
              <EditableName
                kind={"title"}
                name={head.title}
                defaultTitle={head.defaultTitle}
                placeholder={head.placeholder}
                taken={EMPTY_DOC_LINKS}
                commit={(name: string) => head.onRename?.(name) ?? true}
                data-testid={testId !== undefined ? testId + "-title" : undefined}
                inputTestId={testId !== undefined ? testId + "-field" : undefined}
              />
            ) : (
              <span data-testid={testId !== undefined ? testId + "-title" : undefined}>
                {head.title}
              </span>
            )}
          </h1>
          <div
            className={"ds-doc-detail-path font-mono text-caption text-muted"}
            data-testid={"ds-doc-detail-path"}
            {...UNCOMMENTABLE_PROPS}
          >
            {doc.path}
          </div>
        </div>
        {head.onRemove !== undefined ? (
          <div className={"ds-page-actions flex items-center gap-sm"} {...UNCOMMENTABLE_PROPS}>
            <Button
              variant={"ghost"}
              size={"sm"}
              iconOnly={true}
              icon={"Trash"}
              aria-label={uiMessage("design-system.sectionCard.delete") + " " + doc.title}
              tooltip={uiMessage("design-system.sectionCard.delete")}
              onClick={head.onRemove}
              data-testid={testId !== undefined ? testId + "-delete" : undefined}
            />
          </div>
        ) : null}
      </header>
      <div className={measureClass}>
        <MarkdownEditor
          markdown={doc.markdown}
          docPath={doc.path}
          hideFirstH1={true}
          headingIdPrefix={"ds-doc-h"}
          files={files}
          storage={storage}
          readOnly={edit === undefined}
          placeholder={uiMessage(
            "design-system.documentSections.guidanceForTheAgentVoiceDoSAndDonTsAnythingTheTokensCanTSay",
          )}
          label={doc.title}
          testId={"ds-guidance-text-" + doc.path}
          onMarkdown={(markdown: string) => edit?.setText(doc.path, markdown)}
          onDone={edit?.done}
          onNavigateLink={onNavigateLink}
        />
      </div>
    </SectionSheet>
  );
}

export {
  DocumentDetailView,
  DocumentSections,
  EMPTY_DOC_LINKS,
  firstMarkdownTitle,
  jsxDocumentSections,
  replaceMarkdownTitle,
};

export function installEditorDocumentSections(): () => void {
  return () => {
    EMPTY_DOC_LINKS = new Set();
    jsxDocumentSections = toModuleNamespace(loadJsxNamespace(), 1);
  };
}
