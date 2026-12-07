import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** dc-import 实例的属性面板：已声明属性与未声明的绑定属性。 */
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { reservedImportAttributePattern } from "./imports";
import { ComponentPropInput } from "./prop-editors";
import { isEditablePropMetadata } from "./prop-validation";
import type { PropMetadata, PropMetadataMap } from "./props";
import { ViewOnlyYouCanInspectThisMessage } from "../outline/annotations";
import { PropertyTextInput } from "../properties/css-number-row";
import { PropertiesInspectorFieldNameComponentFromSet, PropertiesInspectorFieldPattern, numericValuePattern as numberLiteralPattern, eventPropertyPattern as eventAttributePattern, PropertiesInspectorFieldReplace, PropertiesInspectorFieldTest } from "../properties/inspector-field";
import { PropertyPickerButton } from "../properties/primitives";
import { PropertyTextRow } from "../properties/rows";
import { PropertySection } from "../properties/section";
import * as reactPropertiesDropShadowEditor from "react";

interface ComponentImportPropsPanelProps {
  importName: string;
  propsMeta: PropMetadataMap;
  attrs: Record<string, string>;
  disabled: boolean;
  onCommit(attrName: string, value: string | null): void;
  onEditComponent?(): void;
  refKeys?: { has(name: string): boolean };
  emptyNote?: React.ReactNode;
  schemaless?: boolean;
  declared?: PropMetadataMap;
  onEditInCode?(attrName: string): void;
  mixed?: Set<string>;
}

