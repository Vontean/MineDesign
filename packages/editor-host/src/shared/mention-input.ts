/**
 * 评论输入框的 @ 引用：在 contenteditable 输入框里输入 `@`（行首或空格后）弹出引用面板，
 * 空查询时按类别下钻浏览，继续输入时跨类模糊搜索；选中后插入不可编辑的 @chip。
 * 外壳的评论框与编辑器面板的编辑框共用这一份实现，面板状态与搜索规则在 contracts/mentions.ts。
 * 样式见 assets/mention.css（构建时注入外壳与两个编辑器页面）。
 */
import { createElement, AppWindow, ChevronLeft, ChevronRight, Component, FileText, Image, Layers, Layers2, MoveHorizontal, Palette, SquareRoundCorner, Timer, Type, Variable } from 'lucide';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import {
  EMPTY_MENTION_NAV, backMentionNav, enterMentionRow, mentionCategory, mentionRows, mentionSegments, moveMentionNav,
  type MentionCatalog, type MentionCategory, type MentionItem, type MentionNav, type MentionRef, type MentionRow,
} from '@minedesign/contracts/mentions';

type IconNode = Parameters<typeof createElement>[0];

const CATEGORY_ICONS: Record<MentionCategory, IconNode> = { components: Component, tokens: Palette, assets: Image, artboards: AppWindow, docs: FileText };
const TOKEN_ICONS: Record<string, IconNode> = { color: Palette, type: Type, spacing: MoveHorizontal, radius: SquareRoundCorner, shadow: Layers, duration: Timer, zIndex: Layers2 };

export function mentionCategoryLabel(category: MentionCategory): string {
  switch (category) {
    case 'components': return uiMessage('feedback.mention.category.components');
    case 'tokens': return uiMessage('feedback.mention.category.tokens');
    case 'assets': return uiMessage('feedback.mention.category.assets');
    case 'artboards': return uiMessage('feedback.mention.category.artboards');
    case 'docs': return uiMessage('feedback.mention.category.docs');
  }
}

/** 设计变量分类的显示名；作品自定义的分类保持原名。 */
export function tokenGroupLabel(group: string): string {
  switch (group) {
    case 'color': return uiMessage('feedback.mention.tokens.color');
    case 'type': return uiMessage('feedback.mention.tokens.type');
    case 'spacing': return uiMessage('feedback.mention.tokens.spacing');
    case 'radius': return uiMessage('feedback.mention.tokens.radius');
    case 'shadow': return uiMessage('feedback.mention.tokens.shadow');
    case 'duration': return uiMessage('feedback.mention.tokens.duration');
    case 'zIndex': return uiMessage('feedback.mention.tokens.zIndex');
    default: return group;
  }
}

/** 搜索结果分组的标题：类别，设计变量带分类（「设计变量 › 颜色」）。 */
function sectionLabel(section: string): string {
  const [category, group] = section.split('/');
  const head = mentionCategoryLabel(category as MentionCategory);
  return group ? `${head} › ${tokenGroupLabel(group)}` : head;
}

/** 行与 chip 上的副标题：每类只给最有用的一项（组件分组、变量值、素材组、画板文件与尺寸、文档路径）。 */
function subtitle(item: MentionItem): string {
  if (item.kind === 'component') return item.group ?? '';
  if (item.kind === 'asset') return item.group ?? item.detail ?? '';
  return item.detail ?? item.group ?? '';
}

function icon(node: IconNode): SVGElement {
  return createElement(node, { class: 'icon', 'aria-hidden': 'true' });
}

/** 颜色变量的浅/深色块；只有一种颜色时整块同色。 */
function swatch(doc: Document, colors: readonly string[], className: string): HTMLElement {
  const box = doc.createElement('span');
  box.className = className;
  box.setAttribute('aria-hidden', 'true');
  box.style.setProperty('--mdn-mention-light', colors[0]);
  box.style.setProperty('--mdn-mention-dark', colors[1] ?? colors[0]);
  return box;
}

function visual(doc: Document, item: MentionItem, className: string): Element {
  if (item.swatch?.length) return swatch(doc, item.swatch, `${className} ${className}-swatch`);
  const box = doc.createElement('span');
  box.className = className;
  const category = mentionCategory(item.kind);
  box.append(icon(item.kind === 'token' ? TOKEN_ICONS[item.group ?? ''] ?? Variable : CATEGORY_ICONS[category]));
  return box;
}

