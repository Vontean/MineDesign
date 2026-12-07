import { useUiLocale } from '../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** 画布批注（便签、标题、图形、图片与视频）的快捷操作条。 */
import { annotationColor } from "../canvas/annotation-shape-style";
import { SegmentedControl } from "@minedesign/cds/components/selection-points";
import { keyboardShortcutLabel } from "../editor/keyboard/shortcuts";
import { MediaPlaybackControlsQuerySelector, VideoPlayControl } from "../editor/media/playback-controls";
import { VideoMp4VideoWebmVideoQuicktimeMovValue } from "../editor/media/video-upload";
import { getNoteFormattingState, noteFormattingRefusal, NotesFormattingGetSelection, toggleNoteFormatting, toggleNoteList, type NoteFormattingRefusalInput } from "../editor/notes/formatting";
import { NotesLinkEditingHandler, resolveAnnotationTextColor } from "../editor/notes/link-editing";
import { NumericInput } from "../editor/properties/numeric-input";
import { PropertyOptionIcon } from "../editor/properties/tool-options";
import { CropValue } from "../editor/properties/tooltip";
import { SessionActionsPopover, SessionChoicePopup, SessionTypographyPopup } from "../editor/session-strip/popups";
import { SessionStripButton, SessionStripDivider, SessionStripGroup } from "../editor/session-strip/session-strip";
import { SessionArtboardStateEscape } from "../editor/session/artboard-state";
import { annotationTextStyle, minAnnotationFontSize as minNoteFontSize, maxAnnotationFontSize as maxNoteFontSize, PlatformFileContentGrayRedOrangeValues, PlatformFileContentGrayRedOrangeValuesAlias, PlatformFileContentSMLConfig } from "../platform/file-content";
import { ImageQuickPanel } from "./quick-panel-bindings";
import * as react_RB from "react";
import * as react_Nse from "react";
import * as jsx_Eo from "react/jsx-runtime";

/** 批注文字样式。 */
export interface AnnotationTextStyle {
  size: number;
  kind: "note" | "title1";
  bold: boolean;
  italic: boolean;
  color: string;
  fill: string;
}

/** 快捷操作需要读取的批注字段。 */
export interface QuickActionAnnotation {
  id: string;
  kind: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
  src?: string;
  video?: unknown;
  css?: Record<string, string | undefined>;
  spec?: unknown;
}

/** 一次文字样式修改。 */
export interface AnnotationRestyle {
  kind?: "note" | "title1";
  size?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fill?: string;
}

export interface NoteFontSizePreset {
  readonly label: string;
  px: number;
}

interface NoteQuickActionsProps {
  spec: QuickActionAnnotation;
  onRestyle(style: AnnotationRestyle): void;
  onDelete(): void;
  onComment?(anchor: Element): void;
}

interface EditingNoteQuickActionsProps {
  spec: QuickActionAnnotation;
  onRestyle(style: AnnotationRestyle): void;
  onComment?(anchor: Element): void;
}

interface CanvasObjectQuickActionsProps {
  spec: QuickActionAnnotation;
  onRecolor(color: string): void;
  onDelete(): void;
  onComment?(anchor: Element): void;
  cropping?: boolean;
  onCrop?(): void;
  cropReason?: string;
  clip?: {
    src?: string;
    onCss(edits: Array<{ prop: string; value: string | null }>, isLive?: boolean): void;
    onReplace(file: File): void;
    onOpenProps?(): void;
  };
}

