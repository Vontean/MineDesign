import { componentScopeName, nearestComponentName } from "./element-query";
import { cloneEditableNodes, createTextEditCopy, originalTextMarkup, restoreTextNodes } from "./text-edit-copy";
import { caretNodeAtPointer, isVisibleTextNode, restoreDescendantAccessibility, selectTextRange } from "./text-edit-dom";
import { plainTextFromDom, rebaseScriptTarget, resolveTextSeed } from "./text-edit-targets";
import { createTextEditView, editedTemplateId } from "./text-edit-view";
import { matchTemplateTextNode, normalizeTextMarkup } from "./text-markup";
import { createSvgTextEditorController } from "./svg-text-editor";
import type { ImportTextTarget } from "../../contracts/editor-model";
import type { ReopenedScript, ScriptTextTarget } from "./text-edit-targets";

interface TextEditOptions {
  readOnly(): boolean;
  canEditText(id: number, name: string | null): boolean;
  textSeed(id: number, name: string | null): string | null | undefined;
  scriptTargets(id: number, name: string | null): ImportTextTarget[] | null | undefined;
  scriptValues(): ScriptTextTarget[];
  tokenValues(): Record<string, unknown>;
  findTemplateInstances(id: string | number, name: string | null): Element[];
  elementViewportScale(element: Element): number;
  overlayRoot(): HTMLElement;
  chromePixels(size: number): number;
  chromeStroke: string;
  emit(event: Record<string, unknown>): void;
  updateTouchPolicy(): void;
  clearHover(): void;
  resetLinkEdit(): void;
  onDetachedImportedEdit(): void;
}

/** The template edit in progress, plus the fields imported fields and the SVG controller add. */
interface TextEditSession {
  el: HTMLElement;
  tid: number;
  name: string | null;
  scriptTarget?: ScriptTextTarget | null;
  propTarget?: { prop: string; value: string } | null;
  reopen?: ReopenedScript | null;
  origNodes?: Node[];
  startHtml?: string;
  startText?: string | null;
  svg?: SVGElement;
  mount?: Element;
  importNode?: Node;
  importText?: string | null;
  importTarget?: ImportTextTarget | null;
  watch?: MutationObserver;
  foreign?: boolean;
  tag?: string;
  lost?: boolean;
}

interface TextEditResult {
  tid?: number;
  name?: string | null;
  html?: string;
  text?: string;
  scriptTarget?: ScriptTextTarget | null;
  propTarget?: { prop: string; value: string } | null;
  importTarget?: ImportTextTarget | null;
  foreign?: boolean;
  tag?: string;
  before?: string | null;
  after?: string;
}