/** 一个 @chip：类别图标或色块 + `@名称`；悬停显示类别、语义值与完整 URI。 */
export function createMentionChip(doc: Document, ref: MentionRef): HTMLElement {
  const chip = doc.createElement('span');
  chip.className = 'mdn-mention-chip';
  chip.contentEditable = 'false';
  chip.dataset.mentionUri = ref.uri;
  chip.dataset.mentionName = ref.name;
  chip.dataset.kind = ref.kind;
  const value = subtitle(ref) || ref.detail || '';
  const head = value ? uiMessage('feedback.mention.chipTitle', { category: mentionCategoryLabel(mentionCategory(ref.kind)), value }) : mentionCategoryLabel(mentionCategory(ref.kind));
  chip.title = `${head}\n${ref.uri}`;
  chip.append(visual(doc, ref, 'mdn-mention-chip-mark'), doc.createTextNode(`@${ref.name}`));
  return chip;
}

/** 评论正文的展示：文字原样，`@名称` 换成 chip。 */
export function renderMentionText(doc: Document, text: string, refs: readonly MentionRef[] = []): DocumentFragment {
  const fragment = doc.createDocumentFragment();
  for (const segment of mentionSegments(text, refs)) fragment.append('ref' in segment ? createMentionChip(doc, segment.ref) : doc.createTextNode(segment.text));
  return fragment;
}

export interface MentionInputOptions {
  /** contenteditable 输入框。 */
  field: HTMLElement;
  /** 当前目录；还没读到时 null（面板显示无可引用对象）。 */
  catalog(): MentionCatalog | null;
  /** 面板对齐的元素，默认是输入框本身。 */
  anchor?(): Element;
  /** 内容变了（输入、插入或删除 chip）。 */
  onChange?(): void;
}

export interface MentionInput {
  /** 正文（chip 写成 `@名称`）与正文里出现的引用。 */
  value(): { text: string; refs: MentionRef[] };
  setValue(text: string, refs?: readonly MentionRef[]): void;
  isOpen(): boolean;
  close(): void;
  /** 目录或语言变了，重画打开着的面板。 */
  refresh(): void;
  dispose(): void;
}

const MENTION_BEFORE_CARET = /(?:^|[\s ])@([^\s@ ]*)$/;
let popoverIds = 0;

/** 把输入框内容写成纯文字：chip 为 `@名称`，换行保留。 */
function serialize(node: Node, refs: Map<string, MentionRef>, known: Map<string, MentionRef>): string {
  let out = '';
  for (const child of node.childNodes) {
    if (child.nodeType === 3) out += (child.nodeValue ?? '').replace(/ /g, ' ');
    else if (child.nodeType === 1) {
      const element = child as HTMLElement;
      const uri = element.dataset.mentionUri;
      if (uri) {
        const ref = known.get(uri);
        if (ref) refs.set(uri, ref);
        out += `@${element.dataset.mentionName ?? ref?.name ?? ''}`;
      } else if (element.tagName === 'BR') out += '\n';
      else {
        const block = element.tagName === 'DIV' || element.tagName === 'P';
        if (block && out && !out.endsWith('\n')) out += '\n';
        out += serialize(element, refs, known);
      }
    }
  }
  return out;
}

