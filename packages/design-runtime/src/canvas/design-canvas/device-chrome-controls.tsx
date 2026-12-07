import { devicePresetSchema, devicePresets, type DeviceChromeSettings, type DevicePreset } from "@minedesign/contracts/device-chrome";
import { uiMessage } from "@minedesign/contracts/ui-messages";
import { Button } from "@minedesign/cds/button/button";
import { Icon } from "@minedesign/cds/components/icon";
import { SegmentedControl } from "@minedesign/cds/components/selection-points";
import { Switch } from "@minedesign/cds/components/switch";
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
  ] = React.useState<{ file: string; settings: DeviceChromeSettings } | null>(null);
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

export type PresentationDevice = ReturnType<typeof usePresentationDeviceChrome>;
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

export function DeviceChromePanel({ device }: { device: PresentationDevice }) {
  useUiLocale();
  const { enabled, settings, project, override, editable, changeSettings, inherit } = device;
  const [scopeChoice, setScope]: [DeviceChromeScope | null, (value: DeviceChromeScope | null) => void] = React.useState<DeviceChromeScope | null>(null);
  const effectiveScope: DeviceChromeScope = override ? "board" : "project";
  const scope: DeviceChromeScope = scopeChoice ?? effectiveScope;
  const selected = !editable ? settings : scope === "project" ? project : override ?? project;
  const selectedPreset = devicePresets[selected.preset];
  const show = uiMessage("canvas.deviceChrome.show");
  const set = (patch: Partial<DeviceChromeSettings>) => changeSettings(scope, patch);
  const orientation: "portrait" | "landscape" = selected.orientation === "landscape" ? "landscape" : "portrait";
  const statusLabel = selectedPreset.kind === "laptop"
    ? selectedPreset.os === "macos" ? "menuBar" : "taskbar"
    : "status";

  return (
    <div className="mdn-device-panel" data-testid="mdn-device-panel">
      <div className="mdn-device-switch-row">
        <span className="text-sm font-medium text-fg">{show}</span>
        <Switch aria-label={show} checked={enabled} onCheckedChange={device.toggle} />
      </div>

      {enabled && (
        <>
      {selectedPreset.kind === "mobile" && (
        <div className="mdn-device-field">
          <span className="mdn-device-label">{uiMessage("canvas.deviceChrome.orientation")}</span>
          <SegmentedControl
            fullWidth
            aria-label={uiMessage("canvas.deviceChrome.orientation")}
            segments={[
              { value: "portrait", icon: "OrientationPortrait", label: uiMessage("canvas.deviceChrome.portrait") },
              { value: "landscape", icon: "OrientationLandscape", label: uiMessage("canvas.deviceChrome.landscape") },
            ]}
            value={orientation}
            onChange={(value: "portrait" | "landscape") => set({ orientation: value })}
          />
        </div>
      )}

      <div role="group" aria-label={uiMessage("canvas.deviceChrome.preset")} className="mdn-device-groups">
        {categories.map((category) => {
          const entries = presets.filter((id) => categoryOf(id) === category);
          return (
            <div key={category} className="mdn-device-group">
              <div className="mdn-device-group-subtitle">{uiMessage(`canvas.deviceChrome.${category}`)}</div>
              <div className="mdn-device-group-list">
                {entries.map((id) => {
                  const preset = devicePresets[id];
                  const active = id === selected.preset;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`mdn-device-preset-${id}`}
                      className="mdn-device-preset"
                      onClick={() => set({ preset: id })}
                    >
                      <span className="mdn-device-preset-name">
                        <span className="mdn-device-preset-check" aria-hidden="true">
                          {active ? <Icon name="Check" size="xs" /> : null}
                        </span>
                        <span className="truncate">{uiMessage(`canvas.deviceChrome.${id}`)}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-xs text-secondary">
                        {preset.kind === "web" ? preset.w : `${preset.w} × ${preset.h}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mdn-device-section">
        <div className="mdn-device-field">
          <span className="mdn-device-label">{uiMessage("canvas.deviceChrome.finish")}</span>
          <SegmentedControl
            fullWidth
            aria-label={uiMessage("canvas.deviceChrome.finish")}
            segments={finishes.map((item) => ({ value: item, label: uiMessage(`canvas.deviceChrome.${item}`) }))}
            value={selected.finish ?? "graphite"}
            onChange={(value: typeof finishes[number]) => set({ finish: value })}
          />
        </div>

        {(selectedPreset.kind === "mobile" || selectedPreset.kind === "laptop") && (
          <div className="mdn-device-field">
            <span className="mdn-device-label">{uiMessage(`canvas.deviceChrome.${statusLabel}`)}</span>
            <SegmentedControl
              fullWidth
              aria-label={uiMessage(`canvas.deviceChrome.${statusLabel}`)}
              segments={tones.map((item) => ({ value: item, label: uiMessage(`canvas.deviceChrome.${item}`) }))}
              value={selected.status ?? "dark"}
              onChange={(value: typeof tones[number]) => set({ status: value })}
            />
            {selectedPreset.kind === "mobile" && (
              <label className="mdn-device-checkbox">
                <input
                  type="checkbox"
                  checked={selected.safeGuides ?? false}
                  onChange={(event: { currentTarget: HTMLInputElement }) => set({ safeGuides: event.currentTarget.checked })}
                />
                {uiMessage("canvas.deviceChrome.guides")}
              </label>
            )}
          </div>
        )}
      </div>

      {editable && (
        <div className="mdn-device-section">
          <div className="mdn-device-field">
            <span className="mdn-device-label">{uiMessage("canvas.deviceChrome.scope")}</span>
            <SegmentedControl
              fullWidth
              aria-label={uiMessage("canvas.deviceChrome.scope")}
              segments={[
                { value: "project", label: uiMessage("canvas.deviceChrome.project") },
                { value: "board", label: uiMessage("canvas.deviceChrome.board") },
              ]}
              value={scope}
              onChange={(value: DeviceChromeScope) => setScope(value)}
            />
          </div>
          {scope === "board" && override && (
            <Button variant="ghost" onClick={inherit}>{uiMessage("canvas.deviceChrome.inherit")}</Button>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
