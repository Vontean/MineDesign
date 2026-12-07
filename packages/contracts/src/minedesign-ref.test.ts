import { describe, expect, it } from 'vitest';
import { formatMineDesignRef, isDesignSystemRef, parseMineDesignRef, type MineDesignRef } from './minedesign-ref.ts';

const documentPath = '/Users/test/工作区/方案 #1 + 100%?&';
const artboardFile = '页面/计数 & 总览.dc.html';
const board = { kind: 'artboard', documentPath, artboardFile } satisfies MineDesignRef;
const element = {
  ...board, kind: 'element', selector: '#main > button:nth-of-type(2)', templateId: 0, fingerprint: 'x0123abc',
} satisfies MineDesignRef;
const component = { kind: 'component', documentPath: 'C:/工作区/组件', componentName: '按钮 #?%&' } satisfies MineDesignRef;
const system = '/workspace/pine/design-system';
const token = { kind: 'token', documentPath: system, category: 'color', tokenName: 'surface.elevated' } satisfies MineDesignRef;
const asset = { kind: 'asset', documentPath: system, assetPath: 'assets/Icons/check circle#1.svg' } satisfies MineDesignRef;
const file = { kind: 'file', documentPath: system, filePath: 'docs/布局 layout.md' } satisfies MineDesignRef;

describe('MineDesign references', () => {
  it.each([board, element, component, token, asset, file])('round trips $kind without a server address or grant', ref => {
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

  it('formats design-system targets with stable, segment-safe URIs', () => {
    expect(formatMineDesignRef(token)).toBe('minedesign://design-system/%2Fworkspace%2Fpine%2Fdesign-system/token/color/surface.elevated');
    expect(formatMineDesignRef(asset)).toBe('minedesign://design-system/%2Fworkspace%2Fpine%2Fdesign-system/asset/assets%2FIcons%2Fcheck%20circle%231.svg');
    expect(formatMineDesignRef(file)).toBe('minedesign://design-system/%2Fworkspace%2Fpine%2Fdesign-system/file/docs%2F%E5%B8%83%E5%B1%80%20layout.md');
    for (const ref of [token, asset, file, component]) expect(isDesignSystemRef(ref)).toBe(true);
    for (const ref of [board, element]) expect(isDesignSystemRef(ref)).toBe(false);
  });

  it('rejects unsafe or malformed token, asset and file references', () => {
    for (const ref of [
      { ...token, category: '' },
      { ...token, category: 'color/primary' },
      { ...token, tokenName: '..' },
      { ...asset, assetPath: '../outside.svg' },
      { ...asset, assetPath: '/assets/a.svg' },
      { ...asset, assetPath: 'assets//a.svg' },
      { ...file, filePath: 'docs/\u0000.md' },
      { ...file, documentPath: 'relative' },
    ]) expect(formatMineDesignRef(ref as MineDesignRef)).toBeNull();
    const base = 'minedesign://design-system/%2Fworkspace';
    for (const invalid of [
      `${base}/token/color`,
      `${base}/token/color/a/b`,
      `${base}/asset/assets%2Fa.svg/extra`,
      `${base}/file/a.md?el=%23x`,
      `${base}/component/Button/extra`,
      'minedesign://design/%2Fworkspace/token/color/accent',
      `${base}/asset/..%2Fa.svg`,
    ]) expect(parseMineDesignRef(invalid)).toBeNull();
  });
});
