/** Restored application module; prepare first, initialize in original order. */
import { getEditCount, subscribeEditCount } from "../platform/edit-count";
import { hasRoomCapability, publishRoomPresence } from "../platform/file-content";

type DesignContextFieldValue = boolean | null | number | string | unknown[] | { text?: string };
type DesignContextFields = Record<string, DesignContextFieldValue>;
interface SanitizedDesignContextFields {
  full: Record<string, unknown>;
  lean: Record<string, unknown>;
}
interface DesignContextPublisher {
  report(fields: DesignContextFields): void;
  dispose(): void;
}
const maxDesignContextBytes: number = 3072;
const maxDesignContextFields: number = 20;
const maxDesignContextSelectionItems: number = 5;
const defaultDesignContextLabelLength: number = 60;
const maxDesignContextValueBytes: number = 400;
const maxDesignContextIdLength: number = 256;
const designContextFieldNamePattern: RegExp = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;
const reservedDesignContextFields: string[] = ["edits"];
const designContextIdPattern: RegExp = /^(?:[A-Za-z0-9_./#:@+!~*'()-]|%[0-9A-Fa-f]{2})*$/;
const forbiddenDesignContextIdCodepoints: RegExp =
  /[\p{Cc}\p{Co}\p{Cs}]|[^\P{Cf}\u200C\u200D]|["`<>\\\p{Zl}\p{Zp}]/u;
const forbiddenDesignContextLabelCharacters: RegExp =
  /[<>"`\\]|[^\P{Cf}\u200C\u200D]|[\p{Co}\u034F\u115F\u1160\u17B4\u17B5\u2065\u2800\u3164\uFFA0\uFFFC\uFFFD\u{16FE4}\u{1D159}]/u;
const blankDesignContextLabelPattern: RegExp =
  /^[ \u200C\u200D\p{Variation_Selector}]*$/u;
const extendedPictographicPattern: RegExp = /\p{Extended_Pictographic}/u;
function isValidDesignContextId(contextId?: unknown): boolean {
  if (
    typeof contextId != "string" ||
    contextId.length > maxDesignContextIdLength ||
    !designContextIdPattern.test(contextId)
  )
    return false;
  try {
    return !forbiddenDesignContextIdCodepoints.test(
      decodeURIComponent(contextId).normalize("NFKD"),
    );
  } catch {
    return false;
  }
}
function normalizedSingleContextCharacter(character: string): string {
  let normalized: string = character.normalize("NFKD");
  return [...normalized].length === 1 ? normalized : character;
}
function isUnicodeTagCodepoint(codepoint?: number): boolean {
  return (
    codepoint !== undefined && codepoint >= 917536 && codepoint <= 917631
  );
}
function isForbiddenContextCodepoint(codepoint: number): boolean {
  return (
    (codepoint >= 55296 && codepoint <= 57343) ||
    (codepoint & 65534) === 65534 ||
    (codepoint >= 64976 && codepoint <= 65007) ||
    (codepoint >= 65520 && codepoint <= 65528) ||
    (codepoint >= 917504 && codepoint <= 921599)
  );
}
function sanitizeDesignContextText(
  rawText: unknown,
  limit: number = defaultDesignContextLabelLength,
): string {
  let text: string = "",
    charCount: number = 0,
    hasPendingSpace: boolean = false,
    appendCharacter: (character: string, nextCharacter: string) => boolean = (character: string, nextCharacter: string): boolean => {
      let codepoint: number = character.codePointAt(0) ?? 0;
      return codepoint <= 32 ||
        (codepoint >= 127 && codepoint <= 160) ||
        /\s/u.test(character)
        ? ((hasPendingSpace = text !== ""), false)
        : isForbiddenContextCodepoint(codepoint) ||
            forbiddenDesignContextLabelCharacters.test(character)
          ? false
          : forbiddenDesignContextLabelCharacters.test(
                normalizedSingleContextCharacter(character),
              ) ||
              (isUnicodeTagCodepoint(nextCharacter.codePointAt(0)) &&
                extendedPictographicPattern.test(character))
            ? ((hasPendingSpace = text !== ""), false)
            : (hasPendingSpace && ((text += " "), (charCount += 1), (hasPendingSpace = false)),
              (text += character),
              (charCount += 1),
              charCount > limit);
    },
    previousCharacter: string = "";
  // 断言依据：调用方传的是文本内容。
  for (let nextChar of (rawText as string).normalize("NFC")) {
    if (previousCharacter !== "" && appendCharacter(previousCharacter, nextChar)) {
      previousCharacter = "";
      break;
    }
    previousCharacter = nextChar;
  }
  previousCharacter !== "" && appendCharacter(previousCharacter, "");
  return blankDesignContextLabelPattern.test(text)
    ? ""
    : charCount <= limit
      ? text
      : [...text]
          .slice(0, limit - 1)
          .join("")
          .trimEnd() + "\u2026";
}
function sanitizeDesignContextSelection(selection: ReadonlyArray<Record<string, unknown>>): Array<Record<string, unknown>> {
  return selection
    .filter(
      (item: Record<string, unknown>): boolean =>
        typeof item == "object" &&
        item !== null &&
        isValidDesignContextId(item.id),
    )
    .slice(-maxDesignContextSelectionItems)
    .map(({ id: id, kind: kind, label: label }: Record<string, unknown>): Record<string, unknown> => {
      let selectionItem: Record<string, unknown> = {
        id: id,
      };
      isValidDesignContextId(kind) && (selectionItem.kind = kind);
      let sanitizedLabel: string =
        typeof label == "string" ? sanitizeDesignContextText(label) : "";
      sanitizedLabel !== "" && (selectionItem.label = sanitizedLabel);
      return selectionItem;
    });
}
function sanitizeDesignContextFields(fields: DesignContextFields): SanitizedDesignContextFields {
  let fullFields: Record<string, unknown> = {},
    leanFields: Record<string, unknown> = {};
  for (let fieldName of Object.keys(fields)) {
    if (
      !designContextFieldNamePattern.test(fieldName) ||
      fieldName === "prototype" ||
      fieldName in Object.prototype ||
      reservedDesignContextFields.includes(fieldName)
    )
      continue;
    let fieldValue: DesignContextFieldValue = fields[fieldName];
    if (typeof fieldValue == "boolean" || fieldValue === null)
      fullFields[fieldName] = leanFields[fieldName] = fieldValue;
    else if (typeof fieldValue == "number")
      fullFields[fieldName] = leanFields[fieldName] = Number.isSafeInteger(fieldValue)
        ? fieldValue
        : null;
    else if (Array.isArray(fieldValue)) {
      let listValue: unknown[] = fieldValue;
      listValue.some(
        (item: unknown): boolean =>
          typeof item == "object" && item !== null,
      )
        // 断言依据：上面的 some 已确认列表里有对象项，选择项随后逐项校验 id。
        ? (fullFields[fieldName] = sanitizeDesignContextSelection(listValue as ReadonlyArray<Record<string, unknown>>))
        : (fullFields[fieldName] = leanFields[fieldName] =
            listValue
              .filter(isValidDesignContextId)
              .slice(-maxDesignContextFields));
    } else if (typeof fieldValue == "object") {
      let textValue: string =
        typeof fieldValue.text == "string"
          ? sanitizeDesignContextText(fieldValue.text)
          : "";
      textValue !== "" && (fullFields[fieldName] = textValue);
    } else
      fullFields[fieldName] = leanFields[fieldName] = isValidDesignContextId(fieldValue)
        ? fieldValue
        : null;
  }
  return {
    full: fullFields,
    lean: leanFields,
  };
}
function createDesignContextPublisher(): DesignContextPublisher {
  let isDisabled: boolean = !hasRoomCapability(),
    latestContext: SanitizedDesignContextFields | null = null,
    lastFullJson: string = "",
    lastLeanJson: string = "",
    lastPublishedJson: string = "",
    isPublishing: boolean = false,
    hasWarnedOverflow: boolean = false,
    isDisposed: boolean = false,
    flushTimer: ReturnType<typeof setTimeout> | undefined,
    needsRetry: boolean = false,
    unsubscribeEditCount: () => void = (): void => {};
  isDisabled ||
    (unsubscribeEditCount = subscribeEditCount((): void => {
      flush();
    }));
  function withEditCount(fields: Record<string, unknown>): Record<string, unknown> {
    let editCount: number = getEditCount();
    return editCount > 0
      ? {
          ...fields,
          edits: editCount,
        }
      : fields;
  }
  let fitsByteLimit: (json: string) => boolean = (json: string): boolean =>
    new TextEncoder().encode(json).length <= maxDesignContextBytes;
  function pickPublishableView(fieldSets: SanitizedDesignContextFields): { view: Record<string, unknown> | null; json: string } {
    // 三组候选字段集都是普通对象。
    for (let candidateView of [
      withEditCount(fieldSets.full),
      withEditCount(fieldSets.lean),
      fieldSets.lean,
    ] as Record<string, unknown>[]) {
      let candidateJson: string = JSON.stringify(candidateView);
      if (fitsByteLimit(candidateJson))
        return {
          view: candidateView,
          json: candidateJson,
        };
    }
    return {
      view: null,
      json: "",
    };
  }
  function scheduleFlush(): void {
    clearTimeout(flushTimer);
    flushTimer = setTimeout((): void => {
      flush();
    }, maxDesignContextValueBytes);
  }
  async function flush(): Promise<void> {
    clearTimeout(flushTimer);
    flushTimer = undefined;
    if (isDisabled || isPublishing || latestContext === null) return;
    isPublishing = true;
    let { view: view, json: json }: { view: Record<string, unknown> | null; json: string } = pickPublishableView(latestContext);
    view === null &&
      !hasWarnedOverflow &&
      ((hasWarnedOverflow = true),
      console.warn(
        "appifact presence: context over 3 KiB \u2014 cleared, not published",
      ));
    let fullJsonBefore: string = JSON.stringify(withEditCount(latestContext.full)),
      leanJsonBefore: string = lastLeanJson,
      editCountBefore: number = getEditCount();
    try {
      if (json === lastPublishedJson) return;
      let publishResult: "ok" | "retry" | "off" = await publishRoomPresence({
        context: view,
      });
      publishResult === "off" &&
        ((isDisabled = true),
        unsubscribeEditCount(),
        !isDisposed &&
          lastPublishedJson !== "" &&
          publishRoomPresence({
            context: null,
          }));
      publishResult === "ok" && (lastPublishedJson = json);
      needsRetry = publishResult === "retry";
    } finally {
      isPublishing = false;
      latestContext !== null &&
        JSON.stringify(withEditCount(latestContext.full)) !== fullJsonBefore &&
        (lastLeanJson === leanJsonBefore && getEditCount() === editCountBefore
          ? flushTimer === undefined && scheduleFlush()
          : flush());
    }
  }
  return {
    report(fields: DesignContextFields): void {
      if (isDisabled) return;
      let sanitized: SanitizedDesignContextFields = sanitizeDesignContextFields(fields),
        fullJson: string = JSON.stringify(sanitized.full);
      if (fullJson === lastFullJson) {
        needsRetry && flushTimer === undefined && flush();
        return;
      }
      let leanJson: string = JSON.stringify(sanitized.lean),
        isLeanOnlyChange: boolean = !needsRetry && latestContext !== null && leanJson === lastLeanJson;
      latestContext = sanitized;
      lastFullJson = fullJson;
      lastLeanJson = leanJson;
      isLeanOnlyChange ? scheduleFlush() : flush();
    },
    dispose(): void {
      clearTimeout(flushTimer);
      unsubscribeEditCount();
      !isDisabled &&
        (lastPublishedJson !== "" || isPublishing) &&
        publishRoomPresence({
          context: null,
        });
      latestContext = null;
      isDisabled = isDisposed = true;
    },
  };
}
export {
  blankDesignContextLabelPattern,
  createDesignContextPublisher,
  defaultDesignContextLabelLength,
  designContextFieldNamePattern,
  designContextIdPattern,
  extendedPictographicPattern,
  forbiddenDesignContextIdCodepoints,
  forbiddenDesignContextLabelCharacters,
  isForbiddenContextCodepoint,
  isUnicodeTagCodepoint,
  isValidDesignContextId,
  maxDesignContextBytes,
  maxDesignContextFields,
  maxDesignContextIdLength,
  maxDesignContextSelectionItems,
  maxDesignContextValueBytes,
  normalizedSingleContextCharacter,
  reservedDesignContextFields,
  sanitizeDesignContextFields,
  sanitizeDesignContextSelection,
  sanitizeDesignContextText,
};