var noteFontSizePresets: NoteFontSizePreset[];
/** 便签编辑时显示粗体与斜体按钮，并随选区刷新状态。 */
function TextSelectionCount({
  base: base,
  words: words,
  chords = false,
  testid: testid,
}: {
  base: AnnotationTextStyle;
  words?: NoteFormattingRefusalInput;
  chords?: boolean;
  testid?: string;
}) {
  useUiLocale();
  let [, setSelectionTick] = (0, react_Nse.useState)(0);
  (0, react_Nse.useEffect)(() => {
    let refreshSelection = () =>
      setSelectionTick((tick) => tick + 1);
    document.addEventListener("selectionchange", refreshSelection);
    document.addEventListener("keyup", refreshSelection);
    return () => {
      document.removeEventListener("selectionchange", refreshSelection);
      document.removeEventListener("keyup", refreshSelection);
    };
  }, []);
  let formattingState = getNoteFormattingState(document, base),
    renderFormatButton = (
      format: string,
      label: string,
      iconName: string,
      shortcutKey: string,
      isActive: boolean,
    ) => {
      let formattingRefusal = noteFormattingRefusal(
        format,
        base,
        document,
        words,
      );
      return (
        <SessionStripButton
          data-testid={
            testid === undefined ? undefined : testid + "-" + format
          }
          title={
            (formattingRefusal) || (chords ? ((((label) + (" (")) + (keyboardShortcutLabel(shortcutKey))) + (")")) : (label))
          }
          aria-label={label}
          aria-pressed={formattingRefusal === "" && isActive}
          disabled={formattingRefusal !== ""}
          icon={iconName}
          onPointerDown={(event: React.PointerEvent): void => event.preventDefault()}
          onClick={() => {
            toggleNoteFormatting(format, base);
            setSelectionTick((tick) => tick + 1);
          }}
        />
      );
    };
  return (
    <SessionStripGroup>
      {renderFormatButton("bold", uiMessage("inspector.annotationQuickActions.bold"), "TextBold", "B", formattingState.allBold)}
      {renderFormatButton("italic", uiMessage("inspector.annotationQuickActions.italic"), "TextItalics", "I", formattingState.allItalic)}
    </SessionStripGroup>
  );
}
/** 便签的样式、字号与墨色快捷操作。 */
function NoteTypographyQuickActions({
  spec: spec,
  onRestyle: onRestyle,
  typing = false,
}: {
  spec: QuickActionAnnotation;
  onRestyle(style: AnnotationRestyle): void;
  typing?: boolean;
}) {
  useUiLocale();
  let textStyle: AnnotationTextStyle = annotationTextStyle(spec),
    inkSwatches = [
      "default",
      ...PlatformFileContentGrayRedOrangeValues,
    ].map(
      (inkName) => ({
        name: inkName,
        color: resolveAnnotationTextColor(textStyle.kind, inkName),
        get label() { return inkName === "default" ? (uiMessage("inspector.annotationQuickActions.defaultInk")) : (inkName[0].toUpperCase() + inkName.slice(1)); },
      }),
    ),
    sizePreset = noteFontSizePresets.find(
      (preset: NoteFontSizePreset): boolean => preset.px === textStyle.size,
    );
  return (
    <SessionStripGroup wrap={true}>
      <SessionTypographyPopup
        testid={"mega-note-style"}
        value={sizePreset ? String(sizePreset.px) : null}
        chipText={sizePreset?.label ?? String(textStyle.size)}
        systemHeader={
          <div className={"mb-2"} data-testid={"mega-note-kind"}>
            <SegmentedControl
              aria-label={uiMessage("inspector.annotationQuickActions.noteStyle")}
              fullWidth={true}
              value={textStyle.kind}
              onChange={(noteKind: string): void =>
                onRestyle({
                  kind: noteKind as "note" | "title1",
                })
              }
              segments={["note", "title1"].map(
                (noteKind) => ({
                  value: noteKind,
                  get label() { return noteKind === "note" ? ("Sticky") : (uiMessage("inspector.annotationQuickActions.title")); },
                  disabled: typing && noteKind !== textStyle.kind,
                  disabledReason: "Finish typing to change the note's kind",
                }),
              )}
            />
          </div>
        }
        options={noteFontSizePresets.map(
          (preset: NoteFontSizePreset) => ({
            value: String(preset.px),
            text: preset.label,
            label: (
              <span
                style={{
                  fontSize: Math.min(22, Math.max(12, preset.px / 2.5)),
                  fontWeight: textStyle.kind === "title1" ? 700 : undefined,
                }}
              >
                {preset.label}
              </span>
            ),
            get hint() { return (String(preset.px)) + ("px"); },
          }),
        )}
        onChange={(sizeText: string): void =>
          onRestyle({
            size: Number(sizeText),
          })
        }
        custom={{
          body: (
            <NumericInput
              aria-label={uiMessage("inspector.annotationQuickActions.size")}
              unit={"px"}
              title={
                typing ? ("Finish typing to set a custom size") : ("Size (px)")
              }
              disabled={typing}
              value={textStyle.size}
              min={minNoteFontSize}
              max={maxNoteFontSize}
              onValue={(customSize: number | undefined): void => {
                customSize !== undefined &&
                  onRestyle({
                    size: customSize,
                  });
              }}
            />
          ),
        }}
      />
      {spec.spec === undefined && (
        <SessionActionsPopover
          testid={"mega-note-color"}
          title={uiMessage("inspector.annotationQuickActions.ink")}
          paint={resolveAnnotationTextColor(
            textStyle.kind,
            textStyle.color,
          )}
          swatches={inkSwatches}
          value={textStyle.color}
          onSwatch={(inkName: string): void =>
            onRestyle({
              color: inkName,
            })
          }
          editsAreUndoSteps={!typing}
        />
      )}
    </SessionStripGroup>
  );
}
/** 便签底色快捷操作；设计备注没有底色。 */
function NoteFillQuickActions({
  spec: spec,
  onRestyle: onRestyle,
  typing = false,
}: {
  spec: QuickActionAnnotation;
  onRestyle(style: AnnotationRestyle): void;
  typing?: boolean;
}) {
  useUiLocale();
  let textStyle: AnnotationTextStyle = annotationTextStyle(spec);
  if (textStyle.kind !== "note" || spec.spec !== undefined) return null;
  let fillSwatches = [
    "default",
    ...PlatformFileContentGrayRedOrangeValuesAlias,
  ].map(
    (fillName) => ({
      name: fillName,
      color: NotesLinkEditingHandler(fillName),
      get label() { return fillName === "default" ? (uiMessage("inspector.annotationQuickActions.defaultYellow")) : (fillName[0].toUpperCase() + fillName.slice(1)); },
    }),
  );
  return (
    <jsx_Eo.Fragment>
      <SessionStripDivider />
      <SessionStripGroup>
        <SessionActionsPopover
          testid={"mega-note-fill"}
          title={uiMessage("inspector.annotationQuickActions.fill")}
          paint={NotesLinkEditingHandler(textStyle.fill)}
          swatches={fillSwatches}
          value={textStyle.fill}
          onSwatch={(fillName: string): void =>
            onRestyle({
              fill: fillName,
            })
          }
          editsAreUndoSteps={!typing}
        />
      </SessionStripGroup>
    </jsx_Eo.Fragment>
  );
}
/** 选中便签或标题时显示的快捷操作条。 */
function NoteQuickActions({
  spec: spec,
  onRestyle: onRestyle,
  onDelete: onDelete,
  onComment: onComment,
}: NoteQuickActionsProps) {
  useUiLocale();
  let textStyle: AnnotationTextStyle = annotationTextStyle(spec),
    isDesignNote = spec.spec !== undefined,
    isCoarsePointer =
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches;
  if (isDesignNote) {
    if (onComment == null && !isCoarsePointer) return null;
    return (
      <jsx_Eo.Fragment>
        {onComment != null && (
          <SessionStripGroup>
            <SessionStripButton
              data-testid={"mega-note-comment"}
              icon={"ChatAdd"}
              title={uiMessage("inspector.annotationQuickActions.commentOnThisNote")}
              aria-label={uiMessage("inspector.annotationQuickActions.comment")}
              onClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                onComment(event.currentTarget)
              }
            />
          </SessionStripGroup>
        )}
        {isCoarsePointer && (
          <jsx_Eo.Fragment>
            {onComment != null && <SessionStripDivider />}
            <SessionStripGroup>
              <SessionStripButton
                data-testid={"mega-note-delete"}
                title={uiMessage("inspector.annotationQuickActions.deleteNoteUndoRestoresIt")}
                aria-label={uiMessage("inspector.annotationQuickActions.delete")}
                icon={"Trash"}
                onClick={onDelete}
              />
            </SessionStripGroup>
          </jsx_Eo.Fragment>
        )}
      </jsx_Eo.Fragment>
    );
  }
  return (
    <jsx_Eo.Fragment>
      <NoteTypographyQuickActions spec={spec} onRestyle={onRestyle} />
      <SessionStripGroup>
        <SessionStripButton
          data-testid={"mega-note-bold"}
          title={uiMessage("inspector.annotationQuickActions.bold")}
          aria-label={uiMessage("inspector.annotationQuickActions.bold")}
          aria-pressed={textStyle.bold}
          icon={"TextBold"}
          onClick={() =>
            onRestyle({
              bold: !textStyle.bold,
            })
          }
        />
        <SessionStripButton
          data-testid={"mega-note-italic"}
          title={uiMessage("inspector.annotationQuickActions.italic")}
          aria-label={uiMessage("inspector.annotationQuickActions.italic")}
          aria-pressed={textStyle.italic}
          icon={"TextItalics"}
          onClick={() =>
            onRestyle({
              italic: !textStyle.italic,
            })
          }
        />
      </SessionStripGroup>
      <NoteFillQuickActions spec={spec} onRestyle={onRestyle} />
      {onComment != null && (<jsx_Eo.Fragment>
          <SessionStripDivider />
          <SessionStripGroup>
            <SessionStripButton
              data-testid={"mega-note-comment"}
              icon={"ChatAdd"}
              title={uiMessage("inspector.annotationQuickActions.commentOnThisNote")}
              aria-label={uiMessage("inspector.annotationQuickActions.comment")}
              onClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                onComment(event.currentTarget)
              }
            />
          </SessionStripGroup>
        </jsx_Eo.Fragment>)}
      {isCoarsePointer && (<jsx_Eo.Fragment>
          <SessionStripDivider />
          <SessionStripGroup>
            <SessionStripButton
              data-testid={"mega-note-delete"}
              title={uiMessage("inspector.annotationQuickActions.deleteNoteUndoRestoresIt")}
              aria-label={uiMessage("inspector.annotationQuickActions.delete")}
              icon={"Trash"}
              onClick={onDelete}
            />
          </SessionStripGroup>
        </jsx_Eo.Fragment>)}
    </jsx_Eo.Fragment>
  );
}
/** 正在编辑文字时显示的便签快捷操作条。 */
function EditingNoteQuickActions({
  spec: spec,
  onRestyle: onRestyle,
  onComment: onComment,
}: EditingNoteQuickActionsProps) {
  useUiLocale();
  if (spec.spec !== undefined) return null;
  let textStyle: AnnotationTextStyle = annotationTextStyle(spec),
    [, setSelectionTick] = (0, react_RB.useState)(0);
  (0, react_RB.useEffect)(() => {
    let refreshSelection = () =>
      setSelectionTick((tick) => tick + 1);
    document.addEventListener("selectionchange", refreshSelection);
    document.addEventListener("keyup", refreshSelection);
    return () => {
      document.removeEventListener("selectionchange", refreshSelection);
      document.removeEventListener("keyup", refreshSelection);
    };
  }, []);
  let formattingState = getNoteFormattingState(document, textStyle),
    withRefresh =
      (action: () => void): (() => void) =>
      () => {
        action();
        setSelectionTick((tick) => tick + 1);
      },
    listKind = formattingState.ol ? "number" : formattingState.ul ? "bullet" : "none";
  return (
    <span
      data-note-typing-strip={""}
      style={{
        display: "contents",
      }}
      onKeyDown={(event) => {
        event.key === "Escape" &&
          (event.preventDefault(),
          NotesFormattingGetSelection());
      }}
    >
      <NoteTypographyQuickActions
        spec={spec}
        onRestyle={onRestyle}
        typing={true}
      />
      <TextSelectionCount base={textStyle} testid={"mega-note-sel"} />
      <SessionStripDivider />
      <SessionStripGroup>
        <SessionChoicePopup
          testid={"mega-note-list"}
          title={
            uiMessage("inspector.annotationQuickActions.list", { listKind: String(listKind === "none" ? (uiMessage("inspector.annotationQuickActions.none")) : (listKind === "bullet" ? (uiMessage("inspector.annotationQuickActions.bulletedList")) : (uiMessage("inspector.annotationQuickActions.numberedList")))) })
          }
          face={listKind === "number" ? "ListNumbered" : "ListBullet"}
          value={listKind}
          options={[
            {
              value: "none",
              get label() { return uiMessage("inspector.annotationQuickActions.none"); },
              icon: "Prohibit",
            },
            {
              value: "bullet",
              get label() { return uiMessage("inspector.annotationQuickActions.bulletedList"); },
              icon: "ListBullet",
            },
            {
              value: "number",
              get label() { return uiMessage("inspector.annotationQuickActions.numberedList"); },
              icon: "ListNumbered",
            },
          ]}
          onChange={(listChoice: string): void =>
            withRefresh(() => {
              listChoice === "none"
                ? formattingState.ul
                  ? toggleNoteList("ul")
                  : formattingState.ol && toggleNoteList("ol")
                : toggleNoteList(
                    listChoice === "bullet" ? "ul" : "ol",
                  );
            })()
          }
        />
      </SessionStripGroup>
      <NoteFillQuickActions spec={spec} onRestyle={onRestyle} typing={true} />
      {onComment != null && (<jsx_Eo.Fragment>
          <SessionStripDivider />
          <SessionStripGroup>
            <SessionStripButton
              data-testid={"mega-note-comment"}
              icon={"ChatAdd"}
              title={uiMessage("inspector.annotationQuickActions.commentOnThisNote")}
              aria-label={uiMessage("inspector.annotationQuickActions.comment")}
              onPointerDown={(event: React.PointerEvent): void =>
                event.preventDefault()
              }
              onClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                onComment(event.currentTarget)
              }
            />
          </SessionStripGroup>
        </jsx_Eo.Fragment>)}
    </span>
  );
}
/** 选中形状、图片或视频时显示的快捷操作条。 */
function CanvasObjectQuickActions({
  spec: spec,
  onRecolor: onRecolor,
  onDelete: onDelete,
  onComment: onComment,
  cropping = false,
  onCrop: onCrop,
  cropReason: cropReason,
  clip: clip,
}: CanvasObjectQuickActionsProps) {
  useUiLocale();
  let clipCssRef = react_RB.useRef<Array<{ prop: string; value: string | null }>>([]);
  if (
    spec.kind === "image" &&
    spec.video !== undefined &&
    clip !== undefined
  ) {
    let clipCssIo = {
        get: (prop: string): string | undefined => spec.css?.[prop],
        set: (cssEntries: Array<[string, string | null | undefined]>, isLive?: boolean): void => {
          clipCssRef.current = cssEntries.map(
            ([propName, cssValue]: [string, string | null | undefined]) => ({
              prop: propName,
              value: cssValue ?? null,
            }),
          );
          clip.onCss(clipCssRef.current, isLive);
        },
        settle: () => clip.onCss(clipCssRef.current, false),
      },
      pickReplacementFile = (): void => {
        let fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept =
          VideoMp4VideoWebmVideoQuicktimeMovValue + ",image/*";
        fileInput.hidden = true;
        document.body.appendChild(fileInput);
        fileInput.addEventListener("cancel", () => fileInput.remove());
        fileInput.onchange = () => {
          let pickedFile = fileInput.files?.[0];
          fileInput.remove();
          pickedFile && clip.onReplace(pickedFile);
        };
        fileInput.click();
      };
    return (
      <jsx_Eo.Fragment>
        <SessionStripGroup>
          <VideoPlayControl
            find={() =>
              document.querySelector(
                SessionArtboardStateEscape(spec.id),
              )
            }
            whyAbsent={() =>
              MediaPlaybackControlsQuerySelector(spec.id)
            }
          />
        </SessionStripGroup>
        <ImageQuickPanel
          io={clipCssIo}
          src={clip.src}
          ownAsset={true}
          onReplace={pickReplacementFile}
          replaceTitle={"Replace video"}
          onCrop={onCrop}
          cropping={cropping}
          cropReason={cropReason}
          noun={"video"}
        />
        <SessionStripDivider />
        <SessionStripGroup>
          {onComment != null && (<SessionStripButton
              data-testid={"mega-note-comment"}
              icon={"ChatAdd"}
              title={uiMessage("inspector.annotationQuickActions.commentOnThisVideo")}
              aria-label={uiMessage("inspector.annotationQuickActions.comment")}
              onClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                onComment(event.currentTarget)
              }
            />)}
          {clip.onOpenProps && (<SessionStripButton
              data-testid={"mega-note-props"}
              icon={"DotsVertical"}
              title={uiMessage("inspector.annotationQuickActions.openThePropertiesPanel")}
              aria-label={uiMessage("inspector.annotationQuickActions.properties")}
              onClick={clip.onOpenProps}
            />)}
        </SessionStripGroup>
        {typeof window !== "undefined" &&
          window.matchMedia("(pointer: coarse)").matches && (<jsx_Eo.Fragment>
              <SessionStripDivider />
              <SessionStripGroup>
                <SessionStripButton
                  data-testid={"mega-note-delete"}
                  title={uiMessage("inspector.annotationQuickActions.deleteVideoUndoRestoresIt")}
                  aria-label={uiMessage("inspector.annotationQuickActions.delete")}
                  icon={"Trash"}
                  onClick={onDelete}
                />
              </SessionStripGroup>
            </jsx_Eo.Fragment>)}
      </jsx_Eo.Fragment>
    );
  }
  let usesStroke = spec.kind !== "rect" && spec.kind !== "oval",
    isImage = spec.kind === "image",
    colorName = spec.color ?? "default",
    customPaint = usesStroke
      ? spec.css?.stroke
      : (spec.css?.background ?? spec.css?.["background-color"]),
    colorSwatches = [
      "default",
      ...PlatformFileContentGrayRedOrangeValues,
    ].map(
      (swatchName) => ({
        name: swatchName,
        color: annotationColor(spec.kind, swatchName),
        get label() { return swatchName === "default" ? (uiMessage("inspector.annotationQuickActions.defaultGray")) : (swatchName[0].toUpperCase() + swatchName.slice(1)); },
      }),
    ),
    isCoarsePointer =
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches;
  return (
    <jsx_Eo.Fragment>
      {!isImage && (<SessionStripGroup>
          <SessionActionsPopover
            testid={"mega-shape-color"}
            title={usesStroke ? (uiMessage("inspector.annotationQuickActions.stroke")) : (uiMessage("inspector.annotationQuickActions.fill"))}
            paint={customPaint ?? annotationColor(spec.kind, colorName)}
            swatches={colorSwatches}
            value={customPaint !== undefined ? null : colorName}
            onSwatch={(swatchName: string): void =>
              onRecolor(swatchName === "default" ? "default" : swatchName)
            }
            editsAreUndoSteps={true}
          />
        </SessionStripGroup>)}
      {isImage && onCrop && (<SessionStripGroup>
          <SessionStripButton
            data-testid={"mega-picture-crop"}
            data-media-crop-keep={""}
            icon={<PropertyOptionIcon icon={CropValue} />}
            title={
              cropReason ?? (cropping ? (uiMessage("inspector.annotationQuickActions.doneCroppingOrPressEnter")) : (uiMessage("inspector.annotationQuickActions.cropOrDoubleClickThe")))
            }
            aria-label={uiMessage("inspector.annotationQuickActions.crop")}
            aria-pressed={cropping}
            onClick={onCrop}
            disabled={cropReason !== undefined}
          />
        </SessionStripGroup>)}
      {onComment != null && (<jsx_Eo.Fragment>
          {(!isImage || onCrop) && (<SessionStripDivider />)}
          <SessionStripGroup>
            <SessionStripButton
              data-testid={"mega-note-comment"}
              icon={"ChatAdd"}
              title={
                isImage ? (uiMessage("inspector.annotationQuickActions.commentOnThis", { mediaKind: String(spec.kind === "image" && spec.video !== undefined ? (uiMessage("inspector.annotationQuickActions.video")) : (uiMessage("inspector.annotationQuickActions.picture"))) })) : (uiMessage("inspector.annotationQuickActions.commentOnThisShape"))
              }
              aria-label={uiMessage("inspector.annotationQuickActions.comment")}
              onClick={(event: React.MouseEvent<HTMLButtonElement>): void =>
                onComment(event.currentTarget)
              }
            />
          </SessionStripGroup>
        </jsx_Eo.Fragment>)}
      {isCoarsePointer && (<jsx_Eo.Fragment>
          {(!isImage || onComment != null || onCrop) && (<SessionStripDivider />)}
          <SessionStripGroup>
            <SessionStripButton
              data-testid={"mega-note-delete"}
              title={
                uiMessage("inspector.annotationQuickActions.undoRestoresIt", { action: String(isImage ? (spec.kind === "image" && spec.video !== undefined ? (uiMessage("inspector.annotationQuickActions.deleteVideo")) : (uiMessage("inspector.annotationQuickActions.deletePicture"))) : (uiMessage("inspector.annotationQuickActions.deleteShape"))) })
              }
              aria-label={uiMessage("inspector.annotationQuickActions.delete")}
              icon={"Trash"}
              onClick={onDelete}
            />
          </SessionStripGroup>
        </jsx_Eo.Fragment>)}
    </jsx_Eo.Fragment>
  );
}
export {
  CanvasObjectQuickActions,
  EditingNoteQuickActions,
  jsx_Eo,
  NoteFillQuickActions,
  noteFontSizePresets,
  NoteQuickActions,
  NoteTypographyQuickActions,
  react_Nse,
  react_RB,
  TextSelectionCount,
};
/** 等平台常量就绪后填入便签字号预设；返回清理函数。 */
// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 uiMessage；并读取 PlatformFileContentSMLConfig）
export function installPropertiesAnnotationQuickActions(): () => void {
  return () => {
    
    
    
    
    
    noteFontSizePresets = [
      {
        get label() { return uiMessage("inspector.annotationQuickActions.small"); },
        px: PlatformFileContentSMLConfig.s,
      },
      {
        get label() { return uiMessage("inspector.annotationQuickActions.medium"); },
        px: PlatformFileContentSMLConfig.m,
      },
      {
        get label() { return uiMessage("inspector.annotationQuickActions.large"); },
        px: PlatformFileContentSMLConfig.l,
      },
      {
        get label() { return uiMessage("inspector.annotationQuickActions.extraLarge"); },
        px: PlatformFileContentSMLConfig.xl,
      },
      {
        get label() { return uiMessage("inspector.annotationQuickActions.huge"); },
        px: PlatformFileContentSMLConfig.xxl,
      },
    ];
  };
}
