/** 通过类型声明推断组件属性，并把组件名映射到候选类型名。 */
import {
  ComponentsTypeInferenceLimit,
  maxReferenceDepth as typeInferenceMaxDepth,
  reservedPropNames,
  ComponentsTypeInferenceTextsRsConfig,
  inferJSDocDefault,
  isValidTypeDeclarationName,
  TYPE_INFERENCE_OVER_BUDGET,
  TypeDeclarationResolver,
  typeExpressionReferences,
} from "./type-inference";
import type { InferredType, TypeMember } from "./type-inference";

import { set_ComponentsTypeInferenceTextsRsConfig, set_typeInferenceIncomplete } from "./type-inference";

/** 一个可编辑的推断属性。 */
export interface InferredProp {
  name: string;
  kind: InferredType["kind"];
  options?: string[];
  numeric?: boolean;
  withBool?: boolean;
  typeName?: string;
  default?: unknown;
  required?: boolean;
}

const ComponentsDeclarationResolverNameTypeValueValues = [
  "name",
  "type",
  "value",
  "defaultValue",
];
const ComponentsDeclarationResolverDelayMs = 2e3;
const ComponentsDeclarationResolverLimit = 256;
const ComponentsDeclarationResolverElementCache = new WeakMap<Record<string, string>, Map<string, string[]>>();

