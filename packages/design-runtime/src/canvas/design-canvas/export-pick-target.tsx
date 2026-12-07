import { uiMessage } from "@minedesign/contracts/ui-messages";
import { Icon } from "@minedesign/cds/components/icon";
import { SelectionRing } from "@minedesign/cds/components/selection-ring";
import { PickerRuntimeScriptTAppAccentConfig } from "../../editor/picker/runtime-script";
import type { ExportPicker } from "../../export/picker";
import { exportArtboardTitle, exportSupportsMultipleArtboards, type PickableArtboard } from "../../export/picker-selection";
import { useUiLocale } from "../../ui-locale.ts";
import { useViewportStore, ViewportScale } from "../viewport-store";

/**
 * 导出选择时盖在画板上的勾选目标：点击切换这张画板是否被选中，选中时画出选择框与对勾。
 * 放在画布一侧，因为它依赖画布的视口缩放；选择状态来自 `useExportPicker`。
 */
export function ExportArtboardPickTarget({ artboard, picker }: { artboard: PickableArtboard; picker: ExportPicker }) {
  useUiLocale();
  const viewport = useViewportStore();
  const session = picker.session;
  if (!session) return null;
  const isPicked = session.picked.has(artboard.file);
  return (
    <button
      type={"button"}
      data-mega-chrome={"export-pick"}
      data-artboard-pick={""}
      data-testid={"artboard-pick-" + artboard.file}
      aria-pressed={isPicked}
      aria-label={
        (exportSupportsMultipleArtboards(session.kind) ? uiMessage("canvas.picker.include") : uiMessage("canvas.picker.choose")) + exportArtboardTitle(artboard) + '"'
      }
      aria-disabled={session.busy || undefined}
      className={
        "group pointer-events-auto absolute inset-0 block border-0 bg-transparent p-0 outline-none " +
        (session.busy ? "cursor-default" : "cursor-pointer")
      }
      style={PickerRuntimeScriptTAppAccentConfig}
      onMouseDown={(event: { preventDefault(): void }) => event.preventDefault()}
      onClick={() => {
        session.busy || picker.pick([artboard.file], true);
      }}
    >
      {!isPicked && (<span
          aria-hidden={"true"}
          className={"absolute inset-0 bg-white/55"}
        />)}
      {isPicked && (<ViewportScale>
          {(scale: number) => (
            <SelectionRing
              frame={{
                x: 0,
                y: 0,
                w: artboard.w,
                h: artboard.h,
              }}
              scale={scale}
              grips={"none"}
            />
          )}
        </ViewportScale>)}
      <span
        ref={viewport.stamp}
        aria-hidden={"true"}
        className={"absolute left-0 top-0"}
        style={{
          transform: "scale(var(--mega-inv-scale))",
          transformOrigin: "left top",
        }}
      >
        <span
          data-testid={"artboard-pick-tick-" + artboard.file}
          className={
            "absolute left-3 top-3 flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-sm group-focus-visible:outline-hidden group-focus-visible:shadow-focus " +
            (isPicked
              ? "border-app-accent bg-app-accent text-app-accent-fg"
              : "border-border-strong bg-white text-transparent")
          }
        >
          <Icon
            name={"Check"}
            size={"sm"}
            className={isPicked ? undefined : "forced-colors:invisible"}
          />
        </span>
      </span>
    </button>
  );
}
