import { uiMessage } from "@minedesign/contracts/ui-messages";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { ToolbarPrimitivesComponent } from "../../editor/toolbar/primitives";
import { maxAnnotationTextChars } from "../../platform/file-content";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { DesignNoteMarkdown } from "../../editor/notes/design-note-markdown";

/** 全屏顶栏的「说明 · 数量」开关；当前画板没有关联说明时不显示。 */
export function DesignNotesToggle({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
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

/** 停顿多久后自动保存正在输入的说明；失焦与离开面板时立即保存。 */
const saveDelayMs = 500;

/**
 * 一条说明的文字：直接编辑，停顿后或失焦时写回 canvas.json 里同一条便签。
 * 外部（画布或 Agent）改了这条说明：本地没有未保存的输入就换成新文字；有未保存的输入时不覆盖，
 * 在输入框下方让用户三选一（采用对方 / 保留我的 / 保留我的为副本），与画板冲突的选择一致。
 */
/** 面板里展示的说明；text 由说明数据提供。 */
interface DesignNoteView {
  id: string;
  text?: string;
}

export function DesignNoteEditor({ note, editable, onEditText, onSaveCopy }: {
  note: DesignNoteView;
  editable: boolean;
  onEditText(id: string, text: string): void;
  onSaveCopy(id: string, text: string): void;
}) {
  // 运行时保证：设计说明的 text 字段始终是字符串。
  const [draft, setDraft] = React.useState(note.text as string);
  const [editing, setEditing] = React.useState(false);
  /* 对方正在编辑的文本来自协作文档，可能尚未加载（undefined）或没有内容（null）。 */
  const [theirs, setTheirs] = React.useState(null as string | null | undefined);
  const areaRef = React.useRef(null as HTMLTextAreaElement | null);
  const sentRef = React.useRef(note.text as string);
  const timerRef = React.useRef(null as ReturnType<typeof setTimeout> | null);
  const draftRef = React.useRef(draft);
  draftRef.current = draft;
  const theirsRef = React.useRef(theirs);
  theirsRef.current = theirs;

  const cancelTimer = () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  // 有待选择的冲突时不自动保存，免得悄悄盖掉外部版本
  const flush = () => {
    cancelTimer();
    if (theirsRef.current !== null || draftRef.current === sentRef.current) return;
    sentRef.current = draftRef.current;
    onEditText(note.id, draftRef.current);
  };
  const flushRef = React.useRef(flush);
  flushRef.current = flush;

  React.useEffect(() => {
    if (note.text === sentRef.current) return;
    if (note.text === draftRef.current) {
      // 外部改成了和本地一样的文字，不算冲突
      sentRef.current = note.text;
      setTheirs(null);
      return;
    }
    if (draftRef.current !== sentRef.current) {
      cancelTimer();
      setTheirs(note.text);
      return;
    }
    // 运行时保证：设计说明的 text 字段始终是字符串。
    sentRef.current = note.text as string;
    setDraft(note.text as string);
  }, [note.text]);
  React.useEffect(() => () => flushRef.current(), []);
  React.useEffect(() => {
    if (!editing) return;
    const area = areaRef.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  }, [editing]);

  const useTheirs = () => {
    // 运行时保证：设计说明的 text 字段始终是字符串。
    sentRef.current = note.text as string;
    setDraft(note.text as string);
    setTheirs(null);
  };
  const keepMine = () => {
    // 运行时保证：设计说明的 text 字段始终是字符串。
    sentRef.current = note.text as string;
    theirsRef.current = null;
    setTheirs(null);
    flushRef.current();
  };
  const keepMineAsCopy = () => {
    onSaveCopy(note.id, draftRef.current);
    useTheirs();
  };

  return (
    <div className="mdn-design-notes-entry">
      <span className="mdn-design-notes-badge" aria-hidden="true">
        <Icon name="DesignNote" size="xs" />
      </span>
      <div className="mdn-design-notes-body">
        {editing ? (
          <textarea
            ref={areaRef}
            className="mdn-design-notes-item"
            data-testid={"mega-design-note-" + note.id}
            aria-label={uiMessage("canvas.designCanvas.designNoteText")}
            value={draft}
            readOnly={!editable}
            maxLength={maxAnnotationTextChars}
            spellCheck={false}
            onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => {
              setDraft(event.target.value);
              cancelTimer();
              if (theirsRef.current === null) timerRef.current = setTimeout(() => flushRef.current(), saveDelayMs);
            }}
            onBlur={() => {
              flush();
              if (theirsRef.current === null) setEditing(false);
            }}
            onKeyDown={(event: React.KeyboardEvent<HTMLTextAreaElement>) => {
              // Esc / ⌘Enter 只结束输入，不退出全屏；方向键留给输入框移动光标，不翻页
              if (event.key === "Escape" || ((event.metaKey || event.ctrlKey) && event.key === "Enter")) {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
          />
        ) : (
          <div
            role={editable ? "button" : undefined}
            tabIndex={editable ? 0 : undefined}
            className="mdn-design-notes-rendered"
            data-testid={"mega-design-note-" + note.id}
            aria-label={uiMessage("canvas.designCanvas.designNoteText")}
            onClick={() => { if (editable) setEditing(true); }}
            onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) => {
              if (editable && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                setEditing(true);
              }
            }}
          >
            {draft.trim().length > 0 ? (
              <DesignNoteMarkdown text={draft} className="mdn-md-compact" />
            ) : (
              <span className="text-secondary opacity-60">
                {editable ? uiMessage("canvas.note.doubleClickToType") : ""}
              </span>
            )}
          </div>
        )}
        {theirs !== null && (
          <div className="mdn-design-notes-conflict" role="alert" data-testid={"mega-design-note-conflict-" + note.id}>
            <p>{uiMessage("canvas.designCanvas.designNoteChangedWhileEditing")}</p>
            <div className="mdn-design-notes-conflict-actions">
              <Button variant="ghost" size="xs" data-testid="mega-design-note-use-theirs" onClick={useTheirs}>
                {uiMessage("canvas.designBootstrap.useTheirs")}
              </Button>
              <Button variant="ghost" size="xs" data-testid="mega-design-note-keep-copy" onClick={keepMineAsCopy}>
                {uiMessage("canvas.designBootstrap.keepMineAsCopy")}
              </Button>
              <Button variant="primary" size="xs" data-testid="mega-design-note-keep-mine" onClick={keepMine}>
                {uiMessage("canvas.designBootstrap.keepMine")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 全屏底部的设计说明：列出与当前画板关联的说明，翻页时随画板切换，文字可直接编辑。
 * 面板占去的高度通过 onHeight 交给全屏镜头，画板在剩下的区域里居中，不被遮住。
 */
export function DesignNotesPanel({ notes, onHeight, editable, onEditText, onSaveCopy }: {
  notes: readonly { id: string; text: string }[];
  onHeight(height: number): void;
  editable: boolean;
  onEditText(id: string, text: string): void;
  onSaveCopy(id: string, text: string): void;
}) {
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
        {notes.map((note) => (
          <DesignNoteEditor key={note.id} note={note} editable={editable} onEditText={onEditText} onSaveCopy={onSaveCopy} />
        ))}
      </div>
    </section>
  );
}
