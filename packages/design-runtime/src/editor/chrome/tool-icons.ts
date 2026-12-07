import { uiMessage } from '@minedesign/contracts/ui-messages';
/** Restored application module; prepare first, initialize in original order. */
import type { CustomIconData } from "@minedesign/cds/components/icon";

/** 自绘图标的多段路径，可附带 lucide 名称。 */
type ChromeToolIconData = CustomIconData & { name?: string };

/** 工具图标配置项：lucide 名称，或复用另一个配置项的画法。 */
interface ChromeToolIconEntry {
  name?: string;
  custom?: ChromeToolIconData;
}

var ChromeToolIconsRectOvalConfig: { rect: ChromeToolIconData; oval: ChromeToolIconData };
var ChromeToolIconsColumnRowTextConfig: Record<string, ChromeToolIconEntry>;
var ChromeToolIconsNoteTitleRectConfig: Record<string, ChromeToolIconEntry>;
export {
  ChromeToolIconsColumnRowTextConfig,
  ChromeToolIconsNoteTitleRectConfig,
  ChromeToolIconsRectOvalConfig,
};
export function installEditorChromeToolIcons(): () => void {
  return () => {
    ChromeToolIconsRectOvalConfig = {
      rect: {
        name: "Rect",
        viewBox: 16,
        get paths() { return [{
            d: "M3.5 4.5h9a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z",
            strokeWidth: 1,
          }]; },
      },
      oval: {
        name: "Oval",
        viewBox: 16,
        get paths() { return [{
            d: "M8 3a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z",
            strokeWidth: 1,
          }]; },
      },
    };
    ChromeToolIconsColumnRowTextConfig = {
      column: {
        name: "AlignStretch",
      },
      row: {
        name: "Reorder",
      },
      text: {
        name: "TextT",
      },
      frame: {
        name: "FrameHash",
      },
      grid: {
        name: "Grid",
      },
      rect: {
        name: "Stop",
      },
      oval: {
        custom: ChromeToolIconsRectOvalConfig.oval,
      },
      line: {
        name: "LineSegment",
      },
      image: {
        name: "Image",
      },
      table: {
        name: "Table",
      },
      link: {
        name: "Link",
      },
      component: {
        name: "Box",
      },
    };
    ChromeToolIconsNoteTitleRectConfig = {
      note: {
        name: "Note",
      },
      "design-note": {
        name: "DesignNote",
      },
      title: {
        name: "TextT",
      },
      rect: {
        name: "Stop",
      },
      oval: {
        custom: ChromeToolIconsRectOvalConfig.oval,
      },
      line: {
        name: "LineSegment",
      },
      arrow: {
        name: "ArrowLine",
      },
      pen: {
        name: "Edit",
      },
      image: {
        name: "Image",
      },
    };
  };
}
