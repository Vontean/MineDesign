import { uiMessage } from "@minedesign/contracts/ui-messages";
import { useUiLocale } from "../ui-locale";
import { jsx_Gn } from "../assets/image-placement";
import type { DeviceChromeLayout } from "./device-chrome-layout";

const finishes = {
  graphite: { edge: "#55555b", body: "#29292f", base: "#414148", surface: "#232327", ink: "#e9e9ec", field: "#36363c" },
  silver: { edge: "#ececf1", body: "#a7a8af", base: "#c8c9d0", surface: "#e4e5eb", ink: "#34353a", field: "#f4f4f7" },
  mist: { edge: "#fafafe", body: "#cbcdd3", base: "#e4e5eb", surface: "#f0f1f5", ink: "#34353a", field: "#fff" },
};

function roundedRect(x: number, y: number, w: number, h: number, r: number) {
  return `M${x + r},${y}h${w - 2 * r}q${r},0 ${r},${r}v${h - 2 * r}q0,${r} ${-r},${r}h${2 * r - w}q${-r},0 ${-r},${-r}v${2 * r - h}q0,${-r} ${r},${-r}z`;
}

function WindowLights({ x, y }: { x: number; y: number }) {
  return (
    <jsx_Gn.Fragment>
      <circle cx={x} cy={y} r="5" fill="#fc625d" />
      <circle cx={x + 15} cy={y} r="5" fill="#fdbc40" />
      <circle cx={x + 30} cy={y} r="5" fill="#34c749" />
    </jsx_Gn.Fragment>
  );
}

