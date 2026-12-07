import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import type * as React from "react";
import { uploadDesignFile } from "../../canvas/working-state";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { TextInput } from "@minedesign/cds/components/text-input";
import { PopoverPopoverRootTriggerPopupConfig } from "@minedesign/cds/popover/popover";
import { cn } from "@minedesign/cds/theme/class-names";
import { choosePopoverPlacement } from "../chrome/focus";
import { undoStepOverlayProps } from "../chrome/overlay-state";
import { editorThemeTokens } from "../chrome/theme";
import { useToast } from "../chrome/toast";
import { PropertyColorWell, PropertyPickerButton } from "./primitives";
import { PropertyRow } from "./row";
import { AssetPickerContext } from "./token-color-picker";
import { projectFilesystem, resolveProjectAssetUrl, trackEmbeddedWrite } from "../../platform/file-content";
import { blobAssetPathPattern } from "../../platform/image-upload";
import * as reactPropertiesAssetPicker from "react";
import * as reactForPropertyAssetPopup from "react";
import * as jsxPropertiesAssetPicker from "react/jsx-runtime";
import * as jsxForImageAssetPicker from "react/jsx-runtime";
import * as reactPropertiesTokenColorPicker from "react";
import * as reactForAssetPickerContext from "react";

const W155remValue = "w-[15.5rem]";
const W64Value = "w-64";
const PropertiesAssetPickerWebpAvifPattern = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
const PropertiesAssetPickerPattern = /^-?[\d.]+(%|[a-z]+)?$/i;
const PropertiesAssetPickerAZAZPattern = /^(#[0-9a-f]{3,8}|[a-z-]+|[a-z-]+\((?:[^()]|\([^()]*\))*\))$/i;

interface AssetPickerContextValue {
  projectPath: string;
}

interface ProjectFile {
  name: string;
  isFile: boolean;
}

function useAssetPickerContext(): AssetPickerContextValue {
  return (0, reactForAssetPickerContext.useContext)(
    AssetPickerContext,
  ) as AssetPickerContextValue;
}
function useProjectFiles(projectPath: string, directory = ""): { files: ProjectFile[]; loading: boolean } {
  let [value, setFiles] = (0, reactPropertiesAssetPicker.useState)([] as ProjectFile[]),
    [isLoading, setIsLoading] = (0, reactPropertiesAssetPicker.useState)(
      true,
    );
  (0, reactPropertiesAssetPicker.useEffect)(() => {
    let flag = true;
    projectFilesystem
      .readdir(directory)
      .then((entries: unknown) => {
        flag && setFiles(entries as ProjectFile[]);
      })
      .catch(() => {})
      .finally(() => {
        flag && setIsLoading(false);
      });
    return () => {
      flag = false;
    };
  }, [directory]);
  return {
    files: value,
    loading: isLoading,
  };
}
interface AssetPopupChangeDetails {
  reason: string;
  event: Event;
  cancel(): void;
}

interface PopoverPlacement {
  side: "top" | "bottom" | "left" | "right";
  maxHeight?: number;
}

export interface PropertyAssetPopupProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  trigger: React.ReactElement;
  title: React.ReactNode;
  removeLabel?: string;
  onRemove?: () => void;
  removeDisabled?: boolean;
  header?: React.ReactNode;
  planHeight?: number;
  editsAreUndoSteps?: boolean;
  children?: React.ReactNode;
  "data-testid"?: string;
}

