/** Restored application module; prepare first, initialize in original order. */
import { getStyleProperty } from "../css/declarations";
import { HtmlTagNormalizationSubscribers } from "../html/tag-normalization";
import { SelectionActionsHelmetScHelmetPattern } from "../selection/actions";

/** 元素按 inset / margin 简写解析出的四边值。 */
interface AuthoredInsets {
  inset: Record<BoxSide, string>;
  margin: Record<BoxSide, string>;
}

type BoxSide = "top" | "right" | "bottom" | "left";

function parseAuthoredInsets(styleText: string): AuthoredInsets {
  let state: AuthoredInsets = {
    inset: {
      top: "auto",
      right: "auto",
      bottom: "auto",
      left: "auto",
    },
    margin: {
      top: "0",
      right: "0",
      bottom: "0",
      left: "0",
    },
  };
  for (let declaration of styleText.split(";")) {
    let colonIndex = declaration.indexOf(":"),
      propertyName =
        colonIndex < 0 ? "" : declaration.slice(0, colonIndex).trim().toLowerCase(),
      valueTokens: string[] =
        colonIndex < 0
          ? []
          : declaration
              .slice(colonIndex + 1)
              .replace(/!important/i, "")
              .trim()
              .toLowerCase()
              .split(/\s+/),
      // 运行时保证：正则只捕获四个方向名之一，捕获失败时为 undefined。
      sideName = /^(?:margin-)?(top|right|bottom|left)$/.exec(
        propertyName,
      )?.[1] as BoxSide | undefined,
      axisName = /^(?:inset|margin)-(inline|block)$/.exec(propertyName)?.[1],
      // 运行时保证：正则只捕获 inset / margin 之一，其余情况按下方前缀判断回退。
      boxKind: "inset" | "margin" | null =
        /^(inset|margin)(-inline|-block)?$/.exec(propertyName)?.[1] as
          | "inset"
          | "margin"
          | undefined ??
        (sideName == null
          ? null
          : propertyName.startsWith("margin-")
            ? "margin"
            : "inset");
    (boxKind !== "inset" && boxKind !== "margin") ||
      valueTokens[0] == null ||
      (sideName
        ? (state[boxKind][sideName] = valueTokens[0])
        : axisName === "inline"
          ? Object.assign(state[boxKind], {
              left: valueTokens[0],
              right: valueTokens[1] ?? valueTokens[0],
            })
          : axisName === "block"
            ? Object.assign(state[boxKind], {
                top: valueTokens[0],
                bottom: valueTokens[1] ?? valueTokens[0],
              })
            : Object.assign(state[boxKind], {
                top: valueTokens[0],
                right: valueTokens[1] ?? valueTokens[0],
                bottom: valueTokens[2] ?? valueTokens[0],
                left: valueTokens[3] ?? valueTokens[1] ?? valueTokens[0],
              }));
  }
  return state;
}
function isUnconstrainedAbsoluteElement(
  element: Element,
  allowConstrainedChildren?: boolean,
): boolean {
  let styleText: string = element.getAttribute("style") ?? "",
    positionValue: string = getStyleProperty(styleText, "position").trim();
  if (positionValue !== "absolute" && positionValue !== "fixed") return false;
  let { inset: insets, margin: margins }: AuthoredInsets = parseAuthoredInsets(styleText),
    isFullSpanOnSide = (side: BoxSide): boolean =>
      /^0(px)?$/.test(insets[side]) &&
      /^100(%|vw|vh)$/.test(
        getStyleProperty(
          styleText,
          side === "left" ? "width" : "height",
        ).trim(),
      ),
    isFullBleed = isFullSpanOnSide("left") && isFullSpanOnSide("top"),
    isConstrainedOnAxis = (startSide: BoxSide, endSide: BoxSide): boolean =>
      ((insets[startSide] !== "auto" && insets[endSide] !== "auto") || isFullBleed) &&
      !(margins[startSide] === "auto" && margins[endSide] === "auto"),
    hasContentChildren = [...element.children].some(
      (child: Element): boolean =>
        !SelectionActionsHelmetScHelmetPattern.test(child.tagName) &&
        !HtmlTagNormalizationSubscribers.has(
          child.tagName.toLowerCase(),
        ),
    );
  return !(
    (isConstrainedOnAxis("left", "right") || isConstrainedOnAxis("top", "bottom")) &&
    (hasContentChildren || allowConstrainedChildren)
  );
}
export {
  isUnconstrainedAbsoluteElement,
  parseAuthoredInsets,
};
