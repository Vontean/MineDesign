/** Restored application module; prepare first, initialize in original order. */
import { parseStyleDeclarations } from "../css/declarations";
import { DcTplAttribute } from "../html/authoring";
import { parseDcHtmlDocument, replaceDcTemplate } from "../html/dc-document";
import { getDcPropsJson, setDcPropsJson, setDcScript } from "../html/dc-props";
import { DcEditorModel } from "./dc-editor-model";
import { ModelPublishingHandler } from "./publishing";
import type { DcEditorModelInstance } from "./dc-editor-model";
import type { EditorModelOptions, ParsedDcDocument, StyleDeclaration } from "../../contracts/editor-model";

/** 三方合并里的一处字段变化。 */
interface MergeChange {
  tid: number;
  tag: string;
  kind: "attr" | "style" | "text" | "props-key";
  name: string;
  from: unknown;
  to: unknown;
  theirs?: unknown;
}

/** 三方合并的守卫与冲突摘要。 */
interface MergeGuard {
  baseTheirs: boolean;
  baseMine: boolean;
}

/** 模板合并结果。 */
interface MergeTemplatesResult {
  ok: boolean;
  merged?: string;
  why?: string;
  applied: MergeChange[];
  overlaps: MergeChange[];
  guard: MergeGuard;
}

/** 文档各区域分别来自哪一侧。 */
interface MergeRegions {
  template: string;
  script: string;
  outer: string;
}

/** 整份文档合并结果。 */
interface MergeDocumentsResult extends MergeTemplatesResult {
  regions: MergeRegions;
}

/** 模板、脚本、data-props 与外围标记。 */
interface DocumentRegions {
  template: string;
  js: string;
  props: string | null;
  outer: string;
}

const ModelThreeWayMergeSCRIPTSTYLETEXTAREASet = new Set([
  "SCRIPT",
  "STYLE",
  "TEXTAREA",
  "TITLE",
]);
const classifyThreeWayChange = (
  base: unknown,
  mine: unknown,
  theirs: unknown,
): "same" | "theirs" | "mine" | "both" =>
  mine === theirs
    ? mine === base
      ? "same"
      : "theirs"
    : mine === base
      ? "theirs"
      : theirs === base
        ? "mine"
        : "both";