function PropertyAssetPopup({
  open: open,
  onOpenChange: onOpenChange,
  trigger: trigger,
  title: title,
  removeLabel: removeLabel,
  onRemove: onRemove,
  removeDisabled: removeDisabled,
  header: header,
  planHeight: planHeight,
  editsAreUndoSteps = false,
  children: children,
  "data-testid": dataTestid,
}: PropertyAssetPopupProps): React.ReactNode {
  useUiLocale();
  let contentRef = (0, reactForPropertyAssetPopup.useRef)(null) as React.MutableRefObject<HTMLDivElement | null>,
    anchorRef = (0, reactForPropertyAssetPopup.useRef)(null) as React.MutableRefObject<HTMLSpanElement | null>,
    [placement, setPlacement] = (0, reactForPropertyAssetPopup.useState)({
      side: "bottom",
      maxHeight: undefined,
    }) as [PopoverPlacement, React.Dispatch<React.SetStateAction<PopoverPlacement>>];
  (0, reactForPropertyAssetPopup.useLayoutEffect)((): void => {
    open &&
      setPlacement(
        planHeight !== undefined
          ? choosePopoverPlacement(
              anchorRef.current?.firstElementChild,
              planHeight,
            ) as PopoverPlacement
          : {
              side: "bottom",
              maxHeight: undefined,
            },
      );
  }, [open]);
  let activeTextInputRef = (0, reactForPropertyAssetPopup.useRef)(null) as React.MutableRefObject<HTMLInputElement | HTMLTextAreaElement | null>,
    activeInputValueRef = (0, reactForPropertyAssetPopup.useRef)(""),
    swallowEscapeRef = (0, reactForPropertyAssetPopup.useRef)(false);
  return (
    <PopoverPopoverRootTriggerPopupConfig.Root
      open={open}
      modal={true}
      onOpenChange={(nextOpen: boolean, changeDetails: AssetPopupChangeDetails): void => {
        if (!nextOpen && changeDetails.reason === "escape-key") {
          if (changeDetails.event.defaultPrevented) {
            changeDetails.cancel();
            return;
          }
          changeDetails.event.preventDefault();
        }
        onOpenChange(nextOpen);
      }}
    >
      <span ref={anchorRef} className={"contents"}>
        <PopoverPopoverRootTriggerPopupConfig.Trigger
          render={trigger}
        />
      </span>
      <PopoverPopoverRootTriggerPopupConfig.Popup
        padding={"none"}
        side={placement.side}
        style={
          placement.maxHeight !== undefined
            ? {
                maxHeight: placement.maxHeight,
              }
            : undefined
        }
        align={"start"}
        sideOffset={4}
        collisionPadding={8}
        initialFocus={(openReason?: string): boolean | HTMLElement | null => {
          if (openReason === "touch") return true;
          if (editsAreUndoSteps && openReason !== "keyboard")
            // 运行时 Popover 容器是 HTML 元素。
            return (contentRef.current?.closest('[data-cds="Popover"]') as HTMLElement | null) ?? true;
          let firstInput = contentRef.current?.querySelector(
            'input:not([disabled]):not([type="hidden"]):not([aria-hidden="true"])',
          ) as HTMLInputElement | null;
          return firstInput
            ? (setTimeout((): void => {
                firstInput.ownerDocument.activeElement === firstInput &&
                  firstInput.select();
              }, 0),
              firstInput)
            : true;
        }}
        data-testid={dataTestid}
        {...(editsAreUndoSteps ? undoStepOverlayProps : {})}
        className={header !== undefined ? W64Value : W155remValue}
      >
        <div
          ref={contentRef}
          className={cn(
            "flex flex-col pt-md [--pp-label-w:3rem]",
            header !== undefined
              ? "pb-4 [--pp-edge:16px] [--pp-gutter-l:16px] [--pp-gutter-r:16px]"
              : "pb-lg [--pp-gutter-r:var(--cds-pad-lg)]",
          )}
          onInputCapture={(event: React.FormEvent<HTMLDivElement>): void => {
            (event.target instanceof HTMLInputElement ||
              event.target instanceof HTMLTextAreaElement) &&
              ((activeTextInputRef.current = event.target),
              (activeInputValueRef.current = event.target.value));
          }}
          onBlurCapture={(event: React.FocusEvent<HTMLDivElement>): void => {
            activeTextInputRef.current === event.target && (activeTextInputRef.current = null);
          }}
          onKeyDownCapture={(event: React.KeyboardEvent<HTMLDivElement>): void => {
            swallowEscapeRef.current = false;
            let textField: HTMLInputElement | HTMLTextAreaElement | null =
              (event.target instanceof HTMLInputElement ||
                event.target instanceof HTMLTextAreaElement) &&
              contentRef.current?.contains(event.target)
                ? event.target
                : null;
            if (!textField) return;
            let isInputUnchanged: boolean =
              activeTextInputRef.current === textField && textField.value === activeInputValueRef.current;
            if (
              event.key === "Escape" &&
              textField.hasAttribute("data-kit-search") &&
              textField.value !== ""
            ) {
              swallowEscapeRef.current = true;
              return;
            }
            event.key === "Escape"
              ? ((swallowEscapeRef.current = isInputUnchanged),
                (activeTextInputRef.current = null),
                isInputUnchanged
                  ? setTimeout((): void => {
                      textField.isConnected &&
                        (textField.focus(),
                        textField instanceof HTMLInputElement &&
                          textField.select());
                    }, 0)
                  : document.querySelector(
                      "[data-mc-popover]",
                    ) === null && onOpenChange(false))
              : event.key === "Enter" && (activeTextInputRef.current = null);
          }}
          onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>): void => {
            event.key === "Escape" &&
              swallowEscapeRef.current &&
              ((swallowEscapeRef.current = false), event.stopPropagation());
          }}
        >
          <div
            className={cn(
              "flex items-center gap-xs pr-md",
              header !== undefined ? "pb-1 pl-md" : "pb-xs pl-lg",
            )}
          >
            {header !== undefined ? (<jsxPropertiesAssetPicker.Fragment>
                <PopoverPopoverRootTriggerPopupConfig.Title
                  className={"sr-only"}
                >
                  {title}
                </PopoverPopoverRootTriggerPopupConfig.Title>
                <div className={"min-w-0 flex-1"}>{header}</div>
              </jsxPropertiesAssetPicker.Fragment>) : (<PopoverPopoverRootTriggerPopupConfig.Title
                className={
                  "min-w-0 flex-1 truncate text-body-semibold text-primary"
                }
              >
                {title}
              </PopoverPopoverRootTriggerPopupConfig.Title>)}
            {onRemove !== undefined ? (<Button
                variant={"ghost"}
                size={"sm"}
                iconOnly={true}
                icon={"Trash"}
                aria-label={removeLabel ?? (uiMessage("inspector.assetPicker.remove"))}
                disabled={removeDisabled}
                onClick={(): void => {
                  onRemove();
                  onOpenChange(false);
                }}
              />) : (null)}
            <PopoverPopoverRootTriggerPopupConfig.Close
              render={
                <Button
                  variant={"ghost"}
                  size={"sm"}
                  iconOnly={true}
                  icon={"X"}
                  aria-label={uiMessage("inspector.assetPicker.close")}
                />
              }
            />
          </div>
          {children}
        </div>
      </PopoverPopoverRootTriggerPopupConfig.Popup>
    </PopoverPopoverRootTriggerPopupConfig.Root>
  );
}
interface PropertyPopupFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: React.ReactNode;
}

