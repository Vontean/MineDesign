import { uiMessage } from "@minedesign/contracts/ui-messages";
import { SegmentedControl } from "@minedesign/cds/components/selection-points";
import { MenuMenuAssignValue as Menu, renderMenuItems } from "@minedesign/cds/menu/menu";
import { SessionStripPopover } from "../../editor/session-strip/popover";
import { ToolbarPrimitivesComponent } from "../../editor/toolbar/primitives";
import { artboardExportMenuItems } from "../../export/artboard-menu";
import { downloadsWithheldMessage } from "../../platform/host-downloads";
import { Fragment, useState } from "react";
import type { Artboard } from "../../contracts/canvas";
import type { FlowExportOptions } from "../../editor/capture/paper-and-scale";
import { useUiLocale } from "../../ui-locale";
import { type usePresentationDeviceChrome } from "./device-chrome-controls";
import type { DeviceExportFormat } from "./device-chrome-export";
import { Icon } from "@minedesign/cds/components/icon";
import { artboardNavigationGroupLabels } from "../navigation";

/** 全屏查看工具栏左侧：返回画布按钮与画板标题（工具栏折叠时不显示标题）。 */
export function FullscreenPlaybackHeading({
  file,
  artboards,
  toolbarCollapsed,
  commenting,
  onExit,
}: {
  file: string;
  artboards: readonly Pick<Artboard, "file" | "title">[];
  toolbarCollapsed: boolean;
  commenting: boolean;
  onExit(): void;
}) {
  const title = artboards.find((item) => item.file === file)?.title ??
    file.replace(/\.dc\.html$/, "");
  return (
    <Fragment>
      <ToolbarPrimitivesComponent
        icon="CaretLeft"
        label={uiMessage("canvas.designCanvas.backToCanvas")}
        shortcut={commenting ? undefined : "esc"}
        iconOnly={true}
        data-testid="mega-collapse"
        data-view-control=""
        onClick={onExit}
      />
      {!toolbarCollapsed && (
        <span data-testid="mega-expanded-name" className="tb-yields min-w-0 max-w-[40vw] truncate px-1 text-sm text-fg">
          {title}
        </span>
      )}
    </Fragment>
  );
}

/** 画布工具栏的“播放”菜单：按原型画板与其他画板分组，选中后打开该画板。 */
export function CanvasPlayMenu({
  groups: { prototypes, others },
  getTitle,
  onOpen,
  disabledTip,
}: {
  groups: { prototypes: readonly Pick<Artboard, "file">[]; others: readonly Pick<Artboard, "file">[] };
  getTitle(file: string): string;
  onOpen(file: string): void;
  disabledTip?: string;
}) {
  const renderItems = (artboards: readonly Pick<Artboard, "file">[]) => artboards.map(({ file }) => (
    <Menu.Item key={file} onClick={() => onOpen(file)}>{getTitle(file)}</Menu.Item>
  ));
  return (
    <span data-view-control="" className="contents">
      <SessionStripPopover
        icon="Play"
        label={uiMessage("canvas.designCanvas.play")}
        iconOnly={true}
        tip={uiMessage("canvas.designCanvas.playAnArtboard")}
        disabled={prototypes.length + others.length === 0}
        disabledTip={disabledTip}
        align="end"
        data-testid="dc-play"
      >
        {prototypes.length > 0 && (
          <Menu.Group>
            <Menu.GroupLabel>{artboardNavigationGroupLabels.prototypes}</Menu.GroupLabel>
            {renderItems(prototypes)}
          </Menu.Group>
        )}
        {prototypes.length > 0 && others.length > 0 && <Menu.Separator />}
        {others.length > 0 && (
          <Menu.Group>
            <Menu.GroupLabel>{artboardNavigationGroupLabels.others}</Menu.GroupLabel>
            {renderItems(others)}
          </Menu.Group>
        )}
      </SessionStripPopover>
    </span>
  );
}

export function FullscreenActiveDeviceLabel({ device }: { device: ReturnType<typeof usePresentationDeviceChrome> }) {
  useUiLocale();
  if (!device.layout) return null;
  return (
    <span
      data-testid="mdn-device-active-name"
      className="mdn-device-active-name truncate text-sm text-secondary"
    >
      {uiMessage(`canvas.deviceChrome.${device.settings.preset}`)}
    </span>
  );
}

