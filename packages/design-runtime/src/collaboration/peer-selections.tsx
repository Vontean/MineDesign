import { useUiLocale } from '../ui-locale.ts';
/** Restored application module; prepare first, initialize in original order. */
import { SelectionRing } from "@minedesign/cds/components/selection-ring";
import { peerCollaboratorIndex, reactForUsePeerSelectionGroups } from "./peer-cursors";
import { load_react_jsx_runtime } from "../dependencies";
import { toModuleNamespace, type ModuleNamespace } from "../module-helpers";
import { roomPeersStore } from "../platform/file-content";
import type { ReactNode } from "react";

/** 房间成员（文件内容层维护的 peer 记录）。 */
type RoomPeer = ReturnType<typeof roomPeersStore.getSnapshot>[number];
/** 单个协作者选中的元素路径与各列表路径。 */
export interface PeerSelectionGroup {
  peer: string;
  collaborator: number;
  selected: string[];
  lists: Record<string, string[]>;
}
/** 一条协作选区矩形。 */
interface PeerSelectionRing {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  collaborator?: number;
  rotation?: number;
}

var jsxCollaborationPeerSelections: ModuleNamespace<typeof import("react/jsx-runtime")>;
const CollaborationPeerSelectionsConstant: number = 20;
const CollaborationPeerSelectionsLimit: number = 256;
function normalizePeerSelectionPaths(paths?: unknown): string[] {
  if (!Array.isArray(paths)) return [];
  let validPaths: string[] = paths.filter(
    (items: unknown): items is string =>
      typeof items == "string" &&
      items.length <= CollaborationPeerSelectionsLimit,
  );
  return validPaths
    .filter(
      (path: string, index: number): boolean =>
        validPaths.lastIndexOf(path) === index,
    )
    .slice(-CollaborationPeerSelectionsConstant);
}
function getPeerSelectionGroups(
  peers: readonly RoomPeer[],
  scopeFilter: Record<string, unknown>,
  listKeys: string[] = [],
): PeerSelectionGroup[] {
  let items: PeerSelectionGroup[] = [];
  for (let peer of peers) {
    if (peer.sameTab) continue;
    let presenceContext: unknown = peer.presence.context;
    if (
      typeof presenceContext != "object" ||
      presenceContext === null ||
      Array.isArray(presenceContext)
    )
      continue;
    // presence.context 由协作端写入，字段在下面逐个校验。
    let peerContext: Record<string, unknown> = presenceContext as Record<string, unknown>;
    if (
      Object.keys(scopeFilter).some(
        (key: string): boolean => peerContext[key] !== scopeFilter[key],
      )
    )
      continue;
    let selectedPaths: string[] = normalizePeerSelectionPaths(peerContext.selected),
      state: Record<string, string[]> = {},
      hasSelection: boolean = selectedPaths.length > 0;
    for (let listKey of listKeys) {
      let listPaths: string[] = normalizePeerSelectionPaths(peerContext[listKey]);
      state[listKey] = listPaths;
      listPaths.length > 0 && (hasSelection = true);
    }
    if (!hasSelection) continue;
    let who: unknown = peer.presence.who,
      // presence.who 由协作端写入，字段在下面逐个校验。
      whoInfo: Record<string, unknown> = typeof who == "object" && who !== null ? who as Record<string, unknown> : {};
    items.push({
      peer: peer.peer,
      collaborator: peerCollaboratorIndex(whoInfo.c, peer.peer),
      selected: selectedPaths,
      lists: state,
    });
  }
  return items;
}
function usePeerSelectionGroups(scopeFilter: Record<string, unknown>, listKeys?: string[]): PeerSelectionGroup[] {
  let peers = (0,
  reactForUsePeerSelectionGroups.useSyncExternalStore)(
    roomPeersStore.subscribe,
    roomPeersStore.getSnapshot,
    roomPeersStore.getSnapshot,
  );
  return getPeerSelectionGroups(peers, scopeFilter, listKeys);
}
function PeerSelectionRings({
  rings: rings,
  scale: scale,
}: {
  rings: readonly PeerSelectionRing[];
  scale: number;
}): ReactNode {
  useUiLocale();
  let ringScale: number = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return (
    <div
      aria-hidden={"true"}
      data-peer-selections={""}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
      }}
    >
      {rings.map(
        (ring: PeerSelectionRing): ReactNode =>
          (() => {
            const _Component = SelectionRing;
            const _props = {
              "data-peer-ring": "",
              frame: {
                x: ring.x,
                y: ring.y,
                w: ring.w,
                h: ring.h,
              },
              scale: ringScale,
              rotation: ring.rotation,
              collaborator: ring.collaborator,
            } as const;
            const _key = ring.key;
            return <_Component key={_key} {..._props} />;
          })(),
      )}
    </div>
  );
}
export {
  CollaborationPeerSelectionsConstant,
  CollaborationPeerSelectionsLimit,
  getPeerSelectionGroups,
  jsxCollaborationPeerSelections,
  normalizePeerSelectionPaths,
  PeerSelectionRings,
  usePeerSelectionGroups,
};
// 保留 install（spec 例外 ① 懒加载：经 load_react_jsx_runtime 取得 React 运行时命名空间，须在启动注入 React 后执行）
export function installCollaborationPeerSelections(): () => void {
  return () => {
    jsxCollaborationPeerSelections = toModuleNamespace(
      load_react_jsx_runtime(),
      1,
    );
  };
}
