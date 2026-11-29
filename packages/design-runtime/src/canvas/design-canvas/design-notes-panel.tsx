import { uiMessage } from "@minedesign/contracts/ui-messages";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { ToolbarPrimitivesComponent } from "../../editor/toolbar/primitives";
import type { Dynamic } from "../../runtime-types";

/** 全屏顶栏的「说明 · 数量」开关；当前画板没有关联说明时不显示。 */
export function DesignNotesToggle({ count, open, onToggle }: Dynamic) {
  if (count === 0) return null;
  return (
    <ToolbarPrimitivesComponent
      icon="DesignNote"
      label={uiMessage("canvas.designCanvas.designNotesToggle", { count: String(count) })}
      tip={open ? uiMessage("canvas.designCanvas.hideDesignNotes") : uiMessage("canvas.designCanvas.showDesignNotes")}
      pressed={open}
      data-testid="mega-design-notes-toggle"
      data-view-control=""
      onClick={onToggle}
    />
  );
}

/**
 * 全屏底部的设计说明：只读列出与当前画板关联的说明，翻页时随画板切换。
 * 面板占去的高度通过 onHeight 交给全屏镜头，画板在剩下的区域里居中，不被遮住。
 */
export function DesignNotesPanel({ notes, onHeight }: Dynamic) {
  const panelRef = React.useRef(null as HTMLElement | null);
  const shown = notes.length > 0;
  React.useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!shown || !panel) {
      onHeight(0);
      return;
    }
    const measure = () => onHeight(panel.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return () => onHeight(0);
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => {
      observer.disconnect();
      onHeight(0);
    };
  }, [shown]);
  if (!shown) return null;
  return (
    <section
      ref={panelRef}
      className="mdn-design-notes-panel"
      aria-label={uiMessage("canvas.designCanvas.designNotesPanel")}
      data-testid="mega-design-notes-panel"
    >
      <div className="mdn-design-notes-list">
        {notes.map((note: Dynamic) => (
          <article key={note.id} className="mdn-design-notes-item" data-testid={"mega-design-note-" + note.id}>
            {note.text}
          </article>
        ))}
      </div>
    </section>
  );
}