/** 导出菜单用到的操作；缺 onExportArtboard 时菜单为空。 */
interface ArtboardExportActions {
  onExportArtboard(file: string, scale: number): void;
  onExportArtboardPdf(file: string): void;
  onExportArtboardHtmlZip(file: string): void;
  onExportAllArtboardsPdf(): void;
}

/** 全屏查看工具栏右侧：重新开始（仅原型画板）、导出、适配方式与说明面板开关。 */
export function FullscreenPlaybackControls({
  file,
  fit,
  artboards,
  exportRules,
  downloadsWithheld,
  exportActions,
  device,
  exportWithDevice,
  onFitChange,
  onRestart,
  panelOpen,
  onTogglePanel,
}: {
  file: string;
  fit: boolean;
  artboards: readonly Artboard[];
  exportRules: FlowExportOptions;
  downloadsWithheld: boolean;
  exportActions: ArtboardExportActions;
  device: ReturnType<typeof usePresentationDeviceChrome>;
  exportWithDevice(format: DeviceExportFormat): void;
  onFitChange(fit: boolean): void;
  onRestart(): void;
  panelOpen: boolean;
  onTogglePanel?(): void;
}) {
  useUiLocale();
  const [includeDevice, setIncludeDevice] = useState(false);
  const activeLayout = device.layout;
  const exportItems = artboardExportMenuItems(file, artboards, exportActions, undefined, exportRules);
  const options = activeLayout && includeDevice ? [
    ...[1, 2].map((scale) => ({
      label: uiMessage("canvas.deviceChrome.png", { scale }),
      description: `${activeLayout.totalWidth * scale} × ${activeLayout.totalHeight * scale} px`,
      onSelect: () => exportWithDevice({ kind: "png", scale }),
    })),
    { label: uiMessage("canvas.deviceChrome.pdf"), onSelect: () => exportWithDevice({ kind: "pdf" }) },
    ...exportItems.slice(3),
  ] : exportItems;
  // 只有原型画板有可重置的交互状态；静态画板不显示“重新开始”。
  const interactive = artboards.find((item) => item.file === file)?.is_interactive === true;
  return (
    <Fragment>
      {interactive && (
        <ToolbarPrimitivesComponent
          icon="ArrowCounterClockwise"
          label={uiMessage("canvas.designCanvas.restartPrototype")}
          iconOnly={true}
          data-testid="mega-restart"
          data-view-control=""
          onClick={onRestart}
        />
      )}
      <SessionStripPopover
        icon="Download"
        label={uiMessage("canvas.designCanvas.export")}
        iconOnly={true}
        tip={uiMessage("canvas.designCanvas.exportThisArtboard")}
        disabled={downloadsWithheld}
        disabledTip={downloadsWithheldMessage}
        align="end"
        data-testid="mega-export"
      >
        <Menu.Item
          checked={Boolean(activeLayout && includeDevice)}
          keepOpen={true}
          disabled={!activeLayout}
          onClick={() => setIncludeDevice(!includeDevice)}
        >{uiMessage("canvas.deviceChrome.export")}</Menu.Item>
        <Menu.Separator />
        {renderMenuItems(options)}
      </SessionStripPopover>
      <span data-testid="mega-fit" data-view-control="" className="inline-flex shrink-0">
        <SegmentedControl
          aria-label={uiMessage("canvas.designCanvas.artboardSize")}
          tooltipSide="bottom"
          segments={[
            {
              value: "fill",
              get label() { return uiMessage("canvas.designCanvas.fill"); },
              get tooltip() { return uiMessage("canvas.designCanvas.fillTheWindow"); },
            },
            {
              value: "fit",
              get label() { return uiMessage("canvas.designCanvas.fit"); },
              get tooltip() { return uiMessage("canvas.designCanvas.atItsOwnSizeScaled"); },
            },
          ]}
          value={fit ? "fit" : "fill"}
          onChange={(value: string) => onFitChange(value === "fit")}
        />
      </span>
      {onTogglePanel && (
        <ToolbarPrimitivesComponent
          glyph={<Icon name="SidebarRight" size="auto" className="max-[599px]:rotate-90" />}
          label={uiMessage("canvas.deviceChrome.panelLabel")}
          iconOnly={true}
          data-testid="mdn-presentation-panel-toggle"
          data-view-control=""
          tip={panelOpen ? uiMessage("canvas.deviceChrome.hidePanel") : uiMessage("canvas.deviceChrome.showPanel")}
          shortcut={"cmd+\\"}
          pressed={panelOpen}
          onClick={onTogglePanel}
        />
      )}
    </Fragment>
  );
}