export function DeviceChromeView({ layout, title, safeGuides }: {
  layout: DeviceChromeLayout;
  title: string;
  safeGuides: { top: string; bottom: string };
}) {
  useUiLocale();
  const { preset, w, h, left, top, totalWidth, totalHeight, radius, bezel, landscape, settings, safeTop, safeBottom } = layout;
  const finish = finishes[settings.finish ?? "graphite"];
  const screen = roundedRect(0, 0, w, h, radius);
  const bottom = totalHeight - h - top;
  const light = settings.status === "light";
  const ink = light ? "#fff" : "#151518";
  const systemBackground = light ? "#26262b" : "#f1f1f5";
  const hasSystemBar = settings.status !== "hidden";
  const isDuoInner = settings.preset === "duo-inner";
  const laptop = preset.kind === "laptop";
  const mac = laptop && preset.os === "macos";
  const hardware = laptop || preset.kind === "mobile";
  const lidRadius = radius + (laptop ? 8 : bezel);
  const maxTitle = Math.floor((w - 130) / 8);
  const shortTitle = title.length > maxTitle ? title.slice(0, maxTitle - 1) + "…" : title;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      data-testid="mdn-device-shell"
      data-preset={settings.preset}
      data-finish={settings.finish ?? "graphite"}
      aria-hidden="true"
      viewBox={`${-left} ${-top} ${totalWidth} ${totalHeight}`}
      width={totalWidth}
      height={totalHeight}
      className="pointer-events-none absolute z-20"
      style={{ left: -left, top: -top, maxWidth: "none" }}
      fontFamily="system-ui, sans-serif"
    >
      {hardware ? (
        <jsx_Gn.Fragment>
          {preset.kind === "mobile" && !landscape && !isDuoInner && (
            <g fill={finish.edge}>
              <rect x={-left} y={154} width={5} height={42} rx={2} />
              <rect x={-left} y={211} width={5} height={42} rx={2} />
              <rect x={w + left - 5} y={183} width={5} height={62} rx={2} />
            </g>
          )}
          <path fill={finish.body} stroke={finish.edge} strokeWidth={1}
            d={roundedRect(-bezel, -top + 1, w + 2 * bezel, h + top - 1 + bezel, lidRadius) + screen} fillRule="evenodd" />
          <path fill="#111115" d={roundedRect(-bezel + 3, -top + 4, w + 2 * bezel - 6, h + top + bezel - 7, lidRadius - 3) + screen} fillRule="evenodd" />
          {laptop ? (
            <jsx_Gn.Fragment>
              <path d={`M${-left},${h + bezel - 3}H${w + left}v4q-8,${bottom - bezel - 2} -64,${bottom - bezel - 2}H${64 - left}q-56,0 -64,${2 + bezel - bottom}z`} fill={finish.base} />
              <path d={`M${-left},${h + bezel - 3}H${w + left}`} stroke={finish.edge} strokeWidth="3" />
              <path d={`M${w / 2 - 66},${h + bezel - 3}h132l-8,6h-116z`} fill={finish.ink} opacity=".55" />
              {!mac && <circle cx={w / 2} cy={-12} r={3.4} fill="#393941" />}
              {hasSystemBar && (mac ? (
                <g data-device-system-bar="" fill={ink} fontSize="13">
                  <rect width={w} height="24" rx={radius} fill={systemBackground} />
                  <path d={`M0,12h${w}v12H0z`} fill={systemBackground} />
                  <circle cx="19" cy="12" r="4" />
                  <text x="33" y="16" fontWeight="650">{shortTitle.slice(0, 26)}</text>
                  <text x="235" y="16">{uiMessage("canvas.deviceChrome.mockFile")}</text><text x="275" y="16">{uiMessage("canvas.deviceChrome.mockEdit")}</text>
                  <text x={w - 16} y="16" textAnchor="end">9:41</text>
                </g>
              ) : (
                <g data-device-system-bar="" fill={ink} fontSize="13">
                  <rect y={h - 36} width={w} height={36} rx={radius} fill={systemBackground} />
                  {[-1, 1].map((x) => [-1, 1].map((y) =>
                    <rect key={`${x},${y}`} x={w / 2 + x * 4 - 3} y={h - 18 + y * 4 - 3} width={6} height={6} fill="#298bf3" />))}
                  <rect x={w / 2 + 19} y={h - 23} width="14" height="11" rx="2" fill="#f8be51" />
                  <circle cx={w / 2 + 48} cy={h - 18} r="6" fill="#40a98d" />
                  <text x={w - 16} y={h - 13} textAnchor="end">9:41</text>
                </g>
              ))}
              {mac && <g><rect x={w / 2 - 66} y={-12} width="132" height="36" rx="9" fill="#111115" /><circle cx={w / 2} cy="7" r="3" fill="#282c38" /></g>}
            </jsx_Gn.Fragment>
          ) : (
            <jsx_Gn.Fragment>
              {hasSystemBar && (
                <g data-device-system-bar="" fill={ink}>
                  <text x={landscape && preset.island ? 41 : 26}
                    y={landscape || !preset.island ? 16 : 33}
                    fontSize={landscape || !preset.island ? 12 : 16} fontWeight="650">9:41</text>
                  <g transform={`translate(${w - 83} ${landscape || !preset.island ? 6 : 21})`}>
                    <path d="M0 10h3V7H0zm5 0h3V5H5zm5 0h3V3h-3zm5 0h3V1h-3z" />
                    <path d="M24 4q7-5 14 0m-11 3q4-3 8 0m-5 3q1-1 2 0" stroke={ink} fill="none" strokeWidth="1.5" strokeLinecap="round" />
                    <rect x="44" width="20" height="10" rx="2.3" fill="none" stroke={ink} />
                    <rect x="46" y="2" width="16" height="6" rx="1" /><rect x="65" y="3" width="1.5" height="4" rx=".7" />
                  </g>
                </g>
              )}
              {preset.island && (landscape
                ? <rect x="9" y={h / 2 - 48} width="25" height="96" rx="12.5" fill="#101013" />
                : <rect x={w / 2 - 61} y="11" width="122" height="34" rx="17" fill="#101013" />)}
              <rect x={w / 2 - 65} y={h - (landscape ? 10 : 12)} width="130" height="5" rx="2.5" fill={ink} opacity=".8" />
              {settings.safeGuides && (
                <g data-device-guides="" fill="#3a83f7" fontSize="11">
                  <path d={`M0,${safeTop}H${w}M0,${h - safeBottom}H${w}`} stroke="#3a83f7" strokeDasharray="5 4" />
                  {!landscape && <text x={w / 2} y={safeTop - 2} textAnchor="middle">{safeGuides.top}</text>}
                  <text x={w - 20} y={h - safeBottom + 12} textAnchor="end">{safeGuides.bottom}</text>
                </g>
              )}
            </jsx_Gn.Fragment>
          )}
        </jsx_Gn.Fragment>
      ) : (
        <g fill={finish.ink}>
          <path d={roundedRect(-1, -top, w + 2, h + top + 1, radius) + screen} fill={finish.surface} stroke={finish.edge} fillRule="evenodd" />
          {preset.kind === "web" ? (
            <jsx_Gn.Fragment>
              <WindowLights x={16} y={-19} />
              <rect x={w * .2} y={-31} width={w * .6} height={24} rx="6" fill={finish.field} />
              <path d={`M${w * .2 + 16},-23v-2a3,3 0 0 1 6,0v2 m-8,0h10v8h-10z`} stroke={finish.ink} strokeWidth="1.2" fill="none" opacity=".65" />
              <text x={w / 2} y="-15" fontSize="12" textAnchor="middle">{uiMessage("canvas.deviceChrome.address")}</text>
            </jsx_Gn.Fragment>
          ) : (
            <jsx_Gn.Fragment>
              {preset.os === "macos" ? <WindowLights x={16} y={-16} /> : (
                <path d={`M${w - 86},-16h9m22,-4h9v9h-9zm27,0l9,9m0,-9l-9,9`} stroke={finish.ink} strokeWidth="1.2" fill="none" />
              )}
              <text x={preset.os === "macos" ? w / 2 : 12} y="-11" fontSize="13" textAnchor={preset.os === "macos" ? "middle" : "start"}>{shortTitle}</text>
            </jsx_Gn.Fragment>
          )}
        </g>
      )}
    </svg>
  );
}
