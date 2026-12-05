import { describe, expect, it } from 'vitest';
import { formatMineDesignRef, parseMineDesignRef, type MineDesignRef } from './minedesign-ref.ts';

const documentPath = '/Users/test/工作区/方案 #1 + 100%?&';
const artboardFile = '页面/计数 & 总览.dc.html';
const board = { kind: 'artboard', documentPath, artboardFile } satisfies MineDesignRef;
const element = {
  ...board, kind: 'element', selector: '#main > button:nth-of-type(2)', templateId: 0, fingerprint: 'x0123abc',
} satisfies MineDesignRef;
const component = { kind: 'component', documentPath: 'C:/工作区/组件', componentName: '按钮 #?%&' } satisfies MineDesignRef;

describe('MineDesign references', () => {
  it.each([board, element, component])('round trips $kind without a server address or grant', ref => {
    const value = formatMineDesignRef(ref);
    expect(value).not.toBeNull();
    if (!value) throw new Error('Expected a reference');
    expect(value).toMatch(/^minedesign:\/\/(design|design-system)\//);
    expect(value).not.toMatch(/localhost|127\.0\.0\.1|\s/);
    expect(parseMineDesignRef(value)).toEqual(ref);
    expect(formatMineDesignRef(ref)).toBe(value);
  });

  it('preserves the entire structural selector and allows an element without fallback metadata', () => {
    const selector = 'body:nth-of-type(1)' + ' > div:nth-of-type(1)'.repeat(12) + ' > button:nth-of-type(2)';
    const ref = { ...board, kind: 'element', selector } satisfies MineDesignRef;
    expect(parseMineDesignRef(formatMineDesignRef(ref) ?? '')).toEqual(ref);
  });

  it('rejects ambiguous or unsafe paths and selectors', () => {
    for (const ref of [
      { ...board, documentPath: 'relative/path' },
      { ...board, documentPath: '/workspace/../other' },
      { ...board, artboardFile: '/Main.dc.html' },
      { ...board, artboardFile: '../Main.dc.html' },
      { ...board, artboardFile: 'Main.html' },
      { ...component, componentName: 'invalid/path' },
      { ...component, componentName: '..' },
      { ...element, selector: 'button, a' },
      { ...element, selector: '#main\n > button:nth-of-type(2)' },
      { ...element, templateId: -1 },
      { ...element, templateId: undefined },
    ]) expect(formatMineDesignRef(ref)).toBeNull();
  });

  it('rejects transport details, malformed encoding and extra fields', () => {
    const uri = formatMineDesignRef(board);
    for (const invalid of [
      'minedesign://design:4567/%2Fworkspace/artboard/Main.dc.html',
      'minedesign://design/%C0%AFworkspace/artboard/Main.dc.html',
      'minedesign://design/%2Fworkspace/artboard/%2E%2E%2FMain.dc.html',
      'minedesign://design-system/%2Fworkspace/artboard/Main.dc.html',
      `${uri}?token=grant`,
      `${uri}?el=%23main&el=%23other`,
      `${uri}?el=%23main&tid=2&fp=invalid`,
      `${uri}#fragment`,
    ]) expect(parseMineDesignRef(invalid)).toBeNull();
  });
});
