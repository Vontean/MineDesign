import { uiMessage } from "@minedesign/contracts/ui-messages";
import { useUiLocale } from "../../ui-locale.ts";
import { Icon } from "../../cds/components/icon";
import { PropertySection } from "../properties/section";
import type { Dynamic } from "../../runtime-types";

/**
 * 设计说明的「关联画板」：列出说明所在页的画板，勾选即关联。
 * 关联只在画布上调整；全屏播放时说明显示在这些画板底部。
 */
export function DesignNoteLinksSection({ spec, readOnly }: Dynamic) {
  useUiLocale();
  return (
    <PropertySection title={uiMessage("inspector.designNote.linkedArtboards")} data-testid="dc-design-note-links">
      <div className="mdn-design-note-links">
        {spec.boards.length === 0 ? (
          <p className="mdn-design-note-note">{uiMessage("inspector.designNote.noArtboards")}</p>
        ) : (
          spec.boards.map((board: Dynamic) => (
            <button
              key={board.file}
              type="button"
              role="checkbox"
              aria-checked={board.linked}
              disabled={readOnly}
              className="mdn-design-note-board"
              data-testid={"dc-design-note-board-" + board.file}
              onClick={() => spec.onToggle(board.file)}
            >
              <span className="mdn-design-note-check" data-checked={board.linked ? "" : undefined}>
                {board.linked && <Icon name="Check" size="sm" />}
              </span>
              <span className="mdn-design-note-board-title">{board.title}</span>
            </button>
          ))
        )}
        <p className="mdn-design-note-note">{uiMessage("inspector.designNote.linkedArtboardsHint")}</p>
      </div>
    </PropertySection>
  );
}
