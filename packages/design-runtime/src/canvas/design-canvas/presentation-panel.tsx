import { uiMessage } from "@minedesign/contracts/ui-messages";
import { cn } from "@minedesign/cds/theme/class-names";
import { PanelShell } from "../../editor/chrome/panel-shell";
import { ChromeScrollbarLabel, FloatingScrollbar } from "../../editor/chrome/scrollbar";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { DesignPropertiesSidebar } from "../../editor/properties-panel";
import { CdsIsland } from "../../platform/cds-island";
import { useUiLocale } from "../../ui-locale";
import { DeviceChromePanel, type PresentationDevice } from "./device-chrome-controls";
import { DesignNoteEditor } from "./design-notes-panel";

export type PresentationPanelTab = "device" | "notes";

/** 面板里展示的设计说明；其余字段由说明编辑器自行读取。 */
type PresentationNote = { id: string; [key: string]: unknown };

/**
 * 全屏演示模式下的右侧双标签面板：
 * - 「设备」：设备外观开关、横竖屏方向、按平台小标题分组的设备预设列表与外观/安全区/作用域设置。
 * - 「说明」：当前画板关联的设计说明卡片，支持直接编辑与并发冲突处理。
 */
export function FullscreenPresentationPanel({
  open,
  tab,
  onTabChange,
  device,
  notes,
  editable,
  onEditNoteText,
  onSaveNoteCopy,
}: {
  open: boolean;
  tab: PresentationPanelTab;
  onTabChange: (tab: PresentationPanelTab) => void;
  device: PresentationDevice;
  notes: readonly PresentationNote[];
  editable: boolean;
  onEditNoteText: (id: string, text: string) => void;
  onSaveNoteCopy: (id: string, text: string) => void;
}) {
  useUiLocale();
  if (!open) return null;
  const tabs = [
    {
      value: "device",
      label: uiMessage("canvas.deviceChrome.tabDevice"),
      "data-testid": "mdn-presentation-tab-device",
    },
    {
      value: "notes",
      label: uiMessage("canvas.deviceChrome.tabNotes"),
      "data-testid": "mdn-presentation-tab-notes",
    },
  ];
  return (
    <aside
      aria-label={uiMessage("canvas.deviceChrome.panelLabel")}
      className="mdn-presentation-panel isolate z-40 flex h-full shrink-0"
      data-testid="mdn-presentation-panel"
    >
      <CdsIsland density="compact" className="contents">
        <DesignPropertiesSidebar>
          <PanelShell
            data-testid="mdn-presentation-header"
            tabs={tabs}
            tab={tab}
            onTabChange={(nextTab: string) => {
              if (nextTab === "device" || nextTab === "notes") onTabChange(nextTab);
            }}
            activateOnFocus={false}
            tabsLabel={uiMessage("canvas.deviceChrome.panelLabel")}
          />
          <div
            className={cn(
              "relative flex min-h-0 flex-1 flex-col overflow-y-auto border-t select-none [&_input]:select-text [&_textarea]:select-text",
              ChromeScrollbarLabel,
            )}
          >
            {tab === "device" ? (
              <DeviceChromePanel device={device} />
            ) : (
              <section
                className="mdn-presentation-notes"
                aria-label={uiMessage("canvas.designCanvas.designNotesPanel")}
                data-testid="mega-design-notes-panel"
              >
                {notes.length > 0 ? (
                  <div className="mdn-presentation-notes-list">
                    {notes.map((note) => (
                      <DesignNoteEditor
                        key={note.id}
                        note={note}
                        editable={editable}
                        onEditText={onEditNoteText}
                        onSaveCopy={onSaveNoteCopy}
                      />
                    ))}
                  </div>
                ) : (
                  <div
                    className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-4 py-8 text-center text-secondary"
                    data-testid="mdn-presentation-notes-empty"
                  >
                    <div className="text-[13px]">{uiMessage("canvas.deviceChrome.noNotes")}</div>
                    <div className="text-[12px] leading-normal opacity-75">
                      {uiMessage("canvas.deviceChrome.noNotesHint")}
                    </div>
                  </div>
                )}
              </section>
            )}
            <FloatingScrollbar />
          </div>
        </DesignPropertiesSidebar>
      </CdsIsland>
    </aside>
  );
}
