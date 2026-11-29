import { devicePresetSchema, devicePresets, type DeviceChromeSettings, type DevicePreset } from "@minedesign/contracts/device-chrome";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { Button } from "../../cds/button/button";
import { SegmentedControl } from "../../cds/components/selection-points";
import { Switch } from "../../cds/components/switch";
import { PopoverPopup, PopoverRoot, PopoverTrigger } from "../../cds/popover/popover";
import { reactChromeTheme as React } from "../../editor/chrome/theme";
import { useUiLocale } from "../../ui-locale";
import { defaultDeviceChrome, deviceChromePreferenceKey, getDeviceChromeLayout } from "../device-chrome-layout";
import type { CanvasManifest } from "../manifest-history";

function presentationStorage(): Storage {
  try {
    // 托管编辑器的 storage shim 按作品隔离，全局开关使用外壳的偏好空间。
    return window.parent.localStorage;
  } catch {
    return window.localStorage;
  }
}

export type DeviceChromeScope = "project" | "board";

export function usePresentationDeviceChrome({
  file, manifest, currentManifest, editable, persist,
}: {
  file: string | null;
  manifest: CanvasManifest;
  currentManifest: { current: CanvasManifest };
  editable: boolean;
  persist: (manifest: CanvasManifest) => void;
}) {
  const [enabled, setEnabled] = React.useState(() => {
    try { return presentationStorage().getItem(deviceChromePreferenceKey) === "true"; } catch { return false; }
  });
  React.useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === deviceChromePreferenceKey || event.key === null) setEnabled(event.newValue === "true");
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const [temporary, setTemporary]: [
    { file: string; settings: DeviceChromeSettings } | null,
    (next: { file: string; settings: DeviceChromeSettings }) => void,
  ] = React.useState(null);
  const board = manifest.artboards.find((item) => item.file === file);
  const project = manifest.deviceChrome ?? defaultDeviceChrome;
  const override = board?.deviceChrome;
  const settings = (file && temporary?.file === file ? temporary.settings : undefined) ?? override ?? project;
  const layout = React.useMemo(
    () => file && board && enabled && !board.frameless ? getDeviceChromeLayout(settings) : null,
    [file, enabled, board?.frameless, Boolean(board), settings],
  );

  function changeSettings(scope: DeviceChromeScope, patch: Partial<DeviceChromeSettings>) {
    if (!file) return;
    if (!editable) {
      setTemporary({ file, settings: { ...settings, ...patch } });
      return;
    }
    const current = currentManifest.current;
    if (scope === "project") {
      persist({ ...current, deviceChrome: { ...(current.deviceChrome ?? defaultDeviceChrome), ...patch } });
    } else {
      persist({
        ...current,
        artboards: current.artboards.map((item) => item.file === file
          ? { ...item, deviceChrome: { ...(item.deviceChrome ?? current.deviceChrome ?? defaultDeviceChrome), ...patch } }
          : item),
      });
    }
  }

  function inherit() {
    if (!editable || !file) return;
    const current = currentManifest.current;
    persist({
      ...current,
      artboards: current.artboards.map((item) => {
        if (item.file !== file || !item.deviceChrome) return item;
        const { deviceChrome: _override, ...inherited } = item;
        return inherited;
      }),
    });
  }

  return {
    enabled, settings, layout, project, override, editable, changeSettings, inherit,
    toggle(value: boolean) {
      setEnabled(value);
      try { presentationStorage().setItem(deviceChromePreferenceKey, String(value)); } catch {}
    },
  };
}

type PresentationDevice = ReturnType<typeof usePresentationDeviceChrome>;
const categories = ["app", "web", "desktop"] as const;
type Category = typeof categories[number];
const finishes = ["graphite", "silver", "mist"] as const;
const tones = ["dark", "light", "hidden"] as const;

function categoryOf(preset: DevicePreset): Category {
  switch (devicePresets[preset].kind) {
    case "mobile": return "app";
    case "web": return "web";
    default: return "desktop";
  }
}
const presets = devicePresetSchema.options;

