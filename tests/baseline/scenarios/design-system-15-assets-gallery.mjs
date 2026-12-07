// #56：Assets 页面重构（视觉卡片网格、分组 README 说明、底色切换、Lottie/.lottie 离线播放、清单与快捷复用、Lightbox 走查）。
import fs from 'node:fs';
import path from 'node:path';

function findDesignSystemDir(rootDir) {
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === 'design-system.json') return rootDir;
    if (entry.isDirectory()) {
      const found = findDesignSystemDir(path.join(rootDir, entry.name));
      if (found) return found;
    }
  }
  return null;
}

function makeStoredZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, 'utf8');
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const local = Buffer.alloc(30 + nameBytes.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    nameBytes.copy(local, 30);

    const central = Buffer.alloc(46 + nameBytes.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBytes.copy(central, 46);

    localParts.push(local, data);
    centralParts.push(central);
    offset += local.length + data.length;
  }
  const centralSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR4nGP4z8DwHwcYNYZRYxgAAJ8/Bf3p7L1hAAAAAElFTkSuQmCC',
  'base64',
);

const WHITE_WORDMARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 48" fill="none">
  <rect x="4" y="8" width="32" height="32" rx="8" fill="#ffffff"/>
  <path d="M14 24l5 5 11-11" stroke="#18181b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="48" y="15" width="110" height="7" rx="3.5" fill="#ffffff"/>
  <rect x="48" y="27" width="76" height="5" rx="2.5" fill="#d4d4d8"/>