function PropertyPopupField({
  label: label,
  className: className,
  children: children,
  ...props
}: PropertyPopupFieldProps) {
  useUiLocale();
  return (
    <div
      className={cn(
        "flex flex-col gap-xs pt-xs pl-[var(--pp-edge,var(--cds-pad-lg))] pr-[var(--pp-gutter-r,var(--cds-pad-lg))]",
        className,
      )}
      {...props}
    >
      {label !== undefined && (<span className={"text-footnote text-muted select-none"}>
          {label}
        </span>)}
      {children}
    </div>
  );
}
/** 把作品内相对路径、blob 或远程地址解析成预览 URL；空值为 null。 */
function resolveAssetPreviewUrl(projectPath: string, source?: string | null): string | null {
  let value = (source ?? "").trim();
  return value
    ? /^(https?:|data:|blob:)/i.test(value) ||
      blobAssetPathPattern.test(value)
      ? value
      : resolveProjectAssetUrl(projectPath, value.replace(/^\.\//, ""))
    : null;
}
/** 转义 CSS url() 中的引号、括号与空白。 */
function escapeCssUrl(url: string) {
  return url.replace(
    /["'()\\\s]/g,
    (character) =>
      "%" + character.charCodeAt(0).toString(16).padStart(2, "0"),
  );
}
function AssetColorWell({ src: src }: { src?: string | null }): React.ReactNode {
  useUiLocale();
  let { projectPath: projectPath } = useAssetPickerContext(),
    previewUrl = resolveAssetPreviewUrl(projectPath, src);
  return (
    <PropertyColorWell
      background={
        previewUrl
          ? `url("${escapeCssUrl(previewUrl)}") center / cover no-repeat`
          : undefined
      }
    />
  );
}
export interface ImageAssetPickerProps {
  value?: string | null;
  onChange(value: string | null): void;
  disabled?: boolean;
  previewSize?: string;
  onPickFile?: (file: File) => void;
  uploadOnlyReason?: string;
}

function ImageAssetPicker({
  value: value,
  onChange: onChange,
  disabled: disabled,
  previewSize: previewSize,
  onPickFile: onPickFile,
  uploadOnlyReason: uploadOnlyReason,
}: ImageAssetPickerProps): React.ReactNode {
  useUiLocale();
  let { projectPath: projectPath } = useAssetPickerContext(),
    { files: projectFiles } = useProjectFiles(projectPath),
    { showToast: showToast } = useToast() as { showToast(message: string, tone?: "error" | "info"): void },
    [draftSource, setDraftSource] = (0,
    reactPropertiesTokenColorPicker.useState)(value ?? "") as [
      string,
      React.Dispatch<React.SetStateAction<string>>,
    ],
    isEditingRef = (0, reactPropertiesTokenColorPicker.useRef)(
      false,
    ),
    shouldRevertRef = (0, reactPropertiesTokenColorPicker.useRef)(
      false,
    );
  !isEditingRef.current && (value ?? "") !== draftSource && setDraftSource(value ?? "");
  let fileInputRef = (0, reactPropertiesTokenColorPicker.useRef)(
      null,
    ) as React.MutableRefObject<HTMLInputElement | null>,
    imageFiles: ProjectFile[] = (projectFiles ?? []).filter(
      (file) =>
        file.isFile && PropertiesAssetPickerWebpAvifPattern.test(file.name),
    ),
    callback = async (imageFile: File): Promise<boolean> => {
      try {
        let { src: uploadedSrc } = await uploadDesignFile(
          projectPath,
          null,
          imageFile,
        ) as { src: string };
        onChange(uploadedSrc);
        return true;
      } catch (error: unknown) {
        console.error("[dc-editor] image upload failed:", error);
        showToast(uiMessage("inspector.assetPicker.couldNotUploadTheImage"), "error");
        return false;
      }
    },
    previewUrl = resolveAssetPreviewUrl(projectPath, value),
    checkerboardBackground = `repeating-conic-gradient(${editorThemeTokens.bg.muted} 0% 25%, ${editorThemeTokens.bg.elevated} 0% 50%) 0 / 8px 8px`;
  return (
    <jsxForImageAssetPicker.Fragment>
      {previewSize && (<PropertyRow className={"my-[3px]"}>
          <div
            data-testid={"dc-image-preview"}
            className={"h-24 min-w-0 flex-1 rounded-md shadow-card-ring"}
            style={{
              background: previewUrl
                ? `url("${escapeCssUrl(previewUrl)}") center / ${previewSize} no-repeat, ${checkerboardBackground}`
                : checkerboardBackground,
            }}
          />
        </PropertyRow>)}
      <PropertyRow label={uiMessage("inspector.assetPicker.source")} title={uploadOnlyReason}>
        <TextInput
          fullWidth={true}
          value={draftSource}
          placeholder={uiMessage("inspector.assetPicker.httpsOrFilePng")}
          aria-label={uiMessage("inspector.assetPicker.imageSource")}
          inputMode={"url"}
          disabled={disabled || uploadOnlyReason !== undefined}
          onFocus={(event: React.FocusEvent<HTMLInputElement>): void => {
            isEditingRef.current = true;
            event.currentTarget.select();
          }}
          onChange={(event: React.ChangeEvent<HTMLInputElement>): void => setDraftSource(event.target.value)}
          onBlur={(): void => {
            isEditingRef.current = false;
            if (shouldRevertRef.current) {
              shouldRevertRef.current = false;
              setDraftSource(value ?? "");
              return;
            }
            let trimmedSource: string = draftSource.trim();
            trimmedSource !== (value ?? "") && onChange(trimmedSource || null);
          }}
          onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>): void => {
            (event.key === "Enter" || event.key === "Escape") &&
              (event.key === "Escape" &&
                ((shouldRevertRef.current = true), setDraftSource(value ?? "")),
              (event.target as HTMLInputElement).blur());
          }}
        />
      </PropertyRow>
      <PropertyRow label={uiMessage("inspector.assetPicker.upload")}>
        <Button
          variant={"secondary"}
          icon={"Upload"}
          className={"min-w-0 flex-1"}
          disabled={disabled}
          onClick={(): void => fileInputRef.current?.click()}
        >
          {uiMessage("inspector.assetPicker.uploadImage")}
        </Button>
        <input
          ref={fileInputRef}
          type={"file"}
          accept={"image/*"}
          style={{
            display: "none",
          }}
          onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
            let pickedFile = event.target.files?.[0];
            pickedFile &&
              (onPickFile
                ? onPickFile(pickedFile)
                : trackEmbeddedWrite(callback(pickedFile)));
            event.target.value = "";
          }}
        />
      </PropertyRow>
      {!previewSize && imageFiles.length > 0 && (<PropertyPopupField label={uiMessage("inspector.assetPicker.projectImages")}>
          <div className={"-mx-1 flex max-h-40 flex-col overflow-y-auto"}>
            {imageFiles.map((file) => {
              let isSelected: boolean = value === `./${file.name}`;
              return (() => {
                const _Component = "button";
                const _props = {
                  type: "button",
                  "aria-pressed": isSelected,
                  className: cn(
                    "flex min-h-control min-w-0 cursor-default items-center gap-sm overflow-hidden rounded-md px-1 text-left text-body text-primary outline-none focus-visible:outline-hidden focus-visible:shadow-focus forced-colors:focus-visible:-outline-offset-2",
                    isSelected
                      ? "bg-fill-ghost-hover"
                      : "bg-transparent hover:bg-fill-ghost-hover",
                  ),
                  disabled: disabled,
                  onClick: (): void => onChange(`./${file.name}`),
                  children: [
                    <AssetColorWell src={file.name} />,
                    <span className={"min-w-0 flex-1 truncate"}>
                      {file.name}
                    </span>,
                    isSelected && (
                      <Icon
                        name={"Check"}
                        size={"sm"}
                        className={"shrink-0 text-secondary"}
                      />
                    ),
                  ],
                } as const;
                const _key = file.name;
                return <_Component key={_key} {..._props} />;
              })();
            })}
          </div>
        </PropertyPopupField>)}
      {!previewSize && imageFiles.length === 0 && (<PropertyPopupField>
          <span className={"text-caption text-muted"}>
            {uploadOnlyReason !== undefined ? (uiMessage("inspector.assetPicker.noImagesInThisProject")) : (uiMessage("inspector.assetPicker.noImagesInThisProject2"))}
          </span>
        </PropertyPopupField>)}
    </jsxForImageAssetPicker.Fragment>
  );
}
export interface PropertyImageRowProps {
  label?: string;
  value?: string | null;
  mixed?: boolean;
  disabled?: boolean;
  onCommit(value: string | null): void;
  onPickFile?: (file: File) => void;
  uploadOnlyReason?: string;
}

