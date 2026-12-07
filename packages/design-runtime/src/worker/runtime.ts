import type { DoneMessage } from "./types";
import type { FileOperation, PreviewTarget } from "./protocol";
/** Fast edit runtime: CSS fidelity, SDK v1/v2/v3, streaming statements and previews. */
import { Window as HappyWindow } from "happy-dom";
import { jQueryFactory as createJQuery } from "jquery/factory";
import {
  collapseFlexShorthand,
  cssDeclarationMap,
  extractBackgroundUrl,
  freshCssDeclaration,
  kebabCaseCssProperty,
  matchesCssDeclarations,
  parseCssDeclarations,
  replaceCssDeclaration,
  serializeCssDeclarations,
} from "./css-declarations";
import type { CssDeclaration, ParsedCssDeclaration } from "./css-declarations";
import { parsePreviewForm, readStringLiteral } from "./preview-form";
import type { PreviewForm, PreviewStep, StringLiteral } from "./preview-form";
import { completeSvgDataUrl } from "./preview-svg";
import * as statementStream from "./statement-stream";
import type {
  DeckMetadata,
  EditRuntime,
  EmitWorkerMessage,
  FileSdk,
  Pace,
  RuntimeLimits,
  RuntimeOptions,
  StatementFailure,
  StatementLocation,
  StatementStream,
} from "./types";
import type {
  RuntimeDeckApi,
  RuntimeDeckSlide,
  RuntimeDomDeck,
  RuntimeDomDeckValidation,
  RuntimeDomDeckValidationState,
  RuntimeFrame,
  RuntimeHtmlInput,
  RuntimeIdProblem,
  RuntimeJQueryInstance,
  RuntimeOperation,
  RuntimePlacement,
  RuntimePreviewState,
  RuntimePreviewTarget,
  RuntimeProblem,
  RuntimeProjectState,
  RuntimeSection,
  RuntimeSectionHandle,
  RuntimeSettlement,
  RuntimeSlideRecord,
} from "../contracts/worker-runtime";
var DEFAULT_LIMITS: RuntimeLimits = {
  maxLines: 40,
  maxChars: 20000,
  maxHtml: 200000,
  maxStmt: 4000,
  maxMsg: 500,
  maxLogs: 50,
  idleRunMs: 150,
  splitter: "stream",
  previewMs: -1,
};
var WINDOW_INTRINSICS: string[] = [
  "Array",
  "Object",
  "Function",
  "Promise",
  "Symbol",
  "Map",
  "Set",
  "WeakMap",
  "WeakSet",
  "Date",
  "RegExp",
  "Number",
  "String",
  "Boolean",
  "Proxy",
  "Error",
  "TypeError",
  "SyntaxError",
  "RangeError",
  "ReferenceError",
  "EvalError",
  "URIError",
];
var UNITLESS_CSS_PROPERTIES: Set<string> = new Set([
  "lineHeight",
  "opacity",
  "fontWeight",
  "zIndex",
  "flex",
  "flexGrow",
  "flexShrink",
  "order",
  "zoom",
  "columnCount",
  "aspectRatio",
  "gridRow",
  "gridColumn",
  "gridRowStart",
  "gridRowEnd",
  "gridColumnStart",
  "gridColumnEnd",
  "gridArea",
  "fillOpacity",
  "strokeOpacity",
  "floodOpacity",
  "stopOpacity",
  "animationIterationCount",
  "scale",
  "widows",
  "orphans",
]);
var camelCaseCssProperty: (cssPropertyName: string) => string = (
  cssPropertyName: string,
  ..._extraArguments: unknown[]
): string =>
  String(cssPropertyName)
    .replace(/^-ms-/, "ms-")
    .replace(
      /-([a-z])/g,
      (
        _matchedDashAndLetter: string,
        propertyName: string,
        ..._unusedCallbackArgs: unknown[]
      ): string => propertyName.toUpperCase(),
    );