</svg>`;

function vectorLottie(colorRgb, width = 160, height = 120, fr = 60, op = 108) {
  return {
    v: '5.9.0',
    fr,
    ip: 0,
    op,
    w: width,
    h: height,
    nm: 'PulseRing',
    ddd: 0,
    assets: [],
    layers: [
      {
        ddd: 0,
        ind: 1,
        ty: 4,
        nm: 'Circle',
        sr: 1,
        ks: {
          o: { a: 0, k: 100 },
          r: { a: 0, k: 0 },
          p: { a: 0, k: [width / 2, height / 2, 0] },
          a: { a: 0, k: [0, 0, 0] },
          s: {
            a: 1,
            k: [
              { t: 0, s: [82, 82, 100], e: [108, 108, 100] },
              { t: Math.round(op / 2), s: [108, 108, 100], e: [82, 82, 100] },
              { t: op },
            ],
          },
        },
        shapes: [
          {
            ty: 'gr',
            nm: 'Ring',
            it: [
              { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [64, 64] } },
              { ty: 'st', c: { a: 0, k: colorRgb }, w: { a: 0, k: 8 }, o: { a: 0, k: 100 } },
              { ty: 'fl', c: { a: 0, k: [...colorRgb.slice(0, 3), 0.16] }, o: { a: 0, k: 100 } },
              { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
            ],
          },
        ],
        ip: 0,
        op,
        st: 0,
      },
    ],
  };
}

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    const systemDir = findDesignSystemDir(session.workspace);
    if (!systemDir) throw new Error('未在工作区找到 design-system.json');

    fs.writeFileSync(path.join(systemDir, 'assets/Logos/pine-wordmark-white.svg'), WHITE_WORDMARK_SVG, 'utf8');
    fs.mkdirSync(path.join(systemDir, 'assets/Motion'), { recursive: true });
    fs.writeFileSync(
      path.join(systemDir, 'assets/Motion/pulse-ring.json'),
      JSON.stringify(vectorLottie([0.15, 0.45, 0.92, 1], 160, 120, 60, 108)),
      'utf8',
    );
    const bounceLottie = makeStoredZip([
      {
        name: 'manifest.json',
        data: JSON.stringify({ animations: [{ id: 'bounce' }] }),
      },
      {
        name: 'animations/bounce.json',
        data: JSON.stringify(vectorLottie([0.16, 0.62, 0.42, 1], 200, 120, 30, 45)),
      },
    ]);
    fs.writeFileSync(path.join(systemDir, 'assets/Motion/bounce.lottie'), bounceLottie);
    fs.mkdirSync(path.join(systemDir, 'assets/Documents'), { recursive: true });
    fs.writeFileSync(
      path.join(systemDir, 'assets/Documents/brand-spec.pdf'),
      '%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n',
      'utf8',
    );

    const problems = [];
    session.page.on('response', (response) => {
      if (response.url().includes('/_blob/') && !response.ok()) {
        problems.push(`${response.status()} ${new URL(response.url()).pathname}`);
      }
    });
    session.page.on('console', (message) => {
      if (message.type() === 'error') {
        problems.push(`console.error ${message.text()}`);
      }
    });

    await session.page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await session.open();
    const editor = session.editor();

    await editor.getByTestId('ds-jump-assets').click();
    await editor.getByTestId('ds-assets-pane-Icons').waitFor();
    await editor.getByTestId('ds-assets-pane-Motion').waitFor();
    await editor.getByTestId('ds-assets-pane-Documents').waitFor();
    await session.settle();

    // 1. README extracted to banner and excluded from asset cards
    if ((await editor.getByTestId('ds-asset-assets/Icons/README.md').count()) !== 0) {
      throw new Error('README.md 不应作为普通素材卡片显示');
    }
    await editor.getByTestId('ds-group-readme-Icons').waitFor();
    await editor.getByTestId('ds-group-readme-toggle-Icons').click();
    await editor.getByTestId('ds-group-readme-body-Icons').waitFor();

    // 2. Wide wordmark not cropped + reversed white wordmark gets dark stage automatically
    const logoInfo = await editor.evaluate(() => {
      const normalStage = document.querySelector('[data-testid="ds-asset-assets/Logos/pine-wordmark.svg"] .ds-acard-stage');
      const whiteStage = document.querySelector('[data-testid="ds-asset-assets/Logos/pine-wordmark-white.svg"] .ds-acard-stage');
      const img = normalStage?.querySelector('img');
      const style = img ? getComputedStyle(img) : null;
      return {
        normalTone: normalStage?.getAttribute('data-tone'),
        whiteTone: whiteStage?.getAttribute('data-tone'),
        objectFit: style?.objectFit,
        rectW: img ? img.getBoundingClientRect().width : 0,
        rectH: img ? img.getBoundingClientRect().height : 0,
      };
    });
    if (logoInfo.normalTone !== 'light' || logoInfo.whiteTone !== 'dark') {
      throw new Error(`反白自动深底适配异常: ${JSON.stringify(logoInfo)}`);
    }
    if (logoInfo.objectFit !== 'contain' || logoInfo.rectW <= logoInfo.rectH) {
      throw new Error(`横版 Logo 应按 contain 完整比例显示: ${JSON.stringify(logoInfo)}`);
    }

    // 3. Lottie & dotLottie render real vector SVG; PDF keeps generic card
    await editor.locator('[data-testid="ds-asset-assets/Motion/pulse-ring.json"] .ds-lottie-stage svg path').first().waitFor();
    await editor.locator('[data-testid="ds-asset-assets/Motion/bounce.lottie"] .ds-lottie-stage svg path').first().waitFor();
    await editor.locator('[data-testid="ds-asset-assets/Documents/brand-spec.pdf"] .ds-thumb-generic').waitFor();
    await session.settle();
    await session.shot('grid-readme');

    // 4. Upload PNG via group upload button
    const chooser = session.page.waitForEvent('filechooser');
    await editor.getByTestId('ds-assets-upload-Icons').click();
    await (await chooser).setFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG_1X1 });
    await session.saved();
    await editor.getByTestId('ds-asset-assets/Icons/dot.png').waitFor();

    // 5. Toolbar surface / density / view switch
    await editor.getByTestId('ds-assets-surface-checker').click();
    const checkerTone = await editor
      .locator('[data-testid="ds-asset-assets/Logos/pine-wordmark.svg"] .ds-acard-stage')
      .getAttribute('data-tone');
    if (checkerTone !== 'checker') throw new Error(`棋盘格切换失败: ${checkerTone}`);
    await session.shot('surface-checker');

    await editor.getByTestId('ds-assets-surface-auto').click();
    await editor.getByTestId('ds-assets-density-sm').click();
    await editor.getByTestId('ds-assets-density-lg').click();
    await editor.getByTestId('ds-assets-density-md').click();

    await editor.getByTestId('ds-assets-view-list').click();
    if ((await editor.getByTestId('ds-assets-density').count()) !== 0) {
      throw new Error('列表视图不应继续显示卡片密度切换器');
    }
    await editor.locator('.ds-alist-row').first().waitFor();
    await session.shot('list-view');
    await editor.getByTestId('ds-assets-view-grid').click();

    // 6. Quick copy Path & SVG
    await editor.getByTestId('ds-asset-copy-path-assets/Icons/check-circle.svg').click();
    await editor.getByTestId('ds-asset-copy-svg-assets/Icons/check-circle.svg').click();

    // 7. Lightbox SVG: metadata + independent surface + keyboard ←/→ + Esc
    await editor.getByTestId('ds-asset-assets/Icons/check-circle.svg').click();
    await editor.getByTestId('ds-asset-lightbox').waitFor();
    const pathMeta = await editor.getByTestId('ds-asset-lb-meta-path').textContent();
    if (pathMeta !== 'assets/Icons/check-circle.svg') throw new Error(`详情路径异常: ${pathMeta}`);
    await editor.getByTestId('ds-asset-lb-surface-dark').click();
    if ((await editor.getByTestId('ds-asset-lb-stage').getAttribute('data-tone')) !== 'dark') {
      throw new Error('详情弹窗深底切换未生效');
    }
    await session.shot('lightbox-svg');

    await session.page.keyboard.press('ArrowRight');
    const nextMetaPath = await editor.getByTestId('ds-asset-lb-meta-path').textContent();
    if (nextMetaPath !== 'assets/Icons/dot.png') {
      throw new Error(`键盘方向键翻看失败，当前为: ${nextMetaPath}`);
    }
    await editor.getByTestId('ds-asset-lb-prev').click();
    if ((await editor.getByTestId('ds-asset-lb-meta-path').textContent()) !== 'assets/Icons/check-circle.svg') {
      throw new Error('上一张按钮翻看失败');
    }
    await session.page.keyboard.press('Escape');
    await editor.getByTestId('ds-asset-lightbox').waitFor({ state: 'detached' });

    // 8. Lightbox Lottie: Play/Pause + scrubber + specs, no Copy SVG
    await editor.getByTestId('ds-asset-assets/Motion/pulse-ring.json').click();
    await editor.getByTestId('ds-asset-lb-lottie').waitFor();
    await editor.getByTestId('ds-asset-lb-lottie-bar').waitFor();
    const lottieSpecs = await editor.getByTestId('ds-asset-lb-meta-dim').textContent();
    if (!lottieSpecs?.includes('60fps')) throw new Error(`Lottie 规格信息异常: ${lottieSpecs}`);
    if ((await editor.getByTestId('ds-asset-lb-copy-svg').count()) !== 0) {
      throw new Error('Lottie 详情不应显示复制 SVG 按钮');
    }
    await editor.getByTestId('ds-asset-lb-lottie-toggle').click();
    await editor.getByTestId('ds-asset-lb-lottie-toggle').click();
    // 播放到哪一帧取决于两次点击的间隔：暂停后把进度定到固定帧，截图才确定
    await editor.getByTestId('ds-asset-lb-lottie-scrub').fill('30');
    await session.shot('lightbox-lottie');
    await session.page.keyboard.press('Escape');
    await editor.getByTestId('ds-asset-lightbox').waitFor({ state: 'detached' });

    // 9. Multi-select + context menu + toggle deselect + drag reorder & undo
    await editor.getByTestId('ds-asset-select-assets/Icons/check-circle.svg').click();
    await editor.getByTestId('ds-asset-select-assets/Icons/flag.svg').click();
    if ((await editor.locator('[data-testid="ds-assets-pane-Icons"] [data-selected]').count()) !== 2) {
      throw new Error('卡片勾选多选未生效');
    }
    await editor.getByTestId('ds-asset-assets/Icons/flag.svg').click({ button: 'right' });
    await editor.getByTestId('ds-amenu-remove').waitFor();
    await session.page.keyboard.press('Escape');

    // Toggle off both selections before single-card drag-reorder test
    await editor.getByTestId('ds-asset-select-assets/Icons/check-circle.svg').click();
    await editor.getByTestId('ds-asset-select-assets/Icons/flag.svg').click();

    // Drag flag.svg onto check-circle.svg, verify order changes, then undo
    const getIconOrder = () =>
      editor.evaluate(() =>
        [...document.querySelectorAll('[data-testid="ds-assets-pane-Icons"] [data-tile-id]')]
          .map((el) => el.getAttribute('data-tile-id')),
      );
    const beforeDragOrder = await getIconOrder();
    const sourceBox = await editor.getByTestId('ds-asset-assets/Icons/flag.svg').boundingBox();
    const targetBox = await editor.getByTestId('ds-asset-assets/Icons/check-circle.svg').boundingBox();
    if (!sourceBox || !targetBox) throw new Error('无法读取图标卡片位置');
    const dragFrameOffset = await editor.locator('body').evaluate(() => {
      const rect = window.frameElement?.getBoundingClientRect();
      return { x: rect?.left ?? 0, y: rect?.top ?? 0 };
    });
    await session.page.mouse.move(dragFrameOffset.x + sourceBox.x + sourceBox.width / 2, dragFrameOffset.y + sourceBox.y + 30);
    await session.page.mouse.down();
    await session.page.mouse.move(dragFrameOffset.x + targetBox.x + 12, dragFrameOffset.y + targetBox.y + 30, { steps: 10 });
    await session.page.mouse.up();
    await session.saved();
    const afterDragOrder = await getIconOrder();
    if (afterDragOrder.join('|') === beforeDragOrder.join('|')) {
      throw new Error(`拖拽重排未改变顺序: ${afterDragOrder.join(', ')}`);
    }
    await session.page.keyboard.press('ControlOrMeta+z');
    await session.saved();

    // 10. Switch UI to Chinese
    await session.page.locator('#about-open').click();
    await session.page.getByRole('radio', { name: '中文' }).click();
    await session.page.keyboard.press('Escape');
    await editor.getByTestId('ds-assets-surface-dark').getByText('深色').waitFor();
    await session.settle();
    await session.shot('zh-assets');

    if (problems.length) {
      throw new Error(`Assets 走查出现异常：${problems.join('；')}`);
    }
  },
};
