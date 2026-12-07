import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import { load_react_jsx_runtime } from "../../dependencies";
import { reactInspectorArtboardRadius } from "../inspector/artboard-radius";
import { keyboardShortcutLabel } from "../keyboard/shortcuts";
import { EditorIcon } from "../properties/primitives";
import { TextAlignCenterValue, TextAlignJustifyValue, TextAlignLeftValue, TextAlignRightValue } from "../properties/tooltip";
import { SessionActionsPopover, SessionChoicePopup, SessionTypographyPopup } from "./popups";
import type { SessionActionsPopoverProps, SessionTypographyPopupProps } from "../../contracts/session-strip-popups";
import { SelectionSessionActions } from "./selection-actions";
import { SessionStripButton, SessionStripDivider, SessionStripGroup } from "./session-strip";
import { toModuleNamespace } from "../../module-helpers";

/** 文字工具条链接编辑器。 */
interface SessionLinkInputProps {
  value: string;
  invalid?: boolean;
  invalidHint?: string;
  onChange(text: string): void;
  onKeyDown(event: React.KeyboardEvent<HTMLInputElement>): void;
  onBlur(event: React.FocusEvent<HTMLInputElement>): void;
  onCancel(): void;
  onRemove?: () => void;
}
/** 文字工具条的按钮配置。 */
interface SessionTextButtonConfig {
  disabledReason?: string | null;
  title?: string;
  pressed?: boolean;
  onClick?(event: React.MouseEvent<HTMLElement>): void;
}
/** 链接配置。 */
interface SessionTextLinkConfig {
  disabledReason?: string | null;
  editable?: boolean;
  href?: string | null;
  invalidHint?: string;
  normalize?(rawLink: string): string | null;
  onChange(href: string | undefined): void;
}
/** 文字工具条属性。 */
export interface TextSessionStripProps {
  testidPrefix?: string;
  link?: SessionTextLinkConfig | SessionTextButtonConfig;
  shortcuts?: boolean;
  selKey?: string | number;
  align?: {
    value?: string | null;
    options?: string[];
    disabledReasons?: Record<string, string | undefined>;
    onChange(value: string): void;
  };
  style?: SessionTypographyPopupProps;
  color?: SessionActionsPopoverProps;
  bold?: SessionTextButtonConfig;
  italic?: SessionTextButtonConfig;
  underline?: SessionTextButtonConfig;
  list?: {
    value?: string | null;
    disabledReason?: string | null;
    onChange(value: string): void;
  };
  compact?: boolean;
  extra?: React.ReactNode;
  trailing?: React.ReactNode;
  onEdit?: () => void;
  onComment?: ((target: HTMLElement) => void) | null;
  onOpenInspector?: () => void;
  inspectorDisabledReason?: string | Record<string, string | undefined>;
  tailTestids?: { comment?: string; delete?: string; more?: string };
}