export function attachMentionInput({ field, catalog, anchor = () => field, onChange }: MentionInputOptions): MentionInput {
  const doc = field.ownerDocument;
  const win = doc.defaultView as Window;
  const known = new Map<string, MentionRef>();
  const listId = `mdn-mention-list-${++popoverIds}`;
  let nav: MentionNav = EMPTY_MENTION_NAV;
  let open = false;
  // 当前 @ 的位置：所在文字节点与 @ 的偏移；Esc 关掉后同一个 @ 不再自动弹出
  let at: { node: Text; offset: number } | null = null;
  let dismissed: { node: Text; offset: number } | null = null;
  let popover: HTMLElement | null = null;

  field.setAttribute('aria-haspopup', 'listbox');
  field.setAttribute('aria-expanded', 'false');
  field.setAttribute('aria-autocomplete', 'list');

  const current = (): MentionCatalog => catalog() ?? { designSystem: null, items: [] };
  const rows = () => mentionRows(current(), nav);
  const changed = () => {
    field.toggleAttribute('data-empty', !field.textContent && !field.querySelector('[data-mention-uri]'));
    onChange?.();
  };

  function ensurePopover(): HTMLElement {
    if (popover) return popover;
    popover = doc.createElement('div');
    popover.className = 'mdn-mention';
    popover.dataset.megaChrome = 'comments';
    // 面板里的点击不能让输入框失焦
    popover.addEventListener('mousedown', event => event.preventDefault());
    doc.body.append(popover);
    return popover;
  }

  function place() {
    if (!popover) return;
    const box = anchor().getBoundingClientRect();
    const gap = 6;
    const width = Math.min(320, win.innerWidth - 16);
    popover.style.width = `${width}px`;
    popover.style.left = `${Math.max(8, Math.min(box.left, win.innerWidth - width - 8))}px`;
    const height = popover.offsetHeight;
    const below = win.innerHeight - box.bottom - gap - 8;
    const above = box.top - gap - 8;
    // 下方放不下且上方更宽裕时向上翻转
    const flip = height > below && above > below;
    popover.dataset.side = flip ? 'top' : 'bottom';
    popover.style.top = `${flip ? Math.max(8, box.top - gap - height) : box.bottom + gap}px`;
  }

  function highlight(name: string, ranges: [number, number][]): DocumentFragment {
    const fragment = doc.createDocumentFragment();
    let from = 0;
    for (const [start, end] of ranges) {
      if (start > from) fragment.append(name.slice(from, start));
      const mark = doc.createElement('mark');
      mark.textContent = name.slice(start, end);
      fragment.append(mark);
      from = end;
    }
    if (from < name.length) fragment.append(name.slice(from));
    return fragment;
  }

  function rowElement(row: MentionRow, index: number, active: boolean): HTMLElement {
    const option = doc.createElement('div');
    option.className = 'mdn-mention-row';
    option.id = `${listId}-${index}`;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', String(active));
    option.dataset.index = String(index);
    const main = doc.createElement('span');
    main.className = 'mdn-mention-main';
    const title = doc.createElement('span');
    title.className = 'mdn-mention-title';
    main.append(title);
    if (row.type === 'branch') {
      option.dataset.type = 'branch';
      const mark = doc.createElement('span');
      mark.className = 'mdn-mention-icon';
      mark.append(icon(row.group ? TOKEN_ICONS[row.group] ?? Variable : CATEGORY_ICONS[row.category]));
      title.textContent = row.group ? tokenGroupLabel(row.group) : mentionCategoryLabel(row.category);
      const trailing = doc.createElement('span');
      trailing.className = 'mdn-mention-trailing';
      trailing.append(String(row.count), icon(ChevronRight));
      option.append(mark, main, trailing);
    } else {
      option.dataset.type = 'item';
      title.append(highlight(row.item.name, row.ranges));
      const sub = subtitle(row.item);
      if (sub) {
        const line = doc.createElement('span');
        line.className = 'mdn-mention-sub';
        line.textContent = sub;
        main.append(line);
      }
      option.title = row.item.uri;
      option.append(visual(doc, row.item, 'mdn-mention-icon'), main);
    }
    option.addEventListener('mousemove', () => {
      if (nav.active === index) return;
      nav = { ...nav, active: index };
      render();
    });
    option.addEventListener('click', () => activate(index));
    return option;
  }

  function render() {
    if (!open) return;
    const box = ensurePopover();
    const list = rows();
    if (nav.active >= list.length) nav = { ...nav, active: Math.max(0, list.length - 1) };
    const head = doc.createElement('div');
    head.className = 'mdn-mention-head';
    const query = nav.query.trim();
    const count = doc.createElement('span');
    count.textContent = uiMessage('feedback.mention.count', { count: list.length });
    if (query) {
      const title = doc.createElement('span');
      title.className = 'mdn-mention-crumb';
      title.textContent = uiMessage('feedback.mention.searching', { query });
      head.append(title, count);
    } else if (nav.path.length) {
      const back = doc.createElement('button');
      back.type = 'button';
      back.className = 'mdn-mention-back';
      back.setAttribute('aria-label', uiMessage('feedback.mention.back'));
      const [category, group] = nav.path;
      back.append(icon(ChevronLeft), group ? tokenGroupLabel(group) : mentionCategoryLabel(category as MentionCategory));
      back.addEventListener('click', goBack);
      head.append(back, count);
    } else {
      const title = doc.createElement('span');
      title.className = 'mdn-mention-crumb';
      title.textContent = uiMessage('feedback.mention.title');
      const hint = doc.createElement('span');
      hint.textContent = uiMessage('feedback.mention.searchHint');
      head.append(title, hint);
    }
    const listbox = doc.createElement('div');
    listbox.className = 'mdn-mention-list';
    listbox.id = listId;
    listbox.setAttribute('role', 'listbox');
    listbox.setAttribute('aria-label', uiMessage('feedback.mention.list'));
    let section: string | undefined;
    list.forEach((row, index) => {
      if (row.type === 'item' && row.section && row.section !== section) {
        section = row.section;
        const label = doc.createElement('div');
        label.className = 'mdn-mention-section';
        label.setAttribute('role', 'presentation');
        label.textContent = sectionLabel(row.section);
        listbox.append(label);
      }
      listbox.append(rowElement(row, index, index === nav.active));
    });
    if (!list.length) {
      const empty = doc.createElement('div');
      empty.className = 'mdn-mention-empty';
      empty.textContent = query ? uiMessage('feedback.mention.empty') : uiMessage('feedback.mention.none');
      listbox.append(empty);
    }
    // 没有关联设计系统时只有画板，在根视图说明其余类别从哪里来
    if (!query && !nav.path.length && current().designSystem === null) {
      const note = doc.createElement('div');
      note.className = 'mdn-mention-note';
      note.textContent = uiMessage('feedback.mention.noSystem');
      listbox.append(note);
    }
    const foot = doc.createElement('div');
    foot.className = 'mdn-mention-foot';
    foot.setAttribute('aria-hidden', 'true');
    const select = doc.createElement('span');
    select.textContent = uiMessage('feedback.mention.keysSelect');
    const back = doc.createElement('span');
    back.textContent = uiMessage('feedback.mention.keysBack');
    foot.append(select, back);
    box.replaceChildren(head, listbox, foot);
    box.hidden = false;
    field.setAttribute('aria-expanded', 'true');
    field.setAttribute('aria-controls', listId);
    if (list.length) field.setAttribute('aria-activedescendant', `${listId}-${nav.active}`);
    else field.removeAttribute('aria-activedescendant');
    place();
    listbox.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  function close() {
    open = false;
    at = null;
    nav = EMPTY_MENTION_NAV;
    if (popover) popover.hidden = true;
    field.setAttribute('aria-expanded', 'false');
    field.removeAttribute('aria-activedescendant');
  }

  /** 光标前是不是一个还在输入的 `@查询`；是时打开或更新面板。 */
  function detect() {
    const selection = win.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const node = range?.startContainer;
    if (!range || !selection?.isCollapsed || !node || node.nodeType !== 3 || !field.contains(node)) return close();
    const before = (node.nodeValue ?? '').slice(0, range.startOffset);
    const match = MENTION_BEFORE_CARET.exec(before);
    // 关掉的那个 @ 已经不在光标前（删掉或换了位置），之后新输入的 @ 照常弹出
    const offset = match ? before.length - match[1].length - 1 : -1;
    if (dismissed && (dismissed.node !== node || dismissed.offset !== offset)) dismissed = null;
    if (!match) return close();
    if (dismissed) return;
    const query = match[1];
    const queryChanged = !open || query !== nav.query;
    at = { node: node as Text, offset };
    // 输入关键词时切到跨类搜索；清空后回到根视图
    if (queryChanged) nav = query ? { path: [], query, active: 0 } : { ...nav, query: '', active: open ? nav.active : 0 };
    open = true;
    render();
  }

  function insert(item: MentionItem) {
    const selection = win.getSelection();
    if (!at || !at.node.isConnected || !selection) return close();
    const caret = selection.rangeCount && selection.getRangeAt(0).startContainer === at.node ? selection.getRangeAt(0).startOffset : at.offset + 1 + nav.query.length;
    const range = doc.createRange();
    range.setStart(at.node, at.offset);
    range.setEnd(at.node, Math.max(at.offset, Math.min(caret, at.node.length)));
    range.deleteContents();
    known.set(item.uri, item);
    const chip = createMentionChip(doc, item);
    const space = doc.createTextNode(' ');
    range.insertNode(space);
    range.insertNode(chip);
    range.setStartAfter(space);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    close();
    changed();
  }

  function activate(index: number) {
    const step = enterMentionRow(nav, rows()[index]);
    if (!step) return;
    if ('insert' in step) insert(step.insert);
    else {
      nav = step.nav;
      render();
    }
  }

  function goBack() {
    const previous = backMentionNav(current(), nav);
    if (!previous) return;
    nav = previous;
    render();
  }

  const consume = (event: KeyboardEvent) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  // 捕获阶段先于宿主自己的 Enter 提交、Esc 取消处理
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open || event.isComposing) return;
    const list = rows();
    const row = list[nav.active];
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        consume(event);
        nav = moveMentionNav(nav, list, event.key === 'ArrowDown' ? 1 : -1);
        render();
        return;
      case 'Enter':
      case 'Tab':
        if (event.shiftKey && event.key === 'Enter') return;
        consume(event);
        if (row) activate(nav.active);
        else close();
        return;
      case 'ArrowRight':
        if (row?.type !== 'branch') return;
        consume(event);
        activate(nav.active);
        return;
      case 'ArrowLeft':
      case 'Backspace':
        if (nav.query || !nav.path.length) return;
        consume(event);
        goBack();
        return;
      case 'Escape':
        consume(event);
        dismissed = at;
        close();
        return;
    }
  };
  // chip 后自动补的空格遇到紧跟的标点时去掉（「@accent，」而不是「@accent ，」）
  const tidySpaces = () => {
    const selection = win.getSelection();
    for (const chip of field.querySelectorAll('[data-mention-uri]')) {
      // 插入时拆分文字节点可能留下空节点；空格后的文字也可能落在相邻的另一个文字节点里
      let next = chip.nextSibling;
      while (next?.nodeType === 3 && !next.nodeValue) next = next.nextSibling;
      if (next?.nodeType !== 3 || !(next.nodeValue ?? '').startsWith('\u00a0')) continue;
      let following = (next.nodeValue ?? '').slice(1);
      for (let node = next.nextSibling; !following && node?.nodeType === 3; node = node.nextSibling) following = node.nodeValue ?? '';
      if (!/^[，。、；：！？）】」』,.;:!?)\]]/.test(following)) continue;
      const caret = selection?.rangeCount && selection.getRangeAt(0).startContainer === next ? selection.getRangeAt(0).startOffset : -1;
      (next as Text).deleteData(0, 1);
      if (caret > 0 && selection) selection.collapse(next, caret - 1);
    }
  };
  const onInput = () => {
    tidySpaces();
    changed();
    detect();
  };
  const onCaret = (event: Event) => {
    if (event instanceof KeyboardEvent && open && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(event.key)) return;
    detect();
  };
  const onBlur = () => close();
  const onResize = () => open && place();
  field.addEventListener('keydown', onKeyDown, true);
  field.addEventListener('input', onInput);
  field.addEventListener('keyup', onCaret);
  field.addEventListener('click', onCaret);
  field.addEventListener('blur', onBlur);
  win.addEventListener('resize', onResize);

  return {
    value() {
      const refs = new Map<string, MentionRef>();
      const text = serialize(field, refs, known);
      return { text, refs: [...refs.values()] };
    },
    setValue(text, refs = []) {
      close();
      dismissed = null;
      for (const ref of refs) known.set(ref.uri, ref);
      field.replaceChildren(renderMentionText(doc, text, refs));
      changed();
    },
    isOpen: () => open,
    close,
    refresh: render,
    dispose() {
      close();
      popover?.remove();
      popover = null;
      field.removeEventListener('keydown', onKeyDown, true);
      field.removeEventListener('input', onInput);
      field.removeEventListener('keyup', onCaret);
      field.removeEventListener('click', onCaret);
      field.removeEventListener('blur', onBlur);
      win.removeEventListener('resize', onResize);
    },
  };
}