export function createTextEditSession(options: TextEditOptions) {
  let current: TextEditSession | null = null;
  const svg = createSvgTextEditorController({
    readSession: () => current,
    finishDetachedEdit: finishDetachedSvgEdit,
    overlayRoot: options.overlayRoot,
    chromePixels: options.chromePixels,
    chromeStroke: options.chromeStroke,
  });
  const view = createTextEditView({
    readSession: () => current,
    svg,
    finishDetachedSvgEdit,
    emit: options.emit,
    updateTouchPolicy: options.updateTouchPolicy,
  });
  const copy = createTextEditCopy({
    readSession: () => current,
    findTemplateInstances: options.findTemplateInstances,
  });

  function beginTemplate(element: Element, caret?: "end" | "all") {
    if (options.readOnly()) return;
    const earlierCopy = copy.current;
    const id = parseInt(element.getAttribute("data-dc-tpl")!, 10);
    const name = nearestComponentName(element);
    const editable = options.canEditText(id, name);
    const previous = current ? finish(undefined, editable) : null;
    if (!editable) return;

    const seed = options.textSeed(id, name);
    const { text, scriptTarget, propTarget, reopen, useSeedMarkup } = resolveTextSeed(
      element, seed, options.scriptValues(), options.tokenValues(), previous,
    );
    options.clearHover();
    const visible = Array.from(element.childNodes);
    const copyWasReplaced = copy.current !== earlierCopy;
    const original = copy.takeOriginalNodes(element, visible);
    // 模板元素可能是 SVG；其编辑用的 el 随后会由 svg.attach 换成 HTML 编辑器
    current = { el: element as HTMLElement, tid: id, name, scriptTarget, propTarget, reopen, origNodes: original };
    if (scriptTarget || propTarget) {
      element.textContent = text;
    } else if (useSeedMarkup) {
      // useSeedMarkup 只会在 seed 非空时成立
      element.innerHTML = seed!;
    } else {
      cloneEditableNodes(element, visible);
    }
    // current 刚在上一段赋值，中途调用不会清空它
    current!.startHtml = scriptTarget || propTarget || useSeedMarkup || copyWasReplaced
      ? element.innerHTML : originalTextMarkup(element, original, visible);
    const editor = element instanceof SVGElement ? svg.attach(element) : element as HTMLElement;
    view.attach(editor);
    selectTextRange(editor, caret);
    view.emitState(true);
    // current 在本函数开头刚被赋值。
    if (current!.svg) svg.positionSvgTextEditor();
  }

  function finishDetachedImportedEdit(session: TextEditSession) {
    if (current !== session || session.el.isConnected) return;
    session.lost = true;
    options.onDetachedImportedEdit();
    finish();
  }

  function beginImported(element: Element, id: number, pointer: MouseEvent) {
    if (current) finish();
    const name = nearestComponentName(element);
    const targets = options.scriptTargets(id, name);
    if (!targets || options.findTemplateInstances(id, componentScopeName(element)).length !== 1) return false;
    const caret = caretNodeAtPointer(document, pointer);
    const match = matchTemplateTextNode(element, targets, caret);
    if (!match || !isVisibleTextNode(match.node, element, match.node === caret, options.elementViewportScale)) return false;

    options.clearHover();
    const field = document.createElement("dc-edit-field");
    field.textContent = (match.node.nodeValue || "").replace(/[ \t\n\r\f]+/g, " ");
    field.style.cssText = "user-select:text!important;-webkit-user-select:text!important;";
    const session: TextEditSession = {
      el: field, tid: id, name, mount: element, importNode: match.node,
      importText: match.node.nodeValue, importTarget: { key: match.key, words: match.words },
      startText: field.textContent,
    };
    current = session;
    match.node.parentNode.insertBefore(field, match.node.nextSibling);
    match.node.nodeValue = "";
    session.watch = new MutationObserver(() => {
      // watch 与 importTarget 同在 beginImported 中赋值
      if (current !== session) session.watch!.disconnect();
      else if (!field.isConnected) finishDetachedImportedEdit(session);
    });
    session.watch.observe(document.documentElement, { childList: true, subtree: true });
    view.attach(field, true);
    selectTextRange(field);
    view.emitState(true);
    return true;
  }

  function detach(keepOptimisticPreview?: boolean): TextEditResult | null {
    if (!current) return null;
    options.resetLinkEdit();
    const session = current;
    current = null;
    view.emitState(false);
    view.release(session);

    const importedText = (session.importTarget && session.el.textContent) || "";
    // 导入编辑的字段与挂载点由 beginImported 一起创建，存在 importTarget 时二者必定已赋值
    const importedIsConnected = !!session.importTarget && session.mount!.isConnected && session.el.isConnected;
    session.el.blur();
    if (session.importTarget) {
      view.releaseImported();
      // watch/importNode/importText 与 importTarget 同在 beginImported 中赋值
      session.watch!.disconnect();
      if (session.el.parentNode) session.el.parentNode.removeChild(session.el);
      if (session.importNode!.nodeValue === "") session.importNode!.nodeValue = session.importText!;
      if (!importedIsConnected || !importedText.trim() || importedText === session.startText) return null;
      return {
        tid: editedTemplateId(session), name: session.name, html: "", text: importedText,
        importTarget: session.importTarget,
      };
    }

    if (session.svg) svg.detach(session);
    restoreDescendantAccessibility(session.el);
    let html = session.el.innerHTML;
    // 原实现把 textContent/innerText 当字符串用；为 null 时下方 trim 本来也会抛错
    const text: string = (session.scriptTarget || session.propTarget ? plainTextFromDom(session.el)
      : session.svg ? session.el.textContent : session.el.innerText)!;
    if (session.svg && (text === session.startText || !text.trim() || !session.svg.isConnected)) {
      // 模板编辑的 startHtml 在 beginTemplate 中与 session 一起赋值
      html = session.startHtml!;
    }
    if (session.foreign) {
      return html === session.startHtml ? null
        : { foreign: true, tag: session.tag, before: session.startText, after: text };
    }
    if (session.reopen) {
      // reopen 只在 beginTemplate 解析出 scriptTarget 时赋值
      session.scriptTarget = rebaseScriptTarget(session.scriptTarget!, session.reopen, options.scriptValues());
    }

    const keepPreview = keepOptimisticPreview !== false && !session.scriptTarget && !session.propTarget &&
      !!window.__dcContentKeyed &&
      normalizeTextMarkup(html) !== normalizeTextMarkup(session.startHtml);
    // 模板编辑的 origNodes 在 beginTemplate 中与 session 一起赋值
    if (!keepPreview) restoreTextNodes(session.el, session.origNodes!);
    if (html === session.startHtml) return null;

    const stamped = parseInt(session.el.getAttribute("data-dc-tpl")!, 10);
    const tid = Number.isNaN(stamped) ? session.tid : stamped;
    if (keepPreview) copy.hold(session.el, session.origNodes!, session.name, tid);
    return {
      tid, name: session.name, html, text,
      scriptTarget: session.scriptTarget || undefined,
      propTarget: session.propTarget || undefined,
    };
  }

  function finish(keepOptimisticPreview?: boolean, restarted?: boolean): TextEditResult | null | undefined {
    if (!current) return;
    const lost = current.lost === true;
    const result = detach(keepOptimisticPreview);
    if (result?.foreign) {
      options.emit({ type: "foreignTextEdit", tag: result.tag, before: result.before, after: result.after });
    } else if (result) {
      options.emit({
        type: "textEdit", tid: result.tid, name: result.name, html: result.html, text: result.text,
        scriptTarget: result.scriptTarget || undefined,
        propTarget: result.propTarget || undefined,
        importTarget: result.importTarget || undefined,
        restarted: restarted || undefined,
      });
    } else {
      options.emit({ type: "textEditEnd", lost: lost || undefined, restarted: restarted || undefined });
    }
    return result;
  }

  function finishDetachedSvgEdit() {
    if (!current?.svg || current.svg.isConnected) return false;
    finish(false);
    return true;
  }

  function discardInside(element: Element) {
    if (!current || (current.el !== element && !element.contains(current.el))) return;
    options.resetLinkEdit();
    view.release(current);
    // 开始编辑时一定写入了 startHtml。
    current.el.innerHTML = current.startHtml!;
    current = null;
    view.emitState(false);
  }

  return {
    beginTemplate, beginImported, finishDetachedImportedEdit, finishDetachedSvgEdit,
    detach, finish, discardInside, focus: view.focus, emitState: view.emitState,
    afterPush: copy.afterPush, dropLeftCopy: copy.drop, restoreScroll: copy.restoreScroll,
    svg,
    get current() { return current; },
    get templateId() { return editedTemplateId(current); },
  };
}
