import type * as Core from "../contracts";
import type { EditorComponent } from "../contracts/application";
import type * as M from "../contracts/documentation";
import {
  coerceControlOption,
  getTypeDeclarationResolver,
  inferComponentPropControls,
  isValidTypeDeclarationName,
  MAX_PROPS_INHERITANCE_DEPTH,
  referencedTypeNames,
  splitTypeExpression,
  stripTypeComments,
  unwrapTypeExpression,
} from "./component-inference";

export interface ComponentPropDocRow {
  name: string;
  required: boolean;
  type: string;
  defaultValue?: string;
  description: string;
  editable: boolean;
}

export type ComponentPlaygroundDisableReason =
  | "static"
  | "no-bundle"
  | "no-preview"
  | "no-props"
  | "complex-props"
  | "modal-overlay";

export interface ComponentPlaygroundSpec {
  supported: boolean;
  reason?: ComponentPlaygroundDisableReason;
  controls: Core.InferredPropControl[];
  initialValues: Record<string, string | number | boolean>;
}

export interface ComponentInspectionModel {
  props: ComponentPropDocRow[];
  playground: ComponentPlaygroundSpec;
}

export interface InspectComponentOptions {
  name: string;
  dtsTexts: readonly (string | undefined)[];
  hasPreview: boolean;
  hasLiveBundle: boolean;
  bundleNamespace: string | null;
  isStatic: boolean;
  declaredComponents?: readonly (string | { name: string })[];
}

const DOC_TABLE_OMITTED_PROPS = new Set([
  "ref",
  "key",
  "className",
  "style",
  "data-testid",
  "suppressHydrationWarning",
]);

const REACT_NODE_TYPES = new Set([
  "ReactNode",
  "React.ReactNode",
  "ReactElement",
  "React.ReactElement",
  "JSX.Element",
  "Element",
]);

const MODAL_OPEN_PROP_NAMES = new Set(["open", "isOpen", "visible"]);
const MODAL_CONTROL_PROP_NAMES = new Set([
  "onClose",
  "onOpenChange",
  "onDismiss",
  "inline",
]);

function normalizeDtsTexts(
  texts: readonly (string | undefined)[],
): string[] {
  return texts.filter(
    (candidate): candidate is string =>
      typeof candidate === "string" && candidate !== "",
  );
}