function describeMergeField(source: unknown): string {
  // 回调与测试替身都传入合并变化对象。
  return (source as MergeChange).kind === "text"
// 回调与测试替身总是传入合并变化对象。
    ? "the text of " + ModelPublishingHandler((source as MergeChange).tag)
// 回调与测试替身总是传入合并变化对象。
    : (source as MergeChange).kind === "props-key"
// 回调与测试替身总是传入合并变化对象。
      ? "the \u201C" + (source as MergeChange).name + "\u201D setting"
      : "the " +
// 回调与测试替身总是传入合并变化对象。
        (source as MergeChange).name.replace(/^style:/, "") +
        " of " +
// 回调与测试替身总是传入合并变化对象。
        ModelPublishingHandler((source as MergeChange).tag);
}
function sameModelStructure(baseModel: DcEditorModelInstance, otherModel: DcEditorModelInstance): boolean {
  if (!baseModel.sameSkeleton(otherModel)) return false;
  let value = baseModel.elementCount();
  for (let index = 0; index < value; index++)
    if (baseModel.parentTid(index) !== otherModel.parentTid(index)) return false;
  return true;
}
function elementAttributeMap(element: Element): Map<string, string> {
  let entries = new Map<string, string>();
  for (let attribute of [...element.attributes])
    attribute.name !== DcTplAttribute &&
      attribute.name !== "style" &&
      entries.set(attribute.name, attribute.value);
  return entries;
}
function elementStyleMap(element: Element): Map<string, string> {
  let entries = new Map<string, string>();
  // CSS 解析结果是声明列表。
  for (let declaration of parseStyleDeclarations(
    element.getAttribute("style"),
// CSS 解析结果是声明列表。
  ) as StyleDeclaration[])
    entries.set(declaration.prop, declaration.value);
  return entries;
}
function elementTextSlots(element: Element): string[] {
  let slots = [""];
  for (let childNode of [...element.childNodes])
    childNode.nodeType === 1
      ? slots.push("")
      : childNode.nodeType === 3 &&
        (slots[slots.length - 1] += childNode.nodeValue ?? "");
  return slots;
}
function replaceElementTextSlot(
  element: Element,
  slotIndex: number,
  slotText: string,
): void {
  let index = 0,
    hasInserted = false;
  for (let childNode of [...element.childNodes]) {
    if (childNode.nodeType === 1) {
      index === slotIndex &&
        !hasInserted &&
        slotText !== "" &&
        (element.insertBefore(
          element.ownerDocument.createTextNode(slotText),
          childNode,
        ),
        (hasInserted = true));
      index += 1;
      continue;
    }
    childNode.nodeType !== 3 ||
      index !== slotIndex ||
      (!hasInserted && slotText !== ""
        ? ((childNode.nodeValue = slotText), (hasInserted = true))
        : childNode.remove());
  }
  !hasInserted &&
    slotText !== "" &&
    index === slotIndex &&
    element.appendChild(element.ownerDocument.createTextNode(slotText));
}
function mergeDcTemplates(
  baseHtml: string,
  mineHtml: string,
  theirsHtml: string,
  modelOptions?: EditorModelOptions,
): MergeTemplatesResult {
  let appliedChanges: MergeChange[] = [],
    overlaps: MergeChange[] = [],
    guard: MergeGuard = {
      baseTheirs: false,
      baseMine: false,
    },
    fail = (reason?: string): MergeTemplatesResult => ({
      ok: false,
      why: reason,
      applied: [],
      overlaps: [],
      guard: guard,
    });
  try {
    if (mineHtml === baseHtml)
      return {
        ok: true,
        merged: theirsHtml,
        applied: appliedChanges,
        overlaps: overlaps,
        guard: {
          baseTheirs: true,
          baseMine: true,
        },
      };
    if (theirsHtml === baseHtml || theirsHtml === mineHtml)
      return {
        ok: true,
        merged: mineHtml,
        applied: appliedChanges,
        overlaps: overlaps,
        guard: {
          baseTheirs: true,
          baseMine: true,
        },
      };
    let baseModel = new DcEditorModel(baseHtml, modelOptions),
      mineModel = new DcEditorModel(mineHtml, modelOptions),
      theirsModel = new DcEditorModel(theirsHtml, modelOptions);
    guard.baseTheirs = sameModelStructure(baseModel, theirsModel);
    guard.baseMine = sameModelStructure(baseModel, mineModel);
    if (!guard.baseTheirs)
      return fail(
        "their version added, removed, moved or retagged elements",
      );
    if (!guard.baseMine)
      return fail("my edit added, removed, moved or retagged elements");
    if (
      baseModel.rootText() !== mineModel.rootText() &&
      baseModel.rootText() !== theirsModel.rootText() &&
      mineModel.rootText() !== theirsModel.rootText()
    )
      return fail("both sides changed text at the template root");
    let elementTotal = baseModel.elementCount();
    for (let index = 0; index < elementTotal; index++) {
      // elementCount 覆盖的序号一定有元素。
      let baseElement = baseModel.element(index) as Element,
// 上面的 nodeType 检查保证这是元素节点。
        mineElement = mineModel.element(index) as Element,
// 上面的 nodeType 检查保证这是元素节点。
        theirsElement = theirsModel.element(index) as Element,
        tagName = baseElement.tagName.toLowerCase(),
        baseAttributes = elementAttributeMap(baseElement),
        mineAttributes = elementAttributeMap(mineElement),
        theirsAttributes = elementAttributeMap(theirsElement);
      for (let attributeName of new Set([
        ...baseAttributes.keys(),
        ...mineAttributes.keys(),
      ])) {
        let baseAttribute: string | null = baseAttributes.get(attributeName) ?? null,
          mineAttribute: string | null = mineAttributes.get(attributeName) ?? null,
          theirsAttribute: string | null = theirsAttributes.get(attributeName) ?? null;
        if (baseAttribute === mineAttribute || mineAttribute === theirsAttribute) continue;
        let attributeChange: MergeChange = {
          tid: index,
          tag: tagName,
          kind: "attr",
          name: attributeName,
          from: baseAttribute,
          to: mineAttribute,
        };
        theirsAttribute !== baseAttribute &&
          overlaps.push({
            ...attributeChange,
            theirs: theirsAttribute,
          });
        mineAttribute === null
          ? theirsElement.removeAttribute(attributeName)
          : theirsElement.setAttribute(attributeName, mineAttribute);
        appliedChanges.push(attributeChange);
      }
      let baseStyles = elementStyleMap(baseElement),
        mineStyles = elementStyleMap(mineElement),
        theirsStyles = elementStyleMap(theirsElement);
      for (let styleName of new Set([
        ...baseStyles.keys(),
        ...mineStyles.keys(),
      ])) {
        let baseStyle: string | null = baseStyles.get(styleName) ?? null,
          mineStyle: string | null = mineStyles.get(styleName) ?? null,
          theirsStyle: string | null = theirsStyles.get(styleName) ?? null;
        if (baseStyle === mineStyle || mineStyle === theirsStyle) continue;
        let styleChange: MergeChange = {
          tid: index,
          tag: tagName,
          kind: "style",
          name: styleName,
          from: baseStyle,
          to: mineStyle,
        };
        theirsStyle !== baseStyle &&
          overlaps.push({
            ...styleChange,
            theirs: theirsStyle,
          });
        theirsModel.setStyleProperty(index, styleName, mineStyle);
        appliedChanges.push(styleChange);
      }
      let baseSlots = elementTextSlots(baseElement),
        mineSlots = elementTextSlots(mineElement),
        theirsSlots = elementTextSlots(theirsElement);
      if (
        baseSlots.length !== mineSlots.length ||
        baseSlots.length !== theirsSlots.length
      )
        return fail(
          "text and elements are interleaved differently in <" +
            tagName +
            ">",
        );
      for (let slotIndex = 0; slotIndex < baseSlots.length; slotIndex++) {
        if (
          baseSlots[slotIndex] === mineSlots[slotIndex] ||
          mineSlots[slotIndex] === theirsSlots[slotIndex]
        )
          continue;
        if (
          ModelThreeWayMergeSCRIPTSTYLETEXTAREASet.has(baseElement.tagName) &&
          theirsSlots[slotIndex] !== baseSlots[slotIndex]
        )
          return fail("both sides rewrote the <" + tagName + "> body");
        let textChange: MergeChange = {
          tid: index,
          tag: tagName,
          kind: "text",
          name: String(slotIndex),
          from: baseSlots[slotIndex],
          to: mineSlots[slotIndex],
        };
        theirsSlots[slotIndex] !== baseSlots[slotIndex] &&
          overlaps.push({
            ...textChange,
            theirs: theirsSlots[slotIndex],
          });
        replaceElementTextSlot(theirsElement, slotIndex, mineSlots[slotIndex]);
        appliedChanges.push(textChange);
      }
    }
    let mergedHtml = theirsModel.serialize();
    mineModel.rootText() !== baseModel.rootText() &&
      theirsModel.rootText() === baseModel.rootText() &&
      appliedChanges.length === 0 &&
      (mergedHtml = mineHtml);
    return {
      ok: true,
      merged: mergedHtml,
      applied: appliedChanges,
      overlaps: overlaps,
      guard: guard,
    };
  } catch (error) {
    return fail(
      "the merge threw: " +
        (error instanceof Error ? error.message : String(error)),
    );
  }
}
function splitDcDocumentRegions(html: string): DocumentRegions | null {
  let parsedDocument: ParsedDcDocument | null = parseDcHtmlDocument(html);
  if (!parsedDocument) return null;
  let propsJson: string | null = getDcPropsJson(html),
    outerHtml: string = replaceDcTemplate(html, parsedDocument, ""),
    outerDocument: ParsedDcDocument | null = parseDcHtmlDocument(outerHtml);
  outerDocument?.jsMatch && (outerHtml = setDcScript(outerHtml, outerDocument, ""));
  propsJson !== null &&
    (outerHtml = setDcPropsJson(outerHtml, "{}") ?? outerHtml);
  return {
    template: parsedDocument.template,
    js: parsedDocument.js,
    props: propsJson,
    outer: outerHtml,
  };
}
function mergeDcProps(
  baseProps: string | null,
  mineProps: string | null,
  theirsProps: string | null,
  appliedChanges: MergeChange[],
  overlaps: MergeChange[],
): string | undefined {
  let parsePropsObject = (propsText: string | null): Record<string, unknown> | null => {
      if (propsText === null) return {};
      try {
        let parsed: unknown = JSON.parse(propsText);
        // 下面的判断确认解析结果是普通对象。
        return parsed !== null &&
          typeof parsed == "object" &&
          !Array.isArray(parsed)
// 上面的判断保证这是普通对象。
          ? parsed as Record<string, unknown>
          : null;
      } catch {
        return null;
      }
    },
    baseObject = parsePropsObject(baseProps),
    mineObject = parsePropsObject(mineProps),
    theirsObject = parsePropsObject(theirsProps);
  if (baseObject === null || mineObject === null || theirsObject === null) return;
  let serializeProp = (propValue: unknown): string | null =>
      propValue === undefined ? null : JSON.stringify(propValue),
    mergedObject: Record<string, unknown> = {
      ...theirsObject,
    };
  for (let propKey of new Set([
    ...Object.keys(baseObject),
    ...Object.keys(mineObject),
  ])) {
    let baseValue = serializeProp(baseObject[propKey]),
      mineValue = serializeProp(mineObject[propKey]),
      theirsValue = serializeProp(theirsObject[propKey]);
    if (baseValue === mineValue || mineValue === theirsValue) continue;
    let propChange: MergeChange = {
      tid: -1,
      tag: "script",
      kind: "props-key",
      name: propKey,
      from: baseValue,
      to: mineValue,
    };
    theirsValue !== baseValue &&
      overlaps.push({
        ...propChange,
        theirs: theirsValue,
      });
    mineValue === null ? delete mergedObject[propKey] : (mergedObject[propKey] = mineObject[propKey]);
    appliedChanges.push(propChange);
  }
  return JSON.stringify(mergedObject);
}
function mergeDcDocuments(
  baseHtml: string,
  mineHtml: string,
  theirsHtml: string,
): MergeDocumentsResult {
  let regions: MergeRegions = {
      template: "same",
      script: "same",
      outer: "same",
    },
    fail = (reason?: string, extraFields?: { guard: MergeGuard } | undefined): MergeDocumentsResult => ({
      ok: false,
      why: reason,
      applied: [],
      overlaps: [],
      guard: {
        baseTheirs: false,
        baseMine: false,
      },
      ...extraFields,
      regions: regions,
    });
  try {
    if (mineHtml === baseHtml || mineHtml === theirsHtml)
      return {
        ok: true,
        merged: theirsHtml,
        applied: [],
        overlaps: [],
        guard: {
          baseTheirs: true,
          baseMine: true,
        },
        regions: {
          template: "theirs",
          script: "theirs",
          outer: "theirs",
        },
      };
    if (theirsHtml === baseHtml)
      return {
        ok: true,
        merged: mineHtml,
        applied: [],
        overlaps: [],
        guard: {
          baseTheirs: true,
          baseMine: true,
        },
        regions: {
          template: "mine",
          script: "mine",
          outer: "mine",
        },
      };
    let baseRegions = splitDcDocumentRegions(baseHtml),
      mineRegions = splitDcDocumentRegions(mineHtml),
      theirsRegions = splitDcDocumentRegions(theirsHtml);
    if (!baseRegions || !mineRegions || !theirsRegions)
      return fail("not a parseable .dc.html on every side");
    let appliedChanges: MergeChange[] = [],
      overlaps: MergeChange[] = [],
      guard: MergeGuard = {
        baseTheirs: true,
        baseMine: true,
      },
      scriptChange = classifyThreeWayChange(
        baseRegions.js,
        mineRegions.js,
        theirsRegions.js,
      );
    if (scriptChange === "both")
      return fail("both sides rewrote the logic script");
    regions.script = scriptChange;
    let outerChange = classifyThreeWayChange(
      baseRegions.outer,
      mineRegions.outer,
      theirsRegions.outer,
    );
    if (outerChange === "both")
      return fail(
        "both sides changed the document outside the template (head or script tag)",
      );
    let propsChange = classifyThreeWayChange(
        baseRegions.props,
        mineRegions.props,
        theirsRegions.props,
      ),
      mergedProps: string | null | undefined = propsChange === "mine" ? mineRegions.props : theirsRegions.props;
    if (
      propsChange === "both" &&
      ((mergedProps = mergeDcProps(
        baseRegions.props,
        mineRegions.props,
        theirsRegions.props,
        appliedChanges,
        overlaps,
      )),
      mergedProps === undefined)
    )
      return fail(
        "both sides changed data-props and one of them is not a JSON object",
      );
    regions.outer =
      propsChange === "both"
        ? "merged"
        : outerChange === "same"
          ? propsChange === "same"
            ? "same"
            : propsChange
          : outerChange === propsChange || propsChange === "same"
            ? outerChange
            : "merged";
    let template: string = theirsRegions.template,
      templateChange = classifyThreeWayChange(
        baseRegions.template,
        mineRegions.template,
        theirsRegions.template,
      );
    regions.template = templateChange === "both" ? "merged" : templateChange;
    if (templateChange === "mine") template = mineRegions.template;
    else if (templateChange === "both") {
      let templateMerge = mergeDcTemplates(
        baseRegions.template,
        mineRegions.template,
        theirsRegions.template,
      );
      guard = templateMerge.guard;
      if (!templateMerge.ok || templateMerge.merged === undefined)
        return fail(templateMerge.why ?? "the template could not be merged", {
          guard: guard,
        });
      template = templateMerge.merged;
      appliedChanges.push(...templateMerge.applied);
      overlaps.push(...templateMerge.overlaps);
    }
    let composedHtml: string = outerChange === "mine" ? mineHtml : theirsHtml,
      keptDocument: ParsedDcDocument | null = parseDcHtmlDocument(composedHtml);
    if (!keptDocument) return fail("the kept document did not parse");
    composedHtml = replaceDcTemplate(composedHtml, keptDocument, template);
    let keptScript: string = scriptChange === "mine" ? mineRegions.js : theirsRegions.js,
      composedDocument: ParsedDcDocument | null = parseDcHtmlDocument(composedHtml);
    if (!composedDocument) return fail("the composed document did not parse");
    composedDocument.js !== keptScript &&
      (composedHtml = setDcScript(composedHtml, composedDocument, keptScript));
    getDcPropsJson(composedHtml) !== (mergedProps ?? null) &&
      mergedProps !== null &&
      mergedProps !== undefined &&
      (composedHtml = setDcPropsJson(composedHtml, mergedProps) ?? composedHtml);
    let roundTrip = splitDcDocumentRegions(composedHtml);
    return !roundTrip || roundTrip.template !== template || roundTrip.js !== keptScript
      ? fail("the composed document did not round-trip")
      : {
          ok: true,
          merged: composedHtml,
          applied: appliedChanges,
          overlaps: overlaps,
          guard: guard,
          regions: regions,
        };
  } catch (error) {
    return fail(
      "the merge threw: " +
        (error instanceof Error ? error.message : String(error)),
    );
  }
}
export {
  classifyThreeWayChange,
  describeMergeField,
  elementAttributeMap,
  elementStyleMap,
  elementTextSlots,
  mergeDcDocuments,
  mergeDcProps,
  mergeDcTemplates,
  ModelThreeWayMergeSCRIPTSTYLETEXTAREASet,
  replaceElementTextSlot,
  sameModelStructure,
  splitDcDocumentRegions,
};