/** 从当前属性的绑定表达式推断编辑器种类；这里只用于尚未声明的属性。 */
function inferComponentAttributeMetadata(attrs: Record<string, string>): PropMetadataMap {
  let state: PropMetadataMap = {};
  for (let [attrName, attrValue] of Object.entries(attrs)) {
    if (reservedImportAttributePattern.test(attrName))
      continue;
    let bindingExpression = attrValue
        .match(PropertiesInspectorFieldPattern)?.[1]
        ?.trim(),
      editorKind: "boolean" | "float" | "text" =
        bindingExpression === "true" || bindingExpression === "false" || bindingExpression === "yes"
          ? "boolean"
          : bindingExpression != null &&
              numberLiteralPattern.test(bindingExpression)
            ? "float"
            : "text";
    state[attrName] = {
      editor: editorKind,
    };
  }
  return state;
}
/** 合并各层属性；绑定表达式的值覆盖普通值。 */
function mergeComponentAttributeValues(attrLayers: Array<Record<string, string>>): Record<string, string> {
  let merged: Record<string, string> = Object.assign({}, ...[...attrLayers].reverse());
  for (let layer of attrLayers)
    for (let [attrName, attrValue] of Object.entries(layer))
      parseComponentAttributeValue(
        attrValue,
        {
          editor: "text",
        },
        true,
      ).bound && (merged[attrName] = attrValue);
  return merged;
}
/** 各层取值不一致的属性名。 */
function mixedComponentAttributeKeys(attrLayers: Array<Record<string, string>>): Set<string> {
  let mixedKeys = new Set<string>();
  for (let key of new Set(
    attrLayers.flatMap((layer: Record<string, string>): string[] => Object.keys(layer)),
  ))
    attrLayers.some(
      (layer: Record<string, string>): boolean => layer[key] !== attrLayers[0][key],
    ) && mixedKeys.add(key);
  return mixedKeys;
}
/** 为未声明属性生成并缓存编辑器元数据；选择变化时重置。 */
function useInferredComponentMetadata(
  selectionKey: string,
  attrs: Record<string, string>,
): PropMetadataMap {
  let metaRef = reactPropertiesDropShadowEditor.useRef<{
    selKey: string;
    meta: PropMetadataMap;
  }>({
    selKey: "",
    meta: {},
  });
  metaRef.current.selKey !== selectionKey &&
    (metaRef.current = {
      selKey: selectionKey,
      meta: {},
    });
  metaRef.current.meta = {
    ...metaRef.current.meta,
    ...inferComponentAttributeMetadata(attrs),
  };
  return metaRef.current.meta;
}
/** 属性名在 DOM 上的实际拼写：已存在就用原名，否则把大写转成连字符。 */
function resolveComponentAttributeName(
  name: string,
  attrs: Record<string, string>,
): string {
  return Object.hasOwn(attrs, name)
    ? name
    : name.replace(
        /[A-Z]/g,
        (upperChar: string): string => "-" + upperChar.toLowerCase(),
      );
}
/** 把属性文本解析成面板值；绑定表达式返回 bound，无法追到的值返回 undefined。 */
function parseComponentAttributeValue(
  attrText: string | null | undefined,
  propMeta: PropMetadata,
  allowYesLiteral = false,
): { value: unknown; bound: boolean } {
  if (attrText == null)
    return {
      value: undefined,
      bound: false,
    };
  let bindingMatch = attrText.match(PropertiesInspectorFieldPattern);
  if (bindingMatch && !bindingMatch[1].includes("{{")) {
    let expression = bindingMatch[1].trim();
    if (expression === "true")
      return {
        value: true,
        bound: false,
      };
    if (expression === "false")
      return {
        value: false,
        bound: false,
      };
    if (allowYesLiteral && expression === "yes")
      return {
        value: true,
        bound: false,
      };
    if (numberLiteralPattern.test(expression))
      return {
        value: Number(expression),
        bound: false,
      };
    let quotedMatch = expression.match(/^(['"])([\s\S]*)\1$/);
    return quotedMatch
      ? {
          value: quotedMatch[2],
          bound: false,
        }
      : {
          value: undefined,
          bound: true,
        };
  }
  if (attrText.includes("{{"))
    return {
      value: undefined,
      bound: true,
    };
  if (propMeta.editor === "boolean")
    return {
      value: attrText !== "false" && attrText !== "",
      bound: false,
    };
  if (
    propMeta.editor === "int" ||
    propMeta.editor === "float" ||
    propMeta.editor === "range"
  ) {
    let numberValue = Number(attrText);
    return {
      value: Number.isFinite(numberValue) ? numberValue : undefined,
      bound: false,
    };
  }
  return {
    value: attrText,
    bound: false,
  };
}
/** 把面板里的值写回属性文本；数组与空值不写。 */
function serializeComponentAttributeValue(attrValue: unknown): string | null {
  return attrValue == null || Array.isArray(attrValue)
    ? null
    : typeof attrValue == "boolean" || typeof attrValue == "number"
      ? `{{ ${attrValue} }}`
      : String(attrValue);
}
/** 颜色调色板选项不交给单色输入，保留其余选项。 */
function normalizeComponentColorOptions(propMeta: PropMetadata): PropMetadata {
  if (propMeta.editor !== "color" || !Array.isArray(propMeta.options)) return propMeta;
  let nonPaletteOptions = propMeta.options.filter(
    (option: unknown): boolean => !Array.isArray(option),
  );
  return nonPaletteOptions.length === propMeta.options.length
    ? propMeta
    : {
        ...propMeta,
        options: nonPaletteOptions,
      };
}
function ComponentImportPropsPanel({
  importName: importName,
  propsMeta: propsMeta,
  attrs: attrs,
  disabled: isDisabled,
  onCommit: onCommit,
  onEditComponent: onEditComponent,
  refKeys = PropertiesInspectorFieldNameComponentFromSet,
  emptyNote: emptyNote,
  schemaless = false,
  declared: declared,
  onEditInCode: onEditInCode,
  mixed: mixed,
}: ComponentImportPropsPanelProps) {
  useUiLocale();
  let declaredEntries = (Object.entries(declared ?? {}) as Array<[string, PropMetadata]>).filter(
      ([attrName, propMeta]: [string, PropMetadata]): boolean =>
        isEditablePropMetadata(propMeta) &&
        !reservedImportAttributePattern.test(
          attrName,
        ) &&
        !reservedImportAttributePattern.test(
          resolveComponentAttributeName(attrName, attrs),
        ),
    ),
    isBoundHandlerAttribute = (attrName: string): boolean =>
      eventAttributePattern.test(attrName) &&
      parseComponentAttributeValue(
        attrs[resolveComponentAttributeName(attrName, attrs)],
        {},
        true,
      ).bound,
    items: Array<[string, PropMetadata]> = [
      ...declaredEntries,
      ...(Object.entries(propsMeta) as Array<[string, PropMetadata]>).filter(
        ([attrName, propMeta]: [string, PropMetadata]): boolean =>
          isEditablePropMetadata(propMeta) &&
          !refKeys.has(attrName) &&
          !(
            declared &&
            (Object.hasOwn(declared, attrName) ||
              Object.hasOwn(
                declared,
                PropertiesInspectorFieldReplace(attrName),
              ))
          ) &&
          !isBoundHandlerAttribute(attrName),
      ),
    ];
  return !onEditComponent && items.length === 0 && !emptyNote ? null : (
    <PropertySection title={uiMessage("inspector.attributePropsPanel.props", { component: String(importName) })}>
      {items.length === 0 && emptyNote && (<div
          className={"px-3.5 pt-3 pb-1 text-caption text-muted"}
          data-testid={"dc-import-props-empty"}
        >
          {emptyNote}
        </div>)}
      {onEditComponent && (<div className={"flex flex-col items-stretch gap-1 pt-3 px-3.5 pb-1"}>
          <Button
            variant={"secondary"}
            onClick={onEditComponent}
            data-testid={"dc-edit-imported-component"}
          >
            {isDisabled ? (uiMessage("inspector.attributePropsPanel.open")) : (uiMessage("inspector.attributePropsPanel.edit"))} {importName}
            {" \u2192"}
          </Button>
          <span className={"text-caption text-muted"}>
            {uiMessage("inspector.attributePropsPanel.opensThe")}
            {importName}
            {uiMessage("inspector.attributePropsPanel.artboard")}
          </span>
        </div>)}
      {items.length > 0 && (<div
          data-testid={"dc-import-props"}
          className={isDisabled ? "opacity-60" : "contents"}
          title={
            isDisabled ? (ViewOnlyYouCanInspectThisMessage()) : (undefined)
          }
          aria-disabled={isDisabled || undefined}
        >
          <div className={"contents"} inert={isDisabled}>
            {items.map(
              ([attrName, propMeta]: [string, PropMetadata], index: number) => {
                let isDeclaredEntry = index < declaredEntries.length,
                  attrKey: string =
                    schemaless && !isDeclaredEntry
                      ? attrName
                      : resolveComponentAttributeName(attrName, attrs),
                  { value: attrValue, bound: isBound } =
                    parseComponentAttributeValue(
                      attrs[attrKey],
                      propMeta,
                      schemaless,
                    ),
                  isSchemalessHandler: boolean =
                    schemaless &&
                    (isDeclaredEntry
                      ? eventAttributePattern
                      : /^on/i
                    ).test(attrKey),
                  typeHint: string =
                    propMeta.default != null
                      ? String(propMeta.default)
                      : ((propMeta.tsType as string | undefined) ?? ""),
                  label: string =
                    schemaless && !isDeclaredEntry
                      ? PropertiesInspectorFieldTest(attrName)
                      : attrName;
                if (isBound || isSchemalessHandler) {
                  let rawValue: string = attrs[attrKey] ?? "",
                    bindingExpression = rawValue.match(
                      PropertiesInspectorFieldPattern,
                    )?.[1],
                    displayValue: string =
                      bindingExpression !== undefined && !bindingExpression.includes("{{")
                        ? bindingExpression.trim()
                        : rawValue,
                    isEventAttr = /^on/i.test(attrKey),
                    isLockedHandler = isEventAttr && !isBound,
                    isMixed = mixed?.has(attrKey) === true,
                    canEditInCode: boolean =
                      !isEventAttr &&
                      !isMixed &&
                      !isDisabled &&
                      onEditInCode !== undefined,
                    tooltip: string = isLockedHandler
                      // MineDesign: user-facing copy calls the agent "the agent", not Claude.
                      ? uiMessage("inspector.attributePropsPanel.thisAttributeCanTBe")
                      : isMixed &&
                          !isEventAttr &&
                          !isDisabled &&
                          onEditInCode !== undefined
                        ? uiMessage("inspector.attributePropsPanel.theSelectedInstancesSetThis")
                        : uiMessage("inspector.attributePropsPanel.setByThePageS") +
                          (canEditInCode
                            ? " Click to open it in Code."
                            : isEventAttr
                              ? " Ask the agent in chat to change it."
                              : "");
                  return (
                    <PropertyTextRow
                      key={attrName}
                      label={label}
                      title={tooltip}
                      disabled={isEventAttr || isMixed}
                    >
                      <PropertyPickerButton
                        className={"w-full"}
                        data-testid={"dc-import-prop-bound"}
                        title={tooltip}
                        aria-label={uiMessage("inspector.attributePropsPanel.propertyValue", { label: String(label), value: String((displayValue) || (uiMessage("inspector.attributePropsPanel.notSet"))) })}
                        muted={displayValue === ""}
                        disabled={!canEditInCode}
                        onClick={
                          canEditInCode
                            ? (): void => onEditInCode?.(attrKey)
                            : undefined
                        }
                        chip={
                          isLockedHandler ? undefined : (
                            <Icon
                              name={"CodeBrackets"}
                              size={"sm"}
                              className={"ml-1 shrink-0 text-muted"}
                            />
                          )
                        }
                      >
                        {displayValue || ("\u2014")}
                      </PropertyPickerButton>
                    </PropertyTextRow>
                  );
                }
                let resetHandler: (() => void) | undefined =
                  (!schemaless || isDeclaredEntry) &&
                  !isDisabled &&
                  attrs[attrKey] !== undefined
                    ? (): void => onCommit(attrKey, null)
                    : undefined;
                return schemaless && (propMeta.editor ?? "text") === "text" ? (
                  <PropertyTextRow
                    key={attrName}
                    label={label}
                    onReset={resetHandler}
                    onPress={(element: Element) =>
                      element.querySelector("input")?.focus()
                    }
                  >
                    <PropertyTextInput
                      display={attrs[attrKey] ?? ""}
                      placeholder={""}
                      hint={typeHint}
                      aria-label={label}
                      disabled={isDisabled}
                      onCommitText={(text: string) =>
                        onCommit(attrKey, text === "" ? null : text)
                      }
                    />
                  </PropertyTextRow>
                ) : (
                  <ComponentPropInput
                    key={attrName}
                    name={label}
                    meta={normalizeComponentColorOptions(propMeta)}
                    value={attrValue}
                    unsetHint={isDeclaredEntry ? typeHint || "\u2014" : undefined}
                    onChange={(newValue: unknown): void => {
                      isDisabled ||
                        onCommit(
                          attrKey,
                          serializeComponentAttributeValue(newValue),
                        );
                    }}
                    onReset={resetHandler}
                  />
                );
              },
            )}
          </div>
        </div>)}
    </PropertySection>
  );
}
export {
  ComponentImportPropsPanel,
  inferComponentAttributeMetadata,
  mergeComponentAttributeValues,
  mixedComponentAttributeKeys,
  normalizeComponentColorOptions,
  parseComponentAttributeValue,
  resolveComponentAttributeName,
  serializeComponentAttributeValue,
  useInferredComponentMetadata,
};