function parseMemberJsDoc(doc: string): {
  description: string;
  defaultValue?: string;
  skip: boolean;
} {
  if (doc.trim() === "") {
    return { description: "", skip: false };
  }
  const internalOrDeprecated = /@(?:internal|deprecated)\b/.test(doc);
  let defaultValue: string | undefined;
  const defaultMatch =
    /@(?:default|defaultValue)\s+(?:`([^`]*)`|"([^"]*)"|'([^']*)'|([^\s*/]+))/.exec(
      doc,
    );
  if (defaultMatch !== null) {
    const raw =
      defaultMatch[1] ??
      defaultMatch[2] ??
      defaultMatch[3] ??
      defaultMatch[4] ??
      "";
    const cleaned = raw.replace(/^["'`]|["'`]$/g, "").trim();
    if (cleaned !== "") {
      defaultValue = cleaned;
    }
  }
  const stripped = doc
    .replace(/^\/\*\*?/, "")
    .replace(/\*\/$/, "")
    .split("\n")
    .map((line) => line.replace(/^\s*\*\s?/, "").trim())
    .map((line) =>
      line
        .replace(
          /@(?:default|defaultValue)\s+(?:`[^`]*`|"[^"]*"|'[^']*'|[^\s*/]+)/g,
          "",
        )
        .trim(),
    )
    .filter((line) => line !== "" && !/^@[a-zA-Z]+\b/.test(line))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    description: stripped,
    ...(defaultValue !== undefined ? { defaultValue } : {}),
    skip: internalOrDeprecated,
  };
}

function formatPropTypeDisplay(
  rawType: string,
  resolver: M.TypeDeclarationResolver,
): string {
  const clean = stripTypeComments(rawType).replace(/\s+/g, " ").trim();
  if (/^[A-Z][\w$]*$/.test(clean) && !REACT_NODE_TYPES.has(clean)) {
    const decl = resolver.decl(clean);
    if (decl !== null && decl.kind === "type") {
      const expanded = stripTypeComments(decl.head)
        .replace(/\s+/g, " ")
        .trim();
      if (
        expanded !== "" &&
        expanded.length <= 96 &&
        !expanded.includes("{")
      ) {
        return expanded;
      }
    }
  }
  return clean;
}

function isPureReactNodeType(typeText: string): boolean {
  const parts = splitTypeExpression(stripTypeComments(typeText), "|")
    .map((part) => unwrapTypeExpression(part))
    .filter(
      (part) =>
        part !== "" &&
        part !== "null" &&
        part !== "undefined" &&
        part !== "never",
    );
  return (
    parts.length > 0 && parts.every((part) => REACT_NODE_TYPES.has(part))
  );
}

function isPropEditableForPlayground(
  name: string,
  typeText: string,
  resolver: M.TypeDeclarationResolver,
): boolean {
  if ((name.startsWith("on") && /^on[A-Z]/.test(name)) || typeText.includes("=>")) {
    return false;
  }
  if (
    isPureReactNodeType(typeText) &&
    name !== "children" &&
    name !== "label"
  ) {
    return false;
  }
  return resolver.resolve(typeText, 0) !== null;
}

function resolvePropsDeclarationName(
  componentName: string,
  resolver: M.TypeDeclarationResolver,
): string | null {
  if (resolver.decl(componentName + "Props") !== null) {
    return componentName + "Props";
  }
  if (resolver.decl(componentName + "RootProps") !== null) {
    return componentName + "RootProps";
  }
  return null;
}

function collectComponentMemberAnalysis(
  componentName: string,
  declarationTexts: readonly string[],
): {
  rows: ComponentPropDocRow[];
  rawTypes: Map<string, string>;
  inheritsButtonOrAnchorChildren: boolean;
} {
  if (
    !isValidTypeDeclarationName(componentName) ||
    declarationTexts.length === 0
  ) {
    return {
      rows: [],
      rawTypes: new Map(),
      inheritsButtonOrAnchorChildren: false,
    };
  }
  const resolver = getTypeDeclarationResolver(declarationTexts);
  const startType = resolvePropsDeclarationName(componentName, resolver);
  if (startType === null) {
    return {
      rows: [],
      rawTypes: new Map(),
      inheritsButtonOrAnchorChildren: false,
    };
  }
  const visitedTypes = new Set<string>();
  const rowMap = new Map<string, ComponentPropDocRow>();
  const rawTypes = new Map<string, string>();
  let inheritsButtonOrAnchorChildren = false;

  const visit = (typeName: string, depth: number): void => {
    if (
      depth > MAX_PROPS_INHERITANCE_DEPTH ||
      visitedTypes.has(typeName) ||
      rowMap.size >= 120
    ) {
      return;
    }
    visitedTypes.add(typeName);
    const decl = resolver.decl(typeName);
    if (decl === null || decl.kind === "const" || decl.kind === "enum") {
      return;
    }
    if (
      /\b(?:ButtonHTMLAttributes|AnchorHTMLAttributes|HTMLAttributes)\s*</.test(
        decl.head,
      )
    ) {
      inheritsButtonOrAnchorChildren = true;
    }
    const bodies =
      decl.kind === "interface" ? [decl.body] : resolver.heads(decl.head);
    for (const body of bodies) {
      for (const member of resolver.members(body)) {
        resolver.tick();
        if (rowMap.size >= 120) {
          break;
        }
        if (
          DOC_TABLE_OMITTED_PROPS.has(member.name) ||
          /^\s*never\s*$/.test(member.type)
        ) {
          continue;
        }
        const jsdoc = parseMemberJsDoc(member.doc);
        if (jsdoc.skip) {
          continue;
        }
        if (rowMap.has(member.name)) {
          continue;
        }
        const displayType = formatPropTypeDisplay(member.type, resolver);
        const editable = isPropEditableForPlayground(
          member.name,
          member.type,
          resolver,
        );
        rawTypes.set(member.name, member.type);
        rowMap.set(member.name, {
          name: member.name,
          required: !member.optional,
          type: displayType,
          ...(jsdoc.defaultValue !== undefined
            ? { defaultValue: jsdoc.defaultValue }
            : {}),
          description: jsdoc.description,
          editable,
        });
      }
    }
    resolver.charge(decl.head.length);
    for (const nextType of referencedTypeNames(decl.head)) {
      visit(nextType, depth + 1);
    }
  };

  try {
    visit(startType, 0);
  } catch {
    return {
      rows: [],
      rawTypes: new Map(),
      inheritsButtonOrAnchorChildren: false,
    };
  }
  return {
    rows: [...rowMap.values()],
    rawTypes,
    inheritsButtonOrAnchorChildren,
  };
}

/** 从 index.d.ts 与单组件类型声明中提取结构化 Props 属性表。 */
export function extractComponentPropDocs(
  componentName: string,
  texts: readonly (string | undefined)[],
): ComponentPropDocRow[] {
  const declarationTexts = normalizeDtsTexts(texts);
  return collectComponentMemberAnalysis(componentName, declarationTexts).rows;
}

function buildPlaygroundInitialValues(
  componentName: string,
  controls: readonly Core.InferredPropControl[],
): Record<string, string | number | boolean> {
  const values: Record<string, string | number | boolean> = {};
  for (const ctrl of controls) {
    if (ctrl.default !== undefined) {
      values[ctrl.name] = ctrl.default;
      continue;
    }
    if (!ctrl.required) {
      continue;
    }
    if (ctrl.kind === "enum") {
      const firstOption = ctrl.options?.[0];
      if (firstOption !== undefined) {
        values[ctrl.name] = coerceControlOption(ctrl, firstOption);
      }
    } else if (ctrl.kind === "boolean") {
      values[ctrl.name] = false;
    } else if (ctrl.kind === "number") {
      if (/value|progress|percent/i.test(ctrl.name)) {
        values[ctrl.name] = 64;
      } else if (/size|width|height/i.test(ctrl.name)) {
        values[ctrl.name] = 24;
      } else {
        values[ctrl.name] = 1;
      }
    } else {
      values[ctrl.name] = componentName;
    }
  }
  if (
    values.children === undefined &&
    values.label === undefined &&
    values.title === undefined
  ) {
    const labelControl = controls.find(
      (ctrl) =>
        ctrl.name === "children" ||
        ctrl.name === "label" ||
        ctrl.name === "title",
    );
    if (labelControl !== undefined) {
      values[labelControl.name] = componentName;
    }
  }
  if (
    componentName === "Skeleton" &&
    controls.some((ctrl) => ctrl.name === "width") &&
    values.width === undefined
  ) {
    values.width = "180px";
  }
  if (
    componentName === "Skeleton" &&
    controls.some((ctrl) => ctrl.name === "height") &&
    values.height === undefined
  ) {
    values.height = "16px";
  }
  return values;
}

/** 组件走查只需要设计系统打包产物里的这几项。 */
export type ComponentInspectionBundle = Pick<Core.ParsedDesignSystem["bundle"], "dts" | "js" | "namespace" | "header">;

/**
 * 为一份打包产物建立组件走查器：同一组件的分析结果缓存起来，反复读取不重复解析类型声明。
 * 打包产物或预览能否运行发生变化时，应重新建立走查器。
 * @param bundle 设计系统的打包产物（类型声明、脚本、命名空间与组件清单）
 * @param previewsRunnable 预览能否实时运行；不能时所有组件的试玩都标为静态
 * @returns 传入组件，返回其属性表与试玩资格
 */
export function createComponentInspector(
  bundle: ComponentInspectionBundle,
  previewsRunnable: boolean,
): (component: Pick<EditorComponent, "name" | "types" | "previewHtml">) => ComponentInspectionModel {
  const cache = new Map<string, ComponentInspectionModel>();
  const bundleDts = bundle.dts.map((bundleFile) => bundleFile.text);
  const hasLiveBundle = bundle.js !== null && bundle.js !== "";
  return (component) => {
    const cached = cache.get(component.name);
    if (cached !== undefined) {
      return cached;
    }
    const model = inspectComponentForCatalog({
      name: component.name,
      dtsTexts: [component.types, ...bundleDts],
      hasPreview: component.previewHtml !== undefined,
      hasLiveBundle,
      bundleNamespace: bundle.namespace,
      isStatic: !previewsRunnable,
      declaredComponents: bundle.header?.components,
    });
    cache.set(component.name, model);
    return model;
  };
}

/** 一次分析组件的文档属性表、交互试玩资格与默认初始参数（向后兼容无声明的老设计系统）。 */
export function inspectComponentForCatalog(
  options: InspectComponentOptions,
): ComponentInspectionModel {
  const declarationTexts = normalizeDtsTexts(options.dtsTexts);
  const analysis = collectComponentMemberAnalysis(
    options.name,
    declarationTexts,
  );
  const { rows: props, rawTypes, inheritsButtonOrAnchorChildren } = analysis;

  const unsupported = (
    reason: ComponentPlaygroundDisableReason,
  ): ComponentInspectionModel => ({
    props,
    playground: {
      supported: false,
      reason,
      controls: [],
      initialValues: {},
    },
  });

  if (options.isStatic) {
    return unsupported("static");
  }
  if (!options.hasPreview) {
    return unsupported("no-preview");
  }
  if (
    !options.hasLiveBundle ||
    options.bundleNamespace === null ||
    options.bundleNamespace === "" ||
    !isValidTypeDeclarationName(options.bundleNamespace) ||
    (options.declaredComponents !== undefined &&
      options.declaredComponents.length > 0 &&
      !options.declaredComponents.some((entry) =>
        typeof entry === "string"
          ? entry === options.name
          : entry.name === options.name,
      ))
  ) {
    return unsupported("no-bundle");
  }

  if (props.some((row) => row.required && !row.editable)) {
    return unsupported("complex-props");
  }

  const hasOpenBoolean = props.some(
    (row) => MODAL_OPEN_PROP_NAMES.has(row.name) && /\bboolean\b/.test(row.type),
  );
  const hasModalControl = props.some((row) =>
    MODAL_CONTROL_PROP_NAMES.has(row.name),
  );
  if (hasOpenBoolean && hasModalControl) {
    return unsupported("modal-overlay");
  }

  const keepExplicitProps = props
    .filter(
      (row) =>
        row.editable &&
        row.name !== "id" &&
        row.name !== "role" &&
        row.name !== "tabIndex" &&
        row.name !== "form",
    )
    .map((row) => row.name);
  const inferred = inferComponentPropControls(
    options.name,
    declarationTexts,
    { keep: keepExplicitProps },
  );
  const controls: Core.InferredPropControl[] = [];
  if (
    inheritsButtonOrAnchorChildren &&
    !inferred.some((ctrl) => ctrl.name === "children")
  ) {
    controls.push({
      name: "children",
      kind: "string",
    });
  }
  for (const ctrl of inferred) {
    const rawType = rawTypes.get(ctrl.name) ?? "";
    if (
      rawType !== "" &&
      isPureReactNodeType(rawType) &&
      ctrl.name !== "children" &&
      ctrl.name !== "label"
    ) {
      continue;
    }
    controls.push(ctrl);
  }

  if (controls.length === 0) {
    return unsupported("no-props");
  }

  const initialValues = buildPlaygroundInitialValues(options.name, controls);
  return {
    props,
    playground: {
      supported: true,
      controls,
      initialValues,
    },
  };
}

/** 按 `@dsCard group` 对组件列表分组，保留首次出现的分组顺序并将未声明分组归入默认组。 */
export function groupComponentsForCatalog<T extends { group?: string }>(
  components: readonly T[],
  defaultGroup: string,
): { group: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const component of components) {
    const groupName = (component.group ?? "").trim() || defaultGroup;
    let list = groups.get(groupName);
    if (list === undefined) {
      list = [];
      groups.set(groupName, list);
    }
    list.push(component);
  }
  return [...groups.entries()].map(([group, items]) => ({
    group,
    items,
  }));
}