function PropertyImageRow({
  label: label,
  value: value,
  mixed: mixed,
  disabled: disabled,
  onCommit: onCommit,
  onPickFile: onPickFile,
  uploadOnlyReason: uploadOnlyReason,
}: PropertyImageRowProps): React.ReactNode {
  useUiLocale();
  let [isOpen, setIsOpen] = (0,
    reactPropertiesTokenColorPicker.useState)(false),
    triggerText = mixed
      ? "Mixed"
      : value?.startsWith("data:") && value.includes("#drop")
        ? "Uploading\u2026"
        : value || uiMessage("inspector.assetPicker.chooseImage");
  return (
    <PropertyAssetPopup
      open={isOpen}
      onOpenChange={setIsOpen}
      title={label}
      removeLabel={"Remove image"}
      removeDisabled={
        disabled || (!value && !mixed) || uploadOnlyReason !== undefined
      }
      onRemove={() => onCommit(null)}
      data-testid={"dc-image-popover"}
      trigger={
        <PropertyPickerButton
          aria-label={uiMessage("inspector.assetPicker.assetValue", { label: String(label), value: String(triggerText) })}
          className={"w-full"}
          disabled={disabled}
          chip={<AssetColorWell src={value} />}
          muted={!value}
        >
          {triggerText}
        </PropertyPickerButton>
      }
    >
      <ImageAssetPicker
        value={value}
        onChange={onCommit}
        disabled={disabled}
        onPickFile={
          onPickFile &&
          ((file: File) => {
            setIsOpen(false);
            onPickFile(file);
          })
        }
        uploadOnlyReason={uploadOnlyReason}
      />
    </PropertyAssetPopup>
  );
}
export {
  AssetColorWell,
  escapeCssUrl,
  ImageAssetPicker,
  jsxPropertiesAssetPicker,
  jsxForImageAssetPicker,
  PropertiesAssetPickerAZAZPattern,
  PropertiesAssetPickerPattern,
  PropertiesAssetPickerWebpAvifPattern,
  PropertyAssetPopup,
  PropertyImageRow,
  PropertyPopupField,
  reactPropertiesAssetPicker,
  reactForPropertyAssetPopup,
  resolveAssetPreviewUrl,
  useAssetPickerContext,
  useProjectFiles,
  W155remValue,
  W64Value,
};
