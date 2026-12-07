import { reactChromeTheme as React } from "../editor/chrome/theme";
import {
  getDesignNoteLinkPreview,
  isDesignNote,
  subscribeDesignNoteLinkPreview,
} from "../platform/design-notes";
import type { DesignNoteSpec } from "../platform/design-notes";
import type { Artboard } from "../contracts/canvas";

/** 设计说明标注：id 用于匹配，spec 由 isDesignNote 在运行时校验。 */
interface NoteLinkAnnotation {
  id: string;
  kind?: string;
  spec?: DesignNoteSpec;
}

/** 清单里本组件读取的字段。 */
interface NoteLinkManifest {
  artboards: Artboard[];
  annotations?: { id: string; kind?: string }[];
}

interface DesignNoteLinksProps {
  manifest: NoteLinkManifest;
  selectedNoteIds: ReadonlySet<string>;
  hidden: boolean;
}

/**
 * 画布上选中一条设计说明（或正在菜单中悬停预瞄某块画板）时，高亮它关联/预瞄的画板。
 * 画在相机的世界坐标层里；线宽不随缩放变化。
 */
export function DesignNoteLinks({ manifest, selectedNoteIds, hidden }: DesignNoteLinksProps) {
  const preview = React.useSyncExternalStore(
    subscribeDesignNoteLinkPreview,
    getDesignNoteLinkPreview,
    getDesignNoteLinkPreview,
  );
  const selectedId: string | null = selectedNoteIds.size === 1 ? [...selectedNoteIds][0] : null;
  const noteId: string | null = preview?.noteId ?? selectedId;
  // 清单标注的 spec 由 isDesignNote 在运行时校验；这里只把 id/kind/spec 的读取形状对齐。
  const note = noteId == null ? undefined : (manifest.annotations as NoteLinkAnnotation[] ?? []).find((item: NoteLinkAnnotation) => item.id === noteId);
  const designNote = isDesignNote(note) ? note : null;

  if (hidden || designNote == null) return null;
  const linkedFiles = new Set<string>(designNote.spec.boards);
  const previewFile = preview?.noteId === designNote.id ? preview.file : null;
  const boards: Artboard[] = manifest.artboards.filter(
    (artboard: Artboard) => linkedFiles.has(artboard.file) || artboard.file === previewFile,
  );
  if (boards.length === 0) return null;
  return (
    <svg className="mdn-note-links" data-testid="mdn-note-links" aria-hidden="true">
      {boards.map((board: Artboard) => {
        const isPreview = board.file === previewFile;
        return (
          <rect
            key={board.file}
            className={isPreview ? "mdn-note-link-board mdn-note-link-board-preview" : "mdn-note-link-board"}
            x={board.x}
            y={board.y}
            width={board.w}
            height={board.h}
          />
        );
      })}
    </svg>
  );
}
