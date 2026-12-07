/** Restored application module; prepare first, initialize in original order. */
import { initializeEditorAttributeValidation } from "../attribute-validation";
import { parseStyleDeclarations } from "../css/declarations";
import { InspectorPopoverPositionGUseSet, InspectorPopoverPositionPropConfig } from "./popover-position";
import { hasTextBackgroundClip, InspectorPropertySchemaItems } from "./property-schema";
import { formatPropertyKey, svgShapeTags } from "./style-metadata";
import { hasAuthoredAppearance } from "../typography/census";

/** 样式声明解析结果的形状。 */
interface ParsedStyleDeclaration {
  prop: string;
  value: string;
}
/** 取色按钮检查的元素信息。 */
export interface InspectorColorSubject {
  tag: string;
  isTextEditable: boolean;
  authoredStyle?: string;
  computed: Record<string, string | undefined>;
}
/** 取色按钮应打开的属性及需要取消的相关属性。 */
export interface InspectorColorSelection {
  prop: string;
  unset?: string[];
}
/** 宿主窗口上可能注入的桌面能力标记。 */
type InspectorHostWindow = Window & {
  __OMELETTE_DESKTOP__?: boolean;
};
var supportsDirectoryPicker: boolean;
var supportsSpeechRecognition: boolean;
var InspectorColorPickResolvedValue: boolean;
var isDesktopMac: boolean;
var hasCoarsePointer: boolean;
var isDesktopHost: boolean;
var isClaudeNestHost: boolean;
var isTopLevelDesktopHost: boolean;
var supportsScreenDetails: boolean;
var supportsIntlSegmentation: Intl.Segmenter | null;
function inspectSelectedColor(element: InspectorColorSubject): InspectorColorSelection {
  let tagName = element.tag.toLowerCase(),
    declarations: ParsedStyleDeclaration[] = parseStyleDeclarations(
      element.authoredStyle,
    ),
    authoredValue = (propName: string): string | undefined =>
      declarations.find((declaration: ParsedStyleDeclaration): boolean => declaration.prop === propName)
        ?.value;
  if (
    svgShapeTags.has(tagName) ||
    InspectorPopoverPositionGUseSet.has(tagName)
  ) {
    let strokeColor = (
      authoredValue("stroke") ??
      element.computed.stroke ??
      ""
    ).toLowerCase();
    return svgShapeTags.has(tagName) &&
      strokeColor !== "" &&
      strokeColor !== "none"
      ? {
          prop: formatPropertyKey("stroke", authoredValue),
        }
      : {
          prop: svgShapeTags.has(tagName)
            ? formatPropertyKey("fill", authoredValue)
            : "fill",
        };
  }
  if (element.isTextEditable)
    return hasTextBackgroundClip(authoredValue)
      ? {
          prop: "color",
          unset: ["background", ...InspectorPropertySchemaItems],
        }
      : {
          prop: "color",
        };
  let hasBackground = authoredValue("background") != null;
  if (hasBackground || authoredValue("background-color") != null)
    return hasBackground
      ? {
          ...InspectorPopoverPositionPropConfig,
          unset: ["background"],
        }
      : InspectorPopoverPositionPropConfig;
  if (tagName === "svg") {
    let strokeColor = (
      authoredValue("stroke") ??
      element.computed.stroke ??
      ""
    ).toLowerCase();
    if (strokeColor !== "" && strokeColor !== "none")
      return {
        prop: "stroke",
      };
  }
  let borderStyle = element.computed.borderTopStyle ?? "",
    borderWidth = element.computed.borderTopWidth ?? "";
  return hasAuthoredAppearance(element.authoredStyle) ||
    (borderStyle !== "" && borderStyle !== "none" && borderWidth !== "" && borderWidth !== "0px")
    ? {
        prop: "border-color",
      }
    : InspectorPopoverPositionPropConfig;
}
function supportsInspectorEyeDropper(): boolean {
  return typeof EyeDropper !== "undefined";
}
async function pickInspectorEyeDropper(): Promise<string | null> {
  if (typeof EyeDropper === "undefined") return null;
  try {
    return (await new EyeDropper().open()).sRGBHex;
  } catch {
    return null;
  }
}
export {
  InspectorColorPickResolvedValue,
  isDesktopMac,
  hasCoarsePointer,
  isDesktopHost,
  isClaudeNestHost,
  isTopLevelDesktopHost,
  inspectSelectedColor,
  pickInspectorEyeDropper,
  supportsDirectoryPicker,
  supportsInspectorEyeDropper,
  supportsIntlSegmentation,
  supportsScreenDetails,
  supportsSpeechRecognition,
};
// 保留 install（spec 例外 ④ 宿主 API：访问宿主 API window、navigator、Intl；并调用 initializeEditorAttributeValidation）
export function installEditorInspectorColorPick(): () => void {
  return () => {
    supportsDirectoryPicker =
      typeof window !== "undefined" && "showDirectoryPicker" in window;
    supportsSpeechRecognition =
      typeof window !== "undefined" &&
      ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
    InspectorColorPickResolvedValue =
      typeof navigator !== "undefined" &&
      (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" &&
          (navigator.maxTouchPoints ?? 0) > 1));
    isDesktopMac =
      typeof navigator !== "undefined" &&
      /^Mac/.test(navigator.platform) &&
      !InspectorColorPickResolvedValue;
    hasCoarsePointer =
      typeof window !== "undefined" &&
      typeof window.matchMedia == "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    // 桌面宿主会在 window 上注入 __OMELETTE_DESKTOP__，浏览器预览下不存在。
    isDesktopHost =
      typeof window !== "undefined" &&
      // 桌面宿主会注入该标记，浏览器预览下不存在。
      (!!(window as InspectorHostWindow).__OMELETTE_DESKTOP__ ||
        (typeof navigator !== "undefined" &&
          /claude(nest|gov)?\//i.test(navigator.userAgent)));
    isClaudeNestHost =
      isDesktopHost &&
      typeof navigator !== "undefined" &&
      /claudenest\//i.test(navigator.userAgent);
    isTopLevelDesktopHost =
      isDesktopHost &&
      typeof window !== "undefined" &&
      window.self === window.top;
    supportsScreenDetails =
      typeof window !== "undefined" && "getScreenDetails" in window;
    supportsIntlSegmentation = ((): Intl.Segmenter | null => {
      if (typeof Intl === "undefined" || typeof Intl.Segmenter != "function")
        return null;
      try {
        return new Intl.Segmenter(
          (typeof navigator !== "undefined" && navigator.language) || "en-US",
          {
            granularity: "word",
          },
        );
      } catch {
        try {
          return new Intl.Segmenter("en-US", {
            granularity: "word",
          });
        } catch {
          return null;
        }
      }
    })();
    initializeEditorAttributeValidation();
  };
}
