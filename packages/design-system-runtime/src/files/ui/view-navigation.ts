import type * as React from "react";
import type { ApplicationView, SearchEntry } from "../../contracts/application";
import { extractMarkdownHeadings, slugifyMarkdownHeading } from "../../editor/markdown-parser";
import { reactArtifactRoot } from "../../ui/disclosure";

/** 回到主页面后要做的跳转：恢复滚动位置、定位到章节，或展开某条搜索结果。 */
export type PendingMainJump =
  | { type: "scrollTop"; top: number; section: string }
  | { type: "section"; section: string; hash?: string }
  | { type: "reveal"; entry: SearchEntry };

/** 当前显示的视图：主页面、某篇文档，或组件走查（概览或某个组件）。离开时记下返回的章节与滚动位置。 */
export type ActiveDesignSystemView =
  | { kind: "main" }
  | {
      kind: "doc";
      path: string;
      returnSection: string;
      returnScrollTop: number;
    }
  | {
      kind: "components";
      selected: string | null;
      returnSection: string;
      returnScrollTop: number;
    };
/** 返回栈里的一条记录：回到哪个视图，以及当时的滚动位置。 */
export type DesignSystemHistoryEntry =
  | { kind: "main"; section: string; scrollTop: number }
  | { kind: "doc"; path: string; scrollTop: number }
  | { kind: "components"; selected: string | null; scrollTop: number }
  | { kind: "files"; filePath?: string };

/**
 * 主页面、文档与组件走查之间的视图切换，以及返回栈。
 * 切换与返回只改变视图状态；回到主页面时要做的跳转放在 pendingMainJumpRef，由页面滚动逻辑接手。
 * @param view 当前作品的文档与组件列表；视图指向的文档或组件消失时自动回到主页面
 * @param scrollerRef 主滚动容器，用于记录与恢复滚动位置
 * @param currentSectionRef 主页面当前所在章节，进入文档或组件前记入返回栈
 */
