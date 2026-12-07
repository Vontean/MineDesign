import { uiMessage } from "@minedesign/contracts/ui-messages";
import { useUiLocale } from "../../ui-locale.ts";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { PopoverPopup, PopoverRoot, PopoverTrigger } from "@minedesign/cds/popover/popover";
import { setDesignNoteLinkPreview } from "../../platform/design-notes";
import { reactChromeTheme as React } from "../chrome/theme";
import { PropertySection } from "../properties/section";
import type * as ReactTypes from "react";

export interface DesignNoteBoardChoice {
  file: string;
  title: string;
  linked: boolean;
}

/** 说明的关联画板：说明 id、候选画板与切换关联的回调。 */
export interface DesignNoteLinksSpec {
  noteId: string;
  boards: DesignNoteBoardChoice[];
  onToggle: (file: string) => void;
}

interface DesignNoteBoardPickerPopoverProps {
  noteId?: string;
  boards: DesignNoteBoardChoice[];
  readOnly: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (file: string) => void;
  trigger: ReactTypes.ReactElement;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  testIdPrefix?: string;
}

/**
 * 画板多选弹层（画布卡片底栏与右侧属性面板共用）：
 * 列表按与 Design Note 的空间距离（上方优先）排序；超过 5 块画板时自动提供搜索过滤；
 * 悬停或键盘聚焦某一项时在画布上实时预瞄高亮该画板与连线。
 */
export function DesignNoteBoardPickerPopover({
  noteId,
  boards,
  readOnly,
  open,
  onOpenChange,
  onToggle,
  trigger,
  side = "bottom",
  align = "end",
  testIdPrefix = "dc-design-note-board-",
}: DesignNoteBoardPickerPopoverProps) {
  useUiLocale();
  const [query, setQuery] = React.useState("");
  const showSearch = boards.length > 5;
  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? boards.filter((board) => String(board.title ?? "").toLowerCase().includes(trimmed))
    : boards;

  React.useEffect(() => {
    if (!open) {
      setQuery("");
      setDesignNoteLinkPreview(null);
    }
    return () => {
      if (open) setDesignNoteLinkPreview(null);
    };
  }, [open]);

  const previewBoard = (file: string | null) => {
    if (!noteId) return;
    setDesignNoteLinkPreview(file ? { noteId, file } : null);
  };

  return (
    <PopoverRoot open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={trigger} />
      <PopoverPopup
        side={side}
        align={align}
        padding="sm"
        aria-label={uiMessage("inspector.designNote.addArtboard")}
        className="mdn-design-note-picker"
      >
        {showSearch && (
          <div className="mdn-design-note-search">
            <Icon name="Search" size="xs" />
            <input
              type="text"
              value={query}
              placeholder={uiMessage("inspector.designNote.searchArtboards")}
              aria-label={uiMessage("inspector.designNote.searchArtboards")}
              onChange={(event: { currentTarget: HTMLInputElement }) => setQuery(event.currentTarget.value)}
            />
          </div>
        )}
        <div
          className="mdn-design-note-picker-list"
          role="group"
          aria-label={uiMessage("inspector.designNote.linkedArtboards")}
          onMouseLeave={() => previewBoard(null)}
        >
          {filtered.length === 0 ? (
            <p className="mdn-design-note-picker-empty">{uiMessage("inspector.designNote.noMatchingArtboards")}</p>
          ) : (
            filtered.map((board) => (
              <button
                key={board.file}
                type="button"
                role="checkbox"
                aria-checked={board.linked}
                disabled={readOnly}
                className="mdn-design-note-board"
                data-testid={testIdPrefix + board.file}
                onMouseEnter={() => previewBoard(board.file)}
                onFocus={() => previewBoard(board.file)}
                onClick={() => onToggle(board.file)}
              >
                <span className="mdn-design-note-check" data-checked={board.linked ? "" : undefined}>
                  {board.linked && <Icon name="Check" size="sm" />}
                </span>
                <span className="mdn-design-note-board-title">{board.title}</span>
              </button>
            ))
          )}
        </div>
      </PopoverPopup>
    </PopoverRoot>
  );
}

/**
 * 设计说明的「关联画板」：主区只列已关联画板（可逐条移除），通过右上角「+」多选 Popover 添加/取消关联。
 */
export function DesignNoteLinksSection({ spec, readOnly }: { spec: DesignNoteLinksSpec; readOnly: boolean }) {
  useUiLocale();
  const [open, setOpen] = React.useState(false);
  const boards: DesignNoteBoardChoice[] = spec.boards ?? [];
  const linked = boards.filter((board) => board.linked);

  const picker = (
    <DesignNoteBoardPickerPopover
      noteId={spec.noteId}
      boards={boards}
      readOnly={readOnly}
      open={open}
      onOpenChange={setOpen}
      onToggle={spec.onToggle}
      trigger={
        <Button
          variant="ghost"
          iconOnly
          icon="Add"
          disabled={readOnly || boards.length === 0}
          aria-label={uiMessage("inspector.designNote.addArtboard")}
          title={uiMessage("inspector.designNote.addArtboard")}
          data-testid="dc-design-note-add-board"
        />
      }
    />
  );

  return (
    <PropertySection
      title={uiMessage("inspector.designNote.linkedArtboards")}
      actions={picker}
      data-testid="dc-design-note-links"
    >
      <div className="mdn-design-note-links">
        {boards.length === 0 ? (
          <p className="mdn-design-note-note">{uiMessage("inspector.designNote.noArtboards")}</p>
        ) : linked.length === 0 ? (
          <button
            type="button"
            className="mdn-design-note-empty-btn"
            disabled={readOnly}
            onClick={() => setOpen(true)}
          >
            <span>{uiMessage("inspector.designNote.noLinkedArtboards")}</span>
          </button>
        ) : (
          <div className="mdn-design-note-linked-list">
            {linked.map((board) => (
              <div key={board.file} className="mdn-design-note-linked-row">
                <span className="mdn-design-note-linked-icon" aria-hidden="true">
                  <Icon name="Frame" size="xs" />
                </span>
                <span className="mdn-design-note-board-title">{board.title}</span>
                {!readOnly && (
                  <button
                    type="button"
                    className="mdn-design-note-unlink"
                    aria-label={uiMessage("inspector.designNote.removeLink")}
                    title={uiMessage("inspector.designNote.removeLink")}
                    data-testid={"dc-design-note-unlink-" + board.file}
                    onClick={() => spec.onToggle(board.file)}
                  >
                    <Icon name="X" size="xs" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="mdn-design-note-note">{uiMessage("inspector.designNote.linkedArtboardsHint")}</p>
      </div>
    </PropertySection>
  );
}