/** 同一批源码再次推断时复用上次的解析器；否则新建并记为最近一次。 */
function getTypeDeclarationResolver(items: string[]): TypeDeclarationResolver {
  if (
    ComponentsTypeInferenceTextsRsConfig !== null &&
    ComponentsTypeInferenceTextsRsConfig.texts.length ===
      items.length &&
    ComponentsTypeInferenceTextsRsConfig.texts.every(
      (text: string, index: number): boolean =>
        text === items[index],
    )
  )
    return ComponentsTypeInferenceTextsRsConfig.rs.reuse();
  let resolver = new TypeDeclarationResolver(items);
  set_ComponentsTypeInferenceTextsRsConfig({
    texts: items,
    rs: resolver,
  });
  return resolver;
}
/** 从源码里推断某个组件的可编辑属性；工作量超预算时返回空并标记 incomplete。 */
function inferComponentProps(
  componentName: string,
  sourceTexts: string[],
  inferOptions?: { keep: readonly string[] },
): InferredProp[] {
  set_typeInferenceIncomplete(false);
  let nonEmptyTexts = sourceTexts.filter(
    (text: string): boolean => typeof text == "string" && text !== "",
  );
  if (!isValidTypeDeclarationName(componentName) || nonEmptyTexts.length === 0)
    return [];
  let keptNames = new Set(inferOptions?.keep),
    entries = new Map<string, InferredProp>(),
    visitedTypes = new Set<string>(),
    resolver = getTypeDeclarationResolver(nonEmptyTexts),
    collectTypeProps = (typeName: string, depth: number): void => {
      if (
        depth > typeInferenceMaxDepth ||
        visitedTypes.has(typeName) ||
        entries.size >= ComponentsTypeInferenceLimit
      )
        return;
      visitedTypes.add(typeName);
      let declaration = resolver.decl(typeName);
      if (
        declaration === null ||
        declaration.kind === "const" ||
        declaration.kind === "enum"
      )
        return;
      let bodies =
        declaration.kind === "interface"
          ? [declaration.body]
          : resolver.heads(declaration.head);
      for (let body of bodies as string[])
        for (let member of resolver.members(body) as TypeMember[]) {
          resolver.tick();
          if (entries.size >= ComponentsTypeInferenceLimit) break;
          if (
            (reservedPropNames.has(member.name) &&
              !keptNames.has(member.name)) ||
            (member.name.startsWith("on") && /^on[A-Z]/.test(member.name)) ||
            /@deprecated\b/.test(member.doc) ||
            /^\s*never\s*$/.test(member.type)
          )
            continue;
          let resolvedType = resolver.resolve(member.type, 0);
          if (resolvedType === null) continue;
          let entry = entries.get(member.name);
          if (
            entry !== undefined &&
            !(
              entry.kind === "string" &&
              entry.typeName !== undefined &&
              resolvedType.kind !== "string"
            )
          )
            continue;
          let state: InferredProp = {
            name: member.name,
            kind: resolvedType.kind,
          };
          resolvedType.options !== undefined && (state.options = resolvedType.options);
          resolvedType.numeric === true && (state.numeric = true);
          resolvedType.withBool === true && (state.withBool = true);
          resolvedType.typeName !== undefined && (state.typeName = resolvedType.typeName);
          let defaultValue = inferJSDocDefault(
            member.doc,
            resolvedType,
          );
          defaultValue !== undefined && (state.default = defaultValue);
          member.optional || (state.required = true);
          entries.set(member.name, state);
        }
      resolver.charge(declaration.head.length);
      for (let referencedType of typeExpressionReferences(
        declaration.head,
      ) as string[])
        collectTypeProps(referencedType, depth + 1);
    };
  try {
    collectTypeProps(componentName + "Props", 0);
  } catch (error) {
    set_ComponentsTypeInferenceTextsRsConfig(null);
    if (error !== TYPE_INFERENCE_OVER_BUDGET) throw error;
    set_typeInferenceIncomplete(true);
    return [];
  }
  let items = [...entries.values()];
  items.sort(
    (first: InferredProp, second: InferredProp): number =>
      first.name === "children" ? -1 : second.name === "children" ? 1 : 0,
  );
  return items;
}
/** 去掉 children、非法属性名与会撞上 Object.prototype 的属性。 */
function filterEditableInferredProps(props: InferredProp[]): InferredProp[] {
  return props.filter(
    (prop: InferredProp): boolean =>
      prop.name !== "children" &&
      /^[a-z_][\w.-]*$/.test(prop.name) &&
      !(prop.name in Object.prototype),
  );
}
/** 依次尝试候选类型名，返回第一个推断出可编辑属性的结果。 */
function inferPropsFromDeclarations(
  componentNames: readonly string[],
  sourceTexts: string[],
  keptNames: readonly string[],
): InferredProp[] {
  try {
    for (let componentName of componentNames) {
      let props = filterEditableInferredProps(
        inferComponentProps(componentName, sourceTexts, {
          keep: keptNames,
        }),
      );
      if (props.length > 0) return props;
    }
  } catch {}
  return [];
}
/** 从点分组件名生成要尝试的 Props 类型名；没有点分路径时返回空。 */
function componentTypeCandidates(componentName: string): string[] {
  let nameParts = componentName.split(".").slice(1);
  if (nameParts.length === 0) return [];
  let lastPart = nameParts[nameParts.length - 1];
  return [...new Set([nameParts.join(""), lastPart, lastPart + "Root"])];
}
/** 类型源码的括号嵌套是否超过预算。 */
function typeExpressionTooDeep(items: string): boolean {
  let nestingDepth = 0;
  for (let position = 0; position < items.length; position++) {
    let charCode = items.charCodeAt(position);
    if (charCode === 40 || charCode === 91 || charCode === 123) {
      if (++nestingDepth > ComponentsDeclarationResolverLimit) return true;
    } else
      (charCode === 41 || charCode === 93 || charCode === 125) && nestingDepth > 0 && nestingDepth--;
  }
  return false;
}
export {
  ComponentsDeclarationResolverDelayMs,
  ComponentsDeclarationResolverElementCache,
  ComponentsDeclarationResolverLimit,
  ComponentsDeclarationResolverNameTypeValueValues,
  componentTypeCandidates,
  filterEditableInferredProps,
  getTypeDeclarationResolver,
  inferComponentProps,
  inferPropsFromDeclarations,
  typeExpressionTooDeep,
};