export function useViewNavigation(
  view: Pick<ApplicationView, "docs" | "components">,
  scrollerRef: { readonly current: HTMLElement | null },
  currentSectionRef: { readonly current: string },
) {
  let [activeView, setActiveView] = (
      reactArtifactRoot as typeof React
    ).useState<ActiveDesignSystemView>({ kind: "main" }),
    activeViewRef = reactArtifactRoot.useRef(activeView);
  activeViewRef.current = activeView;
  let [activeHeadingId, setActiveHeadingId] = (
      reactArtifactRoot as typeof React
    ).useState<string | null>(null),
    pinnedHeadingIdRef = reactArtifactRoot.useRef<string | null>(null),
    scrollSpyIgnoreUntilRef = reactArtifactRoot.useRef<number>(0),
    pendingDocHashRef = reactArtifactRoot.useRef<string | null>(null),
    pendingMainJumpRef = reactArtifactRoot.useRef<PendingMainJump | null>(null),
    activeDoc = reactArtifactRoot.useMemo(
      () =>
        activeView.kind === "doc"
          ? (view.docs.find((docItem) => docItem.path === activeView.path) ?? null)
          : null,
      [activeView, view.docs],
    ),
    activeDocHeadings = reactArtifactRoot.useMemo(
      () =>
        activeDoc !== null
          ? extractMarkdownHeadings(activeDoc.markdown, "ds-doc-h")
          : [],
      [activeDoc],
    ),
    activeComponent = reactArtifactRoot.useMemo(
      () =>
        activeView.kind === "components" && activeView.selected !== null
          ? (view.components.find((item) => item.name === activeView.selected) ?? null)
          : null,
      [activeView, view.components],
    );
  reactArtifactRoot.useEffect(() => {
    if (activeView.kind === "doc" && activeDoc === null) {
      setActiveView({ kind: "main" });
      setActiveHeadingId(null);
    }
  }, [activeView.kind, activeDoc]);
  reactArtifactRoot.useEffect(() => {
    if (activeView.kind !== "components") {
      return;
    }
    if (view.components.length === 0) {
      setActiveView({ kind: "main" });
      setActiveHeadingId(null);
      return;
    }
    if (activeView.selected !== null && activeComponent === null) {
      setActiveView((previous) =>
        previous.kind === "components" ? { ...previous, selected: null } : previous,
      );
    }
  }, [activeView.kind, activeView, activeComponent, view.components.length]);
  let navHistoryRef = reactArtifactRoot.useRef<DesignSystemHistoryEntry[]>([]),
    showFilesRef = reactArtifactRoot.useRef<((path?: string) => void) | null>(
      null,
    ),
    pushCurrentHistory = (origin?: DesignSystemHistoryEntry): void => {
      if (origin !== undefined) {
        navHistoryRef.current.push(origin);
        return;
      }
      const current = activeViewRef.current;
      const scrollTop = scrollerRef.current?.scrollTop ?? 0;
      if (current.kind === "doc") {
        navHistoryRef.current.push({
          kind: "doc",
          path: current.path,
          scrollTop,
        });
      } else if (current.kind === "components") {
        navHistoryRef.current.push({
          kind: "components",
          selected: current.selected,
          scrollTop,
        });
      } else {
        navHistoryRef.current.push({
          kind: "main",
          section: currentSectionRef.current,
          scrollTop,
        });
      }
    },
    openDoc = (
      path: string,
      hash?: string,
      origin?: DesignSystemHistoryEntry,
    ): void => {
      const current = activeViewRef.current;
      if (origin === undefined && current.kind === "doc" && current.path === path) {
        pendingDocHashRef.current = hash ?? null;
        return;
      }
      if (origin !== undefined || current.kind !== "doc") {
        pushCurrentHistory(origin);
      }
      pendingDocHashRef.current = hash ?? null;
      setActiveView((previous: ActiveDesignSystemView) => {
        if (previous.kind === "doc") {
          return { ...previous, path };
        }
        return {
          kind: "doc",
          path,
          returnSection:
            previous.kind === "components" ? previous.returnSection : currentSectionRef.current,
          returnScrollTop:
            previous.kind === "components"
              ? previous.returnScrollTop
              : (scrollerRef.current?.scrollTop ?? 0),
        };
      });
    },
    goBack = (): void => {
      const previous = navHistoryRef.current.pop();
      if (previous !== undefined) {
        setActiveHeadingId(null);
        if (previous.kind === "files") {
          setActiveView({ kind: "main" });
          showFilesRef.current?.(previous.filePath);
          return;
        }
        if (previous.kind === "doc") {
          setActiveView((current: ActiveDesignSystemView) => ({
            kind: "doc",
            path: previous.path,
            returnSection:
              current.kind === "main" ? currentSectionRef.current : current.returnSection,
            returnScrollTop:
              current.kind === "main" ? (scrollerRef.current?.scrollTop ?? 0) : current.returnScrollTop,
          }));
          return;
        }
        if (previous.kind === "components") {
          setActiveView((current: ActiveDesignSystemView) => ({
            kind: "components",
            selected: previous.selected,
            returnSection:
              current.kind === "main" ? currentSectionRef.current : current.returnSection,
            returnScrollTop:
              current.kind === "main" ? (scrollerRef.current?.scrollTop ?? 0) : current.returnScrollTop,
          }));
          return;
        }
        pendingMainJumpRef.current = {
          type: "scrollTop",
          top: previous.scrollTop,
          section: previous.section,
        };
        setActiveView({ kind: "main" });
        return;
      }
      const current = activeViewRef.current;
      if (current.kind === "doc") {
        pendingMainJumpRef.current = {
          type: "scrollTop",
          top: current.returnScrollTop,
          section: current.returnSection,
        };
        setActiveView({ kind: "main" });
        setActiveHeadingId(null);
      } else if (current.kind === "components") {
        pendingMainJumpRef.current =
          current.returnScrollTop >= 0
            ? {
                type: "scrollTop",
                top: current.returnScrollTop,
                section: "components",
              }
            : {
                type: "section",
                section: "components",
              };
        setActiveView({ kind: "main" });
        setActiveHeadingId(null);
      }
    },
    backFromDoc = goBack,
    openComponentsView = (
      selected: string | null,
      origin?: DesignSystemHistoryEntry,
    ): void => {
      const current = activeViewRef.current;
      if (
        origin === undefined &&
        current.kind === "components" &&
        current.selected === selected
      ) {
        return;
      }
      if (origin !== undefined || current.kind !== "components") {
        pushCurrentHistory(origin);
      }
      setActiveHeadingId(null);
      setActiveView((previous: ActiveDesignSystemView) => {
        if (previous.kind === "components") {
          return { ...previous, selected };
        }
        const fromComponents = currentSectionRef.current === "components";
        return {
          kind: "components",
          selected,
          returnSection: "components",
          returnScrollTop:
            previous.kind === "doc"
              ? -1
              : fromComponents
                ? (scrollerRef.current?.scrollTop ?? 0)
                : -1,
        };
      });
    },
    openComponentsOverview = (): void => openComponentsView(null),
    openComponent = (
      name: string,
      origin?: DesignSystemHistoryEntry,
    ): void => openComponentsView(name, origin),
    backFromComponents = goBack,
    focusDocHeadingElement = (target: HTMLElement): void => {
      if (target.id !== "") {
        pinnedHeadingIdRef.current = target.id;
        scrollSpyIgnoreUntilRef.current = Date.now() + 800;
        setActiveHeadingId(target.id);
      }
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    scrollHeadingInScroller = (hashOrId: string): boolean => {
      const root = scrollerRef.current;
      if (root === null) {
        return false;
      }
      const clean = hashOrId.startsWith("#") ? hashOrId.slice(1) : hashOrId;
      let decoded = clean;
      try {
        decoded = decodeURIComponent(clean);
      } catch {}
      const targetSlug = slugifyMarkdownHeading(decoded);
      const target = Array.from<HTMLElement>(
        root.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6"),
      ).find(
        (el: HTMLElement) =>
          el.id === decoded ||
          el.getAttribute("data-md-slug") === decoded ||
          el.getAttribute("data-md-slug") === targetSlug,
      );
      if (target === undefined) {
        return false;
      }
      focusDocHeadingElement(target);
      return true;
    };
  return {
    activeView,
    setActiveView,
    activeViewRef,
    activeHeadingId,
    setActiveHeadingId,
    pinnedHeadingIdRef,
    scrollSpyIgnoreUntilRef,
    pendingDocHashRef,
    pendingMainJumpRef,
    activeDoc,
    activeDocHeadings,
    activeComponent,
    navHistoryRef,
    showFilesRef,
    pushCurrentHistory,
    openDoc,
    goBack,
    backFromDoc,
    openComponentsView,
    openComponentsOverview,
    openComponent,
    backFromComponents,
    focusDocHeadingElement,
    scrollHeadingInScroller,
  };
}
