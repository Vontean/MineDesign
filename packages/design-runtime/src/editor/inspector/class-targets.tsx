import { useUiLocale } from '../../ui-locale.ts';
import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type * as ReactTypes from "react";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import type { CustomIconData } from "@minedesign/cds/components/icon";
import { load_react_jsx_runtime } from "../../dependencies";
import { normalizeCssColor } from "../../design-system/type-declarations";
import { ChromeToolIconsColumnRowTextConfig } from "../chrome/tool-icons";
import { InspectorAnnotationFontFontSizeFontWeightSet, InspectorAnnotationLargerSmallerPattern, reactForClassStyleTargets } from "./annotation";
import { ColorWellFace } from "../properties/rows";
import { EditorTooltip } from "../properties/tooltip";
import { toModuleNamespace } from "../../module-helpers";
import { CdsIsland } from "../../platform/cds-island";

/** 模型返回的一条继承文字样式声明。 */
export interface InspectorInheritedTextDeclaration {
  prop: string;
  value: string;
  from: string;
  fromTid?: number;
}
/** 按来源分组的继承声明。 */
export interface InspectorInheritedTextGroup {
  from: string;
  fromTid?: number;
  decls: Array<{ prop: string; value: string }>;
}
/** 大纲节点里本面板需要的字段。 */
export interface InspectorOutlineNode {
  tid: number;
  glyph?: string;
  children?: InspectorOutlineNode[];
}
/** 继承来源图标配置。 */
interface InspectorGlyphIcon {
  custom?: CustomIconData;
  name?: string;
}
/** 继承来源分组组件的入参。 */
interface ClassStyleTargetsProps {
  groups: InspectorInheritedTextGroup[];
  outline: InspectorOutlineNode[] | undefined;
  many?: boolean;
  lockFor(prop: string, value: string): string | undefined;
  onSet(prop: string, value: string): void;
  onSelectTid?: (tid: number | undefined) => void;
  onHoverTid?: (tid: number | null | undefined) => void;
}
const InspectorClassTargetsLimit = 20;
const InspectorClassTargetsLabel = "pointer-coarse:h-10 pointer-coarse:min-w-10";
var jsxInspectorClassTargets: typeof import("react/jsx-runtime");
const InspectorClassTargetsDataDcDataScPattern = /^(data-dc-|data-sc-|sc-camel-|style$)/;
function isTextStyleProperty(propName: string, propValue: string): boolean {
  return (
    InspectorAnnotationFontFontSizeFontWeightSet.has(propName) &&
    InspectorAnnotationLargerSmallerPattern.test(propValue)
  );
}
function sharedInheritedTextStyle(
  model: { inheritedTextStyle?(tid: number): InspectorInheritedTextDeclaration[] },
  tids: readonly number[],
): InspectorInheritedTextGroup[] {
  if (tids.length === 0 || tids.length > InspectorClassTargetsLimit)
    return [];
  let styleLists: InspectorInheritedTextDeclaration[][] = tids.map(
      (tid: number): InspectorInheritedTextDeclaration[] => model.inheritedTextStyle?.(tid) ?? [],
    ),
    firstStyleList = styleLists[0];
  if (
    styleLists.some(
      (styleList: InspectorInheritedTextDeclaration[]): boolean =>
        JSON.stringify(styleList) !== JSON.stringify(firstStyleList),
    )
  )
    return [];
  let groups: InspectorInheritedTextGroup[] = [];
  for (let declaration of firstStyleList) {
    let lastGroup = groups.at(-1),
      cleanValue = declaration.value
        .replace(/\s+/g, " ")
        .replace(/\s*!\s*important\s*$/i, "");
    lastGroup && lastGroup.from === declaration.from && lastGroup.fromTid === declaration.fromTid
      ? lastGroup.decls.push({
          prop: declaration.prop,
          value: cleanValue,
        })
      : groups.push({
          from: declaration.from,
          fromTid: declaration.fromTid,
          decls: [
            {
              prop: declaration.prop,
              value: cleanValue,
            },
          ],
        });
  }
  return groups;
}
function findInspectorOutlineNode(
  nodes: InspectorOutlineNode[] | undefined,
  tid: number,
): InspectorOutlineNode | null {
  for (let value of (nodes ?? [])) {
    if (value.tid === tid) return value;
    let found = findInspectorOutlineNode(value.children, tid);
    if (found) return found;
  }
  return null;
}
function ClassStyleTargets({
  groups: groups,
  outline: outline,
  many = false,
  lockFor: lockFor,
  onSet: onSet,
  onSelectTid: onSelectTid,
  onHoverTid: onHoverTid,
}: ClassStyleTargetsProps): ReactTypes.JSX.Element | null {
  useUiLocale();
  let hoverCallbackRef: { current: ((tid: number | null | undefined) => void) | undefined } = (0, reactForClassStyleTargets.useRef)(
    onHoverTid,
  );
  hoverCallbackRef.current = onHoverTid;
  (0, reactForClassStyleTargets.useEffect)(
    (): (() => void) => (): void => hoverCallbackRef.current?.(null),
    [],
  );
  if (groups.length === 0) return null;
  let targetLabel = many ? uiMessage("inspector.classTargets.theseElements") : uiMessage("inspector.classTargets.thisElement");
  return (
    <CdsIsland density={"compact"} className={"contents"}>
      <div
        data-testid={"dc-code-inherited"}
        className={
          "flex flex-col gap-2 border-t px-3.5 pt-2.5 pb-3 text-footnote"
        }
        onKeyDown={(keyEvent: ReactTypes.KeyboardEvent<HTMLDivElement>): void => {
          !keyEvent.metaKey &&
            !keyEvent.ctrlKey &&
            !keyEvent.altKey &&
            keyEvent.key !== "Tab" &&
            keyEvent.key !== "Escape" &&
            keyEvent.stopPropagation();
        }}
      >
        {groups.map((group: InspectorInheritedTextGroup) => {
          let sourceNode =
              group.fromTid != null
                ? findInspectorOutlineNode(outline, group.fromTid)
                : null,
            glyphIcon: InspectorGlyphIcon | undefined = sourceNode?.glyph
              ? ChromeToolIconsColumnRowTextConfig[sourceNode.glyph]
              : undefined,
            iconElement: ReactTypes.ReactNode = glyphIcon ? (
              glyphIcon.custom ? (
                <Icon customIcon={glyphIcon.custom} size={"sm"} />
              ) : (
                <Icon name={glyphIcon.name} size={"sm"} />
              )
            ) : undefined;
          return (() => {
            const GroupComponent = "div";
            const groupProps = {
              role: "group",
              get "aria-label"() { return uiMessage("inspector.classTargets.inheritedFrom", { source: String(group.from) }); },
              className: "flex min-w-0 flex-col",
              children: [
                <div className={"flex min-w-0 items-center gap-1 text-muted"}>
                  <span className={"shrink-0"}>{uiMessage("inspector.classTargets.from")}</span>
                  {group.fromTid != null && onSelectTid ? (<EditorTooltip
                      tip={uiMessage("inspector.classTargets.select", { source: String(group.from) })}
                      className={"min-w-0"}
                    >
                      <Button
                        variant={"ghost"}
                        size={"xs"}
                        icon={iconElement}
                        aria-label={uiMessage("inspector.classTargets.select", { source: String(group.from) })}
                        className={
                          "min-w-0 font-mono " + InspectorClassTargetsLabel
                        }
                        onClick={() => {
                          onHoverTid?.(null);
                          onSelectTid(group.fromTid);
                        }}
                        onMouseEnter={(): void =>
                          onHoverTid?.(group.fromTid)
                        }
                        onMouseLeave={(): void => onHoverTid?.(null)}
                        onFocus={(): void => onHoverTid?.(group.fromTid)}
                        onBlur={(): void => onHoverTid?.(null)}
                      >
                        {group.from}
                      </Button>
                    </EditorTooltip>) : (<span
                      className={
                        "min-w-0 truncate px-1.5 font-mono text-secondary"
                      }
                    >
                      {group.from}
                    </span>)}
                </div>,
                group.decls.map((declaration: { prop: string; value: string }) => {
                  let colorHex: string | undefined =
                      declaration.prop === "color"
                        ? normalizeCssColor(declaration.value)
                        : undefined,
                    lockReason = lockFor(declaration.prop, declaration.value);
                  return (() => {
                    const DeclarationComponent = "div";
                    const declarationProps = {
                      "data-testid": "dc-code-inherited-" + declaration.prop,
                      className:
                        "flex h-control min-w-0 items-center gap-2 pl-2 font-mono text-[12px] pointer-coarse:h-10",
                      children: [
                        <span
                          className={
                            "w-[6.25rem] shrink-0 truncate text-muted"
                          }
                        >
                          {declaration.prop}
                        </span>,
                        colorHex !== undefined && (
                          <ColorWellFace
                            hex={colorHex.slice(0, 7)}
                            alpha={
                              colorHex.length === 9
                                ? (parseInt(colorHex.slice(7), 16) / 255) * 100
                                : 100
                            }
                          />
                        ),
                        <span
                          className={
                            "min-w-0 flex-1 truncate text-secondary select-text"
                          }
                          title={declaration.value}
                        >
                          {declaration.value}
                        </span>,
                        <Button
                          variant={"ghost"}
                          size={"xs"}
                          iconOnly={true}
                          icon={"Add"}
                          data-inherited-set={""}
                          aria-label={uiMessage("inspector.classTargets.setOn", { property: String(declaration.prop), target: String(targetLabel) })}
                          tooltip={uiMessage("inspector.classTargets.setOnTarget", { target: String(targetLabel) })}
                          disabled={lockReason !== undefined}
                          disabledReason={(lockReason) ?? (uiMessage("inspector.classTargets.setOnTarget", { target: String(targetLabel) }))}
                          className={"shrink-0 " + InspectorClassTargetsLabel}
                          onClick={(): void =>
                            onSet(declaration.prop, declaration.value)
                          }
                        />,
                      ],
                    } as const;
                    const declarationKey = declaration.prop;
                    return <DeclarationComponent key={declarationKey} {...declarationProps} />;
                  })();
                }),
              ],
            } as const;
            const groupKey = group.from + ":" + String(group.fromTid);
            return <GroupComponent key={groupKey} {...groupProps} />;
          })();
        })}
      </div>
    </CdsIsland>
  );
}
export {
  ClassStyleTargets,
  findInspectorOutlineNode,
  InspectorClassTargetsDataDcDataScPattern,
  InspectorClassTargetsLabel,
  InspectorClassTargetsLimit,
  isTextStyleProperty,
  jsxInspectorClassTargets,
  sharedInheritedTextStyle,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installEditorInspectorClassTargets(): () => void {
  return () => {
    jsxInspectorClassTargets = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
