// #36：说明文档 Markdown 渲染、附加文档下钻、2MB 大图阈值、双击无损编辑与 Files .md 预览。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createLargeValidPng(width = 960, height = 640) {
  // zlib level 0 (STORED) 保证生成 > 2.4MB 且 100% 合法可解码的 PNG
  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 4;
      raw[px] = 17;
      raw[px + 1] = 24;
      raw[px + 2] = 39;
      raw[px + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw, { level: 0 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const GUIDE_MARKDOWN = `# Markdown Guide

中文段落第一行
软换行紧密衔接，不额外插空格。

## Rich Syntax

First jump to [Anchor Target](#anchor-target) or switch to [**\`Layout\`**](layout.md) or visit [External Docs](https://example.com).

> Line one inside quote
> Line two inside same paragraph
>
> Second paragraph inside quote

### Code Highlight

\`\`\`tsx
export function DemoButton({ label }: { label: string }) {
  return <button type="button">{label}</button>;
}
\`\`\`

~~~css
.ds-demo-btn {
  padding: 6px 12px;
  border-radius: 6px;
}
~~~

#### H4 Detail

##### H5 Sub-detail

###### H6 Smallest

## Tables And Inline

Text with ~~strike~~, _italic_, __strong__, and intraword \`code\` plus space_1 token.

| Column A | Centered | Numeric |
| :--- | :---: | ---: |
| left | mid | 100 |

Name | Role | Score
--- | :---: | ---:
Alpha | Primary | 42

## 中文与混合排版

用于验证中文目录项与锚点跳转。

## Media Threshold

![Pine Mark](assets/Logos/pine-mark.svg)

![Huge Preview](assets/Logos/huge-preview.png)

## Anchor Target

Anchor section content ready for jump verification.
`;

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

export default {
  fixture: 'design-system',
  kind: 'design-system',
  async run(session) {
    const systemDir = findDesignSystemDir(session.workspace);
    if (!systemDir) throw new Error('未在工作区找到 design-system.json');
    fs.mkdirSync(path.join(systemDir, 'assets/Logos'), { recursive: true });
    fs.writeFileSync(path.join(systemDir, 'guide.md'), GUIDE_MARKDOWN, 'utf8');
    fs.writeFileSync(
      path.join(systemDir, 'assets/Logos/huge-preview.png'),
      createLargeValidPng(),
    );
    const indexPath = path.join(systemDir, 'design-system.json');
    const indexData = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    indexData.docs = {
      ...(indexData.docs ?? {}),
      sections: ['project/layout.md', 'project/guide.md'],
    };
    fs.writeFileSync(indexPath, JSON.stringify(indexData, null, 2), 'utf8');

    await session.open();
    const editor = session.editor();

    // 1. 总览页：纯阅读态 + 附加文档卡片列表
    await editor.getByTestId('ds-docs-sheet').waitFor();
    await editor.getByTestId('ds-doc-card-guide.md').waitFor({ timeout: 10000 });
    const readmeEditable = await editor
      .getByTestId('ds-readme-rendered')
      .locator('[contenteditable="true"]')
      .count();
    if (readmeEditable > 0) {
      throw new Error('总览 README 默认应为纯阅读态，不应渲染 contenteditable');
    }
    await session.shot('overview-docs');

    // 2. 下钻进入 guide.md：隐藏重复 H1、校验丰富语法 + 本地 SVG + 2MB 大图占位 + TOC
    await editor.getByTestId('ds-doc-card-guide.md').click();
    await editor.getByTestId('ds-doc-detail-section').waitFor();
    await editor.getByTestId('ds-drilldown-back').waitFor();
    const guideBody = editor.getByTestId('ds-guidance-text-guide.md');
    await guideBody.waitFor();

    const hiddenH1Count = await guideBody.locator('h1').count();
    if (hiddenH1Count !== 0) {
      throw new Error(`详情页应隐藏与卡片标题重复的首个 H1，实际 H1 数量为 ${hiddenH1Count}`);
    }
    if ((await guideBody.locator('[data-md-level="4"]').count()) !== 1) {
      throw new Error('应保留 H4 语义层级 data-md-level="4"');
    }
    if ((await guideBody.locator('blockquote p').count()) < 2) {
      throw new Error('多行/多段引用应保留换行与段落分隔');
    }
    if ((await guideBody.getByTestId('ds-md-codeblock').count()) !== 2) {
      throw new Error('应渲染 ```tsx 与 ~~~css 两个代码块');
    }
    if ((await guideBody.locator('table').count()) !== 2) {
      throw new Error('应渲染标准表格与省略外侧竖线的 GFM 表格');
    }
    if ((await guideBody.locator('del').textContent()) !== 'strike') {
      throw new Error('应支持 ~~删除线~~ 语法');
    }
    const cjkParagraph = await guideBody.locator('p').first().textContent();
    if (!cjkParagraph?.includes('中文段落第一行软换行紧密衔接')) {
      throw new Error(`中文软换行应紧密连接，实际为: ${cjkParagraph}`);
    }
    if ((await guideBody.locator('em').filter({ hasText: /^1$/ }).count()) > 0) {
      throw new Error('space_1 单词内下划线不应误解析为斜体');
    }
    const blockedCount = await guideBody.getByText(/\[blocked image/i).count();
    if (blockedCount > 0) {
      throw new Error('合法本地相对路径 SVG 不应被拦截为 blocked image');
    }
    const images = guideBody.getByTestId('ds-md-image');
    await images.nth(0).waitFor();
    await images.nth(1).waitFor();
    if ((await guideBody.getByTestId('ds-md-img-guard').count()) !== 0) {
      throw new Error('大图不应渲染阻断式横向占位条，应按比例降采样直接内嵌');
    }
    await editor.getByTestId('ds-doc-toc-anchor-target').waitFor();

    // 校验 >2MB 大图已离屏降采样并在正文按比例紧凑展示（不把正文章节撑爆）
    const hugeImg = guideBody.locator('img[alt="Huge Preview"]');
    await hugeImg.scrollIntoViewIfNeeded();
    await session.settle();
    const hugeMeta = await hugeImg.evaluate((el) => ({
      large: el.getAttribute('data-md-large'),
      downsampled: el.getAttribute('data-md-downsampled'),
      natW: el.naturalWidth,
      rect: el.getBoundingClientRect(),
    }));
    if (hugeMeta.large !== 'true' || hugeMeta.downsampled !== 'true') {
      throw new Error(`>2MB 大图应完成离屏降采样标注，实际为 ${JSON.stringify(hugeMeta)}`);
    }
    if (hugeMeta.rect.height > 330 || hugeMeta.natW > 720) {
      throw new Error(`正文内大图应按比例缩放在舒适尺寸，实际为 ${JSON.stringify(hugeMeta)}`);
    }

    // 校验外链普通点击不跳转，仅在带有 href 时存在
    const externalHref = await guideBody
      .locator('a', { hasText: 'External Docs' })
      .getAttribute('href');
    if (externalHref !== 'https://example.com') {
      throw new Error(`外链 href 应保留，实际为: ${externalHref}`);
    }
    await guideBody.locator('h2').first().scrollIntoViewIfNeeded();
    await session.shot('drilldown-guide');

    // 滚到图文等画幅区域留痕（本地 SVG + >2MB 降采样大图同屏）
    await hugeImg.scrollIntoViewIfNeeded();
    await session.shot('media-inline-proportional');

    // 3. 点击本地 SVG 打开毛玻璃 Lightbox（小图适度放大），点击右上关闭按钮退出
    await images.first().click();
    const lightbox = editor.getByTestId('ds-md-lightbox');
    await lightbox.waitFor();
    const svgBox = await lightbox.locator('img').boundingBox();
    if (!svgBox || svgBox.width < 150) {
      throw new Error(`小图/SVG 在 Lightbox 中应清晰放大展示，实际宽度为 ${svgBox?.width}`);
    }
    await session.shot('lightbox-svg');
    await editor.getByTestId('ds-md-lightbox-close').click();
    await lightbox.waitFor({ state: 'detached' });

    // 4. 点击 >2MB 缩略图在 Lightbox 查看完整原图（960x640）并按 Esc 退出
    await hugeImg.click();
    await lightbox.waitFor();
    const fullLightboxW = await lightbox.locator('img').evaluate((el) => el.naturalWidth);
    if (fullLightboxW !== 960) {
      throw new Error(`Lightbox 查看大图应加载完整分辨率 960，实际为 ${fullLightboxW}`);
    }
    await session.shot('lightbox-large');
    await session.page.keyboard.press('Escape');
    await lightbox.waitFor({ state: 'detached' });

    // 5. TOC 点击高亮 & 页内锚点跳转
    await editor.getByTestId('ds-doc-toc-anchor-target').click();
    await session.settle();
    const currentAttr = await editor
      .getByTestId('ds-doc-toc-anchor-target')
      .getAttribute('aria-current');
    if (currentAttr !== 'location') {
      throw new Error('点击 TOC 后应标记 aria-current="location"');
    }

    // 6. 双击进入原汁原味源码编辑并无损写回
    await guideBody
      .getByText('Anchor section content ready for jump verification.')
      .dblclick();
    const textarea = editor.getByTestId('ds-guidance-text-guide.md-input');
    await textarea.waitFor();
    await session.shot('double-click-edit');
    const currentRaw = await textarea.inputValue();
    await textarea.fill(`${currentRaw.trimEnd()}\n\nEdited paragraph line.\n`);
    await editor.getByTestId('ds-md-edit-done').click();
    await session.saved();

    const diskAfterEdit = fs.readFileSync(
      path.join(systemDir, 'guide.md'),
      'utf8',
    );
    for (const marker of [
      'Edited paragraph line.',
      '~~~css',
      '#### H4 Detail',
      'space_1',
      '![Huge Preview](assets/Logos/huge-preview.png)',
    ]) {
      if (!diskAfterEdit.includes(marker)) {
        throw new Error(`双击编辑写回后应无损保留 "${marker}"`);
      }
    }

    // 7. 点击正文嵌套相对链接跳转到 layout.md，再返回总览
    await guideBody.locator('a', { hasText: 'Layout' }).click();
    await editor.getByTestId('ds-guidance-layout.md').waitFor();
    await editor.getByTestId('ds-drilldown-back').click();
    await editor.getByTestId('ds-readme-rendered').waitFor();

    // 8. Files：初始未选文件呈全宽列表；点选 .md 后列表动态收缩、右侧宽屏预览 + Preview/Source 切换 + 跳转下钻
    await editor.getByTestId('ds-jump-files').click();
    await editor.getByTestId('files-browser').waitFor();
    if ((await editor.getByTestId('files-browser-preview').count()) !== 0) {
      throw new Error('刚进入 Files 且未点击具体文件时，不应展开右侧预览区');
    }
    const listCol = editor.getByTestId('files-browser-list');
    const fullListBox = await listCol.boundingBox();
    if (!fullListBox || fullListBox.width < 500) {
      throw new Error(`Files 未开预览时列表应铺满可用宽度，实际为 ${fullListBox?.width}`);
    }
    await session.shot('files-list-full');

    await editor
      .getByTestId('files-browser-row')
      .filter({ hasText: 'guide.md' })
      .first()
      .click();
    await editor.getByTestId('files-browser-markdown').waitFor();
    await session.settle();
    const shrunkListBox = await listCol.boundingBox();
    const previewBox = await editor.getByTestId('files-browser-preview').boundingBox();
    if (!shrunkListBox || shrunkListBox.width > 260) {
      throw new Error(`打开文件预览后左侧文件列表应动态收缩，实际宽度为 ${shrunkListBox?.width}`);
    }
    if (!previewBox || previewBox.width < 480) {
      throw new Error(`打开文件预览后右侧预览区应宽裕展开，实际宽度为 ${previewBox?.width}`);
    }
    if (
      (await editor
        .getByTestId('files-md-mode-preview')
        .getAttribute('aria-checked')) !== 'true'
    ) {
      throw new Error('Files 选中 .md 文件时应默认处于预览模式');
    }
    await session.shot('files-md-preview');

    await editor.getByTestId('files-md-mode-source').click();
    await editor.getByTestId('files-browser-text').waitFor();
    await editor.getByTestId('files-md-mode-preview').click();
    await editor.getByTestId('files-browser-markdown').waitFor();

    // 收起右侧预览后恢复全宽列表，再重新选定并跳入设计系统下钻
    await editor.getByTestId('files-preview-close').click();
    if ((await editor.getByTestId('files-browser-preview').count()) !== 0) {
      throw new Error('关闭预览后应回到全宽列表状态');
    }
    await editor
      .getByTestId('files-browser-row')
      .filter({ hasText: 'guide.md' })
      .first()
      .click();
    await editor.getByTestId('files-browser-markdown').waitFor();

    await editor.getByTestId('ds-files-home').click();
    await editor.getByTestId('ds-guidance-guide.md').waitFor();
    await session.shot('files-to-drilldown');
  },
};