var jsxSessionStripText: typeof import("react/jsx-runtime") & { default: typeof import("react/jsx-runtime") };
const SessionStripTextNoneBulletNumberConfig: Record<string, string> = {
  get none() { return uiMessage("inspector.text.none"); },
  get bullet() { return uiMessage("inspector.text.bulletedList"); },
  get number() { return uiMessage("inspector.text.numberedList"); },
};
const SessionStripTextItems: Array<{ value: string; label: string; icon: string }> = [
  {
    value: "none",
    get label() { return SessionStripTextNoneBulletNumberConfig.none; },
    icon: "Prohibit",
  },
  {
    value: "bullet",
    get label() { return SessionStripTextNoneBulletNumberConfig.bullet; },
    icon: "ListBullet",
  },
  {
    value: "number",
    get label() { return SessionStripTextNoneBulletNumberConfig.number; },
    icon: "ListNumbered",
  },
];
const SessionStripTextStartCenterEndConfig: Record<string, string> = {
  start: "Left",
  center: "Center",
  end: "Right",
  get justify() { return uiMessage("inspector.text.justify"); },
};
var textAlignmentIcons: Record<string, string>;
const SessionStripTextClassNames = "h-control w-72 rounded bg-fill-field px-2 text-body text-primary shadow-field-ring outline-none placeholder:text-muted focus-visible:outline-hidden focus-visible:shadow-focus aria-[invalid]:shadow-[0_0_0_2px_var(--cds-color-border-danger,#d9534f)] pointer-coarse:h-10 pointer-coarse:w-56";
function SessionLinkInput({
  value: linkText,
  invalid: invalid,
  invalidHint: invalidHint,
  onChange: onChange,
  onKeyDown: onKeyDown,
  onBlur: onBlur,
  onCancel: onCancel,
  onRemove: onRemove,
}: SessionLinkInputProps) {
  useUiLocale();
  return (
    <span
      className={"flex items-center gap-1"}
      data-link-mode={""}
      onKeyDown={(event: React.KeyboardEvent<HTMLElement>): void => {
        event.key !== "Escape" ||
          event.defaultPrevented ||
          (event.preventDefault(), event.stopPropagation(), onCancel());
      }}
    >
      <span
        aria-hidden={"true"}
        className={
          "inline-flex h-6 w-6 items-center justify-center text-muted"
        }
      >
        <EditorIcon name={"Link"} />
      </span>
      <input
        autoFocus={true}
        aria-label={uiMessage("inspector.text.linkURL")}
        placeholder={"https://\u2026"}
        value={linkText}
        aria-invalid={invalid || undefined}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void => onChange(event.target.value)}
        onPointerDown={(event: React.PointerEvent<HTMLInputElement>): void => event.stopPropagation()}
        onBlur={onBlur}
        onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
          event.stopPropagation();
          onKeyDown(event);
        }}
        className={SessionStripTextClassNames}
        title={
          invalid ? (invalidHint ?? (uiMessage("inspector.text.enterAnHttpOrHttps"))) : (undefined)
        }
      />
      {onRemove !== undefined && (<SessionStripButton
          icon={"Trash"}
          aria-label={uiMessage("inspector.text.removeLink")}
          title={uiMessage("inspector.text.removeTheLink")}
          onClick={onRemove}
        />)}
      <SessionStripButton
        icon={"X"}
        aria-label={uiMessage("inspector.text.cancelLink")}
        title={uiMessage("inspector.text.cancelEsc")}
        onClick={onCancel}
      />
    </span>
  );
}
function normalizeSessionLink(rawLink: string): string | null {
  let url: string = /^https?:\/\//i.test(rawLink.trim())
    ? rawLink.trim()
    : "https://" + rawLink.trim();
  url = url.replace(
    /^https?:\/\//i,
    (scheme: string): string => scheme.toLowerCase(),
  );
  return /^https?:\/\/\S+$/.test(url) && url.length <= 2048
    ? url
    : null;
}
function TextSessionStrip(props: TextSessionStripProps) {
  useUiLocale();
  let testidPrefix: string = props.testidPrefix ?? "frame-text",
    // 初值为 null，后续会写入字符串链接。
    [linkDraft, setLinkDraft]: [string | null, React.Dispatch<React.SetStateAction<string | null>>] = (0,
// 保持原实现：运行时值形状由上方判断或调用方保证，断言不改变行为。
    reactInspectorArtboardRadius.useState)(null as string | null),
    [isLinkInvalid, setIsLinkInvalid] = (0,
    reactInspectorArtboardRadius.useState)(false),
    closeLinkEditor = (): void => {
      setLinkDraft(null);
      setIsLinkInvalid(false);
    },
    linkConfig: SessionTextLinkConfig | null =
      props.link !== undefined && "onChange" in props.link
        ? props.link
        : null;
  if (linkConfig !== null && linkDraft !== null)
    return (
      <SessionLinkInput
        value={linkDraft}
        invalid={isLinkInvalid}
        invalidHint={linkConfig.invalidHint}
        onChange={(text: string) => {
          setIsLinkInvalid(false);
          setLinkDraft(text);
        }}
        onBlur={(event: React.FocusEvent<HTMLInputElement>): void => {
          event.relatedTarget?.closest("[data-link-mode]") || closeLinkEditor();
        }}
        onCancel={closeLinkEditor}
        onRemove={
          linkConfig.editable && linkConfig.href !== undefined
            ? () => {
                linkConfig.onChange(undefined);
                closeLinkEditor();
              }
            : undefined
        }
        onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
          event.key === "Escape" && (event.preventDefault(), closeLinkEditor());
          if (event.key === "Enter") {
            event.preventDefault();
            let normalizedLink: string | null = (linkConfig.normalize ?? normalizeSessionLink)(
              linkDraft,
            );
            if (normalizedLink === null) return setIsLinkInvalid(true);
            linkConfig.onChange(normalizedLink);
            closeLinkEditor();
          }
        }}
      />
    );
  let selKey: string | number | undefined = props.selKey,
    // 按钮配置缺失时与原来一样在读取时抛错。
    renderFormatButton = (
      label: string,
      iconName: string,
      buttonConfig: SessionTextButtonConfig | undefined,
      shortcutKey?: string,
    ): React.ReactNode => (
      <SessionStripButton
        data-testid={testidPrefix + "-" + label.toLowerCase()}
        title={
          (buttonConfig!.disabledReason) ?? ((buttonConfig!.title ?? (({ Bold: uiMessage("inspector.text.bold"), Italic: uiMessage("inspector.text.italic"), Underline: uiMessage("inspector.text.underline"), Link: uiMessage("inspector.text.link") } as Record<string, string>)[label])) + (shortcutKey !== undefined && props.shortcuts !== false ? (((" (") + (keyboardShortcutLabel(shortcutKey))) + (")")) : ("")))
        }
        aria-label={({ Bold: uiMessage("inspector.text.bold"), Italic: uiMessage("inspector.text.italic"), Underline: uiMessage("inspector.text.underline"), Link: uiMessage("inspector.text.link") } as Record<string, string>)[label]}
        aria-pressed={
// 保持原实现：缺失时与原来一样抛错。
          buttonConfig!.disabledReason != null ? undefined : buttonConfig!.pressed
        }
// 保持原实现：缺失时与原来一样抛错。
        disabled={buttonConfig!.disabledReason != null}
        icon={iconName}
// 保持原实现：缺失时与原来一样抛错。
        onClick={buttonConfig!.onClick}
      />
    ),
    alignOptions: Array<{ value: string; label: string; icon: string; disabledReason?: string }> = (
      props.align?.options ?? ["start", "center", "end", "justify"]
    ).map(
      (alignment: string): { value: string; label: string; icon: string; disabledReason?: string } => ({
        value: alignment,
        label: SessionStripTextStartCenterEndConfig[alignment],
        icon: textAlignmentIcons[alignment],
        disabledReason: props.align?.disabledReasons?.[alignment],
      }),
    );
  return (
    <jsxSessionStripText.Fragment>
      <SessionStripGroup wrap={true}>
        {props.style !== undefined && (<SessionTypographyPopup
            key={"ts:" + selKey}
            testid={testidPrefix + "-style"}
            value={props.style.value}
            chipText={props.style.chipText}
            options={props.style.options}
            onChange={props.style.onChange}
            custom={props.style.custom}
          />)}
        {props.color !== undefined && (<SessionActionsPopover
            key={"c:" + selKey}
            {...props.color}
            testid={props.color.testid ?? testidPrefix + "-color"}
          />)}
        {renderFormatButton("Bold", "TextBold", props.bold, "B")}
        {renderFormatButton("Italic", "TextItalics", props.italic, "I")}
        {props.underline !== undefined && (renderFormatButton("Underline", "TextUnderline", props.underline, "U"))}
        {props.link !== undefined && (linkConfig !== null ? (<SessionStripButton
              data-testid={testidPrefix + "-link"}
              icon={"Link"}
              aria-label={uiMessage("inspector.text.link")}
              title={
                linkConfig.disabledReason ?? (linkConfig.editable ? (linkConfig.href !== undefined ? (uiMessage("inspector.text.editTheLink", { url: String(linkConfig.href) })) : (uiMessage("inspector.text.setTheLink"))) : (linkConfig.href !== undefined ? (uiMessage("inspector.text.removeLinkWithUrl", { url: String(linkConfig.href) })) : (uiMessage("inspector.text.linkTheWholeText"))))
              }
              aria-pressed={linkConfig.href !== undefined}
              disabled={linkConfig.disabledReason != null}
              onClick={(): void =>
                linkConfig.editable
                  ? setLinkDraft(linkConfig.href ?? "")
                  : linkConfig.href !== undefined
                    ? linkConfig.onChange(undefined)
                    : setLinkDraft("")
              }
            />) : (renderFormatButton("Link", "Link", props.link)))}
      </SessionStripGroup>
      {(props.list !== undefined || props.align !== undefined) && (<jsxSessionStripText.Fragment>
          {props.compact ? (null) : (<SessionStripDivider />)}
          <SessionStripGroup wrap={true}>
            {/* 列表值为 null 时上层已换成“混合”文案；查表只用字符串键。 */}
            {props.list !== undefined && (<SessionChoicePopup
                key={"li:" + selKey}
                testid={testidPrefix + "-list"}
                title={
                  props.list.disabledReason ?? (uiMessage("inspector.text.list", { style: String(props.list.value === null ? (uiMessage("inspector.text.mixed")) : (SessionStripTextNoneBulletNumberConfig[
                  props.list.value as string
                        ])) }))
                }
                face={
                  props.list.value === "number"
                    ? "ListNumbered"
                    : "ListBullet"
                }
                value={props.list.value}
                options={SessionStripTextItems}
                onChange={props.list.onChange}
                disabled={props.list.disabledReason != null}
              />)}
            {/* 对齐值为 null 时上层已换成“混合”文案；查表只用字符串键。 */}
            {props.align !== undefined && (<SessionChoicePopup
                key={"al:" + selKey}
                testid={testidPrefix + "-align"}
                title={
                  uiMessage("inspector.text.alignment", { alignment: String(props.align.value === null ? (uiMessage("inspector.text.mixed")) : (SessionStripTextStartCenterEndConfig[
                  props.align.value as string
                                    ])) })
                }
                face={
                  textAlignmentIcons[
                    props.align.value ?? "start"
                  ]
                }
                value={props.align.value}
                options={alignOptions}
                onChange={props.align.onChange}
              />)}
          </SessionStripGroup>
        </jsxSessionStripText.Fragment>)}
      {props.extra != null && (<jsxSessionStripText.Fragment>
          {props.compact ? (null) : (<SessionStripDivider />)}
          <reactInspectorArtboardRadius.Fragment key={"x:" + selKey}>
            {props.extra}
          </reactInspectorArtboardRadius.Fragment>
        </jsxSessionStripText.Fragment>)}
      {props.trailing != null && (<jsxSessionStripText.Fragment>
          {props.compact ? (null) : (<SessionStripDivider />)}
          {props.trailing}
        </jsxSessionStripText.Fragment>)}
      {(props.onEdit !== undefined ||
        props.onComment !== null ||
        props.onOpenInspector !== undefined ||
        props.inspectorDisabledReason !== undefined) && (<jsxSessionStripText.Fragment>
          {props.compact ? (null) : (<SessionStripDivider />)}
          <SelectionSessionActions
            lead={
              props.onEdit !== undefined ? (
                <SessionStripButton
                  data-testid={testidPrefix + "-edit"}
                  icon={"Edit"}
                  title={uiMessage("inspector.text.editTheText")}
                  aria-label={uiMessage("inspector.text.editText")}
                  onClick={props.onEdit}
                />
              ) : undefined
            }
            onComment={props.onComment}
            onOpenInspector={props.onOpenInspector}
            disabledReason={props.inspectorDisabledReason}
            testids={props.tailTestids}
          />
        </jsxSessionStripText.Fragment>)}
    </jsxSessionStripText.Fragment>
  );
}
export {
  jsxSessionStripText,
  normalizeSessionLink,
  SessionLinkInput,
  SessionStripTextClassNames,
  SessionStripTextItems,
  SessionStripTextNoneBulletNumberConfig,
  SessionStripTextStartCenterEndConfig,
  textAlignmentIcons,
  TextSessionStrip,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行；并读取 TextAlignLeftValue、TextAlignCenterValue 等）
export function installEditorSessionStripText(): () => void {
  return () => {
    jsxSessionStripText = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
    textAlignmentIcons = {
      start: TextAlignLeftValue,
      center: TextAlignCenterValue,
      end: TextAlignRightValue,
      justify: TextAlignJustifyValue,
    };
  };
}
