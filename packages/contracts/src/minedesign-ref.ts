type ArtboardAddress = { documentPath: string; artboardFile: string };

export type MineDesignRef =
  | ({ kind: 'artboard' } & ArtboardAddress)
  | ({ kind: 'element'; selector: string; templateId?: number; fingerprint?: string } & ArtboardAddress)
  | { kind: 'component'; documentPath: string; componentName: string }
  /** 设计变量：`category` 是 tokens.json 的分类键（color、spacing、radius…），`tokenName` 是变量名。 */
  | { kind: 'token'; documentPath: string; category: string; tokenName: string }
  /** 素材：设计系统目录内的相对路径（如 `assets/Icons/check.svg`）。 */
  | { kind: 'asset'; documentPath: string; assetPath: string }
  /** 规范文档等文件：设计系统目录内的相对路径（如 `layout.md`）。 */
  | { kind: 'file'; documentPath: string; filePath: string };

/** 设计系统里的引用种类；URI 的域固定为 `design-system`。 */
const SYSTEM_TARGETS = ['component', 'token', 'asset', 'file'] as const;

export const COPY_MINEDESIGN_REF_HOTKEY = 'cmd+shift+l';

export function isCopyMineDesignRefShortcut(event: Pick<KeyboardEvent,
  'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'isComposing'>): boolean {
  return event.metaKey !== event.ctrlKey && event.shiftKey && !event.altKey &&
    !event.isComposing && event.key.toLowerCase() === 'l';
}

const controlCharacter = /[\u0000-\u001f\u007f]/;

function safeSegment(segment: string): boolean {
  return segment.length > 0 && segment !== '.' && segment !== '..' &&
    !/[\/\\]/.test(segment) && !controlCharacter.test(segment);
}

function relativePath(path: string): boolean {
  return path.split('/').every(safeSegment);
}

export function isMineDesignDocumentPath(path: string): boolean {
  return path.length <= 4096 && /^(?:[A-Za-z]:\/|\/{1,2})/.test(path) &&
    relativePath(path.replace(/^(?:[A-Za-z]:\/|\/{1,2})/, ''));
}

function validSelector(selector: string): boolean {
  return selector.length <= 4096 && !controlCharacter.test(selector) && selector.split(' > ').every((segment, index) =>
    /^[a-z][a-z0-9-]{0,23}:nth-of-type\([1-9][0-9]{0,3}\)$/.test(segment) ||
    (index === 0 && /^#[A-Za-z_][A-Za-z0-9_-]{0,31}$/.test(segment)));
}

function validTemplateId(id: number): boolean {
  return Number.isInteger(id) && id >= 0 && id < 1_000_000;
}

export function formatMineDesignRef(ref: MineDesignRef): string | null {
  if (!isMineDesignDocumentPath(ref.documentPath)) return null;
  try {
    const doc = encodeURIComponent(ref.documentPath);
    const system = `minedesign://design-system/${doc}`;
    if (ref.kind === 'component') {
      return safeSegment(ref.componentName) ? `${system}/component/${encodeURIComponent(ref.componentName)}` : null;
    }
    if (ref.kind === 'token') {
      return safeSegment(ref.category) && safeSegment(ref.tokenName)
        ? `${system}/token/${encodeURIComponent(ref.category)}/${encodeURIComponent(ref.tokenName)}`
        : null;
    }
    if (ref.kind === 'asset' || ref.kind === 'file') {
      const file = ref.kind === 'asset' ? ref.assetPath : ref.filePath;
      return file.length <= 1024 && relativePath(file) ? `${system}/${ref.kind}/${encodeURIComponent(file)}` : null;
    }
    if (!relativePath(ref.artboardFile) || !ref.artboardFile.endsWith('.dc.html')) return null;
    const board = `minedesign://design/${doc}/artboard/${encodeURIComponent(ref.artboardFile)}`;
    if (ref.kind === 'artboard') return board;
    if (!validSelector(ref.selector) ||
        (ref.templateId !== undefined && !validTemplateId(ref.templateId)) ||
        (ref.fingerprint !== undefined && (ref.templateId === undefined || !/^x[0-9a-z]{7}$/.test(ref.fingerprint) || ref.fingerprint.length !== 8))) return null;
    return board + `?el=${encodeURIComponent(ref.selector)}` +
      (ref.templateId === undefined ? '' : `&tid=${ref.templateId}`) +
      (ref.fingerprint === undefined ? '' : `&fp=${ref.fingerprint}`);
  } catch {
    return null;
  }
}

export function parseMineDesignRef(input: string): MineDesignRef | null {
  const system = /^minedesign:\/\/design-system\/([^/?#]+)\/(component|token|asset|file)\/([^/?#]+)(?:\/([^/?#]+))?$/.exec(input);
  if (system) return parseSystemRef(input, system);
  const match = /^minedesign:\/\/design\/([^/?#]+)\/artboard\/([^/?#]+)(?:\?el=([^&?#]+)(?:&tid=(0|[1-9][0-9]{0,5})(?:&fp=(x[0-9a-z]{7}))?)?)?$/.exec(input);
  if (!match) return null;
  const [, encodedDocument, encodedName, el, tid, fp] = match;
  try {
    const documentPath = decodeURIComponent(encodedDocument);
    const artboardFile = decodeURIComponent(encodedName);
    const ref: MineDesignRef = el === undefined
      ? { kind: 'artboard', documentPath, artboardFile }
      : { kind: 'element', documentPath, artboardFile, selector: decodeURIComponent(el),
          ...(tid === undefined ? {} : { templateId: Number(tid) }),
          ...(fp === undefined ? {} : { fingerprint: fp }) };
    return formatMineDesignRef(ref) === input ? ref : null;
  } catch {
    return null;
  }
}

function parseSystemRef(input: string, [, encodedDocument, target, first, second]: RegExpExecArray): MineDesignRef | null {
  // 只有设计变量带两段（分类/名称），其余种类恰好一段
  if ((target === 'token') !== (second !== undefined)) return null;
  try {
    const documentPath = decodeURIComponent(encodedDocument);
    const name = decodeURIComponent(first);
    const kind = target as (typeof SYSTEM_TARGETS)[number];
    const ref: MineDesignRef =
      kind === 'component' ? { kind, documentPath, componentName: name }
        : kind === 'token' ? { kind, documentPath, category: name, tokenName: decodeURIComponent(second!) }
          : kind === 'asset' ? { kind, documentPath, assetPath: name }
            : { kind, documentPath, filePath: name };
    return formatMineDesignRef(ref) === input ? ref : null;
  } catch {
    return null;
  }
}

/** 引用种类守卫：解析结果属于设计系统（组件、设计变量、素材、文件）。 */
export function isDesignSystemRef(ref: MineDesignRef): ref is Extract<MineDesignRef, { kind: (typeof SYSTEM_TARGETS)[number] }> {
  return (SYSTEM_TARGETS as readonly string[]).includes(ref.kind);
}
