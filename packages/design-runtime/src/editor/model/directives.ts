/** Restored application module; prepare first, initialize in original order. */

/** 大纲里参与指令映射的节点。 */
interface DirectiveTemplateNode {
  tag?: string;
  tid: number;
  children: DirectiveTemplateNode[];
}

/** 一条 sc-if / sc-for 指令的映射。 */
interface DirectiveEntry {
  kind: "if" | "for";
  kids: number[];
  countKids: number[];
}

function buildDirectiveMap(templateNodes?: DirectiveTemplateNode[]): Record<number, DirectiveEntry> {
  let isDirectiveTag = (tagName?: string): boolean =>
      tagName === "sc-if" || tagName === "sc-for",
    collectDirectiveIds = (nodes: DirectiveTemplateNode[]): number[] =>
      nodes.flatMap(
        (node: DirectiveTemplateNode): number[] =>
          isDirectiveTag(node.tag) ? collectDirectiveIds(node.children) : [node.tid],
      ),
    directiveMap: Record<number, DirectiveEntry> = {},
    visitNodes = (nodes: DirectiveTemplateNode[], isInsideLoop: boolean): void => {
      for (let node of nodes) {
        if (isDirectiveTag(node.tag)) {
          let directiveIds = collectDirectiveIds(node.children);
          directiveIds.length > 0 &&
            (directiveMap[node.tid] = {
              kind: node.tag === "sc-if" ? "if" : "for",
              kids: directiveIds,
              countKids: isInsideLoop
                ? []
                : node.children
                    .filter(
                      (child: DirectiveTemplateNode): boolean => !isDirectiveTag(child.tag),
                    )
                    .map((child: DirectiveTemplateNode): number => child.tid),
            });
        }
        visitNodes(node.children, isInsideLoop || node.tag === "sc-for");
      }
    };
  // 调用方总是传入大纲根节点。
  visitNodes(templateNodes!, false);
  return directiveMap;
}
export {
  buildDirectiveMap,
};