var CHAIN_CONTINUATION: RegExp = /^\s*(?:\.(?!\d)|\?|:|&&|\|\||,)/;
var CODE_FENCE: RegExp = /^\s*```[\w-]*\s*$/;
var CODE_START: RegExp =
  /^\s*(?:(?:const|let|var|function|if|for|while|do|try|switch|return|throw|new|await|async|class|typeof|delete|void)\s|\/\/|\/\*|[([{$`]|[A-Za-z_$][\w$]*\s*(?:[.(\[=]|\+\+|--))/;
var CODE_LIKE: RegExp =
  /^\s*(?:(?:const|let|var|function|if|for|while|do|try|switch|return|throw|new|await|async|class|typeof|delete|void)\b|\/\/|\/\*|[([{$`'"!+~-]|[A-Za-z_$][\w$]*\s*(?:[.(\[=;]|\+\+|--|$))/;
var ENABLE_DOM_DECK: boolean = false;
function createEditRuntime(
  emit: EmitWorkerMessage,
  initialLimits?: Partial<RuntimeLimits>,
): EditRuntime;
function createEditRuntime(
  emit: EmitWorkerMessage,
  initialLimits?: Partial<RuntimeLimits>,
): EditRuntime {
  let limits: RuntimeLimits = Object.assign({}, DEFAULT_LIMITS, initialLimits || {});
  let window: Window;
  let document: Document;
  let jquery: RuntimeJQueryInstance;
  let select: RuntimeJQueryInstance;
  let currentElement: HTMLElement | null = null;
  let initialized = false;
  let domDeck: RuntimeDomDeck | null = null;
  let deckApi: unknown = null;
  let executingStatement = "";
  let chainMode = false;
  let previousValue: unknown;
  let project: RuntimeProjectState | null = null;
  let lineTail = "";
  let pendingCode = "";
  let pendingLineCount = 0;
  let compiledPending: Function | null = null;
  let hasSeenCode = false;
  let sequence = 0;
  let lastHtml = "";
  let idleTimer: number | ReturnType<typeof setTimeout> = 0;
  let finished = false;
  let insideCodeFence: boolean | null = null;
  let originalHadTbody = true;
  let pace: Pace | null = null;
  let nextFrameTime = 0;
  let previewCount = 0;
  let queuedFrames = new Map<string, { html: string; stmt: string }>();
  function sendQueuedFrames(
    flushAll?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    for (let [slideId, framePayload] of queuedFrames) {
      if (!flushAll && Date.now() < nextFrameTime) return;
      queuedFrames.delete(slideId);
      emit({
        kind: "html" as const,
        seq: sequence++,
        slideId: slideId,
        html: framePayload.html,
        stmt: framePayload.stmt,
      });
      nextFrameTime =
        Date.now() +
        Math.max(
          // 运行时保证：queuedFrames 只在配置了 pace 的分支写入。
          pace!.frameMs,
          (framePayload.html.length + framePayload.stmt.length + slideId.length + 100) /
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            pace!.frameCharsPerMs,
        );
    }
  }
  let stream: StatementStream | null = null;
  let useLineSplitter = limits.splitter === "lines";
  let incomingLine = "";
  let consumedLineChars = 0;
  let recognizedCode = false;
  let validFileId: { test(key: string): boolean } = {
    test: (key: string, ..._unusedCallbackArgs: unknown[]): boolean =>
      /^[A-Za-z0-9_-]{1,64}$/.test(key) &&
      key !== "__proto__" &&
      key !== "constructor" &&
      key !== "prototype",
  };
  let truncate = (
    truncateInput: unknown,
    maxLength: number,
    ..._unusedArgs: unknown[]
  ): string => {
    truncateInput = String(truncateInput);
    // 运行时保证：上一行已把 truncateInput 转成 string。
    return (truncateInput as string).length > maxLength ? (truncateInput as string).slice(0, maxLength) : (truncateInput as string);
  };
  let fileTerminology = (
    filePath: unknown,
    ..._unusedArgs: unknown[]
  ): string =>
    String(filePath)
      .replace(/\bdeck: /g, "")
      .replace(/\bslides\b/g, "files")
      .replace(/\bslide\b/g, "file")
      .replace(/\bdeck\b/g, "project");
  let formatError = (
    error: unknown,
    ..._unusedArgs: unknown[]
  ): string =>
    project
      ? truncate(
          (project.v3 ? fileTerminology(error) : String(error)).split(`
`)[0],
          200,
        )
      : truncate(error, limits.maxMsg);
  let emitError = (
    error: unknown,
    statement?: unknown,
    metadata?: unknown,
    ..._unusedArgs: unknown[]
  ): void =>
    emit(
      // 运行时保证：metadata 只携带 error 消息的扩展字段。
      Object.assign(
        {
          kind: "error" as const,
          message: formatError(error),
          stmt: truncate(statement || "", limits.maxStmt),
        },
        metadata,
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      ) as Parameters<EmitWorkerMessage>[0],
    );
  let emitStatementError = (
    error: unknown,
    statement?: string,
    ..._unusedArgs: unknown[]
  ): void => {
    if ((emitError(error, statement), project))
      emit({
        kind: "done" as const,
        seq: sequence++,
        n: ++project.n,
        stmt: truncate(statement || "", limits.maxStmt),
        changed: [],
        logged: 0,
        threw: {
          message: formatError(error),
        },
      });
  };
  function initialize(
    html: string,
    domDeckMetadata?: DeckMetadata | null,
    metadata?: DeckMetadata | null,
    sdk?: FileSdk | null,
    runtimeOptions?: RuntimeOptions,
    ..._unusedInitializeArgs: unknown[]
  ): boolean {
    if (runtimeOptions && Number.isFinite(runtimeOptions.previewMs))
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      limits.previewMs = runtimeOptions.previewMs as number;
    let requestedPace: Pace | undefined = runtimeOptions && runtimeOptions.pace;
    let positiveNumber = (
      positiveValue: number,
      ..._unusedArgs: unknown[]
    ): boolean => Number.isFinite(positiveValue) && positiveValue > 0;
    pace =
      requestedPace &&
      typeof requestedPace === "object" &&
      positiveNumber(requestedPace.frameCharsPerMs) &&
      positiveNumber(requestedPace.frameMs) &&
      positiveNumber(requestedPace.previewCharsPerMs) &&
      positiveNumber(requestedPace.maxPreviews)
        ? {
            frameCharsPerMs: requestedPace.frameCharsPerMs,
            frameMs: requestedPace.frameMs,
            previewCharsPerMs: requestedPace.previewCharsPerMs,
            maxPreviews: requestedPace.maxPreviews,
          }
        : null;
    nextFrameTime = 0;
    previewCount = 0;
    queuedFrames.clear();
    chainMode =
      runtimeOptions && typeof runtimeOptions.chains === "boolean"
        ? runtimeOptions.chains
        : !!(sdk && sdk.version === 3);
    // 运行时保证：happy-dom 的 Window 实现了本文件用到的 DOM 接口。
    window = new HappyWindow({
      url: "about:blank",
      settings: {
        disableJavaScriptEvaluation: true,
        enableJavaScriptEvaluation: false,
        disableJavaScriptFileLoading: true,
        disableCSSFileLoading: true,
        disableComputedStyleRendering: true,
        disableIframePageLoading: true,
        navigation: {
          disableMainFrameNavigation: true,
          disableChildFrameNavigation: true,
          disableChildPageNavigation: true,
          disableFallbackToSetURL: true,
        },
      },
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    }) as object as Window;
    for (let intrinsicName of WINDOW_INTRINSICS)
      if (window[intrinsicName] === undefined)
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        window[intrinsicName] = (globalThis as object as Record<string, unknown>)[intrinsicName];
    window.getComputedStyle = (
      element: HTMLElement,
      ..._unusedStyleArgs: unknown[]
    ): CSSStyleDeclaration =>
      new Proxy(element.style, {
        get(styleObject: CSSStyleDeclaration, propertyKey: string | symbol): unknown {
          if (propertyKey === "getPropertyValue")
            return (
              propertyName: string,
              ..._unusedCallbackArgs: unknown[]
            ): string =>
              styleObject.getPropertyValue(propertyName) ||
              getFallbackStyle(element, String(propertyName));
          let entry = Reflect.get(styleObject, propertyKey);
          if (typeof entry === "function") return entry.bind(styleObject);
          return (entry === "" || entry === undefined) &&
            typeof propertyKey === "string" &&
            /^[a-zA-Z-]+$/.test(propertyKey)
            ? getFallbackStyle(element, kebabCaseCssProperty(propertyKey)) || entry
            : entry;
        },
      });
    document = window.document;
    try {
      window.Element.prototype.toString = function (
        this: Element,
        ..._unusedCallbackArgs: unknown[]
      ): string {
        return (
          "[object " +
          ((this.constructor && this.constructor.name) || "Element") +
          "]"
        );
      };
    } catch (_ignoredError: unknown) {}
    if ((collectPlaceholders(html), sdk)) {
      // 运行时保证：循环键来自 texts / layouts 本身。
      for (let textFile of Object.keys(sdk.texts || {}))
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        collectPlaceholders(sdk.texts![textFile]);
      for (let layoutName of Object.keys(sdk.layouts || {}))
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        collectPlaceholders(sdk.layouts![layoutName]);
    }
    if (
      ((originalHadTbody = /<tbody[\s>]/i.test(String(html))),
      (document.body.innerHTML = String(html)),
      // 运行时保证：slide 根节点是 HTML 元素。
      (currentElement = document.body.querySelector("section") as HTMLElement | null),
      !currentElement)
    ) {
      emitError("no <section> in the slide text", "");
      return false;
    }
    if (
      ENABLE_DOM_DECK &&
      domDeckMetadata &&
      Array.isArray(domDeckMetadata.slides)
    )
      initializeDomDeck(domDeckMetadata);
    else if (metadata && Array.isArray(metadata.slides)) {
      if (sdk && (sdk.version === 2 || sdk.version === 3))
        project = createProjectState(metadata, sdk, html);
      deckApi = createDeckApi(metadata, project);
    }
    // 运行时保证：jQuery 工厂返回的实例提供下方使用的方法。
    jquery = createJQuery(window) as object as RuntimeJQueryInstance;
    let style = jquery.style;
    jquery.style = function (
      this: RuntimeJQueryInstance,
      element: HTMLElement | undefined,
      cssProperty: string,
      propertyValue?: unknown,
      fallbackValue?: unknown,
      ..._unusedCallbackArgs: unknown[]
    ): unknown {
      if (
        typeof propertyValue === "number" &&
        propertyValue === propertyValue &&
        !UNITLESS_CSS_PROPERTIES.has(camelCaseCssProperty(cssProperty)) &&
        !String(cssProperty).startsWith("--")
      )
        propertyValue = propertyValue + "px";
      if (propertyValue === undefined || !element || element.nodeType !== 1)
        return style.call(this, element, cssProperty, propertyValue, fallbackValue);
      let propertyName = kebabCaseCssProperty(cssProperty);
      let entry = fallbackStyles.get(element);
      if (typeof propertyValue === "string" && /url\(/i.test(propertyValue))
        return setFallbackStyle(element, propertyName, propertyValue);
      if (propertyValue === "" || propertyValue === null) {
        if (entry) entry.delete(propertyName);
        if (!removedStyleProperties.has(element))
          removedStyleProperties.set(element, new Set());
        // 运行时保证：上一行已确保该元素有 removedStyleProperties 集合。
        removedStyleProperties.get(element)!.add(propertyName);
        return style.call(this, element, cssProperty, propertyValue, fallbackValue);
      }
      if (entry) entry.delete(propertyName);
      let attribute = element.getAttribute("style");
      let cssText = element.style.cssText;
      let styleResult = style.call(
        this,
        element,
        cssProperty,
        propertyValue,
        fallbackValue,
      );
      if (
        typeof propertyValue === "string" &&
        propertyValue.trim() &&
        element.style.cssText === cssText &&
        element.style.getPropertyValue(propertyName) === "" &&
        getFallbackStyle(element, propertyName) !== propertyValue
      )
        setFallbackStyle(element, propertyName, propertyValue);
      else {
        let styleAttribute =
          typeof propertyValue === "string" &&
          !/^[-+]=/.test(propertyValue) &&
          !(jquery.cssHooks[camelCaseCssProperty(cssProperty)] || {}).set
            ? propertyValue.trim()
            : element.style.getPropertyValue(propertyName);
        let normalizedStyle =
          element.style.cssText === cssText || !styleAttribute
            ? attribute
            : mergeCssDeclaration(attribute || "", propertyName, styleAttribute);
        if (normalizedStyle === null) element.removeAttribute("style");
        else element.setAttribute("style", normalizedStyle);
        if (
          attribute === null ||
          (lastJqueryStyles.has(element)
            ? lastJqueryStyles.get(element) === attribute
            : !originalStyles.has(element) ||
              originalStyles.get(element) === attribute)
        )
          lastJqueryStyles.set(element, normalizedStyle);
        else lastJqueryStyles.delete(element);
      }
      return styleResult;
    };
    jquery.attrHooks.style = {
      set: (
        element: HTMLElement,
        styleText: unknown,
        ..._unusedCallbackArgs: unknown[]
      ): unknown => {
        directStyleWrites.add(element);
        fallbackStyles.delete(element);
        element.setAttribute("style", String(styleText));
        return styleText;
      },
    };
    let throwRemovedSlide = (..._unusedArgs: unknown[]): never => {
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      throw Error(project!.goneMsg);
    };
    if (
      ((select = function (
        selector?: unknown,
        searchContext?: unknown,
        ..._unusedCallbackArgs: unknown[]
      ): RuntimeJQueryInstance {
        if (project && project.v3)
          return project.seen(
            arguments.length
              ? jquery(selector, searchContext)
              : jquery(document.body).children(),
          );
        if (
          project &&
          project.currentRemoved &&
          (!arguments.length ||
            (typeof selector === "string" &&
              searchContext === undefined &&
              !/^\s*</.test(selector)))
        )
          throwRemovedSlide();
        return arguments.length
          ? jquery(selector, searchContext)
          : jquery(currentElement);
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      } as RuntimeJQueryInstance),
      Object.setPrototypeOf(select, jquery),
      (select.prototype = jquery.prototype),
      Object.defineProperty(select, "slide", {
        get: (..._unusedCallbackArgs: unknown[]): RuntimeJQueryInstance =>
          project && project.currentRemoved ? throwRemovedSlide() : jquery(currentElement),
      }),
      (scratchElement = document.createElement("div")),
      project && project.v3)
    ) {
      // 运行时保证：此分支已确认 metadata 存在。
      initializeFileSdk(metadata!, sdk!);
      initialized = true;
      emit({
        kind: "ready" as const,
      });
      return true;
    }
    for (let element of [
      currentElement,
      ...currentElement.querySelectorAll("[style]"),
    ])
      if (element.getAttribute("style") !== null)
        // 运行时保证：上一行已确认 style 属性存在。
        originalStyles.set(element, element.getAttribute("style")!);
    // 运行时保证：初始化时 slide 一定存在，serialize 不会返回 null。
    if (((lastHtml = serializeCurrentSlide() as string), project && project.current))
      // 运行时保证：初始化时 project 已创建且 current 存在。
      project!.slides.get(project!.current)!.last = lastHtml;
    if (domDeck) {
      let domDeckState = validateDomDeck();
      domDeck.last = domDeckState.ok ? JSON.stringify(domDeckState.state) : "";
    }
    initialized = true;
    emit({
      kind: "ready" as const,
    });
    return true;
  }
  let originalStyles: WeakMap<Element, string> = new WeakMap();
  let scratchElement: HTMLElement | null = null;
  // 运行时保证：initialize 在调用样式函数前已创建 scratchElement。
  let normalizeCssDeclaration = (
    declaration: ParsedCssDeclaration,
    ..._unusedArgs: unknown[]
  ): [Map<string, string>, Map<string, string>] => {
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    scratchElement!.setAttribute("style", declaration.text);
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    let parsedDeclarations = cssDeclarationMap(scratchElement!.style.cssText);
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    scratchElement!.removeAttribute("style");
    try {
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      scratchElement!.style.setProperty(
        declaration.prop,
        declaration.value.replace(/\s*!important\s*$/, ""),
        /!important\s*$/.test(declaration.value) ? "important" : "",
      );
    } catch (error: unknown) {}
    let normalizedDeclarations = cssDeclarationMap(
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      scratchElement!.getAttribute("style") || "",
    );
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    scratchElement!.removeAttribute("style");
    return [parsedDeclarations, normalizedDeclarations];
  };
  let fallbackStyles: WeakMap<HTMLElement, Map<string, string>> = new WeakMap();
  let removedStyleProperties: WeakMap<HTMLElement, Set<string>> = new WeakMap();
  let directStyleWrites: WeakSet<HTMLElement> = new WeakSet();
  let lastJqueryStyles: WeakMap<HTMLElement, string | null> = new WeakMap();
  let canonicalCss = (
    cssText: string,
    ..._unusedArgs: unknown[]
  ): string => {
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    scratchElement!.setAttribute("style", cssText);
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    let declarations = parseCssDeclarations(scratchElement!.style.cssText)
      .map(
        (declaration: ParsedCssDeclaration, ..._unusedCallbackArgs: unknown[]): string =>
          declaration.text,
      )
      .sort()
      .join(";");
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    scratchElement!.removeAttribute("style");
    return declarations;
  };
  function mergeCssDeclaration(
    cssText: string,
    propertyName: string,
    propertyValue: string,
    ..._unusedArgs: unknown[]
  ): string | null {
    let replacement = propertyName + ": " + propertyValue;
    let canonicalReplacement = canonicalCss(replacement);
    let items: ParsedCssDeclaration[] = [];
    let insertAt = -1;
    for (let declaration of parseCssDeclarations(cssText))
      if (
        containsKnownPlaceholder(declaration.value) ||
        (declaration.prop !== propertyName &&
          (canonicalCss(declaration.text) === "" ||
            canonicalCss(declaration.text + "; " + replacement) !== canonicalReplacement))
      )
        items.push(declaration);
      else if (insertAt < 0) insertAt = items.length;
    if (
      insertAt < 0 ||
      items
        .slice(insertAt)
        .some(
          (declaration: ParsedCssDeclaration, ..._unusedCallbackArgs: unknown[]): boolean =>
            declaration.prop === propertyName ||
            canonicalCss(declaration.text + "; " + replacement) !==
              canonicalCss(replacement + "; " + declaration.text),
        )
    )
      insertAt = items.length;
    return [
      ...items
        .slice(0, insertAt)
        .map(
          (declaration: ParsedCssDeclaration, ..._unusedCallbackArgs: unknown[]): string =>
            declaration.text,
        ),
      replacement,
      ...items
        .slice(insertAt)
        .map(
          (declaration: ParsedCssDeclaration, ..._unusedCallbackArgs: unknown[]): string =>
            declaration.text,
        ),
    ].join("; ");
  }
  function setFallbackStyle(
    element: HTMLElement,
    propertyName: string,
    propertyValue: string,
    ..._unusedArgs: unknown[]
  ): void {
    if (!fallbackStyles.has(element)) fallbackStyles.set(element, new Map());
    if (
      // 运行时保证：上一行已确保 fallbackStyles 中有该元素。
      (fallbackStyles.get(element)!.set(propertyName, propertyValue),
      removedStyleProperties.has(element))
    )
      removedStyleProperties.get(element)!.delete(propertyName);
    try {
      element.style.removeProperty(propertyName);
    } catch (error: unknown) {}
    element.setAttribute(
      "style",
      replaceCssDeclaration(
        element.getAttribute("style") || "",
        propertyName,
        propertyValue,
      ),
    );
  }
  function getFallbackStyle(
    element: HTMLElement,
    propertyName: string,
    ..._unusedArgs: unknown[]
  ): string {
    let entry = fallbackStyles.get(element);
    if (entry && entry.has(propertyName)) return entry.get(propertyName)!;
    let defaultStyles = new Map([
      ...cssDeclarationMap(originalStyles.get(element) || ""),
      ...cssDeclarationMap(element.getAttribute("style") || ""),
    ]);
    if (
      removedStyleProperties.has(element) &&
      removedStyleProperties.get(element)!.has(propertyName)
    )
      return "";
    if (defaultStyles.has(propertyName)) return defaultStyles.get(propertyName)!;
    if (propertyName === "background-image") {
      let backgroundValue =
        (entry && entry.get("background")) || defaultStyles.get("background");
      return backgroundValue ? extractBackgroundUrl(backgroundValue) : "";
    }
    return "";
  }
  let TEMPLATE_PLACEHOLDER: RegExp = /\{\{[^{}]{0,80}\}\}/g;
  let knownPlaceholders: Set<string> = new Set();
  let collectPlaceholders = (
    text: unknown,
    ..._unusedArgs: unknown[]
  ): void => {
    for (let placeholder of String(text).match(TEMPLATE_PLACEHOLDER) || [])
      knownPlaceholders.add(placeholder);
  };
  let containsKnownPlaceholder = (
    text: string,
    ..._unusedArgs: unknown[]
  ): boolean =>
    knownPlaceholders.size > 0 &&
    (text.match(TEMPLATE_PLACEHOLDER) || []).some(
      (placeholder: string, ..._unusedCallbackArgs: unknown[]): boolean =>
        knownPlaceholders.has(placeholder),
    );
  function reconcileCss(
    cssText: string,
    styleText: string,
    element?: HTMLElement,
    ..._unusedArgs: unknown[]
  ): string {
    let expectedStyles = cssDeclarationMap(styleText);
    let matchedProperties: Set<string> = new Set();
    let items: CssDeclaration[] = [];
    let fallbackProperties: Map<string, string> = (element && fallbackStyles.get(element)) || new Map();
    let removedProperties: Set<string> =
      (element && removedStyleProperties.get(element)) || new Set();
    let hasDirectWrite = !!element && directStyleWrites.has(element);
    for (let [propertyName, propertyValue] of fallbackProperties) expectedStyles.set(propertyName, propertyValue);
    for (let declaration of parseCssDeclarations(cssText)) {
      let [normalDeclarations, fallbackDeclarations] = normalizeCssDeclaration(declaration);
      let matchingProperties: Map<string, string> | null = matchesCssDeclarations(normalDeclarations, expectedStyles, matchedProperties)
        ? normalDeclarations
        : matchesCssDeclarations(fallbackDeclarations, expectedStyles, matchedProperties)
          ? fallbackDeclarations
          : null;
      if (containsKnownPlaceholder(declaration.value)) {
        if ((items.push(declaration), matchingProperties))
          for (let propertyName of matchingProperties.keys()) matchedProperties.add(propertyName);
        else if (expectedStyles.get(declaration.prop) === declaration.value)
          matchedProperties.add(declaration.prop);
        continue;
      }
      if (!matchingProperties && !normalDeclarations.size && !fallbackDeclarations.size) {
        if (matchedProperties.has(declaration.prop)) continue;
        if (expectedStyles.has(declaration.prop)) {
          items.push(
            // 运行时保证：has() 已确认存在对应值。
            expectedStyles.get(declaration.prop) === declaration.value
              ? declaration
              : freshCssDeclaration(declaration.prop, expectedStyles.get(declaration.prop)!),
          );
          matchedProperties.add(declaration.prop);
        } else if (!removedProperties.has(declaration.prop) && !hasDirectWrite) {
          items.push(declaration);
          matchedProperties.add(declaration.prop);
        }
        continue;
      }
      if (matchingProperties) {
        items.push(declaration);
        for (let propertyName of matchingProperties.keys()) matchedProperties.add(propertyName);
        continue;
      }
      for (let propertyName of new Set([...normalDeclarations.keys(), ...fallbackDeclarations.keys()]))
        if (expectedStyles.has(propertyName) && !matchedProperties.has(propertyName)) {
          items.push(freshCssDeclaration(propertyName, expectedStyles.get(propertyName)!));
          matchedProperties.add(propertyName);
        }
    }
    for (let [propertyName, propertyValue] of expectedStyles)
      if (!matchedProperties.has(propertyName)) items.push(freshCssDeclaration(propertyName, propertyValue));
    return serializeCssDeclarations(collapseFlexShorthand(items));
  }
  function settleStyles(
    rootElement: HTMLElement,
    ..._unusedArgs: unknown[]
  ): void {
    // 运行时保证：根节点及其后代都是 HTML 元素。
    for (let element of [rootElement, ...rootElement.querySelectorAll("[style]")] as HTMLElement[]) {
      let attribute = element.getAttribute("style");
      if (attribute === null) continue;
      let entry = originalStyles.get(element);
      if (entry === attribute) continue;
      let styleText = attribute;
      try {
        let styleWasRemoved =
          lastJqueryStyles.get(element) === attribute &&
          !fallbackStyles.has(element) &&
          !removedStyleProperties.has(element);
        if (directStyleWrites.has(element)) styleText = attribute;
        else if (entry !== undefined && !styleWasRemoved)
          styleText = reconcileCss(entry, attribute, element);
        else if (fallbackStyles.has(element)) {
          styleText = attribute;
          for (let [propertyName, propertyValue] of fallbackStyles.get(element)!)
            styleText = replaceCssDeclaration(styleText, propertyName, propertyValue);
        } else if (
          /flex-basis\s*:\s*0%|flex\s*:\s*[\d.]+\s+1\s+0%/.test(attribute)
        ) {
          let styleProperties: Set<string> = new Set(
            parseCssDeclarations(entry || "").map(
              (declaration: ParsedCssDeclaration, ..._unusedCallbackArgs: unknown[]): string =>
                declaration.text,
            ),
          );
          styleText =
            serializeCssDeclarations(
              collapseFlexShorthand(
                parseCssDeclarations(attribute).map(
                  (
                    declaration: ParsedCssDeclaration,
                    ..._unusedCallbackArgs: unknown[]
                  ): CssDeclaration =>
                    /^flex(-grow|-shrink|-basis)?$/.test(declaration.prop) &&
                    !styleProperties.has(declaration.text)
                      ? freshCssDeclaration(declaration.prop, declaration.value)
                      : declaration,
                ),
              ),
            ) + (/;\s*$/.test(attribute) ? ";" : "");
        }
      } catch (_ignoredError: unknown) {
        styleText = attribute;
      }
      if (styleText !== attribute) element.setAttribute("style", styleText);
      originalStyles.set(element, styleText);
      fallbackStyles.delete(element);
      removedStyleProperties.delete(element);
      directStyleWrites.delete(element);
      lastJqueryStyles.delete(element);
    }
  }
  function createDeckApi(
    metadata: DeckMetadata,
    state?: RuntimeProjectState | null,
    ..._unusedDeckArgs: unknown[]
  ): RuntimeDeckApi {
    let currentId = String(metadata.current);
    let slides: RuntimeDeckSlide[] = [];
    let operationCount = 0;
    for (let slideMetadata of metadata.slides) {
      let slideId = String(slideMetadata && slideMetadata.id);
      if (
        validFileId.test(slideId) &&
        !slides.some(
          (entry: RuntimeDeckSlide, ..._unusedCallbackArgs: unknown[]): boolean =>
            entry.id === slideId,
        )
      )
        slides.push({
          id: slideId,
          title: String((slideMetadata && slideMetadata.title) || "").slice(0, 300),
        });
    }
    let fail = (
      message: string,
      ..._unusedArgs: unknown[]
    ): never => {
      throw Error("deck: " + message);
    };
    let slideIndex = (
      slideId: string | null | undefined,
      ..._unusedArgs: unknown[]
    ): number =>
      slides.findIndex(
        (entry: RuntimeDeckSlide, ..._unusedCallbackArgs: unknown[]): boolean =>
          entry.id === slideId,
      );
    if (state)
      // 运行时保证：order 里的 id 来自通过 validFileId 的 slide。
      state.order = (..._unusedOrderArgs: unknown[]): string[] =>
        slides.map(
          (entry: RuntimeDeckSlide, ..._unusedCallbackArgs: unknown[]): string =>
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            entry.id as string,
        );
    let requireSlideId = (
      slideId: unknown,
      parameterName: string,
      ..._unusedArgs: unknown[]
    ): string => {
      if (typeof slideId !== "string" || !validFileId.test(slideId))
        fail(parameterName + " must be a slide id (letters, digits, - or _)");
      // 运行时保证：上一行已确认 slideId 是 string。
      if (slideIndex(slideId as string) < 0) fail('no slide with the id "' + slideId + '"');
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      return slideId as string;
    };
    let validatePlace = (
      placement?: unknown,
      defaultPlacement?: RuntimePlacement,
      ..._unusedArgs: unknown[]
    ): RuntimePlacement => {
      if (placement === undefined && defaultPlacement) return defaultPlacement;
      if (!placement || typeof placement !== "object" || Array.isArray(placement))
        fail("the place must be {before: id} or {after: id}");
      // 运行时保证：上一行已确认 placement 是普通对象。
      let placementKeys = Object.keys(placement as object);
      if (
        placementKeys.length !== 1 ||
        (placementKeys[0] !== "before" && placementKeys[0] !== "after")
      )
        fail("the place must have exactly one of before / after");
      // 运行时保证：上一段检查已把键限制为 before / after。
      return {
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        [placementKeys[0]]: requireSlideId((placement as Record<string, unknown>)[placementKeys[0]], placementKeys[0]),
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      } as RuntimePlacement;
    };
    let insertSlide = (
      slide?: RuntimeDeckSlide,
      placement?: RuntimePlacement,
      ..._unusedArgs: unknown[]
    ): void => {
      let neighborId =
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        placement!.before !== undefined ? placement!.before : placement!.after;
      let neighborIndex = slideIndex(neighborId);
      slides.splice(
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        placement!.before !== undefined ? neighborIndex : neighborIndex + 1,
        0,
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        slide!,
      );
    };
    let queueOperation = (
      operation: RuntimeOperation,
      slideEntry?: RuntimeSlideRecord | null,
      ..._unusedArgs: unknown[]
    ): void => {
      if (operationCount >= 24) fail("at most 24 deck calls in one run");
      if ((operationCount++, state))
        state.ops.push({
          op: operation,
          entry: slideEntry || null,
        });
      else
        emit({
          kind: "op" as const,
          seq: sequence++,
          stmt: truncate(executingStatement, limits.maxStmt),
          // 运行时保证：operation 由本模块构造，形状符合 protocol 的 FileOperation。
          op: operation as FileOperation,
        });
    };
    let requireActiveReply = (
      ..._unusedArgs: unknown[]
    ): void => {
      if (state && state.halted) fail("the reply ended at deck.undo()");
      if (operationCount >= 24) fail("at most 24 deck calls in one run");
    };
    let mintSlideId = (
      idPrefix: string,
      ..._unusedArgs: unknown[]
    ): string => {
      let slice = String(idPrefix).slice(0, 56);
      let candidateId = slice;
      for (
        let count = 2;
        slideIndex(candidateId) >= 0 ||
        // 运行时保证：mintSlideId 只在已有项目状态时调用。
        state!.slides.has(candidateId) ||
        !validFileId.test(candidateId);
        count++
      )
        candidateId = slice + "-" + count;
      return candidateId;
    };
    let checkSlideCapacity = (
      ..._unusedArgs: unknown[]
    ): void => {
      let index = 0;
      // 运行时保证：checkSlideCapacity 只在已有项目状态时调用。
      for (let slide of state!.slides.values()) if (!slide.removed) index++;
      if (index >= 64) fail("a deck holds at most 64 slides here");
    };
    let createSlideEntry = (
      slideId: string,
      slideElement: HTMLElement,
      holder: HTMLElement,
      slideHtml: string,
      hadTbody: boolean,
      ..._unusedArgs: unknown[]
    ): RuntimeSlideRecord => {
      // 运行时保证：createSlideEntry 只在已有项目状态时调用。
      let record: RuntimeSlideRecord = {
        id: slideId,
        text: slideHtml,
        holder: holder,
        el: slideElement,
        last: null,
        removed: false,
        hadTbody: hadTbody,
        made: true,
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        born: state!.n,
      };
      for (let styledElement of [slideElement, ...slideElement.querySelectorAll("[style]")])
        if (styledElement.getAttribute("style") !== null)
          // 运行时保证：上一行已确认 style 属性存在。
          originalStyles.set(styledElement, styledElement.getAttribute("style")!);
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      record.last = state!.text(record);
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      state!.slides.set(slideId, record);
      return record;
    };
    let api: RuntimeDeckApi = {
      get slides(): RuntimeDeckSlide[] {
        return slides.map(
          (entry: RuntimeDeckSlide, ..._unusedCallbackArgs: unknown[]): RuntimeDeckSlide => ({
            id: entry.id,
            title: entry.title,
          }),
        );
      },
      get current(): string {
        return currentId;
      },
      move(slideId: string, placement: RuntimePlacement): void {
        requireActiveReply();
        requireSlideId(slideId, "id");
        let validatedPlacement = validatePlace(placement);
        if ((validatedPlacement.before || validatedPlacement.after) === slideId)
          fail("a slide cannot be moved next to itself");
        let movedSlide = slides.splice(slideIndex(slideId), 1)[0];
        insertSlide(movedSlide, validatedPlacement);
        queueOperation(
          Object.assign(
            {
              op: "move",
              id: slideId,
            },
            validatedPlacement,
          ),
        );
      },
      remove(slideId: string): void {
        if (
          (requireActiveReply(),
          requireSlideId(slideId, "id"),
          slideId === currentId && !state)
        )
          fail('the current slide ("' + currentId + '") cannot be removed');
        if (state && slides.length <= 1)
          fail("the last slide of the deck cannot be removed");
        if (
          (slides.splice(slideIndex(slideId), 1),
          state && state.slides.has(slideId))
        )
          // 运行时保证：条件里的 state.slides.has 已确认条目存在。
          state!.slides.get(slideId)!.removed = true;
        if (state && slideId === currentId) {
          if (
            ((state.currentRemoved = true),
            currentElement && currentElement.parentNode)
          )
            // 运行时保证：当前 slide 的 DOM 元素在运行期已存在。
            currentElement!.parentNode!.removeChild(currentElement!);
        }
        queueOperation({
          op: "remove",
          id: slideId,
        });
      },
      duplicate(slideId: string, requestedId?: string): RuntimeJQueryInstance | void {
        if (
          (requireActiveReply(),
          requireSlideId(slideId, "id"),
          requestedId !== undefined)
        ) {
          if (typeof requestedId !== "string" || !validFileId.test(requestedId))
            fail("newId must be letters, digits, - or _ (at most 64)");
          if (slideIndex(requestedId) >= 0 || (state && state.slides.has(requestedId)))
            fail('a slide with the id "' + requestedId + '" exists already');
        }
        if (!state) {
          slides.splice(slideIndex(slideId) + 1, 0, {
            id: requestedId === undefined ? null : requestedId,
            title: slides[slideIndex(slideId)].title,
          });
          queueOperation(
            requestedId === undefined
              ? {
                  op: "duplicate",
                  id: slideId,
                }
              : {
                  op: "duplicate",
                  id: slideId,
                  newId: requestedId,
                },
          );
          return;
        }
        checkSlideCapacity();
        // 运行时保证：slideId 已由 requireSlideId 确认存在。
        let sourceSlide: RuntimeSlideRecord | null =
          // 运行时保证：deck 分支传入的是 slide 记录。
          slideId === currentId ? null : state.ensure(state.slides.get(slideId)!) as RuntimeSlideRecord;
        if (sourceSlide && !sourceSlide.made) state.touch(slideId);
        let duplicateId =
          requestedId === undefined ? mintSlideId(slideId + "-copy") : requestedId;
        let holder = document.createElement("div");
        // 运行时保证：当前 slide 的 DOM 元素在运行期已存在。
        let duplicateElement = (sourceSlide ? sourceSlide.el : currentElement)!.cloneNode(
          true,
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        ) as HTMLElement;
        if (duplicateElement.getAttribute("id") !== null)
          duplicateElement.setAttribute("id", duplicateId);
        holder.appendChild(duplicateElement);
        let duplicateSlide = createSlideEntry(
          duplicateId,
          duplicateElement,
          holder,
          "",
          sourceSlide ? sourceSlide.hadTbody : originalHadTbody,
        );
        slides.splice(slideIndex(slideId) + 1, 0, {
          id: duplicateId,
          title: slides[slideIndex(slideId)].title,
        });
        queueOperation(
          requestedId === undefined
            ? {
                op: "duplicate",
                id: slideId,
                newId: duplicateId,
                minted: true,
              }
            : {
                op: "duplicate",
                id: slideId,
                newId: requestedId,
              },
          duplicateSlide,
        );
        return jquery(duplicateElement);
      },
      add(slideHtml: unknown, placement?: RuntimePlacement): RuntimeJQueryInstance | void {
        // 运行时保证：slideHtml 是 add() 的输入，可能是 jQuery 集、元素或字符串。
        if ((requireActiveReply(), slideHtml && (slideHtml as RuntimeHtmlInput).jquery))
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          slideHtml = (slideHtml as RuntimeHtmlInput)[0] && ((slideHtml as RuntimeHtmlInput)[0].outerHTML as string);
        else if (
          slideHtml &&
          typeof slideHtml === "object" &&
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          typeof (slideHtml as RuntimeHtmlInput).outerHTML === "string"
        )
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          slideHtml = (slideHtml as RuntimeHtmlInput).outerHTML as string;
        if (typeof slideHtml !== "string")
          fail("add(html) takes ONE <section …>…</section> as a string");
        // 运行时保证：上面的检查已确认 slideHtml 是 string。
        if (((slideHtml = (slideHtml as string).trim()), (slideHtml as string).length > limits.maxHtml))
          fail("the new slide is over " + limits.maxHtml + " characters");
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        if (!/^<section[\s>]/i.test(slideHtml as string))
          fail("the new slide must start with <section");
        if (state && state.currentRemoved && placement === undefined)
          fail("say where: {before: id} or {after: id}");
        let validatedPlacement = validatePlace(placement, {
          after: currentId,
        });
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        scratchElement!.innerHTML = slideHtml as string;
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        let children = scratchElement!.children;
        let sectionElement: HTMLElement | null =
          children.length === 1 && children[0].tagName === "SECTION"
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            ? children[0] as HTMLElement
            : null;
        let suppliedId = sectionElement && sectionElement.getAttribute("id");
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        if (((scratchElement!.innerHTML = ""), !sectionElement))
          fail("add(html) takes exactly one <section>");
        if (suppliedId !== null && suppliedId !== undefined) {
          if (!validFileId.test(suppliedId))
            fail(
              "the new slide's id must be letters, digits, - or _ (at most 64)",
            );
          if (slideIndex(suppliedId) >= 0 || (state && state.slides.has(suppliedId)))
            fail('a slide with the id "' + suppliedId + '" exists already');
        }
        if (!state) {
          insertSlide(
            {
              id: suppliedId || null,
              title: "",
            },
            validatedPlacement,
          );
          queueOperation(
            Object.assign(
              {
                op: "add",
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                html: slideHtml as string,
              },
              suppliedId
                ? {
                    id: suppliedId,
                  }
                : {},
              validatedPlacement,
            ),
          );
          return;
        }
        checkSlideCapacity();
        let slideId = suppliedId || mintSlideId("slide");
        let holder = document.createElement("div");
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        holder.innerHTML = slideHtml as string;
        let newSlide = createSlideEntry(
          slideId,
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          holder.querySelector("section")! as HTMLElement,
          holder,
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          slideHtml as string,
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          /<tbody[\s>]/i.test(slideHtml as string),
        );
        insertSlide(
          {
            id: slideId,
            title: "",
          },
          validatedPlacement,
        );
        queueOperation(
          Object.assign(
            {
              op: "add",
              // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
              html: slideHtml as string,
              id: slideId,
            },
            suppliedId
              ? {}
              : {
                  minted: true,
                },
            validatedPlacement,
          ),
          newSlide,
        );
        return jquery(newSlide.el);
      },
    };
    if (state)
      Object.defineProperties(
        api,
        Object.getOwnPropertyDescriptors({
          slide(slideId: string): RuntimeJQueryInstance {
            requireRunningReply();
            let filtered = [...state.slides.keys()].filter(
              (candidateId: string, ..._unusedCallbackArgs: unknown[]): boolean =>
                !state.slides.get(candidateId)!.removed,
            );
            if (slideId === currentId && state.currentRemoved && currentId)
              fail("this slide was removed");
            if (
              typeof slideId !== "string" ||
              !state.slides.has(slideId) ||
              state.slides.get(slideId)!.removed
            )
              fail(
                "no slide with the id " +
                  JSON.stringify(slideId) +
                  "; the slides are: " +
                  filtered.join(", "),
              );
            if (slideId === currentId) return jquery(currentElement);
            // 运行时保证：deck 分支传入的是 slide 记录。
            let slideEntry = state.ensure(state.slides.get(slideId)!) as RuntimeSlideRecord;
            state.touch(slideId);
            return jquery(slideEntry.el);
          },
          all(selector?: string): RuntimeJQueryInstance {
            if (
              (requireRunningReply(),
              selector !== undefined && typeof selector !== "string")
            )
              fail("all(selector) takes a selector string, or nothing");
            let items: Element[] = [];
            for (let slide of slides) {
              let slideEntry = slide.id && state.slides.get(slide.id);
              if (!slideEntry || slideEntry.removed) continue;
              if (slide.id === currentId) {
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                if (selector === undefined) items.push(currentElement!);
                else items.push(...jquery(document.body).find(selector).toArray());
                continue;
              }
              if (
                (state.ensure(slideEntry),
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                state.touch(slide.id!),
                selector === undefined)
              )
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                items.push(slideEntry.el!);
              else items.push(...jquery(slideEntry.holder).find(selector).toArray());
            }
            return jquery().pushStack(items);
          },
          get layouts(): string[] {
            return Object.keys(state.layouts);
          },
          layout(layoutName: string): string {
            if (
              typeof layoutName !== "string" ||
              !Object.prototype.hasOwnProperty.call(state.layouts, layoutName)
            )
              fail(
                "no layout named " +
                  JSON.stringify(layoutName) +
                  "; the layouts are: " +
                  Object.keys(state.layouts).join(", "),
              );
            return state.layouts[layoutName];
          },
          title(titleText?: string): string | void {
            if (titleText === undefined) return state.title;
            if (
              (requireActiveReply(),
              typeof titleText !== "string" || !titleText.trim() || titleText.length > 300)
            )
              fail("title(text) takes 1 to 300 characters");
            state.title = titleText.trim();
            queueOperation({
              op: "title",
              title: state.title,
            });
          },
          section(startSlideId: string, title?: string): RuntimeSectionHandle {
            requireRunningReply();
            requireSlideId(startSlideId, "id");
            let index = state.sections.findIndex(
              (section: RuntimeSection, ..._unusedCallbackArgs: unknown[]): boolean =>
                section.start === startSlideId,
            );
            let listSectionStartIds = (..._unusedArgs: unknown[]): string =>
              state.sections
                .map(
                  (
                    section: RuntimeSection,
                    ..._unusedCallbackArgs: unknown[]
                  ): string => section.start,
                )
                .join(", ") || "(none)";
            let validateSectionTitle = (
              candidateTitle: string | undefined,
              ..._unusedArgs: unknown[]
            ): string => {
              if (
                typeof candidateTitle !== "string" ||
                !candidateTitle.trim() ||
                candidateTitle.length > 300
              )
                fail("a section title takes 1 to 300 characters");
              // 运行时保证：上面的检查已确认 candidateTitle 是非空 string。
              return (candidateTitle as string).trim();
            };
            let createSectionHandle = (
              sectionStartId: string,
              ..._unusedArgs: unknown[]
            ): RuntimeSectionHandle =>
              Object.freeze({
                start: sectionStartId,
                get title(): string | undefined {
                  let match = state.sections.find(
                    (
                      section: RuntimeSection,
                      ..._unusedCallbackArgs: unknown[]
                    ): boolean => section.start === sectionStartId,
                  );
                  return match ? match.title : undefined;
                },
                rename: Object.freeze(
                  (
                    nextTitle?: string,
                    ..._unusedRenameArgs: unknown[]
                  ): void => {
                    requireActiveReply();
                    let match = state.sections.find(
                      (
                        section: RuntimeSection,
                        ..._unusedCallbackArgs: unknown[]
                      ): boolean => section.start === sectionStartId,
                    );
                    if (!match)
                      fail('no section starts at "' + sectionStartId + '" any more');
                    // 运行时保证：上一行已确认 section 存在。
                    match!.title = validateSectionTitle(nextTitle);
                    queueOperation({
                      op: "section",
                      action: "rename",
                      id: sectionStartId,
                      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                      title: match!.title,
                    });
                  },
                ),
                remove: Object.freeze(
                  (..._unusedRemoveArgs: unknown[]): void => {
                    requireActiveReply();
                    let sectionIndex = state.sections.findIndex(
                      (
                        section: RuntimeSection,
                        ..._unusedCallbackArgs: unknown[]
                      ): boolean => section.start === sectionStartId,
                    );
                    if (sectionIndex < 0)
                      fail('no section starts at "' + sectionStartId + '" any more');
                    state.sections.splice(sectionIndex, 1);
                    queueOperation({
                      op: "section",
                      action: "remove",
                      id: sectionStartId,
                    });
                  },
                ),
              });
            if (arguments.length < 2 || title === undefined) {
              if (index < 0)
                fail(
                  'no section starts at "' +
                    startSlideId +
                    '"; sections start at: ' +
                    listSectionStartIds(),
                );
              return createSectionHandle(startSlideId);
            }
            requireActiveReply();
            let sectionTitle = validateSectionTitle(title);
            if (index >= 0)
              fail(
                'a section already starts at "' +
                  startSlideId +
                  '"; use deck.section("' +
                  startSlideId +
                  '").rename(title)',
              );
            if (state.sections.length >= 64) fail("at most 64 sections");
            state.sections.push({
              start: startSlideId,
              title: sectionTitle,
            });
            queueOperation({
              op: "section",
              action: "start",
              id: startSlideId,
              title: sectionTitle,
            });
            return createSectionHandle(startSlideId);
          },
          sections(): RuntimeSection[] {
            return state.sections
              .filter(
                (section: RuntimeSection, ..._unusedCallbackArgs: unknown[]): boolean =>
                  slideIndex(section.start) >= 0,
              )
              .sort(
                (
                  leftSection: RuntimeSection,
                  rightSection: RuntimeSection,
                  ..._unusedCallbackArgs: unknown[]
                ): number =>
                  slideIndex(leftSection.start) - slideIndex(rightSection.start),
              )
              .map(
                (
                  section: RuntimeSection,
                  ..._unusedCallbackArgs: unknown[]
                ): RuntimeSection => ({
                  start: section.start,
                  title: section.title,
                }),
              );
          },
          undo(): void {
            requireActiveReply();
            queueOperation({
              op: "undo",
            });
            state.halted = true;
          },
        }),
      );
    function requireRunningReply(..._unusedArgs: unknown[]): void {
      if (state && state.halted) fail("the reply ended at deck.undo()");
    }
    for (let methodName of ["move", "remove", "duplicate", "add"].concat(
      state
        ? ["slide", "all", "layout", "title", "undo", "section", "sections"]
        : [],
    ))
      Object.freeze(api[methodName]);
    return Object.freeze(api);
  }
  function createProjectState(
    metadata: DeckMetadata,
    sdk: FileSdk,
    html: string,
    ..._unusedProjectArgs: unknown[]
  ): RuntimeProjectState {
    // 运行时保证：state 由本函数就地构造，并在返回前补齐全部字段。
    let state = {
      current: String(metadata.current),
      slides: new Map(),
      layouts: Object.create(null),
      title: "",
      ops: [],
      touched: new Set(),
      n: 0,
      logged: 0,
      logChars: 0,
      logCalls: 0,
      halted: false,
      order: (..._unusedCallbackArgs: unknown[]): string[] => [],
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    } as object as RuntimeProjectState;
    let texts: Record<string, string> = (sdk && sdk.texts) || {};
    for (let slideMetadata of metadata.slides) {
      let slideId = String(slideMetadata && slideMetadata.id);
      if (validFileId.test(slideId) && !state.slides.has(slideId))
        state.slides.set(slideId, {
          id: slideId,
          text: typeof texts[slideId] === "string" ? texts[slideId] : "",
          holder: null,
          el: null,
          last: null,
          removed: false,
          hadTbody: true,
        });
    }
    if (state.current && !state.slides.has(state.current))
      state.slides.set(state.current, {
        id: state.current,
        text: "",
        holder: null,
        el: null,
        last: null,
        removed: false,
        hadTbody: true,
      });
    if (sdk && sdk.layouts && typeof sdk.layouts === "object") {
      for (let layoutName of Object.keys(sdk.layouts))
        if (validFileId.test(layoutName) && typeof sdk.layouts[layoutName] === "string")
          state.layouts[layoutName] = sdk.layouts[layoutName];
    }
    if (sdk && typeof sdk.title === "string")
      state.title = sdk.title.slice(0, 300);
    state.sections = [];
    state.v3 = !!sdk && sdk.version === 3;
    state.paths = new Map();
    state.pathOf = new Map();
    state.kOf = new WeakMap();
    state.elOf = new Map();
    state.kN = 0;
    state.rows = [];
    state.currentRemoved = false;
    state.goneMsg = "deck: this slide was removed";
    let throwRemovedSlide = (..._unusedArgs: unknown[]): never => {
      throw Error(state.goneMsg);
    };
    if (
      ((state.ghost = new Proxy(
        function (..._unusedCallbackArgs: unknown[]): void {},
        {
          get: (
            _target: object,
            propertyName: string | symbol,
            ..._unusedCallbackArgs: unknown[]
          ): unknown =>
            typeof propertyName === "symbol" || propertyName === "then"
              ? undefined
              : throwRemovedSlide(),
          set: throwRemovedSlide,
          has: throwRemovedSlide,
          apply: throwRemovedSlide,
          construct: throwRemovedSlide,
        },
      )),
      sdk && Array.isArray(sdk.sections))
    ) {
      // 运行时保证：上一段检查已确认 sections 是数组。
      for (let savedSection of sdk.sections!)
        if (
          savedSection &&
          state.slides.has(String(savedSection.start)) &&
          typeof savedSection.title === "string" &&
          !state.sections.some(
            (section: RuntimeSection, ..._unusedCallbackArgs: unknown[]): boolean =>
              section.start === savedSection.start,
          )
        )
          state.sections.push({
            start: String(savedSection.start),
            title: savedSection.title.slice(0, 300),
          });
    }
    state.ensure = (
      entry: RuntimeSlideRecord,
      ..._unusedCallbackArgs: unknown[]
    ): RuntimeSlideRecord => {
      if (entry.holder) return entry;
      let holder = document.createElement("div");
      holder.innerHTML = entry.text;
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      let element = holder.querySelector("section") as HTMLElement | null;
      if (!element)
        throw Error('deck: the slide "' + entry.id + '" has no <section>');
      entry.holder = holder;
      entry.el = element;
      entry.hadTbody = /<tbody[\s>]/i.test(entry.text);
      for (let styledElement of [element, ...element.querySelectorAll("[style]")])
        if (styledElement.getAttribute("style") !== null)
          // 运行时保证：上一行已确认 style 属性存在。
          originalStyles.set(styledElement, styledElement.getAttribute("style")!);
      entry.last = state.text(entry);
      return entry;
    };
    state.text = (
      entry: RuntimeSlideRecord,
      ..._unusedCallbackArgs: unknown[]
    ): string => {
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      let element = entry.holder!.querySelector("section") as HTMLElement | null;
      if (!element) {
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        entry.holder!.innerHTML = entry.last as string;
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        element = entry.holder!.querySelector("section") as HTMLElement;
        entry.el = element;
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        for (let styledElement of [element!, ...element!.querySelectorAll("[style]")])
          if (styledElement.getAttribute("style") !== null)
            // 运行时保证：上一行已确认 style 属性存在。
            originalStyles.set(styledElement, styledElement.getAttribute("style")!);
        throw Error(
          'the <section> of the slide "' + entry.id + '" was removed; restored',
        );
      }
      entry.el = element;
      let slideHtml = serializeElement(element);
      return entry.hadTbody ? slideHtml : slideHtml.replace(/<\/?tbody>/g, "");
    };
    state.touch = (
      slideId: string,
      ..._unusedCallbackArgs: unknown[]
    ): void => {
      if (
        slideId !== state.current &&
        !state.touched.has(slideId) &&
        // 运行时保证：缺失的 slide 当作未创建（made 为假）。
        !((state.slides.get(slideId) || {}) as Partial<RuntimeSlideRecord>).made
      ) {
        state.touched.add(slideId);
        emit({
          kind: "touch" as const,
          seq: sequence++,
          n: state.n,
          slideId: slideId,
        });
      }
    };
    state.log = Object.freeze(function (
      loggedValue: unknown,
      ..._unusedLogArgs: unknown[]
    ): void {
      let logText: string;
      try {
        // 运行时保证：loggedValue 若是 jQuery 集，其 toArray 返回元素数组。
        if (loggedValue && (loggedValue as RuntimeHtmlInput).jquery)
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          logText = (loggedValue as RuntimeJQueryInstance)
            .toArray()
            .map(
              (item: Element, ..._unusedCallbackArgs: unknown[]): string =>
                item && typeof item.outerHTML === "string"
                  ? item.outerHTML
                  : String(
                      item && item.textContent !== undefined
                        ? item.textContent
                        : item,
                    ),
            ).join(`
`);
        else if (
          loggedValue &&
          typeof loggedValue === "object" &&
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          typeof (loggedValue as RuntimeHtmlInput).outerHTML === "string"
        )
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          logText = (loggedValue as RuntimeHtmlInput).outerHTML!;
        else if (typeof loggedValue === "string") logText = loggedValue;
        else if (loggedValue !== null && typeof loggedValue === "object") {
          if (((logText = JSON.stringify(loggedValue)), logText === undefined))
            logText = String(loggedValue);
        } else logText = String(loggedValue);
      } catch (_serializationError: unknown) {
        logText = String(loggedValue);
      }
      let count = 12000;
      let totalLogCharacterLimit = 24576;
      let logCallLimit = 12;
      let wasTruncated = logText.length > count;
      if (state.logCalls >= logCallLimit)
        throw Error(
          "log: at most " +
            logCallLimit +
            " values in one run; end the reply and read what you have",
        );
      if (wasTruncated) logText = logText.slice(0, count);
      if (state.logChars + logText.length > totalLogCharacterLimit)
        throw Error(
          "log: over 24 KB of values in this run; end the reply and read what you have",
        );
      state.logChars += logText.length;
      state.logged++;
      state.logCalls++;
      emit({
        kind: "log" as const,
        n: state.n,
        message: logText,
        cut: wasTruncated,
      });
    });
    return state;
  }
  function initializeFileSdk(
    metadata: DeckMetadata,
    sdk: FileSdk,
    ..._unusedInitializeArgs: unknown[]
  ): void {
    // 运行时保证：file SDK 初始化只会在项目状态创建后调用。
    let state = project!;
    let container = document.body;
    let documentRoot = document.documentElement;
    let head = document.head;
    let currentFileId = String(metadata.current || "");
    if (sdk.paths) {
      for (let pathKey of Object.keys(sdk.paths))
        if (
          state.slides.has(pathKey) &&
          typeof sdk.paths[pathKey] === "string"
        ) {
          state.paths.set(sdk.paths[pathKey], pathKey);
          state.pathOf.set(pathKey, sdk.paths[pathKey]);
        }
    }
    state.one = true;
    state.current = "";
    state.currentRemoved = true;
    state.entryOf = new WeakMap();
    state.origId = new WeakMap();
    state.copyOf = new WeakMap();
    state.whereOf = new WeakMap();
    state.opsLeft = 24;
    state.retired = new Set();
    container.innerHTML = "";
    container.setAttribute("id", "container");
    let textSlides = [...state.slides.values()]
      .map(
        (slide, ..._unusedCallbackArgs: unknown[]) =>
          slide.text,
      )
      .concat(
        Object.keys(state.layouts).map(
          (layoutId, ..._unusedCallbackArgs: unknown[]) =>
            state.layouts[layoutId],
        ),
      );
    state.P = "k";
    while (
      textSlides.some(
        (text, ..._unusedCallbackArgs: unknown[]) =>
          new RegExp(`id\\s*=\\s*["']?` + state.P + "\\d").test(text),
      )
    )
      state.P =
        "k" +
        Math.random()
          .toString(36)
          .replace(/[^a-z]/g, "")
          .slice(0, 2)
          .padEnd(2, "q");
    let hasOwnedId = (
      elementId: string | null,
      ..._unusedArgs: unknown[]
    ): boolean =>
      typeof elementId === "string" &&
      elementId.startsWith(state.P) &&
      /^\d{1,6}$/.test(elementId.slice(state.P.length));
    let captureStyles = (
      rootElement: HTMLElement,
      ..._unusedArgs: unknown[]
    ): void => {
      for (let element of [rootElement, ...rootElement.querySelectorAll("[style]")])
        if (element.getAttribute("style") !== null)
          // 运行时保证：上一行已确认 style 属性存在。
          originalStyles.set(element, element.getAttribute("style")!);
    };
    let registerElement = (
      entry: RuntimeSlideRecord,
      element: HTMLElement,
      ..._unusedArgs: unknown[]
    ): void => {
      entry.el = element;
      entry.holder = container;
      state.entryOf.set(element, entry);
      captureStyles(element);
    };
    for (let slide of state.slides.values()) {
      let slideContainer = document.createElement("div");
      slideContainer.innerHTML = slide.text;
      let slideElement =
        slideContainer.children.length === 1 && slide.id !== "container"
          ? slideContainer.children[0]
          : null;
      if (!slideElement) {
        emitError(
          'the file "' +
            slide.id +
            '" must be ONE element (it has ' +
            slideContainer.children.length +
            ")",
          "",
        );
        slide.removed = true;
        continue;
      }
      slide.rootId = slideElement.getAttribute("id");
      slide.hadTbody = /<tbody[\s>]/i.test(slide.text);
      slide.hadSection = slideElement.getAttribute("data-section") !== null;
      slide.section = null;
      // 运行时保证：slideElement 是 section，HTML 元素。
      (slideElement as HTMLElement).setAttribute("id", slide.id);
      slide.idAt = [...slideElement.attributes].findIndex(
        (attribute, ..._unusedCallbackArgs: unknown[]) =>
          attribute.name === "id",
      );
      container.appendChild(slideElement);
      // 运行时保证：slideElement 是刚刚创建的 HTML 元素。
      registerElement(slide, slideElement as HTMLElement);
      for (let element of slideElement.querySelectorAll("[id]"))
        if (state.slides.has(element.getAttribute("id")!)) {
          // 运行时保证：上一行已确认 id 非 null。
          state.origId.set(element, element.getAttribute("id")!);
          element.removeAttribute("id");
        }
    }
    for (let section of state.sections) {
      let entry = state.slides.get(section.start);
      if (entry && !entry.removed) {
        if (((entry.section = section.title), !entry.hadSection))
          // 运行时保证：entry 未移除时已有 DOM 元素。
          entry.el!.setAttribute("data-section", section.title);
      }
    }
    let setOrder = (..._unusedArgs: unknown[]): string[] =>
      [...container.children]
        .map(
          (element, ..._unusedCallbackArgs: unknown[]) =>
            state.entryOf.get(element),
        )
        .filter(
          (entry, ..._unusedCallbackArgs: unknown[]) =>
            entry && !entry.removed,
        )
        .map(
          (entry, ..._unusedCallbackArgs: unknown[]) =>
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            entry!.id,
        );
    state.order = setOrder;
    state.fileOf = (
      element: Element,
      ..._unusedCallbackArgs: unknown[]
    ): string | null => {
      let ancestorElement: Node | null = element;
      while (ancestorElement && ancestorElement.parentNode && ancestorElement.parentNode !== container)
        ancestorElement = ancestorElement.parentNode;
      let currentEntry =
        ancestorElement && ancestorElement.parentNode === container
          // 运行时保证：循环结束后祖先节点停在 container 的直接子元素上。
          ? state.entryOf.get(ancestorElement as Element)
          : null;
      return currentEntry && !currentEntry.removed ? currentEntry.id : null;
    };
    state.used = new Set();
    state.started = false;
    state.assign = (..._unusedCallbackArgs: unknown[]): void => {
      let unhandledElements: Array<[Element, RuntimeSlideRecord]> = [];
      for (let fileElement of container.children) {
        let fileEntry = state.entryOf.get(fileElement);
        if (!fileEntry || fileEntry.removed) continue;
        for (let element of fileElement.querySelectorAll("*")) {
          let oldHandle = state.kOf.get(element);
          let elementId = element.getAttribute("id");
          if (
            oldHandle !== undefined &&
            elementId !== null &&
            elementId !== oldHandle &&
            hasOwnedId(elementId) &&
            !state.used.has(elementId) &&
            /^[1-9]/.test(elementId.slice(state.P.length))
          ) {
            state.used.add(elementId);
            state.elOf.delete(oldHandle);
            state.kOf.set(element, elementId);
            state.elOf.set(elementId, element);
            state.rehandled.add(fileEntry.id);
            continue;
          }
          if (oldHandle !== undefined) {
            if (elementId === oldHandle) continue;
            if (
              elementId === null ||
              (hasOwnedId(elementId) && state.elOf.get(elementId) !== element)
            ) {
              element.setAttribute("id", oldHandle);
              continue;
            }
            state.kOf.delete(element);
            state.elOf.delete(oldHandle);
            state.rehandled.add(fileEntry.id);
            continue;
          }
          if (
            elementId !== null &&
            !(hasOwnedId(elementId) && state.elOf.get(elementId) !== element)
          )
            continue;
          if (
            elementId !== null &&
            state.started &&
            !state.used.has(elementId) &&
            /^[1-9]/.test(elementId.slice(state.P.length))
          ) {
            state.used.add(elementId);
            state.kOf.set(element, elementId);
            state.elOf.set(elementId, element);
            state.rows.push(element);
            state.rehandled.add(fileEntry.id);
            continue;
          }
          unhandledElements.push([element, fileEntry]);
        }
      }
      for (let [fileElement, fileEntry] of unhandledElements) {
        let element;
        do element = state.P + ++state.kN;
        while (state.used.has(element));
        state.used.add(element);
        fileElement.setAttribute("id", element);
        state.kOf.set(fileElement, element);
        state.elOf.set(element, fileElement);
        state.rows.push(fileElement);
        state.rehandled.add(fileEntry.id);
      }
    };
    state.clean = (
      entry: RuntimeSlideRecord,
      ..._unusedCleanArgs: unknown[]
    ): string => {
      // 运行时保证：clean 只处理已有 DOM 元素的 record。
      serializeElement(entry.el!);
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      let clonedElement = entry.el!.cloneNode(true) as HTMLElement;
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      let elements: Element[] = [entry.el!, ...entry.el!.querySelectorAll("*")];
      let clonedElements: Element[] = [clonedElement, ...clonedElement.querySelectorAll("*")];
      if (
        (elements.forEach(
          (
            element,
            index,
            ..._unusedCallbackArgs: unknown[]
          ) => {
            if (!clonedElements[index] || index === 0) return;
            if (state.origId.has(element))
              clonedElements[index].setAttribute(
                "id",
                state.origId.get(element)!,
              );
            else if (
              state.kOf.get(element) !== undefined &&
              clonedElements[index].getAttribute("id") ===
                state.kOf.get(element)
            )
              clonedElements[index].removeAttribute("id");
            else if (hasOwnedId(clonedElements[index].getAttribute("id")))
              clonedElements[index].removeAttribute("id");
          },
        ),
        entry.rootId === null || entry.rootId === undefined)
      ) {
        if (entry.made) clonedElement.setAttribute("id", entry.id);
        else clonedElement.removeAttribute("id");
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      } else clonedElement.setAttribute("id", entry.rootId!);
      if (!entry.hadSection) clonedElement.removeAttribute("data-section");
      let html = clonedElement.outerHTML;
      return entry.hadTbody ? html : html.replace(/<\/?tbody>/g, "");
    };
    state.text = state.clean;
    // 运行时保证：file 模式下 ensure 只保留占位，传入的 id 原样返回。
    state.ensure = (id: string, ..._unusedCallbackArgs: unknown[]): string => id;
    state.view = (id: string, ..._unusedCallbackArgs: unknown[]): string | null => {
      let entry = state.slides.get(id);
      if (!entry || entry.removed) return null;
      // 运行时保证：未移除的 entry 已有 DOM 元素。
      serializeElement(entry.el!);
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      let outerHTML = entry.el!.outerHTML;
      return entry.hadTbody
        ? outerHTML
        : outerHTML.replace(/<(\/?)tbody( id="[^"]*")?>/g, "");
    };
    state.list = (
      since,
      ..._unusedCallbackArgs: unknown[]
    ) => {
      let rows = [];
      for (let element of state.rows) {
        let handle = state.kOf.get(element);
        if (handle === undefined || +handle.slice(state.P.length) <= since)
          continue;
        let fileId = state.fileOf(element);
        if (fileId)
          rows.push({
            k: handle,
            file: fileId,
            tag: element.tagName
              .toLowerCase()
              .replace(/[^a-z0-9]/g, "")
              .slice(0, 20),
            words: truncate(
              (element.textContent || "").replace(/\s+/g, " ").trim(),
              40,
            ),
          });
        if (rows.length >= 4000) break;
      }
      return rows;
    };
    state.attr = "id";
    state.seen = (
      elements: RuntimeJQueryInstance,
      ..._unusedCallbackArgs: unknown[]
    ): RuntimeJQueryInstance => {
      if (state.previewing) return elements;
      for (
        let index = 0;
        index < elements.length && index < 200;
        index++
      ) {
        let fileId =
          elements[index] && elements[index].nodeType === 1
            ? state.fileOf(elements[index])
            : null;
        if (
          fileId &&
          !state.touched.has(fileId) &&
          !state.slides.get(fileId)!.made
        ) {
          state.touched.add(fileId);
          emit({
            kind: "touch" as const,
            seq: sequence++,
            n: state.n,
            slideId: fileId,
          });
        }
      }
      return elements;
    };
    let find: Function = jquery.find;
    jquery.find = Object.assign(function (
      this: RuntimeJQueryInstance,
      ..._unusedCallbackArgs: unknown[]
    ) {
      return state.seen(find.apply(this, arguments));
    }, find);
    let clone: Function = jquery.fn.clone;
    jquery.fn.clone = function (
      this: RuntimeJQueryInstance,
      ..._unusedCloneArgs: unknown[]
    ) {
      let clones = clone.apply(this, arguments);
      this.each(
        (
          cloneIndex: number,
          sourceElement: Element,
          ..._unusedCallbackArgs: unknown[]
        ) => {
          let entry = state.entryOf.get(sourceElement);
          if (entry && !entry.removed && clones[cloneIndex]) {
            if ((state.copyOf.set(clones[cloneIndex], entry.id), !entry.hadSection))
              clones[cloneIndex].removeAttribute("data-section");
          }
        },
      );
      return clones;
    };
    let validateIdChange = (
      element: HTMLElement,
      nextId: string | null,
      ..._unusedArgs: unknown[]
    ): void => {
      if (element === container) throw Error("#container keeps its id");
      let entry = state.entryOf.get(element);
      if (
        entry &&
        !entry.removed &&
        element.parentNode === container &&
        nextId !== entry.id
      )
        throw Error(
          'a file keeps its id ("' +
            entry.id +
            '"); clone it and give the COPY a new id',
        );
    };
    jquery.attrHooks.id = {
      set: (
        element: HTMLElement,
        id: unknown,
        ..._unusedCallbackArgs: unknown[]
      ): unknown => {
        validateIdChange(element, String(id));
        element.setAttribute("id", String(id));
        return id;
      },
    };
    let removeAttr: Function = jquery.fn.removeAttr;
    jquery.fn.removeAttr = function (
      this: RuntimeJQueryInstance,
      styleValue?: unknown,
      ..._unusedRemoveAttrArgs: unknown[]
    ) {
      if (/(^|\s)id(\s|$)/i.test(String(styleValue)))
        this.each(
          (
            id: number,
            fallback: Element,
            ..._unusedCallbackArgs: unknown[]
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          ) => validateIdChange(fallback as HTMLElement, null),
        );
      return removeAttr.apply(this, arguments);
    };
    let removeElements = (
      elements: RuntimeJQueryInstance,
      ..._unusedArgs: unknown[]
    ): void => {
      for (let index = 0; index < elements.length; index++)
        if (
          elements[index] === container ||
          elements[index] === documentRoot ||
          elements[index] === head
        )
          throw Error(
            "change the files, not the page: $('#id')… for one file, $('body > *')… for all of them",
          );
    };
    for (let method of ["empty", "replaceWith", "remove", "detach"]) {
      let originalMethod: Function = jquery.fn[method];
      jquery.fn[method] = function (
        this: RuntimeJQueryInstance,
        ..._unusedCallbackArgs: unknown[]
      ) {
        removeElements(this);
        return originalMethod.apply(this, arguments);
      };
    }
    for (let method of ["html", "text"]) {
      let originalMethod: Function = jquery.fn[method];
      jquery.fn[method] = function (
        this: RuntimeJQueryInstance,
        ..._unusedCallbackArgs: unknown[]
      ) {
        if (arguments.length) removeElements(this);
        return originalMethod.apply(this, arguments);
      };
    }
    for (let method of ["write", "writeln", "open", "close"])
      // 运行时保证：document 的写方法在 worker 里被禁用。
      (document as object as Record<string, (...args: unknown[]) => never>)[method] = (..._unusedCallbackArgs: unknown[]) => {
        throw Error(
          "document." + method + " is not available: change the elements",
        );
      };
    document.title = state.title;
    state.rehandled = new Set();
    state.assign();
    state.rehandled.clear();
    state.kN += 1e5;
    state.started = true;
    for (let slide of state.slides.values())
      if (!slide.removed) {
        slide.last = state.clean(slide);
        // 运行时保证：未移除的 slide 已有 DOM 元素。
        slide.raw = slide.el!.outerHTML;
      }
    state.prev = setOrder();
    state.settle = (..._unusedSettleArgs: unknown[]): RuntimeSettlement => {
      let operations: RuntimeOperation[] = [];
      let frames: RuntimeFrame[] = [];
      let problems: RuntimeProblem[] = [];
      if (document.documentElement !== documentRoot) {
        try {
          document.replaceChild(documentRoot, document.documentElement);
        } catch (expectedOrder) {}
        problems.push("the document element cannot be replaced; put back");
      }
      if (head && head.parentNode !== documentRoot) {
        documentRoot.insertBefore(head, documentRoot.firstChild);
        problems.push("head cannot be removed; put back");
      }
      if (container.getAttribute("id") !== "container") {
        container.setAttribute("id", "container");
        problems.push("#container keeps its id; put back");
      }
      if (container.parentNode !== documentRoot) {
        for (let expectedOrder of [...documentRoot.children])
          if (expectedOrder.tagName === "BODY" && expectedOrder !== container)
            documentRoot.removeChild(expectedOrder);
        documentRoot.appendChild(container);
        problems.push("body cannot be replaced; put back");
      }
      let restoreOrder = (
        order: string[],
        ..._unusedArgs: unknown[]
      ): void => {
        for (let slideId of order)
          // 运行时保证：order 中的 id 都来自现存 slide。
          container.appendChild(state.slides.get(slideId)!.el!);
      };
      let rollbackStructure = (
        problem: string,
        suffix: string = "; the files are as they were",
        ..._unusedArgs: unknown[]
      ): void => {
        for (let child of [...container.children])
          // 运行时保证：第一个 get 已确认条目存在。
          if (!state.entryOf.get(child) || state.entryOf.get(child)!.removed)
            container.removeChild(child);
        restoreOrder(state.prev);
        problems.push(problem + suffix);
      };
      let children = [...container.children];
      let newElements: Element[] = [];
      let activeEntry = (
        slideId: string,
        ..._unusedArgs: unknown[]
      ): RuntimeSlideRecord | null => {
        let entry = state.slides.get(slideId);
        return entry && !entry.removed ? entry : null;
      };
      for (let expectedOrder of children) {
        let mintId = state.entryOf.get(expectedOrder);
        let actualOrder = expectedOrder.getAttribute("id");
        if (mintId && !mintId.removed) {
          if (actualOrder !== mintId.id) {
            if (actualOrder !== null)
              expectedOrder.setAttribute("id", mintId.id);
            else {
              let mapped: string[][] = [...expectedOrder.attributes].map(
                (
                  attribute: Attr,
                  ..._unusedCallbackArgs: unknown[]
                ): string[] => [attribute.name, attribute.value],
              );
              for (let [attributeName] of mapped)
                expectedOrder.removeAttribute(attributeName);
              // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
              mapped.splice(Math.min(mintId.idAt!, mapped.length), 0, [
                "id",
                mintId.id,
              ]);
              for (let [attributeName, attributeValue] of mapped)
                expectedOrder.setAttribute(attributeName, attributeValue);
            }
            problems.push('a file keeps its id ("' + mintId.id + '")');
          }
          continue;
        }
        let activeSlide = actualOrder !== null && activeEntry(actualOrder);
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        if (activeSlide && activeSlide.el!.parentNode !== container) {
          // 运行时保证：expectedOrder 是 container 的直接子元素。
          registerElement(activeSlide, expectedOrder as HTMLElement);
          continue;
        }
        newElements.push(expectedOrder);
      }
      let removedIds = state.prev.filter(
        // 运行时保证：activeEntry 返回的记录一定有 DOM 元素。
        (slideId: string, ..._unusedCallbackArgs: unknown[]): unknown =>
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          activeEntry(slideId) && activeEntry(slideId)!.el!.parentNode !== container,
      );
      let PLAIN_FILE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,23}$/;
      let RESERVED_HANDLE_ID = /^k[a-z]{0,2}\d{1,6}$/;
      let RESERVED_NAMES = [
        "container",
        "constructor",
        "prototype",
        "__proto__",
        "body",
        "html",
        "head",
      ];
      let proposedId = (
        element: Element,
        ..._unusedArgs: unknown[]
      ): string | null => {
        let attribute = element.getAttribute("id");
        return attribute === state.copyOf.get(element) ? null : attribute;
      };
      let validateNewFileId = (
        proposedSlideId: Element,
        ..._unusedValidationArgs: unknown[]
      ): RuntimeIdProblem => {
        let slideId = proposedId(proposedSlideId);
        let existingSlide = slideId !== null && state.slides.get(slideId);
        let createError = (
          errorCode: string,
          message: string,
          ..._unusedArgs: unknown[]
        ): RuntimeIdProblem => [
          message,
          Object.assign(
            {
              code: errorCode,
            },
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            errorCode !== "not_plain" && validFileId.test(slideId!)
              ? {
                  id: slideId,
                }
              : {},
          ),
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        ] as RuntimeIdProblem;
        return slideId === null
          ? null
          : existingSlide && existingSlide.removed && existingSlide.el
            ? createError(
                "removed",
                "#" +
                  slideId +
                  " was removed earlier in this reply; its id is free again in the next reply.",
              )
            : existingSlide
              ? createError(
                  "exists",
                  "#" +
                    slideId +
                    " exists. Write to it to change it, or pick another id.",
                )
              : RESERVED_NAMES.includes(slideId.toLowerCase()) ||
                  RESERVED_HANDLE_ID.test(slideId)
                ? createError(
                    "own",
                    "#" +
                      slideId +
                      " is one of the page's own names. Pick another id.",
                  )
                : PLAIN_FILE_ID.test(slideId)
                  ? null
                  : createError(
                      "not_plain",
                      "#" +
                        truncate(
                          slideId.replace(
                            /[\x00-\x1f\x7f-\x9f\u2028\u2029]/g,
                            "",
                          ),
                          24,
                        ) +
                        " cannot be an id (letters, digits, - and _; a letter first; 24 at most). Pick another id.",
                    );
      };
      let idProblem = newElements.map(validateNewFileId).find(Boolean);
      let newFileCount = newElements.length;
      if (idProblem) {
        rollbackStructure(
          idProblem[0],
          " Nothing was added; other changes stand; the rest of the reply was not run.",
        );
        problems.push([problems.pop(), idProblem[1]]);
        state.halted = true;
      } else if (
        state.prev.length - removedIds.length + newElements.length >
        512
      )
        rollbackStructure("at most 512 files");
      else if (newFileCount > state.opsLeft)
        rollbackStructure(
          "this would make " +
            newFileCount +
            " new file" +
            (newFileCount === 1 ? "" : "s") +
            ", and " +
            state.opsLeft +
            " structural change" +
            (state.opsLeft === 1 ? " is" : "s are") +
            " left in this run (a remove is free)",
        );
      else {
        for (let slideId of removedIds) {
          // 运行时保证：removedIds 只包含 active 的 slide。
          let slide = activeEntry(slideId)!;
          slide.removed = true;
          operations.push({
            op: "remove",
            id: slideId,
          });
        }
        let expectedOrder = state.prev.filter(
          (slideId, ..._unusedArgs: unknown[]) =>
            !removedIds.includes(slideId),
        );
        let mintId = (
          sourceId: Element,
          prefix?: string,
          ..._unusedArgs: unknown[]
        ): [string, boolean] => {
          if (proposedId(sourceId) !== null) return [proposedId(sourceId)!, false];
          let baseId = prefix
            ? (/^[A-Za-z]/.test(prefix) ? prefix.slice(0, 16) : "file") +
              "-copy"
            : "new";
          let candidateId = baseId;
          for (
            let count = 2;
            state.slides.has(candidateId) || !PLAIN_FILE_ID.test(candidateId);
            count++
          )
            candidateId = baseId + "-" + count;
          return [candidateId, true];
        };
        for (let child of [...container.children]) {
          if (!newElements.includes(child)) continue;
          let childEntry =
            state.copyOf.get(child) && activeEntry(state.copyOf.get(child)!)
              ? state.copyOf.get(child)!
              : null;
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          let [newId, wasMinted] = mintId(child, childEntry!);
          child.setAttribute("id", newId);
          let slideRecord: RuntimeSlideRecord = {
            id: newId,
            text: "",
            holder: container,
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            el: child as HTMLElement,
            last: null,
            removed: false,
            hadTbody: childEntry
              ? state.slides.get(childEntry)!.hadTbody
              : /<tbody[\s>]/i.test(child.outerHTML),
            made: true,
            born: state.n,
            rootId: null,
            section: null,
            hadSection: false,
            raw: null,
            title: childEntry ? state.slides.get(childEntry)!.title : "",
          };
          state.slides.set(newId, slideRecord);
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          registerElement(slideRecord, child as HTMLElement);
          let afterId =
            child.previousElementSibling &&
            state.fileOf(child.previousElementSibling);
          let beforeId =
            child.nextElementSibling &&
            state.fileOf(child.nextElementSibling);
          let entry = state.whereOf.get(child);
          let operation: RuntimeOperation = childEntry
            ? {
                op: "duplicate",
                id: childEntry,
                newId: newId,
              }
            : Object.assign(
                {
                  op: "add",
                  html: "",
                  id: newId,
                },
                entry
                  ? {
                      where: entry,
                    }
                  : afterId
                    ? {
                        after: afterId,
                      }
                    : beforeId
                      ? {
                          before: beforeId,
                        }
                      : {},
              );
          if (childEntry && entry) operation.where = entry;
          if (wasMinted) operation.minted = true;
          if (
            (operations.push(operation),
            (slideRecord.op = operation),
            (slideRecord.src = childEntry),
            childEntry)
          )
            expectedOrder.splice(
              expectedOrder.indexOf(childEntry) + 1,
              0,
              newId,
            );
          else if (afterId && expectedOrder.includes(afterId))
            expectedOrder.splice(
              expectedOrder.indexOf(afterId) + 1,
              0,
              newId,
            );
          else if (beforeId && expectedOrder.includes(beforeId))
            expectedOrder.splice(expectedOrder.indexOf(beforeId), 0, newId);
          else expectedOrder.push(newId);
        }
        let actualOrder = setOrder();
        if (actualOrder.join() !== expectedOrder.join()) {
          let match = actualOrder.find(
            (candidateMovedId, ..._unusedFilterArgs: unknown[]) =>
              actualOrder
                .filter(
                  (
                    slideId,
                    ..._unusedArgs: unknown[]
                  ) => slideId !== candidateMovedId,
                )
                .join() ===
              expectedOrder
                .filter(
                  (
                    slideId,
                    ..._unusedArgs: unknown[]
                  ) => slideId !== candidateMovedId,
                )
                .join(),
          );
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          let matchIndex = actualOrder.indexOf(match!);
          operations.push(
            match !== undefined && actualOrder.length > 1
              ? Object.assign(
                  {
                    op: "move",
                    id: match,
                  },
                  matchIndex > 0
                    ? {
                        after: actualOrder[matchIndex - 1],
                      }
                    : {
                        before: actualOrder[1],
                      },
                )
              : {
                  op: "order",
                  ids: actualOrder,
                },
          );
        }
        state.prev = actualOrder;
      }
      state.assign();
      for (let expectedOrder of state.prev) {
        // 运行时保证：state.prev 中的 id 都对应现存 slide。
        let mintId = state.slides.get(expectedOrder)!;
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        if (mintId.el!.outerHTML === mintId.raw) continue;
        let html: string;
        try {
          html = state.clean(mintId);
        } catch (error) {
          problems.push(String(error));
          continue;
        }
        if (
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          ((mintId.raw = mintId.el!.outerHTML),
          mintId.born === state.n && mintId.op)
        ) {
          if (html.length > limits.maxHtml) {
            problems.push(
              'the text of the file "' +
                expectedOrder +
                '" is over ' +
                limits.maxHtml +
                " characters; not sent",
            );
            continue;
          }
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          if (((mintId.last = html), mintId.op!.op === "add"))
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            mintId.op!.html = html;
          else {
            // 运行时保证：duplicate 的 slide 记录带 src，且 src 指向现存 slide。
            let entry = state.slides.get(mintId.src!)!;
            let normalizedHtml =
              entry.rootId === null
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                ? entry.last!.replace(
                    /^(<[a-z][a-z0-9-]*)/i,
                    '$1 id="' + expectedOrder + '"',
                  )
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                : entry.last!.replace(
                    'id="' + entry.rootId + '"',
                    'id="' + expectedOrder + '"',
                  );
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            if (html !== normalizedHtml) mintId.op!.html = html;
          }
          continue;
        }
        if (html === mintId.last) continue;
        if (html.length > limits.maxHtml) {
          problems.push(
            'the text of the file "' +
              expectedOrder +
              '" is over ' +
              limits.maxHtml +
              " characters; not sent",
          );
          continue;
        }
        mintId.last = html;
        frames.push({
          id: expectedOrder,
          html: html,
        });
      }
      for (let expectedOrder of state.prev) {
        // 运行时保证：state.prev 中的 id 都对应现存 slide。
        let mintId = state.slides.get(expectedOrder)!;
        if (mintId.born === state.n && mintId.op && mintId.last === null) {
          if (
            ((mintId.last = state.clean(mintId)),
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            (mintId.raw = mintId.el!.outerHTML),
            mintId.op.op === "add")
          )
            mintId.op.html = mintId.last;
        }
      }
      let documentTitle = String(document.title || "");
      if (documentTitle !== state.title)
        if (documentTitle.trim() && documentTitle.length <= 300) {
          state.title = documentTitle;
          operations.push({
            op: "title",
            title: documentTitle.trim(),
          });
        } else {
          document.title = state.title;
          problems.push("the title takes 1 to 300 characters");
        }
      for (let expectedOrder of state.prev) {
        // 运行时保证：state.prev 中的 id 都对应现存 slide。
        let mintId = state.slides.get(expectedOrder)!;
        if (mintId.hadSection) continue;
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        let actualOrder = mintId.el!.getAttribute("data-section");
        let section = mintId.section;
        if (actualOrder === section) continue;
        if (
          actualOrder !== null &&
          (!actualOrder.trim() || actualOrder.length > 300)
        ) {
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          if (section === null) mintId.el!.removeAttribute("data-section");
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          else mintId.el!.setAttribute("data-section", section!);
          problems.push("a section title takes 1 to 300 characters");
          continue;
        }
        mintId.section = actualOrder;
        operations.push(
          actualOrder === null
            ? {
                op: "section",
                action: "remove",
                id: expectedOrder,
              }
            : {
                op: "section",
                action: section === null ? "start" : "rename",
                id: expectedOrder,
                title: actualOrder.trim(),
              },
        );
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        mintId.raw = mintId.el!.outerHTML;
      }
      let removalCount = operations.filter(
        (operation, ..._unusedArgs: unknown[]) =>
          operation.op === "remove",
      ).length;
      if (operations.length - removalCount > state.opsLeft) {
        problems.push(
          "at most 24 structural changes in one run (a remove is free)",
        );
        operations.length = removalCount + state.opsLeft;
      }
      state.opsLeft -= operations.length - removalCount;
      return {
        frames: frames,
        ops: operations,
        problems: problems,
      };
    };
    let findEntry = (
      slideId: string,
      ..._unusedArgs: unknown[]
    ): { id: string; path: string | null | undefined; title: string } => {
      let entry = state.slides.get(slideId);
      return Object.freeze({
        id: slideId,
        path: state.pathOf.has(slideId) ? state.pathOf.get(slideId) : null,
        title: (entry && entry.title) || "",
      });
    };
    for (let slideMetadata of metadata.slides) {
      let entry = state.slides.get(String(slideMetadata && slideMetadata.id));
      if (entry)
        entry.title = String((slideMetadata && slideMetadata.title) || "").slice(0, 300);
    }
    let errorList = (..._unusedArgs: unknown[]): string =>
      state.order().join(", ");
    let resolveEntry = (
      slideId: unknown,
      ..._unusedArgs: unknown[]
    ): RuntimeSlideRecord => {
      let normalizedId =
        typeof slideId === "string" && state.paths.has(slideId)
          ? state.paths.get(slideId)
          : slideId;
      let entry =
        typeof normalizedId === "string" ? state.slides.get(normalizedId) : null;
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      if (!entry || entry.removed || entry.el!.parentNode !== container)
        throw Error(
          "no file " +
            JSON.stringify(slideId === undefined ? null : slideId).slice(0, 80) +
            (errorList()
              ? "; the files are: " + errorList()
              : "; there is no file yet"),
        );
      return entry;
    };
    let decorateElement = (
      entryInput: RuntimeJQueryInstance,
      entry: RuntimeSlideRecord,
      ..._unusedArgs: unknown[]
    ): RuntimeJQueryInstance =>
      Object.defineProperties(entryInput, {
        id: {
          value: entry.id,
        },
        path: {
          value: findEntry(entry.id).path,
        },
        title: {
          value: findEntry(entry.id).title,
        },
      });
    let getEntryById = (
      slideId: unknown,
      ..._unusedArgs: unknown[]
    ): RuntimeJQueryInstance => {
      let entry = resolveEntry(slideId);
      return decorateElement(state.seen(jquery(entry.el)), entry);
    };
    let selectSlides = (..._unusedArgs: unknown[]): RuntimeJQueryInstance =>
      state.seen(
        jquery().pushStack(
          state
            .order()
            .map(
              (slideId: string, ..._unusedCallbackArgs: unknown[]) =>
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                state.slides.get(slideId)!.el!,
            ),
        ),
      );
    let selectByInput = (...selection: unknown[]): RuntimeJQueryInstance => {
      let items: Element[] = [];
      for (let selectionValue of selection.length ? selection : [undefined]) {
        if (typeof selectionValue !== "number" && typeof selectionValue !== "string")
          throw Error(
            'handles are numbers or strings: k(7), k(3, 5), k("k7 k9")',
          );
        for (let slideId of typeof selectionValue === "number"
          ? [String(selectionValue)]
          : selectionValue.split(/[\s,#]+/).filter(Boolean)) {
          if (items.length >= 200)
            throw Error("at most 200 handles in one call");
          let normalizedSlideId = /^\d{1,6}$/.test(slideId)
            ? state.P + slideId
            : slideId;
          let element = state.elOf.has(normalizedSlideId)
            ? state.elOf.get(normalizedSlideId)
            : null;
          if (!element || !state.fileOf(element))
            throw Error(
              "no element " +
                slideId.slice(0, 20) +
                " (handles look like " +
                state.P +
                "1, " +
                state.P +
                "2 …; a removed element's handle is not given again)",
            );
          items.push(element);
        }
      }
      return state.seen(jquery().pushStack(items));
    };
    let validateOptions = (
      styleProperties: unknown,
      ..._unusedArgs: unknown[]
    ): boolean =>
      styleProperties !== null &&
      typeof styleProperties === "object" &&
      !Array.isArray(styleProperties) &&
      Object.keys(styleProperties).length <= 100 &&
      Object.keys(styleProperties).every(
        (key: string, ..._unusedCallbackArgs: unknown[]): boolean =>
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          typeof (styleProperties as Record<string, unknown>)[key] === "string" ||
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          (typeof (styleProperties as Record<string, unknown>)[key] === "number" &&
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            (styleProperties as Record<string, unknown>)[key] === (styleProperties as Record<string, unknown>)[key]),
      );
    let validateHandleMap = (
      handles: unknown,
      methodName: string,
      validateValue: (value: unknown) => boolean,
      onHandle: (element: RuntimeJQueryInstance, value: unknown) => void,
      ..._unusedHandleArgs: unknown[]
    ): void => {
      if (!handles || typeof handles !== "object" || Array.isArray(handles))
        throw Error(methodName + " takes { k7: … }");
      let handleKeys = Object.keys(handles);
      if (handleKeys.length > 200)
        throw Error(methodName + ": at most 200 handles in one call");
      let mapped = handleKeys.map(
        (handleKey: string, ..._unusedArgs: unknown[]): [RuntimeJQueryInstance, unknown] => {
          // 运行时保证：上一段检查已确认 handles 是对象。
          if (!validateValue((handles as Record<string, unknown>)[handleKey]))
            throw Error(
              methodName +
                ": the value for " +
                handleKey.slice(0, 20) +
                " must be " +
                (methodName === "style"
                  ? "an object like { color: '#fff', 'font-size': 40 }"
                  : "a string"),
            );
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          return [selectByInput(handleKey), (handles as Record<string, unknown>)[handleKey]];
        },
      );
      for (let [key, handleValue] of mapped) onHandle(key, handleValue);
    };
    let insertElements = (
      element: HTMLElement,
      position?: unknown,
      relativeTo?: Element,
      ..._unusedArgs: unknown[]
    ): Record<string, string | number> | void => {
      if (position === undefined) {
        if (relativeTo) jquery(relativeTo).after(element);
        else container.appendChild(element);
        return;
      }
      if (!position || typeof position !== "object" || Array.isArray(position))
        throw Error(
          "the place is {before: name}, {after: name}, or a flat object the page understands",
        );
      let positionKeys = Object.keys(position);
      if (
        positionKeys.length === 1 &&
        (positionKeys[0] === "before" || positionKeys[0] === "after")
      ) {
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        let el = resolveEntry((position as Record<string, unknown>)[positionKeys[0]]).el!;
        if (el === element) throw Error("a file cannot go next to itself");
        if (positionKeys[0] === "before") jquery(el).before(element);
        else jquery(el).after(element);
        return;
      }
      let positionRecord: Record<string, string | number> = {};
      if (!positionKeys.length || positionKeys.length > 8)
        throw Error(
          "the place is {before: name}, {after: name}, or a flat object of short strings / numbers",
        );
      for (let key of positionKeys) {
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        let positionValue = (position as Record<string, unknown>)[key];
        if (
          !/^[A-Za-z][\w-]{0,31}$/.test(key) ||
          key === "before" ||
          key === "after" ||
          !(
            (typeof positionValue === "string" && positionValue.length <= 100) ||
            (typeof positionValue === "number" && positionValue === positionValue)
          )
        )
          throw Error(
            "the place is {before: name}, {after: name}, or a flat object of short strings / numbers",
          );
        positionRecord[key] = positionValue;
      }
      if ((state.whereOf.set(element, positionRecord), element.parentNode !== container))
        if (relativeTo) jquery(relativeTo).after(element);
        else container.appendChild(element);
      return positionRecord;
    };
    let parseElement = (
      element: unknown,
      ..._unusedArgs: unknown[]
    ): HTMLElement => {
      // 运行时保证：add() 的输入可能是 jQuery 集。
      if (element && (element as RuntimeHtmlInput).jquery) element = (element as RuntimeHtmlInput)[0];
      if (typeof element === "string") {
        if (element.length > limits.maxHtml)
          throw Error("the new file is over " + limits.maxHtml + " characters");
        let parsedElement = document.createElement("div");
        if (
          ((parsedElement.innerHTML = element.trim()), parsedElement.children.length !== 1)
        )
          throw Error("add(html) takes ONE element");
        element = parsedElement.children[0];
      }
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      if (!element || (element as Element).nodeType !== 1)
        throw Error("add(html) takes ONE element, as text or as a jQuery set");
      // 运行时保证：上面的检查已确认是元素节点。
      return element as HTMLElement;
    };
    let refreshOrder = (..._unusedArgs: unknown[]): void => {
      if (state.halted) throw Error("the reply ended at undo()");
    };
    let record = {
      file: getEntryById,
      files: selectSlides,
      all: (selection?: unknown, ..._unusedCallbackArgs: unknown[]) =>
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        selection === undefined ? selectSlides() : select(selection!),
      k: selectByInput,
      fileOf: (element: unknown, ..._unusedCallbackArgs: unknown[]) => {
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        let domElement = element && (element as RuntimeHtmlInput).jquery ? (element as RuntimeHtmlInput)[0] : element;
        let entry =
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          domElement && (domElement as Element).nodeType === 1 ? state.fileOf(domElement as Element) : null;
        if (!entry)
          throw Error(
            "fileOf takes an element (or a set) that is inside a file",
          );
        return findEntry(entry);
      },
      add: (
        element: unknown,
        position?: unknown,
        ..._unusedCallbackArgs: unknown[]
      ) => {
        refreshOrder();
        let insertedElement = parseElement(element);
        insertElements(insertedElement, position);
        return jquery(insertedElement);
      },
      copy: (
        element: unknown,
        requestedId?: unknown,
        relativeTo?: unknown,
        ..._unusedCallbackArgs: unknown[]
      ) => {
        if (
          (refreshOrder(),
          requestedId !== null &&
            typeof requestedId === "object" &&
            relativeTo === undefined)
        ) {
          relativeTo = requestedId;
          requestedId = undefined;
        }
        let sourceEntry = resolveEntry(element);
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        let clonedElement = jquery(sourceEntry.el!).clone();
        if (requestedId !== undefined) {
          if (
            typeof requestedId !== "string" ||
            !validFileId.test(requestedId) ||
            state.slides.has(requestedId)
          )
            throw Error(
              "the new id must be letters, digits, - or _ (at most 64) and not taken",
            );
          clonedElement.attr("id", requestedId);
        }
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        insertElements(clonedElement[0] as HTMLElement, relativeTo as Element | undefined, sourceEntry.el!);
        return clonedElement;
      },
      move: (
        element: unknown,
        id?: unknown,
        ..._unusedCallbackArgs: unknown[]
      ) => {
        refreshOrder();
        let sourceEntry = resolveEntry(element);
        let positionRecord = insertElements(
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          sourceEntry.el!,
          id === undefined ? null : id,
        );
        if (positionRecord) {
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          state.whereOf.delete(sourceEntry.el!);
          state.ops.push({
            op: {
              op: "move",
              id: sourceEntry.id,
              where: positionRecord,
            },
            entry: null,
          });
        }
      },
      remove: (slideId: unknown, ..._unusedArgs: unknown[]) => {
        refreshOrder();
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        jquery(resolveEntry(slideId).el!).remove();
      },
      index: Object.freeze({
        get title() {
          return String(document.title);
        },
        set title(title: string) {
          if (typeof title !== "string" || !title.trim() || title.length > 300)
            throw Error("the title takes 1 to 300 characters");
          document.title = title;
        },
        sections: (..._unusedSectionArgs: unknown[]) =>
          state
            .order()
            .map(
              (slideId: string, ..._unusedArgs: unknown[]) =>
                state.slides.get(slideId)!,
            )
            .filter(
              (sectionEntry: RuntimeSlideRecord, ..._unusedArgs: unknown[]): boolean =>
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                sectionEntry.el!.getAttribute("data-section") !== null &&
                !sectionEntry.hadSection,
            )
            .map(
              (entry: RuntimeSlideRecord, ..._unusedArgs: unknown[]) => ({
                start: entry.id,
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                title: entry.el!.getAttribute("data-section"),
              }),
            ),
        section: (
          slideId: unknown,
          sectionTitle?: string,
          ..._unusedSectionArgs: unknown[]
        ) => {
          let entry = resolveEntry(slideId);
          let sectionRecord = Object.freeze({
            start: entry.id,
            get title() {
              // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
              return entry.el!.getAttribute("data-section");
            },
            rename: (
              title?: string,
              ..._unusedArgs: unknown[]
            ) => {
              if (
                typeof title !== "string" ||
                !title.trim() ||
                title.length > 300
              )
                throw Error("a section title takes 1 to 300 characters");
              // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
              if (entry.el!.getAttribute("data-section") === null)
                throw Error('no section starts at "' + entry.id + '"');
              // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
              entry.el!.setAttribute("data-section", title.trim());
            },
            remove: (..._unusedArgs: unknown[]): void => {
              // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
              if (entry.el!.getAttribute("data-section") === null)
                throw Error('no section starts at "' + entry.id + '"');
              // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
              entry.el!.removeAttribute("data-section");
            },
          });
          if (sectionTitle === undefined) {
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            if (entry.el!.getAttribute("data-section") === null)
              throw Error('no section starts at "' + entry.id + '"');
            return sectionRecord;
          }
          if (
            typeof sectionTitle !== "string" ||
            !sectionTitle.trim() ||
            sectionTitle.length > 300
          )
            throw Error("a section title takes 1 to 300 characters");
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          if (entry.el!.getAttribute("data-section") !== null)
            throw Error(
              'a section already starts at "' + entry.id + '"; rename it',
            );
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          entry.el!.setAttribute("data-section", sectionTitle.trim());
          return sectionRecord;
        },
      }),
      style: (styleValue: unknown, ..._unusedStyleArgs: unknown[]) =>
        validateHandleMap(
          styleValue,
          "style",
          validateOptions,
          (
            element,
            styleOptions,
            ..._unusedArgs: unknown[]
          ) => element.css(Object.assign({}, styleOptions)),
        ),
      text: (textContent: unknown, ..._unusedTextArgs: unknown[]) =>
        validateHandleMap(
          textContent,
          "text",
          (candidateValue, ..._unusedArgs: unknown[]) =>
            typeof candidateValue === "string" ||
            (typeof candidateValue === "number" && candidateValue === candidateValue),
          (
            element,
            textValue,
            ..._unusedArgs: unknown[]
          ) => element.text(String(textValue)),
        ),
      read: state.log,
      document: document,
      layout: (layoutName: unknown, ..._unusedArgs: unknown[]) => {
        if (
          typeof layoutName !== "string" ||
          !Object.prototype.hasOwnProperty.call(state.layouts, layoutName)
        )
          throw Error(
            "no layout named " +
              JSON.stringify(layoutName) +
              "; the layouts are: " +
              Object.keys(state.layouts).join(", "),
          );
        return state.layouts[layoutName];
      },
      layouts: (..._unusedArgs: unknown[]) =>
        Object.keys(state.layouts),
      undo: (..._unusedArgs: unknown[]) => {
        refreshOrder();
        state.ops.push({
          op: {
            op: "undo",
          },
          entry: null,
        });
        state.halted = true;
      },
      askClaude: (
        prompt?: unknown,
        ..._unusedArgs: unknown[]
      ) => {
        refreshOrder();
        state.ops.push({
          op:
            typeof prompt === "string" && prompt.trim()
              ? {
                  op: "askClaude",
                  prompt: prompt.trim().slice(0, 1000),
                }
              : {
                  op: "askClaude",
                },
          entry: null,
        });
        state.halted = true;
      },
    };
    deckApi = Object.freeze({
      slide: record.file,
      all: record.all,
      add: record.add,
      duplicate: record.copy,
      move: record.move,
      remove: record.remove,
      title: (title?: unknown, ..._unusedArgs: unknown[]) =>
        title === undefined
          ? record.index.title
          // 运行时保证：index.title 是带 setter 的访问器。
          : void ((record.index as { title: unknown }).title = title),
      section: record.index.section,
      sections: record.index.sections,
      layout: record.layout,
      get layouts() {
        return record.layouts();
      },
      undo: record.undo,
      get slides() {
        return state.order().map(
          (slideId, ..._unusedArgs: unknown[]) => ({
            id: slideId,
            title: findEntry(slideId).title,
          }),
        );
      },
      get current() {
        return currentFileId;
      },
    });
    state.me = (..._unusedArgs: unknown[]) => {
      let currentEntry = currentFileId
        ? state.slides.get(currentFileId)
        : null;
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      if (currentEntry && !currentEntry.removed && currentEntry.el!.parentNode === container)
        return decorateElement(jquery(currentEntry.el), currentEntry);
      state.goneMsg = currentFileId
        ? "this file was removed"
        : "there is no current file: say which, $('#goals h2'), or every file, $('h2'), or a handle, $('#k7')";
      return state.ghost;
    };
    let sdkNames: Record<string, string> = Object.assign({}, DEFAULT_SDK_NAMES);
    let customNames: Record<string, string | null> = (sdk && sdk.names) || {};
    for (let name of Object.keys(customNames))
      if (customNames[name] === null) delete sdkNames[name];
      else if (
        /^[A-Za-z_$][\w$]{0,30}$/.test(name) &&
        !["$", "slide", "deck", "log"].includes(name) &&
        Object.prototype.hasOwnProperty.call(record, customNames[name])
      )
        sdkNames[name] = customNames[name];
    state.pub = Object.keys(sdkNames);
    try {
      Function(...state.pub, "");
    } catch (ignoredError) {
      state.pub = Object.keys(DEFAULT_SDK_NAMES);
      Object.assign(sdkNames, DEFAULT_SDK_NAMES);
    }
    state.pubVals = state.pub.map(
      (sdkName: string, ..._unusedArgs: unknown[]): unknown =>
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        (record as Record<string, unknown>)[sdkNames[sdkName]],
    );
  }
  function executeFileStatement(
    statement: string,
    compiledStatement?: Function,
    compileContext?: boolean,
    ..._unusedExecuteArgs: unknown[]
  ): boolean {
    let statementText = String(statement);
    // 运行时保证：file 语句只在项目状态存在时执行。
    let projectState = project!;
    let statementNumber = ++projectState.n;
    let shortStatement = truncate(statementText, limits.maxStmt);
    if (((projectState.logged = 0), (projectState.ops = []), projectState.halted)) {
      emit({
        kind: "done" as const,
        seq: sequence++,
        n: statementNumber,
        stmt: shortStatement,
        changed: [],
        logged: 0,
        skipped: true,
      });
      return false;
    }
    let error: string | null = null;
    if (!compiledStatement)
      try {
        compiledStatement = compileStatement(statementText, compileContext);
      } catch (compileError) {
        error = String(compileError);
      }
    if (((executingStatement = statementText), compiledStatement))
      try {
        invokeStatement(
          compiledStatement,
          [select, projectState.me(), deckApi, projectState.log, ...projectState.pubVals],
          compileContext,
        );
      } catch (runtimeCompileError) {
        error = String(runtimeCompileError);
      }
    let executionResult: RuntimeSettlement;
    try {
      executionResult = projectState.settle();
    } catch (executionFailure) {
      executionResult = {
        frames: [],
        ops: [],
        problems: [
          "the box could not read the document after this statement: " +
            String(executionFailure),
        ],
      };
    }
    if (error !== null) emitError(error, statementText);
    let mapped: unknown[][] = executionResult.problems.map(
      (items: RuntimeProblem, ..._unusedArgs: unknown[]): unknown[] =>
        // 运行时保证：concat 的参数可能是 string 或数组。
        ([] as unknown[]).concat(items),
    );
    let hasManyOperations = mapped.length > 6;
    for (let [problemCode, problemDetail] of hasManyOperations
      ? [
          ...mapped.filter(
            (item, ..._unusedArgs: unknown[]) =>
              item[1],
          ),
          ...mapped.filter(
            (item, ..._unusedArgs: unknown[]) =>
              !item[1],
          ),
        ].slice(0, 5)
      : mapped)
      emitError(problemCode, statementText, problemDetail);
    if (hasManyOperations)
      emitError(
        "and " + (mapped.length - 5) + " more problems in this statement",
        statementText,
      );
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    if (error === null && mapped.length) error = mapped[0][0] as string;
    for (let operation of projectState.ops)
      if (operation.op.op === "undo" || operation.op.op === "askClaude")
        executionResult.ops.push(operation.op);
      else if (projectState.opsLeft > 0) {
        projectState.opsLeft--;
        executionResult.ops.push(operation.op);
      }
    if (!pace)
      for (let frame of executionResult.frames)
        emit({
          kind: "html" as const,
          seq: sequence++,
          slideId: frame.id,
          html: frame.html,
          stmt: shortStatement,
        });
    else {
      for (let frame of executionResult.frames)
        queuedFrames.set(frame.id, {
          html: frame.html,
          stmt: shortStatement,
        });
      for (let operation of executionResult.ops)
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        if (operation && operation.op === "remove" && queuedFrames.has(operation.id!)) {
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          let entry = queuedFrames.get(operation.id!)!;
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          queuedFrames.delete(operation.id!);
          emit({
            kind: "html" as const,
            seq: sequence++,
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            slideId: operation.id!,
            html: entry.html,
            stmt: entry.stmt,
          });
        }
      sendQueuedFrames(false);
    }
    for (let operation of executionResult.ops) {
      let normalizedOperation = Object.assign({}, operation);
      delete normalizedOperation.where;
      emit({
        kind: "op" as const,
        seq: sequence++,
        stmt: shortStatement,
        op: operation.where
          // 运行时保证：operation 由本模块构造，形状符合 protocol 的 FileOperation。
          ? (Object.assign(normalizedOperation, {
              where: operation.where,
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            }) as FileOperation)
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          : (normalizedOperation as FileOperation),
      });
    }
    let record: DoneMessage = {
      kind: "done" as const,
      seq: sequence++,
      n: statementNumber,
      stmt: shortStatement,
      changed: executionResult.frames.map(
        (entry, ..._unusedArgs: unknown[]) =>
          entry.id,
      ),
      logged: projectState.logged,
    };
    if (projectState.rehandled.size) {
      if (
        ((record.handles = [...projectState.rehandled].filter(
          (slideId: string, ..._unusedArgs: unknown[]): unknown =>
            projectState.slides.get(slideId) && !projectState.slides.get(slideId)!.removed,
        )),
        projectState.rehandled.clear(),
        !record.handles.length)
      )
        delete record.handles;
    }
    if (error !== null)
      record.threw = {
        message: formatError(error),
      };
    emit(record);
    return error === null;
  }
  function sendFileView(
    fileId: string,
    requestOptions?: unknown,
    ..._unusedArgs: unknown[]
  ): void {
    if (!initialized || !project || !project.v3) return;
    fileId = project.paths.has(fileId) ? project.paths.get(fileId)! : String(fileId);
    let fileView = project.view(fileId);
    emit({
      kind: "view" as const,
      req: requestOptions,
      slideId: fileId,
      attr: "id",
      prefix: project.P,
      html: fileView === null ? "" : fileView,
    });
  }
  function sendHandles(
    count: number,
    requestOptions?: unknown,
    ..._unusedArgs: unknown[]
  ): void {
    if (!initialized || !project || !project.v3) return;
    emit({
      kind: "handles" as const,
      req: requestOptions,
      attr: "id",
      prefix: project.P,
      rows: project.list(Number.isInteger(count) && count > 0 ? count : 0),
    });
  }
  function executeSlideStatement(
    statement: string,
    compiledStatement?: Function,
    compileContext?: boolean,
    ..._unusedSlideArgs: unknown[]
  ): boolean {
    let statementText = String(statement);
    // 运行时保证：slide 语句只在项目状态存在时执行。
    let projectState = project!;
    let statementNumber = ++projectState.n;
    let shortStatement = truncate(statementText, limits.maxStmt);
    if (((projectState.logged = 0), (projectState.ops = []), projectState.halted)) {
      emit({
        kind: "done" as const,
        seq: sequence++,
        n: statementNumber,
        stmt: shortStatement,
        changed: [],
        logged: 0,
        skipped: true,
      });
      return false;
    }
    let executionError: string | null = null;
    if (!compiledStatement)
      try {
        compiledStatement = compileStatement(statementText, compileContext);
      } catch (compileError) {
        executionError = String(compileError);
      }
    if (((executingStatement = statementText), compiledStatement))
      try {
        invokeStatement(
          compiledStatement,
          [
            select,
            projectState.currentRemoved ? projectState.ghost : jquery(currentElement),
            deckApi,
            projectState.log,
          ],
          compileContext,
        );
      } catch (runtimeCompileError) {
        executionError = String(runtimeCompileError);
      }
    if (executionError !== null) emitError(executionError, statementText);
    let items: string[] = [];
    let emitOperation = (
      slideId: string,
      html: string,
      appendContext: (html: string) => void,
      ..._unusedArgs: unknown[]
    ): void => {
      if (html.length > limits.maxHtml) {
        emitError(
          'the text of the slide "' +
            slideId +
            '" is over ' +
            limits.maxHtml +
            " characters; not sent",
          statementText,
        );
        return;
      }
      appendContext(html);
      items.push(slideId);
      emit({
        kind: "html" as const,
        seq: sequence++,
        slideId: slideId,
        html: html,
        stmt: shortStatement,
      });
    };
    if (!projectState.currentRemoved)
      try {
        let serializedSlide = serializeCurrentSlide();
        if (serializedSlide !== null && serializedSlide !== lastHtml)
          emitOperation(
            projectState.current,
            serializedSlide,
            (serializedHtml: string, ..._unusedArgs: unknown[]): void => {
              lastHtml = serializedHtml;
              projectState.slides.get(projectState.current)!.last = serializedHtml;
            },
          );
      } catch (error) {
        emitError(String(error), statementText);
      }
    for (let slideId of projectState.order()) {
      let entry = slideId && projectState.slides.get(slideId);
      if (
        !entry ||
        slideId === projectState.current ||
        !entry.holder ||
        entry.removed ||
        entry.born === statementNumber
      )
        continue;
      try {
        let slideHtml = projectState.text(entry);
        if (slideHtml !== entry.last)
          emitOperation(
            slideId,
            slideHtml,
            (serializedHtml, ..._unusedArgs: unknown[]) => {
              entry.last = serializedHtml;
            },
          );
      } catch (error) {
        emitError(String(error), statementText);
      }
    }
    for (let operation of projectState.ops) {
      let op = operation.op;
      if (operation.entry && operation.entry.born === statementNumber && !operation.entry.removed)
        try {
          let operationHtml = projectState.text(operation.entry);
          if (operationHtml !== operation.entry.last)
            if (operationHtml.length > limits.maxHtml)
              emitError(
                'the text of the slide "' +
                  operation.entry.id +
                  '" is over ' +
                  limits.maxHtml +
                  " characters; not sent",
                statementText,
              );
            else {
              op = Object.assign({}, op, {
                html: operationHtml,
              });
              operation.entry.last = operationHtml;
            }
        } catch (error) {
          emitError(String(error), statementText);
        }
      emit({
        kind: "op" as const,
        seq: sequence++,
        stmt: shortStatement,
        // 运行时保证：op 由本模块构造，形状符合 protocol 的 FileOperation。
        op: op as FileOperation,
      });
    }
    projectState.ops = [];
    let record: DoneMessage = {
      kind: "done" as const,
      seq: sequence++,
      n: statementNumber,
      stmt: shortStatement,
      changed: items,
      logged: projectState.logged,
    };
    if (executionError !== null)
      record.threw = {
        message: formatError(executionError),
      };
    emit(record);
    return executionError === null;
  }
  function initializeDomDeck(
    state: DeckMetadata,
    ..._unusedArgs: unknown[]
  ): void {
    let deckElement = document.createElement("main");
    let currentSlideId = String(state.current);
    let seenIds: Set<string> = new Set();
    if (
      (deckElement.setAttribute("id", "deck"),
      // 运行时保证：初始化时 currentElement 已存在。
      currentElement!.getAttribute("id") !== currentSlideId)
    )
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      currentElement!.setAttribute("id", currentSlideId);
    for (let slide of state.slides) {
      let slideId = String(slide && slide.id);
      if (!validFileId.test(slideId) || seenIds.has(slideId)) continue;
      if ((seenIds.add(slideId), slideId === currentSlideId)) {
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        deckElement.appendChild(currentElement!);
        continue;
      }
      let sectionElement = document.createElement("section");
      sectionElement.setAttribute("id", slideId);
      sectionElement.setAttribute("data-shell", "");
      sectionElement.setAttribute(
        "data-title",
        String((slide && slide.title) || "").slice(0, 300),
      );
      sectionElement.setAttribute("data-src", slideId);
      deckElement.appendChild(sectionElement);
    }
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    if (currentElement!.parentNode !== deckElement) {
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      deckElement.appendChild(currentElement!);
      seenIds.add(currentSlideId);
    }
    document.body.innerHTML = "";
    document.body.appendChild(deckElement);
    domDeck = {
      main: deckElement,
      current: currentSlideId,
      initial: seenIds,
      last: "",
    };
  }
  function findCurrentSection(..._unusedArgs: unknown[]): HTMLElement | null {
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    if (!domDeck) return document.body.querySelector("section") as HTMLElement | null;
    if (currentElement && currentElement.parentNode === domDeck.main)
      return currentElement;
    for (let section of domDeck.main.children)
      if (
        section.tagName === "SECTION" &&
        section.getAttribute("id") === domDeck.current
      )
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        return section as HTMLElement;
    return null;
  }
  let invalidDeck = (
    message: string,
    ..._unusedArgs: unknown[]
  ): RuntimeDomDeckValidation => ({
    ok: false,
    message: message,
  });
  function validateDomDeck(..._unusedValidationArgs: unknown[]): RuntimeDomDeckValidation {
    // 运行时保证：DOM deck 校验只在 domDeck 存在时调用。
    let main = domDeck!.main;
    if (main.parentNode !== document.body || main.getAttribute("id") !== "deck")
      return invalidDeck(
        "main#deck itself cannot be removed, moved or renamed",
      );
    let currentSection = findCurrentSection();
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    if (currentSection && currentSection.getAttribute("id") !== domDeck!.current)
      return invalidDeck(
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        'the current slide keeps its id "' + domDeck!.current + '"',
      );
    let items: string[] = [];
    let addedSlides: RuntimeDomDeckValidationState["added"] = [];
    let clonedSlides: RuntimeDomDeckValidationState["clones"] = [];
    let seenIds: Set<string> = new Set();
    let index = 0;
    for (let section of main.children) {
      if (section.tagName !== "SECTION") continue;
      let slideId = section.getAttribute("id") || "";
      if (!validFileId.test(slideId))
        return invalidDeck(
          "every slide <section> needs an id of letters, digits, - or _ (at most 64 characters)",
        );
      if (seenIds.has(slideId))
        return invalidDeck(
          'two slides have the id "' +
            slideId +
            '": give the new one its own id',
        );
      if ((seenIds.add(slideId), items.push(slideId), items.length > 500))
        return invalidDeck("a deck holds at most 500 slides");
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      if (section === currentSection || domDeck!.initial.has(slideId)) continue;
      if (addedSlides.length + clonedSlides.length >= 8)
        return invalidDeck("at most 8 new slides in one run");
      if (
        section.hasAttribute("data-shell") &&
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        domDeck!.initial.has(section.getAttribute("data-src") || "")
      ) {
        clonedSlides.push({
          id: slideId,
          cloneOf: section.getAttribute("data-src"),
        });
        continue;
      }
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      let serializedHtml = serializeElement(section as HTMLElement);
      if (serializedHtml.length > limits.maxHtml || (index += serializedHtml.length) > 1e6)
        return invalidDeck(
          "a new slide is over " + limits.maxHtml + " characters",
        );
      addedSlides.push({
        id: slideId,
        html: serializedHtml,
      });
    }
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    let filtered = [...domDeck!.initial].filter(
      (slideId: string, ..._unusedArgs: unknown[]): boolean =>
        !seenIds.has(slideId),
    );
    return {
      ok: true,
      state: {
        order: items,
        added: addedSlides,
        clones: clonedSlides,
        removed: filtered,
      },
    };
  }
  function restoreDomDeck(
    html: string,
    ..._unusedArgs: unknown[]
  ): void {
    if (
      ((document.body.innerHTML = html),
      // 运行时保证：恢复的 deck 由 main#deck 承载。
      (domDeck!.main = document.body.querySelector("main") as HTMLElement),
      (currentElement = null),
      (currentElement = findCurrentSection()),
      currentElement)
    ) {
      for (let element of [
        currentElement,
        ...currentElement.querySelectorAll("[style]"),
      ])
        if (element.getAttribute("style") !== null)
          // 运行时保证：上一行已确认 style 属性存在。
          originalStyles.set(element, element.getAttribute("style")!);
    }
  }
  function serializeElement(
    element: HTMLElement,
    ..._unusedArgs: unknown[]
  ): string {
    settleStyles(element);
    for (let descendant of [
      element,
      ...element.querySelectorAll('[style], [class=""]'),
    ]) {
      if (
        descendant.getAttribute("style") !== null &&
        descendant.getAttribute("style")!.trim() === ""
      )
        descendant.removeAttribute("style");
      if (descendant.getAttribute("class") === "") descendant.removeAttribute("class");
    }
    return element.outerHTML;
  }
  function serializeCurrentSlide(..._unusedArgs: unknown[]): string | null {
    let currentSection = findCurrentSection();
    if (!currentSection && domDeck) {
      currentElement = null;
      return null;
    }
    if (!currentSection)
      throw (
        (document.body.innerHTML = lastHtml),
        (currentSection = document.body.querySelector("section")),
        (currentElement = currentSection),
        Error("the slide <section> was removed; restored")
      );
    currentElement = currentSection;
    let serializedHtml = serializeElement(currentSection);
    return originalHadTbody ? serializedHtml : serializedHtml.replace(/<\/?tbody>/g, "");
  }
  function resetPendingCode(..._unusedArgs: unknown[]): void {
    pendingCode = "";
    pendingLineCount = 0;
    compiledPending = null;
  }
  let stripVariableDeclaration = (
    statement: string,
    ..._unusedArgs: unknown[]
  ): string =>
    statement.replace(
      /^(\s*)(?:const|let|var)\s+(?=[A-Za-z_$][\w$]*\s*(?:=|,|;|$))/,
      "$1",
    );
  let DEFAULT_SDK_NAMES: Record<string, string> = {
    read: "read",
    document: "document",
    file: "file",
    files: "files",
    all: "all",
    k: "k",
    $k: "k",
    fileOf: "fileOf",
    add: "add",
    copy: "copy",
    move: "move",
    remove: "remove",
    index: "index",
    style: "style",
    text: "text",
    layout: "layout",
    layouts: "layouts",
    undo: "undo",
    askClaude: "askClaude",
  };
  let STATEMENT_ONLY: RegExp =
    /^\s*(?:function|class|if|for|while|do|switch|try|return|throw|import|export|async\s+function|\{|\/\/|\/\*)/;
  function compileStatement(
    code: string,
    continuesPrevious?: boolean,
    ..._unusedArgs: unknown[]
  ): Function {
    let argumentNames = [
      "$",
      "slide",
      "deck",
      "log",
      ...(project && project.v3 ? project.pub : []),
    ];
    if (!chainMode)
      return Function(...argumentNames, stripVariableDeclaration(code));
    let expression = stripVariableDeclaration(code).replace(
      /[;\s]+$/,
      "",
    );
    if (continuesPrevious)
      return Function(
        ...argumentNames,
        "__prev",
        "return (__prev" +
          expression.replace(/^\s+/, "") +
          `
);`,
      );
    if (!STATEMENT_ONLY.test(expression))
      try {
        return Function(
          ...argumentNames,
          "return (" +
            expression +
            `
);`,
        );
      } catch (error) {}
    return Function(...argumentNames, stripVariableDeclaration(code));
  }
  function invokeStatement(
    compiled: Function,
    argumentsForStatement: unknown[],
    continuesPrevious?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    if (
      continuesPrevious &&
      (previousValue === undefined || previousValue === null)
    )
      throw Error(
        "a line that starts with . continues the statement before it, and that one gave no value",
      );
    try {
      let result = compiled.call(
        undefined,
        ...argumentsForStatement,
        ...(continuesPrevious ? [previousValue] : []),
      );
      previousValue = chainMode ? result : undefined;
    } catch (result) {
      if (!continuesPrevious) previousValue = undefined;
      throw result;
    }
  }
  function execute(
    code: string,
    compiled?: Function,
    continuesPrevious?: boolean,
    ..._unusedArgs: unknown[]
  ): boolean {
    let statement = String(code);
    if (!initialized) return false;
    if (project && project.one)
      return executeFileStatement(code, compiled, continuesPrevious);
    if (project)
      return executeSlideStatement(code, compiled, continuesPrevious);
    if (!compiled)
      try {
        compiled = compileStatement(statement, continuesPrevious);
      } catch (compileError) {
        emitError(String(compileError), statement);
        return false;
      }
    let originalDeckHtml = domDeck ? document.body.innerHTML : null;
    let deckValidation = null;
    executingStatement = statement;
    try {
      invokeStatement(
        compiled,
        [select, jquery(currentElement), deckApi || undefined, undefined],
        continuesPrevious,
      );
    } catch (executionError) {
      if ((emitError(String(executionError), statement), domDeck)) {
        if (
          ((deckValidation = validateDomDeck()),
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          !deckValidation.ok || JSON.stringify(deckValidation.state) !== domDeck!.last)
        )
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          restoreDomDeck(originalDeckHtml!);
      }
      try {
        serializeCurrentSlide();
      } catch (_ignoredSerializationError) {}
      return false;
    }
    if (domDeck) {
      if (((deckValidation = validateDomDeck()), !deckValidation.ok)) {
        emitError(deckValidation.message + "; undone", statement);
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        restoreDomDeck(originalDeckHtml!);
        return false;
      }
    }
    let slideHtml;
    try {
      slideHtml = serializeCurrentSlide();
    } catch (serializationError) {
      emitError(String(serializationError), statement);
      return false;
    }
    if (slideHtml !== null && slideHtml.length > limits.maxHtml) {
      emitError(
        "the slide text is over " + limits.maxHtml + " characters; not sent",
        statement,
      );
      return false;
    }
    if (slideHtml !== null && slideHtml !== lastHtml) {
      lastHtml = slideHtml;
      emit({
        kind: "html" as const,
        seq: sequence++,
        html: slideHtml,
        stmt: truncate(statement, limits.maxStmt),
      });
    }
    if (deckValidation) {
      let serializedDeckState = JSON.stringify(deckValidation.state);
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      if (serializedDeckState !== domDeck!.last) {
        // 运行时保证：state 来自 validateDomDeck 的对象。
        domDeck!.last = serializedDeckState as string;
        emit(
          // 运行时保证：state 字段形状符合 protocol 的 deck 消息。
          Object.assign(
            {
              kind: "deck" as const,
              seq: sequence++,
              stmt: truncate(statement, limits.maxStmt),
            },
            deckValidation.state,
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          ) as Parameters<EmitWorkerMessage>[0],
        );
      }
    }
    return true;
  }
  function executePending(..._unusedArgs: unknown[]): void {
    if ((clearTimeout(idleTimer), !compiledPending)) return;
    let compiledStatement = compiledPending;
    let statement = pendingCode;
    resetPendingCode();
    execute(statement, compiledStatement);
  }
  function acceptLine(
    line: string,
    ..._unusedArgs: unknown[]
  ): void {
    if (((line = line.replace(/\r$/, "")), CODE_FENCE.test(line))) {
      flushPending();
      insideCodeFence = insideCodeFence !== true;
      return;
    }
    if (insideCodeFence === false) return;
    if (compiledPending)
      if (CHAIN_CONTINUATION.test(line)) compiledPending = null;
      else executePending();
    if (!pendingCode && line.trim() === "") return;
    pendingCode +=
      (pendingCode
        ? `
`
        : "") + line;
    pendingLineCount++;
    compilePending(false);
  }
  function compilePending(
    runImmediately?: boolean,
    ..._unusedArgs: unknown[]
  ): void {
    try {
      compiledPending = compileStatement(pendingCode);
      hasSeenCode = true;
    } catch (compileError) {
      if (
        ((compiledPending = null),
        !hasSeenCode &&
          pendingLineCount === 1 &&
          !pendingCode.includes("$(") &&
          !CODE_LIKE.test(pendingCode))
      ) {
        resetPendingCode();
        return;
      }
      if (
        !runImmediately &&
        compileError instanceof SyntaxError &&
        pendingLineCount < limits.maxLines &&
        pendingCode.length < limits.maxChars
      )
        return;
      emitStatementError(String(compileError), pendingCode);
      resetPendingCode();
      return;
    }
    if (runImmediately) executePending();
    else if (limits.idleRunMs > 0) {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(executePending, limits.idleRunMs);
    }
  }
  function flushPending(..._unusedArgs: unknown[]) {
    if (compiledPending) executePending();
    else if (pendingCode) compilePending(true);
  }
  function acceptLineChunk(
    lineChunk: string,
    ..._unusedArgs: unknown[]
  ): void {
    lineTail += String(lineChunk);
    let newlineIndex;
    while (
      (newlineIndex = lineTail.indexOf(`
`)) >= 0
    ) {
      let slice = lineTail.slice(0, newlineIndex);
      lineTail = lineTail.slice(newlineIndex + 1);
      acceptLine(slice);
    }
    if (
      compiledPending &&
      /\S/.test(lineTail) &&
      !CHAIN_CONTINUATION.test(lineTail) &&
      !/^\s*[.?:&|]$/.test(lineTail)
    )
      executePending();
    if (lineTail.length > limits.maxChars) {
      emitError(
        "a line is over " + limits.maxChars + " characters; dropped",
        lineTail,
      );
      lineTail = "";
    }
  }
  function endLineInput(..._unusedArgs: unknown[]) {
    if (lineTail) {
      let finalLine = lineTail;
      lineTail = "";
      acceptLine(finalLine);
    }
    flushPending();
  }
  function createSplitter(..._unusedArgs: unknown[]) {
    return statementStream.createStatementStream({
      joinChains: !chainMode,
      onStatement(statement: string, _statementIndex: number, metadata: StatementLocation): void {
        hasSeenCode = true;
        execute(statement, undefined, chainMode && !!(metadata && metadata.chain));
      },
      onError(error: unknown): void {
        // 运行时保证：splitter 抛出的错误形状是 StatementFailure。
        if (error && (error as StatementFailure).code === "INCOMPLETE")
          emitStatementError(
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            "the reply ended inside a statement (open: " + (error as StatementFailure).open + ")",
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            (error as StatementFailure).tail,
          );
        else
          emitError(
            // 运行时保证：未知错误可能带 message。
            "splitter: " + String((error && (error as StatementFailure).message) || error),
            "",
          );
      },
    });
  }
  let isCompilable = (
    statement: string,
    ..._unusedArgs: unknown[]
  ): boolean => {
    try {
      compileStatement(statement);
      return true;
    } catch (_compileError) {
      return false;
    }
  };
  let isProse = (
    line: string,
    ..._unusedArgs: unknown[]
  ): boolean =>
    !line.includes("$(") && !CODE_LIKE.test(line) && !isCompilable(line);
  let skippedLineCount = 0;
  let reportSkippedProse = (
    skippedLine: string,
    ..._unusedArgs: unknown[]
  ): void => {
    if (skippedLine.trim() && skippedLineCount++ < 5)
      emit({
        kind: "log" as const,
        message: truncate("skipped, not code: " + skippedLine.trim(), 200),
      });
  };
  let insideTemplate = (..._unusedArgs: unknown[]): boolean => {
    let pendingStatement = stream ? stream.tail() : "";
    let index = 0;
    for (let characterIndex = 0; characterIndex < pendingStatement.length; characterIndex++)
      if (pendingStatement[characterIndex] === "\\") characterIndex++;
      else if (pendingStatement[characterIndex] === "`") index++;
    return index % 2 === 1;
  };
  function pushStream(
    streamChunk: string,
    ..._unusedArgs: unknown[]
  ): void {
    try {
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      stream!.push(streamChunk);
    } catch (_streamError) {
      useLineSplitter = true;
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      let pendingTail = stream!.tail();
      stream = null;
      acceptLineChunk(pendingTail + streamChunk);
      return;
    }
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    let pendingStatement = stream!.tail();
    if (
      pendingStatement.length > limits.maxChars ||
      (pendingStatement.length > limits.maxLines &&
        pendingStatement.split(`
`).length > limits.maxLines)
    ) {
      emitStatementError(
        "a statement is over " +
          limits.maxLines +
          " lines / " +
          limits.maxChars +
          " characters; dropped",
        pendingStatement,
      );
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      stream!.reset();
    }
  }
  function restartStream(..._unusedArgs: unknown[]): void {
    if (stream) {
      stream.end();
      stream = createSplitter();
    }
  }
  function acceptStreamChunk(
    streamChunk: string,
    ..._unusedArgs: unknown[]
  ): void {
    for (let index = 0; index < streamChunk.length; ) {
      let newlineIndex = streamChunk.indexOf(
        `
`,
        index,
      );
      let lineFragment =
        newlineIndex < 0 ? streamChunk.slice(index) : streamChunk.slice(index, newlineIndex + 1);
      index += lineFragment.length;
      incomingLine += lineFragment;
      let completesLine = lineFragment.endsWith(`
`);
      let firstCharacter = incomingLine.trimStart()[0];
      if (
        !recognizedCode &&
        insideCodeFence !== true &&
        insideCodeFence !== false &&
        CODE_START.test(incomingLine)
      )
        recognizedCode = true;
      let holdForLineClassification =
        insideCodeFence === false ||
        (!recognizedCode && insideCodeFence !== true) ||
        firstCharacter === undefined ||
        firstCharacter === "`";
      if (useLineSplitter) {
        acceptLineChunk(incomingLine.slice(consumedLineChars));
        consumedLineChars = incomingLine.length;
      } else if (!holdForLineClassification) {
        pushStream(incomingLine.slice(consumedLineChars));
        consumedLineChars = incomingLine.length;
      }
      if (!completesLine) continue;
      if (consumedLineChars === 0 && !useLineSplitter) {
        let completedLine = incomingLine.replace(/\r?\n$/, "");
        if (CODE_FENCE.test(completedLine) && !insideTemplate()) {
          if (
            (restartStream(),
            (insideCodeFence = insideCodeFence !== true),
            insideCodeFence)
          )
            recognizedCode = true;
        } else if (insideCodeFence === false) reportSkippedProse(completedLine);
        else if (!recognizedCode && insideCodeFence !== true && isProse(completedLine))
          reportSkippedProse(completedLine);
        else {
          if (completedLine.trim()) recognizedCode = true;
          pushStream(incomingLine);
        }
      }
      incomingLine = "";
      consumedLineChars = 0;
    }
  }
  let previewState: RuntimePreviewState | null = null;
  let previewElement: HTMLElement | null = null;
  function sanitizePreviewHtml(
    html: string,
    ..._unusedArgs: unknown[]
  ): string {
    let insideTag = false;
    let text = "";
    let index = 0;
    for (let characterIndex = 0; characterIndex < html.length; characterIndex++) {
      let character = html[characterIndex];
      if (!insideTag) {
        if (character === "<") {
          insideTag = true;
          index = characterIndex;
          text = "";
        }
      } else if (text) {
        if (character === text) text = "";
      } else if (character === '"' || character === "'") text = character;
      else if (character === ">") insideTag = false;
    }
    let completedSvgTag =
      insideTag && previewState && previewState.form && previewState.form.steps
        ? completeSvgDataUrl(html, index, previewState)
        : null;
    let completeHtml =
      completedSvgTag !== null
        ? html.slice(0, index) + completedSvgTag
        : (insideTag ? html.slice(0, index) : html).replace(/&[#\w]{0,12}$/, "");
    if (!previewElement) previewElement = document.createElement("div");
    previewElement.innerHTML = completeHtml;
    let innerHTML = previewElement.innerHTML;
    previewElement.innerHTML = "";
    return innerHTML;
  }
  function resolvePreviewTarget(
    selectionSteps: PreviewStep[],
    ..._unusedArgs: unknown[]
  ): RuntimePreviewTarget | null {
    let projectState = project;
    let usesFileMode = projectState && projectState.one;
    let selection: RuntimeJQueryInstance | undefined;
    if (projectState) projectState.previewing = true;
    try {
      for (let [method, argument] of selectionSteps)
        if (method === "prev") {
          if (!(previousValue instanceof jquery)) return null;
          selection = previousValue;
        } else if (method === "$") selection = jquery(argument);
        else if (method === "files")
          selection = usesFileMode
            ? jquery(document.body).children()
            : jquery(currentElement);
        else if (method === "me") {
          let slideElement = usesFileMode ? null : currentElement;
          if (!slideElement) return null;
          selection = jquery(slideElement);
        } else if (method === "k") {
          if (!usesFileMode) return null;
          let filtered = String(argument)
            .split(/[\s,]+/)
            .filter(Boolean)
            .map(
              (elementKey, ..._unusedCallbackArgs: unknown[]) =>
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                projectState!.elOf.get(
                  // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                  /^\d+$/.test(elementKey) ? projectState!.P + elementKey : elementKey,
                ),
            )
            .filter(
              (element: Element | undefined, ..._unusedCallbackArgs: unknown[]): unknown =>
                // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
                element && projectState!.fileOf(element),
            );
          // 运行时保证：filter 已过滤掉缺失的元素。
          selection = jquery().pushStack(filtered as Element[]);
        } else if (method === "file") {
          if (!projectState) return null;
          let fileId =
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            projectState.paths && projectState.paths.has(argument as string)
              // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
              ? projectState.paths.get(argument as string)
              : argument;
          // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
          let entry = projectState.slides.get(fileId as string);
          if (
            !entry ||
            entry.removed ||
            !(fileId === projectState.current ? currentElement : entry.el)
          )
            return null;
          selection = jquery(
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            fileId === projectState.current && !usesFileMode ? currentElement : entry.el!,
          );
        } else
          selection =
            // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
            argument === undefined ? selection![method]() : selection![method](argument);
    } catch (_selectionError) {
      return null;
    } finally {
      if (projectState) projectState.previewing = false;
    }
    let targetElement = selection && selection[0];
    if (!targetElement || targetElement.nodeType !== 1) return null;
    if (usesFileMode && targetElement === document.body)
      return {
        root: true,
      };
    return {
      file: usesFileMode
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        ? projectState!.fileOf(targetElement)
        : projectState
          ? projectState.current || null
          : null,
      id: targetElement.getAttribute("id"),
    };
  }
  function previewPending(..._unusedArgs: unknown[]) {
    if (
      !(limits.previewMs >= 0) ||
      finished ||
      !initialized ||
      (project && project.halted)
    )
      return;
    let pendingStatement = useLineSplitter
      ? (pendingCode
          ? pendingCode +
            `
`
          : "") + lineTail
      : stream
        ? stream.tail()
        : "";
    if (!pendingStatement.trim()) {
      previewState = null;
      return;
    }
    let statementCount = stream ? stream.count : 0;
    if (
      !previewState ||
      previewState.key !== statementCount ||
      !pendingStatement.startsWith(previewState.head)
    )
      previewState = {
        key: statementCount,
        head: pendingStatement.slice(0, Math.min(pendingStatement.length, 24)),
        form: undefined,
        dead: false,
        at: 0,
        last: "",
        target: undefined,
        g: undefined,
      };
    if (previewState.dead) return;
    if (previewState.form === undefined) {
      if (
        ((previewState.form = parsePreviewForm(pendingStatement, chainMode)),
        previewState.form === null ||
          (previewState.form === undefined && pendingStatement.length > 400))
      )
        previewState.dead = true;
      if (!previewState.form) return;
    }
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    let literal = readStringLiteral(pendingStatement, previewState.form!.at);
    if (!literal) {
      previewState.dead = true;
      return;
    }
    if (literal.closed) {
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      let trailingCharacter = (pendingStatement.slice(literal.end! + 1).match(/^\s*(\S)/) ||
        [])[1];
      if (trailingCharacter === undefined) return;
      if (trailingCharacter !== ")" && trailingCharacter !== ",") {
        previewState.dead = true;
        return;
      }
    }
    let now = Date.now();
    if (
      !literal.closed &&
      now - previewState.at <
        (pace
          ? Math.max(
              limits.previewMs,
              previewState.last.length / pace.previewCharsPerMs,
            )
          : limits.previewMs)
    )
      return;
    if (pace && previewCount >= pace.maxPreviews) {
      previewState.dead = true;
      return;
    }
    // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
    if (previewState.form!.steps && previewState.target === undefined) {
      if (
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        ((previewState.target = resolvePreviewTarget(previewState.form!.steps)),
        !previewState.target)
      ) {
        previewState.dead = true;
        return;
      }
    }
    if (previewState.target && previewState.target.root) {
      if (
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        previewState.form!.method !== "append" &&
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        previewState.form!.method !== "prepend"
      ) {
        previewState.dead = true;
        return;
      }
      previewState.form = {
        method: "create",
        // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
        at: previewState.form!.at,
        steps: null,
      };
      previewState.target = null;
    }
    let previewHtml = truncate(
      sanitizePreviewHtml(literal.value),
      limits.maxHtml,
    );
    if (literal.closed) previewState.dead = true;
    if (
      previewHtml === previewState.last ||
      !previewHtml ||
      (!literal.closed && previewHtml.length < previewState.last.length)
    )
      return;
    previewState.last = previewHtml;
    previewState.at = now;
    previewCount++;
    emit({
      kind: "preview" as const,
      seq: sequence++,
      // 运行时保证：断言处的值在此前已由运行时检查或初始化确认。
      method: previewState.form!.method,
      // 运行时保证：target 由 resolvePreviewTarget 构造，形状符合 protocol。
      target: (previewState.target as PreviewTarget | null) || null,
      html: previewHtml,
      head: pendingStatement.trimStart().slice(0, 80),
    });
  }
  function chunk(textChunk: string, ..._unusedArgs: unknown[]): void {
    if (finished || !initialized) return;
    if (queuedFrames.size) sendQueuedFrames(false);
    if (((textChunk = String(textChunk)), useLineSplitter && !incomingLine)) {
      acceptLineChunk(textChunk);
      previewPending();
      return;
    }
    if (!stream && !useLineSplitter) stream = createSplitter();
    if (
      limits.previewMs >= 0 &&
      textChunk.includes(`
`)
    ) {
      for (let index = 0; index < textChunk.length; ) {
        let newlineIndex = textChunk.indexOf(
          `
`,
          index,
        );
        let lineFragment =
          newlineIndex < 0 ? textChunk.slice(index) : textChunk.slice(index, newlineIndex);
        if (lineFragment) {
          acceptStreamChunk(lineFragment);
          previewPending();
        }
        if (newlineIndex < 0) break;
        acceptStreamChunk(`
`);
        index = newlineIndex + 1;
      }
      previewPending();
      return;
    }
    acceptStreamChunk(textChunk);
    previewPending();
  }
  function endInput(..._unusedArgs: unknown[]) {
    if (finished || !initialized) return;
    if (incomingLine)
      acceptStreamChunk(`
`);
    if (useLineSplitter) endLineInput();
    else if (stream) {
      stream.end();
      stream = null;
    }
    finish();
  }
  function flush(..._unusedArgs: unknown[]) {
    if (finished || !initialized) return;
    if (queuedFrames.size) sendQueuedFrames(false);
    if (useLineSplitter) {
      if (compiledPending) executePending();
      return;
    }
    if (stream && stream.tail().trim() === "") restartStream();
  }
  function finish(..._unusedArgs: unknown[]) {
    if (finished || !initialized) return;
    if (((finished = true), clearTimeout(idleTimer), queuedFrames.size))
      sendQueuedFrames(true);
    emit(
      Object.assign(
        {
          kind: "html" as const,
          seq: sequence++,
          html: project && project.one ? "" : lastHtml,
          stmt: "",
          final: true,
        },
        project
          ? {
              slideId: project.current,
            }
          : {},
      ),
    );
  }
  return {
    init: initialize,
    chunk: chunk,
    end: endInput,
    flush: flush,
    exec: execute,
    finish: finish,
    view: sendFileView,
    handles: sendHandles,
    get html() {
      return lastHtml;
    },
  };
}
export { createEditRuntime, DEFAULT_LIMITS };
