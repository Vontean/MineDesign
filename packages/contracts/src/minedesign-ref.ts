type ArtboardAddress = { documentPath: string; artboardFile: string };

export type MineDesignRef =
  | ({ kind: 'artboard' } & ArtboardAddress)
  | ({ kind: 'element'; selector: string; templateId?: number; fingerprint?: string } & ArtboardAddress)
  | { kind: 'component'; documentPath: string; componentName: string };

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
    if (ref.kind === 'component') {
      return safeSegment(ref.componentName)
        ? `minedesign://design-system/${doc}/component/${encodeURIComponent(ref.componentName)}`
        : null;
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
  const match = /^minedesign:\/\/(design|design-system)\/([^/?#]+)\/(artboard|component)\/([^/?#]+)(?:\?el=([^&?#]+)(?:&tid=(0|[1-9][0-9]{0,5})(?:&fp=(x[0-9a-z]{7}))?)?)?$/.exec(input);
  if (!match) return null;
  const [, domain, encodedDocument, target, encodedName, el, tid, fp] = match;
  try {
    const documentPath = decodeURIComponent(encodedDocument);
    const name = decodeURIComponent(encodedName);
    let ref: MineDesignRef;
    if (domain === 'design-system' && target === 'component' && el === undefined) {
      ref = { kind: 'component', documentPath, componentName: name };
    } else if (domain === 'design' && target === 'artboard') {
      ref = el === undefined
        ? { kind: 'artboard', documentPath, artboardFile: name }
        : { kind: 'element', documentPath, artboardFile: name, selector: decodeURIComponent(el),
            ...(tid === undefined ? {} : { templateId: Number(tid) }),
            ...(fp === undefined ? {} : { fingerprint: fp }) };
    } else {
      return null;
    }
    return formatMineDesignRef(ref) === input ? ref : null;
  } catch {
    return null;
  }
}
