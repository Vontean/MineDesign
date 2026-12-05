/** CSS 里的一处 `url(...)`：`full` 是原文，`url` 是地址，`d` 是替换成的 data URL。 */
export interface CssImageUrl {
  full: string;
  url: string;
  d?: string;
}

/** WebGL 画布的快照记录：`c` 画布，`m` 存放截到的 data URL。 */
interface WebGlCanvasRecord {
  c: HTMLCanvasElement & { __omCapGl?: { url: string | null } };
  m: { url: string | null };
}

/** 页面提供的定时能力（预览页的 window 或测试替身）。 */
interface CaptureScheduler {
  requestAnimationFrame: (callback: () => void) => unknown;
  setTimeout: (callback: () => void, delay: number) => unknown;
}

/**
 * 去掉 XML 不允许的字符（控制字符、孤立代理项），保留成对代理项。
 * 函数体会经 `toString()` 注入预览页，必须自包含。
 */
function sanitizeXmlCharacters(xmlText: string): string {
  return xmlText.replace(
    /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDFFF]/g,
    (items: string): string =>
      items.length === 2
        ? items
        : items < "\uD800" || items > "\uDFFF"
          ? ""
          : "�",
  );
}
/** 收集 CSS 文本里的 `url(...)`（跳过 data: 与重复项）。 */
function collectCssImageUrls(cssText?: string): CssImageUrl[] {
  if (!cssText || cssText.indexOf("url(") === -1) return [];
  let value = /url\((['"]?)([^'")]+)\1\)/g,
    items: CssImageUrl[] = [],
    state: Record<string, number> = {},
    urlMatch: RegExpExecArray | null;
  for (; (urlMatch = value.exec(cssText)); )
    urlMatch[2].indexOf("data:") === 0 ||
      state[urlMatch[0]] ||
      ((state[urlMatch[0]] = 1),
      items.push({
        full: urlMatch[0],
        url: urlMatch[2],
      }));
  return items;
}
/** 把 `collectCssImageUrls` 收集到的地址替换成各自的 data URL（`d`）。 */
function replaceCssImageUrls(cssText: string, items: readonly CssImageUrl[]): string {
  let value = cssText;
  for (let index = 0; index < items.length; index++)
    value = value
      .split(items[index].full)
      .join('url("' + items[index].d + '")');
  return value;
}
/**
 * 截图前给页面里所有有尺寸的 canvas 打标，等一帧后把非空画布存成 data URL；
 * 返回的 Promise 解析为清理函数（删掉打的标）。页面隐藏或没有 canvas 时立即完成。
 */
function prepareWebGlCanvasCapture(
  doc: Document,
  scheduler: CaptureScheduler,
): Promise<() => void> {
  let items: WebGlCanvasRecord[] = [],
    callback = (): void => {
      for (let index = 0; index < items.length; index++)
        try {
          delete items[index].c.__omCapGl;
        } catch {}
    };
  try {
    let scanShadowRoot = (root: Document | ShadowRoot): void => {
      let value = root.querySelectorAll("*");
      for (let index = 0; index < value.length; index++) {
        let canvasElement = value[index];
        if (canvasElement.tagName.toUpperCase() === "CANVAS") {
          let canvas = canvasElement as WebGlCanvasRecord["c"];
          if (canvas.width && canvas.height) {
            let state: WebGlCanvasRecord["m"] = {
              url: null,
            };
            canvas.__omCapGl = state;
            items.push({
              c: canvas,
              m: state,
            });
          }
        }
        canvasElement.shadowRoot && scanShadowRoot(canvasElement.shadowRoot);
      }
    };
    scanShadowRoot(doc);
  } catch {}
  return !items.length || doc.hidden
    ? Promise.resolve(callback)
    : new Promise((resolve: (cleanup: () => void) => void): void => {
        let flag = false,
          finishCapture = (succeeded: boolean): void => {
            if (!flag) {
              flag = true;
              if (succeeded)
                for (let index = 0; index < items.length; index++)
                  try {
                    let { c: value, m: canvasState } = items[index],
                      snapshotCanvas = doc.createElement("canvas");
                    snapshotCanvas.width = value.width;
                    snapshotCanvas.height = value.height;
                    let context2d = snapshotCanvas.getContext("2d");
                    if (!context2d) continue;
                    context2d.drawImage(value, 0, 0);
                    let data = context2d.getImageData(
                      0,
                      0,
                      snapshotCanvas.width,
                      snapshotCanvas.height,
                    ).data;
                    for (
                      let count = 3;
                      count < data.length;
                      count += 4
                    )
                      if (data[count]) {
                        canvasState.url = snapshotCanvas.toDataURL();
                        break;
                      }
                  } catch {}
              resolve(callback);
            }
          };
        scheduler.requestAnimationFrame((): void => finishCapture(true));
        scheduler.setTimeout((): void => finishCapture(false), 200);
      });
}
export {
  collectCssImageUrls,
  prepareWebGlCanvasCapture,
  replaceCssImageUrls,
  sanitizeXmlCharacters,
};