export function DeviceChromeControls({ device }: { device: PresentationDevice }) {
  useUiLocale();
  const { enabled, settings, layout, project, override, editable, changeSettings, inherit } = device;
  const [scopeChoice, setScope]: [DeviceChromeScope | null, (value: DeviceChromeScope | null) => void] = React.useState(null);
  const [categoryChoice, setCategory]: [Category | null, (value: Category | null) => void] = React.useState(null);
  const effectiveScope: DeviceChromeScope = override ? "board" : "project";
  const scope: DeviceChromeScope = scopeChoice ?? effectiveScope;
  const selected = !editable ? settings : scope === "project" ? project : override ?? project;
  const category: Category = categoryChoice ?? categoryOf(selected.preset);
  const entries = presets.filter((id) => categoryOf(id) === category);
  const selectedPreset = devicePresets[selected.preset];
  const title = uiMessage("canvas.deviceChrome.title");
  const show = uiMessage("canvas.deviceChrome.show");
  const set = (patch: Partial<DeviceChromeSettings>) => changeSettings(scope, patch);
  const rotate = () => changeSettings(effectiveScope, { orientation: layout?.landscape ? "portrait" : "landscape" });
  const isDuo = settings.preset === "duo-outer" || settings.preset === "duo-inner";
  const statusLabel = selectedPreset.kind === "laptop"
    ? selectedPreset.os === "macos" ? "menuBar" : "taskbar"
    : "status";

  return (
    <>
      {layout && (
        <span className="inline-flex shrink-0 items-center gap-1" data-view-control="">
          <output className="mdn-device-size tabular-nums text-xs text-secondary">{layout.w} × {layout.h}</output>
          {isDuo && <SegmentedControl
            aria-label={uiMessage("canvas.deviceChrome.duo")}
            segments={[
              { value: "duo-outer", label: uiMessage("canvas.deviceChrome.outer") },
              { value: "duo-inner", label: uiMessage("canvas.deviceChrome.inner") },
            ]}
            value={settings.preset}
            onChange={(value: string) => {
              if (value === "duo-outer" || value === "duo-inner") changeSettings(effectiveScope, { preset: value });
            }}
          />}
          {layout.preset.kind === "mobile" && <Button variant="ghost" iconOnly icon="ArrowClockwise"
            aria-label={uiMessage("canvas.deviceChrome.rotate")} title={uiMessage("canvas.deviceChrome.rotate")}
            onClick={rotate} data-testid="mdn-device-rotate" />}
        </span>
      )}
      <PopoverRoot onOpenChange={(open: boolean) => {
        if (!open) {
          setScope(null);
          setCategory(null);
        }
      }}>
        <span data-view-control="" className="inline-flex shrink-0">
          <PopoverTrigger render={<Button
            variant="ghost" pressed={enabled} icon="Laptop" aria-label={title} title={title}
            data-testid="mdn-device-appearance"
          >
            <span className="mdn-device-title">{layout ? uiMessage(`canvas.deviceChrome.${settings.preset}`) : title}</span>
          </Button>} />
        </span>
        <PopoverPopup side="bottom" align="end" aria-label={title} padding="sm" className="mdn-device-popup">
          <div className="flex flex-col gap-3 p-1">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">{show}</span>
              <Switch aria-label={show} checked={enabled} onCheckedChange={device.toggle} />
            </div>
            <SegmentedControl aria-label={uiMessage("canvas.deviceChrome.category")}
              segments={categories.map((item) => ({ value: item, label: uiMessage(`canvas.deviceChrome.${item}`) }))}
              value={category} onChange={(value: Category) => setCategory(value)} />
            <div role="group" aria-label={uiMessage("canvas.deviceChrome.preset")} className="flex flex-col gap-0.5">
              {entries.map((id) => {
                const preset = devicePresets[id];
                return (
                  <button key={id} type="button" aria-pressed={id === selected.preset} data-testid={`mdn-device-preset-${id}`}
                    className="mdn-device-preset"
                    onClick={() => set({ preset: id })}>
                    <span>{uiMessage(`canvas.deviceChrome.${id}`)}</span>
                    <span className="shrink-0 tabular-nums text-xs text-secondary">{preset.kind === "web" ? preset.w : `${preset.w} × ${preset.h}`}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-secondary">{uiMessage("canvas.deviceChrome.finish")}</span>
              <SegmentedControl aria-label={uiMessage("canvas.deviceChrome.finish")}
                segments={finishes.map((item) => ({ value: item, label: uiMessage(`canvas.deviceChrome.${item}`) }))}
                value={selected.finish ?? "graphite"} onChange={(value: typeof finishes[number]) => set({ finish: value })} />
            </div>
            {(selectedPreset.kind === "mobile" || selectedPreset.kind === "laptop") && (
              <div className="flex flex-col gap-1">
                <span className="text-xs text-secondary">{uiMessage(`canvas.deviceChrome.${statusLabel}`)}</span>
                <SegmentedControl aria-label={uiMessage(`canvas.deviceChrome.${statusLabel}`)}
                  segments={tones.map((item) => ({ value: item, label: uiMessage(`canvas.deviceChrome.${item}`) }))}
                  value={selected.status ?? "dark"} onChange={(value: typeof tones[number]) => set({ status: value })} />
                {selectedPreset.kind === "mobile" && <label className="flex items-center gap-2 py-1 text-sm">
                  <input type="checkbox" checked={selected.safeGuides ?? false}
                    onChange={(event: { currentTarget: HTMLInputElement }) => set({ safeGuides: event.currentTarget.checked })} />
                  {uiMessage("canvas.deviceChrome.guides")}
                </label>}
              </div>
            )}
            {editable && (
              <div className="flex flex-col gap-1 border-t border-(--cds-border) pt-2">
                <span className="text-xs text-secondary">{uiMessage("canvas.deviceChrome.scope")}</span>
                <SegmentedControl aria-label={uiMessage("canvas.deviceChrome.scope")}
                  segments={[
                    { value: "project", label: uiMessage("canvas.deviceChrome.project") },
                    { value: "board", label: uiMessage("canvas.deviceChrome.board") },
                  ]}
                  value={scope} onChange={(value: DeviceChromeScope) => {
                    setCategory(null);
                    setScope(value);
                  }} />
                {scope === "board" && override && <Button variant="ghost" onClick={inherit}>{uiMessage("canvas.deviceChrome.inherit")}</Button>}
              </div>
            )}
          </div>
        </PopoverPopup>
      </PopoverRoot>
    </>
  );
}
